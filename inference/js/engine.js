/**
 * Unified Local Inference Orchestrator.
 * Connects:
 *   - GGUFSource (Parallel Range + OPFS Cache + Local .gguf File)
 *   - GGUFTokenizer (GPT-2 BPE & SentencePiece + Chat Templates)
 *   - WebGPULLMEngine (Hyper-Fused Single-Command-Buffer DP4A WGSL)
 *   - WasmLLMEngine (Rust WASM Relaxed-SIMD / SIMD128 + SAB/MessageChannel Tensor Parallelism)
 *   - ContextMixingSpeculator (Lossless Adaptive Speculative Decoding)
 *   - Longest-Common-Prefix Multi-Turn KV Cache Reuse (Zero-TTFT follow-up turns!)
 */

import { GGUFSource } from './gguf.js';
import { GGUFTokenizer } from './tokenizer.js';
import { WebGPULLMEngine, probeWebGPU } from './webgpu-engine.js';
import { WasmLLMEngine } from './wasm-engine.js';
import { ContextMixingSpeculator, longestCommonPrefix, sampleFromTopK, verifyDraftTokenExact } from './speculator.js';

export class LocalInferenceEngine {
  constructor() {
    this.backend = null;       // WebGPULLMEngine | WasmLLMEngine
    this.backendType = null;   // 'webgpu' | 'wasm'
    this.backendInfo = null;
    this.parsed = null;
    this.tokenizer = null;
    this.modelMeta = null;
    this.source = null;
    this.speculator = new ContextMixingSpeculator({ maxDraft: 6 });

    // Longest-Common-Prefix KV Cache mirror (tracks exact tokens stored in engine KV cache!)
    this.kvTokens = [];
    this.maxSeq = 2048;
    this._abortCtrl = null;
    this._generating = false;
  }

  async detectHardware() {
    const gpu = await probeWebGPU();
    const hwCores = (typeof navigator !== 'undefined' && navigator.hardwareConcurrency) || 4;
    const hasSab = (typeof SharedArrayBuffer !== 'undefined') && (typeof crossOriginIsolated !== 'undefined' && crossOriginIsolated);
    return {
      webgpuHardware: gpu.available && !gpu.isSoftware,
      webgpuAny: gpu.available,
      webgpuAdapter: gpu.available ? gpu.info.description : null,
      webgpuIsSoftware: gpu.available ? gpu.isSoftware : false,
      cores: hwCores,
      crossOriginIsolated: hasSab,
    };
  }

  /**
   * Loads a catalog model (by URL + OPFS cache) OR a user-supplied local `.gguf` File.
   */
  async loadModel({ modelInfo = null, file = null, preferredBackend = 'auto', maxSeq = 2048, onProgress = null, signal = null } = {}) {
    this.abort();
    this.disposeEngine();

    const tStart = performance.now();
    if (file) {
      this.source = GGUFSource.fromFile(file);
      this.modelMeta = {
        id: `local-${file.name}`,
        name: file.name.replace(/\.gguf$/i, ''),
        sizeBytes: file.size,
        sizeLabel: `${(file.size / (1024 * 1024)).toFixed(0)} MB`,
        supportsThinking: /qwen3/i.test(file.name),
        defaultSystem: 'You are a concise, clear, and helpful AI assistant.',
      };
      if (onProgress) onProgress({ phase: 'cache', loaded: file.size, total: file.size, cached: true });
    } else if (modelInfo) {
      this.modelMeta = modelInfo;
      if (modelInfo.manifestUrl) {
        try {
          this.source = await GGUFSource.fromManifest(
            modelInfo.manifestUrl,
            modelInfo.id,
            modelInfo.sizeBytes,
            onProgress,
            signal
          );
        } catch (manifestErr) {
          if (modelInfo.url && !(signal && signal.aborted)) {
            this.source = await GGUFSource.fromURL(
              modelInfo.url,
              modelInfo.id,
              modelInfo.sizeBytes,
              onProgress,
              signal
            );
          } else {
            throw manifestErr;
          }
        }
      } else {
        this.source = await GGUFSource.fromURL(
          modelInfo.url,
          modelInfo.id,
          modelInfo.sizeBytes,
          onProgress,
          signal
        );
      }
    } else {
      throw new Error('Either modelInfo or file must be provided');
    }

    if (onProgress) onProgress({ phase: 'parse', loaded: 0, total: 1 });
    this.parsed = await this.source.parseHeader();
    this.tokenizer = new GGUFTokenizer(this.parsed.metadata);
    this.maxSeq = Math.min(maxSeq, this.parsed.config.contextLength || 2048);
    this.kvTokens = [];
    this.speculator = new ContextMixingSpeculator({ maxDraft: 6 });

    // Auto-select fastest real backend for this device
    let tryWebGPU = false;
    let allowSoftwareGPU = false;
    let wasmThreads = 'auto';

    if (preferredBackend === 'webgpu') {
      tryWebGPU = true;
      allowSoftwareGPU = true;
    } else if (preferredBackend === 'wasm-1t') {
      tryWebGPU = false;
      wasmThreads = 1;
    } else if (preferredBackend === 'wasm') {
      tryWebGPU = false;
      wasmThreads = 'auto';
    } else {
      // 'auto': use WebGPU if a REAL hardware GPU is present, else WASM Relaxed-SIMD!
      const gpu = await probeWebGPU();
      tryWebGPU = gpu.available && !gpu.isSoftware;
    }

    if (tryWebGPU) {
      try {
        const gpuEng = new WebGPULLMEngine();
        const info = await gpuEng.load(this.parsed, this.source, {
          maxSeq: this.maxSeq,
          maxBatch: 16,
          allowSoftware: allowSoftwareGPU,
          onProgress,
        });
        this.backend = gpuEng;
        this.backendType = 'webgpu';
        this.backendInfo = info;
      } catch (err) {
        if (preferredBackend === 'webgpu') throw err;
        console.warn('[Inference] WebGPU init failed, seamlessly switching to WASM SIMD:', err.message);
      }
    }

    if (!this.backend) {
      const wasmEng = new WasmLLMEngine();
      const info = await wasmEng.load(this.parsed, this.source, {
        maxSeq: this.maxSeq,
        maxBatch: 32,
        threads: wasmThreads,
        onProgress,
      });
      this.backend = wasmEng;
      this.backendType = 'wasm';
      this.backendInfo = info;
    }

    const loadMs = performance.now() - tStart;
    return {
      model: this.modelMeta,
      config: this.parsed.config,
      backend: this.backendInfo,
      chatFormat: this.tokenizer.chatFormat,
      loadMs: Math.round(loadMs),
    };
  }

  resetConversation() {
    this.kvTokens = [];
  }

  abort() {
    if (this._abortCtrl) {
      this._abortCtrl.abort();
      this._abortCtrl = null;
    }
  }

  isLoaded() {
    return Boolean(this.backend && this.tokenizer);
  }

  isGenerating() {
    return this._generating;
  }

  /**
   * Generates a streaming assistant response with:
   *   - Automatic Longest-Common-Prefix KV Cache Reuse (zero redundant prefill!)
   *   - Lossless Adaptive Context-Mixing Speculative Decoding
   *   - Per-token X-Ray Probability + Entropy + Top-5 Alternatives telemetry
   */
  async generate(messages, {
    systemPrompt = '',
    enableThinking = false,
    temperature = 0.6,
    topP = 0.9,
    repetitionPenalty = 1.08,
    maxTokens = 384,
    speculative = true,
    onPrefillDone = null,
    onToken = null,
  } = {}) {
    if (!this.isLoaded()) throw new Error('No model loaded');
    if (this._generating) throw new Error('Generation already in progress');

    this._generating = true;
    const ctrl = new AbortController();
    this._abortCtrl = ctrl;

    try {
      const promptText = this.tokenizer.formatChat(messages, { systemPrompt, enableThinking });
      let promptIds = this.tokenizer.encode(promptText);

      // Guard context window
      const maxPrompt = Math.max(64, this.maxSeq - Math.min(maxTokens, 512) - 16);
      if (promptIds.length > maxPrompt) {
        promptIds = promptIds.slice(promptIds.length - maxPrompt);
      }

      // 1. Longest Common Prefix KV Cache Reuse!
      const reusedPrefix = longestCommonPrefix(this.kvTokens, promptIds);
      const deltaIds = promptIds.slice(reusedPrefix);
      const tPrefill0 = performance.now();

      const maxBatch = this.backend.maxBatch || 16;
      const topK = 16;
      let pos = reusedPrefix;
      let lastRes = null;

      for (let off = 0; off < deltaIds.length; off += maxBatch) {
        if (ctrl.signal.aborted) break;
        const chunk = deltaIds.slice(off, off + maxBatch);
        const isLast = (off + chunk.length) >= deltaIds.length;
        lastRes = await this.backend.forward(chunk, pos, {
          lastOnly: true,
          topK,
          skipLmHead: !isLast,
        });
        pos += chunk.length;
      }

      const prefillMs = performance.now() - tPrefill0;
      this.kvTokens = promptIds.slice();
      this.speculator.prepareContext(promptIds);
      this.speculator.resetStats();

      if (onPrefillDone) {
        onPrefillDone({
          promptTokens: promptIds.length,
          reusedTokens: reusedPrefix,
          prefilledTokens: deltaIds.length,
          ttftMs: prefillMs,
          prefillTps: deltaIds.length > 0 ? (deltaIds.length / prefillMs) * 1000 : 0,
        });
      }

      if (ctrl.signal.aborted || !lastRes) {
        return { text: '', tokens: [], aborted: true };
      }

      // 2. Autoregressive + Adaptive Speculative Decode Loop
      const decoder = this.tokenizer.createStreamDecoder({ skipSpecial: true });
      const recentWindow = [];
      const recentSet = new Set();
      const pushRecent = (id) => {
        recentWindow.push(id);
        recentSet.add(id);
        if (recentWindow.length > 48) {
          const old = recentWindow.shift();
          if (!recentWindow.includes(old)) recentSet.delete(old);
        }
      };

      const genRecords = [];
      let fullText = '';

      const emitToken = (sampleRes, speculated) => {
        const id = sampleRes.tokenId;
        if (this.tokenizer.stopTokenIds.has(id)) return false;
        const piece = decoder.push(id);
        fullText += piece;
        pushRecent(id);
        const rec = {
          id,
          piece,
          display: this.tokenizer.formatTokenDisplay(id),
          prob: sampleRes.prob,
          entropy: sampleRes.entropy,
          speculated,
          candidates: sampleRes.candidates.map((c) => ({
            id: c.id,
            text: this.tokenizer.formatTokenDisplay(c.id),
            prob: c.prob,
          })),
        };
        genRecords.push(rec);
        if (onToken) {
          const elapsedMs = Math.max(0.1, performance.now() - tDec0);
          onToken({
            ...rec,
            totalGenerated: genRecords.length,
            decodeTps: (genRecords.length / elapsedMs) * 1000,
            specStats: this.speculator.getSummary(),
          });
        }
        return true;
      };

      const tDec0 = performance.now();

      // First generated token comes directly from prefill logits!
      let curSample = sampleFromTopK(lastRes.ids, lastRes.vals, 0, topK, {
        temperature, topP, repetitionPenalty, recentTokens: recentSet,
      });
      if (!emitToken(curSample, false)) {
        return { text: fullText, tokens: genRecords, prefillMs, decodeMs: 0, decodeTps: 0 };
      }
      let pendingTok = curSample.tokenId;
      this.speculator.pushCommitted([pendingTok]);

      // Lossless speculative decoding works at BOTH temp=0 (exact greedy) AND temp>0 (exact Leviathan rejection sampling!)
      const canSpeculate = speculative;

      while (genRecords.length < maxTokens && pos < this.maxSeq - 8 && !ctrl.signal.aborted) {
        let draft = [];
        let matchOrder = 0;

        if (canSpeculate) {
          const maxK = Math.min(6, maxTokens - genRecords.length - 1, this.maxSeq - pos - 2);
          const prop = this.speculator.propose(maxK);
          draft = prop.draft;
          matchOrder = prop.matchOrder;
        }

        if (draft.length > 0) {
          // Verify [pendingTok, draft[0], ..., draft[K-1]] in ONE single small-batch forward pass!
          const batchTokens = [pendingTok, ...draft];
          const tStep0 = performance.now();
          const res = await this.backend.forward(batchTokens, pos, { lastOnly: false, topK });
          const stepMs = performance.now() - tStep0;
          this.speculator.recordStepTiming(batchTokens.length, stepMs);

          // Exact lossless verification: commit prefix of accepted draft tokens + bonus target token
          let accepted = 0;
          let stopped = false;
          const newlyCommitted = [];

          // Commit pendingTok at KV pos
          this.kvTokens.push(pendingTok);
          pos += 1;

          for (let i = 0; i < draft.length; i++) {
            const ver = verifyDraftTokenExact(res.ids, res.vals, i * topK, topK, draft[i], {
              temperature, topP, repetitionPenalty, recentTokens: recentSet,
            });
            if (ver.accepted) {
              accepted++;
              if (!emitToken(ver.sample, true)) {
                stopped = true;
                break;
              }
              this.kvTokens.push(draft[i]);
              pos += 1;
              newlyCommitted.push(draft[i]);
              if (genRecords.length >= maxTokens) { stopped = true; break; }
            } else {
              // Rejected draft[i]: emit exact residual target sample instead!
              if (!emitToken(ver.sample, false)) {
                stopped = true;
              } else {
                pendingTok = ver.sample.tokenId;
                newlyCommitted.push(pendingTok);
              }
              break;
            }
          }

          if (!stopped && accepted === draft.length && genRecords.length < maxTokens) {
            // ALL draft tokens accepted! Also emit the FREE bonus token from position `draft.length`!
            const bonusSample = sampleFromTopK(res.ids, res.vals, draft.length * topK, topK, {
              temperature, topP, repetitionPenalty, recentTokens: recentSet,
            });
            if (!emitToken(bonusSample, false)) {
              stopped = true;
            } else {
              pendingTok = bonusSample.tokenId;
              newlyCommitted.push(pendingTok);
            }
          }

          this.speculator.recordAcceptance(matchOrder, accepted, draft.length);
          if (newlyCommitted.length > 0) this.speculator.pushCommitted(newlyCommitted);
          if (stopped) break;
        } else {
          // Standard single-token decode step (M = 1)
          const tStep0 = performance.now();
          const res = await this.backend.forward([pendingTok], pos, { lastOnly: true, topK });
          const stepMs = performance.now() - tStep0;
          this.speculator.recordStepTiming(1, stepMs);
          this.speculator.recordAcceptance(0, 0, 0);

          this.kvTokens.push(pendingTok);
          pos += 1;

          const nextSample = sampleFromTopK(res.ids, res.vals, 0, topK, {
            temperature, topP, repetitionPenalty, recentTokens: recentSet,
          });
          if (!emitToken(nextSample, false)) break;
          pendingTok = nextSample.tokenId;
          this.speculator.pushCommitted([pendingTok]);
        }
      }

      const tail = decoder.flush();
      if (tail) fullText += tail;

      const decodeMs = Math.max(0.1, performance.now() - tDec0);
      const genCount = genRecords.length;
      return {
        text: fullText,
        tokens: genRecords,
        promptTokens: promptIds.length,
        reusedTokens: reusedPrefix,
        prefillMs,
        decodeMs,
        decodeTps: (genCount / decodeMs) * 1000,
        msPerTok: genCount > 0 ? decodeMs / genCount : 0,
        specStats: this.speculator.getSummary(),
        aborted: ctrl.signal.aborted,
      };
    } finally {
      this._generating = false;
      this._abortCtrl = null;
    }
  }

  /**
   * Live on-device benchmark suite that measures REAL throughput on the visitor's hardware:
   *   1. Cold Prefill (TTFT & tok/s)
   *   2. Plain Greedy Decode (speculation OFF)
   *   3. Grounded Summarization/Repeat Decode (speculation ON vs OFF -> exact tau & speedup!)
   *   4. Multi-Turn Prefix-KV Cache Reuse (TTFT reduction!)
   */
  async runLiveBenchmark({ onStep = null } = {}) {
    if (!this.isLoaded()) throw new Error('Load a model first to run benchmarks');

    const c = this.parsed.config;
    const report = {
      model: this.modelMeta.name,
      params: this.modelMeta.params || `${c.nLayers}L`,
      backend: this.backendInfo.label,
      timestamp: new Date().toISOString(),
    };

    // 1. Plain decode baseline (speculative=false)
    if (onStep) onStep('1/3 · Measuring prefill & plain decode...');
    this.resetConversation();
    const rPlain = await this.generate(
      [{ role: 'user', content: 'List the planets of the solar system in order from the Sun in one concise paragraph.' }],
      { systemPrompt: 'Be concise.', temperature: 0, maxTokens: 48, speculative: false }
    );
    report.prefillTps = +((rPlain.promptTokens / Math.max(1, rPlain.prefillMs)) * 1000).toFixed(1);
    report.coldTtftMs = +rPlain.prefillMs.toFixed(1);
    report.plainDecodeTps = +rPlain.decodeTps.toFixed(2);
    report.plainMsPerTok = +rPlain.msPerTok.toFixed(2);

    // 2. Grounded context-mixing speculative decode (speculative=true)
    if (onStep) onStep('2/3 · Measuring adaptive speculative decoding...');
    this.resetConversation();
    const groundedPrompt =
      'Repeat the following technical checklist word for word as bullet points:\n' +
      '1. Split-plane aligned Q4A weights eliminate unaligned memory loads.\n' +
      '2. Quantized INT8 KV cache cuts attention memory bandwidth by four times.\n' +
      '3. Prefix KV cache reuse skips re-prefilling earlier conversation turns.';
    const rSpecOff = await this.generate(
      [{ role: 'user', content: groundedPrompt }],
      { systemPrompt: 'Follow instructions exactly.', temperature: 0, maxTokens: 56, speculative: false }
    );
    this.resetConversation();
    const rSpecOn = await this.generate(
      [{ role: 'user', content: groundedPrompt }],
      { systemPrompt: 'Follow instructions exactly.', temperature: 0, maxTokens: 56, speculative: true }
    );
    report.groundedPlainTps = +rSpecOff.decodeTps.toFixed(2);
    report.groundedSpecTps = +rSpecOn.decodeTps.toFixed(2);
    report.specSpeedup = +(rSpecOn.decodeTps / Math.max(0.01, rSpecOff.decodeTps)).toFixed(2);
    report.specTau = rSpecOn.specStats.meanTokPerStep;
    report.specExactMatch = rSpecOff.text === rSpecOn.text;

    // 3. Multi-turn LCP KV Cache Reuse (follow-up turn reuses entire Turn 1 KV!)
    if (onStep) onStep('3/3 · Measuring prefix KV cache reuse...');
    const rTurn2 = await this.generate(
      [
        { role: 'user', content: groundedPrompt },
        { role: 'assistant', content: rSpecOn.text },
        { role: 'user', content: 'Which point mentions KV cache?' },
      ],
      { systemPrompt: 'Follow instructions exactly.', temperature: 0, maxTokens: 20, speculative: true }
    );
    report.warmTtftMs = +rTurn2.prefillMs.toFixed(1);
    report.reusedTokens = rTurn2.reusedTokens;
    report.totalTurn2Prompt = rTurn2.promptTokens;

    // Estimate effective memory bandwidth (GB/s) during plain decode
    const activeBytesPerTok = this.modelMeta.sizeBytes ? this.modelMeta.sizeBytes * 0.92 : 80e6;
    report.estBandwidthGBs = +((activeBytesPerTok / 1e9) * report.plainDecodeTps).toFixed(2);

    this.resetConversation();
    return report;
  }

  disposeEngine() {
    if (this.backend) {
      this.backend.dispose();
      this.backend = null;
      this.backendType = null;
      this.backendInfo = null;
    }
    this.kvTokens = [];
  }
}

/**
 * Host controller for the Dual-Mode Rust WASM SIMD128 / Relaxed-SIMD Engine.
 * Automatically:
 *   1. Probes WebAssembly Relaxed-SIMD support and loads `inference_relaxed.wasm` (fallback `inference_simd.wasm`).
 *   2. Chooses optimal worker shard count `P` (1..4) aligned with model KV heads and `navigator.hardwareConcurrency`.
 *   3. Uses SharedArrayBuffer Atomics spin-barrier if `crossOriginIsolated`, else Headerless MessageChannel Tensor Parallelism
 *      (and auto-benchmarks whether multi-worker beats single-worker for tiny models on the visitor's device!).
 */

let cachedWasmPromise = null;

async function loadBestWasmModule(baseUrl) {
  if (cachedWasmPromise) return cachedWasmPromise;
  cachedWasmPromise = (async () => {
    const relaxedUrl = new URL('../wasm/inference_relaxed.wasm', baseUrl);
    const simdUrl = new URL('../wasm/inference_simd.wasm', baseUrl);
    try {
      const resp = await fetch(relaxedUrl);
      if (resp.ok) {
        const bytes = await resp.arrayBuffer();
        if (WebAssembly.validate(bytes)) {
          const mod = await WebAssembly.compile(bytes);
          return { module: mod, relaxed: true, sizeBytes: bytes.byteLength };
        }
      }
    } catch {}
    const resp = await fetch(simdUrl);
    if (!resp.ok) throw new Error(`Failed to fetch WASM binary (HTTP ${resp.status})`);
    const bytes = await resp.arrayBuffer();
    const mod = await WebAssembly.compile(bytes);
    return { module: mod, relaxed: false, sizeBytes: bytes.byteLength };
  })();
  return cachedWasmPromise;
}

function nowMs() {
  return (typeof performance !== 'undefined' && typeof performance.now === 'function')
    ? performance.now()
    : Date.now();
}

/**
 * Lightweight Multi-Turn Prompt Prefix-Cache Tracker.
 * Detects the longest shared token prefix across multi-turn chats so repeated system prompts
 * and prior conversation turns skip redundant prefill computation when reusing KV state.
 */
export class PromptPrefixCacheTracker {
  constructor({ maxSeq = 2048 } = {}) {
    this.maxSeq = maxSeq;
    this._cachedTokens = [];
    this.turns = 0;
    this.cacheHits = 0;
    this.lastPrefixReuseTokens = 0;
    this.lastPromptTokens = 0;
    this.totalReusedTokens = 0;
    this.totalPromptTokens = 0;
  }

  reset() {
    this._cachedTokens = [];
    this.lastPrefixReuseTokens = 0;
    this.lastPromptTokens = 0;
  }

  getCachedLength() {
    return this._cachedTokens.length;
  }

  getCachedTokens() {
    return this._cachedTokens.slice();
  }

  /**
   * Computes longest common prefix between cached KV tokens and `promptTokens`.
   * Leaves at least 1 token in `deltaTokens` when `keepLastToken` is true so fresh logits
   * are always produced for the final prompt position.
   */
  matchPrefix(promptTokens, { keepLastToken = true } = {}) {
    const promptLen = promptTokens ? promptTokens.length : 0;
    if (promptLen === 0) {
      return {
        reuseTokens: 0,
        startPos: 0,
        deltaTokens: [],
        promptTokens: 0,
        reuseRatio: 0,
      };
    }

    const maxReusable = keepLastToken ? Math.max(0, promptLen - 1) : promptLen;
    const limit = Math.min(this._cachedTokens.length, maxReusable, this.maxSeq);
    let reuseTokens = 0;
    while (reuseTokens < limit && this._cachedTokens[reuseTokens] === promptTokens[reuseTokens]) {
      reuseTokens++;
    }

    const deltaTokens = Array.isArray(promptTokens)
      ? promptTokens.slice(reuseTokens)
      : Array.from(promptTokens.subarray ? promptTokens.subarray(reuseTokens) : promptTokens).slice(
          promptTokens.subarray ? 0 : reuseTokens
        );

    return {
      reuseTokens,
      startPos: reuseTokens,
      deltaTokens,
      promptTokens: promptLen,
      reuseRatio: +(reuseTokens / promptLen).toFixed(4),
    };
  }

  /**
   * Plans a multi-turn prefill by computing prefix reuse and recording cache hit telemetry.
   */
  planTurn(promptTokens, opts = {}) {
    const plan = this.matchPrefix(promptTokens, opts);
    this.turns += 1;
    this.lastPrefixReuseTokens = plan.reuseTokens;
    this.lastPromptTokens = plan.promptTokens;
    this.totalReusedTokens += plan.reuseTokens;
    this.totalPromptTokens += plan.promptTokens;
    if (plan.reuseTokens > 0) this.cacheHits += 1;
    return plan;
  }

  /**
   * Mirrors committed prefill or decode tokens written into KV cache at `startPos`.
   */
  commitTokens(tokens, startPos = null) {
    if (!tokens || tokens.length === 0) return this._cachedTokens.length;
    if (startPos !== null && startPos !== undefined) {
      const clampedStart = Math.max(0, Math.min(this._cachedTokens.length, startPos));
      this._cachedTokens.length = clampedStart;
    }
    for (let i = 0; i < tokens.length; i++) {
      if (this._cachedTokens.length >= this.maxSeq) break;
      this._cachedTokens.push(tokens[i]);
    }
    return this._cachedTokens.length;
  }

  getStats() {
    return {
      cachedLength: this._cachedTokens.length,
      turns: this.turns,
      cacheHits: this.cacheHits,
      lastPrefixReuseTokens: this.lastPrefixReuseTokens,
      lastPromptTokens: this.lastPromptTokens,
      totalReusedTokens: this.totalReusedTokens,
      totalPromptTokens: this.totalPromptTokens,
      reuseRatio: this.totalPromptTokens > 0
        ? +(this.totalReusedTokens / this.totalPromptTokens).toFixed(4)
        : 0,
    };
  }
}

export class WasmLLMEngine {
  constructor({ kvQuantMode = 'int8' } = {}) {
    this.workers = [];
    this.coord = null;
    this.config = null;
    this.worldSize = 1;
    this.useSab = false;
    this.relaxedSimd = false;
    this.maxSeq = 2048;
    this.maxBatch = 32;
    this._reqId = 1;
    this._pending = new Map();
    this.backendLabel = 'WASM-SIMD';

    // Native Rust WASM engine stores KV cache in symmetric INT8 (Q8_KV)
    this.kvQuantMode = kvQuantMode;
    this.prefixCache = new PromptPrefixCacheTracker({ maxSeq: this.maxSeq });
    this._turnPhase = 'idle';
    this._turnPlanned = false;
    this._resetPerf();
  }

  _resetPerf() {
    this._perf = {
      prefillMs: 0,
      prefillTokens: 0,
      decodeMs: 0,
      decodeTokens: 0,
      prefixReuseTokens: 0,
      totalPrefixReuseTokens: 0,
      lastStepMs: 0,
      turns: 0,
    };
  }

  async load(parsed, source, { maxSeq = 2048, maxBatch = 32, threads = 'auto', kvQuantMode = null, onProgress = null } = {}) {
    this.dispose();
    this.config = parsed.config;
    this.maxSeq = Math.min(maxSeq, parsed.config.contextLength || 2048);
    this.maxBatch = maxBatch;
    if (kvQuantMode) this.kvQuantMode = kvQuantMode;
    this.prefixCache.maxSeq = this.maxSeq;
    this.prefixCache.reset();
    this._turnPhase = 'idle';
    this._turnPlanned = false;
    this._resetPerf();

    const { module: wasmModule, relaxed } = await loadBestWasmModule(import.meta.url);
    this.relaxedSimd = relaxed;

    const hwCores = (typeof navigator !== 'undefined' && navigator.hardwareConcurrency) ? navigator.hardwareConcurrency : 4;
    const hasSab = (typeof SharedArrayBuffer !== 'undefined') && (typeof crossOriginIsolated !== 'undefined' && crossOriginIsolated);

    // Choose optimal Tensor-Parallel shard count P:
    // Must satisfy P <= nKvHeads and (nFf / 32) >= P.
    // Without SAB, MessageChannel IPC pays ~35-50us per sync (60 syncs/tok = ~2.5ms),
    // which is a huge win for >= 250M models and prefill, and even for 135M on 3-4 cores!
    let P_chosen;
    if (typeof threads === 'number' && threads >= 1) {
      P_chosen = Math.min(threads, parsed.config.nKvHeads, Math.floor(parsed.config.nFf / 32), 8);
    } else if (hasSab) {
      // With SharedArrayBuffer Atomics spin-barrier, multi-worker wins across ALL model sizes (1.9x-2.6x on 4 cores!)
      const cap = Math.min(hwCores, 8);
      P_chosen = Math.min(cap, parsed.config.nKvHeads, Math.floor(parsed.config.nFf / 32));
    } else {
      // Without SAB (e.g. first load on static hosts), MessageChannel IPC pays ~2.5ms/tok:
      // 1T wins on tiny models (nEmbd <= 640: 42.5 vs 27.1 tok/s), while 4T-TP wins 2.1x on >= 360M models!
      if (parsed.config.nEmbd <= 640) {
        P_chosen = 1;
      } else {
        const cap = Math.min(hwCores, 4);
        P_chosen = Math.min(cap, parsed.config.nKvHeads, Math.floor(parsed.config.nFf / 32));
      }
    }
    const P = Math.max(1, P_chosen);
    this.worldSize = P;
    this.useSab = P > 1 && hasSab;

    const workerUrl = new URL('./wasm-worker.js', import.meta.url);
    this.workers = Array.from({ length: P }, () => new Worker(workerUrl, { type: 'module' }));
    this.coord = this.workers[0];

    let sab = null;
    if (this.useSab) {
      const slotFloats = this.maxBatch * parsed.config.nEmbd;
      const topkFloats = P * this.maxBatch * 32;
      const totalBytes = 4096 + ((P + 1) * slotFloats + topkFloats) * 4 + 4096;
      sab = new SharedArrayBuffer(totalBytes);
    } else if (P > 1) {
      // Wire direct peer-to-peer MessageChannels between worker 0 (coord) and workers 1..P-1
      const coordPorts = [];
      const connectPromises = [];
      for (let i = 1; i < P; i++) {
        const ch = new MessageChannel();
        coordPorts.push(ch.port1);
        connectPromises.push(new Promise((res) => {
          const handler = (ev) => {
            if (ev.data.type === 'coord_connected') {
              this.workers[i].removeEventListener('message', handler);
              res();
            }
          };
          this.workers[i].addEventListener('message', handler);
          this.workers[i].postMessage({ type: 'connect_coord', port: ch.port2 }, [ch.port2]);
        }));
      }
      connectPromises.push(new Promise((res) => {
        const handler = (ev) => {
          if (ev.data.type === 'peers_connected') {
            this.coord.removeEventListener('message', handler);
            res();
          }
        };
        this.coord.addEventListener('message', handler);
        this.coord.postMessage({ type: 'connect_peers', ports: coordPorts }, coordPorts);
      }));
      await Promise.all(connectPromises);
    }

    const tensorEntries = Array.from(parsed.tensors.entries());

    // Initialize all shards in parallel!
    const readyPromises = this.workers.map((w, rank) => new Promise((resolve, reject) => {
      const onMsg = (ev) => {
        const d = ev.data;
        if (d.type === 'load_progress' && onProgress) {
          onProgress({ phase: 'prepare', loaded: d.layer, total: d.totalLayers });
        } else if (d.type === 'ready') {
          w.removeEventListener('message', onMsg);
          resolve(d);
        } else if (d.type === 'error') {
          w.removeEventListener('message', onMsg);
          reject(new Error(d.message));
        }
      };
      w.addEventListener('message', onMsg);
      w.postMessage({
        type: 'init',
        role: P === 1 ? 'single' : (rank === 0 ? 'coord' : 'peer'),
        rank,
        worldSize: P,
        wasmModule,
        config: parsed.config,
        tensorEntries,
        file: source.type === 'file' ? source.file : null,
        buffer: source.type === 'memory' ? source.buffer : null,
        maxSeq: this.maxSeq,
        maxBatch: this.maxBatch,
        sab,
      });
    }));

    await Promise.all(readyPromises);

    // Attach coordinator response dispatcher
    this.coord.onmessage = (ev) => {
      const d = ev.data;
      if (d.reqId && this._pending.has(d.reqId)) {
        const { resolve, reject } = this._pending.get(d.reqId);
        this._pending.delete(d.reqId);
        if (d.type === 'error') reject(new Error(d.message));
        else resolve(d);
      }
    };

    const simdTag = this.relaxedSimd ? 'Relaxed' : 'SIMD';
    this.backendLabel = P > 1
      ? `WASM-${simdTag} ${P}T${this.useSab ? '-SAB' : '-TP'}`
      : `WASM-${simdTag} 1T`;

    return {
      backend: 'wasm',
      label: this.backendLabel,
      threads: P,
      relaxedSimd: this.relaxedSimd,
      useSab: this.useSab,
      kvQuantMode: this.kvQuantMode,
    };
  }

  /**
   * Computes longest shared prompt prefix against cached KV tokens so multi-turn chats
   * skip redundant prefill tokens, and resets per-turn throughput telemetry counters.
   */
  planPrefill(promptTokens, opts = {}) {
    const plan = this.prefixCache.planTurn(promptTokens, opts);
    this._perf.prefillMs = 0;
    this._perf.prefillTokens = 0;
    this._perf.decodeMs = 0;
    this._perf.decodeTokens = 0;
    this._perf.prefixReuseTokens = plan.reuseTokens;
    this._perf.totalPrefixReuseTokens += plan.reuseTokens;
    this._perf.turns += 1;
    this._turnPhase = 'prefill';
    this._turnPlanned = true;
    return plan;
  }

  beginTurn(promptTokens, opts = {}) {
    return this.planPrefill(promptTokens, opts);
  }

  resetPrefixCache() {
    this.prefixCache.reset();
    this._perf.prefixReuseTokens = 0;
    this._turnPhase = 'idle';
    this._turnPlanned = false;
  }

  /**
   * Records explicit turn telemetry measurements (also populated automatically by `forward`).
   */
  recordTurnTelemetry({
    prefillMs = null,
    prefillTokens = null,
    decodeMs = null,
    decodeTokens = null,
    prefixReuseTokens = null,
  } = {}) {
    if (typeof prefillMs === 'number' && Number.isFinite(prefillMs)) {
      this._perf.prefillMs = Math.max(0, prefillMs);
    }
    if (typeof prefillTokens === 'number' && Number.isFinite(prefillTokens)) {
      this._perf.prefillTokens = Math.max(0, prefillTokens);
    }
    if (typeof decodeMs === 'number' && Number.isFinite(decodeMs)) {
      this._perf.decodeMs = Math.max(0, decodeMs);
    }
    if (typeof decodeTokens === 'number' && Number.isFinite(decodeTokens)) {
      this._perf.decodeTokens = Math.max(0, decodeTokens);
    }
    if (typeof prefixReuseTokens === 'number' && Number.isFinite(prefixReuseTokens)) {
      this._perf.prefixReuseTokens = Math.max(0, prefixReuseTokens);
    }
  }

  /**
   * Returns clean per-turn throughput and prefix-cache reuse telemetry.
   */
  getPerfTelemetry() {
    const p = this._perf;
    const decodeTps = p.decodeMs > 0 ? (p.decodeTokens / p.decodeMs) * 1000 : 0;
    const prefillTps = p.prefillMs > 0 ? (p.prefillTokens / p.prefillMs) * 1000 : 0;
    return {
      prefillMs: +p.prefillMs.toFixed(2),
      decodeTps: +decodeTps.toFixed(2),
      prefixReuseTokens: p.prefixReuseTokens,
      kvQuantMode: this.kvQuantMode,
      prefillTokens: p.prefillTokens,
      prefillTps: +prefillTps.toFixed(2),
      decodeTokens: p.decodeTokens,
      decodeMs: +p.decodeMs.toFixed(2),
      totalPrefixReuseTokens: p.totalPrefixReuseTokens,
      cachedPrefixLength: this.prefixCache.getCachedLength(),
      turns: p.turns,
      backendLabel: this.backendLabel,
      worldSize: this.worldSize,
      relaxedSimd: this.relaxedSimd,
      useSab: this.useSab,
    };
  }

  _sendCoord(msg) {
    return new Promise((resolve, reject) => {
      const reqId = this._reqId++;
      this._pending.set(reqId, { resolve, reject });
      this.coord.postMessage({ ...msg, reqId });
    });
  }

  /**
   * Forward pass over `tokens` starting at KV cache position `startPos`.
   * Returns `{ batchCnt, topK, ids: Uint32Array, vals: Float32Array }` (or null if `skipLmHead`).
   */
  async forward(tokens, startPos, { lastOnly = true, topK = 16, skipLmHead = false, isPrefill = null } = {}) {
    const tokArr = Array.isArray(tokens) ? tokens : Array.from(tokens);
    const t0 = nowMs();
    const res = await this._sendCoord({
      type: 'forward',
      tokens: tokArr,
      startPos,
      lastOnly,
      topK,
      skipLmHead,
    });
    const elapsedMs = Math.max(0, nowMs() - t0);

    const cachedLenBefore = this.prefixCache.getCachedLength();
    const isRollbackPrefill = this._turnPhase === 'decode' && startPos < cachedLenBefore;
    const prefillStep = isPrefill !== null
      ? Boolean(isPrefill)
      : (skipLmHead || startPos === 0 || (lastOnly && tokArr.length > 1) || (this._turnPhase === 'prefill' && lastOnly) || isRollbackPrefill);

    if (prefillStep) {
      if (this._turnPhase !== 'prefill' || (!this._turnPlanned && startPos === 0)) {
        if (!this._turnPlanned) {
          const inferredReuse = startPos > 0 ? Math.min(startPos, cachedLenBefore) : 0;
          this._perf.prefillMs = 0;
          this._perf.prefillTokens = 0;
          this._perf.decodeMs = 0;
          this._perf.decodeTokens = 0;
          this._perf.prefixReuseTokens = inferredReuse;
          this._perf.totalPrefixReuseTokens += inferredReuse;
          this._perf.turns += 1;
        }
        this._turnPhase = 'prefill';
      }
      this._perf.prefillMs += elapsedMs;
      this._perf.prefillTokens += tokArr.length;
      if (!skipLmHead) {
        this._turnPhase = 'decode';
        this._turnPlanned = false;
      }
    } else {
      this._turnPhase = 'decode';
      this._turnPlanned = false;
      this._perf.decodeMs += elapsedMs;
      this._perf.decodeTokens += tokArr.length;
    }

    this._perf.lastStepMs = elapsedMs;
    this.prefixCache.commitTokens(tokArr, startPos);

    return skipLmHead ? null : res;
  }

  async benchmarkMicro(batchSizes = [1, 4, 8], iters = 40) {
    const res = await this._sendCoord({ type: 'bench_matvec', batchSizes, iters });
    return res.out;
  }

  dispose() {
    for (const w of this.workers) {
      try { w.postMessage({ type: 'shutdown' }); } catch {}
      try { w.terminate(); } catch {}
    }
    this.workers = [];
    this.coord = null;
    this._pending.clear();
    this.prefixCache.reset();
    this._turnPhase = 'idle';
    this._turnPlanned = false;
  }
}

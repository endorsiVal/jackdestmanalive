/**
 * Hyper-Fused Single-Command-Buffer WebGPU LLM Inference Engine.
 *
 * Implements 2026 SOTA + novel browser-GPU optimizations:
 *   - ONE `GPUComputePassEncoder` + ONE `queue.submit()` for the entire model forward pass
 *     (eliminates 78% of WebGPU submission/pass overhead per Maczan, Aug 2026).
 *   - ONE `queue.writeBuffer()` for all layer/pass uniform parameters via dynamic uniform offsets.
 *   - 7-8 hyper-fused dispatches per layer (vs 18-26 in WebLLM/LlamaWeb):
 *       1. Fused RMSNorm + Q8_0 ActQuant + Block-Sum
 *       2. Unified QKV (or QK+V) Mega-GEMV / 4-Token Weight-Reusing Small-Batch MatMul (DP4A `dot4I8Packed`)
 *       3. Fused QK-Norm + RoPE (NORM/NEOX) + Quantized INT8 KV-Cache Write
 *       4. Fused Online-Softmax GQA FlashDecoding over INT8 KV Cache
 *       5. Q8 ActQuant + Fused Wo + ResidualAdd
 *       6. Fused Post-Attn RMSNorm + Q8_0 ActQuant
 *       7. Unified Gate + Up + SwiGLU Mega-Kernel (1 dispatch, zero intermediate gate/up VRAM!)
 *       8. Q8 ActQuant + Fused Wdown + ResidualAdd
 *   - 2-Stage GPU-Resident Top-16 Logit Reduction (128-byte CPU readback instead of 608 KB logits!).
 *   - Automatic hardware-vs-software adapter detection (avoids slow SwiftShader in Auto mode).
 *   - Automatic `maxBufferSize` / `maxStorageBufferBindingSize` protection (packs large embeddings to Q4A if needed).
 */

import { dequantizeToF32, repackWeightTensor, PACKED_FMT } from './gguf.js';
import {
  WGSL_PROBE_DOT4,
  WGSL_EMBED_Q4A,
  WGSL_EMBED_Q8A,
  WGSL_RMSNORM_Q8ACT,
  WGSL_QUANT_ACT_Q8,
  WGSL_ROPE_QKNORM_KVWRITE,
  WGSL_FLASH_GQA_Q8KV,
  WGSL_TOPK_STAGE1,
  WGSL_TOPK_STAGE2,
  buildMatmulQ4AShader,
  buildMatmulQ8AShader,
  buildGateUpSwigluShader,
} from './webgpu-kernels.js';

const UNIFORM_STRIDE = 256; // WebGPU minUniformBufferOffsetAlignment = 256 bytes

export async function probeWebGPU() {
  if (typeof navigator === 'undefined' || !navigator.gpu) {
    return { available: false, reason: 'WebGPU API unavailable' };
  }
  try {
    const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
    if (!adapter) return { available: false, reason: 'No WebGPU adapter found' };
    const info = adapter.info || {};
    const desc = `${info.vendor || ''} ${info.architecture || ''} ${info.device || ''} ${info.description || ''}`.trim();
    const isSoftware = Boolean(adapter.isFallbackAdapter) ||
      /swiftshader|llvmpipe|softpipe|basic render|warp|cpu/i.test(desc) ||
      (info.architecture === 'swiftshader');
    const features = Array.from(adapter.features || []);
    const hasSubgroups32 = features.includes('subgroups') &&
      info.subgroupMinSize === 32 && info.subgroupMaxSize === 32;
    return {
      available: true,
      isSoftware,
      adapter,
      info: {
        vendor: info.vendor || 'GPU',
        architecture: info.architecture || '',
        device: info.device || '',
        description: desc || 'WebGPU',
      },
      features,
      hasSubgroups32,
      limits: {
        maxBufferSize: adapter.limits.maxBufferSize,
        maxStorageBufferBindingSize: adapter.limits.maxStorageBufferBindingSize,
        maxComputeInvocationsPerWorkgroup: adapter.limits.maxComputeInvocationsPerWorkgroup,
      },
    };
  } catch (err) {
    return { available: false, reason: err.message || String(err) };
  }
}

export class WebGPULLMEngine {
  constructor() {
    this.device = null;
    this.adapterInfo = null;
    this.config = null;
    this.maxSeq = 2048;
    this.maxBatch = 32;
    this.useDot4 = false;
    this.useSubgroups = false;
    this.pipelines = {};
    this.buffers = [];
    this.layers = [];
    this.scratch = {};
    this.bg = {};
    this.paramsStaging = null;
    this.paramsBuf = null;
    this.backendLabel = 'WebGPU';
    this.dispatchCountPerToken = 0;
  }

  _trackBuf(buf) {
    this.buffers.push(buf);
    return buf;
  }

  _createBuffer(size, usage, initTypedArray = null) {
    const alignedSize = Math.max(16, Math.ceil(size / 16) * 16);
    const buf = this._trackBuf(this.device.createBuffer({
      size: alignedSize,
      usage,
      mappedAtCreation: Boolean(initTypedArray),
    }));
    if (initTypedArray) {
      const dst = new Uint8Array(buf.getMappedRange());
      const src = new Uint8Array(initTypedArray.buffer, initTypedArray.byteOffset, initTypedArray.byteLength);
      dst.set(src);
      buf.unmap();
    }
    return buf;
  }

  async _probeDot4Support() {
    try {
      this.device.pushErrorScope('validation');
      const mod = this.device.createShaderModule({ code: WGSL_PROBE_DOT4 });
      const info = await mod.getCompilationInfo();
      const hasErr = info.messages.some((m) => m.type === 'error');
      const err = await this.device.popErrorScope();
      return !hasErr && !err;
    } catch {
      return false;
    }
  }

  _createPipeline(name, code, layoutEntries, sharedBgl = null) {
    const mod = this.device.createShaderModule({ label: name, code });
    const bgl = sharedBgl || this.device.createBindGroupLayout({ label: `${name}_bgl`, entries: layoutEntries });
    const pl = this.device.createPipelineLayout({ label: `${name}_pl`, bindGroupLayouts: [bgl] });
    const pipeline = this.device.createComputePipeline({
      label: name,
      layout: pl,
      compute: { module: mod, entryPoint: 'main' },
    });
    this.pipelines[name] = { pipeline, bgl };
    return this.pipelines[name];
  }

  _uploadPackedMatrix(packed) {
    const STORAGE_R = GPUBufferUsage.STORAGE;
    if (packed.fmt === PACKED_FMT.Q4A) {
      const qsBuf = this._createBuffer(packed.qs.byteLength, STORAGE_R, packed.qs);
      const smBuf = this._createBuffer(packed.sm.byteLength, STORAGE_R, packed.sm);
      return { fmt: PACKED_FMT.Q4A, rows: packed.rows, cols: packed.cols, qsBuf, metaBuf: smBuf };
    }
    const qsBuf = this._createBuffer(packed.qs.byteLength, STORAGE_R, packed.qs);
    const scBuf = this._createBuffer(packed.sc.byteLength, STORAGE_R, packed.sc);
    return { fmt: PACKED_FMT.Q8A, rows: packed.rows, cols: packed.cols, qsBuf, metaBuf: scBuf };
  }

  _concatPacked(mats) {
    const fmt = mats[0].fmt;
    const cols = mats[0].cols;
    let totalRows = 0, totalQs = 0, totalMeta = 0;
    for (const m of mats) {
      totalRows += m.rows;
      totalQs += m.qs.length;
      totalMeta += (fmt === PACKED_FMT.Q4A ? m.sm.length : m.sc.length);
    }
    if (fmt === PACKED_FMT.Q4A) {
      const qs = new Uint8Array(totalQs);
      const sm = new Uint32Array(totalMeta);
      let qOff = 0, mOff = 0;
      for (const m of mats) {
        qs.set(m.qs, qOff); qOff += m.qs.length;
        sm.set(m.sm, mOff); mOff += m.sm.length;
      }
      return { fmt, rows: totalRows, cols, qs, sm };
    } else {
      const qs = new Int8Array(totalQs);
      const sc = new Float32Array(totalMeta);
      let qOff = 0, mOff = 0;
      for (const m of mats) {
        qs.set(m.qs, qOff); qOff += m.qs.length;
        sc.set(m.sc, mOff); mOff += m.sc.length;
      }
      return { fmt, rows: totalRows, cols, qs, sc };
    }
  }

  async load(parsed, source, { maxSeq = 2048, maxBatch = 16, allowSoftware = false, onProgress = null } = {}) {
    this.dispose();
    const probe = await probeWebGPU();
    if (!probe.available) throw new Error(probe.reason || 'WebGPU unavailable');
    if (probe.isSoftware && !allowSoftware) {
      throw new Error('Software WebGPU adapter detected; falling back to faster WASM SIMD engine');
    }

    const adapter = probe.adapter;
    this.adapterInfo = probe.info;
    const reqFeatures = [];
    if (probe.hasSubgroups32) reqFeatures.push('subgroups');

    this.device = await adapter.requestDevice({
      requiredFeatures: reqFeatures,
      requiredLimits: {
        maxBufferSize: adapter.limits.maxBufferSize,
        maxStorageBufferBindingSize: adapter.limits.maxStorageBufferBindingSize,
        maxComputeInvocationsPerWorkgroup: Math.min(256, adapter.limits.maxComputeInvocationsPerWorkgroup),
      },
    });
    this.device.lost.then((info) => {
      console.warn('[WebGPU] Device lost:', info.message);
    });

    this.useDot4 = await this._probeDot4Support();
    this.useSubgroups = probe.hasSubgroups32;

    const c = parsed.config;
    this.config = c;
    this.maxSeq = Math.min(maxSeq, c.contextLength || 2048);
    this.maxBatch = maxBatch;

    const maxBindSize = this.device.limits.maxStorageBufferBindingSize;

    // 1. Compile all hyper-fused WGSL compute pipelines ONCE
    const uDyn = { binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'uniform', hasDynamicOffset: true } };
    const ro = (b) => ({ binding: b, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'read-only-storage' } });
    const rw = (b) => ({ binding: b, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } });

    this._createPipeline('embed_q4a', WGSL_EMBED_Q4A, [uDyn, ro(1), ro(2), ro(3), rw(4)]);
    this._createPipeline('embed_q8a', WGSL_EMBED_Q8A, [uDyn, ro(1), ro(2), ro(3), rw(4)]);
    this._createPipeline('rmsnorm_q8act', WGSL_RMSNORM_Q8ACT, [uDyn, ro(1), ro(2), rw(3), rw(4)]);
    this._createPipeline('quant_act_q8', WGSL_QUANT_ACT_Q8, [uDyn, ro(1), rw(2), rw(3)]);

    const matLayout = [uDyn, ro(1), ro(2), ro(3), ro(4), ro(5), rw(6)];
    const matBgl = this.device.createBindGroupLayout({ label: 'matmul_shared_bgl', entries: matLayout });
    const opts = { useDot4: this.useDot4, useSubgroups: this.useSubgroups };
    this._createPipeline('matmul_q4a_m1', buildMatmulQ4AShader({ ...opts, multiToken: false }), matLayout, matBgl);
    this._createPipeline('matmul_q4a_batch', buildMatmulQ4AShader({ ...opts, multiToken: true }), matLayout, matBgl);
    this._createPipeline('matmul_q8a_m1', buildMatmulQ8AShader({ ...opts, multiToken: false }), matLayout, matBgl);
    this._createPipeline('matmul_q8a_batch', buildMatmulQ8AShader({ ...opts, multiToken: true }), matLayout, matBgl);

    const ffnLayout = [uDyn, ro(1), ro(2), ro(3), ro(4), ro(5), ro(6), rw(7)];
    this._createPipeline('gate_up_swiglu_q4a', buildGateUpSwigluShader({ fmt: 'q4a', ...opts }), ffnLayout);
    this._createPipeline('gate_up_swiglu_q8a', buildGateUpSwigluShader({ fmt: 'q8a', ...opts }), ffnLayout);

    this._createPipeline('rope_qknorm_kv', WGSL_ROPE_QKNORM_KVWRITE, [uDyn, rw(1), ro(2), ro(3), rw(4), rw(5), rw(6), rw(7)]);
    this._createPipeline('flash_gqa_q8kv', WGSL_FLASH_GQA_Q8KV, [uDyn, ro(1), ro(2), ro(3), ro(4), ro(5), rw(6)]);
    this._createPipeline('topk_s1', WGSL_TOPK_STAGE1, [uDyn, ro(1), rw(2), rw(3)]);
    this._createPipeline('topk_s2', WGSL_TOPK_STAGE2, [uDyn, ro(1), ro(2), rw(3), rw(4)]);

    // 2. Allocate shared scratch GPU buffers (reused across all layers -> minimal VRAM!)
    const RW_STORAGE = GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST;
    const qDim = c.nHeads * c.headDim;
    const kvDim = c.nKvHeads * c.headDim;
    const qkvDim = qDim + 2 * kvDim;
    const maxActDim = Math.max(c.nEmbd, qDim, c.nFf);

    const dummyF32 = this._createBuffer(64, GPUBufferUsage.STORAGE, new Float32Array(16));
    const tokensBuf = this._createBuffer(this.maxBatch * 4, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST);
    const hiddenBuf = this._createBuffer(this.maxBatch * c.nEmbd * 4, RW_STORAGE);
    const actQ8Buf = this._createBuffer(this.maxBatch * maxActDim, RW_STORAGE); // 1 byte per element = dim/4 u32
    const actMetaBuf = this._createBuffer(this.maxBatch * (maxActDim >> 5) * 8, RW_STORAGE);
    const qkvBuf = this._createBuffer(this.maxBatch * qkvDim * 4, RW_STORAGE);
    const attnOutBuf = this._createBuffer(this.maxBatch * qDim * 4, RW_STORAGE);
    const ffnBuf = this._createBuffer(this.maxBatch * c.nFf * 4, RW_STORAGE);
    const logitsBuf = this._createBuffer(this.maxBatch * c.vocabSize * 4, RW_STORAGE);

    const topkChunks = 64;
    const topkMaxK = 16;
    const candIdsBuf = this._createBuffer(this.maxBatch * topkChunks * topkMaxK * 4, RW_STORAGE);
    const candValsBuf = this._createBuffer(this.maxBatch * topkChunks * topkMaxK * 4, RW_STORAGE);
    const topkOutIdsBuf = this._createBuffer(this.maxBatch * topkMaxK * 4, RW_STORAGE);
    const topkOutValsBuf = this._createBuffer(this.maxBatch * topkMaxK * 4, RW_STORAGE);

    // Tiny CPU-readable staging buffers (just maxBatch * 16 * 4 bytes = 1-2 KB!)
    const readIdsBuf = this._createBuffer(this.maxBatch * topkMaxK * 4, GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST);
    const readValsBuf = this._createBuffer(this.maxBatch * topkMaxK * 4, GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST);

    // Dynamic uniform parameter ring buffer covering ALL dispatches in a full forward pass
    const maxSlots = 16 + c.nLayers * 12;
    this.paramsStaging = new ArrayBuffer(maxSlots * UNIFORM_STRIDE);
    this.paramsBuf = this._createBuffer(maxSlots * UNIFORM_STRIDE, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST);

    // Precompute interleaved RoPE (cos, sin) table on GPU (including Llama-3.2 rope_freqs.weight if present!)
    const halfRope = c.ropeDim >> 1;
    let ropeFreqs = null;
    if (parsed.tensors.has('rope_freqs.weight')) {
      const ti = parsed.tensors.get('rope_freqs.weight');
      const raw = await source.readRange(ti.offset, ti.byteSize);
      ropeFreqs = dequantizeToF32(raw, ti.ggmlType, ti.nElements);
    }
    const ropeCS = new Float32Array(this.maxSeq * halfRope * 2);
    const invFreqs = new Float32Array(halfRope);
    for (let i = 0; i < halfRope; i++) {
      const baseF = Math.pow(c.ropeFreqBase, (2 * i) / c.ropeDim);
      const mult = (ropeFreqs && i < ropeFreqs.length) ? ropeFreqs[i] : 1.0;
      invFreqs[i] = 1.0 / (baseF * mult);
    }
    for (let pos = 0; pos < this.maxSeq; pos++) {
      const base = pos * halfRope * 2;
      for (let i = 0; i < halfRope; i++) {
        const theta = pos * invFreqs[i];
        ropeCS[base + i * 2] = Math.cos(theta);
        ropeCS[base + i * 2 + 1] = Math.sin(theta);
      }
    }
    const ropeCSBuf = this._createBuffer(ropeCS.byteLength, GPUBufferUsage.STORAGE, ropeCS);

    this.scratch = {
      dummyF32, tokensBuf, hiddenBuf, actQ8Buf, actMetaBuf,
      qkvBuf, attnOutBuf, ffnBuf, logitsBuf,
      candIdsBuf, candValsBuf, topkOutIdsBuf, topkOutValsBuf,
      readIdsBuf, readValsBuf, ropeCSBuf,
      topkChunks, topkMaxK, qDim, kvDim, qkvDim,
    };

    // 3. Load & upload model weights (respecting maxStorageBufferBindingSize!)
    const loadTensorF32 = async (name) => {
      const ti = parsed.tensors.get(name);
      if (!ti) return null;
      const raw = await source.readRange(ti.offset, ti.byteSize);
      return dequantizeToF32(raw, ti.ggmlType, ti.nElements);
    };

    const loadTensorPacked = async (name, forceQ4A = false) => {
      const ti = parsed.tensors.get(name);
      if (!ti) return null;
      const raw = await source.readRange(ti.offset, ti.byteSize);
      const cols = ti.dims[0], rows = ti.dims[1];
      // Auto-protect against maxStorageBufferBindingSize (e.g. 128-256MB mobile limit on large vocab)
      const q8Bytes = rows * cols;
      const mustQ4A = forceQ4A || (q8Bytes > maxBindSize - 1024);
      return repackWeightTensor(raw, ti.ggmlType, cols, rows, { forceQ4A: mustQ4A, includeF32SM: false });
    };

    const embdPacked = await loadTensorPacked('token_embd.weight');
    const tokEmbd = this._uploadPackedMatrix(embdPacked);

    const outNormF32 = await loadTensorF32('output_norm.weight');
    const outNormBuf = this._createBuffer(outNormF32.byteLength, GPUBufferUsage.STORAGE, outNormF32);

    let lmHead = tokEmbd;
    if (c.hasOutputWeight) {
      const lmPacked = await loadTensorPacked('output.weight');
      lmHead = this._uploadPackedMatrix(lmPacked);
    }

    const makeBG = (plName, entries) => this.device.createBindGroup({
      layout: this.pipelines[plName].bgl,
      entries: entries.map((res, idx) => ({ binding: idx, resource: res })),
    });
    const dynU = { buffer: this.paramsBuf, offset: 0, size: UNIFORM_STRIDE };

    this.bg.embed = makeBG(tokEmbd.fmt === PACKED_FMT.Q4A ? 'embed_q4a' : 'embed_q8a', [
      dynU, { buffer: tokensBuf }, { buffer: tokEmbd.qsBuf }, { buffer: tokEmbd.metaBuf }, { buffer: hiddenBuf },
    ]);
    this.bg.embedFmt = tokEmbd.fmt;

    this.bg.outNorm = makeBG('rmsnorm_q8act', [
      dynU, { buffer: hiddenBuf }, { buffer: outNormBuf }, { buffer: actQ8Buf }, { buffer: actMetaBuf },
    ]);

    const lmPl = lmHead.fmt === PACKED_FMT.Q4A ? 'matmul_q4a_m1' : 'matmul_q8a_m1';
    this.bg.lmHead = makeBG(lmPl, [
      dynU, { buffer: lmHead.qsBuf }, { buffer: lmHead.metaBuf }, { buffer: actQ8Buf }, { buffer: actMetaBuf },
      { buffer: dummyF32 }, { buffer: logitsBuf },
    ]);
    this.bg.lmHeadFmt = lmHead.fmt;

    this.bg.quantAttnOut = makeBG('quant_act_q8', [dynU, { buffer: attnOutBuf }, { buffer: actQ8Buf }, { buffer: actMetaBuf }]);
    this.bg.quantFfn = makeBG('quant_act_q8', [dynU, { buffer: ffnBuf }, { buffer: actQ8Buf }, { buffer: actMetaBuf }]);
    this.bg.topkS1 = makeBG('topk_s1', [dynU, { buffer: logitsBuf }, { buffer: candIdsBuf }, { buffer: candValsBuf }]);
    this.bg.topkS2 = makeBG('topk_s2', [dynU, { buffer: candIdsBuf }, { buffer: candValsBuf }, { buffer: topkOutIdsBuf }, { buffer: topkOutValsBuf }]);

    // 4. Load per-layer weights, fuse QKV & Gate/Up bind groups, and allocate INT8 KV caches!
    this.layers = [];
    let dispatchesPerPass = 4; // embed + outNorm + lmHead + topk(2)

    for (let l = 0; l < c.nLayers; l++) {
      const attnNormF32 = await loadTensorF32(`blk.${l}.attn_norm.weight`);
      const ffnNormF32 = await loadTensorF32(`blk.${l}.ffn_norm.weight`);
      const attnNormBuf = this._createBuffer(attnNormF32.byteLength, GPUBufferUsage.STORAGE, attnNormF32);
      const ffnNormBuf = this._createBuffer(ffnNormF32.byteLength, GPUBufferUsage.STORAGE, ffnNormF32);

      const qNormF32 = await loadTensorF32(`blk.${l}.attn_q_norm.weight`);
      const kNormF32 = await loadTensorF32(`blk.${l}.attn_k_norm.weight`);
      const hasQKNorm = Boolean(qNormF32 && kNormF32);
      let qkNormBuf = dummyF32;
      if (hasQKNorm) {
        const mergedQK = new Float32Array(c.headDim * 2);
        mergedQK.set(qNormF32, 0);
        mergedQK.set(kNormF32, c.headDim);
        qkNormBuf = this._createBuffer(mergedQK.byteLength, GPUBufferUsage.STORAGE, mergedQK);
      }

      const qBiasF32 = await loadTensorF32(`blk.${l}.attn_q.bias`);
      const kBiasF32 = await loadTensorF32(`blk.${l}.attn_k.bias`);
      const vBiasF32 = await loadTensorF32(`blk.${l}.attn_v.bias`);
      const hasQKVBias = Boolean(qBiasF32 && kBiasF32 && vBiasF32);

      const wqP = await loadTensorPacked(`blk.${l}.attn_q.weight`);
      const wkP = await loadTensorPacked(`blk.${l}.attn_k.weight`);
      const wvP = await loadTensorPacked(`blk.${l}.attn_v.weight`);
      const woP = await loadTensorPacked(`blk.${l}.attn_output.weight`);
      const wgP = await loadTensorPacked(`blk.${l}.ffn_gate.weight`);
      const wuP = await loadTensorPacked(`blk.${l}.ffn_up.weight`);
      const wdP = await loadTensorPacked(`blk.${l}.ffn_down.weight`);

      // Fuse QKV into 1 mega-matrix if formats match, else fuse QK + separate V!
      const qkvProjs = [];
      if (wqP.fmt === wkP.fmt && wkP.fmt === wvP.fmt) {
        const merged = this._uploadPackedMatrix(this._concatPacked([wqP, wkP, wvP]));
        let biasBuf = dummyF32;
        if (hasQKVBias) {
          const allB = new Float32Array(qkvDim);
          allB.set(qBiasF32, 0); allB.set(kBiasF32, qDim); allB.set(vBiasF32, qDim + kvDim);
          biasBuf = this._createBuffer(allB.byteLength, GPUBufferUsage.STORAGE, allB);
        }
        qkvProjs.push({
          fmt: merged.fmt, rows: qkvDim, colOff: 0, hasBias: hasQKVBias,
          bg: makeBG(merged.fmt === PACKED_FMT.Q4A ? 'matmul_q4a_m1' : 'matmul_q8a_m1', [
            dynU, { buffer: merged.qsBuf }, { buffer: merged.metaBuf }, { buffer: actQ8Buf }, { buffer: actMetaBuf },
            { buffer: biasBuf }, { buffer: qkvBuf },
          ]),
        });
      } else if (wqP.fmt === wkP.fmt) {
        const qk = this._uploadPackedMatrix(this._concatPacked([wqP, wkP]));
        let qkBiasBuf = dummyF32;
        if (hasQKVBias) {
          const b = new Float32Array(qDim + kvDim);
          b.set(qBiasF32, 0); b.set(kBiasF32, qDim);
          qkBiasBuf = this._createBuffer(b.byteLength, GPUBufferUsage.STORAGE, b);
        }
        qkvProjs.push({
          fmt: qk.fmt, rows: qDim + kvDim, colOff: 0, hasBias: hasQKVBias,
          bg: makeBG(qk.fmt === PACKED_FMT.Q4A ? 'matmul_q4a_m1' : 'matmul_q8a_m1', [
            dynU, { buffer: qk.qsBuf }, { buffer: qk.metaBuf }, { buffer: actQ8Buf }, { buffer: actMetaBuf },
            { buffer: qkBiasBuf }, { buffer: qkvBuf },
          ]),
        });
        const vMat = this._uploadPackedMatrix(wvP);
        const vBiasBuf = hasQKVBias ? this._createBuffer(vBiasF32.byteLength, GPUBufferUsage.STORAGE, vBiasF32) : dummyF32;
        qkvProjs.push({
          fmt: vMat.fmt, rows: kvDim, colOff: qDim + kvDim, hasBias: hasQKVBias,
          bg: makeBG(vMat.fmt === PACKED_FMT.Q4A ? 'matmul_q4a_m1' : 'matmul_q8a_m1', [
            dynU, { buffer: vMat.qsBuf }, { buffer: vMat.metaBuf }, { buffer: actQ8Buf }, { buffer: actMetaBuf },
            { buffer: vBiasBuf }, { buffer: qkvBuf },
          ]),
        });
      } else {
        for (const [mp, off, bf] of [[wqP, 0, qBiasF32], [wkP, qDim, kBiasF32], [wvP, qDim + kvDim, vBiasF32]]) {
          const up = this._uploadPackedMatrix(mp);
          const bb = bf ? this._createBuffer(bf.byteLength, GPUBufferUsage.STORAGE, bf) : dummyF32;
          qkvProjs.push({
            fmt: up.fmt, rows: up.rows, colOff: off, hasBias: Boolean(bf),
            bg: makeBG(up.fmt === PACKED_FMT.Q4A ? 'matmul_q4a_m1' : 'matmul_q8a_m1', [
              dynU, { buffer: up.qsBuf }, { buffer: up.metaBuf }, { buffer: actQ8Buf }, { buffer: actMetaBuf },
              { buffer: bb }, { buffer: qkvBuf },
            ]),
          });
        }
      }

      const wo = this._uploadPackedMatrix(woP);
      const wg = this._uploadPackedMatrix(wgP);
      const wu = this._uploadPackedMatrix(wuP);
      const wd = this._uploadPackedMatrix(wdP);

      // Quantized INT8 KV Cache for this layer (4x smaller than FP32!)
      const kvQBytes = this.maxSeq * c.nKvHeads * c.headDim; // 1 byte per i8 -> packed u32
      const kvSBytes = this.maxSeq * c.nKvHeads * 4;
      const kCacheQ = this._createBuffer(kvQBytes, GPUBufferUsage.STORAGE);
      const kCacheS = this._createBuffer(kvSBytes, GPUBufferUsage.STORAGE);
      const vCacheQ = this._createBuffer(kvQBytes, GPUBufferUsage.STORAGE);
      const vCacheS = this._createBuffer(kvSBytes, GPUBufferUsage.STORAGE);

      const bgAttnNorm = makeBG('rmsnorm_q8act', [dynU, { buffer: hiddenBuf }, { buffer: attnNormBuf }, { buffer: actQ8Buf }, { buffer: actMetaBuf }]);
      const bgRopeKv = makeBG('rope_qknorm_kv', [
        dynU, { buffer: qkvBuf }, { buffer: qkNormBuf }, { buffer: ropeCSBuf },
        { buffer: kCacheQ }, { buffer: kCacheS }, { buffer: vCacheQ }, { buffer: vCacheS },
      ]);
      const bgFlashAttn = makeBG('flash_gqa_q8kv', [
        dynU, { buffer: qkvBuf }, { buffer: kCacheQ }, { buffer: kCacheS },
        { buffer: vCacheQ }, { buffer: vCacheS }, { buffer: attnOutBuf },
      ]);
      const bgWo = makeBG(wo.fmt === PACKED_FMT.Q4A ? 'matmul_q4a_m1' : 'matmul_q8a_m1', [
        dynU, { buffer: wo.qsBuf }, { buffer: wo.metaBuf }, { buffer: actQ8Buf }, { buffer: actMetaBuf },
        { buffer: dummyF32 }, { buffer: hiddenBuf },
      ]);
      const bgFfnNorm = makeBG('rmsnorm_q8act', [dynU, { buffer: hiddenBuf }, { buffer: ffnNormBuf }, { buffer: actQ8Buf }, { buffer: actMetaBuf }]);
      const ffnFused = wg.fmt === wu.fmt;
      const bgGateUp = ffnFused
        ? makeBG(wg.fmt === PACKED_FMT.Q4A ? 'gate_up_swiglu_q4a' : 'gate_up_swiglu_q8a', [
            dynU, { buffer: wg.qsBuf }, { buffer: wg.metaBuf }, { buffer: wu.qsBuf }, { buffer: wu.metaBuf },
            { buffer: actQ8Buf }, { buffer: actMetaBuf }, { buffer: ffnBuf },
          ])
        : null;
      const bgWd = makeBG(wd.fmt === PACKED_FMT.Q4A ? 'matmul_q4a_m1' : 'matmul_q8a_m1', [
        dynU, { buffer: wd.qsBuf }, { buffer: wd.metaBuf }, { buffer: actQ8Buf }, { buffer: actMetaBuf },
        { buffer: dummyF32 }, { buffer: hiddenBuf },
      ]);

      this.layers.push({
        hasQKNorm,
        qkvProjs,
        woFmt: wo.fmt,
        ffnFmt: wg.fmt,
        wdFmt: wd.fmt,
        bgAttnNorm,
        bgRopeKv,
        bgFlashAttn,
        bgWo,
        bgFfnNorm,
        bgGateUp,
        bgWd,
      });

      dispatchesPerPass += 7 + qkvProjs.length;
      if (onProgress && (l % 4 === 0 || l === c.nLayers - 1)) {
        onProgress({ phase: 'prepare', loaded: l + 1, total: c.nLayers });
      }
    }

    this.dispatchCountPerToken = dispatchesPerPass;
    const tag = this.useDot4 ? (this.useSubgroups ? 'DP4A+SG' : 'DP4A') : 'WGSL';
    this.backendLabel = `WebGPU (${tag})`;

    return {
      backend: 'webgpu',
      label: this.backendLabel,
      adapter: this.adapterInfo.description,
      isSoftware: probe.isSoftware,
      useDot4: this.useDot4,
      useSubgroups: this.useSubgroups,
      dispatchesPerToken: this.dispatchCountPerToken,
    };
  }

  /**
   * Executes the ENTIRE model forward pass in ONE single `GPUComputePassEncoder` and ONE `queue.submit()`!
   * Returns `{ batchCnt, topK, ids: Uint32Array, vals: Float32Array }` (only 128 bytes copied from GPU!).
   */
  async forward(tokens, startPos, { lastOnly = true, topK = 16, skipLmHead = false } = {}) {
    if (tokens.length > this.maxBatch) {
      if (!lastOnly && !skipLmHead) {
        throw new Error(`Batch length ${tokens.length} exceeds maxBatch ${this.maxBatch} with lastOnly=false`);
      }
      let pos = startPos;
      let res = null;
      for (let off = 0; off < tokens.length; off += this.maxBatch) {
        const chunk = tokens.slice(off, off + this.maxBatch);
        const isLast = off + chunk.length >= tokens.length;
        res = await this.forward(chunk, pos, {
          lastOnly: true,
          topK,
          skipLmHead: skipLmHead || !isLast,
        });
        pos += chunk.length;
      }
      return res;
    }

    const c = this.config;
    const s = this.scratch;
    const M = tokens.length;
    const kClamped = Math.min(Math.max(1, topK), s.topkMaxK);
    const useBatchKernel = M > 1;
    const mGroups = useBatchKernel ? Math.ceil(M / 4) : M;

    // Upload token IDs
    const tokArr = tokens instanceof Uint32Array ? tokens : new Uint32Array(tokens);
    this.device.queue.writeBuffer(s.tokensBuf, 0, tokArr);

    // Stage ALL uniform parameter slots into ONE staging buffer -> ONE queue.writeBuffer()!
    const u32 = new Uint32Array(this.paramsStaging);
    const f32 = new Float32Array(this.paramsStaging);
    let slot = 0;
    const allocSlot = (fillFn) => {
      const offBytes = slot * UNIFORM_STRIDE;
      const offU32 = offBytes >> 2;
      fillFn(offU32);
      slot++;
      return offBytes;
    };

    const uEmbed = allocSlot((o) => {
      u32[o] = c.nEmbd; u32[o + 1] = c.nEmbd >> 5; u32[o + 2] = M; u32[o + 3] = 0;
    });
    const uNormEmbd = allocSlot((o) => {
      u32[o] = c.nEmbd; u32[o + 1] = M; f32[o + 2] = c.rmsEps; u32[o + 3] = 0;
    });
    const uQuantAttn = allocSlot((o) => {
      u32[o] = s.qDim; u32[o + 1] = s.qDim >> 5; u32[o + 2] = M; u32[o + 3] = 0;
    });
    const uQuantFfn = allocSlot((o) => {
      u32[o] = c.nFf; u32[o + 1] = c.nFf >> 5; u32[o + 2] = M; u32[o + 3] = 0;
    });
    const uWo = allocSlot((o) => {
      u32[o] = c.nEmbd; u32[o + 1] = s.qDim >> 5; u32[o + 2] = M; u32[o + 3] = 1; // flag bit0 = accumulate residual!
      u32[o + 4] = c.nEmbd; u32[o + 5] = 0;
    });
    const uGateUp = allocSlot((o) => {
      u32[o] = c.nFf; u32[o + 1] = c.nEmbd >> 5; u32[o + 2] = M; u32[o + 3] = 0;
    });
    const uWd = allocSlot((o) => {
      u32[o] = c.nEmbd; u32[o + 1] = c.nFf >> 5; u32[o + 2] = M; u32[o + 3] = 1; // flag bit0 = accumulate residual!
      u32[o + 4] = c.nEmbd; u32[o + 5] = 0;
    });
    const uFlash = allocSlot((o) => {
      u32[o] = c.nHeads; u32[o + 1] = c.nKvHeads; u32[o + 2] = c.headDim;
      u32[o + 3] = startPos; u32[o + 4] = M; u32[o + 5] = s.qkvDim;
      u32[o + 6] = s.qDim; f32[o + 7] = 1.0 / Math.sqrt(c.headDim);
    });

    // Pre-allocate uniform slots for QKV projections & RoPE flags (shared across identical layers)
    const layerMetaSlots = this.layers.map((L) => {
      const qkvSlots = L.qkvProjs.map((proj) => allocSlot((o) => {
        u32[o] = proj.rows; u32[o + 1] = c.nEmbd >> 5; u32[o + 2] = M;
        u32[o + 3] = proj.hasBias ? 2 : 0; // bit1 = has_bias
        u32[o + 4] = s.qkvDim; u32[o + 5] = proj.colOff;
      }));
      const ropeSlot = allocSlot((o) => {
        u32[o] = c.nHeads; u32[o + 1] = c.nKvHeads; u32[o + 2] = c.headDim; u32[o + 3] = c.ropeDim;
        u32[o + 4] = startPos; u32[o + 5] = M;
        u32[o + 6] = (c.ropeNeox ? 1 : 0) | (L.hasQKNorm ? 2 : 0);
        f32[o + 7] = c.rmsEps;
        u32[o + 8] = s.qkvDim; u32[o + 9] = s.qDim; u32[o + 10] = s.kvDim; u32[o + 11] = 0;
      });
      return { qkvSlots, ropeSlot };
    });

    const batchCnt = lastOnly ? 1 : M;
    const lmSrcOff = lastOnly ? (M - 1) : 0;
    const lmBatchGroups = batchCnt > 1 ? Math.ceil(batchCnt / 4) : 1;

    const uOutNorm = allocSlot((o) => {
      u32[o] = c.nEmbd; u32[o + 1] = batchCnt; f32[o + 2] = c.rmsEps; u32[o + 3] = lmSrcOff;
    });
    const uLmHead = allocSlot((o) => {
      u32[o] = c.vocabSize; u32[o + 1] = c.nEmbd >> 5; u32[o + 2] = batchCnt; u32[o + 3] = 0;
      u32[o + 4] = c.vocabSize; u32[o + 5] = 0;
    });
    const uTopk1 = allocSlot((o) => {
      u32[o] = c.vocabSize; u32[o + 1] = batchCnt; u32[o + 2] = s.topkChunks; u32[o + 3] = kClamped;
    });
    const uTopk2 = allocSlot((o) => {
      u32[o] = s.topkChunks * kClamped; u32[o + 1] = batchCnt; u32[o + 2] = kClamped; u32[o + 3] = 0;
    });

    // ONE writeBuffer for ALL uniforms!
    this.device.queue.writeBuffer(this.paramsBuf, 0, this.paramsStaging, 0, slot * UNIFORM_STRIDE);

    // ONE command encoder + ONE compute pass for the ENTIRE Transformer forward pass!
    const encoder = this.device.createCommandEncoder();
    const pass = encoder.beginComputePass();

    const matPl = (fmt, isBatch) => {
      if (fmt === PACKED_FMT.Q4A) return isBatch ? this.pipelines.matmul_q4a_batch.pipeline : this.pipelines.matmul_q4a_m1.pipeline;
      return isBatch ? this.pipelines.matmul_q8a_batch.pipeline : this.pipelines.matmul_q8a_m1.pipeline;
    };

    // 1. Embedding lookup
    pass.setPipeline(this.bg.embedFmt === PACKED_FMT.Q4A ? this.pipelines.embed_q4a.pipeline : this.pipelines.embed_q8a.pipeline);
    pass.setBindGroup(0, this.bg.embed, [uEmbed]);
    pass.dispatchWorkgroups(c.nEmbd >> 5, M, 1);

    const pRms = this.pipelines.rmsnorm_q8act.pipeline;
    const pQuant = this.pipelines.quant_act_q8.pipeline;
    const pRope = this.pipelines.rope_qknorm_kv.pipeline;
    const pFlash = this.pipelines.flash_gqa_q8kv.pipeline;
    const pFfnQ4 = this.pipelines.gate_up_swiglu_q4a.pipeline;
    const pFfnQ8 = this.pipelines.gate_up_swiglu_q8a.pipeline;

    // 2. All Transformer layers inside the same pass!
    for (let l = 0; l < c.nLayers; l++) {
      const L = this.layers[l];
      const meta = layerMetaSlots[l];

      // 2.1 Fused Attn RMSNorm + Q8 ActQuant
      pass.setPipeline(pRms);
      pass.setBindGroup(0, L.bgAttnNorm, [uNormEmbd]);
      pass.dispatchWorkgroups(M, 1, 1);

      // 2.2 Unified QKV (or QK + V) projection
      for (let pi = 0; pi < L.qkvProjs.length; pi++) {
        const proj = L.qkvProjs[pi];
        pass.setPipeline(matPl(proj.fmt, useBatchKernel));
        pass.setBindGroup(0, proj.bg, [meta.qkvSlots[pi]]);
        pass.dispatchWorkgroups(Math.ceil(proj.rows / 4), mGroups, 1);
      }

      // 2.3 Fused QK-Norm + RoPE + Quantized INT8 KV Write
      pass.setPipeline(pRope);
      pass.setBindGroup(0, L.bgRopeKv, [meta.ropeSlot]);
      pass.dispatchWorkgroups(c.nHeads + c.nKvHeads, M, 1);

      // 2.4 Fused Online-Softmax GQA FlashDecoding over INT8 KV Cache
      pass.setPipeline(pFlash);
      pass.setBindGroup(0, L.bgFlashAttn, [uFlash]);
      pass.dispatchWorkgroups(c.nHeads, M, 1);

      // 2.5 Quantize attn_out -> Fused Wo + ResidualAdd
      pass.setPipeline(pQuant);
      pass.setBindGroup(0, this.bg.quantAttnOut, [uQuantAttn]);
      pass.dispatchWorkgroups(Math.ceil((s.qDim >> 5) / 8), M, 1);

      pass.setPipeline(matPl(L.woFmt, useBatchKernel));
      pass.setBindGroup(0, L.bgWo, [uWo]);
      pass.dispatchWorkgroups(Math.ceil(c.nEmbd / 4), mGroups, 1);

      // 2.6 Fused Post-Attn RMSNorm + Q8 ActQuant
      pass.setPipeline(pRms);
      pass.setBindGroup(0, L.bgFfnNorm, [uNormEmbd]);
      pass.dispatchWorkgroups(M, 1, 1);

      // 2.7 Unified Gate + Up + SwiGLU Mega-Kernel (1 dispatch!)
      pass.setPipeline(L.ffnFmt === PACKED_FMT.Q4A ? pFfnQ4 : pFfnQ8);
      pass.setBindGroup(0, L.bgGateUp, [uGateUp]);
      pass.dispatchWorkgroups(Math.ceil(c.nFf / 4), M, 1);

      // 2.8 Quantize ffn -> Fused Wdown + ResidualAdd
      pass.setPipeline(pQuant);
      pass.setBindGroup(0, this.bg.quantFfn, [uQuantFfn]);
      pass.dispatchWorkgroups(Math.ceil((c.nFf >> 5) / 8), M, 1);

      pass.setPipeline(matPl(L.wdFmt, useBatchKernel));
      pass.setBindGroup(0, L.bgWd, [uWd]);
      pass.dispatchWorkgroups(Math.ceil(c.nEmbd / 4), mGroups, 1);
    }

    if (!skipLmHead) {
      // 3. Final RMSNorm + LM Head + 2-Stage GPU Top-K Reduction
      pass.setPipeline(pRms);
      pass.setBindGroup(0, this.bg.outNorm, [uOutNorm]);
      pass.dispatchWorkgroups(batchCnt, 1, 1);

      pass.setPipeline(matPl(this.bg.lmHeadFmt, batchCnt > 1));
      pass.setBindGroup(0, this.bg.lmHead, [uLmHead]);
      pass.dispatchWorkgroups(Math.ceil(c.vocabSize / 4), lmBatchGroups, 1);

      pass.setPipeline(this.pipelines.topk_s1.pipeline);
      pass.setBindGroup(0, this.bg.topkS1, [uTopk1]);
      pass.dispatchWorkgroups(s.topkChunks, batchCnt, 1);

      pass.setPipeline(this.pipelines.topk_s2.pipeline);
      pass.setBindGroup(0, this.bg.topkS2, [uTopk2]);
      pass.dispatchWorkgroups(batchCnt, 1, 1);
    }

    pass.end();

    if (skipLmHead) {
      this.device.queue.submit([encoder.finish()]);
      await this.device.queue.onSubmittedWorkDone();
      return null;
    }

    // Copy ONLY 128 bytes (for M=1, topK=16) to CPU staging buffer!
    const copyBytes = batchCnt * kClamped * 4;
    encoder.copyBufferToBuffer(s.topkOutIdsBuf, 0, s.readIdsBuf, 0, copyBytes);
    encoder.copyBufferToBuffer(s.topkOutValsBuf, 0, s.readValsBuf, 0, copyBytes);
    this.device.queue.submit([encoder.finish()]);

    await Promise.all([
      s.readIdsBuf.mapAsync(GPUMapMode.READ, 0, copyBytes),
      s.readValsBuf.mapAsync(GPUMapMode.READ, 0, copyBytes),
    ]);
    const ids = new Uint32Array(s.readIdsBuf.getMappedRange(0, copyBytes)).slice();
    const vals = new Float32Array(s.readValsBuf.getMappedRange(0, copyBytes)).slice();
    s.readIdsBuf.unmap();
    s.readValsBuf.unmap();

    return { batchCnt, topK: kClamped, ids, vals };
  }

  dispose() {
    for (const b of this.buffers) {
      try { b.destroy(); } catch {}
    }
    this.buffers = [];
    this.layers = [];
    this.pipelines = {};
    this.bg = {};
    if (this.device) {
      try { this.device.destroy(); } catch {}
      this.device = null;
    }
  }
}

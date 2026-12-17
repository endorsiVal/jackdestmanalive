/**
 * Dedicated Web Worker for the Rust WASM SIMD128 / Relaxed-SIMD LLM Engine.
 * Supports three operating roles seamlessly:
 *   1. 'single' : Full model in 1 worker (zero IPC per layer, 1 call per forward step).
 *   2. 'coord'  : Tensor-Parallel Coordinator (worker 0), holds direct MessagePorts to peer shards
 *                 (AND optional SharedArrayBuffer Atomics spin-barrier when crossOriginIsolated!).
 *   3. 'peer'   : Tensor-Parallel Shard (workers 1..P-1), computes 1/P of Attention, MLP, and LM Head.
 */

import { GGUFSource, dequantizeToF32 } from './gguf.js';

let ex = null;
let role = 'single';
let rank = 0;
let worldSize = 1;
let cfg = null;
let shard = null;
let peerPorts = [];
let coordPort = null;
let sab = null;
let sabCtrl = null;   // Int32Array
let sabF32 = null;    // Float32Array
let sabSlotFloats = 0;
let maxBatch = 32;

// SAB layout indices (Int32)
const CTRL_GEN = 0;        // monotonic task generation
const CTRL_CMD = 1;        // 1=embed, 2=attn, 3=mlp, 4=lm_head, 9=shutdown
const CTRL_LAYER = 2;
const CTRL_NTOK = 3;
const CTRL_POS = 4;
const CTRL_LAST_ONLY = 5;
const CTRL_TOPK = 6;
const CTRL_DONE_CNT = 7;
// Followed by token IDs at Int32[16..16+maxBatch] and peer topK results

function computeSlice(total, idx, count, align = 1) {
  const units = Math.floor(total / align);
  const base = Math.floor(units / count);
  const rem = units % count;
  const startUnits = idx * base + Math.min(idx, rem);
  const lenUnits = base + (idx < rem ? 1 : 0);
  return { start: startUnits * align, count: lenUnits * align };
}

function allocCopyU8(arr) {
  if (!arr || arr.byteLength === 0) return [0, 0];
  const ptr = ex.wasm_alloc(arr.byteLength, 16);
  new Uint8Array(ex.memory.buffer, ptr, arr.byteLength).set(
    new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength)
  );
  return [ptr, arr.byteLength];
}

function allocCopyF32(arr) {
  if (!arr || arr.length === 0) return [0, 0];
  const ptr = ex.wasm_alloc(arr.byteLength, 16);
  new Float32Array(ex.memory.buffer, ptr, arr.length).set(arr);
  return [ptr, arr.length];
}

async function initShard(msg) {
  role = msg.role;
  rank = msg.rank;
  worldSize = msg.worldSize;
  cfg = msg.config;
  maxBatch = msg.maxBatch || 32;
  const maxSeq = msg.maxSeq || 2048;

  if (msg.sab) {
    sab = msg.sab;
    sabCtrl = new Int32Array(sab, 0, 256);
    sabSlotFloats = maxBatch * cfg.nEmbd;
    // Float32 region starts at byte 4096 (aligned)
    sabF32 = new Float32Array(sab, 4096);
  }

  // Instantiate compiled WebAssembly module
  const instance = await WebAssembly.instantiate(msg.wasmModule, {});
  ex = instance.exports;

  // Compute balanced shard slices for this worker
  const kvSlice = computeSlice(cfg.nKvHeads, rank, worldSize, 1);
  const headsPerKv = cfg.nHeads / cfg.nKvHeads;
  const qStart = kvSlice.start * headsPerKv;
  const qCount = kvSlice.count * headsPerKv;
  const ffSlice = computeSlice(cfg.nFf, rank, worldSize, 32);
  const vocabSlice = computeSlice(cfg.vocabSize, rank, worldSize, 4);

  shard = {
    kvStart: kvSlice.start,
    kvCount: kvSlice.count,
    qStart,
    qCount,
    ffStart: ffSlice.start,
    ffCount: ffSlice.count,
    vocabStart: vocabSlice.start,
    vocabCount: vocabSlice.count,
  };

  ex.init_model(
    cfg.nEmbd, cfg.nHeads, cfg.nKvHeads, cfg.headDim, cfg.nLayers, cfg.nFf, cfg.vocabSize,
    maxSeq, maxBatch, cfg.ropeDim, cfg.ropeFreqBase, cfg.ropeNeox ? 1 : 0, cfg.rmsEps,
    shard.kvStart, shard.kvCount, shard.ffStart, shard.ffCount, shard.vocabStart, shard.vocabCount
  );

  // Open GGUF source (File handle or Uint8Array buffer)
  const src = msg.file
    ? GGUFSource.fromFile(msg.file)
    : GGUFSource.fromBuffer(msg.buffer);

  const tensors = new Map(msg.tensorEntries);

  async function loadVec(name, layer, kind, sliceStart = 0, sliceLen = -1) {
    const ti = tensors.get(name);
    if (!ti) return;
    const raw = await src.readRange(ti.offset, ti.byteSize);
    let f32 = dequantizeToF32(raw, ti.ggmlType, ti.nElements);
    if (sliceLen >= 0) {
      f32 = f32.subarray(sliceStart, sliceStart + sliceLen);
    }
    const [ptr, len] = allocCopyF32(f32);
    ex.set_vec_f32(layer, kind, ptr, len);
    ex.wasm_free(ptr, f32.byteLength, 16);
  }

  async function loadMatSlice(name, layer, kind, rowStart, outRows, colStart, outCols, forceQ4A = 0) {
    const ti = tensors.get(name);
    if (!ti) return;
    const srcCols = ti.dims[0];
    // For row-sliced tensors (colStart === 0 && outCols === srcCols), we can read ONLY the byte range for our rows!
    const isFullCols = colStart === 0 && outCols === srcCols;
    let raw;
    let effectiveRowStart = rowStart;
    if (isFullCols && (rowStart > 0 || outRows < ti.dims[1])) {
      const rowBytes = ti.byteSize / ti.dims[1];
      if (Number.isInteger(rowBytes)) {
        raw = await src.readRange(ti.offset + rowStart * rowBytes, outRows * rowBytes);
        effectiveRowStart = 0;
      } else {
        raw = await src.readRange(ti.offset, ti.byteSize);
      }
    } else {
      raw = await src.readRange(ti.offset, ti.byteSize);
    }
    const [rPtr, rLen] = allocCopyU8(raw);
    ex.load_matrix_gguf(
      layer, kind, ti.ggmlType, srcCols,
      effectiveRowStart, outRows, colStart, outCols,
      forceQ4A, rPtr, rLen
    );
    ex.wasm_free(rPtr, rLen, 16);
  }

  if (tensors.has('rope_freqs.weight')) {
    const ti = tensors.get('rope_freqs.weight');
    const raw = await src.readRange(ti.offset, ti.byteSize);
    const f32 = dequantizeToF32(raw, ti.ggmlType, ti.nElements);
    const [ptr, len] = allocCopyF32(f32);
    ex.set_rope_freqs(ptr, len, cfg.ropeFreqBase);
    ex.wasm_free(ptr, f32.byteLength, 16);
  }

  // Sharded vocab tables (zero duplication across workers!)
  const forceHeadQ4 = msg.forceHeadQ4 ? 1 : 0;
  await loadMatSlice('token_embd.weight', 0, 0, shard.vocabStart, shard.vocabCount, 0, cfg.nEmbd, forceHeadQ4);
  await loadVec('output_norm.weight', 0, 0);
  if (cfg.hasOutputWeight) {
    await loadMatSlice('output.weight', 0, 1, shard.vocabStart, shard.vocabCount, 0, cfg.nEmbd, forceHeadQ4);
  }

  const hd = cfg.headDim;
  for (let l = 0; l < cfg.nLayers; l++) {
    await loadVec(`blk.${l}.attn_norm.weight`, l, 1);
    await loadVec(`blk.${l}.ffn_norm.weight`, l, 2);
    await loadVec(`blk.${l}.attn_q_norm.weight`, l, 3);
    await loadVec(`blk.${l}.attn_k_norm.weight`, l, 4);
    await loadVec(`blk.${l}.attn_q.bias`, l, 5, shard.qStart * hd, shard.qCount * hd);
    await loadVec(`blk.${l}.attn_k.bias`, l, 6, shard.kvStart * hd, shard.kvCount * hd);
    await loadVec(`blk.${l}.attn_v.bias`, l, 7, shard.kvStart * hd, shard.kvCount * hd);

    // Row-sharded Q, K, V; Column-sharded O
    await loadMatSlice(`blk.${l}.attn_q.weight`, l, 2, shard.qStart * hd, shard.qCount * hd, 0, cfg.nEmbd);
    await loadMatSlice(`blk.${l}.attn_k.weight`, l, 3, shard.kvStart * hd, shard.kvCount * hd, 0, cfg.nEmbd);
    await loadMatSlice(`blk.${l}.attn_v.weight`, l, 4, shard.kvStart * hd, shard.kvCount * hd, 0, cfg.nEmbd);
    await loadMatSlice(`blk.${l}.attn_output.weight`, l, 5, 0, cfg.nEmbd, shard.qStart * hd, shard.qCount * hd);

    // Row-sharded Gate & Up; Column-sharded Down
    await loadMatSlice(`blk.${l}.ffn_gate.weight`, l, 6, shard.ffStart, shard.ffCount, 0, cfg.nEmbd);
    await loadMatSlice(`blk.${l}.ffn_up.weight`, l, 7, shard.ffStart, shard.ffCount, 0, cfg.nEmbd);
    await loadMatSlice(`blk.${l}.ffn_down.weight`, l, 8, 0, cfg.nEmbd, shard.ffStart, shard.ffCount);

    if (rank === 0 && (l % 4 === 0 || l === cfg.nLayers - 1)) {
      self.postMessage({ type: 'load_progress', layer: l + 1, totalLayers: cfg.nLayers });
    }
  }

  if (role === 'peer' && sabCtrl) {
    self.postMessage({ type: 'ready', rank, relaxed: ex.wasm_has_relaxed_simd() });
    runSabPeerLoop();
    return;
  }

  self.postMessage({ type: 'ready', rank, relaxed: ex.wasm_has_relaxed_simd() });
}

// ---------------------------------------------------------------------------
// Fast SharedArrayBuffer Spin-Wait Barrier Path (when crossOriginIsolated)
// ---------------------------------------------------------------------------

function sabWriteTopK(batchCnt, topK) {
  // Store topK (id, val) for this rank in sabF32 after the P+1 hidden/partial slots
  const baseF32 = (worldSize + 1) * sabSlotFloats + rank * maxBatch * 32;
  const ids = new Uint32Array(ex.memory.buffer, ex.get_topk_ids_ptr(), batchCnt * 16);
  const vals = new Float32Array(ex.memory.buffer, ex.get_topk_vals_ptr(), batchCnt * 16);
  const sabU32 = new Uint32Array(sab, 4096);
  for (let b = 0; b < batchCnt; b++) {
    for (let k = 0; k < topK; k++) {
      sabU32[baseF32 + b * 32 + k] = ids[b * 16 + k];
      sabF32[baseF32 + b * 32 + 16 + k] = vals[b * 16 + k];
    }
  }
}

function runSabPeerLoop() {
  let seenGen = 0;
  const nEmbd = cfg.nEmbd;
  const myPartialOff = (rank + 1) * sabSlotFloats;

  while (true) {
    // Hybrid spin-wait (burns <20us spin before sleeping via Atomics.wait -> ~2us wake latency!)
    let g = Atomics.load(sabCtrl, CTRL_GEN);
    let spins = 0;
    while (g === seenGen) {
      if (++spins > 2000) {
        Atomics.wait(sabCtrl, CTRL_GEN, seenGen);
        spins = 0;
      }
      g = Atomics.load(sabCtrl, CTRL_GEN);
    }
    seenGen = g;

    const cmd = Atomics.load(sabCtrl, CTRL_CMD);
    if (cmd === 9) break;

    const layer = Atomics.load(sabCtrl, CTRL_LAYER);
    const nt = Atomics.load(sabCtrl, CTRL_NTOK);
    const pos = Atomics.load(sabCtrl, CTRL_POS);
    const lastOnly = Atomics.load(sabCtrl, CTRL_LAST_ONLY);
    const topK = Atomics.load(sabCtrl, CTRL_TOPK);
    const vecLen = nt * nEmbd;

    if (cmd === 1) {
      // Embed tokens -> write local hidden into myPartialOff
      const tv = new Uint32Array(ex.memory.buffer, ex.get_tokens_ptr(), nt);
      for (let i = 0; i < nt; i++) tv[i] = sabCtrl[16 + i];
      ex.embed_tokens(nt);
      const hv = new Float32Array(ex.memory.buffer, ex.get_hidden_ptr(), vecLen);
      sabF32.set(hv, myPartialOff);
    } else if (cmd === 2) {
      // Read reduced hidden from slot 0, compute layer_attn, write partial to myPartialOff
      const hv = new Float32Array(ex.memory.buffer, ex.get_hidden_ptr(), vecLen);
      hv.set(sabF32.subarray(0, vecLen));
      ex.layer_attn(layer, nt, pos);
      const pv = new Float32Array(ex.memory.buffer, ex.get_partial_ptr(), vecLen);
      sabF32.set(pv, myPartialOff);
    } else if (cmd === 3) {
      const hv = new Float32Array(ex.memory.buffer, ex.get_hidden_ptr(), vecLen);
      hv.set(sabF32.subarray(0, vecLen));
      ex.layer_mlp(layer, nt);
      const pv = new Float32Array(ex.memory.buffer, ex.get_partial_ptr(), vecLen);
      sabF32.set(pv, myPartialOff);
    } else if (cmd === 4) {
      const hv = new Float32Array(ex.memory.buffer, ex.get_hidden_ptr(), vecLen);
      hv.set(sabF32.subarray(0, vecLen));
      ex.compute_lm_head(nt, lastOnly, topK);
      const batchCnt = lastOnly ? 1 : nt;
      sabWriteTopK(batchCnt, topK);
    }

    if (Atomics.add(sabCtrl, CTRL_DONE_CNT, 1) + 1 === worldSize - 1) {
      Atomics.notify(sabCtrl, CTRL_DONE_CNT, 1);
    }
  }
}

function sabDispatchAndWait(cmd, layer, nt, pos, lastOnly, topK, localFn) {
  Atomics.store(sabCtrl, CTRL_CMD, cmd);
  Atomics.store(sabCtrl, CTRL_LAYER, layer);
  Atomics.store(sabCtrl, CTRL_NTOK, nt);
  Atomics.store(sabCtrl, CTRL_POS, pos);
  Atomics.store(sabCtrl, CTRL_LAST_ONLY, lastOnly);
  Atomics.store(sabCtrl, CTRL_TOPK, topK);
  Atomics.store(sabCtrl, CTRL_DONE_CNT, 0);
  Atomics.add(sabCtrl, CTRL_GEN, 1);
  Atomics.notify(sabCtrl, CTRL_GEN);

  // Execute rank 0's own shard IN PARALLEL with peers!
  localFn();

  // Wait for peers
  const target = worldSize - 1;
  let spins = 0;
  while (true) {
    const cur = Atomics.load(sabCtrl, CTRL_DONE_CNT);
    if (cur >= target) break;
    if (++spins > 4000) {
      Atomics.wait(sabCtrl, CTRL_DONE_CNT, cur, 10);
      spins = 0;
    }
  }
}

function forwardCoordSab(tokens, startPos, lastOnly, topK, skipLmHead) {
  const nt = tokens.length;
  const nEmbd = cfg.nEmbd;
  const vecLen = nt * nEmbd;

  // 1. Parallel sharded token embedding lookup
  for (let i = 0; i < nt; i++) sabCtrl[16 + i] = tokens[i];
  const tv = new Uint32Array(ex.memory.buffer, ex.get_tokens_ptr(), nt);
  for (let i = 0; i < nt; i++) tv[i] = tokens[i];

  sabDispatchAndWait(1, 0, nt, startPos, 0, 0, () => {
    ex.embed_tokens(nt);
  });

  // Sum embedding vectors (exactly one shard has nonzero row for each token) into slot 0
  const hv0 = new Float32Array(ex.memory.buffer, ex.get_hidden_ptr(), vecLen);
  for (let i = 0; i < vecLen; i++) {
    let s = hv0[i];
    for (let p = 1; p < worldSize; p++) {
      s += sabF32[(p + 1) * sabSlotFloats + i];
    }
    hv0[i] = s;
    sabF32[i] = s;
  }

  // 2. Layers: parallel Attention -> All-Reduce -> parallel MLP -> All-Reduce
  for (let l = 0; l < cfg.nLayers; l++) {
    sabDispatchAndWait(2, l, nt, startPos, 0, 0, () => {
      ex.layer_attn(l, nt, startPos);
    });
    const pv0 = new Float32Array(ex.memory.buffer, ex.get_partial_ptr(), vecLen);
    const hv = new Float32Array(ex.memory.buffer, ex.get_hidden_ptr(), vecLen);
    for (let i = 0; i < vecLen; i++) {
      let s = hv[i] + pv0[i];
      for (let p = 1; p < worldSize; p++) {
        s += sabF32[(p + 1) * sabSlotFloats + i];
      }
      hv[i] = s;
      sabF32[i] = s;
    }

    sabDispatchAndWait(3, l, nt, startPos, 0, 0, () => {
      ex.layer_mlp(l, nt);
    });
    const mv0 = new Float32Array(ex.memory.buffer, ex.get_partial_ptr(), vecLen);
    for (let i = 0; i < vecLen; i++) {
      let s = hv[i] + mv0[i];
      for (let p = 1; p < worldSize; p++) {
        s += sabF32[(p + 1) * sabSlotFloats + i];
      }
      hv[i] = s;
      sabF32[i] = s;
    }
  }

  if (skipLmHead) return null;

  // 3. Parallel sharded LM Head -> merge Top-K across shards (zero full-vocab transfer!)
  sabDispatchAndWait(4, 0, nt, startPos, lastOnly ? 1 : 0, topK, () => {
    ex.compute_lm_head(nt, lastOnly ? 1 : 0, topK);
  });

  const batchCnt = lastOnly ? 1 : nt;
  return mergeSabTopK(batchCnt, topK);
}

function mergeSabTopK(batchCnt, topK) {
  const sabU32 = new Uint32Array(sab, 4096);
  const localIds = new Uint32Array(ex.memory.buffer, ex.get_topk_ids_ptr(), batchCnt * 16);
  const localVals = new Float32Array(ex.memory.buffer, ex.get_topk_vals_ptr(), batchCnt * 16);
  const outIds = new Uint32Array(batchCnt * topK);
  const outVals = new Float32Array(batchCnt * topK);

  for (let b = 0; b < batchCnt; b++) {
    const cands = [];
    for (let k = 0; k < topK; k++) {
      cands.push({ id: localIds[b * 16 + k], val: localVals[b * 16 + k] });
    }
    for (let p = 1; p < worldSize; p++) {
      const baseF32 = (worldSize + 1) * sabSlotFloats + p * maxBatch * 32;
      for (let k = 0; k < topK; k++) {
        cands.push({
          id: sabU32[baseF32 + b * 32 + k],
          val: sabF32[baseF32 + b * 32 + 16 + k],
        });
      }
    }
    cands.sort((a, b_) => b_.val - a.val);
    for (let k = 0; k < topK; k++) {
      outIds[b * topK + k] = cands[k].id;
      outVals[b * topK + k] = cands[k].val;
    }
  }
  return { batchCnt, topK, ids: outIds, vals: outVals };
}

// ---------------------------------------------------------------------------
// Headerless MessageChannel Tensor-Parallel Path (Works on GitHub Pages with NO COOP/COEP!)
// ---------------------------------------------------------------------------

function peerCallAll(payloadBuilder) {
  return Promise.all(
    peerPorts.map((port, idx) => new Promise((resolve) => {
      port.onmessage = (ev) => resolve(ev.data);
      const { msg, transfer } = payloadBuilder(idx);
      port.postMessage(msg, transfer || []);
    }))
  );
}

async function forwardCoordPorts(tokens, startPos, lastOnly, topK, skipLmHead) {
  const nt = tokens.length;
  const nEmbd = cfg.nEmbd;
  const vecLen = nt * nEmbd;

  // 1. Parallel sharded embedding
  const embedPromise = peerCallAll(() => ({
    msg: { cmd: 'embed', tokens },
  }));
  const tv = new Uint32Array(ex.memory.buffer, ex.get_tokens_ptr(), nt);
  for (let i = 0; i < nt; i++) tv[i] = tokens[i];
  ex.embed_tokens(nt);
  const embedReplies = await embedPromise;

  const hv0 = new Float32Array(ex.memory.buffer, ex.get_hidden_ptr(), vecLen);
  for (const rep of embedReplies) {
    const p = rep.vec;
    for (let i = 0; i < vecLen; i++) hv0[i] += p[i];
  }

  // Reusable hidden copy for broadcasting
  const hiddenCopy = new Float32Array(vecLen);

  // 2. Layers
  for (let l = 0; l < cfg.nLayers; l++) {
    hiddenCopy.set(new Float32Array(ex.memory.buffer, ex.get_hidden_ptr(), vecLen));
    const attnPromise = peerCallAll(() => {
      const buf = hiddenCopy.slice();
      return { msg: { cmd: 'attn', layer: l, nt, pos: startPos, hidden: buf }, transfer: [buf.buffer] };
    });
    ex.layer_attn(l, nt, startPos);
    const attnReplies = await attnPromise;

    const hv = new Float32Array(ex.memory.buffer, ex.get_hidden_ptr(), vecLen);
    const pv0 = new Float32Array(ex.memory.buffer, ex.get_partial_ptr(), vecLen);
    for (let i = 0; i < vecLen; i++) hv[i] += pv0[i];
    for (const rep of attnReplies) {
      const p = rep.vec;
      for (let i = 0; i < vecLen; i++) hv[i] += p[i];
    }

    hiddenCopy.set(hv);
    const mlpPromise = peerCallAll(() => {
      const buf = hiddenCopy.slice();
      return { msg: { cmd: 'mlp', layer: l, nt, hidden: buf }, transfer: [buf.buffer] };
    });
    ex.layer_mlp(l, nt);
    const mlpReplies = await mlpPromise;

    const hv2 = new Float32Array(ex.memory.buffer, ex.get_hidden_ptr(), vecLen);
    const mv0 = new Float32Array(ex.memory.buffer, ex.get_partial_ptr(), vecLen);
    for (let i = 0; i < vecLen; i++) hv2[i] += mv0[i];
    for (const rep of mlpReplies) {
      const p = rep.vec;
      for (let i = 0; i < vecLen; i++) hv2[i] += p[i];
    }
  }

  if (skipLmHead) return null;

  // 3. Parallel sharded LM Head
  hiddenCopy.set(new Float32Array(ex.memory.buffer, ex.get_hidden_ptr(), vecLen));
  const lmPromise = peerCallAll(() => {
    const buf = hiddenCopy.slice();
    return { msg: { cmd: 'lm', nt, lastOnly: lastOnly ? 1 : 0, topK, hidden: buf }, transfer: [buf.buffer] };
  });
  ex.compute_lm_head(nt, lastOnly ? 1 : 0, topK);
  const lmReplies = await lmPromise;

  const batchCnt = lastOnly ? 1 : nt;
  const localIds = new Uint32Array(ex.memory.buffer, ex.get_topk_ids_ptr(), batchCnt * 16);
  const localVals = new Float32Array(ex.memory.buffer, ex.get_topk_vals_ptr(), batchCnt * 16);
  const outIds = new Uint32Array(batchCnt * topK);
  const outVals = new Float32Array(batchCnt * topK);

  for (let b = 0; b < batchCnt; b++) {
    const cands = [];
    for (let k = 0; k < topK; k++) {
      cands.push({ id: localIds[b * 16 + k], val: localVals[b * 16 + k] });
    }
    for (const rep of lmReplies) {
      for (let k = 0; k < topK; k++) {
        cands.push({ id: rep.ids[b * topK + k], val: rep.vals[b * topK + k] });
      }
    }
    cands.sort((a, b_) => b_.val - a.val);
    for (let k = 0; k < topK; k++) {
      outIds[b * topK + k] = cands[k].id;
      outVals[b * topK + k] = cands[k].val;
    }
  }
  return { batchCnt, topK, ids: outIds, vals: outVals };
}

function attachPeerPort(port) {
  coordPort = port;
  coordPort.onmessage = (ev) => {
    const m = ev.data;
    const nEmbd = cfg.nEmbd;
    if (m.cmd === 'embed') {
      const nt = m.tokens.length;
      const tv = new Uint32Array(ex.memory.buffer, ex.get_tokens_ptr(), nt);
      for (let i = 0; i < nt; i++) tv[i] = m.tokens[i];
      ex.embed_tokens(nt);
      const vec = new Float32Array(ex.memory.buffer, ex.get_hidden_ptr(), nt * nEmbd).slice();
      coordPort.postMessage({ vec }, [vec.buffer]);
    } else if (m.cmd === 'attn') {
      const vecLen = m.nt * nEmbd;
      new Float32Array(ex.memory.buffer, ex.get_hidden_ptr(), vecLen).set(m.hidden);
      ex.layer_attn(m.layer, m.nt, m.pos);
      const vec = new Float32Array(ex.memory.buffer, ex.get_partial_ptr(), vecLen).slice();
      coordPort.postMessage({ vec }, [vec.buffer]);
    } else if (m.cmd === 'mlp') {
      const vecLen = m.nt * nEmbd;
      new Float32Array(ex.memory.buffer, ex.get_hidden_ptr(), vecLen).set(m.hidden);
      ex.layer_mlp(m.layer, m.nt);
      const vec = new Float32Array(ex.memory.buffer, ex.get_partial_ptr(), vecLen).slice();
      coordPort.postMessage({ vec }, [vec.buffer]);
    } else if (m.cmd === 'lm') {
      const vecLen = m.nt * nEmbd;
      new Float32Array(ex.memory.buffer, ex.get_hidden_ptr(), vecLen).set(m.hidden);
      ex.compute_lm_head(m.nt, m.lastOnly, m.topK);
      const batchCnt = m.lastOnly ? 1 : m.nt;
      const ids = new Uint32Array(batchCnt * m.topK);
      const vals = new Float32Array(batchCnt * m.topK);
      const srcIds = new Uint32Array(ex.memory.buffer, ex.get_topk_ids_ptr(), batchCnt * 16);
      const srcVals = new Float32Array(ex.memory.buffer, ex.get_topk_vals_ptr(), batchCnt * 16);
      for (let b = 0; b < batchCnt; b++) {
        for (let k = 0; k < m.topK; k++) {
          ids[b * m.topK + k] = srcIds[b * 16 + k];
          vals[b * m.topK + k] = srcVals[b * 16 + k];
        }
      }
      coordPort.postMessage({ ids, vals }, [ids.buffer, vals.buffer]);
    }
  };
}

// ---------------------------------------------------------------------------
// Single-Worker Direct Execution
// ---------------------------------------------------------------------------

function forwardSingle(tokens, startPos, lastOnly, topK, skipLmHead) {
  const nt = tokens.length;
  const tv = new Uint32Array(ex.memory.buffer, ex.get_tokens_ptr(), nt);
  for (let i = 0; i < nt; i++) tv[i] = tokens[i];
  if (skipLmHead) {
    ex.forward_layers_only(nt, startPos);
    return null;
  }
  ex.forward_full(nt, startPos, lastOnly ? 1 : 0, topK);
  const batchCnt = lastOnly ? 1 : nt;
  const srcIds = new Uint32Array(ex.memory.buffer, ex.get_topk_ids_ptr(), batchCnt * 16);
  const srcVals = new Float32Array(ex.memory.buffer, ex.get_topk_vals_ptr(), batchCnt * 16);
  const ids = new Uint32Array(batchCnt * topK);
  const vals = new Float32Array(batchCnt * topK);
  for (let b = 0; b < batchCnt; b++) {
    for (let k = 0; k < topK; k++) {
      ids[b * topK + k] = srcIds[b * 16 + k];
      vals[b * topK + k] = srcVals[b * 16 + k];
    }
  }
  return { batchCnt, topK, ids, vals };
}

// ---------------------------------------------------------------------------
// Main Message Handler
// ---------------------------------------------------------------------------

self.onmessage = async (ev) => {
  const msg = ev.data;
  try {
    if (msg.type === 'connect_peers') {
      peerPorts = msg.ports || [];
      self.postMessage({ type: 'peers_connected' });
      return;
    }
    if (msg.type === 'connect_coord') {
      attachPeerPort(msg.port);
      self.postMessage({ type: 'coord_connected' });
      return;
    }
    if (msg.type === 'init') {
      await initShard(msg);
      return;
    }
    if (msg.type === 'forward') {
      const { reqId, tokens, startPos, lastOnly, topK, skipLmHead } = msg;
      let res;
      if (role === 'single') {
        res = forwardSingle(tokens, startPos, lastOnly, topK, skipLmHead);
      } else if (role === 'coord') {
        res = sabCtrl
          ? forwardCoordSab(tokens, startPos, lastOnly, topK, skipLmHead)
          : await forwardCoordPorts(tokens, startPos, lastOnly, topK, skipLmHead);
      }
      if (res) {
        self.postMessage({ type: 'forward_done', reqId, ...res }, [res.ids.buffer, res.vals.buffer]);
      } else {
        self.postMessage({ type: 'forward_done', reqId, batchCnt: 0 });
      }
      return;
    }
    if (msg.type === 'bench_matvec') {
      const { reqId, batchSizes, iters } = msg;
      const out = {};
      for (const m of batchSizes) {
        ex.bench_layer0_matvec(m, 3);
        const t0 = performance.now();
        ex.bench_layer0_matvec(m, iters);
        out[`M${m}`] = (performance.now() - t0) / iters;
      }
      self.postMessage({ type: 'bench_done', reqId, out });
      return;
    }
    if (msg.type === 'shutdown') {
      if (role === 'coord' && sabCtrl) {
        Atomics.store(sabCtrl, CTRL_CMD, 9);
        Atomics.add(sabCtrl, CTRL_GEN, 1);
        Atomics.notify(sabCtrl, CTRL_GEN);
      }
      self.close();
    }
  } catch (err) {
    self.postMessage({ type: 'error', reqId: msg.reqId, message: err && err.message ? err.message : String(err) });
  }
};

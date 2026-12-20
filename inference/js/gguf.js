/**
 * Zero-dependency GGUF v2/v3 Binary Parser, Parallel Streaming OPFS Cache Loader,
 * and Unified Split-Plane Aligned Repacker (Q4A / Q8A / F32).
 *
 * Novel Split-Plane Aligned Affine-32 Format (Q4A):
 *   Every 32-weight block is separated into two 100%-aligned Structure-of-Arrays planes:
 *     - qsPlane: Uint8Array, 16 bytes per 32-weight block (128-bit vec4<u32> aligned!)
 *       Split-half nibble order: byte[j] = q[j] | (q[j+16] << 4) for j in 0..15, q in [0..15].
 *       Zero lane shuffles for BOTH WebGPU dot4I8Packed AND WASM SIMD128 relaxed_dot_i8x16_i7x16_add!
 *     - smPlane: Uint32Array, 1 u32 per block = pack2x16float(scale, bias) where w = scale * q + bias.
 *       Losslessly unifies GGML Q4_0 (bias = -8*d), Q4_1 (bias = +m), and Q4_K (per-subblock d*sc, -dmin*mn)!
 *
 * Split-Plane Aligned Q8 Format (Q8A):
 *   Used for high-precision tensors (Q5_0, Q5_1, Q5_K, Q6_K, Q8_0, F16, BF16):
 *     - qsPlane: Int8Array, 32 bytes per 32-weight block (256-bit aligned!)
 *     - scPlane: Float32Array, 1 f32 scale per 32-weight block.
 */

export const GGML_TYPE = {
  F32: 0,
  F16: 1,
  Q4_0: 2,
  Q4_1: 3,
  Q5_0: 6,
  Q5_1: 7,
  Q8_0: 8,
  Q8_1: 9,
  Q2_K: 10,
  Q3_K: 11,
  Q4_K: 12,
  Q5_K: 13,
  Q6_K: 14,
  Q8_K: 15,
  BF16: 30,
};

export const GGML_TYPE_INFO = {
  [GGML_TYPE.F32]:  { name: 'F32',  blockSize: 1,   typeSize: 4 },
  [GGML_TYPE.F16]:  { name: 'F16',  blockSize: 1,   typeSize: 2 },
  [GGML_TYPE.BF16]: { name: 'BF16', blockSize: 1,   typeSize: 2 },
  [GGML_TYPE.Q4_0]: { name: 'Q4_0', blockSize: 32,  typeSize: 18 },
  [GGML_TYPE.Q4_1]: { name: 'Q4_1', blockSize: 32,  typeSize: 20 },
  [GGML_TYPE.Q5_0]: { name: 'Q5_0', blockSize: 32,  typeSize: 22 },
  [GGML_TYPE.Q5_1]: { name: 'Q5_1', blockSize: 32,  typeSize: 24 },
  [GGML_TYPE.Q8_0]: { name: 'Q8_0', blockSize: 32,  typeSize: 34 },
  [GGML_TYPE.Q4_K]: { name: 'Q4_K', blockSize: 256, typeSize: 144 },
  [GGML_TYPE.Q5_K]: { name: 'Q5_K', blockSize: 256, typeSize: 176 },
  [GGML_TYPE.Q6_K]: { name: 'Q6_K', blockSize: 256, typeSize: 210 },
};

export const PACKED_FMT = {
  F32: 0,
  Q4A: 1,
  Q8A: 2,
};

// Precomputed fast IEEE 754 float16 -> float32 lookup table (65536 entries, 256 KB)
const F16_TO_F32 = new Float32Array(65536);
(function initF16Table() {
  const buf = new ArrayBuffer(4);
  const u32 = new Uint32Array(buf);
  const f32 = new Float32Array(buf);
  for (let i = 0; i < 65536; i++) {
    const s = (i >> 15) & 1;
    const e = (i >> 10) & 0x1f;
    const m = i & 0x3ff;
    if (e === 0) {
      if (m === 0) {
        u32[0] = s << 31;
      } else {
        let mant = m;
        let exp = -14;
        while ((mant & 0x400) === 0) {
          mant <<= 1;
          exp--;
        }
        mant &= 0x3ff;
        u32[0] = (s << 31) | ((exp + 127) << 23) | (mant << 13);
      }
    } else if (e === 31) {
      u32[0] = (s << 31) | 0x7f800000 | (m << 13);
    } else {
      u32[0] = (s << 31) | ((e + 112) << 23) | (m << 13);
    }
    F16_TO_F32[i] = f32[0];
  }
})();

export function f16ToF32(h) {
  return F16_TO_F32[h & 0xffff];
}

const _f32Buf = new ArrayBuffer(4);
const _f32View = new Float32Array(_f32Buf);
const _u32View = new Uint32Array(_f32Buf);

export function f32ToF16(val) {
  _f32View[0] = val;
  const x = _u32View[0];
  const sign = (x >> 16) & 0x8000;
  let exp = ((x >> 23) & 0xff) - 127;
  let mant = x & 0x7fffff;
  if (exp === 128) {
    return sign | 0x7c00 | (mant ? 1 : 0);
  }
  if (exp > 15) return sign | 0x7bff; // clamp to max finite f16 instead of Inf
  if (exp < -24) return sign;
  if (exp < -14) {
    mant |= 0x800000;
    const shift = -14 - exp + 13;
    return sign | ((mant + (1 << (shift - 1))) >> shift);
  }
  const hExp = (exp + 15) << 10;
  const hMant = (mant + 0x1000) >> 13;
  return sign | (hExp + hMant);
}

export function pack2x16Float(a, b) {
  return (f32ToF16(a) | (f32ToF16(b) << 16)) >>> 0;
}

export function bf16ToF32(b) {
  _u32View[0] = (b & 0xffff) << 16;
  return _f32View[0];
}

export function tensorByteSize(ggmlType, nElements) {
  const info = GGML_TYPE_INFO[ggmlType];
  if (!info) throw new Error(`Unsupported GGML tensor type: ${ggmlType}`);
  if (nElements % info.blockSize !== 0) {
    throw new Error(`Element count ${nElements} not divisible by block size ${info.blockSize}`);
  }
  return (nElements / info.blockSize) * info.typeSize;
}

const textDecoder = new TextDecoder('utf-8');

/**
 * Parses GGUF v2/v3 header (metadata + tensor table) from an ArrayBuffer or Uint8Array.
 * If the provided buffer is too short to hold the entire header, throws `{ code: 'NEED_MORE_BYTES' }`.
 */
export function parseGGUFHeader(buffer) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let pos = 0;

  function ensure(n) {
    if (pos + n > bytes.byteLength) {
      const err = new Error('NEED_MORE_BYTES');
      err.code = 'NEED_MORE_BYTES';
      err.needed = pos + n;
      throw err;
    }
  }

  ensure(24);
  if (bytes[0] !== 0x47 || bytes[1] !== 0x47 || bytes[2] !== 0x55 || bytes[3] !== 0x46) {
    throw new Error('Invalid GGUF magic header');
  }
  pos = 4;
  const version = dv.getUint32(pos, true); pos += 4;
  if (version < 2 || version > 3) {
    throw new Error(`Unsupported GGUF version: ${version}`);
  }
  const tensorCount = Number(dv.getBigUint64(pos, true)); pos += 8;
  const metadataKVCount = Number(dv.getBigUint64(pos, true)); pos += 8;

  function readString() {
    ensure(8);
    const len = Number(dv.getBigUint64(pos, true)); pos += 8;
    ensure(len);
    const str = textDecoder.decode(bytes.subarray(pos, pos + len));
    pos += len;
    return str;
  }

  function readValue(vtype) {
    switch (vtype) {
      case 0: ensure(1); return bytes[pos++];
      case 1: ensure(1); { const v = dv.getInt8(pos); pos += 1; return v; }
      case 2: ensure(2); { const v = dv.getUint16(pos, true); pos += 2; return v; }
      case 3: ensure(2); { const v = dv.getInt16(pos, true); pos += 2; return v; }
      case 4: ensure(4); { const v = dv.getUint32(pos, true); pos += 4; return v; }
      case 5: ensure(4); { const v = dv.getInt32(pos, true); pos += 4; return v; }
      case 6: ensure(4); { const v = dv.getFloat32(pos, true); pos += 4; return v; }
      case 7: ensure(1); return bytes[pos++] !== 0;
      case 8: return readString();
      case 9: {
        ensure(12);
        const elemType = dv.getUint32(pos, true); pos += 4;
        const count = Number(dv.getBigUint64(pos, true)); pos += 8;
        if (elemType === 8) {
          const arr = new Array(count);
          for (let i = 0; i < count; i++) arr[i] = readString();
          return arr;
        }
        if (elemType === 6) {
          ensure(count * 4);
          const arr = new Float32Array(count);
          for (let i = 0; i < count; i++) {
            arr[i] = dv.getFloat32(pos, true);
            pos += 4;
          }
          return arr;
        }
        if (elemType === 5) {
          ensure(count * 4);
          const arr = new Int32Array(count);
          for (let i = 0; i < count; i++) {
            arr[i] = dv.getInt32(pos, true);
            pos += 4;
          }
          return arr;
        }
        if (elemType === 4) {
          ensure(count * 4);
          const arr = new Uint32Array(count);
          for (let i = 0; i < count; i++) {
            arr[i] = dv.getUint32(pos, true);
            pos += 4;
          }
          return arr;
        }
        const arr = new Array(count);
        for (let i = 0; i < count; i++) arr[i] = readValue(elemType);
        return arr;
      }
      case 10: ensure(8); { const v = Number(dv.getBigUint64(pos, true)); pos += 8; return v; }
      case 11: ensure(8); { const v = Number(dv.getBigInt64(pos, true)); pos += 8; return v; }
      case 12: ensure(8); { const v = dv.getFloat64(pos, true); pos += 8; return v; }
      default:
        throw new Error(`Unknown GGUF metadata type: ${vtype}`);
    }
  }

  const metadata = Object.create(null);
  for (let i = 0; i < metadataKVCount; i++) {
    const key = readString();
    ensure(4);
    const vtype = dv.getUint32(pos, true); pos += 4;
    metadata[key] = readValue(vtype);
  }

  const tensors = new Map();
  const tensorList = new Array(tensorCount);
  for (let i = 0; i < tensorCount; i++) {
    const name = readString();
    ensure(4);
    const nDims = dv.getUint32(pos, true); pos += 4;
    ensure(nDims * 8 + 12);
    const dims = new Array(nDims);
    let nElements = 1;
    for (let d = 0; d < nDims; d++) {
      const dim = Number(dv.getBigUint64(pos, true)); pos += 8;
      dims[d] = dim;
      nElements *= dim;
    }
    const ggmlType = dv.getUint32(pos, true); pos += 4;
    const relOffset = Number(dv.getBigUint64(pos, true)); pos += 8;
    const byteSize = tensorByteSize(ggmlType, nElements);
    const info = { name, dims, nElements, ggmlType, relOffset, byteSize };
    tensors.set(name, info);
    tensorList[i] = info;
  }

  const alignment = metadata['general.alignment'] || 32;
  const dataOffset = Math.ceil(pos / alignment) * alignment;
  for (const t of tensorList) {
    t.offset = dataOffset + t.relOffset;
  }

  const arch = metadata['general.architecture'] || 'llama';
  const getA = (suffix, defVal) => {
    const k = `${arch}.${suffix}`;
    return metadata[k] !== undefined ? metadata[k] : defVal;
  };

  const nEmbd = getA('embedding_length', 0);
  const nHeads = getA('attention.head_count', 0);
  const nKvHeads = getA('attention.head_count_kv', nHeads);
  const headDim = getA('attention.key_length', Math.floor(nEmbd / nHeads));
  const valueDim = getA('attention.value_length', headDim);
  const nLayers = getA('block_count', 0);
  const nFf = getA('feed_forward_length', 0);
  const vocabSize = metadata['tokenizer.ggml.tokens'] ? metadata['tokenizer.ggml.tokens'].length : 0;
  const ropeDim = getA('rope.dimension_count', headDim);
  const ropeFreqBase = getA('rope.freq_base', 10000.0);
  const rmsEps = getA('attention.layer_norm_rms_epsilon', 1e-5);
  const contextLength = getA('context_length', 2048);

  // GGUF convention: llama/smollm2 use interleaved NORM RoPE (0), qwen2/qwen3/gemma/phi3 use split-half NEOX RoPE (2)
  const ropeNeox = (arch === 'qwen2' || arch === 'qwen3' || arch === 'gemma' || arch === 'gemma2' || arch === 'gemma3' || arch === 'phi3' || arch === 'starcoder2' || arch === 'gptneox');

  const config = {
    arch,
    name: metadata['general.name'] || arch,
    nEmbd,
    nHeads,
    nKvHeads,
    headDim,
    valueDim,
    nLayers,
    nFf,
    vocabSize,
    ropeDim,
    ropeFreqBase,
    rmsEps,
    contextLength,
    ropeNeox,
    hasOutputWeight: tensors.has('output.weight'),
    hasQKNorm: tensors.has('blk.0.attn_q_norm.weight'),
    hasQKVBias: tensors.has('blk.0.attn_q.bias'),
    hasRopeFreqs: tensors.has('rope_freqs.weight'),
  };

  return { version, metadata, tensors, tensorList, dataOffset, config };
}

/**
 * Dequantize any GGML tensor directly into Float32Array (used for 1D norms, biases, rope_freqs, and testing).
 */
export function dequantizeToF32(srcBytes, ggmlType, nElements) {
  const out = new Float32Array(nElements);
  const dv = new DataView(srcBytes.buffer, srcBytes.byteOffset, srcBytes.byteLength);

  if (ggmlType === GGML_TYPE.F32) {
    for (let i = 0; i < nElements; i++) out[i] = dv.getFloat32(i * 4, true);
    return out;
  }
  if (ggmlType === GGML_TYPE.F16) {
    for (let i = 0; i < nElements; i++) out[i] = F16_TO_F32[dv.getUint16(i * 2, true)];
    return out;
  }
  if (ggmlType === GGML_TYPE.BF16) {
    for (let i = 0; i < nElements; i++) out[i] = bf16ToF32(dv.getUint16(i * 2, true));
    return out;
  }
  if (ggmlType === GGML_TYPE.Q4_0) {
    const nb = nElements >> 5;
    for (let b = 0; b < nb; b++) {
      const off = b * 18;
      const d = F16_TO_F32[dv.getUint16(off, true)];
      const base = b << 5;
      for (let j = 0; j < 16; j++) {
        const byte = srcBytes[off + 2 + j];
        out[base + j] = d * ((byte & 0x0f) - 8);
        out[base + j + 16] = d * ((byte >> 4) - 8);
      }
    }
    return out;
  }
  if (ggmlType === GGML_TYPE.Q4_1) {
    const nb = nElements >> 5;
    for (let b = 0; b < nb; b++) {
      const off = b * 20;
      const d = F16_TO_F32[dv.getUint16(off, true)];
      const m = F16_TO_F32[dv.getUint16(off + 2, true)];
      const base = b << 5;
      for (let j = 0; j < 16; j++) {
        const byte = srcBytes[off + 4 + j];
        out[base + j] = d * (byte & 0x0f) + m;
        out[base + j + 16] = d * (byte >> 4) + m;
      }
    }
    return out;
  }
  if (ggmlType === GGML_TYPE.Q5_0) {
    const nb = nElements >> 5;
    for (let b = 0; b < nb; b++) {
      const off = b * 22;
      const d = F16_TO_F32[dv.getUint16(off, true)];
      const qh = dv.getUint32(off + 2, true);
      const base = b << 5;
      for (let j = 0; j < 16; j++) {
        const byte = srcBytes[off + 6 + j];
        const xh0 = ((qh >>> j) & 1) << 4;
        const xh1 = ((qh >>> (j + 16)) & 1) << 4;
        out[base + j] = d * (((byte & 0x0f) | xh0) - 16);
        out[base + j + 16] = d * (((byte >> 4) | xh1) - 16);
      }
    }
    return out;
  }
  if (ggmlType === GGML_TYPE.Q5_1) {
    const nb = nElements >> 5;
    for (let b = 0; b < nb; b++) {
      const off = b * 24;
      const d = F16_TO_F32[dv.getUint16(off, true)];
      const m = F16_TO_F32[dv.getUint16(off + 2, true)];
      const qh = dv.getUint32(off + 4, true);
      const base = b << 5;
      for (let j = 0; j < 16; j++) {
        const byte = srcBytes[off + 8 + j];
        const xh0 = ((qh >>> j) & 1) << 4;
        const xh1 = ((qh >>> (j + 16)) & 1) << 4;
        out[base + j] = d * ((byte & 0x0f) | xh0) + m;
        out[base + j + 16] = d * ((byte >> 4) | xh1) + m;
      }
    }
    return out;
  }
  if (ggmlType === GGML_TYPE.Q8_0) {
    const nb = nElements >> 5;
    for (let b = 0; b < nb; b++) {
      const off = b * 34;
      const d = F16_TO_F32[dv.getUint16(off, true)];
      const base = b << 5;
      for (let j = 0; j < 32; j++) {
        const q = (srcBytes[off + 2 + j] << 24) >> 24;
        out[base + j] = d * q;
      }
    }
    return out;
  }
  if (ggmlType === GGML_TYPE.Q4_K) {
    const nb = nElements >> 8;
    for (let b = 0; b < nb; b++) {
      const off = b * 144;
      const d = F16_TO_F32[dv.getUint16(off, true)];
      const dmin = F16_TO_F32[dv.getUint16(off + 2, true)];
      const scOff = off + 4;
      const qsOff = off + 16;
      const base = b << 8;
      let is = 0;
      for (let c = 0; c < 4; c++) {
        const [sc0, m0] = getScaleMinK4(is, srcBytes, scOff);
        const [sc1, m1] = getScaleMinK4(is + 1, srcBytes, scOff);
        const d1 = d * sc0, min1 = dmin * m0;
        const d2 = d * sc1, min2 = dmin * m1;
        const qBase = qsOff + c * 32;
        const oBase = base + c * 64;
        for (let l = 0; l < 32; l++) {
          const byte = srcBytes[qBase + l];
          out[oBase + l] = d1 * (byte & 0x0f) - min1;
          out[oBase + 32 + l] = d2 * (byte >> 4) - min2;
        }
        is += 2;
      }
    }
    return out;
  }
  if (ggmlType === GGML_TYPE.Q5_K) {
    const nb = nElements >> 8;
    for (let b = 0; b < nb; b++) {
      const off = b * 176;
      const d = F16_TO_F32[dv.getUint16(off, true)];
      const dmin = F16_TO_F32[dv.getUint16(off + 2, true)];
      const scOff = off + 4;
      const qhOff = off + 16;
      const qsOff = off + 48;
      const base = b << 8;
      let is = 0;
      for (let c = 0; c < 4; c++) {
        const [sc0, m0] = getScaleMinK4(is, srcBytes, scOff);
        const [sc1, m1] = getScaleMinK4(is + 1, srcBytes, scOff);
        const d1 = d * sc0, min1 = dmin * m0;
        const d2 = d * sc1, min2 = dmin * m1;
        const u1 = 1 << (2 * c);
        const u2 = 1 << (2 * c + 1);
        const qBase = qsOff + c * 32;
        const oBase = base + c * 64;
        for (let l = 0; l < 32; l++) {
          const byte = srcBytes[qBase + l];
          const qh = srcBytes[qhOff + l];
          out[oBase + l] = d1 * ((byte & 0x0f) + ((qh & u1) ? 16 : 0)) - min1;
          out[oBase + 32 + l] = d2 * ((byte >> 4) + ((qh & u2) ? 16 : 0)) - min2;
        }
        is += 2;
      }
    }
    return out;
  }
  if (ggmlType === GGML_TYPE.Q6_K) {
    const nb = nElements >> 8;
    for (let b = 0; b < nb; b++) {
      const off = b * 210;
      const qlOff = off;
      const qhOff = off + 128;
      const scOff = off + 192;
      const d = F16_TO_F32[dv.getUint16(off + 208, true)];
      const base = b << 8;
      for (let h = 0; h < 2; h++) {
        const ql = qlOff + h * 64;
        const qh = qhOff + h * 32;
        const sc = scOff + h * 8;
        const oBase = base + h * 128;
        for (let l = 0; l < 32; l++) {
          const is = l >> 4;
          const qhB = srcBytes[qh + l];
          const ql0 = srcBytes[ql + l];
          const ql1 = srcBytes[ql + l + 32];
          const q1 = ((ql0 & 0x0f) | (((qhB >> 0) & 3) << 4)) - 32;
          const q2 = ((ql1 & 0x0f) | (((qhB >> 2) & 3) << 4)) - 32;
          const q3 = ((ql0 >> 4) | (((qhB >> 4) & 3) << 4)) - 32;
          const q4 = ((ql1 >> 4) | (((qhB >> 6) & 3) << 4)) - 32;
          const s0 = (srcBytes[sc + is + 0] << 24) >> 24;
          const s2 = (srcBytes[sc + is + 2] << 24) >> 24;
          const s4 = (srcBytes[sc + is + 4] << 24) >> 24;
          const s6 = (srcBytes[sc + is + 6] << 24) >> 24;
          out[oBase + l]      = d * s0 * q1;
          out[oBase + l + 32] = d * s2 * q2;
          out[oBase + l + 64] = d * s4 * q3;
          out[oBase + l + 96] = d * s6 * q4;
        }
      }
    }
    return out;
  }
  throw new Error(`Unsupported GGML dequantization type: ${ggmlType}`);
}

function getScaleMinK4(j, bytes, scOff) {
  if (j < 4) {
    return [bytes[scOff + j] & 63, bytes[scOff + j + 4] & 63];
  }
  const sc = (bytes[scOff + j + 4] & 0x0f) | ((bytes[scOff + j - 4] >> 6) << 4);
  const mn = (bytes[scOff + j + 4] >> 4) | ((bytes[scOff + j] >> 6) << 4);
  return [sc, mn];
}

/**
 * Unified Load-Time Repacker: converts ANY GGML 2D weight matrix into our
 * 100%-aligned Split-Plane Q4A (for 4-bit weights) or Q8A (for 5/6/8/16-bit weights).
 *
 * Optionally forceQ4A=true compresses 5/6/8-bit tensors into Q4A when memory budget
 * (e.g. WebGPU maxBufferSize) requires smaller buffers.
 *
 * Returns:
 *   Q4A: { fmt: PACKED_FMT.Q4A, rows, cols, qs: Uint8Array(rows*(cols/2)), sm: Uint32Array(rows*(cols/32)), scalesF32?: Float32Array, biasesF32?: Float32Array }
 *   Q8A: { fmt: PACKED_FMT.Q8A, rows, cols, qs: Int8Array(rows*cols), sc: Float32Array(rows*(cols/32)) }
 */
export function repackWeightTensor(srcBytes, ggmlType, cols, rows, { forceQ4A = false, includeF32SM = true } = {}) {
  const nElements = rows * cols;
  if (cols % 32 !== 0) {
    throw new Error(`Matrix inner dimension ${cols} must be divisible by 32`);
  }
  const nBlocks = nElements >>> 5;
  const dv = new DataView(srcBytes.buffer, srcBytes.byteOffset, srcBytes.byteLength);

  // Fast lossless path: Q4_0 -> Q4A (100% mathematically identical!)
  if (ggmlType === GGML_TYPE.Q4_0) {
    const qs = new Uint8Array(nBlocks * 16);
    const sm = new Uint32Array(nBlocks);
    const scalesF32 = includeF32SM ? new Float32Array(nBlocks) : null;
    const biasesF32 = includeF32SM ? new Float32Array(nBlocks) : null;
    for (let b = 0; b < nBlocks; b++) {
      const off = b * 18;
      const d = F16_TO_F32[dv.getUint16(off, true)];
      const bias = -8.0 * d;
      sm[b] = pack2x16Float(d, bias);
      if (includeF32SM) { scalesF32[b] = d; biasesF32[b] = bias; }
      qs.set(srcBytes.subarray(off + 2, off + 18), b << 4);
    }
    return { fmt: PACKED_FMT.Q4A, rows, cols, qs, sm, scalesF32, biasesF32 };
  }

  // Fast lossless path: Q4_1 -> Q4A (100% mathematically identical!)
  if (ggmlType === GGML_TYPE.Q4_1) {
    const qs = new Uint8Array(nBlocks * 16);
    const sm = new Uint32Array(nBlocks);
    const scalesF32 = includeF32SM ? new Float32Array(nBlocks) : null;
    const biasesF32 = includeF32SM ? new Float32Array(nBlocks) : null;
    for (let b = 0; b < nBlocks; b++) {
      const off = b * 20;
      const d = F16_TO_F32[dv.getUint16(off, true)];
      const m = F16_TO_F32[dv.getUint16(off + 2, true)];
      sm[b] = pack2x16Float(d, m);
      if (includeF32SM) { scalesF32[b] = d; biasesF32[b] = m; }
      qs.set(srcBytes.subarray(off + 4, off + 20), b << 4);
    }
    return { fmt: PACKED_FMT.Q4A, rows, cols, qs, sm, scalesF32, biasesF32 };
  }

  // Fast lossless path: Q4_K -> Q4A (100% mathematically identical to Q4_K, zero runtime 6-bit unpacking!)
  if (ggmlType === GGML_TYPE.Q4_K) {
    const qs = new Uint8Array(nBlocks * 16);
    const sm = new Uint32Array(nBlocks);
    const scalesF32 = includeF32SM ? new Float32Array(nBlocks) : null;
    const biasesF32 = includeF32SM ? new Float32Array(nBlocks) : null;
    const nSuper = nElements >>> 8;
    for (let sb = 0; sb < nSuper; sb++) {
      const off = sb * 144;
      const d = F16_TO_F32[dv.getUint16(off, true)];
      const dmin = F16_TO_F32[dv.getUint16(off + 2, true)];
      const scOff = off + 4;
      const qsOff = off + 16;
      const blockBase = sb << 3; // 8 sub-blocks of 32 per superblock
      for (let c = 0; c < 4; c++) {
        const is0 = c << 1;
        const is1 = is0 + 1;
        const [sc0, m0] = getScaleMinK4(is0, srcBytes, scOff);
        const [sc1, m1] = getScaleMinK4(is1, srcBytes, scOff);
        const d0 = d * sc0, b0 = -(dmin * m0);
        const d1 = d * sc1, b1 = -(dmin * m1);
        const blk0 = blockBase + is0;
        const blk1 = blockBase + is1;
        sm[blk0] = pack2x16Float(d0, b0);
        sm[blk1] = pack2x16Float(d1, b1);
        if (includeF32SM) {
          scalesF32[blk0] = d0; biasesF32[blk0] = b0;
          scalesF32[blk1] = d1; biasesF32[blk1] = b1;
        }
        const srcC = qsOff + (c << 5);
        const dst0 = blk0 << 4;
        const dst1 = blk1 << 4;
        for (let l = 0; l < 16; l++) {
          const a = srcBytes[srcC + l];
          const b = srcBytes[srcC + l + 16];
          qs[dst0 + l] = (a & 0x0f) | ((b & 0x0f) << 4);
          qs[dst1 + l] = (a >> 4) | (b & 0xf0);
        }
      }
    }
    return { fmt: PACKED_FMT.Q4A, rows, cols, qs, sm, scalesF32, biasesF32 };
  }

  // Fast lossless path: Q8_0 -> Q8A (unless forceQ4A requested)
  if (ggmlType === GGML_TYPE.Q8_0 && !forceQ4A) {
    const qs = new Int8Array(nElements);
    const sc = new Float32Array(nBlocks);
    const qsU8 = new Uint8Array(qs.buffer);
    for (let b = 0; b < nBlocks; b++) {
      const off = b * 34;
      sc[b] = F16_TO_F32[dv.getUint16(off, true)];
      qsU8.set(srcBytes.subarray(off + 2, off + 34), b << 5);
    }
    return { fmt: PACKED_FMT.Q8A, rows, cols, qs, sc };
  }

  // High-precision general path for Q5_0, Q5_1, Q5_K, Q6_K, F16, BF16, F32:
  // Stream block-by-block into Q8A (or Q4A if forceQ4A) without allocating giant full-tensor F32!
  const tmp32 = new Float32Array(32);
  const tmp256 = new Float32Array(256);

  if (forceQ4A) {
    const qs = new Uint8Array(nBlocks * 16);
    const sm = new Uint32Array(nBlocks);
    const scalesF32 = includeF32SM ? new Float32Array(nBlocks) : null;
    const biasesF32 = includeF32SM ? new Float32Array(nBlocks) : null;

    const quantBlockQ4A = (arr, start, blkIdx) => {
      let vmin = arr[start], vmax = arr[start];
      for (let i = 1; i < 32; i++) {
        const v = arr[start + i];
        if (v < vmin) vmin = v;
        if (v > vmax) vmax = v;
      }
      const scale = (vmax - vmin) / 15.0;
      const invScale = scale > 0 ? 1.0 / scale : 0.0;
      sm[blkIdx] = pack2x16Float(scale, vmin);
      if (includeF32SM) { scalesF32[blkIdx] = scale; biasesF32[blkIdx] = vmin; }
      const dst = blkIdx << 4;
      for (let j = 0; j < 16; j++) {
        let q0 = Math.round((arr[start + j] - vmin) * invScale);
        let q1 = Math.round((arr[start + j + 16] - vmin) * invScale);
        if (q0 < 0) q0 = 0; else if (q0 > 15) q0 = 15;
        if (q1 < 0) q1 = 0; else if (q1 > 15) q1 = 15;
        qs[dst + j] = q0 | (q1 << 4);
      }
    };

    streamDequantBlocks(srcBytes, dv, ggmlType, nElements, tmp32, tmp256, quantBlockQ4A);
    return { fmt: PACKED_FMT.Q4A, rows, cols, qs, sm, scalesF32, biasesF32 };
  }

  // Default for Q5_0, Q5_1, Q5_K, Q6_K, F16, BF16, F32 -> Q8A (preserves full 5/6-bit quality!)
  const qs = new Int8Array(nElements);
  const sc = new Float32Array(nBlocks);

  const quantBlockQ8A = (arr, start, blkIdx) => {
    let amax = 0.0;
    for (let i = 0; i < 32; i++) {
      const a = Math.abs(arr[start + i]);
      if (a > amax) amax = a;
    }
    const d = amax / 127.0;
    const invD = d > 0 ? 127.0 / amax : 0.0;
    sc[blkIdx] = d;
    const dst = blkIdx << 5;
    for (let i = 0; i < 32; i++) {
      let q = Math.round(arr[start + i] * invD);
      if (q > 127) q = 127; else if (q < -127) q = -127;
      qs[dst + i] = q;
    }
  };

  streamDequantBlocks(srcBytes, dv, ggmlType, nElements, tmp32, tmp256, quantBlockQ8A);
  return { fmt: PACKED_FMT.Q8A, rows, cols, qs, sc };
}

function streamDequantBlocks(srcBytes, dv, ggmlType, nElements, tmp32, tmp256, onBlock32) {
  const nBlocks = nElements >>> 5;
  if (ggmlType === GGML_TYPE.F32) {
    for (let b = 0; b < nBlocks; b++) {
      const off = b * 128;
      for (let i = 0; i < 32; i++) tmp32[i] = dv.getFloat32(off + i * 4, true);
      onBlock32(tmp32, 0, b);
    }
    return;
  }
  if (ggmlType === GGML_TYPE.F16) {
    for (let b = 0; b < nBlocks; b++) {
      const off = b * 64;
      for (let i = 0; i < 32; i++) tmp32[i] = F16_TO_F32[dv.getUint16(off + i * 2, true)];
      onBlock32(tmp32, 0, b);
    }
    return;
  }
  if (ggmlType === GGML_TYPE.BF16) {
    for (let b = 0; b < nBlocks; b++) {
      const off = b * 64;
      for (let i = 0; i < 32; i++) tmp32[i] = bf16ToF32(dv.getUint16(off + i * 2, true));
      onBlock32(tmp32, 0, b);
    }
    return;
  }
  if (ggmlType === GGML_TYPE.Q8_0) {
    for (let b = 0; b < nBlocks; b++) {
      const off = b * 34;
      const d = F16_TO_F32[dv.getUint16(off, true)];
      for (let j = 0; j < 32; j++) tmp32[j] = d * ((srcBytes[off + 2 + j] << 24) >> 24);
      onBlock32(tmp32, 0, b);
    }
    return;
  }
  if (ggmlType === GGML_TYPE.Q5_0) {
    for (let b = 0; b < nBlocks; b++) {
      const off = b * 22;
      const d = F16_TO_F32[dv.getUint16(off, true)];
      const qh = dv.getUint32(off + 2, true);
      for (let j = 0; j < 16; j++) {
        const byte = srcBytes[off + 6 + j];
        tmp32[j] = d * (((byte & 0x0f) | (((qh >>> j) & 1) << 4)) - 16);
        tmp32[j + 16] = d * (((byte >> 4) | (((qh >>> (j + 16)) & 1) << 4)) - 16);
      }
      onBlock32(tmp32, 0, b);
    }
    return;
  }
  if (ggmlType === GGML_TYPE.Q5_1) {
    for (let b = 0; b < nBlocks; b++) {
      const off = b * 24;
      const d = F16_TO_F32[dv.getUint16(off, true)];
      const m = F16_TO_F32[dv.getUint16(off + 2, true)];
      const qh = dv.getUint32(off + 4, true);
      for (let j = 0; j < 16; j++) {
        const byte = srcBytes[off + 8 + j];
        tmp32[j] = d * ((byte & 0x0f) | (((qh >>> j) & 1) << 4)) + m;
        tmp32[j + 16] = d * ((byte >> 4) | (((qh >>> (j + 16)) & 1) << 4)) + m;
      }
      onBlock32(tmp32, 0, b);
    }
    return;
  }
  if (ggmlType === GGML_TYPE.Q5_K) {
    const nSuper = nElements >>> 8;
    for (let sb = 0; sb < nSuper; sb++) {
      const off = sb * 176;
      const d = F16_TO_F32[dv.getUint16(off, true)];
      const dmin = F16_TO_F32[dv.getUint16(off + 2, true)];
      const scOff = off + 4;
      const qhOff = off + 16;
      const qsOff = off + 48;
      let is = 0;
      for (let c = 0; c < 4; c++) {
        const [sc0, m0] = getScaleMinK4(is, srcBytes, scOff);
        const [sc1, m1] = getScaleMinK4(is + 1, srcBytes, scOff);
        const d1 = d * sc0, min1 = dmin * m0;
        const d2 = d * sc1, min2 = dmin * m1;
        const u1 = 1 << (2 * c), u2 = 1 << (2 * c + 1);
        const qBase = qsOff + c * 32;
        for (let l = 0; l < 32; l++) {
          const byte = srcBytes[qBase + l];
          const qh = srcBytes[qhOff + l];
          tmp256[c * 64 + l] = d1 * ((byte & 0x0f) + ((qh & u1) ? 16 : 0)) - min1;
          tmp256[c * 64 + 32 + l] = d2 * ((byte >> 4) + ((qh & u2) ? 16 : 0)) - min2;
        }
        is += 2;
      }
      const blkBase = sb << 3;
      for (let k = 0; k < 8; k++) onBlock32(tmp256, k << 5, blkBase + k);
    }
    return;
  }
  if (ggmlType === GGML_TYPE.Q6_K) {
    const nSuper = nElements >>> 8;
    for (let sb = 0; sb < nSuper; sb++) {
      const off = sb * 210;
      const qlOff = off, qhOff = off + 128, scOff = off + 192;
      const d = F16_TO_F32[dv.getUint16(off + 208, true)];
      for (let h = 0; h < 2; h++) {
        const ql = qlOff + h * 64, qh = qhOff + h * 32, sc = scOff + h * 8;
        const oBase = h * 128;
        for (let l = 0; l < 32; l++) {
          const is = l >> 4;
          const qhB = srcBytes[qh + l];
          const ql0 = srcBytes[ql + l];
          const ql1 = srcBytes[ql + l + 32];
          tmp256[oBase + l]      = d * ((srcBytes[sc + is + 0] << 24) >> 24) * (((ql0 & 0x0f) | (((qhB >> 0) & 3) << 4)) - 32);
          tmp256[oBase + l + 32] = d * ((srcBytes[sc + is + 2] << 24) >> 24) * (((ql1 & 0x0f) | (((qhB >> 2) & 3) << 4)) - 32);
          tmp256[oBase + l + 64] = d * ((srcBytes[sc + is + 4] << 24) >> 24) * (((ql0 >> 4)   | (((qhB >> 4) & 3) << 4)) - 32);
          tmp256[oBase + l + 96] = d * ((srcBytes[sc + is + 6] << 24) >> 24) * (((ql1 >> 4)   | (((qhB >> 6) & 3) << 4)) - 32);
        }
      }
      const blkBase = sb << 3;
      for (let k = 0; k < 8; k++) onBlock32(tmp256, k << 5, blkBase + k);
    }
    return;
  }
  throw new Error(`Unsupported GGML tensor type for repacking: ${ggmlType}`);
}

/**
 * OPFS-backed Parallel HTTP Range Loader + Local File Adapter.
 * Exposes a uniform random-access `readRange(offset, length)` and `streamAll` interface
 * so tensors can be loaded and repacked with low peak memory AND cached permanently offline in OPFS!
 */
export class GGUFSource {
  constructor({ type, file, url, cacheKey, totalSize, buffer }) {
    this.type = type; // 'memory' | 'file' | 'opfs' | 'http'
    this.file = file || null;
    this.url = url || null;
    this.cacheKey = cacheKey || null;
    this.totalSize = totalSize || (buffer ? buffer.byteLength : file ? file.size : 0);
    this.buffer = buffer || null;
  }

  static fromBuffer(buffer) {
    const u8 = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    return new GGUFSource({ type: 'memory', buffer: u8, totalSize: u8.byteLength });
  }

  static fromFile(file) {
    return new GGUFSource({ type: 'file', file, totalSize: file.size });
  }

  /**
   * Opens a remote Hugging Face GGUF URL with OPFS persistence & parallel 4-stream HTTP Range downloading.
   */
  static async fromURL(url, cacheKey, expectedSize, onProgress, signal) {
    const safeName = `${cacheKey.replace(/[^a-zA-Z0-9._-]/g, '_')}.gguf`;

    // 1. Check OPFS cache first (instant offline load!)
    if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.getDirectory) {
      try {
        const root = await navigator.storage.getDirectory();
        const dir = await root.getDirectoryHandle('inference-models', { create: true });
        try {
          const fh = await dir.getFileHandle(safeName);
          const file = await fh.getFile();
          if (file.size > 0 && (!expectedSize || file.size === expectedSize)) {
            if (onProgress) onProgress({ phase: 'cache', loaded: file.size, total: file.size, cached: true });
            return new GGUFSource({ type: 'file', file, cacheKey, totalSize: file.size });
          }
        } catch {
          // Not cached yet
        }

        // Resolve final size via HEAD or initial Range
        let totalSize = expectedSize || 0;
        if (!totalSize) {
          const head = await fetch(url, { method: 'HEAD', mode: 'cors', signal });
          totalSize = Number(head.headers.get('content-length') || 0);
        }

        // Parallel chunked download straight into OPFS FileSystemWritableFileStream (or SyncAccessHandle)
        const CHUNK_SIZE = 16 * 1024 * 1024; // 16 MB chunks
        const CONCURRENCY = 4;
        const fh = await dir.getFileHandle(`${safeName}.part`, { create: true });
        const writable = await fh.createWritable();

        let totalLoaded = 0;
        const nChunks = Math.ceil(totalSize / CHUNK_SIZE);
        let nextChunk = 0;
        const t0 = performance.now();

        // Keep downloaded chunks ordered for sequential OPFS write with bounded RAM (max CONCURRENCY chunks in flight)
        const ready = new Map();
        let nextWrite = 0;
        let writeChain = Promise.resolve();

        const flushWrites = () => {
          writeChain = writeChain.then(async () => {
            while (ready.has(nextWrite)) {
              const data = ready.get(nextWrite);
              ready.delete(nextWrite);
              await writable.write(data);
              nextWrite++;
            }
          });
          return writeChain;
        };

        const workers = Array.from({ length: Math.min(CONCURRENCY, nChunks) }, async () => {
          while (true) {
            const idx = nextChunk++;
            if (idx >= nChunks) break;
            const start = idx * CHUNK_SIZE;
            const end = Math.min(totalSize - 1, start + CHUNK_SIZE - 1);
            const resp = await fetch(url, {
              headers: { Range: `bytes=${start}-${end}` },
              mode: 'cors',
              signal,
            });
            if (!resp.ok && resp.status !== 206) {
              throw new Error(`Download failed (HTTP ${resp.status})`);
            }
            const reader = resp.body.getReader();
            const chunkBuf = new Uint8Array(end - start + 1);
            let off = 0;
            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              chunkBuf.set(value, off);
              off += value.byteLength;
              totalLoaded += value.byteLength;
              if (onProgress) {
                const elapsed = Math.max(0.05, (performance.now() - t0) / 1000);
                onProgress({
                  phase: 'download',
                  loaded: totalLoaded,
                  total: totalSize,
                  mbps: (totalLoaded / (1024 * 1024)) / elapsed,
                  cached: false,
                });
              }
            }
            ready.set(idx, chunkBuf);
            await flushWrites();
          }
        });

        await Promise.all(workers);
        await writeChain;
        await writable.close();

        // Atomically finalize cached file (move or copy via rename if supported)
        const partFile = await fh.getFile();
        if (typeof fh.move === 'function') {
          await fh.move(safeName);
          const finalHandle = await dir.getFileHandle(safeName);
          const finalFile = await finalHandle.getFile();
          return new GGUFSource({ type: 'file', file: finalFile, cacheKey, totalSize: finalFile.size });
        } else {
          // Safari fallback: rename not supported; keep part file or write directly under final name
          const finalHandle = await dir.getFileHandle(safeName, { create: true });
          const fw = await finalHandle.createWritable();
          await fw.write(partFile);
          await fw.close();
          try { await dir.removeEntry(`${safeName}.part`); } catch {}
          const finalFile = await finalHandle.getFile();
          return new GGUFSource({ type: 'file', file: finalFile, cacheKey, totalSize: finalFile.size });
        }
      } catch (e) {
        if (signal && signal.aborted) throw e;
        // Fallback to in-memory streaming fetch if OPFS is unavailable (e.g. private browsing)
      }
    }

    // Fallback: in-memory fetch
    const t0 = performance.now();
    const resp = await fetch(url, { mode: 'cors', signal });
    if (!resp.ok) throw new Error(`Failed to fetch model (HTTP ${resp.status})`);
    const total = Number(resp.headers.get('content-length') || expectedSize || 0);
    const reader = resp.body.getReader();
    const chunks = [];
    let loaded = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      loaded += value.byteLength;
      if (onProgress) {
        const elapsed = Math.max(0.05, (performance.now() - t0) / 1000);
        onProgress({ phase: 'download', loaded, total: total || loaded, mbps: (loaded / (1024 * 1024)) / elapsed, cached: false });
      }
    }
    const merged = new Uint8Array(loaded);
    let pos = 0;
    for (const c of chunks) { merged.set(c, pos); pos += c.byteLength; }
    return GGUFSource.fromBuffer(merged);
  }

  /**
   * Opens a chunked GGUF manifest (`manifest.json` + `<50 MB` `part-XX.bin` shards),
   * enabling GitHub-Pages-safe & local static hosting without exceeding 100 MB file limits.
   * Reassembles streams directly into persistent OPFS cache (with in-memory fallback).
   */
  static async fromManifest(manifestUrl, cacheKey, expectedSize, onProgress, signal) {
    const safeName = `${cacheKey.replace(/[^a-zA-Z0-9._-]/g, '_')}.gguf`;
    const resolvedManifestUrl = new URL(manifestUrl, typeof location !== 'undefined' ? location.href : 'http://localhost/');
    const baseDirUrl = new URL('./', resolvedManifestUrl);

    // 1. Check OPFS cache first when expectedSize is known
    if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.getDirectory && expectedSize) {
      try {
        const root = await navigator.storage.getDirectory();
        const dir = await root.getDirectoryHandle('inference-models', { create: true });
        const fh = await dir.getFileHandle(safeName);
        const file = await fh.getFile();
        if (file.size === expectedSize) {
          if (onProgress) onProgress({ phase: 'cache', loaded: file.size, total: file.size, cached: true });
          return new GGUFSource({ type: 'file', file, cacheKey, totalSize: file.size });
        }
      } catch {
        // Not cached yet
      }
    }

    const mResp = await fetch(resolvedManifestUrl.href, { signal });
    if (!mResp.ok) {
      throw new Error(`Could not fetch model manifest (${resolvedManifestUrl.pathname}: HTTP ${mResp.status})`);
    }
    const manifest = await mResp.json();
    const parts = manifest.parts || [];
    const totalSize = manifest.totalBytes || parts.reduce((acc, p) => acc + p.size, 0);
    if (!parts.length || !totalSize) {
      throw new Error('Invalid chunked GGUF manifest: missing parts or totalBytes');
    }

    // Re-check OPFS with exact manifest.totalBytes
    if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.getDirectory) {
      try {
        const root = await navigator.storage.getDirectory();
        const dir = await root.getDirectoryHandle('inference-models', { create: true });
        try {
          const fh = await dir.getFileHandle(safeName);
          const file = await fh.getFile();
          if (file.size === totalSize) {
            if (onProgress) onProgress({ phase: 'cache', loaded: file.size, total: file.size, cached: true });
            return new GGUFSource({ type: 'file', file, cacheKey, totalSize: file.size });
          }
        } catch {
          // Not cached
        }

        const fh = await dir.getFileHandle(`${safeName}.part`, { create: true });
        const writable = await fh.createWritable();
        const CONCURRENCY = Math.min(3, parts.length);
        let nextPart = 0;
        let totalLoaded = 0;
        const t0 = performance.now();
        const ready = new Map();
        let nextWrite = 0;
        let writeChain = Promise.resolve();

        const flushWrites = () => {
          writeChain = writeChain.then(async () => {
            while (ready.has(nextWrite)) {
              const data = ready.get(nextWrite);
              ready.delete(nextWrite);
              await writable.write(data);
              nextWrite++;
            }
          });
          return writeChain;
        };

        const workers = Array.from({ length: CONCURRENCY }, async () => {
          while (true) {
            const idx = nextPart++;
            if (idx >= parts.length) break;
            const part = parts[idx];
            const partUrl = new URL(part.file, baseDirUrl).href;
            const resp = await fetch(partUrl, { signal });
            if (!resp.ok) throw new Error(`Failed to fetch shard ${part.file} (HTTP ${resp.status})`);
            const reader = resp.body.getReader();
            const buf = new Uint8Array(part.size);
            let off = 0;
            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              buf.set(value, off);
              off += value.byteLength;
              totalLoaded += value.byteLength;
              if (onProgress) {
                const elapsed = Math.max(0.05, (performance.now() - t0) / 1000);
                onProgress({
                  phase: 'download',
                  loaded: totalLoaded,
                  total: totalSize,
                  mbps: (totalLoaded / (1024 * 1024)) / elapsed,
                  cached: false,
                });
              }
            }
            ready.set(idx, buf.subarray(0, off));
            await flushWrites();
          }
        });

        await Promise.all(workers);
        await writeChain;
        await writable.close();

        const partFile = await fh.getFile();
        if (typeof fh.move === 'function') {
          await fh.move(safeName);
          const finalHandle = await dir.getFileHandle(safeName);
          const finalFile = await finalHandle.getFile();
          return new GGUFSource({ type: 'file', file: finalFile, cacheKey, totalSize: finalFile.size });
        } else {
          const finalHandle = await dir.getFileHandle(safeName, { create: true });
          const fw = await finalHandle.createWritable();
          await fw.write(partFile);
          await fw.close();
          try { await dir.removeEntry(`${safeName}.part`); } catch {}
          const finalFile = await finalHandle.getFile();
          return new GGUFSource({ type: 'file', file: finalFile, cacheKey, totalSize: finalFile.size });
        }
      } catch (e) {
        if (signal && signal.aborted) throw e;
        // Fall through to in-memory reassembly when OPFS is unavailable
      }
    }

    // Fallback: in-memory reassembly
    const merged = new Uint8Array(totalSize);
    let totalLoaded = 0;
    const t0 = performance.now();
    for (const part of parts) {
      const partUrl = new URL(part.file, baseDirUrl).href;
      const resp = await fetch(partUrl, { signal });
      if (!resp.ok) throw new Error(`Failed to fetch shard ${part.file} (HTTP ${resp.status})`);
      const reader = resp.body.getReader();
      let off = part.offset;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        merged.set(value, off);
        off += value.byteLength;
        totalLoaded += value.byteLength;
        if (onProgress) {
          const elapsed = Math.max(0.05, (performance.now() - t0) / 1000);
          onProgress({
            phase: 'download',
            loaded: totalLoaded,
            total: totalSize,
            mbps: (totalLoaded / (1024 * 1024)) / elapsed,
            cached: false,
          });
        }
      }
    }
    return GGUFSource.fromBuffer(merged);
  }

  async readRange(offset, length) {
    if (this.type === 'memory') {
      return this.buffer.subarray(offset, offset + length);
    }
    if (this.type === 'file') {
      const ab = await this.file.slice(offset, offset + length).arrayBuffer();
      return new Uint8Array(ab);
    }
    throw new Error(`Unsupported GGUFSource type: ${this.type}`);
  }

  async parseHeader() {
    // Progressive header read (starts at 2 MB, doubles if vocab/merges header is larger)
    let readLen = Math.min(this.totalSize, 2 * 1024 * 1024);
    while (true) {
      const slice = await this.readRange(0, readLen);
      try {
        return parseGGUFHeader(slice);
      } catch (e) {
        if (e.code === 'NEED_MORE_BYTES' && readLen < this.totalSize) {
          readLen = Math.min(this.totalSize, Math.max(readLen * 2, e.needed + 65536));
          continue;
        }
        throw e;
      }
    }
  }
}

export async function clearCachedModels() {
  if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.getDirectory) {
    try {
      const root = await navigator.storage.getDirectory();
      await root.removeEntry('inference-models', { recursive: true });
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

export async function listCachedModels() {
  const out = new Map();
  if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.getDirectory) {
    try {
      const root = await navigator.storage.getDirectory();
      const dir = await root.getDirectoryHandle('inference-models');
      for await (const [name, handle] of dir.entries()) {
        if (handle.kind === 'file' && name.endsWith('.gguf')) {
          const f = await handle.getFile();
          out.set(name.replace(/\.gguf$/, ''), f.size);
        }
      }
    } catch {}
  }
  return out;
}

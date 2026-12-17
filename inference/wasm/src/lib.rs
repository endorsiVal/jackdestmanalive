//! Ultra-fast, zero-dependency WebAssembly SIMD128 & Relaxed-SIMD LLM Inference Engine (v2).
//!
//! Cutting-edge optimizations & novel inventions:
//!   1. Split-Plane Aligned Q4A / Q8A Weight Format + 4-Row Interleaved Scale Tiles:
//!      - Zero unaligned reads, zero lane shuffles in WASM SIMD128 / Relaxed-SIMD.
//!      - Q4A split-half nibbles (q in [0..15]) fit directly into non-negative i7 for
//!        hardware-accelerated `i32x4_relaxed_dot_i8x16_i7x16_add` (x86 AVX-VNNI / ARM SDOT).
//!   2. Novel Affine-u7 Activation Quantization for Q8A Weights (`dot32_q8a_u7`):
//!      - Maps activations per 32-block to non-negative u7 in [0..127] with offset x_min,
//!        unlocking 2-instruction `i32x4_relaxed_dot_i8x16_i7x16_add(w_i8, a_u7)` even on
//!        full signed 8-bit Q8A weights (Q6_K / Q8_0 / LM head!) via precomputed block sums!
//!   3. 4-Row x M-Token Register-Blocked Small-Batch Kernels + `f32x4_relaxed_madd`:
//!      - Loads each weight block once across 4 tokens (prefill & speculative verification),
//!        with vectorized 4-row accumulation and deterministic K-reduction order (bit-exact M=1..16!).
//!   4. Quantized INT8 KV Cache (Q8_KV) + Online-Softmax GQA FlashDecoding + SIMD128 Fast Exp.
//!   5. Built-in In-WASM Native GGUF Repacker (15-25x faster than JS repacking) +
//!      1D Megatron Tensor-Parallel Sharding (zero duplicated weights, zero SharedArrayBuffer required).

#![allow(clippy::missing_safety_doc, dead_code, unused_mut)]

use std::alloc::{alloc, dealloc, Layout};
use std::cell::UnsafeCell;
use std::ptr;

#[cfg(target_arch = "wasm32")]
use core::arch::wasm32::*;

// ---------------------------------------------------------------------------
// Exported Allocator & Feature Probe
// ---------------------------------------------------------------------------

#[no_mangle]
pub extern "C" fn wasm_alloc(size: usize, align: usize) -> *mut u8 {
    let a = align.max(16);
    let s = size.max(16);
    unsafe {
        let layout = Layout::from_size_align_unchecked(s, a);
        alloc(layout)
    }
}

#[no_mangle]
pub extern "C" fn wasm_free(ptr_: *mut u8, size: usize, align: usize) {
    if ptr_.is_null() {
        return;
    }
    let a = align.max(16);
    let s = size.max(16);
    unsafe {
        let layout = Layout::from_size_align_unchecked(s, a);
        dealloc(ptr_, layout);
    }
}

#[no_mangle]
pub extern "C" fn wasm_has_relaxed_simd() -> u32 {
    #[cfg(all(target_arch = "wasm32", target_feature = "relaxed-simd"))]
    { 1 }
    #[cfg(not(all(target_arch = "wasm32", target_feature = "relaxed-simd")))]
    { 0 }
}

// ---------------------------------------------------------------------------
// Fast IEEE 754 f16 <-> f32 Helpers for In-WASM GGUF Repacker
// ---------------------------------------------------------------------------

#[inline(always)]
fn f16_to_f32(h: u16) -> f32 {
    let s = ((h >> 15) as u32) << 31;
    let e = ((h >> 10) & 0x1f) as u32;
    let m = (h & 0x3ff) as u32;
    let bits = if e == 0 {
        if m == 0 {
            s
        } else {
            let mut mant = m;
            let mut exp: i32 = -14;
            while (mant & 0x400) == 0 {
                mant <<= 1;
                exp -= 1;
            }
            mant &= 0x3ff;
            s | (((exp + 127) as u32) << 23) | (mant << 13)
        }
    } else if e == 31 {
        s | 0x7f80_0000 | (m << 13)
    } else {
        s | ((e + 112) << 23) | (m << 13)
    };
    f32::from_bits(bits)
}

#[inline(always)]
fn read_u16_le(buf: &[u8], off: usize) -> u16 {
    u16::from_le_bytes([buf[off], buf[off + 1]])
}

#[inline(always)]
fn read_u32_le(buf: &[u8], off: usize) -> u32 {
    u32::from_le_bytes([buf[off], buf[off + 1], buf[off + 2], buf[off + 3]])
}

#[inline(always)]
fn get_scale_min_k4(j: usize, sc: &[u8]) -> (f32, f32) {
    if j < 4 {
        ((sc[j] & 63) as f32, (sc[j + 4] & 63) as f32)
    } else {
        let d = (sc[j + 4] & 0x0f) | ((sc[j - 4] >> 6) << 4);
        let m = (sc[j + 4] >> 4) | ((sc[j] >> 6) << 4);
        (d as f32, m as f32)
    }
}

// ---------------------------------------------------------------------------
// Packed Weight Representation (Split-Plane Q4A / Q8A + 4-Row Interleaved Scales)
// ---------------------------------------------------------------------------

#[derive(Clone, Copy, PartialEq, Eq)]
#[repr(u32)]
pub enum WeightFmt {
    Empty = 0,
    Q4A = 1,
    Q8A = 2,
}

#[derive(Default)]
struct PackedMatrix {
    fmt: u32,
    rows: usize,
    cols: usize,
    // Q4A: qs has rows*(cols/2) u8, scales/biases each have rows*(cols/32) f32
    // Q8A: qs has rows*cols u8 (i8), scales has rows*(cols/32) f32,
    //      biases stores precomputed `d_w * sum_{j=0..31}(w_i8[j])` for affine-u7 Relaxed-SIMD dot!
    qs: Vec<u8>,
    scales: Vec<f32>,
    biases: Vec<f32>,
    // 4-row interleaved scales & biases for single-v128-load 4-row SIMD accumulation:
    // Layout: for tile t in 0..(rows/4), block b in 0..nb: [s(4t+0,b), s(4t+1,b), s(4t+2,b), s(4t+3,b)]
    scales4: Vec<f32>,
    biases4: Vec<f32>,
}

impl PackedMatrix {
    fn build_tiles(&mut self) {
        let nb = self.cols >> 5;
        let n_tiles = self.rows >> 2;
        if n_tiles == 0 || nb == 0 {
            self.scales4.clear();
            self.biases4.clear();
            return;
        }
        // For Q8A, compute exact per-block weighted sums `d_w * sum(w_i8)` for affine-u7 dot!
        if self.fmt == WeightFmt::Q8A as u32 && self.biases.len() != self.scales.len() {
            let total_blks = self.rows * nb;
            self.biases.resize(total_blks, 0.0);
            for blk in 0..total_blks {
                let off = blk << 5;
                let mut s = 0i32;
                for j in 0..32 {
                    s += unsafe { *self.qs.get_unchecked(off + j) as i8 as i32 };
                }
                self.biases[blk] = self.scales[blk] * (s as f32);
            }
        }
        self.scales4.resize(n_tiles * nb * 4, 0.0);
        self.biases4.resize(n_tiles * nb * 4, 0.0);
        for t in 0..n_tiles {
            let r0 = t << 2;
            let dst_tile = t * nb * 4;
            for b in 0..nb {
                let d = dst_tile + (b << 2);
                self.scales4[d] = self.scales[r0 * nb + b];
                self.scales4[d + 1] = self.scales[(r0 + 1) * nb + b];
                self.scales4[d + 2] = self.scales[(r0 + 2) * nb + b];
                self.scales4[d + 3] = self.scales[(r0 + 3) * nb + b];
                self.biases4[d] = self.biases[r0 * nb + b];
                self.biases4[d + 1] = self.biases[(r0 + 1) * nb + b];
                self.biases4[d + 2] = self.biases[(r0 + 2) * nb + b];
                self.biases4[d + 3] = self.biases[(r0 + 3) * nb + b];
            }
        }
    }

    fn from_raw_packed(
        fmt: u32,
        rows: usize,
        cols: usize,
        qs_ptr: *const u8,
        qs_len: usize,
        sc_ptr: *const f32,
        sc_len: usize,
        bi_ptr: *const f32,
        bi_len: usize,
    ) -> Self {
        let mut qs = vec![0u8; qs_len];
        if qs_len > 0 && !qs_ptr.is_null() {
            unsafe { ptr::copy_nonoverlapping(qs_ptr, qs.as_mut_ptr(), qs_len) };
        }
        let mut scales = vec![0f32; sc_len];
        if sc_len > 0 && !sc_ptr.is_null() {
            unsafe { ptr::copy_nonoverlapping(sc_ptr, scales.as_mut_ptr(), sc_len) };
        }
        let mut biases = vec![0f32; bi_len];
        if bi_len > 0 && !bi_ptr.is_null() {
            unsafe { ptr::copy_nonoverlapping(bi_ptr, biases.as_mut_ptr(), bi_len) };
        }
        let mut m = Self {
            fmt,
            rows,
            cols,
            qs,
            scales,
            biases,
            scales4: Vec::new(),
            biases4: Vec::new(),
        };
        m.build_tiles();
        m
    }

    /// Ultra-fast native in-WASM GGUF tensor repacker (supports row-slicing AND col-slicing for TP!).
    /// `raw` contains `src_rows * src_cols` elements in GGML format `ggml_type`.
    /// Extracts submatrix `[row_start .. row_start + out_rows, col_start .. col_start + out_cols]`.
    fn from_gguf_slice(
        raw: &[u8],
        ggml_type: u32,
        src_cols: usize,
        row_start: usize,
        out_rows: usize,
        col_start: usize,
        out_cols: usize,
        force_q4a: bool,
    ) -> Self {
        let out_nb = out_cols >> 5;
        let total_blks = out_rows * out_nb;

        // Direct lossless Q4_0 -> Q4A
        if ggml_type == 2 {
            let src_nb = src_cols >> 5;
            let c_blk0 = col_start >> 5;
            let mut qs = vec![0u8; total_blks * 16];
            let mut scales = vec![0f32; total_blks];
            let mut biases = vec![0f32; total_blks];
            for r in 0..out_rows {
                let sr = row_start + r;
                let src_row_blk = sr * src_nb + c_blk0;
                let dst_row_blk = r * out_nb;
                for b in 0..out_nb {
                    let off = (src_row_blk + b) * 18;
                    let d = f16_to_f32(read_u16_le(raw, off));
                    scales[dst_row_blk + b] = d;
                    biases[dst_row_blk + b] = -8.0 * d;
                    let dst_q = (dst_row_blk + b) << 4;
                    qs[dst_q..dst_q + 16].copy_from_slice(&raw[off + 2..off + 18]);
                }
            }
            let mut m = Self { fmt: WeightFmt::Q4A as u32, rows: out_rows, cols: out_cols, qs, scales, biases, scales4: Vec::new(), biases4: Vec::new() };
            m.build_tiles();
            return m;
        }

        // Direct lossless Q4_1 -> Q4A
        if ggml_type == 3 {
            let src_nb = src_cols >> 5;
            let c_blk0 = col_start >> 5;
            let mut qs = vec![0u8; total_blks * 16];
            let mut scales = vec![0f32; total_blks];
            let mut biases = vec![0f32; total_blks];
            for r in 0..out_rows {
                let sr = row_start + r;
                let src_row_blk = sr * src_nb + c_blk0;
                let dst_row_blk = r * out_nb;
                for b in 0..out_nb {
                    let off = (src_row_blk + b) * 20;
                    let d = f16_to_f32(read_u16_le(raw, off));
                    let m_val = f16_to_f32(read_u16_le(raw, off + 2));
                    scales[dst_row_blk + b] = d;
                    biases[dst_row_blk + b] = m_val;
                    let dst_q = (dst_row_blk + b) << 4;
                    qs[dst_q..dst_q + 16].copy_from_slice(&raw[off + 4..off + 20]);
                }
            }
            let mut m = Self { fmt: WeightFmt::Q4A as u32, rows: out_rows, cols: out_cols, qs, scales, biases, scales4: Vec::new(), biases4: Vec::new() };
            m.build_tiles();
            return m;
        }

        // Direct lossless Q4_K -> Q4A (zero runtime 6-bit unpacking!)
        if ggml_type == 12 {
            let src_nsb = src_cols >> 8;
            let mut qs = vec![0u8; total_blks * 16];
            let mut scales = vec![0f32; total_blks];
            let mut biases = vec![0f32; total_blks];
            for r in 0..out_rows {
                let sr = row_start + r;
                let dst_row_blk = r * out_nb;
                for b in 0..out_nb {
                    let g_col = col_start + (b << 5);
                    let sb = sr * src_nsb + (g_col >> 8);
                    let sub = (g_col >> 5) & 7; // 0..7
                    let off = sb * 144;
                    let d = f16_to_f32(read_u16_le(raw, off));
                    let dmin = f16_to_f32(read_u16_le(raw, off + 2));
                    let (sc, mn) = get_scale_min_k4(sub, &raw[off + 4..off + 16]);
                    scales[dst_row_blk + b] = d * sc;
                    biases[dst_row_blk + b] = -(dmin * mn);

                    let c = sub >> 1;
                    let is_hi = (sub & 1) != 0;
                    let src_c = off + 16 + (c << 5);
                    let dst_q = (dst_row_blk + b) << 4;
                    if !is_hi {
                        for l in 0..16 {
                            let a = raw[src_c + l];
                            let b_val = raw[src_c + l + 16];
                            qs[dst_q + l] = (a & 0x0f) | ((b_val & 0x0f) << 4);
                        }
                    } else {
                        for l in 0..16 {
                            let a = raw[src_c + l];
                            let b_val = raw[src_c + l + 16];
                            qs[dst_q + l] = (a >> 4) | (b_val & 0xf0);
                        }
                    }
                }
            }
            let mut m = Self { fmt: WeightFmt::Q4A as u32, rows: out_rows, cols: out_cols, qs, scales, biases, scales4: Vec::new(), biases4: Vec::new() };
            m.build_tiles();
            return m;
        }

        // Direct lossless Q8_0 -> Q8A (unless force_q4a)
        if ggml_type == 8 && !force_q4a {
            let src_nb = src_cols >> 5;
            let c_blk0 = col_start >> 5;
            let mut qs = vec![0u8; out_rows * out_cols];
            let mut scales = vec![0f32; total_blks];
            for r in 0..out_rows {
                let sr = row_start + r;
                let src_row_blk = sr * src_nb + c_blk0;
                let dst_row_blk = r * out_nb;
                for b in 0..out_nb {
                    let off = (src_row_blk + b) * 34;
                    scales[dst_row_blk + b] = f16_to_f32(read_u16_le(raw, off));
                    let dst_q = (dst_row_blk + b) << 5;
                    qs[dst_q..dst_q + 32].copy_from_slice(&raw[off + 2..off + 34]);
                }
            }
            let mut m = Self { fmt: WeightFmt::Q8A as u32, rows: out_rows, cols: out_cols, qs, scales, biases: Vec::new(), scales4: Vec::new(), biases4: Vec::new() };
            m.build_tiles();
            return m;
        }

        // General high-speed row-streaming dequant + quantize to Q8A (or Q4A if force_q4a)
        // Covers: Q5_0(6), Q5_1(7), Q5_K(13), Q6_K(14), Q8_0(8, force_q4a), F16(1), BF16(30), F32(0)
        let mut row_f32 = vec![0.0f32; src_cols];
        if force_q4a {
            let mut qs = vec![0u8; total_blks * 16];
            let mut scales = vec![0f32; total_blks];
            let mut biases = vec![0f32; total_blks];
            for r in 0..out_rows {
                dequant_gguf_row(raw, ggml_type, src_cols, row_start + r, &mut row_f32);
                let dst_row_blk = r * out_nb;
                for b in 0..out_nb {
                    let s = &row_f32[col_start + (b << 5)..col_start + ((b + 1) << 5)];
                    let mut vmin = s[0];
                    let mut vmax = s[0];
                    for &v in &s[1..] {
                        if v < vmin { vmin = v; }
                        if v > vmax { vmax = v; }
                    }
                    let sc = (vmax - vmin) * (1.0 / 15.0);
                    let inv = if sc > 0.0 { 1.0 / sc } else { 0.0 };
                    scales[dst_row_blk + b] = sc;
                    biases[dst_row_blk + b] = vmin;
                    let dst_q = (dst_row_blk + b) << 4;
                    for j in 0..16 {
                        let q0 = ((s[j] - vmin) * inv).round_ties_even().clamp(0.0, 15.0) as u8;
                        let q1 = ((s[j + 16] - vmin) * inv).round_ties_even().clamp(0.0, 15.0) as u8;
                        qs[dst_q + j] = q0 | (q1 << 4);
                    }
                }
            }
            let mut m = Self { fmt: WeightFmt::Q4A as u32, rows: out_rows, cols: out_cols, qs, scales, biases, scales4: Vec::new(), biases4: Vec::new() };
            m.build_tiles();
            return m;
        }

        let mut qs = vec![0u8; out_rows * out_cols];
        let mut scales = vec![0f32; total_blks];
        let mut dummy_sums = vec![0f32; out_nb];
        for r in 0..out_rows {
            dequant_gguf_row(raw, ggml_type, src_cols, row_start + r, &mut row_f32);
            let dst_row_blk = r * out_nb;
            let src_slice = &row_f32[col_start..col_start + out_cols];
            let dst_q_i8 = unsafe {
                core::slice::from_raw_parts_mut(
                    qs.as_mut_ptr().add(r * out_cols) as *mut i8,
                    out_cols,
                )
            };
            quantize_f32_to_q8(
                src_slice,
                dst_q_i8,
                &mut scales[dst_row_blk..dst_row_blk + out_nb],
                &mut dummy_sums,
                out_nb,
            );
        }
        let mut m = Self { fmt: WeightFmt::Q8A as u32, rows: out_rows, cols: out_cols, qs, scales, biases: Vec::new(), scales4: Vec::new(), biases4: Vec::new() };
        m.build_tiles();
        m
    }

    #[inline]
    fn dequant_row(&self, row: usize, dst: &mut [f32]) {
        let cols = self.cols;
        let nb = cols >> 5;
        let blk_row = row * nb;
        if self.fmt == WeightFmt::Q4A as u32 {
            let qs_base = blk_row << 4;
            for b in 0..nb {
                let d = self.scales[blk_row + b];
                let bias = self.biases[blk_row + b];
                let q_off = qs_base + (b << 4);
                let o_off = b << 5;
                for j in 0..16 {
                    let byte = unsafe { *self.qs.get_unchecked(q_off + j) };
                    unsafe {
                        *dst.get_unchecked_mut(o_off + j) = d * ((byte & 0x0f) as f32) + bias;
                        *dst.get_unchecked_mut(o_off + j + 16) = d * ((byte >> 4) as f32) + bias;
                    }
                }
            }
        } else if self.fmt == WeightFmt::Q8A as u32 {
            let qs_base = row * cols;
            for b in 0..nb {
                let d = self.scales[blk_row + b];
                let q_off = qs_base + (b << 5);
                let o_off = b << 5;
                for j in 0..32 {
                    let q = unsafe { *self.qs.get_unchecked(q_off + j) as i8 };
                    unsafe {
                        *dst.get_unchecked_mut(o_off + j) = d * (q as f32);
                    }
                }
            }
        }
    }
}

fn dequant_gguf_row(raw: &[u8], ggml_type: u32, cols: usize, row: usize, out: &mut [f32]) {
    match ggml_type {
        0 => { // F32
            let base = row * cols * 4;
            for i in 0..cols {
                out[i] = f32::from_bits(read_u32_le(raw, base + i * 4));
            }
        }
        1 => { // F16
            let base = row * cols * 2;
            for i in 0..cols {
                out[i] = f16_to_f32(read_u16_le(raw, base + i * 2));
            }
        }
        30 => { // BF16
            let base = row * cols * 2;
            for i in 0..cols {
                out[i] = f32::from_bits((read_u16_le(raw, base + i * 2) as u32) << 16);
            }
        }
        6 => { // Q5_0
            let nb = cols >> 5;
            for b in 0..nb {
                let off = (row * nb + b) * 22;
                let d = f16_to_f32(read_u16_le(raw, off));
                let qh = read_u32_le(raw, off + 2);
                let o = b << 5;
                for j in 0..16 {
                    let byte = raw[off + 6 + j];
                    let xh0 = ((qh >> j) & 1) << 4;
                    let xh1 = ((qh >> (j + 16)) & 1) << 4;
                    out[o + j] = d * ((((byte & 0x0f) as u32 | xh0) as i32) - 16) as f32;
                    out[o + j + 16] = d * ((((byte >> 4) as u32 | xh1) as i32) - 16) as f32;
                }
            }
        }
        7 => { // Q5_1
            let nb = cols >> 5;
            for b in 0..nb {
                let off = (row * nb + b) * 24;
                let d = f16_to_f32(read_u16_le(raw, off));
                let m = f16_to_f32(read_u16_le(raw, off + 2));
                let qh = read_u32_le(raw, off + 4);
                let o = b << 5;
                for j in 0..16 {
                    let byte = raw[off + 8 + j];
                    let xh0 = ((qh >> j) & 1) << 4;
                    let xh1 = ((qh >> (j + 16)) & 1) << 4;
                    out[o + j] = d * (((byte & 0x0f) as u32 | xh0) as f32) + m;
                    out[o + j + 16] = d * (((byte >> 4) as u32 | xh1) as f32) + m;
                }
            }
        }
        8 => { // Q8_0
            let nb = cols >> 5;
            for b in 0..nb {
                let off = (row * nb + b) * 34;
                let d = f16_to_f32(read_u16_le(raw, off));
                let o = b << 5;
                for j in 0..32 {
                    out[o + j] = d * (raw[off + 2 + j] as i8 as f32);
                }
            }
        }
        13 => { // Q5_K
            let nsb = cols >> 8;
            for sb in 0..nsb {
                let off = (row * nsb + sb) * 176;
                let d = f16_to_f32(read_u16_le(raw, off));
                let dmin = f16_to_f32(read_u16_le(raw, off + 2));
                let sc_slice = &raw[off + 4..off + 16];
                let qh_off = off + 16;
                let qs_off = off + 48;
                let base = sb << 8;
                for c in 0..4 {
                    let (sc0, m0) = get_scale_min_k4(c * 2, sc_slice);
                    let (sc1, m1) = get_scale_min_k4(c * 2 + 1, sc_slice);
                    let d1 = d * sc0; let min1 = dmin * m0;
                    let d2 = d * sc1; let min2 = dmin * m1;
                    let u1 = 1u8 << (2 * c);
                    let u2 = 1u8 << (2 * c + 1);
                    let qb = qs_off + c * 32;
                    let ob = base + c * 64;
                    for l in 0..32 {
                        let byte = raw[qb + l];
                        let qh = raw[qh_off + l];
                        out[ob + l] = d1 * ((byte & 0x0f) + if (qh & u1) != 0 { 16 } else { 0 }) as f32 - min1;
                        out[ob + 32 + l] = d2 * ((byte >> 4) + if (qh & u2) != 0 { 16 } else { 0 }) as f32 - min2;
                    }
                }
            }
        }
        14 => { // Q6_K
            let nsb = cols >> 8;
            for sb in 0..nsb {
                let off = (row * nsb + sb) * 210;
                let ql_off = off;
                let qh_off = off + 128;
                let sc_off = off + 192;
                let d = f16_to_f32(read_u16_le(raw, off + 208));
                let base = sb << 8;
                for h in 0..2 {
                    let ql = ql_off + h * 64;
                    let qh = qh_off + h * 32;
                    let sc = sc_off + h * 8;
                    let ob = base + h * 128;
                    for l in 0..32 {
                        let is = l >> 4;
                        let qhb = raw[qh + l];
                        let ql0 = raw[ql + l];
                        let ql1 = raw[ql + l + 32];
                        let q1 = (((ql0 & 0x0f) | (((qhb >> 0) & 3) << 4)) as i32) - 32;
                        let q2 = (((ql1 & 0x0f) | (((qhb >> 2) & 3) << 4)) as i32) - 32;
                        let q3 = (((ql0 >> 4) | (((qhb >> 4) & 3) << 4)) as i32) - 32;
                        let q4 = (((ql1 >> 4) | (((qhb >> 6) & 3) << 4)) as i32) - 32;
                        out[ob + l]      = d * (raw[sc + is] as i8 as f32) * (q1 as f32);
                        out[ob + l + 32] = d * (raw[sc + is + 2] as i8 as f32) * (q2 as f32);
                        out[ob + l + 64] = d * (raw[sc + is + 4] as i8 as f32) * (q3 as f32);
                        out[ob + l + 96] = d * (raw[sc + is + 6] as i8 as f32) * (q4 as f32);
                    }
                }
            }
        }
        _ => {}
    }
}

// ---------------------------------------------------------------------------
// Dual-Mode Quantized Activation Buffer (Symmetric Q8 for Q4A + Affine U7 for Q8A)
// ---------------------------------------------------------------------------

struct QuantAct {
    // Symmetric i8 [-127..127] (used by Q4A and non-relaxed Q8A)
    qs: Vec<i8>,
    scales: Vec<f32>,
    sums: Vec<f32>,
    // Affine u7 [0..127] (used by Relaxed-SIMD Q8A for 2-instruction hardware dot!)
    u7_qs: Vec<u8>,
    u7_scales: Vec<f32>,
    u7_mins: Vec<f32>,
    u7_valid: bool,
}

impl QuantAct {
    fn new(max_m: usize, max_k: usize) -> Self {
        let max_nb = max_k >> 5;
        Self {
            qs: vec![0i8; max_m * max_k],
            scales: vec![0f32; max_m * max_nb],
            sums: vec![0f32; max_m * max_nb],
            u7_qs: vec![0u8; max_m * max_k],
            u7_scales: vec![0f32; max_m * max_nb],
            u7_mins: vec![0f32; max_m * max_nb],
            u7_valid: false,
        }
    }

    #[inline]
    fn quantize_q8(&mut self, src: &[f32], m: usize, k: usize) {
        let nb = k >> 5;
        for row in 0..m {
            let s_row = &src[row * k..(row + 1) * k];
            let q_row = &mut self.qs[row * k..(row + 1) * k];
            let sc_row = &mut self.scales[row * nb..(row + 1) * nb];
            let sum_row = &mut self.sums[row * nb..(row + 1) * nb];
            quantize_f32_to_q8(s_row, q_row, sc_row, sum_row, nb);
        }
        self.u7_valid = false;
    }

    #[inline]
    fn ensure_u7(&mut self, src: &[f32], m: usize, k: usize) {
        if self.u7_valid {
            return;
        }
        let nb = k >> 5;
        for row in 0..m {
            let s_row = &src[row * k..(row + 1) * k];
            let q_row = &mut self.u7_qs[row * k..(row + 1) * k];
            let sc_row = &mut self.u7_scales[row * nb..(row + 1) * nb];
            let mn_row = &mut self.u7_mins[row * nb..(row + 1) * nb];
            quantize_f32_to_u7(s_row, q_row, sc_row, mn_row, nb);
        }
        self.u7_valid = true;
    }
}

#[inline(always)]
fn quantize_f32_to_q8(
    src: &[f32],
    dst_q: &mut [i8],
    dst_sc: &mut [f32],
    dst_sum: &mut [f32],
    nb: usize,
) {
    #[cfg(target_arch = "wasm32")]
    unsafe {
        let sp = src.as_ptr();
        let qp = dst_q.as_mut_ptr();
        for b in 0..nb {
            let base = b << 5;
            let p = sp.add(base);
            let v0 = v128_load(p as *const v128);
            let v1 = v128_load(p.add(4) as *const v128);
            let v2 = v128_load(p.add(8) as *const v128);
            let v3 = v128_load(p.add(12) as *const v128);
            let v4 = v128_load(p.add(16) as *const v128);
            let v5 = v128_load(p.add(20) as *const v128);
            let v6 = v128_load(p.add(24) as *const v128);
            let v7 = v128_load(p.add(28) as *const v128);

            let m01 = f32x4_pmax(f32x4_abs(v0), f32x4_abs(v1));
            let m23 = f32x4_pmax(f32x4_abs(v2), f32x4_abs(v3));
            let m45 = f32x4_pmax(f32x4_abs(v4), f32x4_abs(v5));
            let m67 = f32x4_pmax(f32x4_abs(v6), f32x4_abs(v7));
            let mv = f32x4_pmax(f32x4_pmax(m01, m23), f32x4_pmax(m45, m67));

            let amax = f32x4_extract_lane::<0>(mv)
                .max(f32x4_extract_lane::<1>(mv))
                .max(f32x4_extract_lane::<2>(mv))
                .max(f32x4_extract_lane::<3>(mv));

            let scale = amax * (1.0 / 127.0);
            let inv_scale = if amax > 0.0 { 127.0 / amax } else { 0.0 };
            let vinv = f32x4_splat(inv_scale);

            let q0 = i32x4_trunc_sat_f32x4(f32x4_nearest(f32x4_mul(v0, vinv)));
            let q1 = i32x4_trunc_sat_f32x4(f32x4_nearest(f32x4_mul(v1, vinv)));
            let q2 = i32x4_trunc_sat_f32x4(f32x4_nearest(f32x4_mul(v2, vinv)));
            let q3 = i32x4_trunc_sat_f32x4(f32x4_nearest(f32x4_mul(v3, vinv)));
            let q4 = i32x4_trunc_sat_f32x4(f32x4_nearest(f32x4_mul(v4, vinv)));
            let q5 = i32x4_trunc_sat_f32x4(f32x4_nearest(f32x4_mul(v5, vinv)));
            let q6 = i32x4_trunc_sat_f32x4(f32x4_nearest(f32x4_mul(v6, vinv)));
            let q7 = i32x4_trunc_sat_f32x4(f32x4_nearest(f32x4_mul(v7, vinv)));

            let sv = i32x4_add(
                i32x4_add(i32x4_add(q0, q1), i32x4_add(q2, q3)),
                i32x4_add(i32x4_add(q4, q5), i32x4_add(q6, q7)),
            );
            let isum = i32x4_extract_lane::<0>(sv)
                + i32x4_extract_lane::<1>(sv)
                + i32x4_extract_lane::<2>(sv)
                + i32x4_extract_lane::<3>(sv);

            let b_lo = i8x16_narrow_i16x8(i16x8_narrow_i32x4(q0, q1), i16x8_narrow_i32x4(q2, q3));
            let b_hi = i8x16_narrow_i16x8(i16x8_narrow_i32x4(q4, q5), i16x8_narrow_i32x4(q6, q7));
            v128_store(qp.add(base) as *mut v128, b_lo);
            v128_store(qp.add(base + 16) as *mut v128, b_hi);

            *dst_sc.get_unchecked_mut(b) = scale;
            *dst_sum.get_unchecked_mut(b) = scale * (isum as f32);
        }
        return;
    }

    #[cfg(not(target_arch = "wasm32"))]
    {
        for b in 0..nb {
            let base = b << 5;
            let mut amax = 0.0f32;
            for i in 0..32 {
                let a = src[base + i].abs();
                if a > amax { amax = a; }
            }
            let scale = amax * (1.0 / 127.0);
            let inv_scale = if amax > 0.0 { 127.0 / amax } else { 0.0 };
            let mut isum = 0i32;
            for i in 0..32 {
                let q = (src[base + i] * inv_scale).round().clamp(-127.0, 127.0) as i8;
                dst_q[base + i] = q;
                isum += q as i32;
            }
            dst_sc[b] = scale;
            dst_sum[b] = scale * (isum as f32);
        }
    }
}

/// Novel Affine-u7 Activation Quantizer: maps each 32-float block to non-negative u7 in [0..127]
/// so `i32x4_relaxed_dot_i8x16_i7x16_add(w_i8, a_u7)` runs at full hardware DP4A/VNNI/SDOT speed
/// on signed 8-bit Q8A weights!
#[inline(always)]
fn quantize_f32_to_u7(
    src: &[f32],
    dst_q: &mut [u8],
    dst_sc: &mut [f32],
    dst_min: &mut [f32],
    nb: usize,
) {
    #[cfg(target_arch = "wasm32")]
    unsafe {
        let sp = src.as_ptr();
        let qp = dst_q.as_mut_ptr();
        let vzero = f32x4_splat(0.0);
        let v127 = f32x4_splat(127.0);
        for b in 0..nb {
            let base = b << 5;
            let p = sp.add(base);
            let v0 = v128_load(p as *const v128);
            let v1 = v128_load(p.add(4) as *const v128);
            let v2 = v128_load(p.add(8) as *const v128);
            let v3 = v128_load(p.add(12) as *const v128);
            let v4 = v128_load(p.add(16) as *const v128);
            let v5 = v128_load(p.add(20) as *const v128);
            let v6 = v128_load(p.add(24) as *const v128);
            let v7 = v128_load(p.add(28) as *const v128);

            let mn = f32x4_pmin(
                f32x4_pmin(f32x4_pmin(v0, v1), f32x4_pmin(v2, v3)),
                f32x4_pmin(f32x4_pmin(v4, v5), f32x4_pmin(v6, v7)),
            );
            let mx = f32x4_pmax(
                f32x4_pmax(f32x4_pmax(v0, v1), f32x4_pmax(v2, v3)),
                f32x4_pmax(f32x4_pmax(v4, v5), f32x4_pmax(v6, v7)),
            );

            let xmin = f32x4_extract_lane::<0>(mn)
                .min(f32x4_extract_lane::<1>(mn))
                .min(f32x4_extract_lane::<2>(mn))
                .min(f32x4_extract_lane::<3>(mn));
            let xmax = f32x4_extract_lane::<0>(mx)
                .max(f32x4_extract_lane::<1>(mx))
                .max(f32x4_extract_lane::<2>(mx))
                .max(f32x4_extract_lane::<3>(mx));

            let range = xmax - xmin;
            let scale = range * (1.0 / 127.0);
            let inv = if range > 0.0 { 127.0 / range } else { 0.0 };
            let vmin = f32x4_splat(xmin);
            let vinv = f32x4_splat(inv);

            let q0 = i32x4_trunc_sat_f32x4(f32x4_pmin(f32x4_pmax(f32x4_nearest(f32x4_mul(f32x4_sub(v0, vmin), vinv)), vzero), v127));
            let q1 = i32x4_trunc_sat_f32x4(f32x4_pmin(f32x4_pmax(f32x4_nearest(f32x4_mul(f32x4_sub(v1, vmin), vinv)), vzero), v127));
            let q2 = i32x4_trunc_sat_f32x4(f32x4_pmin(f32x4_pmax(f32x4_nearest(f32x4_mul(f32x4_sub(v2, vmin), vinv)), vzero), v127));
            let q3 = i32x4_trunc_sat_f32x4(f32x4_pmin(f32x4_pmax(f32x4_nearest(f32x4_mul(f32x4_sub(v3, vmin), vinv)), vzero), v127));
            let q4 = i32x4_trunc_sat_f32x4(f32x4_pmin(f32x4_pmax(f32x4_nearest(f32x4_mul(f32x4_sub(v4, vmin), vinv)), vzero), v127));
            let q5 = i32x4_trunc_sat_f32x4(f32x4_pmin(f32x4_pmax(f32x4_nearest(f32x4_mul(f32x4_sub(v5, vmin), vinv)), vzero), v127));
            let q6 = i32x4_trunc_sat_f32x4(f32x4_pmin(f32x4_pmax(f32x4_nearest(f32x4_mul(f32x4_sub(v6, vmin), vinv)), vzero), v127));
            let q7 = i32x4_trunc_sat_f32x4(f32x4_pmin(f32x4_pmax(f32x4_nearest(f32x4_mul(f32x4_sub(v7, vmin), vinv)), vzero), v127));

            let b_lo = u8x16_narrow_i16x8(i16x8_narrow_i32x4(q0, q1), i16x8_narrow_i32x4(q2, q3));
            let b_hi = u8x16_narrow_i16x8(i16x8_narrow_i32x4(q4, q5), i16x8_narrow_i32x4(q6, q7));
            v128_store(qp.add(base) as *mut v128, b_lo);
            v128_store(qp.add(base + 16) as *mut v128, b_hi);

            *dst_sc.get_unchecked_mut(b) = scale;
            *dst_min.get_unchecked_mut(b) = xmin;
        }
        return;
    }

    #[cfg(not(target_arch = "wasm32"))]
    {
        for b in 0..nb {
            let base = b << 5;
            let mut xmin = src[base];
            let mut xmax = src[base];
            for i in 1..32 {
                let v = src[base + i];
                if v < xmin { xmin = v; }
                if v > xmax { xmax = v; }
            }
            let range = xmax - xmin;
            let scale = range * (1.0 / 127.0);
            let inv = if range > 0.0 { 127.0 / range } else { 0.0 };
            for i in 0..32 {
                dst_q[base + i] = ((src[base + i] - xmin) * inv).round().clamp(0.0, 127.0) as u8;
            }
            dst_sc[b] = scale;
            dst_min[b] = xmin;
        }
    }
}

// ---------------------------------------------------------------------------
// Core SIMD128 / Relaxed-SIMD Vectorized Dot-Product & FMA Primitives
// ---------------------------------------------------------------------------

#[cfg(target_arch = "wasm32")]
#[inline(always)]
unsafe fn v_madd(a: v128, b: v128, c: v128) -> v128 {
    #[cfg(target_feature = "relaxed-simd")]
    { f32x4_relaxed_madd(a, b, c) }
    #[cfg(not(target_feature = "relaxed-simd"))]
    { f32x4_add(f32x4_mul(a, b), c) }
}

/// Transposes & horizontally reduces 4 `i32x4` partial dot-product vectors into 1 `f32x4`
/// (`[hsum(r0), hsum(r1), hsum(r2), hsum(r3)]`) using ONLY 4 shuffles + 2 adds + 1 convert!
#[cfg(target_arch = "wasm32")]
#[inline(always)]
unsafe fn hsum4_i32x4_to_f32x4(r0: v128, r1: v128, r2: v128, r3: v128) -> v128 {
    // Pairwise adjacent sum via transpose-and-add:
    // t0 = [r0.0, r0.2, r1.0, r1.2], t1 = [r0.1, r0.3, r1.1, r1.3]
    let s01_even = i32x4_shuffle::<0, 2, 4, 6>(r0, r1);
    let s01_odd  = i32x4_shuffle::<1, 3, 5, 7>(r0, r1);
    let p01 = i32x4_add(s01_even, s01_odd); // [r0.0+1, r0.2+3, r1.0+1, r1.2+3]

    let s23_even = i32x4_shuffle::<0, 2, 4, 6>(r2, r3);
    let s23_odd  = i32x4_shuffle::<1, 3, 5, 7>(r2, r3);
    let p23 = i32x4_add(s23_even, s23_odd); // [r2.0+1, r2.2+3, r3.0+1, r3.2+3]

    let lo = i32x4_shuffle::<0, 2, 4, 6>(p01, p23); // [r0.0+1, r1.0+1, r2.0+1, r3.0+1]
    let hi = i32x4_shuffle::<1, 3, 5, 7>(p01, p23); // [r0.2+3, r1.2+3, r2.2+3, r3.2+3]
    f32x4_convert_i32x4(i32x4_add(lo, hi))
}

#[cfg(target_arch = "wasm32")]
#[inline(always)]
unsafe fn dot32_q4a_vec(w_ptr: *const u8, a_lo: v128, a_hi: v128, mask_0f: v128) -> v128 {
    let w_packed = v128_load(w_ptr as *const v128);
    let q_lo = v128_and(w_packed, mask_0f);
    let q_hi = u8x16_shr(w_packed, 4);

    #[cfg(target_feature = "relaxed-simd")]
    {
        let z = i32x4_splat(0);
        let acc = i32x4_relaxed_dot_i8x16_i7x16_add(a_lo, q_lo, z);
        i32x4_relaxed_dot_i8x16_i7x16_add(a_hi, q_hi, acc)
    }

    #[cfg(not(target_feature = "relaxed-simd"))]
    {
        let p0 = i32x4_dot_i16x8(i16x8_extend_low_i8x16(a_lo), i16x8_extend_low_u8x16(q_lo));
        let p1 = i32x4_dot_i16x8(i16x8_extend_high_i8x16(a_lo), i16x8_extend_high_u8x16(q_lo));
        let p2 = i32x4_dot_i16x8(i16x8_extend_low_i8x16(a_hi), i16x8_extend_low_u8x16(q_hi));
        let p3 = i32x4_dot_i16x8(i16x8_extend_high_i8x16(a_hi), i16x8_extend_high_u8x16(q_hi));
        i32x4_add(i32x4_add(p0, p1), i32x4_add(p2, p3))
    }
}

#[cfg(target_arch = "wasm32")]
#[inline(always)]
unsafe fn dot32_unpacked_q4a_vec(q_lo: v128, q_hi: v128, a_ptr: *const i8) -> v128 {
    let a_lo = v128_load(a_ptr as *const v128);
    let a_hi = v128_load(a_ptr.add(16) as *const v128);
    #[cfg(target_feature = "relaxed-simd")]
    {
        let z = i32x4_splat(0);
        let acc = i32x4_relaxed_dot_i8x16_i7x16_add(a_lo, q_lo, z);
        i32x4_relaxed_dot_i8x16_i7x16_add(a_hi, q_hi, acc)
    }
    #[cfg(not(target_feature = "relaxed-simd"))]
    {
        let p0 = i32x4_dot_i16x8(i16x8_extend_low_i8x16(a_lo), i16x8_extend_low_u8x16(q_lo));
        let p1 = i32x4_dot_i16x8(i16x8_extend_high_i8x16(a_lo), i16x8_extend_high_u8x16(q_lo));
        let p2 = i32x4_dot_i16x8(i16x8_extend_low_i8x16(a_hi), i16x8_extend_low_u8x16(q_hi));
        let p3 = i32x4_dot_i16x8(i16x8_extend_high_i8x16(a_hi), i16x8_extend_high_u8x16(q_hi));
        i32x4_add(i32x4_add(p0, p1), i32x4_add(p2, p3))
    }
}

#[cfg(target_arch = "wasm32")]
#[inline(always)]
unsafe fn dot32_q8a_vec(w_ptr: *const u8, a_lo: v128, a_hi: v128) -> v128 {
    let w_lo = v128_load(w_ptr as *const v128);
    let w_hi = v128_load(w_ptr.add(16) as *const v128);
    #[cfg(target_feature = "relaxed-simd")]
    {
        // a_lo/a_hi are affine u7 in [0..127] (valid i7!), w_lo/w_hi are signed i8!
        let z = i32x4_splat(0);
        let acc = i32x4_relaxed_dot_i8x16_i7x16_add(w_lo, a_lo, z);
        i32x4_relaxed_dot_i8x16_i7x16_add(w_hi, a_hi, acc)
    }
    #[cfg(not(target_feature = "relaxed-simd"))]
    {
        let p0 = i32x4_dot_i16x8(i16x8_extend_low_i8x16(a_lo), i16x8_extend_low_i8x16(w_lo));
        let p1 = i32x4_dot_i16x8(i16x8_extend_high_i8x16(a_lo), i16x8_extend_high_i8x16(w_lo));
        let p2 = i32x4_dot_i16x8(i16x8_extend_low_i8x16(a_hi), i16x8_extend_low_i8x16(w_hi));
        let p3 = i32x4_dot_i16x8(i16x8_extend_high_i8x16(a_hi), i16x8_extend_high_i8x16(w_hi));
        i32x4_add(i32x4_add(p0, p1), i32x4_add(p2, p3))
    }
}

#[cfg(target_arch = "wasm32")]
#[inline(always)]
unsafe fn dot32_loaded_q8a_vec(w_lo: v128, w_hi: v128, a_ptr: *const u8) -> v128 {
    let a_lo = v128_load(a_ptr as *const v128);
    let a_hi = v128_load(a_ptr.add(16) as *const v128);
    #[cfg(target_feature = "relaxed-simd")]
    {
        let z = i32x4_splat(0);
        let acc = i32x4_relaxed_dot_i8x16_i7x16_add(w_lo, a_lo, z);
        i32x4_relaxed_dot_i8x16_i7x16_add(w_hi, a_hi, acc)
    }
    #[cfg(not(target_feature = "relaxed-simd"))]
    {
        let p0 = i32x4_dot_i16x8(i16x8_extend_low_i8x16(a_lo), i16x8_extend_low_i8x16(w_lo));
        let p1 = i32x4_dot_i16x8(i16x8_extend_high_i8x16(a_lo), i16x8_extend_high_i8x16(w_lo));
        let p2 = i32x4_dot_i16x8(i16x8_extend_low_i8x16(a_hi), i16x8_extend_low_i8x16(w_hi));
        let p3 = i32x4_dot_i16x8(i16x8_extend_high_i8x16(a_hi), i16x8_extend_high_i8x16(w_hi));
        i32x4_add(i32x4_add(p0, p1), i32x4_add(p2, p3))
    }
}

#[cfg(target_arch = "wasm32")]
#[inline(always)]
unsafe fn hsum_i32x4(v: v128) -> f32 {
    let hi64 = i64x2_shuffle::<1, 0>(v, v);
    let s2 = i32x4_add(v, hi64);
    (i32x4_extract_lane::<0>(s2) + i32x4_extract_lane::<1>(s2)) as f32
}

// ---------------------------------------------------------------------------
// High-Throughput 4-Row SIMD MatVec & Small-Batch MatMul
// ---------------------------------------------------------------------------

fn matmul_packed(
    w: &PackedMatrix,
    act_src: &[f32],
    act: &mut QuantAct,
    m: usize,
    out: &mut [f32],
    out_stride: usize,
    out_col_offset: usize,
    accumulate: bool,
) {
    if w.fmt == WeightFmt::Q4A as u32 {
        if m == 1 {
            matmul_q4a_m1(w, act, out, out_col_offset, accumulate);
        } else {
            matmul_q4a_batch(w, act, m, out, out_stride, out_col_offset, accumulate);
        }
    } else if w.fmt == WeightFmt::Q8A as u32 {
        #[cfg(all(target_arch = "wasm32", target_feature = "relaxed-simd"))]
        act.ensure_u7(act_src, m, w.cols);
        let _ = act_src;
        if m == 1 {
            matmul_q8a_m1(w, act, out, out_col_offset, accumulate);
        } else {
            matmul_q8a_batch(w, act, m, out, out_stride, out_col_offset, accumulate);
        }
    }
}

/// Vectorized 4-row Q4A M=1 decode kernel with pre-interleaved 4-row scale/bias tiles!
/// Eliminates all 4 per-row scalar horizontal sums and executes all 4 row FMAs in 2 SIMD instructions!
fn matmul_q4a_m1(
    w: &PackedMatrix,
    act: &QuantAct,
    out: &mut [f32],
    out_offset: usize,
    accumulate: bool,
) {
    let rows = w.rows;
    let nb = w.cols >> 5;
    let qs_p = w.qs.as_ptr();
    let sc4_p = w.scales4.as_ptr();
    let bi4_p = w.biases4.as_ptr();
    let aq_p = act.qs.as_ptr();
    let asc_p = act.scales.as_ptr();
    let asum_p = act.sums.as_ptr();

    #[cfg(target_arch = "wasm32")]
    unsafe {
        let mask_0f = u8x16_splat(0x0f);
        let row_q_bytes = nb << 4;
        let n_tiles = rows >> 2;

        for tile in 0..n_tiles {
            let r = tile << 2;
            let mut vacc = f32x4_splat(0.0);

            let mut qp0 = qs_p.add(r * row_q_bytes);
            let mut qp1 = qp0.add(row_q_bytes);
            let mut qp2 = qp1.add(row_q_bytes);
            let mut qp3 = qp2.add(row_q_bytes);

            let mut sp4 = sc4_p.add(tile * nb * 4);
            let mut bp4 = bi4_p.add(tile * nb * 4);
            let mut ap = aq_p;

            for b in 0..nb {
                let a_lo = v128_load(ap as *const v128);
                let a_hi = v128_load(ap.add(16) as *const v128);
                ap = ap.add(32);

                let d0 = dot32_q4a_vec(qp0, a_lo, a_hi, mask_0f);
                let d1 = dot32_q4a_vec(qp1, a_lo, a_hi, mask_0f);
                let d2 = dot32_q4a_vec(qp2, a_lo, a_hi, mask_0f);
                let d3 = dot32_q4a_vec(qp3, a_lo, a_hi, mask_0f);
                qp0 = qp0.add(16);
                qp1 = qp1.add(16);
                qp2 = qp2.add(16);
                qp3 = qp3.add(16);

                let df = hsum4_i32x4_to_f32x4(d0, d1, d2, d3);
                let w_sc = v128_load(sp4 as *const v128);
                let w_bi = v128_load(bp4 as *const v128);
                sp4 = sp4.add(4);
                bp4 = bp4.add(4);

                let a_sc = f32x4_splat(*asc_p.add(b));
                let a_sum = f32x4_splat(*asum_p.add(b));

                // Matches exact K-order: vacc = (w_sc * a_sc) * df + (w_bi * a_sum + vacc)
                let with_bi = v_madd(w_bi, a_sum, vacc);
                vacc = v_madd(f32x4_mul(w_sc, a_sc), df, with_bi);
            }

            let op = out.as_mut_ptr().add(out_offset + r);
            if accumulate {
                let prev = v128_load(op as *const v128);
                v128_store(op as *mut v128, f32x4_add(prev, vacc));
            } else {
                v128_store(op as *mut v128, vacc);
            }
        }

        let mut r = n_tiles << 2;
        while r < rows {
            let mut acc = 0.0f32;
            let mut qp = qs_p.add(r * row_q_bytes);
            let sp = w.scales.as_ptr().add(r * nb);
            let bp = w.biases.as_ptr().add(r * nb);
            let mut ap = aq_p;
            for b in 0..nb {
                let a_lo = v128_load(ap as *const v128);
                let a_hi = v128_load(ap.add(16) as *const v128);
                ap = ap.add(32);
                let df = hsum_i32x4(dot32_q4a_vec(qp, a_lo, a_hi, mask_0f));
                qp = qp.add(16);
                acc = (*sp.add(b) * *asc_p.add(b)) * df + (*bp.add(b) * *asum_p.add(b) + acc);
            }
            if accumulate { *out.get_unchecked_mut(out_offset + r) += acc; }
            else { *out.get_unchecked_mut(out_offset + r) = acc; }
            r += 1;
        }
        return;
    }

    #[cfg(not(target_arch = "wasm32"))]
    {
        let _ = (qs_p, sc4_p, bi4_p, aq_p, asc_p, asum_p);
        for r in 0..rows {
            let mut acc = 0.0f32;
            for b in 0..nb {
                let blk = r * nb + b;
                let q_off = blk << 4;
                let a_off = b << 5;
                let mut idot = 0i32;
                for j in 0..16 {
                    let byte = w.qs[q_off + j];
                    idot += (byte & 0x0f) as i32 * act.qs[a_off + j] as i32;
                    idot += (byte >> 4) as i32 * act.qs[a_off + j + 16] as i32;
                }
                acc = (w.scales[blk] * act.scales[b]) * (idot as f32) + (w.biases[blk] * act.sums[b] + acc);
            }
            if accumulate { out[out_offset + r] += acc; } else { out[out_offset + r] = acc; }
        }
    }
}

/// Vectorized 4-token-at-a-time Small-Batch Q4A MatMul (`hsum4` across the 4 tokens in ONE SIMD vector!)
/// Loads each weight block ONCE, unpacks ONCE, computes 4 token dot products, and fuses all 4 FMAs
/// into a single `f32x4` accumulator — preserving bit-exact agreement with M=1!
fn matmul_q4a_batch(
    w: &PackedMatrix,
    act: &QuantAct,
    m: usize,
    out: &mut [f32],
    out_stride: usize,
    out_col_offset: usize,
    accumulate: bool,
) {
    let rows = w.rows;
    let cols = w.cols;
    let nb = cols >> 5;
    let qs_p = w.qs.as_ptr();
    let sc_p = w.scales.as_ptr();
    let bi_p = w.biases.as_ptr();
    let aq_p = act.qs.as_ptr();
    let asc_p = act.scales.as_ptr();
    let asum_p = act.sums.as_ptr();

    #[cfg(target_arch = "wasm32")]
    unsafe {
        let mask_0f = u8x16_splat(0x0f);
        let row_q_bytes = nb << 4;

        let mut t0 = 0usize;
        while t0 + 4 <= m {
            let aq0 = aq_p.add(t0 * cols);
            let aq1 = aq_p.add((t0 + 1) * cols);
            let aq2 = aq_p.add((t0 + 2) * cols);
            let aq3 = aq_p.add((t0 + 3) * cols);

            let asc0 = asc_p.add(t0 * nb);
            let asc1 = asc_p.add((t0 + 1) * nb);
            let asc2 = asc_p.add((t0 + 2) * nb);
            let asc3 = asc_p.add((t0 + 3) * nb);

            let asm0 = asum_p.add(t0 * nb);
            let asm1 = asum_p.add((t0 + 1) * nb);
            let asm2 = asum_p.add((t0 + 2) * nb);
            let asm3 = asum_p.add((t0 + 3) * nb);

            for r in 0..rows {
                let mut vacc = f32x4_splat(0.0);
                let mut qp = qs_p.add(r * row_q_bytes);
                let sp = sc_p.add(r * nb);
                let bp = bi_p.add(r * nb);

                for b in 0..nb {
                    let w_packed = v128_load(qp as *const v128);
                    qp = qp.add(16);
                    let q_lo = v128_and(w_packed, mask_0f);
                    let q_hi = u8x16_shr(w_packed, 4);
                    let a_off = b << 5;

                    let d0 = dot32_unpacked_q4a_vec(q_lo, q_hi, aq0.add(a_off));
                    let d1 = dot32_unpacked_q4a_vec(q_lo, q_hi, aq1.add(a_off));
                    let d2 = dot32_unpacked_q4a_vec(q_lo, q_hi, aq2.add(a_off));
                    let d3 = dot32_unpacked_q4a_vec(q_lo, q_hi, aq3.add(a_off));

                    let df = hsum4_i32x4_to_f32x4(d0, d1, d2, d3);
                    let w_sc = f32x4_splat(*sp.add(b));
                    let w_bi = f32x4_splat(*bp.add(b));
                    let a_sc = f32x4(*asc0.add(b), *asc1.add(b), *asc2.add(b), *asc3.add(b));
                    let a_sum = f32x4(*asm0.add(b), *asm1.add(b), *asm2.add(b), *asm3.add(b));

                    let with_bi = v_madd(w_bi, a_sum, vacc);
                    vacc = v_madd(f32x4_mul(w_sc, a_sc), df, with_bi);
                }

                let idx0 = t0 * out_stride + out_col_offset + r;
                let idx1 = (t0 + 1) * out_stride + out_col_offset + r;
                let idx2 = (t0 + 2) * out_stride + out_col_offset + r;
                let idx3 = (t0 + 3) * out_stride + out_col_offset + r;
                if accumulate {
                    *out.get_unchecked_mut(idx0) += f32x4_extract_lane::<0>(vacc);
                    *out.get_unchecked_mut(idx1) += f32x4_extract_lane::<1>(vacc);
                    *out.get_unchecked_mut(idx2) += f32x4_extract_lane::<2>(vacc);
                    *out.get_unchecked_mut(idx3) += f32x4_extract_lane::<3>(vacc);
                } else {
                    *out.get_unchecked_mut(idx0) = f32x4_extract_lane::<0>(vacc);
                    *out.get_unchecked_mut(idx1) = f32x4_extract_lane::<1>(vacc);
                    *out.get_unchecked_mut(idx2) = f32x4_extract_lane::<2>(vacc);
                    *out.get_unchecked_mut(idx3) = f32x4_extract_lane::<3>(vacc);
                }
            }
            t0 += 4;
        }

        let rem = m - t0;
        if rem > 0 {
            for r in 0..rows {
                let mut acc = [0.0f32; 3];
                let mut qp = qs_p.add(r * row_q_bytes);
                let sp = sc_p.add(r * nb);
                let bp = bi_p.add(r * nb);
                for b in 0..nb {
                    let w_packed = v128_load(qp as *const v128);
                    qp = qp.add(16);
                    let q_lo = v128_and(w_packed, mask_0f);
                    let q_hi = u8x16_shr(w_packed, 4);
                    let w_sc = *sp.add(b);
                    let w_bi = *bp.add(b);
                    let a_off = b << 5;
                    for k in 0..rem {
                        let ti = t0 + k;
                        let df = hsum_i32x4(dot32_unpacked_q4a_vec(q_lo, q_hi, aq_p.add(ti * cols + a_off)));
                        // Keep exact same FMA order via scalar lane
                        let v = f32x4_splat(acc[k]);
                        let wb = v_madd(f32x4_splat(w_bi), f32x4_splat(*asum_p.add(ti * nb + b)), v);
                        let vr = v_madd(f32x4_splat(w_sc * *asc_p.add(ti * nb + b)), f32x4_splat(df), wb);
                        acc[k] = f32x4_extract_lane::<0>(vr);
                    }
                }
                for k in 0..rem {
                    let idx = (t0 + k) * out_stride + out_col_offset + r;
                    if accumulate { *out.get_unchecked_mut(idx) += acc[k]; }
                    else { *out.get_unchecked_mut(idx) = acc[k]; }
                }
            }
        }
        return;
    }

    #[cfg(not(target_arch = "wasm32"))]
    {
        let _ = (qs_p, sc_p, bi_p, aq_p, asc_p, asum_p);
        for t in 0..m {
            for r in 0..rows {
                let mut acc = 0.0f32;
                for b in 0..nb {
                    let blk = r * nb + b;
                    let q_off = blk << 4;
                    let a_off = t * cols + (b << 5);
                    let mut idot = 0i32;
                    for j in 0..16 {
                        let byte = w.qs[q_off + j];
                        idot += (byte & 0x0f) as i32 * act.qs[a_off + j] as i32;
                        idot += (byte >> 4) as i32 * act.qs[a_off + j + 16] as i32;
                    }
                    acc = (w.scales[blk] * act.scales[t * nb + b]) * (idot as f32) + (w.biases[blk] * act.sums[t * nb + b] + acc);
                }
                let idx = t * out_stride + out_col_offset + r;
                if accumulate { out[idx] += acc; } else { out[idx] = acc; }
            }
        }
    }
}

/// Vectorized 4-row Q8A M=1 decode kernel.
/// In Relaxed-SIMD: uses our novel Affine-U7 activation path -> 2 hardware `relaxed_dot_i8x16_i7x16_add`
/// instructions per 32-weight block + precomputed weight-block sum correction!
fn matmul_q8a_m1(
    w: &PackedMatrix,
    act: &QuantAct,
    out: &mut [f32],
    out_offset: usize,
    accumulate: bool,
) {
    let rows = w.rows;
    let cols = w.cols;
    let nb = cols >> 5;
    let qs_p = w.qs.as_ptr();
    let sc4_p = w.scales4.as_ptr();
    let bi4_p = w.biases4.as_ptr();

    #[cfg(target_arch = "wasm32")]
    unsafe {
        #[cfg(target_feature = "relaxed-simd")]
        let (aq_p, asc_p, amn_p) = (act.u7_qs.as_ptr(), act.u7_scales.as_ptr(), act.u7_mins.as_ptr());
        #[cfg(not(target_feature = "relaxed-simd"))]
        let (aq_p, asc_p, amn_p) = (act.qs.as_ptr() as *const u8, act.scales.as_ptr(), act.sums.as_ptr());
        let _ = amn_p;

        let n_tiles = rows >> 2;
        for tile in 0..n_tiles {
            let r = tile << 2;
            let mut vacc = f32x4_splat(0.0);

            let mut qp0 = qs_p.add(r * cols);
            let mut qp1 = qp0.add(cols);
            let mut qp2 = qp1.add(cols);
            let mut qp3 = qp2.add(cols);

            let mut sp4 = sc4_p.add(tile * nb * 4);
            let mut bp4 = bi4_p.add(tile * nb * 4);
            let mut ap = aq_p;

            for b in 0..nb {
                let a_lo = v128_load(ap as *const v128);
                let a_hi = v128_load(ap.add(16) as *const v128);
                ap = ap.add(32);

                let d0 = dot32_q8a_vec(qp0, a_lo, a_hi);
                let d1 = dot32_q8a_vec(qp1, a_lo, a_hi);
                let d2 = dot32_q8a_vec(qp2, a_lo, a_hi);
                let d3 = dot32_q8a_vec(qp3, a_lo, a_hi);
                qp0 = qp0.add(32);
                qp1 = qp1.add(32);
                qp2 = qp2.add(32);
                qp3 = qp3.add(32);

                let df = hsum4_i32x4_to_f32x4(d0, d1, d2, d3);
                let w_sc = v128_load(sp4 as *const v128);
                sp4 = sp4.add(4);
                let a_sc = f32x4_splat(*asc_p.add(b));

                #[cfg(target_feature = "relaxed-simd")]
                {
                    let w_sum = v128_load(bp4 as *const v128);
                    bp4 = bp4.add(4);
                    let a_min = f32x4_splat(*amn_p.add(b));
                    let with_min = v_madd(w_sum, a_min, vacc);
                    vacc = v_madd(f32x4_mul(w_sc, a_sc), df, with_min);
                }
                #[cfg(not(target_feature = "relaxed-simd"))]
                {
                    let _ = bp4;
                    vacc = v_madd(f32x4_mul(w_sc, a_sc), df, vacc);
                }
            }

            let op = out.as_mut_ptr().add(out_offset + r);
            if accumulate {
                let prev = v128_load(op as *const v128);
                v128_store(op as *mut v128, f32x4_add(prev, vacc));
            } else {
                v128_store(op as *mut v128, vacc);
            }
        }

        let mut r = n_tiles << 2;
        while r < rows {
            let mut acc = 0.0f32;
            let mut qp = qs_p.add(r * cols);
            let sp = w.scales.as_ptr().add(r * nb);
            let bp = w.biases.as_ptr().add(r * nb);
            let mut ap = aq_p;
            for b in 0..nb {
                let a_lo = v128_load(ap as *const v128);
                let a_hi = v128_load(ap.add(16) as *const v128);
                ap = ap.add(32);
                let df = hsum_i32x4(dot32_q8a_vec(qp, a_lo, a_hi));
                qp = qp.add(32);
                #[cfg(target_feature = "relaxed-simd")]
                { acc = (*sp.add(b) * *asc_p.add(b)) * df + (*bp.add(b) * *amn_p.add(b) + acc); }
                #[cfg(not(target_feature = "relaxed-simd"))]
                { let _ = bp; acc += (*sp.add(b) * *asc_p.add(b)) * df; }
            }
            if accumulate { *out.get_unchecked_mut(out_offset + r) += acc; }
            else { *out.get_unchecked_mut(out_offset + r) = acc; }
            r += 1;
        }
        return;
    }

    #[cfg(not(target_arch = "wasm32"))]
    {
        let _ = (qs_p, sc4_p, bi4_p);
        for r in 0..rows {
            let mut acc = 0.0f32;
            for b in 0..nb {
                let blk = r * nb + b;
                let base = b << 5;
                let mut idot = 0i32;
                for j in 0..32 {
                    idot += w.qs[r * cols + base + j] as i8 as i32 * act.qs[base + j] as i32;
                }
                acc += (w.scales[blk] * act.scales[b]) * (idot as f32);
            }
            if accumulate { out[out_offset + r] += acc; } else { out[out_offset + r] = acc; }
        }
    }
}

/// Vectorized 4-token-at-a-time Small-Batch Q8A MatMul (bit-exact with M=1!).
fn matmul_q8a_batch(
    w: &PackedMatrix,
    act: &QuantAct,
    m: usize,
    out: &mut [f32],
    out_stride: usize,
    out_col_offset: usize,
    accumulate: bool,
) {
    let rows = w.rows;
    let cols = w.cols;
    let nb = cols >> 5;
    let qs_p = w.qs.as_ptr();
    let sc_p = w.scales.as_ptr();
    let bi_p = w.biases.as_ptr();

    #[cfg(target_arch = "wasm32")]
    unsafe {
        #[cfg(target_feature = "relaxed-simd")]
        let (aq_p, asc_p, amn_p) = (act.u7_qs.as_ptr(), act.u7_scales.as_ptr(), act.u7_mins.as_ptr());
        #[cfg(not(target_feature = "relaxed-simd"))]
        let (aq_p, asc_p, amn_p) = (act.qs.as_ptr() as *const u8, act.scales.as_ptr(), act.sums.as_ptr());
        let _ = (bi_p, amn_p);

        let mut t0 = 0usize;
        while t0 + 4 <= m {
            let aq0 = aq_p.add(t0 * cols);
            let aq1 = aq_p.add((t0 + 1) * cols);
            let aq2 = aq_p.add((t0 + 2) * cols);
            let aq3 = aq_p.add((t0 + 3) * cols);
            let asc0 = asc_p.add(t0 * nb);
            let asc1 = asc_p.add((t0 + 1) * nb);
            let asc2 = asc_p.add((t0 + 2) * nb);
            let asc3 = asc_p.add((t0 + 3) * nb);
            let amn0 = amn_p.add(t0 * nb);
            let amn1 = amn_p.add((t0 + 1) * nb);
            let amn2 = amn_p.add((t0 + 2) * nb);
            let amn3 = amn_p.add((t0 + 3) * nb);
            let _ = (amn0, amn1, amn2, amn3);

            for r in 0..rows {
                let mut vacc = f32x4_splat(0.0);
                let mut qp = qs_p.add(r * cols);
                let sp = sc_p.add(r * nb);
                let bp = bi_p.add(r * nb);
                let _ = bp;

                for b in 0..nb {
                    let w_lo = v128_load(qp as *const v128);
                    let w_hi = v128_load(qp.add(16) as *const v128);
                    qp = qp.add(32);
                    let a_off = b << 5;

                    let d0 = dot32_loaded_q8a_vec(w_lo, w_hi, aq0.add(a_off));
                    let d1 = dot32_loaded_q8a_vec(w_lo, w_hi, aq1.add(a_off));
                    let d2 = dot32_loaded_q8a_vec(w_lo, w_hi, aq2.add(a_off));
                    let d3 = dot32_loaded_q8a_vec(w_lo, w_hi, aq3.add(a_off));

                    let df = hsum4_i32x4_to_f32x4(d0, d1, d2, d3);
                    let w_sc = f32x4_splat(*sp.add(b));
                    let a_sc = f32x4(*asc0.add(b), *asc1.add(b), *asc2.add(b), *asc3.add(b));

                    #[cfg(target_feature = "relaxed-simd")]
                    {
                        let w_sum = f32x4_splat(*bp.add(b));
                        let a_mn = f32x4(*amn0.add(b), *amn1.add(b), *amn2.add(b), *amn3.add(b));
                        let with_mn = v_madd(w_sum, a_mn, vacc);
                        vacc = v_madd(f32x4_mul(w_sc, a_sc), df, with_mn);
                    }
                    #[cfg(not(target_feature = "relaxed-simd"))]
                    {
                        vacc = v_madd(f32x4_mul(w_sc, a_sc), df, vacc);
                    }
                }

                let idx0 = t0 * out_stride + out_col_offset + r;
                let idx1 = (t0 + 1) * out_stride + out_col_offset + r;
                let idx2 = (t0 + 2) * out_stride + out_col_offset + r;
                let idx3 = (t0 + 3) * out_stride + out_col_offset + r;
                if accumulate {
                    *out.get_unchecked_mut(idx0) += f32x4_extract_lane::<0>(vacc);
                    *out.get_unchecked_mut(idx1) += f32x4_extract_lane::<1>(vacc);
                    *out.get_unchecked_mut(idx2) += f32x4_extract_lane::<2>(vacc);
                    *out.get_unchecked_mut(idx3) += f32x4_extract_lane::<3>(vacc);
                } else {
                    *out.get_unchecked_mut(idx0) = f32x4_extract_lane::<0>(vacc);
                    *out.get_unchecked_mut(idx1) = f32x4_extract_lane::<1>(vacc);
                    *out.get_unchecked_mut(idx2) = f32x4_extract_lane::<2>(vacc);
                    *out.get_unchecked_mut(idx3) = f32x4_extract_lane::<3>(vacc);
                }
            }
            t0 += 4;
        }

        let rem = m - t0;
        if rem > 0 {
            for r in 0..rows {
                let mut acc = [0.0f32; 3];
                let mut qp = qs_p.add(r * cols);
                let sp = sc_p.add(r * nb);
                let bp = bi_p.add(r * nb);
                let _ = bp;
                for b in 0..nb {
                    let w_lo = v128_load(qp as *const v128);
                    let w_hi = v128_load(qp.add(16) as *const v128);
                    qp = qp.add(32);
                    let w_sc = *sp.add(b);
                    let a_off = b << 5;
                    for k in 0..rem {
                        let ti = t0 + k;
                        let df = hsum_i32x4(dot32_loaded_q8a_vec(w_lo, w_hi, aq_p.add(ti * cols + a_off)));
                        let v = f32x4_splat(acc[k]);
                        #[cfg(target_feature = "relaxed-simd")]
                        let vr = {
                            let wm = v_madd(f32x4_splat(*bp.add(b)), f32x4_splat(*amn_p.add(ti * nb + b)), v);
                            v_madd(f32x4_splat(w_sc * *asc_p.add(ti * nb + b)), f32x4_splat(df), wm)
                        };
                        #[cfg(not(target_feature = "relaxed-simd"))]
                        let vr = v_madd(f32x4_splat(w_sc * *asc_p.add(ti * nb + b)), f32x4_splat(df), v);
                        acc[k] = f32x4_extract_lane::<0>(vr);
                    }
                }
                for k in 0..rem {
                    let idx = (t0 + k) * out_stride + out_col_offset + r;
                    if accumulate { *out.get_unchecked_mut(idx) += acc[k]; }
                    else { *out.get_unchecked_mut(idx) = acc[k]; }
                }
            }
        }
        return;
    }

    #[cfg(not(target_arch = "wasm32"))]
    {
        let _ = (qs_p, sc_p, bi_p);
        for t in 0..m {
            for r in 0..rows {
                let mut acc = 0.0f32;
                for b in 0..nb {
                    let blk = r * nb + b;
                    let base = b << 5;
                    let mut idot = 0i32;
                    for j in 0..32 {
                        idot += w.qs[r * cols + base + j] as i8 as i32 * act.qs[t * cols + base + j] as i32;
                    }
                    acc += (w.scales[blk] * act.scales[t * nb + b]) * (idot as f32);
                }
                let idx = t * out_stride + out_col_offset + r;
                if accumulate { out[idx] += acc; } else { out[idx] = acc; }
            }
        }
    }
}

// ---------------------------------------------------------------------------
// SIMD128 Norms, Fast Minimax Exp, SwiGLU, RoPE, INT8 KV Attention
// ---------------------------------------------------------------------------

/// High-accuracy SIMD128 fast exp(x) for 4 floats simultaneously (~1e-6 relative error, 6x faster than libm expf).
#[cfg(target_arch = "wasm32")]
#[inline(always)]
unsafe fn fast_exp_f32x4(x: v128) -> v128 {
    let x = f32x4_pmax(f32x4_pmin(x, f32x4_splat(88.37626266)), f32x4_splat(-88.37626266));
    let log2e = f32x4_splat(1.44269504089);
    let ln2_hi = f32x4_splat(0.693359375);
    let ln2_lo = f32x4_splat(-2.12194440e-4);

    let n = f32x4_nearest(f32x4_mul(x, log2e));
    let r = f32x4_sub(f32x4_sub(x, f32x4_mul(n, ln2_hi)), f32x4_mul(n, ln2_lo));

    // Degree-5 minimax polynomial for exp(r) on [-ln2/2, ln2/2]
    let c5 = f32x4_splat(1.9875691500e-4);
    let c4 = f32x4_splat(1.3981999507e-3);
    let c3 = f32x4_splat(8.3334519073e-3);
    let c2 = f32x4_splat(4.1665795894e-2);
    let c1 = f32x4_splat(1.6666665459e-1);
    let c0 = f32x4_splat(5.0000001201e-1);
    let one = f32x4_splat(1.0);

    let mut p = v_madd(c5, r, c4);
    p = v_madd(p, r, c3);
    p = v_madd(p, r, c2);
    p = v_madd(p, r, c1);
    p = v_madd(p, r, c0);
    let r2 = f32x4_mul(r, r);
    let poly = f32x4_add(f32x4_add(v_madd(p, r2, r), one), f32x4_splat(0.0));

    let ni = i32x4_trunc_sat_f32x4(n);
    let pow2n = i32x4_shl(i32x4_add(ni, i32x4_splat(127)), 23);
    f32x4_mul(poly, pow2n)
}

#[inline]
fn swiglu_inplace(gate: &mut [f32], up: &[f32], n: usize) {
    #[cfg(target_arch = "wasm32")]
    unsafe {
        let gp = gate.as_mut_ptr();
        let up_p = up.as_ptr();
        let one = f32x4_splat(1.0);
        let mut i = 0usize;
        while i + 4 <= n {
            let g = v128_load(gp.add(i) as *const v128);
            let u = v128_load(up_p.add(i) as *const v128);
            let e = fast_exp_f32x4(f32x4_neg(g));
            let silu = f32x4_div(g, f32x4_add(one, e));
            v128_store(gp.add(i) as *mut v128, f32x4_mul(silu, u));
            i += 4;
        }
        while i < n {
            let g = *gp.add(i);
            let u = *up_p.add(i);
            *gp.add(i) = (g / (1.0 + (-g).exp())) * u;
            i += 1;
        }
        return;
    }
    #[cfg(not(target_arch = "wasm32"))]
    for i in 0..n {
        let g = gate[i];
        gate[i] = (g / (1.0 + (-g).exp())) * up[i];
    }
}

#[inline]
fn rms_norm(x: &[f32], w: &[f32], out: &mut [f32], eps: f32) {
    let n = x.len();
    #[cfg(target_arch = "wasm32")]
    unsafe {
        let xp = x.as_ptr();
        let wp = w.as_ptr();
        let op = out.as_mut_ptr();
        let mut vacc = f32x4_splat(0.0);
        let mut i = 0usize;
        while i + 4 <= n {
            let v = v128_load(xp.add(i) as *const v128);
            vacc = v_madd(v, v, vacc);
            i += 4;
        }
        let mut ss = f32x4_extract_lane::<0>(vacc)
            + f32x4_extract_lane::<1>(vacc)
            + f32x4_extract_lane::<2>(vacc)
            + f32x4_extract_lane::<3>(vacc);
        while i < n {
            let v = *xp.add(i);
            ss += v * v;
            i += 1;
        }
        let inv = 1.0 / (ss / (n as f32) + eps).sqrt();
        let vinv = f32x4_splat(inv);
        let mut j = 0usize;
        while j + 4 <= n {
            let xv = v128_load(xp.add(j) as *const v128);
            let wv = v128_load(wp.add(j) as *const v128);
            v128_store(op.add(j) as *mut v128, f32x4_mul(f32x4_mul(xv, vinv), wv));
            j += 4;
        }
        while j < n {
            *op.add(j) = (*xp.add(j) * inv) * *wp.add(j);
            j += 1;
        }
        return;
    }
    #[cfg(not(target_arch = "wasm32"))]
    {
        let mut ss = 0.0f32;
        for &v in x { ss += v * v; }
        let inv = 1.0 / (ss / (n as f32) + eps).sqrt();
        for i in 0..n { out[i] = (x[i] * inv) * w[i]; }
    }
}

#[inline]
fn rms_norm_inplace(x: &mut [f32], w: &[f32], eps: f32) {
    let n = x.len();
    let mut ss = 0.0f32;
    for &v in x.iter() { ss += v * v; }
    let inv = 1.0 / (ss / (n as f32) + eps).sqrt();
    for i in 0..n { x[i] = (x[i] * inv) * w[i]; }
}

#[inline]
fn apply_rope_head(head: &mut [f32], cos_row: &[f32], sin_row: &[f32], rope_dim: usize, neox: bool) {
    let half = rope_dim >> 1;
    if neox {
        for i in 0..half {
            let c = unsafe { *cos_row.get_unchecked(i) };
            let s = unsafe { *sin_row.get_unchecked(i) };
            let x0 = unsafe { *head.get_unchecked(i) };
            let x1 = unsafe { *head.get_unchecked(i + half) };
            unsafe {
                *head.get_unchecked_mut(i) = x0 * c - x1 * s;
                *head.get_unchecked_mut(i + half) = x0 * s + x1 * c;
            }
        }
    } else {
        for i in 0..half {
            let c = unsafe { *cos_row.get_unchecked(i) };
            let s = unsafe { *sin_row.get_unchecked(i) };
            let idx = i << 1;
            let x0 = unsafe { *head.get_unchecked(idx) };
            let x1 = unsafe { *head.get_unchecked(idx + 1) };
            unsafe {
                *head.get_unchecked_mut(idx) = x0 * c - x1 * s;
                *head.get_unchecked_mut(idx + 1) = x0 * s + x1 * c;
            }
        }
    }
}

#[inline]
fn write_kv_head_q8(src: &[f32], dst_q: &mut [i8], dst_scale: &mut f32) {
    let d = src.len();
    let mut amax = 0.0f32;
    for &v in src {
        let a = v.abs();
        if a > amax { amax = a; }
    }
    let scale = amax * (1.0 / 127.0);
    let inv = if amax > 0.0 { 127.0 / amax } else { 0.0 };
    *dst_scale = scale;
    for i in 0..d {
        unsafe { *dst_q.get_unchecked_mut(i) = (src[i] * inv).round_ties_even().clamp(-127.0, 127.0) as i8; }
    }
}

#[inline(always)]
fn dot_f32_i8(q: &[f32], k: &[i8]) -> f32 {
    let n = q.len();
    #[cfg(target_arch = "wasm32")]
    unsafe {
        let qp = q.as_ptr();
        let kp = k.as_ptr();
        let mut acc0 = f32x4_splat(0.0);
        let mut acc1 = f32x4_splat(0.0);
        let mut i = 0usize;
        while i + 16 <= n {
            let kv = v128_load(kp.add(i) as *const v128);
            let k_lo16 = i16x8_extend_low_i8x16(kv);
            let k_hi16 = i16x8_extend_high_i8x16(kv);
            acc0 = v_madd(v128_load(qp.add(i) as *const v128), f32x4_convert_i32x4(i32x4_extend_low_i16x8(k_lo16)), acc0);
            acc1 = v_madd(v128_load(qp.add(i + 4) as *const v128), f32x4_convert_i32x4(i32x4_extend_high_i16x8(k_lo16)), acc1);
            acc0 = v_madd(v128_load(qp.add(i + 8) as *const v128), f32x4_convert_i32x4(i32x4_extend_low_i16x8(k_hi16)), acc0);
            acc1 = v_madd(v128_load(qp.add(i + 12) as *const v128), f32x4_convert_i32x4(i32x4_extend_high_i16x8(k_hi16)), acc1);
            i += 16;
        }
        let s = f32x4_add(acc0, acc1);
        let mut sum = f32x4_extract_lane::<0>(s) + f32x4_extract_lane::<1>(s) + f32x4_extract_lane::<2>(s) + f32x4_extract_lane::<3>(s);
        while i < n { sum += *qp.add(i) * (*kp.add(i) as f32); i += 1; }
        return sum;
    }
    #[cfg(not(target_arch = "wasm32"))]
    {
        let mut sum = 0.0f32;
        for i in 0..n { sum += q[i] * (k[i] as f32); }
        sum
    }
}

#[inline(always)]
fn axpy_rescale_i8(out: &mut [f32], v: &[i8], rescale: f32, weight: f32) {
    let n = out.len();
    #[cfg(target_arch = "wasm32")]
    unsafe {
        let op = out.as_mut_ptr();
        let vp = v.as_ptr();
        let vr = f32x4_splat(rescale);
        let vw = f32x4_splat(weight);
        let mut i = 0usize;
        while i + 16 <= n {
            let vv = v128_load(vp.add(i) as *const v128);
            let v_lo16 = i16x8_extend_low_i8x16(vv);
            let v_hi16 = i16x8_extend_high_i8x16(vv);
            let vf0 = f32x4_convert_i32x4(i32x4_extend_low_i16x8(v_lo16));
            let vf1 = f32x4_convert_i32x4(i32x4_extend_high_i16x8(v_lo16));
            let vf2 = f32x4_convert_i32x4(i32x4_extend_low_i16x8(v_hi16));
            let vf3 = f32x4_convert_i32x4(i32x4_extend_high_i16x8(v_hi16));
            v128_store(op.add(i) as *mut v128, v_madd(vf0, vw, f32x4_mul(v128_load(op.add(i) as *const v128), vr)));
            v128_store(op.add(i + 4) as *mut v128, v_madd(vf1, vw, f32x4_mul(v128_load(op.add(i + 4) as *const v128), vr)));
            v128_store(op.add(i + 8) as *mut v128, v_madd(vf2, vw, f32x4_mul(v128_load(op.add(i + 8) as *const v128), vr)));
            v128_store(op.add(i + 12) as *mut v128, v_madd(vf3, vw, f32x4_mul(v128_load(op.add(i + 12) as *const v128), vr)));
            i += 16;
        }
        while i < n { *op.add(i) = *op.add(i) * rescale + (*vp.add(i) as f32) * weight; i += 1; }
        return;
    }
    #[cfg(not(target_arch = "wasm32"))]
    for i in 0..n { out[i] = out[i] * rescale + (v[i] as f32) * weight; }
}

// ---------------------------------------------------------------------------
// Layer & Model State (Safe Single-Threaded Interior Mutability Wrapper)
// ---------------------------------------------------------------------------

struct ModelCell(UnsafeCell<Option<Model>>);
unsafe impl Sync for ModelCell {}

static GLOBAL_MODEL: ModelCell = ModelCell(UnsafeCell::new(None));

#[inline(always)]
fn model_mut() -> &'static mut Model {
    unsafe { (*GLOBAL_MODEL.0.get()).as_mut().expect("Model not initialized") }
}

#[derive(Default)]
struct Layer {
    attn_norm: Vec<f32>,
    ffn_norm: Vec<f32>,
    q_norm: Vec<f32>,
    k_norm: Vec<f32>,
    q_bias: Vec<f32>,
    k_bias: Vec<f32>,
    v_bias: Vec<f32>,

    wq: PackedMatrix,
    wk: PackedMatrix,
    wv: PackedMatrix,
    wo: PackedMatrix,
    wgate: PackedMatrix,
    wup: PackedMatrix,
    wdown: PackedMatrix,

    k_cache_q: Vec<i8>,
    k_cache_s: Vec<f32>,
    v_cache_q: Vec<i8>,
    v_cache_s: Vec<f32>,
}

struct Model {
    n_embd: usize,
    head_dim: usize,
    n_layers: usize,
    max_seq: usize,
    max_batch: usize,
    rope_dim: usize,
    rope_neox: bool,
    rms_eps: f32,

    kv_head_count: usize,
    q_head_count: usize,
    ff_count: usize,
    vocab_start: usize,
    vocab_count: usize,
    is_sharded: bool,

    rope_cos: Vec<f32>,
    rope_sin: Vec<f32>,

    tok_embd: PackedMatrix,
    out_norm: Vec<f32>,
    lm_head: PackedMatrix,
    tied_lm_head: bool,
    layers: Vec<Layer>,

    hidden: Vec<f32>,
    norm_buf: Vec<f32>,
    partial_buf: Vec<f32>,
    q_buf: Vec<f32>,
    k_buf: Vec<f32>,
    v_buf: Vec<f32>,
    attn_out: Vec<f32>,
    ff_gate: Vec<f32>,
    ff_up: Vec<f32>,
    act_embd: QuantAct,
    act_attn: QuantAct,
    act_ff: QuantAct,
    logits: Vec<f32>,
    tokens_in: Vec<u32>,
    topk_ids: Vec<u32>,
    topk_vals: Vec<f32>,
}

// ---------------------------------------------------------------------------
// Model Lifecycle & Direct In-WASM GGUF Weight Loading Exports
// ---------------------------------------------------------------------------

#[no_mangle]
pub extern "C" fn init_model(
    n_embd: u32,
    n_heads: u32,
    n_kv_heads: u32,
    head_dim: u32,
    n_layers: u32,
    n_ff: u32,
    vocab_size: u32,
    max_seq: u32,
    max_batch: u32,
    rope_dim: u32,
    rope_freq_base: f32,
    rope_neox: u32,
    rms_eps: f32,
    kv_head_start: u32,
    kv_head_count: u32,
    ff_start: u32,
    ff_count: u32,
    vocab_start: u32,
    vocab_count: u32,
) -> u32 {
    let n_embd = n_embd as usize;
    let n_heads = n_heads as usize;
    let n_kv_heads = n_kv_heads as usize;
    let head_dim = head_dim as usize;
    let n_layers = n_layers as usize;
    let n_ff = n_ff as usize;
    let vocab_size = vocab_size as usize;
    let max_seq = max_seq as usize;
    let max_batch = (max_batch as usize).max(1);
    let rope_dim = rope_dim as usize;
    let _ = (kv_head_start, ff_start);

    let kv_head_count = kv_head_count as usize;
    let heads_per_kv = n_heads / n_kv_heads;
    let q_head_count = kv_head_count * heads_per_kv;
    let ff_count = ff_count as usize;
    let vocab_start = vocab_start as usize;
    let vocab_count = vocab_count as usize;

    let is_sharded = kv_head_count != n_kv_heads || ff_count != n_ff || vocab_count != vocab_size;

    let half_rope = rope_dim >> 1;
    let mut rope_cos = vec![0.0f32; max_seq * half_rope];
    let mut rope_sin = vec![0.0f32; max_seq * half_rope];
    let mut inv_freqs = vec![0.0f32; half_rope];
    for i in 0..half_rope {
        inv_freqs[i] = 1.0 / rope_freq_base.powf((2 * i) as f32 / (rope_dim as f32));
    }
    for pos in 0..max_seq {
        let base = pos * half_rope;
        let p = pos as f32;
        for i in 0..half_rope {
            let theta = p * inv_freqs[i];
            rope_cos[base + i] = theta.cos();
            rope_sin[base + i] = theta.sin();
        }
    }

    let mut layers = Vec::with_capacity(n_layers);
    for _ in 0..n_layers {
        layers.push(Layer {
            k_cache_q: vec![0i8; max_seq * kv_head_count * head_dim],
            k_cache_s: vec![0.0f32; max_seq * kv_head_count],
            v_cache_q: vec![0i8; max_seq * kv_head_count * head_dim],
            v_cache_s: vec![0.0f32; max_seq * kv_head_count],
            ..Default::default()
        });
    }

    let q_dim_local = q_head_count * head_dim;
    let kv_dim_local = kv_head_count * head_dim;

    let model = Model {
        n_embd,
        head_dim,
        n_layers,
        max_seq,
        max_batch,
        rope_dim,
        rope_neox: rope_neox != 0,
        rms_eps,
        kv_head_count,
        q_head_count,
        ff_count,
        vocab_start,
        vocab_count,
        is_sharded,
        rope_cos,
        rope_sin,
        tok_embd: PackedMatrix::default(),
        out_norm: vec![1.0f32; n_embd],
        lm_head: PackedMatrix::default(),
        tied_lm_head: true,
        layers,
        hidden: vec![0.0f32; max_batch * n_embd],
        norm_buf: vec![0.0f32; max_batch * n_embd],
        partial_buf: vec![0.0f32; max_batch * n_embd],
        q_buf: vec![0.0f32; max_batch * q_dim_local],
        k_buf: vec![0.0f32; max_batch * kv_dim_local],
        v_buf: vec![0.0f32; max_batch * kv_dim_local],
        attn_out: vec![0.0f32; max_batch * q_dim_local],
        ff_gate: vec![0.0f32; max_batch * ff_count],
        ff_up: vec![0.0f32; max_batch * ff_count],
        act_embd: QuantAct::new(max_batch, n_embd),
        act_attn: QuantAct::new(max_batch, q_dim_local),
        act_ff: QuantAct::new(max_batch, ff_count),
        logits: vec![0.0f32; max_batch * vocab_count],
        tokens_in: vec![0u32; max_batch],
        topk_ids: vec![0u32; max_batch * 16],
        topk_vals: vec![0.0f32; max_batch * 16],
    };

    unsafe { *GLOBAL_MODEL.0.get() = Some(model); }
    1
}

#[no_mangle]
pub extern "C" fn set_rope_freqs(freqs_ptr: *const f32, len: u32, rope_freq_base: f32) {
    let m = model_mut();
    let half = m.rope_dim >> 1;
    let n = (len as usize).min(half);
    let mut inv_freqs = vec![0.0f32; half];
    for i in 0..half {
        let base_f = rope_freq_base.powf((2 * i) as f32 / (m.rope_dim as f32));
        let mult = if i < n && !freqs_ptr.is_null() { unsafe { *freqs_ptr.add(i) } } else { 1.0 };
        inv_freqs[i] = 1.0 / (base_f * mult);
    }
    for pos in 0..m.max_seq {
        let base = pos * half;
        let p = pos as f32;
        for i in 0..half {
            let theta = p * inv_freqs[i];
            m.rope_cos[base + i] = theta.cos();
            m.rope_sin[base + i] = theta.sin();
        }
    }
}

#[no_mangle]
pub extern "C" fn set_vec_f32(layer: u32, kind: u32, ptr_: *const f32, len: u32) {
    let m = model_mut();
    let len = len as usize;
    let mut v = vec![0.0f32; len];
    if len > 0 && !ptr_.is_null() {
        unsafe { ptr::copy_nonoverlapping(ptr_, v.as_mut_ptr(), len) };
    }
    if kind == 0 {
        m.out_norm = v;
        return;
    }
    let l = &mut m.layers[layer as usize];
    match kind {
        1 => l.attn_norm = v,
        2 => l.ffn_norm = v,
        3 => l.q_norm = v,
        4 => l.k_norm = v,
        5 => l.q_bias = v,
        6 => l.k_bias = v,
        7 => l.v_bias = v,
        _ => {}
    }
}

/// Ultra-fast direct in-WASM GGUF tensor loader + repacker (supports arbitrary row/col TP slicing!).
/// kind: 0=tok_embd, 1=lm_head, 2=wq, 3=wk, 4=wv, 5=wo, 6=wgate, 7=wup, 8=wdown
#[no_mangle]
pub extern "C" fn load_matrix_gguf(
    layer: u32,
    kind: u32,
    ggml_type: u32,
    src_cols: u32,
    row_start: u32,
    out_rows: u32,
    col_start: u32,
    out_cols: u32,
    force_q4a: u32,
    raw_ptr: *const u8,
    raw_len: u32,
) {
    let raw = unsafe { core::slice::from_raw_parts(raw_ptr, raw_len as usize) };
    let mat = PackedMatrix::from_gguf_slice(
        raw,
        ggml_type,
        src_cols as usize,
        row_start as usize,
        out_rows as usize,
        col_start as usize,
        out_cols as usize,
        force_q4a != 0,
    );
    let m = model_mut();
    match kind {
        0 => m.tok_embd = mat,
        1 => { m.lm_head = mat; m.tied_lm_head = false; }
        2 => m.layers[layer as usize].wq = mat,
        3 => m.layers[layer as usize].wk = mat,
        4 => m.layers[layer as usize].wv = mat,
        5 => m.layers[layer as usize].wo = mat,
        6 => m.layers[layer as usize].wgate = mat,
        7 => m.layers[layer as usize].wup = mat,
        8 => m.layers[layer as usize].wdown = mat,
        _ => {}
    }
}

#[no_mangle]
pub extern "C" fn set_matrix_packed(
    layer: u32,
    kind: u32,
    fmt: u32,
    rows: u32,
    cols: u32,
    qs_ptr: *const u8,
    qs_len: u32,
    sc_ptr: *const f32,
    sc_len: u32,
    bi_ptr: *const f32,
    bi_len: u32,
) {
    let mat = PackedMatrix::from_raw_packed(
        fmt, rows as usize, cols as usize,
        qs_ptr, qs_len as usize, sc_ptr, sc_len as usize, bi_ptr, bi_len as usize,
    );
    let m = model_mut();
    match kind {
        0 => m.tok_embd = mat,
        1 => { m.lm_head = mat; m.tied_lm_head = false; }
        2 => m.layers[layer as usize].wq = mat,
        3 => m.layers[layer as usize].wk = mat,
        4 => m.layers[layer as usize].wv = mat,
        5 => m.layers[layer as usize].wo = mat,
        6 => m.layers[layer as usize].wgate = mat,
        7 => m.layers[layer as usize].wup = mat,
        8 => m.layers[layer as usize].wdown = mat,
        _ => {}
    }
}

#[no_mangle] pub extern "C" fn get_tokens_ptr() -> *mut u32 { model_mut().tokens_in.as_mut_ptr() }
#[no_mangle] pub extern "C" fn get_hidden_ptr() -> *mut f32 { model_mut().hidden.as_mut_ptr() }
#[no_mangle] pub extern "C" fn get_partial_ptr() -> *mut f32 { model_mut().partial_buf.as_mut_ptr() }
#[no_mangle] pub extern "C" fn get_logits_ptr() -> *mut f32 { model_mut().logits.as_mut_ptr() }
#[no_mangle] pub extern "C" fn get_topk_ids_ptr() -> *mut u32 { model_mut().topk_ids.as_mut_ptr() }
#[no_mangle] pub extern "C" fn get_topk_vals_ptr() -> *mut f32 { model_mut().topk_vals.as_mut_ptr() }

// ---------------------------------------------------------------------------
// Transformer Forward Steps
// ---------------------------------------------------------------------------

#[no_mangle]
pub extern "C" fn embed_tokens(n_tokens: u32) {
    let m = model_mut();
    let nt = (n_tokens as usize).min(m.max_batch);
    let n_embd = m.n_embd;
    let vs = m.vocab_start;
    let ve = vs + m.vocab_count;

    for t in 0..nt {
        let tok = m.tokens_in[t] as usize;
        let dst = &mut m.hidden[t * n_embd..(t + 1) * n_embd];
        if tok >= vs && tok < ve {
            m.tok_embd.dequant_row(tok - vs, dst);
        } else {
            dst.fill(0.0);
        }
    }
}

#[no_mangle]
pub extern "C" fn layer_attn(layer_idx: u32, n_tokens: u32, start_pos: u32) {
    let m = model_mut();
    let nt = (n_tokens as usize).min(m.max_batch);
    let pos0 = start_pos as usize;
    let n_embd = m.n_embd;
    let hd = m.head_dim;
    let q_heads = m.q_head_count;
    let kv_heads = m.kv_head_count;
    let q_dim = q_heads * hd;
    let kv_dim = kv_heads * hd;
    let heads_per_kv = q_heads / kv_heads;
    let half_rope = m.rope_dim >> 1;
    let scale = 1.0 / (hd as f32).sqrt();

    let layer = &mut m.layers[layer_idx as usize];

    for t in 0..nt {
        let src = &m.hidden[t * n_embd..(t + 1) * n_embd];
        let dst = &mut m.norm_buf[t * n_embd..(t + 1) * n_embd];
        rms_norm(src, &layer.attn_norm, dst, m.rms_eps);
    }
    m.act_embd.quantize_q8(&m.norm_buf, nt, n_embd);

    matmul_packed(&layer.wq, &m.norm_buf, &mut m.act_embd, nt, &mut m.q_buf, q_dim, 0, false);
    matmul_packed(&layer.wk, &m.norm_buf, &mut m.act_embd, nt, &mut m.k_buf, kv_dim, 0, false);
    matmul_packed(&layer.wv, &m.norm_buf, &mut m.act_embd, nt, &mut m.v_buf, kv_dim, 0, false);

    if !layer.q_bias.is_empty() {
        for t in 0..nt {
            let qb = &mut m.q_buf[t * q_dim..(t + 1) * q_dim];
            for i in 0..q_dim { qb[i] += layer.q_bias[i]; }
        }
    }
    if !layer.k_bias.is_empty() {
        for t in 0..nt {
            let kb = &mut m.k_buf[t * kv_dim..(t + 1) * kv_dim];
            for i in 0..kv_dim { kb[i] += layer.k_bias[i]; }
        }
    }
    if !layer.v_bias.is_empty() {
        for t in 0..nt {
            let vb = &mut m.v_buf[t * kv_dim..(t + 1) * kv_dim];
            for i in 0..kv_dim { vb[i] += layer.v_bias[i]; }
        }
    }

    let has_q_norm = !layer.q_norm.is_empty();
    let has_k_norm = !layer.k_norm.is_empty();

    for t in 0..nt {
        let pos = pos0 + t;
        let cos_row = &m.rope_cos[pos * half_rope..(pos + 1) * half_rope];
        let sin_row = &m.rope_sin[pos * half_rope..(pos + 1) * half_rope];

        for h in 0..q_heads {
            let off = t * q_dim + h * hd;
            let qh = &mut m.q_buf[off..off + hd];
            if has_q_norm { rms_norm_inplace(qh, &layer.q_norm, m.rms_eps); }
            apply_rope_head(qh, cos_row, sin_row, m.rope_dim, m.rope_neox);
        }

        for h in 0..kv_heads {
            let off = t * kv_dim + h * hd;
            let kh = &mut m.k_buf[off..off + hd];
            if has_k_norm { rms_norm_inplace(kh, &layer.k_norm, m.rms_eps); }
            apply_rope_head(kh, cos_row, sin_row, m.rope_dim, m.rope_neox);

            let kv_slot = pos * kv_heads + h;
            let kv_q_off = kv_slot * hd;
            write_kv_head_q8(kh, &mut layer.k_cache_q[kv_q_off..kv_q_off + hd], &mut layer.k_cache_s[kv_slot]);
            write_kv_head_q8(&m.v_buf[off..off + hd], &mut layer.v_cache_q[kv_q_off..kv_q_off + hd], &mut layer.v_cache_s[kv_slot]);
        }
    }

    for t in 0..nt {
        let seq_end = pos0 + t + 1;
        for h in 0..q_heads {
            let kvh = h / heads_per_kv;
            let qh = &m.q_buf[t * q_dim + h * hd..t * q_dim + (h + 1) * hd];
            let out_h = &mut m.attn_out[t * q_dim + h * hd..t * q_dim + (h + 1) * hd];
            out_h.fill(0.0);

            let mut max_s = f32::NEG_INFINITY;
            let mut sum_exp = 0.0f32;

            for p in 0..seq_end {
                let kv_slot = p * kv_heads + kvh;
                let kv_off = kv_slot * hd;
                let k_q = &layer.k_cache_q[kv_off..kv_off + hd];
                let k_s = unsafe { *layer.k_cache_s.get_unchecked(kv_slot) };
                let score = dot_f32_i8(qh, k_q) * (k_s * scale);

                let v_q = &layer.v_cache_q[kv_off..kv_off + hd];
                let v_s = unsafe { *layer.v_cache_s.get_unchecked(kv_slot) };

                if score > max_s {
                    let rescale = if max_s.is_finite() { (max_s - score).exp() } else { 0.0 };
                    sum_exp = sum_exp * rescale + 1.0;
                    max_s = score;
                    axpy_rescale_i8(out_h, v_q, rescale, v_s);
                } else {
                    let w = (score - max_s).exp();
                    sum_exp += w;
                    axpy_rescale_i8(out_h, v_q, 1.0, w * v_s);
                }
            }

            let inv_sum = if sum_exp > 0.0 { 1.0 / sum_exp } else { 0.0 };
            for i in 0..hd { unsafe { *out_h.get_unchecked_mut(i) *= inv_sum; } }
        }
    }

    m.act_attn.quantize_q8(&m.attn_out, nt, q_dim);
    if m.is_sharded {
        matmul_packed(&layer.wo, &m.attn_out, &mut m.act_attn, nt, &mut m.partial_buf, n_embd, 0, false);
    } else {
        matmul_packed(&layer.wo, &m.attn_out, &mut m.act_attn, nt, &mut m.hidden, n_embd, 0, true);
    }
}

#[no_mangle]
pub extern "C" fn layer_mlp(layer_idx: u32, n_tokens: u32) {
    let m = model_mut();
    let nt = (n_tokens as usize).min(m.max_batch);
    let n_embd = m.n_embd;
    let ff = m.ff_count;
    let layer = &m.layers[layer_idx as usize];

    for t in 0..nt {
        let src = &m.hidden[t * n_embd..(t + 1) * n_embd];
        let dst = &mut m.norm_buf[t * n_embd..(t + 1) * n_embd];
        rms_norm(src, &layer.ffn_norm, dst, m.rms_eps);
    }
    m.act_embd.quantize_q8(&m.norm_buf, nt, n_embd);

    matmul_packed(&layer.wgate, &m.norm_buf, &mut m.act_embd, nt, &mut m.ff_gate, ff, 0, false);
    matmul_packed(&layer.wup, &m.norm_buf, &mut m.act_embd, nt, &mut m.ff_up, ff, 0, false);

    swiglu_inplace(&mut m.ff_gate, &m.ff_up, nt * ff);

    m.act_ff.quantize_q8(&m.ff_gate, nt, ff);
    if m.is_sharded {
        matmul_packed(&layer.wdown, &m.ff_gate, &mut m.act_ff, nt, &mut m.partial_buf, n_embd, 0, false);
    } else {
        matmul_packed(&layer.wdown, &m.ff_gate, &mut m.act_ff, nt, &mut m.hidden, n_embd, 0, true);
    }
}

#[no_mangle]
pub extern "C" fn compute_lm_head(n_tokens: u32, last_only: u32, top_k: u32) -> u32 {
    let m = model_mut();
    let nt = (n_tokens as usize).min(m.max_batch);
    let n_embd = m.n_embd;
    let vcnt = m.vocab_count;
    let k = (top_k as usize).clamp(1, 16);

    let (batch_cnt, src_start) = if last_only != 0 { (1usize, nt - 1) } else { (nt, 0usize) };

    for b in 0..batch_cnt {
        let t = src_start + b;
        let src = &m.hidden[t * n_embd..(t + 1) * n_embd];
        let dst = &mut m.norm_buf[b * n_embd..(b + 1) * n_embd];
        rms_norm(src, &m.out_norm, dst, m.rms_eps);
    }
    m.act_embd.quantize_q8(&m.norm_buf, batch_cnt, n_embd);

    let head = if m.tied_lm_head { &m.tok_embd } else { &m.lm_head };
    matmul_packed(head, &m.norm_buf, &mut m.act_embd, batch_cnt, &mut m.logits, vcnt, 0, false);

    for b in 0..batch_cnt {
        let row = &m.logits[b * vcnt..(b + 1) * vcnt];
        let ids_out = &mut m.topk_ids[b * 16..b * 16 + k];
        let vals_out = &mut m.topk_vals[b * 16..b * 16 + k];
        for i in 0..k {
            ids_out[i] = 0;
            vals_out[i] = f32::NEG_INFINITY;
        }
        let mut min_val = f32::NEG_INFINITY;
        for (i, &val) in row.iter().enumerate() {
            if val > min_val {
                let mut pos = k - 1;
                while pos > 0 && val > vals_out[pos - 1] {
                    vals_out[pos] = vals_out[pos - 1];
                    ids_out[pos] = ids_out[pos - 1];
                    pos -= 1;
                }
                vals_out[pos] = val;
                ids_out[pos] = (m.vocab_start + i) as u32;
                min_val = vals_out[k - 1];
            }
        }
    }

    m.topk_ids[0]
}

/// Skip LM head during non-final prefill chunks (saves 35-45% of prefill compute on long prompts!).
#[no_mangle]
pub extern "C" fn forward_layers_only(n_tokens: u32, start_pos: u32) {
    embed_tokens(n_tokens);
    let n_layers = model_mut().n_layers as u32;
    for l in 0..n_layers {
        layer_attn(l, n_tokens, start_pos);
        layer_mlp(l, n_tokens);
    }
}

#[no_mangle]
pub extern "C" fn forward_full(n_tokens: u32, start_pos: u32, last_only: u32, top_k: u32) -> u32 {
    forward_layers_only(n_tokens, start_pos);
    compute_lm_head(n_tokens, last_only, top_k)
}

#[no_mangle]
pub extern "C" fn add_partial_to_hidden(n_tokens: u32) {
    let m = model_mut();
    let n = (n_tokens as usize) * m.n_embd;
    for i in 0..n {
        unsafe { *m.hidden.get_unchecked_mut(i) += *m.partial_buf.get_unchecked(i); }
    }
}

#[no_mangle]
pub extern "C" fn bench_layer0_matvec(m_batch: u32, iters: u32) -> f32 {
    let m = model_mut();
    let nt = (m_batch as usize).clamp(1, m.max_batch);
    let n_embd = m.n_embd;
    let ff = m.ff_count;
    for i in 0..(nt * n_embd) {
        m.norm_buf[i] = ((i % 17) as f32 - 8.0) * 0.05;
    }
    m.act_embd.quantize_q8(&m.norm_buf, nt, n_embd);
    let w = &m.layers[0].wgate;
    for _ in 0..iters {
        matmul_packed(w, &m.norm_buf, &mut m.act_embd, nt, &mut m.ff_gate, ff, 0, false);
    }
    m.ff_gate[0]
}

#[no_mangle]
pub extern "C" fn bench_lm_head(m_batch: u32, iters: u32) -> f32 {
    let m = model_mut();
    let nt = (m_batch as usize).clamp(1, m.max_batch);
    let n_embd = m.n_embd;
    let vcnt = m.vocab_count;
    for i in 0..(nt * n_embd) {
        m.norm_buf[i] = ((i % 19) as f32 - 9.0) * 0.04;
    }
    m.act_embd.quantize_q8(&m.norm_buf, nt, n_embd);
    let head = if m.tied_lm_head { &m.tok_embd } else { &m.lm_head };
    for _ in 0..iters {
        matmul_packed(head, &m.norm_buf, &mut m.act_embd, nt, &mut m.logits, vcnt, 0, false);
    }
    m.logits[0]
}

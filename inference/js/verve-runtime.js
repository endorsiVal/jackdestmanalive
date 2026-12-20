/**
 * Verve WebAssembly Runtime (`verve_core.wasm`, 7.1 KB)
 *
 * Powers every hot-path operation in jackdestmanalive.com/inference:
 *   1. Formally verified T3-style two-bucket cost meter (56 compile-time proved contracts)
 *   2. Zero-allocation multi-term chat thread batch search (`verve_search_batch`)
 *   3. Zero-allocation streaming Markdown byte lexer (`verve_scan_markdown`)
 *   4. Zero-allocation Server-Sent Events (`data:`) byte framer (`verve_extract_sse_data`)
 *   5. Verified Savings & Nonprofit Pledge calculators
 *   6. Live in-browser Verve-vs-JS hardware speed comparison
 */

const enc = new TextEncoder();
const dec = new TextDecoder();

// Linear memory arena layout (within 4 MiB initial WASM memory)
const MEM_QUERY_PTR = 4096;       // 4 KB scratch for search query
const MEM_SSE_IN = 8192;          // 56 KB SSE input chunk
const MEM_SSE_OUT = 65536;        // 32 KB SSE frame triples
const MEM_MD_IN = 98304;          // 256 KB Markdown input
const MEM_MD_OUT = 360448;        // 384 KB Markdown token triples (up to 32k tokens)
const MEM_SEARCH_IDX = 786432;    // 128 KB thread index table [ptr, len] (up to 16k threads)
const MEM_SEARCH_OUT = 917504;    // 128 KB search hits [doc_idx, score]
const MEM_SEARCH_ARENA = 1048576; // 2.5 MiB UTF-8 packed thread corpus
const MEM_BENCH_BASE = 3670016;   // 512 KB scratch for live browser benchmarks

function escapeHtml(s) {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export class VerveRuntime {
  constructor() {
    this.ready = false;
    this.ex = null;
    this.wasmBytes = 0;
    this.loadMs = 0;
    this.proofCert = null;
    this.benchReport = null;
    this._indexedThreadIds = [];
  }

  async init() {
    const t0 = performance.now();
    const [wasmResp, proofResp, reportResp] = await Promise.all([
      fetch('./wasm/verve_core.wasm'),
      fetch('./wasm/verve_core.proof.json').catch(() => null),
      fetch('./benchmarks/verve_report.json').catch(() => null),
    ]);
    if (!wasmResp.ok) throw new Error(`Failed to fetch verve_core.wasm (${wasmResp.status})`);
    const bytes = await wasmResp.arrayBuffer();
    this.wasmBytes = bytes.byteLength;
    const { instance } = await WebAssembly.instantiate(bytes);
    this.ex = instance.exports;
    this.loadMs = +(performance.now() - t0).toFixed(2);
    if (proofResp && proofResp.ok) {
      this.proofCert = await proofResp.json().catch(() => null);
    }
    if (reportResp && reportResp.ok) {
      this.benchReport = await reportResp.json().catch(() => null);
    }
    this.ready = true;
    return { wasmBytes: this.wasmBytes, loadMs: this.loadMs, exports: Object.keys(this.ex).length };
  }

  _views() {
    const buf = this.ex.memory.buffer;
    return {
      u8: new Uint8Array(buf),
      i8: new Int8Array(buf),
      i32: new Int32Array(buf),
      f32: new Float32Array(buf),
    };
  }

  // ---- 1. Formally Verified T3 Two-Bucket Cost Meter ----

  computeCostMicros(inTok, outTok, inRatePerM, outRatePerM) {
    if (!this.ready) return 0;
    const clampedIn = Math.max(0, Math.min(2_000_000, Math.round(inTok)));
    const clampedOut = Math.max(0, Math.min(2_000_000, Math.round(outTok)));
    return Number(
      this.ex.meter_compute_cost_micros(
        BigInt(clampedIn),
        BigInt(clampedOut),
        BigInt(Math.max(0, Math.round(inRatePerM))),
        BigInt(Math.max(0, Math.round(outRatePerM)))
      )
    );
  }

  refillBase(curBase, baseCap, elapsedSec, windowSec) {
    if (!this.ready) return Math.min(baseCap, curBase);
    const eSec = Math.max(0, Math.min(86400, Math.floor(elapsedSec)));
    const wSec = Math.max(1, Math.min(86400, Math.floor(windowSec)));
    return Number(
      this.ex.meter_refill_base(BigInt(Math.max(0, Math.round(curBase))), BigInt(Math.round(baseCap)), BigInt(eSec), BigInt(wSec))
    );
  }

  reserve(baseRem, overRem, estCost, maxReq) {
    const b = BigInt(Math.max(0, Math.round(baseRem)));
    const o = BigInt(Math.max(0, Math.round(overRem)));
    const c = BigInt(Math.max(0, Math.round(estCost)));
    const m = BigInt(Math.max(0, Math.round(maxReq)));
    const ok = this.ex.meter_can_afford(b, o, c, m) === 1;
    if (!ok) {
      return {
        allowed: false,
        reason: estCost > maxReq ? 'cap_exceeded' : 'insufficient_buckets',
        newBase: Number(b),
        newOver: Number(o),
        overSpent: 0,
      };
    }
    const newBase = Number(this.ex.meter_reserve_base(b, o, c, m));
    const newOver = Number(this.ex.meter_reserve_over(b, o, c, m));
    return {
      allowed: newBase >= 0 && newOver >= 0,
      reason: 'ok',
      newBase,
      newOver,
      overSpent: Math.max(0, Number(o) - newOver),
    };
  }

  settle(baseAfter, overAfter, baseCap, overCap, reserved, actual, overSpent) {
    const ba = BigInt(Math.max(0, Math.round(baseAfter)));
    const oa = BigInt(Math.max(0, Math.round(overAfter)));
    const bc = BigInt(Math.max(0, Math.round(baseCap)));
    const oc = BigInt(Math.max(0, Math.round(overCap)));
    const res = BigInt(Math.max(0, Math.round(reserved)));
    const act = BigInt(Math.max(0, Math.round(actual)));
    const os = BigInt(Math.max(0, Math.min(Math.round(reserved), Math.round(overSpent))));
    return {
      newBase: Number(this.ex.meter_settle_base(ba, bc, res, act, os)),
      newOver: Number(this.ex.meter_settle_over(ba, oa, oc, res, act, os)),
    };
  }

  calcAnnualSavingsUsd(billsMo, mealsWk, docsYr, adminHrsWk, hourlyVal) {
    if (!this.ready) return 0;
    return Number(
      this.ex.calc_annual_savings_usd(
        BigInt(Math.max(0, Math.min(5000, Math.round(billsMo)))),
        BigInt(Math.max(0, Math.min(1000, Math.round(mealsWk)))),
        BigInt(Math.max(0, Math.min(50000, Math.round(docsYr)))),
        BigInt(Math.max(0, Math.min(80, Math.round(adminHrsWk)))),
        BigInt(Math.max(0, Math.min(500, Math.round(hourlyVal))))
      )
    );
  }

  calcNonprofitPledgeCents(revenueCents, infraCostCents, pledgeBps) {
    if (!this.ready) return 0;
    return Number(
      this.ex.calc_nonprofit_pledge_cents(
        BigInt(Math.max(0, Math.round(revenueCents))),
        BigInt(Math.max(0, Math.round(infraCostCents))),
        BigInt(Math.max(0, Math.min(10000, Math.round(pledgeBps))))
      )
    );
  }

  // ---- 2. Zero-Allocation Instant Thread Corpus Search ----

  indexThreads(threads) {
    if (!this.ready) return;
    const { u8, i32 } = this._views();
    const maxEnd = MEM_BENCH_BASE - 1024;
    let cursor = MEM_SEARCH_ARENA;
    this._indexedThreadIds = [];

    for (let idx = 0; idx < threads.length && idx < 16000; idx++) {
      const th = threads[idx];
      const text = `${th.title || ''} ${(th.messages || []).map((m) => m.content || '').join(' ')}`.slice(0, 4096);
      if (cursor + text.length * 3 >= maxEnd) break;
      const res = enc.encodeInto(text, u8.subarray(cursor, maxEnd));
      i32[(MEM_SEARCH_IDX >> 2) + idx * 2] = cursor;
      i32[(MEM_SEARCH_IDX >> 2) + idx * 2 + 1] = res.written;
      cursor += res.written;
      this._indexedThreadIds.push(th.id);
    }
  }

  searchThreads(query) {
    if (!this.ready) return { ids: null, elapsedMs: 0 };
    const trimmed = (query || '').trim();
    if (!trimmed) return { ids: null, elapsedMs: 0 };
    const { u8, i32 } = this._views();
    const qBytes = enc.encodeInto(trimmed.slice(0, 512), u8.subarray(MEM_QUERY_PTR, MEM_QUERY_PTR + 1024));
    const t0 = performance.now();
    const hits = this.ex.verve_search_batch(
      MEM_SEARCH_IDX,
      this._indexedThreadIds.length,
      MEM_QUERY_PTR,
      qBytes.written,
      MEM_SEARCH_OUT,
      16000
    );
    const elapsedMs = performance.now() - t0;
    const ranked = [];
    const cap = Math.min(hits, 16000);
    for (let i = 0; i < cap; i++) {
      const docIdx = i32[(MEM_SEARCH_OUT >> 2) + i * 2];
      const score = i32[(MEM_SEARCH_OUT >> 2) + i * 2 + 1];
      ranked.push({ id: this._indexedThreadIds[docIdx], score });
    }
    ranked.sort((a, b) => b.score - a.score);
    return { ids: ranked.map((r) => r.id), elapsedMs };
  }

  /**
   * Zero-allocation single-document multi-term scorer using scratch memory
   * (safe to run alongside the pre-indexed chat thread arena).
   */
  scoreText(haystack, query) {
    if (!this.ready || !haystack || !query) return 0;
    const { u8 } = this._views();
    const maxHay = MEM_SSE_OUT - MEM_SSE_IN - 64;
    const hb = enc.encodeInto(haystack.slice(0, maxHay), u8.subarray(MEM_SSE_IN, MEM_SSE_IN + maxHay));
    const qb = enc.encodeInto(query.trim().slice(0, 512), u8.subarray(MEM_QUERY_PTR, MEM_QUERY_PTR + 1024));
    return this.ex.verve_search_score(MEM_SSE_IN, hb.written, MEM_QUERY_PTR, qb.written);
  }

  // ---- 3. Zero-Allocation SSE Frame Extractor ----

  extractSSEFrames(chunkStr) {
    if (!this.ready || !chunkStr) return [];
    const { u8, i32 } = this._views();
    const maxIn = MEM_SSE_OUT - MEM_SSE_IN - 64;
    const encoded = enc.encodeInto(chunkStr, u8.subarray(MEM_SSE_IN, MEM_SSE_IN + maxIn));
    const count = this.ex.verve_extract_sse_data(MEM_SSE_IN, encoded.written, MEM_SSE_OUT, 2048);
    const frames = [];
    for (let i = 0; i < count; i++) {
      const base = (MEM_SSE_OUT >> 2) + i * 3;
      const kind = i32[base];
      const start = i32[base + 1];
      const end = i32[base + 2];
      if (kind === 2) {
        frames.push({ done: true, data: '[DONE]' });
      } else {
        frames.push({ done: false, data: dec.decode(u8.subarray(MEM_SSE_IN + start, MEM_SSE_IN + end)) });
      }
    }
    return frames;
  }

  // ---- 4. Zero-Allocation Streaming Markdown Renderer (XSS-Safe) ----

  renderMarkdown(mdText) {
    if (!mdText) return '';
    if (!this.ready || mdText.length > 120000) {
      return `<p>${escapeHtml(mdText).replace(/\n/g, '<br>')}</p>`;
    }
    const { u8, i32 } = this._views();
    const maxIn = MEM_MD_OUT - MEM_MD_IN - 64;
    const encRes = enc.encodeInto(mdText, u8.subarray(MEM_MD_IN, MEM_MD_IN + maxIn));
    const nToks = this.ex.verve_scan_markdown(MEM_MD_IN, encRes.written, MEM_MD_OUT, 28000);

    let html = '';
    let inCodeBlock = false;
    let inList = false;
    let paraOpen = false;

    const closePara = () => {
      if (paraOpen) { html += '</p>'; paraOpen = false; }
    };
    const closeList = () => {
      if (inList) { html += '</ul>'; inList = false; }
    };
    const ensurePara = () => {
      if (!paraOpen && !inList) { html += '<p>'; paraOpen = true; }
    };

    let inLi = false;
    const closeLi = () => {
      if (inLi) { html += '</li>'; inLi = false; }
    };

    for (let i = 0; i < nToks; i++) {
      const base = (MEM_MD_OUT >> 2) + i * 3;
      const kind = i32[base];
      const s = i32[base + 1];
      const e = i32[base + 2];
      const slice = dec.decode(u8.subarray(MEM_MD_IN + s, MEM_MD_IN + e));

      if (kind === 1) {
        // CODE_FENCE
        closeLi(); closeList(); closePara();
        if (!inCodeBlock) {
          const lang = escapeHtml(slice.slice(3).trim() || 'text');
          html += `<div class="code-block"><div class="code-head"><span>${lang}</span><button type="button" class="copy-code-btn" data-copy-code>Copy</button></div><pre><code>`;
          inCodeBlock = true;
        } else {
          html += '</code></pre></div>';
          inCodeBlock = false;
        }
      } else if (inCodeBlock) {
        html += kind === 6 ? '\n' : escapeHtml(slice);
      } else if (kind === 2) {
        // HEADING
        closeLi(); closeList(); closePara();
        const m = slice.match(/^(#{1,4})\s*(.*)$/);
        const level = m ? Math.min(4, Math.max(2, m[1].length + 1)) : 3;
        const headingText = m ? m[2] : slice.replace(/^#+/, '').trim();
        html += `<h${level}>${escapeHtml(headingText)}</h${level}>`;
      } else if (kind === 3) {
        // BULLET
        closePara();
        closeLi();
        if (!inList) { html += '<ul>'; inList = true; }
        html += '<li>';
        inLi = true;
      } else if (kind === 4) {
        // INLINE_CODE
        if (!inLi) ensurePara();
        html += `<code>${escapeHtml(slice)}</code>`;
      } else if (kind === 5) {
        // BOLD
        if (!inLi) ensurePara();
        html += `<strong>${escapeHtml(slice)}</strong>`;
      } else if (kind === 6) {
        // NEWLINE
        if (inLi) {
          closeLi();
        } else if (paraOpen) {
          closePara();
        }
      } else {
        // TEXT
        if (!inLi) {
          closeList();
          ensurePara();
        }
        html += escapeHtml(slice);
      }
    }

    if (inCodeBlock) html += '</code></pre></div>';
    closeLi();
    closeList();
    closePara();
    return html || `<p>${escapeHtml(mdText)}</p>`;
  }

  // ---- 5. Live In-Browser Verve WASM vs JS Speed Test ----

  runLiveBrowserBenchmark() {
    if (!this.ready) throw new Error('Verve WASM not loaded');
    const { i8, f32 } = this._views();

    // 1. Q8 INT8xINT8 Dot Product (32,768 x 250 reps = 8.19M MACs)
    const qn = 32768;
    const qaPtr = MEM_BENCH_BASE;
    const qbPtr = MEM_BENCH_BASE + qn;
    const jsA = new Int8Array(qn);
    const jsB = new Int8Array(qn);
    for (let i = 0; i < qn; i++) {
      const a = (i % 7) - 3;
      const b = (i % 5) - 2;
      i8[qaPtr + i] = a; i8[qbPtr + i] = b;
      jsA[i] = a; jsB[i] = b;
    }
    this.ex.bench_q8_dot(qaPtr, qbPtr, qn); // warmup
    let t0 = performance.now();
    let vDot = 0;
    for (let r = 0; r < 250; r++) vDot = (vDot + this.ex.bench_q8_dot(qaPtr, qbPtr, qn)) | 0;
    const verveQ8Ms = performance.now() - t0;

    let jDot = 0;
    const runJsDot = (a, b, n) => { let s = 0; for (let i = 0; i < n; i++) s = (s + a[i] * b[i]) | 0; return s; };
    runJsDot(jsA, jsB, qn); // warmup
    t0 = performance.now();
    for (let r = 0; r < 250; r++) jDot = (jDot + runJsDot(jsA, jsB, qn)) | 0;
    const jsQ8Ms = performance.now() - t0;

    // 2. Dense f32 Matmul (128x128 x 3 reps)
    const mn = 128;
    const aOff = MEM_BENCH_BASE;
    const bOff = aOff + mn * mn * 4;
    const cOff = bOff + mn * mn * 4;
    const jMa = new Float32Array(mn * mn), jMb = new Float32Array(mn * mn), jMc = new Float32Array(mn * mn);
    for (let i = 0; i < mn * mn; i++) {
      const va = (i % 13) * 0.1;
      const vb = (i % 17) * 0.1;
      f32[(aOff >> 2) + i] = va; f32[(bOff >> 2) + i] = vb;
      jMa[i] = va; jMb[i] = vb;
    }
    this.ex.bench_matmul_f32(aOff, bOff, cOff, mn);
    t0 = performance.now();
    for (let r = 0; r < 3; r++) this.ex.bench_matmul_f32(aOff, bOff, cOff, mn);
    const verveMmMs = (performance.now() - t0) / 3;

    const runJsMm = () => {
      jMc.fill(0);
      for (let i = 0; i < mn; i++) {
        const ci = i * mn, ai = i * mn;
        for (let k = 0; k < mn; k++) {
          const aik = jMa[ai + k];
          const bk = k * mn;
          for (let j = 0; j < mn; j++) jMc[ci + j] = Math.fround(jMc[ci + j] + Math.fround(aik * jMb[bk + j]));
        }
      }
      let s = 0; for (let i = 0; i < mn * mn; i++) s = Math.fround(s + jMc[i]); return s;
    };
    runJsMm();
    t0 = performance.now();
    for (let r = 0; r < 3; r++) runJsMm();
    const jsMmMs = (performance.now() - t0) / 3;

    // 3. Spectral-Norm (250x10)
    const uPtr = MEM_BENCH_BASE, vPtr = uPtr + 4096, tmpPtr = vPtr + 4096;
    this.ex.bench_spectral_norm(100, 3, uPtr, vPtr, tmpPtr);
    t0 = performance.now();
    const vSn = this.ex.bench_spectral_norm(250, 10, uPtr, vPtr, tmpPtr);
    const verveSnMs = performance.now() - t0;

    const runJsSn = (n, iters) => {
      const u = new Float64Array(n).fill(1), v = new Float64Array(n), tmp = new Float64Array(n);
      const A = (i, j) => 1.0 / ((((i + j) * (i + j + 1)) >> 1) + i + 1);
      for (let it = 0; it < iters; it++) {
        for (let i = 0; i < n; i++) { let s = 0; for (let j = 0; j < n; j++) s += A(i, j) * u[j]; tmp[i] = s; }
        for (let i = 0; i < n; i++) { let s = 0; for (let j = 0; j < n; j++) s += A(j, i) * tmp[j]; v[i] = s; }
        for (let i = 0; i < n; i++) { let s = 0; for (let j = 0; j < n; j++) s += A(i, j) * v[j]; tmp[i] = s; }
        for (let i = 0; i < n; i++) { let s = 0; for (let j = 0; j < n; j++) s += A(j, i) * tmp[j]; u[i] = s; }
      }
      let vbv = 0, vv = 0; for (let i = 0; i < n; i++) { vbv += u[i] * v[i]; vv += v[i] * v[i]; }
      return Math.sqrt(vbv / vv);
    };
    runJsSn(100, 3);
    t0 = performance.now();
    const jSn = runJsSn(250, 10);
    const jsSnMs = performance.now() - t0;

    return {
      exactMatch: vDot === jDot && Math.abs(vSn - jSn) < 1e-9,
      q8Dot: { verveMs: +verveQ8Ms.toFixed(2), jsMs: +jsQ8Ms.toFixed(2), speedup: +(jsQ8Ms / Math.max(0.01, verveQ8Ms)).toFixed(1) },
      matmul: { verveMs: +verveMmMs.toFixed(2), jsMs: +jsMmMs.toFixed(2), speedup: +(jsMmMs / Math.max(0.01, verveMmMs)).toFixed(1) },
      spectralNorm: { verveMs: +verveSnMs.toFixed(2), jsMs: +jsSnMs.toFixed(2), speedup: +(jsSnMs / Math.max(0.01, verveSnMs)).toFixed(1) },
    };
  }
}

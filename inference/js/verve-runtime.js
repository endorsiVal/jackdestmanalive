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
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const PREVIEW_CODE_LANGS = new Set(['html', 'htm', 'svg']);
const STUDIO_CODE_LANGS = new Set([
  'html',
  'htm',
  'svg',
  'js',
  'javascript',
  'ts',
  'css',
  'json',
  'py',
  'python',
]);

function sanitizeSafeUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048) return null;
  // Block ASCII control chars, whitespace, and HTML-breaking delimiters inside URLs.
  if (/[\u0000-\u0020\u007f"<>`]/.test(trimmed)) return null;
  if (!/^https?:\/\//i.test(trimmed)) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return trimmed;
  } catch {
    return null;
  }
}

function isUnsafeUrlScheme(rawUrl) {
  if (typeof rawUrl !== 'string') return false;
  // Strip control characters and whitespace to catch obfuscated schemes like `java\tscript:`.
  const compact = rawUrl.replace(/[\u0000-\u0020\u007f]+/g, '');
  if (/^(?:javascript|vbscript|data|file|blob):/i.test(compact)) return true;
  if (/^&#/i.test(compact) && compact.includes(':')) return true;
  return false;
}

function findMatchingParen(str, openIdx) {
  let depth = 0;
  for (let i = openIdx; i < str.length; i++) {
    const ch = str[i];
    if (ch === '(') depth += 1;
    else if (ch === ')') {
      depth -= 1;
      if (depth === 0) return i;
    } else if (ch === '\n') {
      return -1;
    }
  }
  return -1;
}

function renderInlinePlain(text, opts = {}) {
  const allowLinks = opts.allowLinks !== false;
  const allowItalic = opts.allowItalic !== false;
  const allowBold = opts.allowBold !== false;
  const allowCode = opts.allowCode !== false;
  const s = String(text ?? '');
  let out = '';
  let i = 0;

  while (i < s.length) {
    const ch = s[i];

    // Inline code backticks (used inside headings or fallback text).
    if (allowCode && ch === '`') {
      const end = s.indexOf('`', i + 1);
      if (end > i + 1) {
        out += `<code>${escapeHtml(s.slice(i + 1, end))}</code>`;
        i = end + 1;
        continue;
      }
    }

    // Markdown image syntax ![alt](url): never emit <img> tags (zero external requests / XSS).
    if (ch === '!' && s[i + 1] === '[') {
      const closeBracket = s.indexOf(']', i + 2);
      if (closeBracket >= i + 2 && s[closeBracket + 1] === '(') {
        const closeParen = findMatchingParen(s, closeBracket + 1);
        if (closeParen > closeBracket + 1) {
          const alt = s.slice(i + 2, closeBracket);
          const rawUrl = s.slice(closeBracket + 2, closeParen);
          if (isUnsafeUrlScheme(rawUrl)) {
            out += escapeHtml(alt);
          } else {
            out += escapeHtml(s.slice(i, closeParen + 1));
          }
          i = closeParen + 1;
          continue;
        }
      }
    }

    // Safe Markdown links [label](https://... | http://...).
    if (allowLinks && ch === '[') {
      const closeBracket = s.indexOf(']', i + 1);
      if (
        closeBracket > i + 1 &&
        s[closeBracket + 1] === '(' &&
        !s.slice(i + 1, closeBracket).includes('[')
      ) {
        const closeParen = findMatchingParen(s, closeBracket + 1);
        if (closeParen > closeBracket + 1) {
          const label = s.slice(i + 1, closeBracket);
          const rawUrl = s.slice(closeBracket + 2, closeParen);
          const safeUrl = sanitizeSafeUrl(rawUrl);
          const renderedLabel = renderInlinePlain(label, {
            allowLinks: false,
            allowItalic,
            allowBold,
            allowCode,
          });
          if (safeUrl) {
            out += `<a href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer" class="md-link">${renderedLabel}</a>`;
          } else if (isUnsafeUrlScheme(rawUrl)) {
            out += renderedLabel;
          } else {
            out += `[${renderedLabel}](${escapeHtml(rawUrl)})`;
          }
          i = closeParen + 1;
          continue;
        }
      }
    }

    // Bold **text** (when present inside headings or fallback text).
    if (allowBold && ch === '*' && s[i + 1] === '*') {
      // Handle ***bold italic*** cleanly.
      if (allowItalic && s[i + 2] === '*' && s[i + 3] && !/\s/.test(s[i + 3])) {
        const endTri = s.indexOf('***', i + 3);
        if (endTri > i + 3 && !/\s/.test(s[endTri - 1])) {
          out += `<strong><em>${renderInlinePlain(s.slice(i + 3, endTri), {
            allowLinks,
            allowItalic: false,
            allowBold: false,
            allowCode,
          })}</em></strong>`;
          i = endTri + 3;
          continue;
        }
      }
      const endBold = s.indexOf('**', i + 2);
      if (endBold > i + 2) {
        out += `<strong>${renderInlinePlain(s.slice(i + 2, endBold), {
          allowLinks,
          allowItalic,
          allowBold: false,
          allowCode,
        })}</strong>`;
        i = endBold + 2;
        continue;
      }
    }

    // Inline italic *text* without breaking **bold** or arithmetic `2 * 3 * 4`.
    if (
      allowItalic &&
      ch === '*' &&
      s[i + 1] !== '*' &&
      i + 1 < s.length &&
      !/\s/.test(s[i + 1])
    ) {
      let endItalic = -1;
      for (let j = i + 1; j < s.length; j++) {
        if (s[j] === '*') {
          if (s[j + 1] === '*') {
            j += 1; // skip ** delimiter
            continue;
          }
          if (j > i + 1 && !/\s/.test(s[j - 1]) && s[j - 1] !== '*') {
            endItalic = j;
            break;
          }
        }
      }
      if (endItalic > i + 1) {
        out += `<em>${renderInlinePlain(s.slice(i + 1, endItalic), {
          allowLinks,
          allowItalic: false,
          allowBold,
          allowCode,
        })}</em>`;
        i = endItalic + 1;
        continue;
      }
    }

    // Emit literal character safely escaped.
    if (ch === '&') out += '&amp;';
    else if (ch === '<') out += '&lt;';
    else if (ch === '>') out += '&gt;';
    else if (ch === '"') out += '&quot;';
    else if (ch === "'") out += '&#39;';
    else out += ch;
    i += 1;
  }

  return out;
}

function renderInlineTokens(tokens, opts = {}) {
  const allowLinks = opts.allowLinks !== false;
  if (!tokens || !tokens.length) return '';
  let out = '';

  for (let idx = 0; idx < tokens.length; idx++) {
    const tok = tokens[idx];

    // Handle cross-token Markdown links like `[**Bold** `code`](https://...)`.
    if (allowLinks && tok.kind === 7 && tok.slice.includes('[')) {
      const openPos = tok.slice.lastIndexOf('[');
      const isImage = openPos > 0 && tok.slice[openPos - 1] === '!';
      const hasCloseBracketInSame = tok.slice.indexOf(']', openPos + 1) !== -1;
      if (!hasCloseBracketInSame) {
        let closeTokIdx = -1;
        let closeBracketPos = -1;
        let closeParenPos = -1;
        for (let k = idx + 1; k < tokens.length; k++) {
          if (tokens[k].kind === 7) {
            const cb = tokens[k].slice.indexOf('](');
            if (cb !== -1) {
              const beforeCb = tokens[k].slice.slice(0, cb);
              if (beforeCb.includes('[') || beforeCb.includes(']')) break;
              const cp = findMatchingParen(tokens[k].slice, cb + 1);
              if (cp > cb + 1) {
                closeTokIdx = k;
                closeBracketPos = cb;
                closeParenPos = cp;
              }
              break;
            }
            if (tokens[k].slice.includes('[') || tokens[k].slice.includes(']')) {
              break;
            }
          }
        }
        if (closeTokIdx !== -1) {
          const prefixStart = isImage ? openPos - 1 : openPos;
          const prefix = tok.slice.slice(0, prefixStart);
          if (prefix) out += renderInlinePlain(prefix, { allowLinks: true });

          const labelTokens = [];
          const firstAfterBracket = tok.slice.slice(openPos + 1);
          if (firstAfterBracket) labelTokens.push({ kind: 7, slice: firstAfterBracket });
          for (let k = idx + 1; k < closeTokIdx; k++) labelTokens.push(tokens[k]);
          const beforeClose = tokens[closeTokIdx].slice.slice(0, closeBracketPos);
          if (beforeClose) labelTokens.push({ kind: 7, slice: beforeClose });

          const rawUrl = tokens[closeTokIdx].slice.slice(closeBracketPos + 2, closeParenPos);
          const suffix = tokens[closeTokIdx].slice.slice(closeParenPos + 1);
          const renderedLabel = renderInlineTokens(labelTokens, { allowLinks: false });

          if (isImage) {
            out += isUnsafeUrlScheme(rawUrl)
              ? renderedLabel
              : `![${renderedLabel}](${escapeHtml(rawUrl)})`;
          } else {
            const safeUrl = sanitizeSafeUrl(rawUrl);
            if (safeUrl) {
              out += `<a href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer" class="md-link">${renderedLabel}</a>`;
            } else if (isUnsafeUrlScheme(rawUrl)) {
              out += renderedLabel;
            } else {
              out += `[${renderedLabel}](${escapeHtml(rawUrl)})`;
            }
          }

          if (suffix) out += renderInlinePlain(suffix, { allowLinks: true });
          idx = closeTokIdx;
          continue;
        }
      }
    }

    if (tok.kind === 4) {
      out += `<code>${escapeHtml(tok.slice)}</code>`;
    } else if (tok.kind === 5) {
      // Handle `***bold italic***` where verve_scan_markdown emits [5, "*text"] + [7, "*..."].
      const next = tokens[idx + 1];
      if (
        tok.slice.startsWith('*') &&
        tok.slice.length > 1 &&
        next &&
        next.kind === 7 &&
        next.slice.startsWith('*')
      ) {
        out += `<strong><em>${renderInlinePlain(tok.slice.slice(1), {
          allowLinks,
          allowItalic: false,
          allowBold: false,
        })}</em></strong>`;
        const rest = next.slice.slice(1);
        if (rest) {
          out += renderInlinePlain(rest, { allowLinks });
        }
        idx += 1;
      } else {
        out += `<strong>${renderInlinePlain(tok.slice, {
          allowLinks,
          allowBold: false,
        })}</strong>`;
      }
    } else {
      out += renderInlinePlain(tok.slice, { allowLinks });
    }
  }

  return out;
}

function buildCodeBlockHtml(rawInfo, codeLines) {
  const trimmedInfo = String(rawInfo || '').trim();
  const rawLangToken = (trimmedInfo.split(/\s+/)[0] || '').trim();
  const baseLang = rawLangToken.split(':')[0].toLowerCase();
  const displayLang = escapeHtml(rawLangToken || 'text');
  const safeLangAttr = escapeHtml(baseLang || rawLangToken.toLowerCase() || 'text');

  const actions = [];
  if (PREVIEW_CODE_LANGS.has(baseLang)) {
    actions.push(
      `<button type="button" class="code-act-btn code-preview-btn" data-preview-artifact data-code-lang="${safeLangAttr}">▶ Live Preview</button>`
    );
  }
  if (STUDIO_CODE_LANGS.has(baseLang)) {
    actions.push(
      `<button type="button" class="code-act-btn" data-send-studio data-code-lang="${safeLangAttr}">Send to Studio</button>`
    );
  }
  actions.push('<button type="button" class="copy-code-btn" data-copy-code>Copy</button>');

  const codeBody = escapeHtml(codeLines.join('\n'));
  return (
    `<div class="code-block" data-code-lang="${safeLangAttr}">` +
    `<div class="code-head"><span class="code-lang">${displayLang}</span>` +
    `<div class="code-head-actions">${actions.join('')}</div></div>` +
    `<pre><code>${codeBody}</code></pre></div>`
  );
}

function getLineRawText(item) {
  let raw = item.prefix || '';
  for (const tok of item.tokens || []) {
    if (tok.kind === 4) raw += `\`${tok.slice}\``;
    else if (tok.kind === 5) raw += `**${tok.slice}**`;
    else raw += tok.slice;
  }
  return raw;
}

function isHorizontalRuleItem(item) {
  if (!item || item.type !== 'line') return false;
  for (const tok of item.tokens) {
    if (tok.kind === 4) return false;
  }
  const trimmed = getLineRawText(item).trim();
  return /^(?:-\s*){3,}$|^(?:\*\s*){3,}$|^(?:_\s*){3,}$/.test(trimmed);
}

function lineHasUnescapedPipe(item) {
  if (!item || item.type !== 'line' || item.bullet) return false;
  for (const tok of item.tokens) {
    if (tok.kind === 7 && /(?:^|[^\\])\|/.test(tok.slice)) return true;
  }
  return false;
}

function parseTableSeparator(item) {
  if (!item || item.type !== 'line' || item.bullet) return null;
  for (const tok of item.tokens) {
    if (tok.kind === 4 || tok.kind === 5) return null;
  }
  const raw = getLineRawText(item).trim();
  if (!raw || !raw.includes('|')) return null;
  let inner = raw;
  if (inner.startsWith('|')) inner = inner.slice(1);
  if (inner.endsWith('|')) inner = inner.slice(0, -1);
  const parts = inner.split('|');
  if (!parts.length) return null;
  const aligns = [];
  for (const part of parts) {
    const cell = part.trim();
    if (!/^:?-{1,}:?$/.test(cell)) return null;
    const left = cell.startsWith(':');
    const right = cell.endsWith(':');
    if (left && right) aligns.push('center');
    else if (right) aligns.push('right');
    else if (left) aligns.push('left');
    else aligns.push(null);
  }
  return aligns;
}

function splitTableRowTokens(tokens) {
  const cells = [[]];
  for (const tok of tokens) {
    if (tok.kind !== 7) {
      cells[cells.length - 1].push(tok);
      continue;
    }
    const s = tok.slice;
    let buf = '';
    for (let i = 0; i < s.length; i++) {
      if (s[i] === '\\' && s[i + 1] === '|') {
        buf += '|';
        i += 1;
      } else if (s[i] === '|') {
        if (buf) cells[cells.length - 1].push({ kind: 7, slice: buf });
        buf = '';
        cells.push([]);
      } else {
        buf += s[i];
      }
    }
    if (buf) cells[cells.length - 1].push({ kind: 7, slice: buf });
  }

  const isBlankCell = (c) =>
    c.length === 0 || c.every((t) => t.kind === 7 && t.slice.trim() === '');

  const rawText = tokens.map((t) => (t.kind === 7 ? t.slice : 'X')).join('');
  if (/^\s*\|/.test(rawText) && cells.length > 1 && isBlankCell(cells[0])) {
    cells.shift();
  }
  if (/(?:^|[^\\])\|\s*$/.test(rawText) && cells.length > 1 && isBlankCell(cells[cells.length - 1])) {
    cells.pop();
  }

  // Trim leading/trailing whitespace on boundary text tokens of each cell.
  return cells.map((cell) => {
    const copy = cell.map((t) => ({ kind: t.kind, slice: t.slice }));
    while (copy.length && copy[0].kind === 7) {
      copy[0].slice = copy[0].slice.replace(/^\s+/, '');
      if (!copy[0].slice) copy.shift();
      else break;
    }
    while (copy.length && copy[copy.length - 1].kind === 7) {
      copy[copy.length - 1].slice = copy[copy.length - 1].slice.replace(/\s+$/, '');
      if (!copy[copy.length - 1].slice) copy.pop();
      else break;
    }
    return copy;
  });
}

function stripFirstTokenPrefix(tokens, regex) {
  if (!tokens || !tokens.length || tokens[0].kind !== 7) return null;
  const m = tokens[0].slice.match(regex);
  if (!m) return null;
  const out = [];
  const rest = tokens[0].slice.slice(m[0].length);
  if (rest) out.push({ kind: 7, slice: rest });
  for (let i = 1; i < tokens.length; i++) out.push(tokens[i]);
  return { match: m, tokens: out };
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

  _scanMarkdownWasm(normalized) {
    const { u8, i32 } = this._views();
    const maxIn = MEM_MD_OUT - MEM_MD_IN - 64;
    const encRes = enc.encodeInto(normalized, u8.subarray(MEM_MD_IN, MEM_MD_IN + maxIn));
    if (encRes.read < normalized.length) {
      return null;
    }
    const nToks = this.ex.verve_scan_markdown(MEM_MD_IN, encRes.written, MEM_MD_OUT, 28000);

    const items = [];
    let inCodeBlock = false;
    let codeInfo = '';
    let codeLines = [];
    let curCodeLine = '';

    let lineTokens = [];
    let lineBullet = false;
    let linePrefix = '';
    let lineStarted = false;
    let skipTrailingHeadingNl = false;

    const flushLine = () => {
      if (!lineStarted) return;
      if (!lineBullet && lineTokens.length === 0) {
        items.push({ type: 'blank' });
      } else {
        items.push({
          type: 'line',
          bullet: lineBullet,
          prefix: linePrefix,
          tokens: lineTokens,
        });
      }
      lineTokens = [];
      lineBullet = false;
      linePrefix = '';
      lineStarted = false;
    };

    for (let i = 0; i < nToks; i++) {
      const base = (MEM_MD_OUT >> 2) + i * 3;
      const kind = i32[base];
      const s = i32[base + 1];
      const e = i32[base + 2];
      const slice = dec.decode(u8.subarray(MEM_MD_IN + s, MEM_MD_IN + e));

      if (kind === 1) {
        // CODE_FENCE
        skipTrailingHeadingNl = false;
        flushLine();
        if (!inCodeBlock) {
          inCodeBlock = true;
          codeInfo = slice.slice(3).trim();
          codeLines = [];
          curCodeLine = '';
        } else {
          if (curCodeLine.length > 0) codeLines.push(curCodeLine);
          items.push({ type: 'code', info: codeInfo, lines: codeLines });
          inCodeBlock = false;
          codeInfo = '';
          codeLines = [];
          curCodeLine = '';
        }
      } else if (inCodeBlock) {
        if (kind === 6) {
          codeLines.push(curCodeLine);
          curCodeLine = '';
        } else {
          curCodeLine += slice;
        }
      } else if (kind === 2) {
        // HEADING
        skipTrailingHeadingNl = true;
        flushLine();
        items.push({ type: 'heading', raw: slice });
      } else if (kind === 3) {
        // BULLET
        skipTrailingHeadingNl = false;
        flushLine();
        lineBullet = true;
        linePrefix = slice;
        lineStarted = true;
      } else if (kind === 6) {
        // NEWLINE
        if (skipTrailingHeadingNl && !lineStarted) {
          skipTrailingHeadingNl = false;
        } else if (lineStarted) {
          flushLine();
        } else {
          items.push({ type: 'blank' });
        }
      } else {
        // INLINE_CODE (4), BOLD (5), TEXT (7)
        skipTrailingHeadingNl = false;
        lineStarted = true;
        lineTokens.push({ kind, slice });
      }
    }

    if (inCodeBlock) {
      if (curCodeLine.length > 0) codeLines.push(curCodeLine);
      items.push({ type: 'code', info: codeInfo, lines: codeLines });
    } else {
      flushLine();
    }

    return items;
  }

  _scanMarkdownFallback(normalized) {
    const items = [];
    const lines = normalized.split('\n');
    let inCodeBlock = false;
    let codeInfo = '';
    let codeLines = [];

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (line.startsWith('```')) {
        if (!inCodeBlock) {
          inCodeBlock = true;
          codeInfo = line.slice(3).trim();
          codeLines = [];
        } else {
          items.push({ type: 'code', info: codeInfo, lines: codeLines });
          inCodeBlock = false;
          codeInfo = '';
          codeLines = [];
        }
        continue;
      }
      if (inCodeBlock) {
        codeLines.push(line);
        continue;
      }
      if (!line.trim()) {
        items.push({ type: 'blank' });
        continue;
      }
      if (/^#{1,6}\s/.test(line) || /^#{1,4}$/.test(line.trim())) {
        items.push({ type: 'heading', raw: line });
        continue;
      }
      const bulletMatch = line.match(/^([-*]\s+)/);
      const isBullet = Boolean(bulletMatch);
      const body = isBullet ? line.slice(bulletMatch[0].length) : line;
      // Split inline code backticks into kind 4 so pipes inside `a|b` stay intact in tables.
      const tokens = [];
      let pos = 0;
      while (pos < body.length) {
        const tick = body.indexOf('`', pos);
        if (tick === -1) {
          tokens.push({ kind: 7, slice: body.slice(pos) });
          break;
        }
        const closeTick = body.indexOf('`', tick + 1);
        if (closeTick === -1) {
          tokens.push({ kind: 7, slice: body.slice(pos) });
          break;
        }
        if (tick > pos) tokens.push({ kind: 7, slice: body.slice(pos, tick) });
        tokens.push({ kind: 4, slice: body.slice(tick + 1, closeTick) });
        pos = closeTick + 1;
      }
      items.push({
        type: 'line',
        bullet: isBullet,
        prefix: isBullet ? bulletMatch[0] : '',
        tokens,
      });
    }

    if (inCodeBlock) {
      items.push({ type: 'code', info: codeInfo, lines: codeLines });
    }
    return items;
  }

  renderMarkdown(mdText) {
    if (!mdText) return '';
    const rawStr = String(mdText);
    if (rawStr.length > 120000) {
      return `<p>${escapeHtml(rawStr).replace(/\n/g, '<br>')}</p>`;
    }
    const normalized = rawStr.includes('\r') ? rawStr.replace(/\r\n?/g, '\n') : rawStr;

    let items = null;
    if (this.ready && this.ex && typeof this.ex.verve_scan_markdown === 'function') {
      items = this._scanMarkdownWasm(normalized);
    }
    if (!items) {
      items = this._scanMarkdownFallback(normalized);
    }

    let html = '';
    let i = 0;

    while (i < items.length) {
      const item = items[i];

      if (item.type === 'blank') {
        i += 1;
        continue;
      }

      if (item.type === 'code') {
        html += buildCodeBlockHtml(item.info, item.lines);
        i += 1;
        continue;
      }

      if (item.type === 'heading') {
        const m = item.raw.match(/^(#{1,6})\s*(.*)$/);
        const level = m ? Math.min(4, Math.max(2, m[1].length + 1)) : 3;
        const headingText = m ? m[2] : item.raw.replace(/^#+/, '').trim();
        html += `<h${level}>${renderInlinePlain(headingText)}</h${level}>`;
        i += 1;
        continue;
      }

      // Horizontal Rule (---, ***, ___, - - -)
      if (isHorizontalRuleItem(item)) {
        html += '<hr class="md-hr">';
        i += 1;
        continue;
      }

      // Markdown Table (header row + separator row + 0..N body rows)
      if (lineHasUnescapedPipe(item) && i + 1 < items.length) {
        const aligns = parseTableSeparator(items[i + 1]);
        if (aligns && aligns.length > 0) {
          const headerCells = splitTableRowTokens(item.tokens);
          if (headerCells.length === aligns.length) {
            const colCount = aligns.length;
            let thead = '<thead><tr>';
            for (let c = 0; c < colCount; c++) {
              const alignAttr = aligns[c] ? ` style="text-align:${aligns[c]}"` : '';
              thead += `<th${alignAttr}>${renderInlineTokens(headerCells[c])}</th>`;
            }
            thead += '</tr></thead>';

            let tbody = '<tbody>';
            i += 2;
            while (i < items.length) {
              const rowItem = items[i];
              if (
                rowItem.type !== 'line' ||
                rowItem.bullet ||
                isHorizontalRuleItem(rowItem) ||
                stripFirstTokenPrefix(rowItem.tokens, /^\s*>/) ||
                !lineHasUnescapedPipe(rowItem)
              ) {
                break;
              }
              const rowCells = splitTableRowTokens(rowItem.tokens);
              tbody += '<tr>';
              for (let c = 0; c < colCount; c++) {
                const alignAttr = aligns[c] ? ` style="text-align:${aligns[c]}"` : '';
                tbody += `<td${alignAttr}>${renderInlineTokens(rowCells[c] || [])}</td>`;
              }
              tbody += '</tr>';
              i += 1;
            }
            tbody += '</tbody>';
            html += `<div class="md-table-wrap"><table class="md-table">${thead}${tbody}</table></div>`;
            continue;
          }
        }
      }

      // Blockquote (`> quoted text`)
      const quoteStart = !item.bullet ? stripFirstTokenPrefix(item.tokens, /^\s*>\s?/) : null;
      if (quoteStart) {
        const quoteParas = [[]];
        while (i < items.length) {
          const cur = items[i];
          if (cur.type !== 'line' || cur.bullet) break;
          const stripped = stripFirstTokenPrefix(cur.tokens, /^\s*>\s?/);
          if (!stripped) break;
          const isEmptyQuoteLine =
            stripped.tokens.length === 0 ||
            stripped.tokens.every((t) => t.kind === 7 && t.slice.trim() === '');
          if (isEmptyQuoteLine) {
            if (quoteParas[quoteParas.length - 1].length > 0) {
              quoteParas.push([]);
            }
          } else {
            quoteParas[quoteParas.length - 1].push(renderInlineTokens(stripped.tokens));
          }
          i += 1;
        }
        const inner = quoteParas
          .filter((lines) => lines.length > 0)
          .map((lines) => `<p>${lines.join('<br>')}</p>`)
          .join('');
        html += `<blockquote class="md-quote">${inner}</blockquote>`;
        continue;
      }

      // Ordered List (`1. item`, `2. item`)
      const olStart = !item.bullet ? stripFirstTokenPrefix(item.tokens, /^\s*\d+\.\s+/) : null;
      if (olStart) {
        let olHtml = '<ol>';
        while (i < items.length) {
          const cur = items[i];
          if (cur.type !== 'line' || cur.bullet || isHorizontalRuleItem(cur)) break;
          const stripped = stripFirstTokenPrefix(cur.tokens, /^\s*\d+\.\s+/);
          if (!stripped) break;
          olHtml += `<li>${renderInlineTokens(stripped.tokens)}</li>`;
          i += 1;
        }
        olHtml += '</ol>';
        html += olHtml;
        continue;
      }

      // Unordered List (`- item`, `* item`, `+ item`, or indented bullet)
      const isUlItem = (it) => {
        if (!it || it.type !== 'line' || isHorizontalRuleItem(it)) return null;
        if (it.bullet) return it.tokens;
        const m = stripFirstTokenPrefix(it.tokens, /^\s*[-*+]\s+/);
        return m ? m.tokens : null;
      };
      if (isUlItem(item)) {
        let ulHtml = '<ul>';
        while (i < items.length) {
          const ulTokens = isUlItem(items[i]);
          if (!ulTokens) break;
          ulHtml += `<li>${renderInlineTokens(ulTokens)}</li>`;
          i += 1;
        }
        ulHtml += '</ul>';
        html += ulHtml;
        continue;
      }

      // Paragraph (join consecutive plain text lines with <br> until blank or block start)
      const paraLines = [];
      while (i < items.length) {
        const cur = items[i];
        if (cur.type !== 'line') break;
        if (
          isHorizontalRuleItem(cur) ||
          isUlItem(cur) ||
          stripFirstTokenPrefix(cur.tokens, /^\s*>/) ||
          stripFirstTokenPrefix(cur.tokens, /^\s*\d+\.\s+/)
        ) {
          break;
        }
        if (lineHasUnescapedPipe(cur) && i + 1 < items.length) {
          const nextAligns = parseTableSeparator(items[i + 1]);
          if (nextAligns && splitTableRowTokens(cur.tokens).length === nextAligns.length) {
            break;
          }
        }
        paraLines.push(renderInlineTokens(cur.tokens));
        i += 1;
      }
      if (paraLines.length > 0) {
        html += `<p>${paraLines.join('<br>')}</p>`;
      }
    }

    return html || `<p>${escapeHtml(rawStr)}</p>`;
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

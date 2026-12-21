/**
 * FreedomLabs Chrome Extension v2 — Dual-Mode AI Authorship Detection Engine
 * ============================================================================
 * Subsystem 1 (`globalThis.FreedomLabsAI`):
 *   - Mode A: Live Pangram 4.1 Async Task & Bulk API client (`text.external-api.pangram.com`),
 *             model discovery, zero-cost account telemetry (`/balance`, `/usage`, `/limits`),
 *             deterministic window-offset re-alignment, SHA-256 cache keying, QPS token bucket,
 *             and HTTP 401/402/429/503 circuit breakers.
 *   - Mode B: Zero-Config Local Forensic AI Stylometric Detector (< 3 ms sync, 0 API keys),
 *             6 calibrated forensic feature groups (F1–F6), logistic calibration producing
 *             Pangram-4.1-compatible 3-class posteriors `[pHuman, pAssisted, pAI]`,
 *             paragraph/window localization (`segments[]` & `aiUnderlines[]`), and
 *             5 mandatory anti-false-positive precision guardrails.
 *
 * Universal Zero-Bundler IIFE/UMD: works identically in MV3 content scripts,
 * MV3 Service Worker `importScripts(...)`, popup/options/sidepanel, `extension.html`,
 * and Node.js 22+ tests with zero external/relative imports.
 */
(function initFreedomLabsAI(root) {
  'use strict';

  const SCHEMA_VERSION = '2.0';
  const LOCAL_MODEL_VERSION = 'fl-forensic-v2.0';
  const PANGRAM_BASE_URL = 'https://text.external-api.pangram.com';
  const MIN_LOCAL_WORDS = 25;
  const MIN_PANGRAM_WORDS = 50;
  const DEFAULT_POLL_SCHEDULE_MS = Object.freeze([
    250, 400, 650, 1000, 1500, 1500, 1500, 1500, 1500, 1500, 1500, 1500,
  ]);
  const DEFAULT_POLL_TIMEOUT_MS = 15000;

  // ==========================================================================
  // 1. Canonical Normalization, Hashing & General Helpers
  // ==========================================================================

  function clamp(min, max, val) {
    if (typeof val !== 'number' || Number.isNaN(val)) return min;
    return Math.max(min, Math.min(max, val));
  }

  function round3(n) {
    return Math.round(n * 1000) / 1000;
  }

  function normalizeForHash(text) {
    const s = String(text || '').replace(/\r\n?/g, '\n').trim();
    return typeof s.normalize === 'function' ? s.normalize('NFC') : s;
  }

  function fnv1aHash(str) {
    const s = String(str || '');
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return (h >>> 0).toString(16).padStart(8, '0');
  }

  async function sha256Hex(text) {
    const norm = normalizeForHash(text);
    try {
      if (typeof globalThis !== 'undefined' && globalThis.crypto && globalThis.crypto.subtle) {
        const enc = new TextEncoder().encode(norm);
        const buf = await globalThis.crypto.subtle.digest('SHA-256', enc);
        const bytes = new Uint8Array(buf);
        let hex = '';
        for (let i = 0; i < bytes.length; i++) {
          hex += bytes[i].toString(16).padStart(2, '0');
        }
        return hex;
      }
    } catch {
      // Fall through to deterministic fallback
    }
    return `${fnv1aHash(norm)}${fnv1aHash(norm.split('').reverse().join(''))}`;
  }

  function buildAICacheKey(mode, modelSelector, textHash) {
    const safeMode = mode === 'pangram' ? 'pangram' : 'local';
    const safeModel = String(modelSelector || (safeMode === 'pangram' ? 'pangram-4' : LOCAL_MODEL_VERSION));
    return `${safeMode}::${safeModel}::${String(textHash || '')}`;
  }

  function countWords(text) {
    const s = String(text || '');
    const n = s.length;
    let count = 0;
    let inWord = false;
    for (let i = 0; i < n; i++) {
      const c = s.charCodeAt(i);
      const isWordChar =
        (c >= 65 && c <= 90) ||
        (c >= 97 && c <= 122) ||
        (c >= 48 && c <= 57) ||
        (inWord && (c === 39 || c === 8217) && i + 1 < n && (
          (s.charCodeAt(i + 1) >= 65 && s.charCodeAt(i + 1) <= 90) ||
          (s.charCodeAt(i + 1) >= 97 && s.charCodeAt(i + 1) <= 122)
        ));
      if (isWordChar) {
        if (!inWord) {
          count++;
          inWord = true;
        }
      } else {
        inWord = false;
      }
    }
    return count;
  }

  const ABBR_TOKEN_RX = /(?:^|[\s([{"'“‘])(?:U\.S(?:\.C)?|U\.K|v|vs|No|St|Dr|Mr|Mrs|Ms|Prof|Sen|Rep|Jr|Sr|Inc|Corp|Ltd|Co|Bros|al|Fig|Tab|Jan|Feb|Mar|Apr|Aug|Sept|Oct|Nov|Dec|e\.g|i\.e)\.$/i;
  const SINGLE_INITIAL_RX = /(?:^|[\s([{"'“‘])[A-Z]\.$/;

  function segmentSentences(text) {
    const s = String(text || '');
    const sentences = [];
    let start = 0;
    let idx = 0;
    const n = s.length;

    const pushSlice = (endIdx) => {
      const piece = s.slice(start, endIdx);
      if (piece.trim()) {
        sentences.push({ index: idx++, start, end: endIdx, text: piece });
      }
      start = endIdx;
    };

    for (let i = 0; i < n; i++) {
      const c = s.charCodeAt(i);
      if (c === 10) { // '\n'
        let j = i + 1;
        while (j < n && s.charCodeAt(j) === 10) j++;
        pushSlice(j);
        i = j - 1;
        continue;
      }
      if (c === 46 || c === 33 || c === 63) { // '.' '!' '?'
        const nc = i + 1 < n ? s.charCodeAt(i + 1) : 0;
        if (c === 46) {
          // Never split decimals (9.1) or mid-initialisms/domains (U.S., example.com, /)
          if (
            (nc >= 48 && nc <= 57) ||
            (nc >= 65 && nc <= 90) ||
            (nc >= 97 && nc <= 122) ||
            nc === 47
          ) continue;
          const tail = s.slice(Math.max(start, i - 10), i + 1);
          if (ABBR_TOKEN_RX.test(tail) || SINGLE_INITIAL_RX.test(tail)) continue;
        }
        let j = i + 1;
        while (j < n) {
          const jc = s.charCodeAt(j);
          if (jc === 46 || jc === 33 || jc === 63 || jc === 34 || jc === 39 || jc === 8221 || jc === 8217 || jc === 41 || jc === 93) {
            j++;
          } else {
            break;
          }
        }
        const jc = j < n ? s.charCodeAt(j) : 0;
        if (j >= n || jc === 32 || jc === 9 || jc === 10 || jc === 13) {
          while (j < n && s.charCodeAt(j) === 32) j++;
          pushSlice(j);
          i = j - 1;
        }
      }
    }
    if (start < n) pushSlice(n);
    if (sentences.length === 0 && s.trim()) {
      sentences.push({ index: 0, start: 0, end: s.length, text: s });
    }
    return sentences;
  }

  function computePosteriorProbabilities(aiProbability) {
    if (aiProbability === null || aiProbability === undefined) {
      return [1, 0, 0];
    }
    const p = clamp(0, 100, aiProbability) / 100;
    const pAI = p <= 0.35
      ? p * 0.16
      : Math.pow(Math.max(0, (p - 0.24) / 0.76), 1.32);
    const pHuman = p >= 0.72
      ? (1 - p) * 0.22
      : Math.pow(Math.max(0, (0.82 - p) / 0.82), 1.32);
    const pAssisted = Math.max(0.01, Math.exp(-Math.pow((p - 0.54) / 0.22, 2)) * 0.82);
    const sum = pHuman + pAssisted + pAI || 1;
    let h = round3(pHuman / sum);
    let a = round3(pAssisted / sum);
    let g = round3(pAI / sum);
    const diff = round3(1 - (h + a + g));
    if (g >= h && g >= a) g = round3(g + diff);
    else if (h >= a) h = round3(h + diff);
    else a = round3(a + diff);
    return [clamp(0, 1, h), clamp(0, 1, a), clamp(0, 1, g)];
  }

  function classifyVerdictFromProb(aiProbability, activePositiveGroups) {
    if (aiProbability === null || aiProbability === undefined) {
      return { verdict: 'Insufficient Text', confidence: 'None' };
    }
    if (aiProbability >= 75) {
      return {
        verdict: 'Likely AI',
        confidence: aiProbability >= 88 ? 'High' : 'Medium',
      };
    }
    if (aiProbability >= 40) {
      return {
        verdict: 'Mixed / AI-Assisted',
        confidence: activePositiveGroups >= 2 ? 'Medium' : 'Low',
      };
    }
    return {
      verdict: 'Likely Human',
      confidence: aiProbability <= 18 ? 'High' : 'Medium',
    };
  }

  function makeHeadline(verdict, aiProbability) {
    if (verdict === 'Insufficient Text' || aiProbability === null) {
      return 'Insufficient Text (< 25 words)';
    }
    if (verdict === 'Likely AI') return `Likely AI-Generated (${aiProbability}%)`;
    if (verdict === 'Mixed / AI-Assisted') return `Mixed / AI-Assisted (${aiProbability}%)`;
    return `Likely Human (${aiProbability}%)`;
  }

  function maskSpanInBuffer(chars, start, end) {
    const s = Math.max(0, start);
    const e = Math.min(chars.length, end);
    for (let i = s; i < e; i++) {
      if (chars[i] !== '\n') chars[i] = ' ';
    }
  }

  // ==========================================================================
  // 2. Preprocessing, Content Isolation & Register Detectors
  // ==========================================================================

  const ATTRIBUTION_VERB_RX = /\b(said|told|wrote|stated|argued|claimed|testified|according\s+to|quoted|described\s+as|labeled|remarked|contended|asserted|replied|added|explained|called|asked|noted|warned|recalled|insisted|countered|floor\s+remarks|posted|tweeted|published|shouted|declared|chanted|alleged|read\s+aloud|cited\s+(?:the\s+)?(?:post|quote|statement)|transcripts?|court\s+filings?|prosecutors?|indictment|defense\s+counsel|public\s+forum|phrases\s+like|closures\s+such\s+as|expressions\s+like|terms\s+such\s+as|examples?\s+like|classified\s+as|defined\s+as)\b/i;

  const META_ANALYTICAL_RX = /\b(is\s+an\s+example\s+of|classified\s+as|known\s+as|technique\s+called|semeval|defined\s+as|rhetorical\s+device|propaganda\s+techniques?|fallacy\s+of|emotive\s+terms\s+such\s+as|phrases\s+like|closures\s+such\s+as|computational\s+linguistics|meta-mentions?|statistical\s+markers?\s+of|thought-terminating\s+clich[eé]s?)\b/i;

  const TECH_SYNTAX_RX = /\b(?:function|const|let|var|return|import|export|SELECT|FROM|WHERE|BEGIN\s+TRANSACTION|COMMIT|ROLLBACK|SIGTERM|SIGKILL|SIGINT|pgrep|psql|sudo|chmod|chown|grep|awk|sed|curl|npm|pnpm|yarn|git|docker|kubectl|systemctl|nginx|stdout|stderr|pid|localhost|127\.0\.0\.1|HTTP\s+\d{3}|HTTP\/[23]|HMAC|JSON|OAuth2?|JWT|REST|GraphQL|webhook|Idempotency-Key|Retry-After|Authorization|Content-Type|X-[A-Z][A-Za-z0-9-]+|SHA-?256|TLS(?:\s+1\.\d)?|QUIC|UDP|TCP|MTU|ACK|1-RTT|RFC\s+\d{3,5}|BCP\s+\d{1,4}|MUST|SHOULD|MAY|datagram|gRPC|API\s+key|endpoint|payload|backoff|rollovers?|POST\s+\/\S+|GET\s+\/\S+|PUT\s+\/\S+|PATCH\s+\/\S+|DELETE\s+\/\S+|[a-z]+_[a-z]+_[a-z]+)\b/g;

  const CLI_FLAG_RX = /(?:^|\s)--?[a-zA-Z][a-zA-Z0-9_-]{1,24}\b/g;

  function findSentenceIndexBinary(sentences, offset) {
    let lo = 0;
    let hi = sentences.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >>> 1;
      const s = sentences[mid];
      if (offset < s.start) hi = mid - 1;
      else if (offset >= s.end) lo = mid + 1;
      else return mid;
    }
    return -1;
  }

  function findQuotedRanges(text) {
    const s = String(text || '');
    const ranges = [];
    // Fast check: skip if no quote chars exist
    if (s.indexOf('"') >= 0) {
      const rx = /"([^"\n]{3,320})"/g;
      let m;
      while ((m = rx.exec(s)) !== null) {
        ranges.push({ start: m.index + 1, end: m.index + 1 + m[1].length, text: m[1] });
      }
    }
    if (s.indexOf('\u201c') >= 0) {
      const rx = /“([^”\n]{3,320})”/g;
      let m;
      while ((m = rx.exec(s)) !== null) {
        ranges.push({ start: m.index + 1, end: m.index + 1 + m[1].length, text: m[1] });
      }
    }
    if (s.indexOf('\u2018') >= 0) {
      const rx = /‘([^’\n]{3,320})’/g;
      let m;
      while ((m = rx.exec(s)) !== null) {
        ranges.push({ start: m.index + 1, end: m.index + 1 + m[1].length, text: m[1] });
      }
    }
    // Linear O(N) single-quote scanner allowing internal apostrophes/contractions (e.g. 'it's not just X, it's Y')
    if (s.indexOf("'") >= 0) {
      const n = s.length;
      const isAlnum = (c) => (c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9');
      const isAlpha = (c) => (c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z');
      let i = 0;
      while (i < n) {
        if (s[i] === "'") {
          const prev = i > 0 ? s[i - 1] : '';
          // Opening single quote must NOT be preceded by alphanumeric
          if (i === 0 || !isAlnum(prev)) {
            let j = i + 1;
            const maxEnd = Math.min(n, i + 322);
            while (j < maxEnd && s[j] !== '\n') {
              if (s[j] === "'") {
                const p = s[j - 1];
                const nx = j + 1 < n ? s[j + 1] : '';
                // Internal contraction apostrophe (e.g. it's, don't, Nation's) -> keep scanning
                if (isAlnum(p) && isAlpha(nx)) {
                  j++;
                  continue;
                }
                if (j - (i + 1) >= 3) {
                  ranges.push({ start: i + 1, end: j, text: s.slice(i + 1, j) });
                }
                i = j;
                break;
              }
              j++;
            }
          }
        }
        i++;
      }
    }
    return ranges;
  }

  function preprocessProse(rawText) {
    const text = String(rawText || '');
    const guardrails = new Set();

    // 1. Mask fenced code blocks, inline code spans, raw URLs, and stack traces (lazy buffer allocation!)
    let chars = null;
    const ensureChars = () => {
      if (!chars) chars = text.split('');
      return chars;
    };

    let codeChars = 0;
    let fencedCount = 0;
    let inlineCodeCount = 0;

    if (text.indexOf('```') >= 0) {
      const fencedRx = /```[\s\S]*?```/g;
      let m;
      while ((m = fencedRx.exec(text)) !== null) {
        fencedCount++;
        codeChars += m[0].length;
        maskSpanInBuffer(ensureChars(), m.index, m.index + m[0].length);
      }
    }

    if (text.indexOf('`') >= 0) {
      const inlineCodeRx = /`[^`\n]{1,260}`/g;
      let m;
      while ((m = inlineCodeRx.exec(text)) !== null) {
        inlineCodeCount++;
        codeChars += m[0].length;
        maskSpanInBuffer(ensureChars(), m.index, m.index + m[0].length);
      }
    }

    if (text.indexOf('http') >= 0) {
      const urlRx = /https?:\/\/[^\s)>"']+/gi;
      let m;
      while ((m = urlRx.exec(text)) !== null) {
        maskSpanInBuffer(ensureChars(), m.index, m.index + m[0].length);
      }
    }

    if (text.indexOf(' at ') >= 0) {
      const stackTraceRx = /^\s+at\s+[\w.$<>]+\s+\([^)\n]+:\d+:\d+\)\s*$/gm;
      let m;
      while ((m = stackTraceRx.exec(text)) !== null) {
        codeChars += m[0].length;
        maskSpanInBuffer(ensureChars(), m.index, m.index + m[0].length);
      }
    }

    // Technical / code / REST API document detection
    const totalWords = countWords(text);
    const techHits = (text.match(TECH_SYNTAX_RX) || []).length + (text.indexOf(' -') >= 0 ? (text.match(CLI_FLAG_RX) || []).length : 0);
    const techDensity = techHits / Math.max(1, totalWords);
    const codeRatio = (codeChars / Math.max(1, text.length)) + techDensity * 0.5;
    const isTechnicalCodeDoc =
      (fencedCount >= 1 && techHits >= 1) ||
      (inlineCodeCount >= 2 && techHits >= 2) ||
      (techHits >= 5 && techDensity >= 0.05) ||
      codeRatio >= 0.18;

    if (isTechnicalCodeDoc) {
      guardrails.add('CODE_AND_TECHNICAL_DOC_GUARD');
    }

    const proseAfterCode = chars ? chars.join('') : text;
    const proseWordCount = chars ? countWords(proseAfterCode) : totalWords;
    const sentences = segmentSentences(proseAfterCode);

    // 2. Mask attributed quotes & meta-analytical quoted examples for F1/F2/F5 (O(log N) binary lookup)
    const quotedRanges = findQuotedRanges(text);
    let lexChars = null;
    let strippedQuoteCount = 0;

    for (const q of quotedRanges) {
      const winStart = Math.max(0, q.start - 110);
      const winEnd = Math.min(text.length, q.end + 110);
      const surrounding = text.slice(winStart, q.start) + ' ' + text.slice(q.end, winEnd);
      const sIdx = findSentenceIndexBinary(sentences, q.start);
      const isMetaSentence = sIdx >= 0 ? META_ANALYTICAL_RX.test(sentences[sIdx].text) : false;
      if (ATTRIBUTION_VERB_RX.test(surrounding) || isMetaSentence) {
        if (!lexChars) lexChars = chars ? chars.slice() : text.split('');
        maskSpanInBuffer(lexChars, q.start, q.end);
        strippedQuoteCount++;
      }
    }

    let hasMetaAnalyticalSentence = false;
    for (let i = 0; i < sentences.length; i++) {
      if (META_ANALYTICAL_RX.test(sentences[i].text)) {
        hasMetaAnalyticalSentence = true;
        break;
      }
    }
    if (strippedQuoteCount > 0) {
      guardrails.add('QUOTED_TEXT_STRIP_GUARD');
    }

    const maskedForAI = lexChars ? lexChars.join('') : proseAfterCode;

    // 3. Academic & Legal Register Detectors (hoisted module-level regex arrays)
    let academicSignals = 0;
    for (let i = 0; i < ACADEMIC_REGISTER_CHECKS.length; i++) {
      if (ACADEMIC_REGISTER_CHECKS[i].test(text)) academicSignals++;
    }
    const isAcademicRegister = academicSignals >= 2;

    let legalSignals = 0;
    for (let i = 0; i < LEGAL_REGISTER_CHECKS.length; i++) {
      if (LEGAL_REGISTER_CHECKS[i].test(text)) legalSignals++;
    }
    const isLegalRegister = legalSignals >= 2;

    if (isAcademicRegister || isLegalRegister) {
      guardrails.add('ACADEMIC_LEGAL_REGISTER_GUARD');
    }

    return {
      original: text,
      proseAfterCode,
      maskedForAI,
      sentences,
      totalWords,
      proseWordCount,
      isTechnicalCodeDoc,
      isAcademicRegister,
      isLegalRegister,
      hasMetaAnalyticalSentence,
      strippedQuoteCount,
      guardrails,
    };
  }

  const ACADEMIC_REGISTER_CHECKS = [
    /\bet\s+al\.?/i,
    /\b10\.\d{4,9}\/[-._;()\/:A-Z0-9]+/i,
    /\bp\s*[<≤=]\s*0?\.\d+/i,
    /\b(?:n\s*=\s*[\d,]+|panel\s+data|standard\s+errors?|confidence\s+intervals?|fixed\s+effects|regression|structural\s+model|replication|meta-analysis|econometric|Table\s+\d+|Figure\s+\d+|Appendix\s+[A-Z]|peer-reviewed|preclinical|longitudinal\s+cohort|randomized\s+trial)\b/i,
    /\b[A-Z][a-z]+(?:\s+(?:and|&)\s+[A-Z][a-z]+|\s+et\s+al\.?)\s*\((?:19|20)\d\d\)/,
  ];

  const LEGAL_REGISTER_CHECKS = [
    /\b\d{1,3}\s+U\.S\.\s+\d{1,4}\b/,
    /\b\d+\s+U\.S\.C\.?\s*§/i,
    /\b\d+\s+C\.?F\.?R\.?\s*(?:Part\s+)?\d+/i,
    /\b(?:Supreme\s+Court\b|First\s+Amendment\b|Fourth\s+Amendment\b|Article\s+III\b|certiorari\b|holding\s+that\b|held\s+that\b|dissenting\b|concurring\b|plaintiff\b|defendant\b|respondent\b|statute\b|jurisprudence\b|per\s+curiam\b|mens\s+rea\b|prior\s+restraint\b|constitutionally\s+protected\b|supra\b|infra\b|final\s+rule\b|Rule\s+\d+\([a-z]\))/i,
    /\b[A-Z][A-Za-z.&'\s]{2,28}\s+v\.\s+[A-Z][A-Za-z.&'\s]{2,28}\b/,
  ];

  // ==========================================================================
  // 3. Six Calibrated Forensic Feature Groups (F1–F6)
  // ==========================================================================

  // F1: High-Precision LLM Syntactic & Discourse Templates (Cap +42)
  const F1_RULES = [
    {
      code: 'TPL_LLM_META_LEAKAGE',
      label: 'Direct LLM Assistant Meta-Leakage',
      weight: 40,
      cap: 42,
      isMetaLeak: true,
      patterns: [
        /\b(?:as\s+an\s+ai(?:\s+language\s+model)?\b|certainly!\s+here(?:'s|’s|\s+is)\b|great\s+question!|i\s+hope\s+this\s+helps!|feel\s+free\s+to\s+ask\s+if\s+you(?:'d|’d|\s+would)\s+like\b|here(?:'s|’s|\s+is)\s+a\s+(?:comprehensive|detailed)\s+breakdown\b)/gi,
      ],
      detail: 'Contains unmistakable direct LLM assistant boilerplate or self-reference.',
    },
    {
      code: 'TPL_CONTRASTIVE_NOT_JUST',
      label: 'LLM Contrastive "Not Just X, It\'s Y" Frame',
      weight: 16,
      cap: 30,
      patterns: [
        /\b(?:(?:is|are)\s+not|(?:isn|aren)['’]t|(?:it|that)['’]s\s+not|they['’]re\s+not)\s+(?:just|merely|simply|only)\s+(?:about\s+|another\s+)?[^.!?\n]{3,70}[,;—–-]\s*(?:it(?:'s|’s|\s+is)|they(?:'re|’re|\s+are)|but(?:\s+rather)?)\b/gi,
        /\b(?:doesn['’]t|does\s+not|don['’]t|do\s+not)\s+just\s+[^.!?\n]{3,60}[,;—–-]\s*(?:it|they)\s+(?:redefines?|transforms?|reshapes?|elevates?|unlocks?|fundamentally\s+\w+|amplifies?)\b/gi,
        /\bmore\s+than\s+just\s+[^.!?\n]{3,45}[,;—–-]\s*it(?:'s|’s|\s+is)\s+(?:a|an|about)\b/gi,
        // General em-dash/semicolon contrastive thought-leadership pivot ("is about X — it's really about Y" / "isn't a X — it's the Y")
        /\b(?:is|are)\s+about\s+[^.!?\n]{3,60}\s*(?:—|--|;)\s*it(?:'s|’s|\s+is)\s+(?:really\s+)?about\b/gi,
        /\b(?:isn['’]t|is\s+not|aren['’]t|are\s+not)\s+(?:a|an|about)\s+[^.!?\n]{3,55}\s*(?:—|--|;)\s*(?:it(?:'s|’s|\s+is)|they(?:'re|’re|\s+are))\s+(?:the|a|an|about|really)\b/gi,
      ],
      detail: 'Uses the signature RLHF contrastive rhetorical template ("not X — it\'s Y").',
    },
    {
      code: 'TPL_ERA_LANDSCAPE_OPENER',
      label: 'Formulaic "Today\'s Landscape / Era" Framing',
      weight: 15,
      cap: 24,
      patterns: [
        /\b(?:in\s+today['’]s\s+(?:fast-paced|ever-evolving|rapidly\s+(?:evolving|changing)|interconnected|increasingly\s+complex|digital|modern|hyper-connected)\s+(?:world|landscape|era|age|society|economy|ecosystem|information\s+landscape|urban\s+landscape)|in\s+an\s+era\s+(?:defined\s+by|marked\s+by|of\s+rapid)|(?:as\s+we\s+navigate|navigating)\s+the\s+(?:multifaceted\s+)?(?:complexities|challenges|nuances)\s+of|at\s+the\s+intersection\s+of\s+[^.!?\n]{3,40}\s+and\s+[^.!?\n]{3,40})\b/gi,
      ],
      detail: 'Opens or frames prose with a high-frequency LLM abstract-era/landscape cliché.',
    },
    {
      code: 'TPL_TESTAMENT_TAPESTRY',
      label: 'LLM "Testament / Tapestry / Underscores" Metaphor',
      weight: 13,
      cap: 26,
      patterns: [
        /\b(?:serves?\s+as\s+a\s+(?:powerful\s+|stark\s+|compelling\s+|poignant\s+|vital\s+)?(?:testament|reminder|beacon|catalyst)\s+(?:to|that)|stands?\s+as\s+a\s+(?:powerful\s+|vital\s+)?testament|a\s+(?:rich|intricate|complex|vibrant)\s+tapestry\s+of|woven\s+into\s+the\s+(?:very\s+)?fabric\s+of|underscores?\s+the\s+(?:critical|vital|profound|paramount|enduring)\s+(?:importance|value|significance)\s+of|highlights?\s+the\s+(?:intricate|delicate|complex)\s+interplay\s+between|paints?\s+a\s+(?:vivid|nuanced|compelling)\s+picture|fostering\s+a\s+(?:deep\s+|strong\s+|shared\s+|rich\s+|seamless\s+|vibrant\s+|nuanced\s+)?(?:sense|tapestry|ecosystem|culture|appreciation)\s+of|paves?\s+the\s+way\s+for\s+a\s+(?:brighter|more\s+\w+))\b/gi,
      ],
      detail: 'Uses characteristic post-2023 LLM evaluative metaphors ("testament", "tapestry", "paves the way").',
    },
    {
      code: 'TPL_HEDGE_PIVOT_CONCLUDE',
      label: 'Formulaic LLM Pivot / Wrap-Up Cadence',
      weight: 12,
      cap: 20,
      patterns: [
        /\b(?:ultimately,\s+(?:striking\s+(?:the\s+right\s+|a\s+delicate\s+)?balance|the\s+key\s+lies\s+in|finding\s+the\s+right\s+balance|success\s+depends\s+on\s+embracing|by\s+embracing\s+[^.!?\n]{3,45}|embracing\s+this\s+[^.!?\n]{3,45}|balancing\s+[^.!?\n]{5,70}\s+(?:remains?\s+central|is\s+(?:key|essential|crucial)))|while\s+[^.!?\n]{4,60}\s+(?:presents?|introduces?|poses?|brings?|creates?)\s+(?:significant\s+|unique\s+|coordination\s+)?challenges,\s+(?:it|they)\s+also\s+(?:offers?|presents?|opens?)\s+(?:unprecedented\s+|exciting\s+|new\s+)?opportunities|while\s+[^.!?\n]{6,70},\s+(?:critics|analysts|stakeholders|experts|associations|opponents|policymakers|researchers|neighborhood\s+associations)\s+(?:frequently|often|routinely|increasingly)\s+(?:raise\s+concerns|point\s+out|caution|warn)|by\s+embracing\s+[^.!?\n]{3,45},\s+(?:we|cities|teams|organizations)\s+can\s+(?:unlock|build|foster|create|harness)|in\s+conclusion,\s+[^.!?\n]{0,60}\b(?:multifaceted|holistic|pivotal|transformative|landscape))\b/gi,
      ],
      detail: 'Uses a formulaic LLM balanced-hedge or "Ultimately, ..." synthetic wrap-up clause.',
    },
    {
      code: 'TPL_LINKEDIN_SLOP_HOOK',
      label: 'Formulaic AI Thought-Leadership Hook',
      weight: 12,
      cap: 24,
      patterns: [
        /\b(?:here(?:'s|’s|\s+is)\s+the\s+(?:uncomfortable|hard|brutal|simple)\s+truth\b|the\s+bottom\s+line\?|here(?:'s|’s|\s+is)\s+what\s+(?:actually\s+)?separates\b|stop\s+treating\s+[^.!?\n]{3,35}\s+as\s+[^.!?\n]{3,35}\b|(?:three|four|five|\d+)\s+(?:habits|lessons|shifts|principles|truths)\s+(?:consistently\s+)?separate\b)/gi,
      ],
      detail: 'Uses high-frequency GPT/Claude social thought-leadership rhetorical hooks.',
    },
  ];

  // F2: Calibrated Excess LLM Lexicon Profile (Cap +28)
  const TIER_S_LEXICON_RX = /\b(?:delve|delves|delving|delved|tapestry|multifaceted|ever-evolving|fast-paced|testament|transformative|pivotal|seamlessly|seamless|underscores|underscore|underscoring|interplay|fostering|paramount|meticulous|meticulously|holistic|synergy|beacon|catalyst|embark|embarking|unprecedented|game-changer|paradigm\s+shift)\b/gi;

  const TIER_A_LEXICON_RX = /\b(?:nuanced|intricate|realm|bolster|bolstering|unpack|unpacking|resonate|resonates|empower|empowering|elevate|elevating|harness|harnessing|streamline|streamlining|robust|comprehensive|crucial|vital|vibrant|compelling|endeavor|interconnected|ecosystem|pillars|foresight|effortlessly|compounding|actionable|high-leverage)\b/gi;

  const TIER_A_ABSTRACT_LANDSCAPE_RX = /\b(?:digital|political|regulatory|evolving|media|competitive|urban|information|cloud|modern|global)\s+landscape\b/gi;
  const TIER_A_NAVIGATE_RX = /\bnavigat(?:e|ing)\s+the\s+(?:multifaceted\s+)?(?:complexities|challenges|landscape|nuances)\b/gi;

  // F3: Structural & Formatting Symmetry (Cap +22)
  // Matches BOTH "**Title:** Body" (colon inside bold) AND "**Title**: Body" AND "Title: Body"
  const BOLD_COLON_LINE_RX = /^\s*(?:[-*•]|\d+[.)])\s*(?:\*\*|__)?[A-Z][^:\n]{2,46}(?:(?:\*\*|__)?:|:(?:\*\*|__))\s+(\S.*)$/;
  const ABSTRACT_TRIAD_VERB_RX = /\b(?:fostering|driving|building|enabling|ensuring|creating|promoting|unlocking|enhancing|cultivating|requires?)\s+[^,;.\n]{2,26},\s+(?:(?:fostering|driving|building|enabling|ensuring|creating|promoting|unlocking|enhancing|cultivating)\s+)?[^,;.\n]{2,26},?\s+and\s+(?:(?:fostering|driving|building|enabling|ensuring|creating|promoting|unlocking|enhancing|cultivating)\s+)?[^.;\n]{2,32}\b/gi;
  const NOMINAL_TRIAD_RX = /\b[A-Za-z]{3,}(?:tion|ment|ity|ness|ship|ance|ence|ogy|ism),\s+[A-Za-z]{3,}(?:tion|ment|ity|ness|ship|ance|ence|ogy|ism),?\s+and\s+(?:[A-Za-z]+\s+)?[A-Za-z]{3,}(?:tion|ment|ity|ness|ship|ance|ence|ogy|ism)\b/gi;

  // F5: Discourse Transition Monotony
  const SENTENCE_INITIAL_TRANSITION_RX = /^(?:Furthermore|Moreover|Additionally|Consequently|Nevertheless|Importantly|Notably|Ultimately|Indeed|In\s+addition|On\s+the\s+other\s+hand|In\s+summary|In\s+conclusion|As\s+a\s+result|Overall),\s+/i;

  // F6: Human Specificity & Friction Counter-Signals (Cap -26)
  const HUMAN_LEGAL_ARCHIVAL_RX = [
    /\b\d{1,3}\s+U\.S\.\s+\d{1,4}\b/,
    /\b\d+\s+U\.S\.C\.?\s*§\s*\d+/i,
    /\b\d+\s+C\.?F\.?R\.?\s*(?:Part\s+)?\d+/i,
    /\b(?:SEC\s+(?:EDGAR\s+)?(?:Form\s+)?10-K|CIK\s+\d{6,10}|[A-Z]{2,5}\s+\d{1,3}\/\d{3,6}|NCJ\s+\d{5,7}|Pub\.?\s*L\.?\s*\d+-\d+)\b/,
    /\b(?:National\s+Security\s+Archive|Electronic\s+Briefing\s+Books?)\b/i,
    /\b(?:UK\s+National\s+Archives|Federalist\s+Papers|Bureau\s+of\s+Justice\s+Statistics|Congressional\s+Budget\s+Office|Federal\s+Trade\s+Commission)\b/i,
  ];
  const HUMAN_STATS_PEER_RX = [
    /\b(?:BJS|NCVS|FBI\s+(?:UCR|Crime\s+Data)|NIBRS|CBO|BLS|NOAA|Mauna\s+Loa|IPCC\s+AR6|Reuters|Associated\s+Press|Nature\s+Medicine|State\s+Department|DIA\s+cables)\b/,
    /\b[A-Z][a-z]+(?:\s+(?:and|&)\s+[A-Z][a-z]+|\s+et\s+al\.?)\s*\((?:19|20)\d\d\)/,
    /\b(?:10\.\d{4,9}\/[-._;()\/:A-Z0-9]+|p\s*[<≤=]\s*0?\.\d+|n\s*=\s*[\d,]+)\b/i,
  ];
  const HUMAN_DATE_QUANT_RX = [
    /\b(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2}(?:[–-]\d{1,2})?,?\s+(?:17|18|19|20)\d\d\b/i,
    /\b(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\s+(?:morning|afternoon|evening|night)?\b/i,
    /\b(?:\d{1,3}[–-]\d{1,3}\s+(?:vote|ruling|decision)|voted\s+\d+[–-]\d+|\$\d+(?:\.\d+)?\s*(?:billion|million|trillion)|\d+(?:\.\d+)?\s*(?:ppm|per\s+100,000|mg\/L))\b/i,
  ];
  const HUMAN_NAMED_SPEAKER_RX = /\b(?:Senator|Representative|Rep\.|Sen\.|Governor|Justice|Judge|Ambassador|Professor|Dr\.)\s+[A-Z][a-z]+(?:\s+[A-Z][a-z]+)?\s+(?:said|told|argued|stated|testified|wrote|noted|ruled)\b/;
  const HUMAN_COLLOQUIAL_RX = /\b(?:lol|lmao|tbh|imo|imho|idk|ngl|wild|honestly,|dude|bro|kinda|gonna|wanna|ya'll|y'all|wtf|smh|bruh)\b/i;
  const HUMAN_FIRST_PERSON_EPISODIC_RX = /\b(?:I\s+(?:spent|walked|drove|sat|went|took|saw|heard|met|ate|ran|waited|watched|stood|called|asked|told|got)|my\s+(?:neighbor|friend|coworker|brother|sister|mom|dad|car|train|bus|commute|boss|teacher|kitchen)|yesterday\s+at)\b/i;
  const NATURAL_CONTRACTION_RX = /\b(?:don['’]t|won['’]t|can['’]t|didn['’]t|wasn['’]t|weren['’]t|haven['’]t|hasn['’]t|couldn['’]t|wouldn['’]t|shouldn['’]t|we['’]re|they['’]re|you['’]re|i['’]m|i['’]ve|i['’]d|that['’]s|there['’]s|he['’]s|she['’]s|let['’]s|nobody['’]s)\b/gi;

  function scoreWindowLocal(rawText, options = {}) {
    const prep = preprocessProse(rawText);
    const wordCount = prep.totalWords;
    const proseWordCount = prep.proseWordCount;
    const signals = [];

    // F1: Templates (matched against maskedForAI so attributed quotes never fire!)
    let sF1 = 0;
    let hasLlmMetaLeakage = false;
    const f1Sentences = prep.sentences;
    const f1MatchedSpans = new Set();
    const maskedLower = prep.maskedForAI.toLowerCase();
    const f1RuleHints = [
      ['as an ai', 'certainly!', 'great question!', 'helps!', 'feel free', 'breakdown'],
      ['just', 'merely', 'simply', 'only', '—', '--', ';'],
      ['today', 'era ', 'navigate', 'navigating', 'intersection'],
      ['testament', 'reminder', 'beacon', 'catalyst', 'tapestry', 'fabric', 'underscore', 'interplay', 'picture', 'fostering', 'pave'],
      ['ultimately,', 'while ', 'embracing', 'conclusion,'],
      ['truth', 'bottom line?', 'separates', 'stop treating', 'separate'],
    ];

    for (let rIdx = 0; rIdx < F1_RULES.length; rIdx++) {
      const rule = F1_RULES[rIdx];
      const hints = f1RuleHints[rIdx];
      let hintFound = false;
      for (let h = 0; h < hints.length; h++) {
        if (maskedLower.indexOf(hints[h]) >= 0) { hintFound = true; break; }
      }
      if (!hintFound) continue;
      let ruleScore = 0;
      let firstExcerpt = '';
      for (const pat of rule.patterns) {
        pat.lastIndex = 0;
        let m;
        while ((m = pat.exec(prep.maskedForAI)) !== null) {
          const sentIdx = findSentenceIndexBinary(f1Sentences, m.index);
          // Skip meta-leakage if the enclosing sentence is explicitly meta-analytical
          if (rule.isMetaLeak && prep.hasMetaAnalyticalSentence && sentIdx >= 0) {
            if (META_ANALYTICAL_RX.test(f1Sentences[sentIdx].text)) continue;
          }
          const spanKey = `${rule.code}:s${sentIdx >= 0 ? sentIdx : Math.floor(m.index / 40)}`;
          if (f1MatchedSpans.has(spanKey)) continue;
          f1MatchedSpans.add(spanKey);
          ruleScore = Math.min(rule.cap, ruleScore + rule.weight);
          if (!firstExcerpt) firstExcerpt = prep.original.slice(m.index, m.index + m[0].length).trim().slice(0, 96);
          if (rule.isMetaLeak) hasLlmMetaLeakage = true;
        }
      }
      if (ruleScore > 0) {
        sF1 += ruleScore;
        signals.push({
          code: rule.code,
          group: 'F1_TEMPLATE',
          label: rule.label,
          direction: 'ai',
          contribution: ruleScore,
          excerpt: firstExcerpt,
          detail: rule.detail,
        });
      }
    }
    sF1 = Math.min(42, sF1);

    // SHORT_TEXT_GUARD (Guardrail 1)
    const effectiveWords = prep.isTechnicalCodeDoc ? proseWordCount : wordCount;
    if (effectiveWords < MIN_LOCAL_WORDS && !hasLlmMetaLeakage) {
      prep.guardrails.add('SHORT_TEXT_GUARD');
      return {
        wordCount,
        proseWordCount,
        sentenceCount: prep.sentences.length,
        aiProbability: null,
        verdict: 'Insufficient Text',
        confidence: 'None',
        classProbabilities: [1, 0, 0],
        activePositiveGroups: 0,
        signals,
        guardrails: Array.from(prep.guardrails),
        metrics: {
          sentenceLengthMean: 0,
          sentenceLengthStd: 0,
          burstinessCV: null,
          adjacentDeltaRatio: null,
          excessLexiconPer100W: 0,
          emDashPer100W: 0,
          formalTransitionRatio: 0,
          humanSpecificityScore: 0,
        },
      };
    }

    // F3: Structural & Formatting Symmetry (Cap +22)
    let sF3 = 0;
    const boldColonBodies = [];
    if (!prep.isTechnicalCodeDoc && prep.original.indexOf(':') >= 0 && prep.original.indexOf('\n') >= 0) {
      const lines = prep.original.split('\n');
      for (let i = 0; i < lines.length; i++) {
        const bm = BOLD_COLON_LINE_RX.exec(lines[i]);
        if (bm) boldColonBodies.push(countWords(bm[1]));
      }
    }
    if (boldColonBodies.length >= 3 && !prep.isTechnicalCodeDoc) {
      const meanB = boldColonBodies.reduce((a, b) => a + b, 0) / boldColonBodies.length;
      const stdB = Math.sqrt(
        boldColonBodies.reduce((a, b) => a + Math.pow(b - meanB, 2), 0) / boldColonBodies.length
      );
      const itemCV = stdB / Math.max(1, meanB);
      let listScore = 0;
      if (itemCV < 0.35) listScore = 16;
      else if (itemCV < 0.50) listScore = 11;
      if (listScore > 0) {
        sF3 += listScore;
        signals.push({
          code: 'STR_BOLD_COLON_LIST',
          group: 'F3_STRUCTURE',
          label: 'Symmetric Bold-Colon Listicle Structure',
          direction: 'ai',
          contribution: listScore,
          detail: `${boldColonBodies.length} parallel "Title: Body" list items with low length variance (CV=${itemCV.toFixed(2)}).`,
        });
      }
    }

    // Abstract triads
    if (prep.maskedForAI.indexOf(',') >= 0 && maskedLower.indexOf(' and ') >= 0) {
      const verbTriads = prep.maskedForAI.match(ABSTRACT_TRIAD_VERB_RX) || [];
      const nomTriads = prep.maskedForAI.match(NOMINAL_TRIAD_RX) || [];
      const triadCount = verbTriads.length + nomTriads.length;
      const triadsPer100W = (triadCount / Math.max(25, effectiveWords)) * 100;
      if (triadCount >= 2 && triadsPer100W >= 1.4) {
        const triadScore = Math.min(12, triadCount * 4);
        sF3 += triadScore;
        signals.push({
          code: 'STR_ABSTRACT_TRIADS',
          group: 'F3_STRUCTURE',
          label: 'Repeated Abstract Triadic Parallelism',
          direction: 'ai',
          contribution: triadScore,
          excerpt: (verbTriads[0] || nomTriads[0] || '').slice(0, 80),
          detail: `${triadCount} abstract three-part enumerations (${triadsPer100W.toFixed(1)} per 100w).`,
        });
      }
    }

    // Uniform paragraph lengths (tightened to avoid firing on normal 3-para human journalism without AI markers)
    if (prep.proseAfterCode.indexOf('\n\n') >= 0) {
      const paras = prep.proseAfterCode
        .split(/\n\s*\n/)
        .map((p) => countWords(p))
        .filter((wc) => wc >= 25);
      if (paras.length >= 3) {
        const pMean = paras.reduce((a, b) => a + b, 0) / paras.length;
        const pStd = Math.sqrt(paras.reduce((a, b) => a + Math.pow(b - pMean, 2), 0) / paras.length);
        const pCV = pStd / Math.max(1, pMean);
        if ((paras.length >= 4 && pCV < 0.20) || (paras.length === 3 && pCV < 0.14 && sF1 > 0)) {
          sF3 += 6;
          signals.push({
            code: 'STR_UNIFORM_PARAGRAPHS',
            group: 'F3_STRUCTURE',
            label: 'Uniform Paragraph Length Rhythm',
            direction: 'ai',
            contribution: 6,
            detail: `${paras.length} consecutive paragraphs show unusually uniform length (CV=${pCV.toFixed(2)}).`,
          });
        }
      }
    }
    sF3 = Math.min(22, sF3);

    // F4: Sentence-Length Burstiness & Rhythm Uniformity (Cap +16, Counter -12)
    const proseSentences = prep.sentences
      .map((s) => ({ ...s, words: countWords(s.text) }))
      .filter((s) => s.words >= 3);
    const proseSentenceCount = proseSentences.length;

    let sentenceLengthMean = 0;
    let sentenceLengthStd = 0;
    let burstinessCV = null;
    let adjacentDeltaRatio = null;
    let sF4 = 0;

    if (proseSentenceCount > 0) {
      const lens = proseSentences.map((s) => s.words);
      sentenceLengthMean = lens.reduce((a, b) => a + b, 0) / lens.length;
      sentenceLengthStd = Math.sqrt(
        lens.reduce((a, b) => a + Math.pow(b - sentenceLengthMean, 2), 0) / lens.length
      );
      if (effectiveWords >= 60 && proseSentenceCount >= 4) {
        burstinessCV = sentenceLengthStd / Math.max(1, sentenceLengthMean);
        let deltaSum = 0;
        for (let i = 0; i < lens.length - 1; i++) {
          deltaSum += Math.abs(lens[i + 1] - lens[i]);
        }
        adjacentDeltaRatio = deltaSum / ((lens.length - 1) * Math.max(1, sentenceLengthMean));
        const range = Math.max(...lens) - Math.min(...lens);

        if (sentenceLengthMean >= 13 && sentenceLengthMean <= 28) {
          if (burstinessCV < 0.19 && adjacentDeltaRatio < 0.24) {
            sF4 = 16;
            signals.push({
              code: 'STAT_EXTREME_UNIFORM_BURSTINESS',
              group: 'F4_BURSTINESS',
              label: 'Extreme Sentence-Length Uniformity',
              direction: 'ai',
              contribution: 16,
              detail: `Low burstiness CV=${burstinessCV.toFixed(2)}, adjacent delta=${adjacentDeltaRatio.toFixed(2)} across ${proseSentenceCount} sentences.`,
            });
          } else if (burstinessCV < 0.25 && adjacentDeltaRatio < 0.30) {
            sF4 = 11;
            signals.push({
              code: 'STAT_LOW_BURSTINESS',
              group: 'F4_BURSTINESS',
              label: 'Low Sentence-Length Burstiness',
              direction: 'ai',
              contribution: 11,
              detail: `Uniform sentence cadence (CV=${burstinessCV.toFixed(2)}, ADR=${adjacentDeltaRatio.toFixed(2)}, mean=${sentenceLengthMean.toFixed(1)}w).`,
            });
          } else if (burstinessCV < 0.31 && adjacentDeltaRatio < 0.36) {
            sF4 = 6;
            signals.push({
              code: 'STAT_MILD_UNIFORMITY',
              group: 'F4_BURSTINESS',
              label: 'Mild Sentence-Length Uniformity',
              direction: 'ai',
              contribution: 6,
              detail: `Moderately uniform sentence lengths (CV=${burstinessCV.toFixed(2)}, ADR=${adjacentDeltaRatio.toFixed(2)}).`,
            });
          }
        }

        if (sF4 === 0) {
          if (burstinessCV >= 0.55 && range >= 16) {
            sF4 = -12;
            signals.push({
              code: 'HUMAN_HIGH_BURSTINESS',
              group: 'F4_BURSTINESS',
              label: 'High Natural Sentence Burstiness',
              direction: 'human',
              contribution: -12,
              detail: `Wide natural human sentence-length variation (CV=${burstinessCV.toFixed(2)}, span=${range}w).`,
            });
          } else if (burstinessCV >= 0.45 && range >= 12) {
            sF4 = -6;
            signals.push({
              code: 'HUMAN_NATURAL_VARIANCE',
              group: 'F4_BURSTINESS',
              label: 'Natural Sentence-Length Variance',
              direction: 'human',
              contribution: -6,
              detail: `Organic human sentence rhythm (CV=${burstinessCV.toFixed(2)}, span=${range}w).`,
            });
          }
        }
      }
    }

    // F2: Calibrated Excess LLM Lexicon Profile (Cap +28)
    const tierSMatches = prep.maskedForAI.match(TIER_S_LEXICON_RX) || [];
    const tierAMatches = [
      ...(prep.maskedForAI.match(TIER_A_LEXICON_RX) || []),
      ...(prep.maskedForAI.match(TIER_A_ABSTRACT_LANDSCAPE_RX) || []),
      ...(prep.maskedForAI.match(TIER_A_NAVIGATE_RX) || []),
    ];
    const hasAnchorSignal = tierSMatches.length > 0 || sF1 > 0 || sF3 > 0 || sF4 > 0;
    const regFactor = (prep.isAcademicRegister || prep.isLegalRegister) ? 0.35 : 1.0;
    const weightedLex = (2.0 * tierSMatches.length + (hasAnchorSignal ? 1.0 : 0.25) * tierAMatches.length) * regFactor;
    const totalLexHits = tierSMatches.length + tierAMatches.length;
    const lexDensityPer100W = (weightedLex / Math.max(25, effectiveWords)) * 100;
    let sF2 = 0;
    if (lexDensityPer100W > 1.1 && totalLexHits >= 2) {
      sF2 = Math.round(28 * (1 - Math.exp(-0.38 * (lexDensityPer100W - 1.1))));
      sF2 = clamp(0, 28, sF2);
      if (sF2 > 0) {
        const uniqueWords = Array.from(
          new Set([...tierSMatches, ...tierAMatches].map((w) => w.toLowerCase()))
        ).slice(0, 6);
        signals.push({
          code: 'LEX_EXCESS_LLM_VOCAB',
          group: 'F2_LEXICON',
          label: 'Post-2023 Excess LLM Lexicon Density',
          direction: 'ai',
          contribution: sF2,
          excerpt: uniqueWords.join(', '),
          detail: `${totalLexHits} high-excess LLM terms (${lexDensityPer100W.toFixed(1)} weighted/100w): ${uniqueWords.join(', ')}.`,
        });
      }
    }

    // F6: Human Specificity, Grounding & Friction Counter-Signals (Cap -26)
    let humanSpecificityScore = 0;
    let specificityCategories = 0;
    let archivalHits = 0;
    for (let i = 0; i < HUMAN_LEGAL_ARCHIVAL_RX.length; i++) {
      if (HUMAN_LEGAL_ARCHIVAL_RX[i].test(prep.original)) archivalHits++;
    }
    if (archivalHits > 0) specificityCategories += Math.min(3, archivalHits);
    if (HUMAN_STATS_PEER_RX.some((rx) => rx.test(prep.original))) specificityCategories++;
    if (HUMAN_DATE_QUANT_RX.some((rx) => rx.test(prep.original))) specificityCategories++;
    if (HUMAN_NAMED_SPEAKER_RX.test(prep.original)) specificityCategories++;
    if (prep.original.indexOf('http') >= 0 && /https?:\/\/\S+/.test(prep.original)) specificityCategories++;
    const specBonus = Math.min(15, specificityCategories * 3);
    humanSpecificityScore += specBonus;

    let voiceClasses = 0;
    if (HUMAN_COLLOQUIAL_RX.test(prep.maskedForAI)) voiceClasses++;
    if (HUMAN_FIRST_PERSON_EPISODIC_RX.test(prep.maskedForAI)) voiceClasses++;
    const contractions = prep.maskedForAI.match(NATURAL_CONTRACTION_RX) || [];
    const contractionsPer100W = (contractions.length / Math.max(25, effectiveWords)) * 100;
    const hasContrastiveTemplate = signals.some((s) => s.code === 'TPL_CONTRASTIVE_NOT_JUST');
    if (contractionsPer100W >= 2.0 && !hasContrastiveTemplate) voiceClasses++;
    const voiceBonus = Math.min(16, voiceClasses * 4);
    humanSpecificityScore += voiceBonus;

    let registerBonus = 0;
    if ((prep.isAcademicRegister || prep.isLegalRegister) && sF1 === 0) {
      registerBonus = 8;
      humanSpecificityScore += registerBonus;
    }

    let sF6 = Math.min(26, humanSpecificityScore);
    if (hasLlmMetaLeakage) {
      sF6 = Math.round(sF6 * 0.5);
    }

    if (specBonus > 0) {
      signals.push({
        code: 'HUMAN_PRIMARY_SPECIFICITY',
        group: 'F6_HUMAN_COUNTER',
        label: 'Primary Citation & Empirical Specificity',
        direction: 'human',
        contribution: -specBonus,
        detail: `${specificityCategories} concrete empirical/archival/quantitative specificity markers detected.`,
      });
    }
    if (voiceBonus > 0) {
      signals.push({
        code: 'HUMAN_VOICE_FRICTION',
        group: 'F6_HUMAN_COUNTER',
        label: 'Authentic Human Voice & Episodic Detail',
        direction: 'human',
        contribution: -voiceBonus,
        detail: 'Natural first-person episodic detail, colloquialism, or organic contraction cadence.',
      });
    }
    if (registerBonus > 0) {
      signals.push({
        code: 'HUMAN_ACADEMIC_LEGAL_REGISTER',
        group: 'F6_HUMAN_COUNTER',
        label: 'Academic / Legal Register Prior',
        direction: 'human',
        contribution: -registerBonus,
        detail: 'Formal scholarly or judicial diction without LLM template markers.',
      });
    }

    // F5: Punctuation & Discourse Cadence Anomalies (Cap +16)
    let sF5 = 0;
    const emDashMatches = prep.maskedForAI.match(/—|\s--\s/g) || [];
    const emDashPer100W = (emDashMatches.length / Math.max(25, effectiveWords)) * 100;
    if (effectiveWords >= 55 && emDashMatches.length >= 2) {
      let emScore = 0;
      if (emDashPer100W >= 2.2) emScore = 10;
      else if (emDashPer100W >= 1.5) emScore = 6;
      if (emScore > 0) {
        if (humanSpecificityScore >= 12) emScore = Math.round(emScore * 0.4);
        if (emScore > 0) {
          sF5 += emScore;
          signals.push({
            code: 'CAD_EMDASH_OVERUSE',
            group: 'F5_CADENCE',
            label: 'Elevated Em-Dash Cadence',
            direction: 'ai',
            contribution: emScore,
            detail: `${emDashMatches.length} em-dashes (${emDashPer100W.toFixed(1)} per 100w).`,
          });
        }
      }
    }

    // Sentence-initial formal transition monotony
    let transHits = 0;
    const transExamples = [];
    for (const s of proseSentences) {
      const tm = SENTENCE_INITIAL_TRANSITION_RX.exec(s.text.trim());
      if (tm) {
        transHits++;
        if (transExamples.length < 4) transExamples.push(tm[0].trim().replace(/,$/, ''));
      }
    }
    const formalTransitionRatio = proseSentenceCount > 0 ? transHits / proseSentenceCount : 0;
    if (transHits >= 2 && formalTransitionRatio >= 0.24) {
      const transScore = Math.round(Math.min(12, formalTransitionRatio * 30) * regFactor);
      if (transScore > 0) {
        sF5 += transScore;
        signals.push({
          code: 'CAD_TRANSITION_MONOTONY',
          group: 'F5_CADENCE',
          label: 'Formulaic Sentence-Initial Transitions',
          direction: 'ai',
          contribution: transScore,
          excerpt: transExamples.join(', '),
          detail: `${transHits}/${proseSentenceCount} sentences open with formal additive transitions (${Math.round(formalTransitionRatio * 100)}%).`,
        });
      }
    }

    // Zero-contraction rigid formality
    const isNewsWire = /\b(?:Reuters|Associated\s+Press|Bloomberg|AFP|voted\s+\d+[–-]\d+|floor\s+(?:debate|remarks))\b/.test(prep.original);
    const anyContractions = prep.maskedForAI.match(/\b(?:it|that|there|here|what|who|he|she|we|they|you|i|don|won|can|didn|isn|aren|wasn|weren|doesn|haven|hasn|couldn|wouldn|shouldn)['’](?:s|t|re|ve|ll|d|m)\b/gi) || [];
    if (
      effectiveWords >= 100 &&
      anyContractions.length === 0 &&
      !prep.isAcademicRegister &&
      !prep.isLegalRegister &&
      !isNewsWire &&
      sF1 + sF2 >= 14
    ) {
      sF5 += 4;
      signals.push({
        code: 'CAD_RIGID_FORMALITY',
        group: 'F5_CADENCE',
        label: 'Zero-Contraction Rigid Register',
        direction: 'ai',
        contribution: 4,
        detail: 'Zero contractions across >= 100 words alongside elevated LLM lexical/template signals.',
      });
    }
    sF5 = Math.min(16, sF5);

    // Calibrated Logistic Transform (prior intercept b0 = -24.0, temperature T = 12.8)
    const rawPositive = sF1 + sF2 + sF3 + Math.max(0, sF4) + sF5;
    const burstinessHuman = Math.max(0, -sF4);
    const totalCounter = Math.min(32, sF6 + burstinessHuman);
    const z = -24.0 + rawPositive - totalCounter;
    let aiProbability = Math.round(100 / (1 + Math.exp(-z / 12.8)));

    // Active independent positive feature groups
    let activePositiveGroups = 0;
    if (sF1 >= 10) activePositiveGroups++;
    if (sF2 >= 8) activePositiveGroups++;
    if (sF3 >= 10) activePositiveGroups++;
    if (sF4 >= 6) activePositiveGroups++;
    if (sF5 >= 6) activePositiveGroups++;

    // Guardrail 1b: Short-window cap (25–44w)
    if (effectiveWords < 45 && !hasLlmMetaLeakage && activePositiveGroups < 2) {
      if (aiProbability > 68) {
        aiProbability = 68;
        prep.guardrails.add('SHORT_TEXT_GUARD');
      }
    }

    // Guardrail 2: MULTI_SIGNAL_CORROBORATION_GUARD
    if (!hasLlmMetaLeakage && activePositiveGroups < 2 && aiProbability > 68) {
      aiProbability = 68;
      prep.guardrails.add('MULTI_SIGNAL_CORROBORATION_GUARD');
    }

    // Guardrail 5 extra safety: Technical code doc without LLM meta-leakage or strong F1 templates
    if (prep.isTechnicalCodeDoc && !hasLlmMetaLeakage && sF1 === 0) {
      aiProbability = Math.min(aiProbability, 22);
    }

    const { verdict, confidence } = classifyVerdictFromProb(aiProbability, activePositiveGroups);
    signals.sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution));

    return {
      wordCount,
      proseWordCount,
      sentenceCount: proseSentenceCount,
      aiProbability,
      verdict,
      confidence,
      classProbabilities: computePosteriorProbabilities(aiProbability),
      activePositiveGroups,
      signals,
      guardrails: Array.from(prep.guardrails),
      metrics: {
        sentenceLengthMean: round3(sentenceLengthMean),
        sentenceLengthStd: round3(sentenceLengthStd),
        burstinessCV: burstinessCV === null ? null : round3(burstinessCV),
        adjacentDeltaRatio: adjacentDeltaRatio === null ? null : round3(adjacentDeltaRatio),
        excessLexiconPer100W: round3(lexDensityPer100W),
        emDashPer100W: round3(emDashPer100W),
        formalTransitionRatio: round3(formalTransitionRatio),
        humanSpecificityScore,
      },
    };
  }

  // ==========================================================================
  // 4. Paragraph & Sliding-Window Localization (`detectAILocal`)
  // ==========================================================================

  function extractParagraphRanges(text) {
    const s = String(text || '');
    const n = s.length;
    const ranges = [];
    let pos = 0;
    while (pos < n) {
      // Skip leading whitespace/blank lines
      while (pos < n) {
        const c = s.charCodeAt(pos);
        if (c === 32 || c === 9 || c === 10 || c === 13) pos++;
        else break;
      }
      if (pos >= n) break;
      // Find next blank-line separator (\n followed by optional spaces/tabs and \n)
      let end = n;
      let scan = pos;
      while (scan < n) {
        const nl = s.indexOf('\n', scan);
        if (nl < 0) break;
        let k = nl + 1;
        while (k < n && (s.charCodeAt(k) === 32 || s.charCodeAt(k) === 9 || s.charCodeAt(k) === 13)) k++;
        if (k < n && s.charCodeAt(k) === 10) {
          end = nl;
          break;
        }
        scan = nl + 1;
      }
      let trimEnd = end;
      while (trimEnd > pos) {
        const c = s.charCodeAt(trimEnd - 1);
        if (c === 32 || c === 9 || c === 10 || c === 13) trimEnd--;
        else break;
      }
      if (trimEnd > pos) {
        ranges.push({ start: pos, end: trimEnd, text: s.slice(pos, trimEnd) });
      }
      pos = end < n ? end + 1 : n;
    }
    return ranges;
  }

  const PARA_AI_FAST_SCREEN_RX = /\b(?:as\s+an\s+ai|not\s+(?:just|merely|simply|only)|doesn['’]t\s+just|in\s+today['’]s|in\s+an\s+era|navigat(?:e|ing)\s+the|testament|tapestry|delv(?:e|es|ing|ed)|multifaceted|ever-evolving|fast-paced|transformative|pivotal|seamlessly?|underscor(?:e|es|ing)|interplay|fostering|paramount|meticulous(?:ly)?|holistic|synergy|beacon|catalyst|embark(?:ing)?|unprecedented|paradigm\s+shift|ultimately,|moreover,|additionally,|furthermore,|consequently,|uncomfortable\s+truth|bottom\s+line|stop\s+treating)\b/i;

  function buildSegmentsForDocument(text, docScore, preExtractedParas = null) {
    const paras = Array.isArray(preExtractedParas) ? preExtractedParas : extractParagraphRanges(text);
    const segments = [];
    const rawUnits = [];

    if (paras.length > 16) {
      // Macro-window grouping for very long mega-articles (>16 paragraphs):
      // preserves exact UTF-16 paragraph boundaries (never slices mid-surrogate) while bounding compute to <=10 windows
      const groupSize = Math.ceil(paras.length / 10);
      const totalChars = Math.max(1, text.length);
      for (let i = 0; i < paras.length; i += groupSize) {
        const first = paras[i];
        const last = paras[Math.min(paras.length - 1, i + groupSize - 1)];
        const st = first.start;
        const en = last.end;
        const fullSlice = text.slice(st, en);
        const estWords = Math.max(1, Math.round((docScore.wordCount || 100) * ((en - st) / totalChars)));
        rawUnits.push({
          start: st,
          end: en,
          text: fullSlice,
          sampleText: fullSlice.length > 1600 ? first.text : fullSlice,
          wordCount: estWords,
        });
      }
    } else if (paras.length >= 2) {
      for (const p of paras) {
        const wc = countWords(p.text);
        if (wc > 180) {
          // 3-sentence sliding windows with 1-sentence stride -> merge non-overlapping primary windows
          const sents = segmentSentences(p.text);
          for (let i = 0; i < sents.length; i += 2) {
            const slice = sents.slice(i, Math.min(sents.length, i + 3));
            if (!slice.length) continue;
            const st = p.start + slice[0].start;
            const en = p.start + slice[slice.length - 1].end;
            rawUnits.push({ start: st, end: en, text: text.slice(st, en), wordCount: countWords(text.slice(st, en)) });
            if (i + 3 >= sents.length) break;
          }
        } else {
          rawUnits.push({ ...p, wordCount: wc });
        }
      }
    } else if (docScore.aiProbability !== null) {
      // Single-paragraph document -> single canonical segment spanning full trimmed block
      const s = String(text || '');
      const lead = s.length - s.trimStart().length;
      const trail = s.length - s.trimEnd().length;
      const start = lead;
      const end = Math.max(lead, s.length - trail);
      rawUnits.push({ start, end, text: s.slice(start, end), wordCount: docScore.wordCount, _useDocScore: true });
    }

    const canFastSkipClean = rawUnits.length >= 3 && docScore.aiProbability !== null && docScore.aiProbability <= 25;

    for (let i = 0; i < rawUnits.length; i++) {
      const u = rawUnits[i];
      const evalText = u.sampleText || u.text;
      let sc;
      if (u._useDocScore) {
        sc = docScore;
      } else if (
        canFastSkipClean &&
        !PARA_AI_FAST_SCREEN_RX.test(evalText) &&
        evalText.indexOf(':\n') < 0 &&
        evalText.indexOf('**:') < 0 &&
        evalText.indexOf(':**') < 0
      ) {
        const fastProb = Math.min(18, docScore.aiProbability);
        sc = {
          wordCount: u.wordCount || countWords(u.text),
          aiProbability: u.wordCount >= MIN_LOCAL_WORDS ? fastProb : null,
          verdict: 'Likely Human',
          confidence: 'High',
          classProbabilities: computePosteriorProbabilities(fastProb),
          signals: [],
        };
      } else {
        sc = scoreWindowLocal(evalText);
      }
      const segProb = sc.aiProbability === null ? (docScore.aiProbability ?? 0) : sc.aiProbability;
      const segVerdict = sc.aiProbability === null
        ? (docScore.verdict === 'Insufficient Text' ? 'Likely Human' : docScore.verdict)
        : sc.verdict;
      const segConf = sc.confidence === 'None' ? 'Low' : sc.confidence;
      const probs = sc.aiProbability === null ? computePosteriorProbabilities(segProb) : sc.classProbabilities;
      const pangramLabel = segVerdict === 'Likely AI'
        ? 'AI-Generated'
        : segVerdict === 'Mixed / AI-Assisted'
          ? 'AI-Assisted'
          : 'Human Written';

      segments.push({
        id: `ai-seg-${i}`,
        start: u.start,
        end: u.end,
        text: u.text,
        aiProbability: segProb,
        verdict: segVerdict,
        confidence: segConf,
        wordCount: u.wordCount || sc.wordCount,
        pangramLabel,
        aiAssistanceScore: round3(probs[2] + 0.5 * probs[1]),
        isHumanized: false,
        humanizerScore: 0,
        classProbabilities: probs,
        signals: sc.signals.slice(0, 6),
        _eligible: sc.aiProbability !== null,
      });
    }

    return segments;
  }

  function buildAIUnderlinesFromReport(report) {
    if (!report || report.aiProbability === null || !Array.isArray(report.segments)) return [];
    const underlines = [];
    for (const seg of report.segments) {
      if (seg.aiProbability >= 40 || seg.verdict === 'Likely AI' || seg.verdict === 'Mixed / AI-Assisted') {
        underlines.push({
          id: seg.id,
          start: seg.start,
          end: seg.end,
          text: seg.text,
          aiProbability: seg.aiProbability,
          verdict: seg.verdict,
          confidence: seg.confidence,
          tier: seg.aiProbability >= 75 || seg.verdict === 'Likely AI' ? 'strong' : 'assisted',
          pangramLabel: seg.pangramLabel || (seg.aiProbability >= 75 ? 'AI-Generated' : 'AI-Assisted'),
          classProbabilities: seg.classProbabilities || computePosteriorProbabilities(seg.aiProbability),
          isHumanized: Boolean(seg.isHumanized),
          humanizerScore: seg.humanizerScore || 0,
          mode: report.mode,
          modelVersion: report.modelVersion,
          signals: seg.signals || [],
          dashboardLink: report.dashboardLink || null,
        });
      }
    }
    return underlines;
  }

  function detectAILocal(text, options = {}) {
    const t0 = typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
    const raw = String(text || '');
    const textHash = options.textHash || fnv1aHash(raw.length > 16000 ? `${raw.length}:${raw.slice(0, 2000)}:${raw.slice(-2000)}` : normalizeForHash(raw));

    let docScore;
    let paras = null;
    if (raw.length > 14000) {
      // Stratified head + mid + tail paragraph sampling for mega-articles (>14KB)
      paras = extractParagraphRanges(raw);
      const totalWords = countWords(raw);
      const pick = (arr) => arr.map((p) => p.text).join('\n\n');
      const head = paras.slice(0, 4);
      const midIdx = Math.floor(paras.length / 2);
      const mid = paras.length > 8 ? paras.slice(midIdx, midIdx + 3) : [];
      const tail = paras.length > 6 ? paras.slice(-3) : [];
      const sample = pick([...head, ...mid, ...tail]).slice(0, 9000);
      docScore = scoreWindowLocal(sample, options);
      docScore.wordCount = totalWords;
    } else {
      docScore = scoreWindowLocal(raw, options);
    }
    const segments = buildSegmentsForDocument(raw, docScore, paras);

    let finalProb = docScore.aiProbability;
    let finalVerdict = docScore.verdict;
    let finalConfidence = docScore.confidence;
    let finalClassProbs = docScore.classProbabilities;

    // Paragraph-level mixed-authorship composition (matches Pangram 4.1 segment-weighted semantics)
    const eligibleSegs = segments.filter((s) => s._eligible && s.wordCount >= MIN_LOCAL_WORDS);
    let fractionAI = 0;
    let fractionAIAssisted = 0;
    let fractionHuman = 1;

    if (finalProb !== null && eligibleSegs.length >= 2) {
      const hasHumanPara = eligibleSegs.some((s) => s.verdict === 'Likely Human' && s.aiProbability <= 35);
      const hasAIPara = eligibleSegs.some((s) => s.verdict === 'Likely AI' && s.aiProbability >= 75);
      const totalSegWords = eligibleSegs.reduce((sum, s) => sum + s.wordCount, 0) || 1;
      let wAI = 0;
      let wAssisted = 0;
      let wHuman = 0;
      let weightedProbSum = 0;

      for (const s of eligibleSegs) {
        weightedProbSum += s.aiProbability * s.wordCount;
        if (s.verdict === 'Likely AI') wAI += s.wordCount;
        else if (s.verdict === 'Mixed / AI-Assisted') wAssisted += s.wordCount;
        else wHuman += s.wordCount;
      }

      fractionAI = round3(wAI / totalSegWords);
      fractionAIAssisted = round3(wAssisted / totalSegWords);
      fractionHuman = round3(clamp(0, 1, 1 - fractionAI - fractionAIAssisted));

      if (hasHumanPara && hasAIPara) {
        finalProb = Math.round(clamp(40, 74, weightedProbSum / totalSegWords));
        finalVerdict = 'Mixed / AI-Assisted';
        finalConfidence = 'High';
        finalClassProbs = computePosteriorProbabilities(finalProb);
      }
    } else if (finalProb !== null) {
      if (finalVerdict === 'Likely AI') {
        fractionAI = 1;
        fractionAIAssisted = 0;
        fractionHuman = 0;
      } else if (finalVerdict === 'Mixed / AI-Assisted') {
        fractionAI = 0;
        fractionAIAssisted = 1;
        fractionHuman = 0;
      } else {
        fractionAI = 0;
        fractionAIAssisted = 0;
        fractionHuman = 1;
      }
    } else {
      fractionAI = 0;
      fractionAIAssisted = 0;
      fractionHuman = 1;
    }

    // Strip internal _eligible field before freezing/returning
    const cleanSegments = segments.map((s) => {
      const { _eligible, ...rest } = s;
      return rest;
    });

    const headline = makeHeadline(finalVerdict, finalProb);
    const topSigLabels = docScore.signals
      .filter((s) => (finalVerdict === 'Likely Human' ? s.direction === 'human' : s.direction === 'ai'))
      .slice(0, 2)
      .map((s) => s.label);

    let summary;
    if (finalVerdict === 'Insufficient Text') {
      summary = 'Passage has fewer than 25 prose words; AI authorship classification abstained to prevent short-text false positives.';
    } else if (finalVerdict === 'Likely AI') {
      summary = `Local forensic stylometry estimates ${finalProb}% AI authorship likelihood${topSigLabels.length ? ` (${topSigLabels.join('; ')})` : ''}.`;
    } else if (finalVerdict === 'Mixed / AI-Assisted') {
      summary = `Passage shows mixed or AI-assisted signals (${finalProb}% weighted estimate; ${Math.round(fractionAI * 100)}% AI, ${Math.round(fractionHuman * 100)}% human segments).`;
    } else {
      summary = `Local forensic stylometry indicates human-authored prose (${finalProb}% AI score${topSigLabels.length ? `; ${topSigLabels.join('; ')}` : ''}).`;
    }

    const t1 = typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
    const evalMs = Math.max(0.05, Number((t1 - t0).toFixed(2)));

    const report = {
      schemaVersion: SCHEMA_VERSION,
      mode: options._fallbackMode ? 'local-fallback' : 'local-forensic',
      modelVersion: LOCAL_MODEL_VERSION,
      textHash,
      wordCount: docScore.wordCount,
      sentenceCount: docScore.sentenceCount,
      aiProbability: finalProb,
      fractionAI,
      fractionAIAssisted,
      fractionHuman,
      classProbabilities: finalClassProbs,
      verdict: finalVerdict,
      confidence: finalConfidence,
      headline,
      summary,
      segments: cleanSegments,
      forensicSignals: docScore.signals,
      metrics: docScore.metrics,
      guardrailsTriggered: docScore.guardrails,
      dashboardLink: null,
      cached: false,
      evalMs,
      fallbackReason: options.fallbackReason || null,
    };

    report.aiUnderlines = buildAIUnderlinesFromReport(report);
    return report;
  }

  // ==========================================================================
  // 5. Pangram 4.1 Deterministic Window Offset Re-Alignment & Normalization
  // ==========================================================================

  function buildCanonicalProjection(str) {
    const s = String(str || '');
    let norm = '';
    const map = [];
    let lastWasSpace = true;

    for (let i = 0; i < s.length; i++) {
      const code = s.charCodeAt(i);
      // Strip variation selectors / word joiners / zero-width chars Pangram 4 may normalize away
      if (code === 0xfe0e || code === 0xfe0f || code === 0x2060 || code === 0x200b || code === 0xfeff) {
        continue;
      }
      let ch = s[i];
      if (ch === '\u2018' || ch === '\u2019') ch = "'";
      else if (ch === '\u201c' || ch === '\u201d') ch = '"';
      else if (ch === '\u2013' || ch === '\u2014') ch = '-';
      else if (/\s/.test(ch)) ch = ' ';

      if (ch === ' ') {
        if (lastWasSpace) continue;
        lastWasSpace = true;
      } else {
        lastWasSpace = false;
      }
      norm += ch;
      map.push(i);
    }
    if (norm.endsWith(' ')) {
      norm = norm.slice(0, -1);
      map.pop();
    }
    return { norm, map };
  }

  function codePointIndexToUtf16(str, cpIdx) {
    let cp = 0;
    let i = 0;
    while (i < str.length && cp < cpIdx) {
      const code = str.charCodeAt(i);
      i += (code >= 0xd800 && code <= 0xdbff && i + 1 < str.length) ? 2 : 1;
      cp++;
    }
    return i;
  }

  function realignWindowOffsets(originalText, responseText, windows) {
    const orig = String(originalText || '');
    const resp = typeof responseText === 'string' ? responseText : orig;
    const list = Array.isArray(windows) ? windows : [];
    const proj = buildCanonicalProjection(orig);

    let searchFrom = 0;
    let normCursor = 0;
    const aligned = [];

    for (const w of list) {
      if (!w || typeof w !== 'object') continue;
      const wText = typeof w.text === 'string' ? w.text : '';
      const rawStart = typeof w.start_index === 'number' ? w.start_index : -1;
      const rawEnd = typeof w.end_index === 'number' ? w.end_index : -1;

      let start = -1;
      let end = -1;

      // 1. Direct UTF-16 slice match on originalText
      if (
        rawStart >= 0 &&
        rawEnd > rawStart &&
        rawEnd <= orig.length &&
        orig.slice(rawStart, rawEnd) === wText
      ) {
        start = rawStart;
        end = rawEnd;
      }

      // 2. Unicode code-point index conversion (for emoji / surrogate pairs)
      if (start < 0 && rawStart >= 0 && rawEnd > rawStart && wText.length > 0) {
        const uStart = codePointIndexToUtf16(orig, rawStart);
        const uEnd = codePointIndexToUtf16(orig, rawEnd);
        if (uEnd > uStart && uEnd <= orig.length && orig.slice(uStart, uEnd) === wText) {
          start = uStart;
          end = uEnd;
        }
      }

      // 3. Direct trimmed substring search from monotonic cursor
      if (start < 0 && wText.trim().length > 0) {
        const needle = wText.trim();
        const found = orig.indexOf(needle, Math.max(0, searchFrom - 32));
        if (found >= 0) {
          start = found;
          end = found + needle.length;
        }
      }

      // 4. Canonical whitespace/smart-quote/invisible-selector O(N) projection
      if (start < 0 && wText.trim().length > 0) {
        const needleProj = buildCanonicalProjection(wText);
        if (needleProj.norm.length > 0) {
          let idx = proj.norm.indexOf(needleProj.norm, Math.max(0, normCursor - 32));
          if (idx < 0) idx = proj.norm.indexOf(needleProj.norm);
          if (idx >= 0) {
            const origStart = proj.map[idx];
            const lastNormIdx = idx + needleProj.norm.length - 1;
            const origEnd = Math.min(orig.length, proj.map[lastNormIdx] + 1);
            if (origEnd > origStart) {
              start = origStart;
              end = origEnd;
              normCursor = lastNormIdx + 1;
            }
          }
        }
      }

      // 5. Fallback if responseText matches originalText length cleanly and indices are in-bounds
      if (start < 0 && resp === orig && rawStart >= 0 && rawEnd > rawStart && rawEnd <= orig.length) {
        start = rawStart;
        end = rawEnd;
      }

      // If still unmatched, abstain cleanly rather than painting a drifted highlight!
      if (start < 0 || end <= start || end > orig.length) {
        continue;
      }

      searchFrom = Math.max(searchFrom, end);
      aligned.push({
        window: w,
        start,
        end,
        text: orig.slice(start, end),
      });
    }

    return aligned;
  }

  function mapPangramWindowLabel(label) {
    const l = String(label || '').toLowerCase();
    if (l.includes('ai-generated') || l === 'ai') return 'Likely AI';
    if (l.includes('assisted') || l.includes('mixed')) return 'Mixed / AI-Assisted';
    return 'Likely Human';
  }

  function mapPangramPredictionShort(predShort, aiProbability) {
    const p = String(predShort || '').toLowerCase();
    if (p === 'ai') return 'Likely AI';
    if (p === 'mixed' || p.includes('assisted')) return 'Mixed / AI-Assisted';
    if (p === 'human') return 'Likely Human';
    return classifyVerdictFromProb(aiProbability, 2).verdict;
  }

  function normalizePangramResponse(rawResp, originalText, meta = {}) {
    const orig = String(originalText || rawResp?.text || '');
    const t0 = meta.t0 || (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
    const fAI = clamp(0, 1, Number(rawResp?.fraction_ai ?? 0));
    const fAssisted = clamp(0, 1, Number(rawResp?.fraction_ai_assisted ?? 0));
    const fHuman = rawResp?.fraction_human !== undefined
      ? clamp(0, 1, Number(rawResp.fraction_human))
      : round3(clamp(0, 1, 1 - fAI - fAssisted));

    const aiProbability = Math.round(clamp(0, 100, (fAI + 0.5 * fAssisted) * 100));
    const verdict = mapPangramPredictionShort(rawResp?.prediction_short, aiProbability);
    const aligned = realignWindowOffsets(orig, rawResp?.text, rawResp?.windows || []);

    const topSignals = [];
    const segments = aligned.map((entry, idx) => {
      const w = entry.window;
      const hasClassProbs = Array.isArray(w.class_probabilities) && w.class_probabilities.length === 3;
      const probs = hasClassProbs
        ? [round3(Number(w.class_probabilities[0])), round3(Number(w.class_probabilities[1])), round3(Number(w.class_probabilities[2]))]
        : computePosteriorProbabilities(Math.round(clamp(0, 1, Number(w.ai_assistance_score ?? (fAI + 0.5 * fAssisted))) * 100));

      const segProb = hasClassProbs
        ? Math.round(clamp(0, 100, (probs[2] + 0.5 * probs[1]) * 100))
        : Math.round(clamp(0, 1, Number(w.ai_assistance_score ?? 0)) * 100);

      const segVerdict = mapPangramWindowLabel(w.label);
      const segSignals = [];
      const humanizerScore = clamp(0, 1, Number(w.humanizer_score ?? 0));
      const isHumanized = Boolean(w.is_humanized) && humanizerScore >= 0.5;

      if (isHumanized) {
        const sig = {
          code: 'PANGRAM_HUMANIZER_DETECTED',
          group: 'PANGRAM_NEURAL',
          label: `AI Humanizer / Paraphraser Signature Detected (score: ${humanizerScore.toFixed(2)})`,
          direction: 'ai',
          contribution: 25,
          excerpt: entry.text.slice(0, 96),
          detail: `Pangram ${rawResp?.version || '4.1'} humanizer head flagged paraphrased AI prose (${Math.round(humanizerScore * 100)}%).`,
        };
        segSignals.push(sig);
        topSignals.push(sig);
      }

      if (segVerdict === 'Likely AI' || segVerdict === 'Mixed / AI-Assisted') {
        const sig = {
          code: segVerdict === 'Likely AI' ? 'PANGRAM_WINDOW_AI' : 'PANGRAM_WINDOW_ASSISTED',
          group: 'PANGRAM_NEURAL',
          label: `Pangram ${rawResp?.version || '4.1'}: ${w.label || segVerdict}`,
          direction: 'ai',
          contribution: segVerdict === 'Likely AI' ? 30 : 16,
          excerpt: entry.text.slice(0, 96),
          detail: `Posterior: Human ${Math.round(probs[0] * 100)}% · AI-Assisted ${Math.round(probs[1] * 100)}% · AI-Generated ${Math.round(probs[2] * 100)}%.`,
        };
        segSignals.push(sig);
        topSignals.push(sig);
      }

      const rawLabel = String(w.label || '');
      const normalizedPangramLabel = rawLabel.toLowerCase().includes('human')
        ? 'Human Written'
        : rawLabel.toLowerCase().includes('assisted')
          ? 'AI-Assisted'
          : 'AI-Generated';

      return {
        id: `pg-seg-${idx}`,
        start: entry.start,
        end: entry.end,
        text: entry.text,
        aiProbability: segProb,
        verdict: segVerdict,
        confidence: w.confidence === 'High' || w.confidence === 'Medium' || w.confidence === 'Low' ? w.confidence : 'High',
        wordCount: typeof w.word_count === 'number' ? w.word_count : countWords(entry.text),
        pangramLabel: normalizedPangramLabel,
        aiAssistanceScore: round3(clamp(0, 1, Number(w.ai_assistance_score ?? (probs[2] + 0.5 * probs[1])))),
        isHumanized,
        humanizerScore: round3(humanizerScore),
        classProbabilities: probs,
        signals: segSignals,
      };
    });

    // Aggregate top-level class probabilities weighted by segment word count
    let aggProbs = [round3(fHuman), round3(fAssisted), round3(fAI)];
    if (segments.length > 0) {
      const totalW = segments.reduce((s, seg) => s + Math.max(1, seg.wordCount), 0);
      let p0 = 0, p1 = 0, p2 = 0;
      for (const seg of segments) {
        const wt = Math.max(1, seg.wordCount) / totalW;
        p0 += seg.classProbabilities[0] * wt;
        p1 += seg.classProbabilities[1] * wt;
        p2 += seg.classProbabilities[2] * wt;
      }
      aggProbs = [round3(p0), round3(p1), round3(p2)];
    }

    const version = String(rawResp?.version || '4.1');
    const modelVersion = version.startsWith('pangram') ? version : `pangram-${version}`;
    const t1 = typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();

    const report = {
      schemaVersion: SCHEMA_VERSION,
      mode: 'pangram-api',
      modelVersion,
      textHash: meta.textHash || fnv1aHash(normalizeForHash(orig)),
      wordCount: countWords(orig),
      sentenceCount: segmentSentences(orig).length,
      aiProbability,
      fractionAI: round3(fAI),
      fractionAIAssisted: round3(fAssisted),
      fractionHuman: round3(fHuman),
      classProbabilities: aggProbs,
      verdict,
      confidence: segments.some((s) => s.confidence === 'High') ? 'High' : 'Medium',
      headline: rawResp?.headline ? `${rawResp.headline} (${aiProbability}%)` : makeHeadline(verdict, aiProbability),
      summary: String(rawResp?.prediction || `Pangram ${version} classified this text as ${verdict} (${aiProbability}%).`),
      segments,
      forensicSignals: topSignals.slice(0, 12),
      metrics: {
        sentenceLengthMean: 0,
        sentenceLengthStd: 0,
        burstinessCV: null,
        adjacentDeltaRatio: null,
        excessLexiconPer100W: 0,
        emDashPer100W: 0,
        formalTransitionRatio: 0,
        humanSpecificityScore: 0,
      },
      guardrailsTriggered: [],
      dashboardLink: typeof rawResp?.dashboard_link === 'string' && /^https:\/\//i.test(rawResp.dashboard_link)
        ? rawResp.dashboard_link
        : null,
      cached: Boolean(meta.cached),
      evalMs: Math.max(0.1, Number((t1 - t0).toFixed(2))),
      fallbackReason: null,
    };

    report.aiUnderlines = buildAIUnderlinesFromReport(report);
    return report;
  }

  // ==========================================================================
  // 6. Pangram 4.1 Live Async Client, Chunking, Token Bucket & Circuit Breaker
  // ==========================================================================

  function sliceIntoPangramChunks(text, maxWords = 900, mergeTailMax = 1000, minWords = MIN_PANGRAM_WORDS) {
    const raw = String(text || '');
    const totalW = countWords(raw);
    if (totalW < minWords) return [];
    if (totalW <= mergeTailMax) {
      return [{ start: 0, end: raw.length, text: raw, wordCount: totalW }];
    }

    const sents = segmentSentences(raw);
    const chunks = [];
    let curStart = sents[0].start;
    let curEnd = sents[0].end;
    let curWords = 0;

    for (let i = 0; i < sents.length; i++) {
      const s = sents[i];
      const sw = countWords(s.text);
      if (curWords > 0 && curWords + sw > maxWords) {
        // Check if remaining words from here fit within mergeTailMax
        let remainingWords = 0;
        for (let j = i; j < sents.length; j++) remainingWords += countWords(sents[j].text);
        if (curWords + remainingWords <= mergeTailMax) {
          curEnd = sents[sents.length - 1].end;
          curWords += remainingWords;
          break;
        }
        chunks.push({ start: curStart, end: curEnd, text: raw.slice(curStart, curEnd), wordCount: curWords });
        curStart = s.start;
        curEnd = s.end;
        curWords = sw;
      } else {
        curEnd = s.end;
        curWords += sw;
      }
    }
    if (curWords >= minWords) {
      chunks.push({ start: curStart, end: curEnd, text: raw.slice(curStart, curEnd), wordCount: curWords });
    }
    return chunks;
  }

  const circuitState = {
    invalidKey: false,
    creditsExhaustedUntil: 0,
    consecutiveFailures: 0,
    cooldownUntil: 0,
    qpsLimit: 2.5,
    tokens: 2.5,
    lastRefillMs: Date.now(),
    fallbackModelUntil: 0,
  };

  function getCircuitBreakerState() {
    const now = Date.now();
    return {
      invalidKey: circuitState.invalidKey,
      creditsExhausted: now < circuitState.creditsExhaustedUntil,
      creditsExhaustedUntil: circuitState.creditsExhaustedUntil,
      inCooldown: now < circuitState.cooldownUntil,
      cooldownUntil: circuitState.cooldownUntil,
      consecutiveFailures: circuitState.consecutiveFailures,
      qpsLimit: circuitState.qpsLimit,
      useDefaultModel: now < circuitState.fallbackModelUntil,
    };
  }

  function resetCircuitBreaker() {
    circuitState.invalidKey = false;
    circuitState.creditsExhaustedUntil = 0;
    circuitState.consecutiveFailures = 0;
    circuitState.cooldownUntil = 0;
    circuitState.fallbackModelUntil = 0;
  }

  function sleepMs(ms) {
    return new Promise((resolve) => setTimeout(resolve, Math.max(0, ms)));
  }

  async function acquireQpsSlot(skipWait = false) {
    if (skipWait) return;
    const rate = Math.min(3, Math.max(0.5, circuitState.qpsLimit || 2.5));
    const now = Date.now();
    const elapsedSec = (now - circuitState.lastRefillMs) / 1000;
    circuitState.tokens = Math.min(rate, circuitState.tokens + elapsedSec * rate);
    circuitState.lastRefillMs = now;
    if (circuitState.tokens >= 1) {
      circuitState.tokens -= 1;
      return;
    }
    const waitMs = Math.ceil(((1 - circuitState.tokens) / rate) * 1000);
    await sleepMs(Math.min(1200, waitMs));
    circuitState.tokens = 0;
    circuitState.lastRefillMs = Date.now();
  }

  function shouldTriggerPangram(localReport, settings = {}, opts = {}) {
    const apiKey = String(settings?.apiKeys?.pangram || opts.apiKey || '').trim();
    if (!apiKey) return { trigger: false, reason: 'NO_API_KEY' };
    if (circuitState.invalidKey) return { trigger: false, reason: 'KEY_INVALID' };
    if (Date.now() < circuitState.creditsExhaustedUntil) return { trigger: false, reason: 'CREDITS_EXHAUSTED' };
    if (Date.now() < circuitState.cooldownUntil) return { trigger: false, reason: 'CIRCUIT_COOLDOWN' };
    if (!localReport || localReport.wordCount < MIN_PANGRAM_WORDS) {
      return { trigger: false, reason: 'BELOW_50_WORD_FLOOR' };
    }
    if (opts.forceLive) return { trigger: true, reason: 'USER_ON_DEMAND' };
    const mode = settings?.pangramTriggerMode || 'on-demand-plus-suspect';
    if (mode === 'always') return { trigger: true, reason: 'ALWAYS_MODE' };
    if (mode === 'on-demand-plus-suspect' && settings?.pangramAutoVerifySuspects === true) {
      if (localReport.aiProbability !== null && localReport.aiProbability >= 35) {
        return { trigger: true, reason: 'SUSPECT_LOCAL_SCORE' };
      }
    }
    return { trigger: false, reason: 'ON_DEMAND_ONLY' };
  }

  async function pangramFetchJson(url, opts = {}) {
    const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!fetchImpl) throw new Error('FETCH_UNAVAILABLE');
    const apiKey = String(opts.apiKey || '').trim();
    if (!apiKey) {
      const err = new Error('MISSING_PANGRAM_API_KEY');
      err.status = 401;
      throw err;
    }

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = controller && opts.timeoutMs
      ? setTimeout(() => controller.abort(), opts.timeoutMs)
      : null;

    try {
      const headers = {
        'x-api-key': apiKey,
        ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
        ...(opts.noStore ? { 'Cache-Control': 'no-store' } : {}),
      };
      const res = await fetchImpl(url, {
        method: opts.method || 'GET',
        headers,
        body: opts.body ? JSON.stringify(opts.body) : undefined,
        signal: controller ? controller.signal : undefined,
      });

      let data = null;
      try {
        data = await res.json();
      } catch {
        data = null;
      }

      if (!res.ok) {
        const err = new Error(data?.detail || data?.error || `HTTP_${res.status}`);
        err.status = res.status;
        err.retryAfter = res.headers && typeof res.headers.get === 'function'
          ? res.headers.get('Retry-After')
          : null;
        err.body = data;
        throw err;
      }
      return data;
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
    }
  }

  async function fetchPangramModels(apiKey, opts = {}) {
    const base = String(opts.baseUrl || PANGRAM_BASE_URL).replace(/\/+$/, '');
    const data = await pangramFetchJson(`${base}/models`, {
      apiKey,
      fetchImpl: opts.fetchImpl,
      timeoutMs: opts.timeoutMs || 6000,
      noStore: true,
    });
    return Array.isArray(data?.models) ? data.models : ['default'];
  }

  async function fetchPangramBalance(apiKey, opts = {}) {
    const base = String(opts.baseUrl || PANGRAM_BASE_URL).replace(/\/+$/, '');
    return pangramFetchJson(`${base}/balance`, {
      apiKey,
      fetchImpl: opts.fetchImpl,
      timeoutMs: opts.timeoutMs || 6000,
      noStore: true,
    });
  }

  async function fetchPangramUsage(apiKey, monthStr, opts = {}) {
    const base = String(opts.baseUrl || PANGRAM_BASE_URL).replace(/\/+$/, '');
    const month = monthStr || new Date().toISOString().slice(0, 7);
    return pangramFetchJson(`${base}/usage?month=${encodeURIComponent(month)}`, {
      apiKey,
      fetchImpl: opts.fetchImpl,
      timeoutMs: opts.timeoutMs || 6000,
      noStore: true,
    });
  }

  async function fetchPangramLimits(apiKey, opts = {}) {
    const base = String(opts.baseUrl || PANGRAM_BASE_URL).replace(/\/+$/, '');
    const data = await pangramFetchJson(`${base}/limits`, {
      apiKey,
      fetchImpl: opts.fetchImpl,
      timeoutMs: opts.timeoutMs || 6000,
      noStore: true,
    });
    if (typeof data?.qps_limit === 'number' && data.qps_limit > 0) {
      circuitState.qpsLimit = data.qps_limit;
    }
    return data;
  }

  async function scanWithPangram(text, options = {}) {
    const t0 = typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
    const raw = String(text || '');
    const textHash = options.textHash || await sha256Hex(raw);
    const apiKey = String(options.apiKey || '').trim();
    const base = String(options.baseUrl || PANGRAM_BASE_URL).replace(/\/+$/, '');
    const initialModel = Date.now() < circuitState.fallbackModelUntil
      ? 'default'
      : String(options.model || 'pangram-4');

    const fallback = (reason) => detectAILocal(raw, {
      textHash,
      _fallbackMode: true,
      fallbackReason: reason,
    });

    if (!apiKey) return fallback('NO_API_KEY');
    if (countWords(raw) < MIN_PANGRAM_WORDS) return fallback('BELOW_50_WORD_FLOOR');
    if (circuitState.invalidKey) return fallback('HTTP_401_KEY_INVALID');
    if (Date.now() < circuitState.creditsExhaustedUntil) return fallback('HTTP_402_INSUFFICIENT_CREDITS');
    if (Date.now() < circuitState.cooldownUntil) return fallback('CIRCUIT_BREAKER_OPEN');

    const isLegacyV3 = /\/v3$/i.test(base);
    const submitUrl = isLegacyV3 ? base : `${base}/task`;
    const pollSchedule = Array.isArray(options.pollScheduleMs) ? options.pollScheduleMs : DEFAULT_POLL_SCHEDULE_MS;
    const pollTimeoutMs = options.pollTimeoutMs || DEFAULT_POLL_TIMEOUT_MS;
    const skipWait = Boolean(options.skipWait);

    const attemptSubmit = async (modelSelector, retryCount = 0) => {
      await acquireQpsSlot(skipWait);
      try {
        return await pangramFetchJson(submitUrl, {
          method: 'POST',
          apiKey,
          fetchImpl: options.fetchImpl,
          timeoutMs: options.requestTimeoutMs || 8000,
          body: {
            text: raw,
            model: modelSelector,
            public_dashboard_link: Boolean(options.publicDashboardLink),
          },
        });
      } catch (err) {
        const status = err.status || 0;
        if (status === 401) {
          circuitState.invalidKey = true;
          throw Object.assign(err, { fallbackCode: 'HTTP_401_UNAUTHORIZED' });
        }
        if (status === 402) {
          circuitState.creditsExhaustedUntil = Date.now() + 30 * 60 * 1000;
          throw Object.assign(err, { fallbackCode: 'HTTP_402_INSUFFICIENT_CREDITS' });
        }
        if ((status === 403 || status === 422) && modelSelector !== 'default') {
          circuitState.fallbackModelUntil = Date.now() + 24 * 60 * 60 * 1000;
          return attemptSubmit('default', retryCount);
        }
        if (status === 429 && retryCount < 2) {
          const retrySec = Number(err.retryAfter);
          const delayMs = Number.isFinite(retrySec) && retrySec > 0
            ? Math.min(5000, retrySec * 1000)
            : 1000 * Math.pow(2, retryCount);
          if (!skipWait) await sleepMs(delayMs);
          return attemptSubmit(modelSelector, retryCount + 1);
        }
        if (status === 503 && retryCount < 1) {
          if (!skipWait) await sleepMs(1500);
          return attemptSubmit(modelSelector, retryCount + 1);
        }
        throw err;
      }
    };

    try {
      const submitted = await attemptSubmit(initialModel, 0);

      // Legacy synchronous adapter (or custom proxy returning immediate windows/prediction_short)
      if (submitted && (submitted.prediction_short || Array.isArray(submitted.windows))) {
        circuitState.consecutiveFailures = 0;
        return normalizePangramResponse(submitted, raw, { t0, textHash });
      }

      const taskId = submitted?.task_id;
      if (!taskId) {
        throw new Error('PANGRAM_MISSING_TASK_ID');
      }

      const deadline = Date.now() + pollTimeoutMs;
      for (let i = 0; i < pollSchedule.length; i++) {
        if (Date.now() > deadline) break;
        const baseDelay = pollSchedule[i];
        const jitter = skipWait ? 0 : Math.round(baseDelay * (0.85 + Math.random() * 0.3));
        if (jitter > 0) await sleepMs(jitter);

        const polled = await pangramFetchJson(`${base}/task/${encodeURIComponent(taskId)}`, {
          method: 'GET',
          apiKey,
          fetchImpl: options.fetchImpl,
          timeoutMs: options.requestTimeoutMs || 8000,
        });

        const stage = String(polled?.stage || '');
        if (stage === 'STAGE_SUCCESS' || polled?.prediction_short || Array.isArray(polled?.windows)) {
          circuitState.consecutiveFailures = 0;
          return normalizePangramResponse(polled, raw, { t0, textHash });
        }
        if (stage === 'STAGE_FAILED') {
          return fallback(`PANGRAM_STAGE_FAILED:${polled?.headline || 'unknown'}`);
        }
      }

      throw new Error('PANGRAM_POLL_TIMEOUT');
    } catch (err) {
      const code = err.fallbackCode || (err.status ? `HTTP_${err.status}` : err.message || 'NETWORK_ERROR');
      if (err.status !== 401 && err.status !== 402) {
        circuitState.consecutiveFailures++;
        if (circuitState.consecutiveFailures >= 3) {
          circuitState.cooldownUntil = Date.now() + 2 * 60 * 1000;
        }
      }
      return fallback(code);
    }
  }

  async function scanBulkWithPangram(items, options = {}) {
    const list = Array.isArray(items) ? items : [];
    const apiKey = String(options.apiKey || '').trim();
    const base = String(options.baseUrl || PANGRAM_BASE_URL).replace(/\/+$/, '');
    const results = {};

    const fallbackAll = (reason) => {
      for (const item of list) {
        results[item.id] = detectAILocal(item.text, {
          textHash: item.id,
          _fallbackMode: true,
          fallbackReason: reason,
        });
      }
      return results;
    };

    if (!apiKey) return fallbackAll('NO_API_KEY');
    if (circuitState.invalidKey) return fallbackAll('HTTP_401_KEY_INVALID');
    if (Date.now() < circuitState.creditsExhaustedUntil) return fallbackAll('HTTP_402_INSUFFICIENT_CREDITS');
    if (Date.now() < circuitState.cooldownUntil) return fallbackAll('CIRCUIT_BREAKER_OPEN');

    const eligible = list.filter((it) => countWords(it.text) >= MIN_PANGRAM_WORDS);
    for (const it of list) {
      if (countWords(it.text) < MIN_PANGRAM_WORDS) {
        results[it.id] = detectAILocal(it.text, { textHash: it.id });
      }
    }
    if (eligible.length === 0) return results;

    try {
      const model = Date.now() < circuitState.fallbackModelUntil ? 'default' : String(options.model || 'pangram-4');
      const submitted = await pangramFetchJson(`${base}/bulk`, {
        method: 'POST',
        apiKey,
        fetchImpl: options.fetchImpl,
        timeoutMs: options.requestTimeoutMs || 10000,
        body: {
          items: eligible.map((it) => ({ id: String(it.id), text: String(it.text) })),
          model,
        },
      });

      const bulkId = submitted?.bulk_id;
      if (!bulkId) return fallbackAll('PANGRAM_MISSING_BULK_ID');

      const pollSchedule = Array.isArray(options.pollScheduleMs) ? options.pollScheduleMs : DEFAULT_POLL_SCHEDULE_MS;
      const skipWait = Boolean(options.skipWait);
      let status = 'pending';
      for (let i = 0; i < pollSchedule.length; i++) {
        if (!skipWait) await sleepMs(pollSchedule[i]);
        const st = await pangramFetchJson(`${base}/bulk/${encodeURIComponent(bulkId)}`, {
          apiKey,
          fetchImpl: options.fetchImpl,
          timeoutMs: 8000,
        });
        status = String(st?.status || '');
        if (status === 'succeeded' || status === 'partial' || status === 'failed') break;
      }

      if (status !== 'succeeded' && status !== 'partial') {
        return fallbackAll(`PANGRAM_BULK_${status.toUpperCase() || 'TIMEOUT'}`);
      }

      const resData = await pangramFetchJson(
        `${base}/bulk/${encodeURIComponent(bulkId)}/results?offset=0&limit=100`,
        { apiKey, fetchImpl: options.fetchImpl, timeoutMs: 10000 }
      );
      const byId = new Map(eligible.map((it) => [String(it.id), it.text]));
      const outItems = Array.isArray(resData?.results) ? resData.results : (Array.isArray(resData?.items) ? resData.items : []);
      for (const row of outItems) {
        const id = String(row?.id || '');
        if (!byId.has(id)) continue;
        const payload = row.result || row;
        if (payload && (payload.stage === 'STAGE_SUCCESS' || payload.prediction_short || Array.isArray(payload.windows))) {
          results[id] = normalizePangramResponse(payload, byId.get(id), { textHash: id });
        } else {
          results[id] = detectAILocal(byId.get(id), { textHash: id, _fallbackMode: true, fallbackReason: 'BULK_ITEM_FAILED' });
        }
      }
      for (const it of eligible) {
        if (!results[it.id]) {
          results[it.id] = detectAILocal(it.text, { textHash: it.id, _fallbackMode: true, fallbackReason: 'BULK_ITEM_MISSING' });
        }
      }
      return results;
    } catch (err) {
      if (err.status === 401) circuitState.invalidKey = true;
      if (err.status === 402) circuitState.creditsExhaustedUntil = Date.now() + 30 * 60 * 1000;
      return fallbackAll(err.status ? `HTTP_${err.status}` : err.message || 'BULK_ERROR');
    }
  }

  // ==========================================================================
  // 7. Frozen Public Export Surface (Global + CommonJS)
  // ==========================================================================

  const api = Object.freeze({
    SCHEMA_VERSION,
    LOCAL_MODEL_VERSION,
    PANGRAM_BASE_URL,
    MIN_LOCAL_WORDS,
    MIN_PANGRAM_WORDS,
    // Hashing & text utilities
    normalizeForHash,
    fnv1aHash,
    sha256Hex,
    buildAICacheKey,
    countWords,
    segmentSentences,
    computePosteriorProbabilities,
    // Local Forensic AI Detector (Mode B)
    detectAILocal,
    analyzeAI: detectAILocal,
    buildAIUnderlinesFromReport,
    // Pangram 4.1 Live API & Offset Re-Alignment (Mode A)
    sliceIntoPangramChunks,
    realignWindowOffsets,
    alignWindowsToText: realignWindowOffsets,
    normalizePangramResponse,
    shouldTriggerPangram,
    fetchPangramModels,
    fetchPangramBalance,
    fetchPangramUsage,
    fetchPangramLimits,
    scanWithPangram,
    scanBulkWithPangram,
    getCircuitBreakerState,
    resetCircuitBreaker,
  });

  if (root && typeof root === 'object') {
    root.FreedomLabsAI = api;
  }
  if (typeof module === 'object' && module && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof self !== 'undefined' ? self : this));

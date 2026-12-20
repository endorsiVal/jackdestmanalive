/**
 * Freedom AI v4 — SOTA Hierarchical Context Management, Prefix-Cache Optimization
 * & Local Inference Server Auto-Discovery (`js/context-engine.js`).
 *
 * Pure zero-dependency ES module (Node 22+ & modern browser ESM compatible).
 * Designed to be lazy-loaded on demand so initial cold page load incurs 0 extra bytes.
 *
 * Capabilities:
 *   1. `estimateTokens(text)` — Fast O(N) BPE-calibrated estimator (~3.7 chars/token
 *      for prose, ~3.1 chars/token for code/JSON, CJK & surrogate aware).
 *   2. `computePrefixFingerprint(str)` — Standard 64-bit FNV-1a UTF-8 hex hash for
 *      deterministic KV/prompt-cache stability tracking across turns.
 *   3. `compressConversationContext(...)` — Hierarchical multi-pass compressor:
 *      - Keeps `systemPrompt` + `memoryBlock` in a 100% deterministic stable prefix.
 *      - Keeps the most recent `keepRecent` turns verbatim.
 *      - Deduplicates repeated file dumps & workspace snapshots across older turns.
 *      - Distills verbose older turns & oversized tool outputs (> 320 tokens) into
 *        high-signal dense episodic anchors preserving filenames, test pass/fail stats,
 *        key decisions, symbols, and exact numbers.
 *      - Enforces `budgetTokens` cleanly via progressive pressure levels & rollup.
 *   4. `detectLocalInferenceServers(...)` — Parallel AbortController-bounded probe of
 *      Ollama, LM Studio, llama.cpp, and vLLM on localhost; never throws.
 */

const FNV64_OFFSET_BASIS = 0xcbf29ce484222325n;
const FNV64_PRIME = 0x00000100000001b3n;
const FNV64_MASK = 0xffffffffffffffffn;

const PROSE_CHARS_PER_TOKEN = 3.7;
const CODE_CHARS_PER_TOKEN = 3.1;
const MESSAGE_FRAMING_TOKENS = 4;
const OVERSIZED_TURN_TOKENS = 320;
const MIN_DEDUP_BLOCK_CHARS = 160;
const NEAR_DUP_LINE_OVERLAP = 0.65;

const UTF8_ENCODER = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null;

export const LOCAL_INFERENCE_SERVERS = Object.freeze([
  Object.freeze({
    id: 'ollama',
    name: 'Ollama',
    baseUrl: 'http://localhost:11434/v1',
    modelsUrl: 'http://localhost:11434/v1/models',
  }),
  Object.freeze({
    id: 'lm-studio',
    name: 'LM Studio',
    baseUrl: 'http://localhost:1234/v1',
    modelsUrl: 'http://localhost:1234/v1/models',
  }),
  Object.freeze({
    id: 'llama-cpp',
    name: 'llama.cpp',
    baseUrl: 'http://localhost:8080/v1',
    modelsUrl: 'http://localhost:8080/v1/models',
  }),
  Object.freeze({
    id: 'vllm',
    name: 'vLLM',
    baseUrl: 'http://localhost:8000/v1',
    modelsUrl: 'http://localhost:8000/v1/models',
  }),
]);

/* -------------------------------------------------------------------------- */
/* 1. BPE-Calibrated Fast Token Estimator                                     */
/* -------------------------------------------------------------------------- */

function isCodeStructuralChar(code) {
  // Structural code/JSON tokens: { } [ ] ( ) ; : = < > / \ | & ^ ~ ` $ @ # + * % " _
  return (
    code === 123 || // {
    code === 125 || // }
    code === 91 || // [
    code === 93 || // ]
    code === 40 || // (
    code === 41 || // )
    code === 59 || // ;
    code === 58 || // :
    code === 61 || // =
    code === 60 || // <
    code === 62 || // >
    code === 47 || // /
    code === 92 || // \
    code === 124 || // |
    code === 38 || // &
    code === 94 || // ^
    code === 126 || // ~
    code === 96 || // `
    code === 36 || // $
    code === 64 || // @
    code === 35 || // #
    code === 43 || // +
    code === 42 || // *
    code === 37 || // %
    code === 34 || // "
    code === 95 // _
  );
}

/**
 * Fast O(N) BPE-calibrated token count estimator.
 * - Calibrated to ~3.7 chars/token for natural prose and ~3.1 chars/token for code/JSON.
 * - Handles CJK, non-ASCII, and astral surrogate pairs cleanly.
 * - Returns exact `0` for empty strings and non-string inputs.
 *
 * @param {string} text
 * @returns {number}
 */
export function estimateTokens(text) {
  if (typeof text !== 'string' || text.length === 0) return 0;

  const len = text.length;
  let asciiCount = 0;
  let codeSymbols = 0;
  let newlineCount = 0;
  let nonAsciiTokens = 0;

  for (let i = 0; i < len; i += 1) {
    const code = text.charCodeAt(i);
    if (code <= 0x7f) {
      asciiCount += 1;
      if (code === 10) {
        newlineCount += 1;
      } else if (isCodeStructuralChar(code)) {
        codeSymbols += 1;
      }
    } else if (code >= 0xd800 && code <= 0xdfff) {
      // Surrogate pair (emoji/astral symbol): ~1 token per UTF-16 code unit (~2 tokens/emoji)
      nonAsciiTokens += 1.0;
    } else if (
      (code >= 0x2e80 && code <= 0x9fff) ||
      (code >= 0xac00 && code <= 0xd7af) ||
      (code >= 0xf900 && code <= 0xfaff)
    ) {
      // CJK ideographs, Kana, Hangul
      nonAsciiTokens += 1.15;
    } else if (code <= 0x024f) {
      // Latin extended / accented characters
      nonAsciiTokens += 0.45;
    } else {
      nonAsciiTokens += 0.75;
    }
  }

  let asciiTokens = 0;
  if (asciiCount > 0) {
    const structuralDensity = (codeSymbols + newlineCount * 0.5) / asciiCount;
    // Smoothly blend from prose (3.7 chars/tok at <=2% structural density)
    // to code/JSON (3.1 chars/tok at >=9% structural density).
    const codeFactor = Math.max(0, Math.min(1, (structuralDensity - 0.02) / 0.07));
    const charsPerToken =
      PROSE_CHARS_PER_TOKEN - codeFactor * (PROSE_CHARS_PER_TOKEN - CODE_CHARS_PER_TOKEN);
    asciiTokens = asciiCount / charsPerToken;
  }

  return Math.max(1, Math.ceil(asciiTokens + nonAsciiTokens));
}

/* -------------------------------------------------------------------------- */
/* 2. Deterministic FNV-1a 64-Bit Prefix Fingerprint                          */
/* -------------------------------------------------------------------------- */

function stringToUtf8Bytes(str) {
  if (UTF8_ENCODER) return UTF8_ENCODER.encode(str);
  const bytes = [];
  for (let i = 0; i < str.length; i += 1) {
    let cp = str.charCodeAt(i);
    if (cp >= 0xd800 && cp <= 0xdbff && i + 1 < str.length) {
      const next = str.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        cp = ((cp - 0xd800) << 10) + (next - 0xdc00) + 0x10000;
        i += 1;
      }
    }
    if (cp <= 0x7f) {
      bytes.push(cp);
    } else if (cp <= 0x7ff) {
      bytes.push(0xc0 | (cp >> 6), 0x80 | (cp & 0x3f));
    } else if (cp <= 0xffff) {
      bytes.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
    } else {
      bytes.push(
        0xf0 | (cp >> 18),
        0x80 | ((cp >> 12) & 0x3f),
        0x80 | ((cp >> 6) & 0x3f),
        0x80 | (cp & 0x3f)
      );
    }
  }
  return bytes;
}

/**
 * Computes a fast, deterministic 64-bit FNV-1a lowercase hex fingerprint (16 hex chars)
 * over UTF-8 bytes so prompt-cache prefix stability across turns is measurable.
 *
 * @param {string} str
 * @returns {string}
 */
export function computePrefixFingerprint(str) {
  const input = str === null || str === undefined ? '' : String(str);
  const bytes = stringToUtf8Bytes(input);
  let hash = FNV64_OFFSET_BASIS;
  for (let i = 0; i < bytes.length; i += 1) {
    hash ^= BigInt(bytes[i]);
    hash = (hash * FNV64_PRIME) & FNV64_MASK;
  }
  return hash.toString(16).padStart(16, '0');
}

/* -------------------------------------------------------------------------- */
/* 3. Hierarchical Context Compression & Prefix-Cache Optimization            */
/* -------------------------------------------------------------------------- */

const FILE_PATH_RE =
  /(?:^|[\s`"'(,=:\[])([a-zA-Z0-9_@.-]+(?:\/[a-zA-Z0-9_@.-]+)*\.(?:js|mjs|cjs|ts|tsx|jsx|json|html|css|scss|py|rs|go|java|c|cpp|h|hpp|wgsl|wasm|md|yml|yaml|toml|sql|sh|csv|eml|txt))\b/g;

const TEST_OR_ERROR_LINE_RE =
  /\b(?:\d+\s*(?:\/|\s+of\s+)\s*\d+\s*(?:tests?|specs?|checks?|assertions?|passed|failed)?|(?:pass|passed|fail|failed|passing|failing|ok|error|exception|assert|assertionerror|typeerror|syntaxerror|referenceerror|rangeerror|exit\s+code\s+\d+|coverage|tests?:\s*\d+|specs?:\s*\d+))\b|[✓✗✔✖✅❌]/i;

const DECISION_OR_SIGNAL_RE =
  /\b(?:decided|decision|chose|switched|root\s+cause|fixed|patched|implemented|created|added|removed|deleted|refactored|verified|confirmed|resolved|migrated|upgraded|blocked|regression|constraint|requirement|invariant|must\s+not|never|always|because|instead\s+of|trade[- ]?off|budget|latency|throughput|compression|deduped|superseded)\b/i;

const EXACT_NUMBER_RE =
  /(?:\b\d+(?:\.\d+)?\s*(?:ms|s|sec|kb|mb|gb|%|x|×|tokens?|tok\/s|tps|lines?|bytes?|px|hz)\b|\b\d+\/\d+\b|\$\d[\d,.]*\b|\bHTTP\s*[1-5]\d{2}\b)/i;

const SYMBOL_DEF_RE =
  /\b(?:export\s+(?:default\s+)?(?:async\s+)?(?:function|class|const)|async\s+function|function|class|def|fn|struct|interface)\s+([A-Za-z_$][A-Za-z0-9_$]{2,40})\b/g;

const BOILERPLATE_LINE_RE =
  /^(?:sure[!.,]?|certainly[!.,]?|of\s+course[!.,]?|great[!.,]?|happy\s+to\s+help[!.,]?|let\s+me\s+(?:check|take\s+a\s+look|inspect|help|show)|here\s+(?:is|are)\s+the\s+(?:full|complete|updated|entire)\s+(?:file|code|output|contents?)|below\s+is\s+the\s+(?:full|complete)|hope\s+this\s+helps|let\s+me\s+know\s+if\s+you\s+(?:need|want|have))\b/i;

const FENCED_BLOCK_RE = /```([a-zA-Z0-9_+-]*)[ \t]*\n([\s\S]*?)```/g;

const UNFENCED_FILE_HEADER_RE =
  /(?:^|\n)(?:={3,}\s*(?:File:\s*)?|-{3,}\s*(?:File:\s*)?|\[Attached\s+file:\s*|File:\s*|Read\s+|Path:\s*)([a-zA-Z0-9_@.-]+(?:\/[a-zA-Z0-9_@.-]+)*\.[a-zA-Z0-9]{1,8})(?:\s*(?:={3,}|-{3,}|\]|\([^)]*\))?)[ \t]*:?\s*\n/i;

function round3(n) {
  return Math.round((Number(n) + Number.EPSILON) * 1000) / 1000;
}

function round2(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

function normalizeNewlines(str) {
  return typeof str === 'string' ? str.replace(/\r\n?/g, '\n') : '';
}

function buildStableSystemPrefix(systemPrompt, memoryBlock) {
  const sys = normalizeNewlines(systemPrompt).trim();
  const mem = normalizeNewlines(memoryBlock).trim();
  if (sys && mem) {
    if (sys.includes(mem)) return sys;
    return `${sys}\n\n<memory_context>\n${mem}\n</memory_context>`;
  }
  return sys || mem;
}

function extractMessageText(msg) {
  if (!msg || typeof msg !== 'object') return '';
  let text = '';
  if (typeof msg.content === 'string') {
    text = msg.content;
  } else if (Array.isArray(msg.content)) {
    const parts = [];
    for (const part of msg.content) {
      if (typeof part === 'string') {
        parts.push(part);
      } else if (part && typeof part === 'object') {
        if (typeof part.text === 'string') parts.push(part.text);
        else if (typeof part.content === 'string') parts.push(part.content);
        else {
          try {
            parts.push(JSON.stringify(part));
          } catch {
            // ignore non-serializable part
          }
        }
      }
    }
    text = parts.join('\n');
  } else if (msg.content !== null && msg.content !== undefined) {
    text = String(msg.content);
  }

  if (Array.isArray(msg.attachments)) {
    for (const att of msg.attachments) {
      if (att && typeof att.text === 'string' && att.text.length > 0) {
        const label = String(att.name || 'attachment').replace(/[\r\n]+/g, ' ').trim();
        text += `${text ? '\n\n' : ''}[Attached file: ${label}]\n${att.text}`;
      }
    }
  }

  if (Array.isArray(msg.tool_calls) && msg.tool_calls.length > 0) {
    try {
      const tcStr = JSON.stringify(msg.tool_calls);
      text += `${text ? '\n' : ''}${tcStr}`;
    } catch {
      // ignore
    }
  }

  return text;
}

function estimateMessageTokens(msg) {
  const text = extractMessageText(msg);
  if (!text) return 0;
  return estimateTokens(text) + MESSAGE_FRAMING_TOKENS;
}

function cloneMessage(msg) {
  if (!msg || typeof msg !== 'object') return { role: 'user', content: '' };
  const copy = { ...msg };
  if (Array.isArray(msg.content)) {
    copy.content = msg.content.map((part) => (part && typeof part === 'object' ? { ...part } : part));
  }
  return copy;
}

function normalizeBlockForHash(block) {
  return normalizeNewlines(block)
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{2,}/g, '\n')
    .trim();
}

function extractLineSet(block) {
  const set = new Set();
  const lines = normalizeNewlines(block).split('\n');
  for (let i = 0; i < lines.length; i += 1) {
    const trimmed = lines[i].trim();
    if (trimmed.length >= 6) set.add(trimmed);
  }
  return set;
}

function computeLineContainment(olderLines, newerLines) {
  if (olderLines.size < 6 || newerLines.size < 6) return 0;
  let overlap = 0;
  for (const line of olderLines) {
    if (newerLines.has(line)) overlap += 1;
  }
  return overlap / olderLines.size;
}

function extractFilePaths(text, activeFileSet = null, maxCount = 8) {
  if (!text) return [];
  const found = [];
  const seen = new Set();
  FILE_PATH_RE.lastIndex = 0;
  let match;
  while ((match = FILE_PATH_RE.exec(text)) !== null) {
    const candidate = match[1].replace(/^\.\//, '');
    if (candidate.length < 3 || candidate.length > 140) continue;
    // Skip obvious decimals/versions like "v1.2" or "0.05"
    if (/^\d+\.\d+$/.test(candidate)) continue;
    if (!seen.has(candidate)) {
      seen.add(candidate);
      found.push(candidate);
    }
  }
  if (activeFileSet && activeFileSet.size > 0 && found.length > 1) {
    found.sort((a, b) => {
      const aAct = activeFileSet.has(a) || activeFileSet.has(getBasename(a)) ? 1 : 0;
      const bAct = activeFileSet.has(b) || activeFileSet.has(getBasename(b)) ? 1 : 0;
      return bAct - aAct;
    });
  }
  return found.slice(0, maxCount);
}

function getBasename(filePath) {
  const idx = filePath.lastIndexOf('/');
  return idx >= 0 ? filePath.slice(idx + 1) : filePath;
}

function normalizeActiveFiles(activeFiles) {
  const names = new Set();
  const contents = new Map();
  if (!activeFiles) return { names, contents };

  if (Array.isArray(activeFiles)) {
    for (const entry of activeFiles) {
      if (typeof entry === 'string' && entry.trim()) {
        const clean = entry.trim().replace(/^\.\//, '');
        names.add(clean);
        names.add(getBasename(clean));
      } else if (entry && typeof entry === 'object') {
        const rawPath = entry.path || entry.name || entry.filename;
        if (typeof rawPath === 'string' && rawPath.trim()) {
          const clean = rawPath.trim().replace(/^\.\//, '');
          names.add(clean);
          names.add(getBasename(clean));
          if (typeof entry.content === 'string' && entry.content.length >= MIN_DEDUP_BLOCK_CHARS) {
            contents.set(clean, entry.content);
          }
        }
      }
    }
  } else if (activeFiles instanceof Map) {
    for (const [k, v] of activeFiles.entries()) {
      if (typeof k === 'string' && k.trim()) {
        const clean = k.trim().replace(/^\.\//, '');
        names.add(clean);
        names.add(getBasename(clean));
        if (typeof v === 'string' && v.length >= MIN_DEDUP_BLOCK_CHARS) {
          contents.set(clean, v);
        }
      }
    }
  } else if (typeof activeFiles === 'object') {
    for (const key of Object.keys(activeFiles)) {
      const clean = key.trim().replace(/^\.\//, '');
      if (!clean) continue;
      names.add(clean);
      names.add(getBasename(clean));
      const val = activeFiles[key];
      if (typeof val === 'string' && val.length >= MIN_DEDUP_BLOCK_CHARS) {
        contents.set(clean, val);
      }
    }
  }

  return { names, contents };
}

function detectFilenameHint(precedingLine, blockBody) {
  if (precedingLine) {
    const paths = extractFilePaths(precedingLine, null, 1);
    if (paths.length > 0) return paths[0];
  }
  const firstLine = (blockBody || '').split('\n', 1)[0] || '';
  if (/^(?:\/\/|#|\/\*|<!--)/.test(firstLine.trim())) {
    const paths = extractFilePaths(firstLine, null, 1);
    if (paths.length > 0) return paths[0];
  }
  return null;
}

function isWorkspaceListingText(text) {
  if (!text || text.length < 80) return false;
  const treeLines = (text.match(/[├└│]──/g) || []).length;
  if (treeLines >= 4) return true;
  if (/\b(?:workspace\s+(?:files|snapshot|tree|listing)|list_files|directory\s+listing)\b/i.test(text)) {
    const paths = extractFilePaths(text, null, 20);
    if (paths.length >= 4) return true;
  }
  const trimmed = text.trim();
  if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
    const paths = extractFilePaths(trimmed, null, 20);
    if (paths.length >= 5) return true;
  }
  return false;
}

function isToolOutputMessage(msg, text) {
  if (!msg || typeof msg !== 'object') return false;
  const role = String(msg.role || '').toLowerCase();
  if (role === 'tool' || role === 'function' || msg.tool_call_id) return true;
  if (/^\s*(?:\[Tool(?:\s+Result|\s+Output)?|Tool\s+result|Result\s+of|<tool_result|Output:)/i.test(text)) {
    return true;
  }
  if (/^\s*\{[\s\S]*"(?:path|files|stdout|stderr|hits|output|results)"[\s\S]*\}\s*$/.test(text)) {
    return true;
  }
  return false;
}

function createDedupRegistry(activeNormalized) {
  const registry = {
    blockHashes: new Set(),
    fileSnapshots: new Map(), // canonicalPath -> { hash, lines }
    recentLineSets: [], // array of { fileHint, lines }
    seenWorkspaceListing: false,
  };

  for (const [path, content] of activeNormalized.contents.entries()) {
    const norm = normalizeBlockForHash(content);
    const hash = computePrefixFingerprint(norm);
    const lines = extractLineSet(content);
    registry.blockHashes.add(hash);
    registry.fileSnapshots.set(path, { hash, lines });
    registry.fileSnapshots.set(getBasename(path), { hash, lines });
    if (lines.size >= 6) registry.recentLineSets.push({ fileHint: path, lines });
  }

  return registry;
}

function getPrecedingContextLine(fullText, offset) {
  const start = Math.max(0, offset - 200);
  const before = fullText.slice(start, offset).trimEnd();
  if (!before) return '';
  const lines = before.split('\n');
  for (let i = lines.length - 1; i >= Math.max(0, lines.length - 2); i -= 1) {
    const trimmed = lines[i].trim();
    if (trimmed) return trimmed;
  }
  return '';
}

function recordMessageIntoDedupRegistry(text, registry) {
  if (!text) return;

  if (isWorkspaceListingText(text)) {
    registry.seenWorkspaceListing = true;
  }

  // Record fenced code blocks
  if (text.includes('```')) {
    FENCED_BLOCK_RE.lastIndex = 0;
    let m;
    while ((m = FENCED_BLOCK_RE.exec(text)) !== null) {
      const body = m[2] || '';
      if (body.length < MIN_DEDUP_BLOCK_CHARS) continue;
      const preceding = getPrecedingContextLine(text, m.index);
      const norm = normalizeBlockForHash(body);
      const hash = computePrefixFingerprint(norm);
      const lines = extractLineSet(body);
      const fileHint = detectFilenameHint(preceding, body);
      registry.blockHashes.add(hash);
      if (fileHint) {
        registry.fileSnapshots.set(fileHint, { hash, lines });
        registry.fileSnapshots.set(getBasename(fileHint), { hash, lines });
      }
      if (lines.size >= 6) {
        registry.recentLineSets.push({ fileHint, lines });
      }
    }
  }

  // Record unfenced file dumps
  const unfencedMatch = UNFENCED_FILE_HEADER_RE.exec(text);
  if (unfencedMatch && text.length >= MIN_DEDUP_BLOCK_CHARS) {
    const filePath = unfencedMatch[1].replace(/^\.\//, '');
    const body = text.slice(unfencedMatch.index + unfencedMatch[0].length);
    if (body.length >= MIN_DEDUP_BLOCK_CHARS) {
      const hash = computePrefixFingerprint(normalizeBlockForHash(body));
      const lines = extractLineSet(body);
      registry.blockHashes.add(hash);
      registry.fileSnapshots.set(filePath, { hash, lines });
      registry.fileSnapshots.set(getBasename(filePath), { hash, lines });
      if (lines.size >= 6) {
        registry.recentLineSets.push({ fileHint: filePath, lines });
      }
    }
  }

  // Record JSON file dumps (e.g. read_file tool outputs)
  const trimmed = text.trim();
  if (trimmed.length >= MIN_DEDUP_BLOCK_CHARS && trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const obj = JSON.parse(trimmed);
      if (obj && typeof obj.path === 'string' && typeof obj.content === 'string' && obj.content.length >= MIN_DEDUP_BLOCK_CHARS) {
        const cleanPath = obj.path.replace(/^\.\//, '');
        const hash = computePrefixFingerprint(normalizeBlockForHash(obj.content));
        const lines = extractLineSet(obj.content);
        registry.blockHashes.add(hash);
        registry.fileSnapshots.set(cleanPath, { hash, lines });
        registry.fileSnapshots.set(getBasename(cleanPath), { hash, lines });
        if (lines.size >= 6) registry.recentLineSets.push({ fileHint: cleanPath, lines });
      }
    } catch {
      // not valid JSON
    }
  }
}

function deduplicateOlderMessageText(text, registry) {
  if (!text || text.length < 80) return { text, deduped: false };

  let result = text;
  let deduped = false;

  // 1. Deduplicate repeated workspace listings / directory snapshots
  if (isWorkspaceListingText(result)) {
    const paths = extractFilePaths(result, null, 30);
    if (registry.seenWorkspaceListing) {
      const sample = paths.slice(0, 4).join(', ');
      return {
        text: `[deduped earlier workspace snapshot (${paths.length} files${sample ? `: ${sample}` : ''}); latest snapshot retained]`,
        deduped: true,
      };
    }
    registry.seenWorkspaceListing = true;
  }

  // 2. Deduplicate JSON file read dumps
  const trimmed = result.trim();
  if (trimmed.length >= MIN_DEDUP_BLOCK_CHARS && trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const obj = JSON.parse(trimmed);
      if (obj && typeof obj.path === 'string' && typeof obj.content === 'string' && obj.content.length >= MIN_DEDUP_BLOCK_CHARS) {
        const cleanPath = obj.path.replace(/^\.\//, '');
        const hash = computePrefixFingerprint(normalizeBlockForHash(obj.content));
        const lines = extractLineSet(obj.content);
        const lineCount = obj.content.split('\n').length;
        if (
          registry.blockHashes.has(hash) ||
          registry.fileSnapshots.has(cleanPath) ||
          registry.fileSnapshots.has(getBasename(cleanPath))
        ) {
          return {
            text: `[deduped older snapshot of ${cleanPath} (${lineCount} lines); newer state retained in context]`,
            deduped: true,
          };
        }
        registry.blockHashes.add(hash);
        registry.fileSnapshots.set(cleanPath, { hash, lines });
        registry.fileSnapshots.set(getBasename(cleanPath), { hash, lines });
        if (lines.size >= 6) registry.recentLineSets.push({ fileHint: cleanPath, lines });
      }
    } catch {
      // fall through
    }
  }

  // 3. Deduplicate fenced code blocks inside older turns
  let processedFencedBlock = false;
  if (result.includes('```')) {
    const originalSnapshot = result;
    FENCED_BLOCK_RE.lastIndex = 0;
    result = result.replace(FENCED_BLOCK_RE, (fullMatch, lang, body, offset) => {
      if (!body || body.length < MIN_DEDUP_BLOCK_CHARS) return fullMatch;
      processedFencedBlock = true;
      const preceding = getPrecedingContextLine(originalSnapshot, offset);
      const norm = normalizeBlockForHash(body);
      const hash = computePrefixFingerprint(norm);
      const lines = extractLineSet(body);
      const lineCount = body.split('\n').length;
      const fileHint = detectFilenameHint(preceding, body);

      if (registry.blockHashes.has(hash)) {
        deduped = true;
        const label = fileHint ? `${fileHint}` : `${lang || 'code'} block`;
        return `[deduped identical ${label} (${lineCount} lines); retained in newer turn]`;
      }

      if (
        fileHint &&
        (registry.fileSnapshots.has(fileHint) || registry.fileSnapshots.has(getBasename(fileHint)))
      ) {
        deduped = true;
        return `[deduped superseded snapshot of ${fileHint} (${lineCount} lines); newer version in context]`;
      }

      for (let i = 0; i < registry.recentLineSets.length; i += 1) {
        const ref = registry.recentLineSets[i];
        if (computeLineContainment(lines, ref.lines) >= NEAR_DUP_LINE_OVERLAP) {
          deduped = true;
          const label = fileHint || ref.fileHint || `${lang || 'code'} block`;
          return `[deduped near-identical ${label} (${lineCount} lines); newer version in context]`;
        }
      }

      registry.blockHashes.add(hash);
      if (fileHint) {
        registry.fileSnapshots.set(fileHint, { hash, lines });
        registry.fileSnapshots.set(getBasename(fileHint), { hash, lines });
      }
      if (lines.size >= 6) {
        registry.recentLineSets.push({ fileHint, lines });
      }
      return fullMatch;
    });
  }

  // 4. Deduplicate unfenced file dumps (only when Step 3 did not already handle a fenced block in this turn)
  const unfencedMatch = !processedFencedBlock ? UNFENCED_FILE_HEADER_RE.exec(result) : null;
  if (unfencedMatch && result.length >= MIN_DEDUP_BLOCK_CHARS) {
    const filePath = unfencedMatch[1].replace(/^\.\//, '');
    const bodyStart = unfencedMatch.index + unfencedMatch[0].length;
    const body = result.slice(bodyStart);
    if (body.length >= MIN_DEDUP_BLOCK_CHARS) {
      const hash = computePrefixFingerprint(normalizeBlockForHash(body));
      const lines = extractLineSet(body);
      const lineCount = body.split('\n').length;
      const isDup =
        registry.blockHashes.has(hash) ||
        registry.fileSnapshots.has(filePath) ||
        registry.fileSnapshots.has(getBasename(filePath)) ||
        registry.recentLineSets.some((ref) => computeLineContainment(lines, ref.lines) >= NEAR_DUP_LINE_OVERLAP);

      if (isDup) {
        deduped = true;
        const head = result.slice(0, unfencedMatch.index).trim();
        const marker = `[deduped earlier snapshot of ${filePath} (${lineCount} lines); newer state in context]`;
        result = head ? `${head}\n${marker}` : marker;
      } else {
        registry.blockHashes.add(hash);
        registry.fileSnapshots.set(filePath, { hash, lines });
        registry.fileSnapshots.set(getBasename(filePath), { hash, lines });
        if (lines.size >= 6) registry.recentLineSets.push({ fileHint: filePath, lines });
      }
    }
  }

  return { text: result, deduped };
}

function truncateClean(str, maxChars) {
  if (!str || str.length <= maxChars) return str || '';
  if (maxChars <= 3) return str.slice(0, maxChars);
  let cut = str.slice(0, maxChars - 1);
  const lastSpace = cut.lastIndexOf(' ');
  if (lastSpace > maxChars * 0.6) cut = cut.slice(0, lastSpace);
  return `${cut.trimEnd()}…`;
}

function extractSymbols(text, maxCount = 5) {
  const symbols = [];
  const seen = new Set();
  SYMBOL_DEF_RE.lastIndex = 0;
  let m;
  while ((m = SYMBOL_DEF_RE.exec(text)) !== null) {
    const sym = m[1];
    if (!seen.has(sym)) {
      seen.add(sym);
      symbols.push(sym);
      if (symbols.length >= maxCount) break;
    }
  }
  return symbols;
}

const LEADING_PLEASANTRY_RE =
  /^(?:(?:sure|certainly|of\s+course|great|absolutely|happy\s+to\s+help)[!.,:]?\s+)+/i;

const DEBUG_TRACE_LINE_RE = /^(?:\[(?:debug|trace|verbose)\]|debug:|trace:)/i;

function scoreTestOrErrorLine(line) {
  if (DEBUG_TRACE_LINE_RE.test(line)) return 1;
  let score = 2;
  if (
    /\b(?:FAIL|FAILED|FAILURE|ERROR|EXCEPTION|AssertionError|TypeError|SyntaxError|ReferenceError|RangeError|exit\s+code\s+[1-9]\d*)\b|[✗✖❌]/i.test(
      line
    )
  ) {
    score += 10;
  }
  if (
    /\b\d+\s*(?:\/|\s+of\s+)\s*\d+\b|\b(?:summary:|passed|failed|pass\s+rate|coverage)\b/i.test(line)
  ) {
    score += 8;
  }
  if (/\b(?:PASS|PASSED)\b|[✓✔✅]/.test(line)) {
    score += 5;
  }
  return score;
}

function distillMessageToEpisodicAnchor(msg, text, { turnIndex, activeFileSet, maxAnchorTokens = 95 }) {
  const role = String(msg.role || 'user').toLowerCase();
  const isTool = isToolOutputMessage(msg, text);
  const origTokens = estimateTokens(text);

  // Extract filenames & symbols from full text before stripping large code interiors.
  const files = extractFilePaths(text, activeFileSet, 6);
  const symbols = extractSymbols(text, 5);

  const withoutBigFences = normalizeNewlines(text).replace(
    /```[a-zA-Z0-9_+-]*\n([\s\S]*?)```/g,
    (full, inner) => (inner.length > 220 ? '\n' : full)
  );

  const rawLines = withoutBigFences
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim().replace(LEADING_PLEASANTRY_RE, '').trim())
    .filter((line) => line.length >= 4 && !BOILERPLATE_LINE_RE.test(line));

  // Deduplicate identical lines while ranking signal density
  const scoredTestLines = [];
  const decisionLines = [];
  const numericLines = [];
  const seenLines = new Set();
  let leadLine = '';

  for (let i = 0; i < rawLines.length; i += 1) {
    const line = rawLines[i];
    const key = line.toLowerCase();
    if (seenLines.has(key)) continue;
    seenLines.add(key);

    // Skip raw syntax-only code lines (braces, imports, stack frames)
    if (/^(?:[{}[\]();,]+|at\s+\S+\s+\([^)]+\)|import\s+.*from\s+['"].*)$/.test(line)) {
      continue;
    }

    if (!leadLine && !line.startsWith('{') && !line.startsWith('[deduped') && !DEBUG_TRACE_LINE_RE.test(line)) {
      leadLine = truncateClean(line, 130);
    }

    if (TEST_OR_ERROR_LINE_RE.test(line)) {
      scoredTestLines.push({
        text: truncateClean(line, 135),
        score: scoreTestOrErrorLine(line),
        order: i,
      });
    } else if (!DEBUG_TRACE_LINE_RE.test(line) && DECISION_OR_SIGNAL_RE.test(line)) {
      decisionLines.push(truncateClean(line, 135));
    } else if (!DEBUG_TRACE_LINE_RE.test(line) && EXACT_NUMBER_RE.test(line)) {
      numericLines.push(truncateClean(line, 120));
    }
  }

  // Also capture high-signal test/error lines that appeared inside fenced logs
  if (text.includes('```') && scoredTestLines.filter((x) => x.score >= 6).length < 2) {
    const allLines = normalizeNewlines(text).split('\n');
    for (let i = 0; i < allLines.length; i += 1) {
      const line = allLines[i].replace(/\s+/g, ' ').trim().replace(LEADING_PLEASANTRY_RE, '').trim();
      if (line.length < 5 || line.length > 220 || DEBUG_TRACE_LINE_RE.test(line)) continue;
      if (TEST_OR_ERROR_LINE_RE.test(line)) {
        const score = scoreTestOrErrorLine(line);
        if (score < 6) continue;
        const clean = truncateClean(line, 130);
        const key = clean.toLowerCase();
        if (!seenLines.has(key)) {
          seenLines.add(key);
          scoredTestLines.push({ text: clean, score, order: 10000 + i });
        }
      }
    }
  }

  // Rank test/error lines by signal priority (FAIL/Error + summary counts first), breaking ties by recency/order
  scoredTestLines.sort((a, b) => b.score - a.score || b.order - a.order);
  const topTestLines = scoredTestLines.slice(0, 2).map((x) => x.text);

  const label = isTool ? 'tool' : role;
  const parts = [`[Anchor #${turnIndex + 1} · ${label} · ~${origTokens} tok]`];

  if (files.length > 0) {
    parts.push(`Files: ${files.join(', ')}`);
  }
  if (symbols.length > 0 && maxAnchorTokens >= 65) {
    parts.push(`Symbols: ${symbols.join(', ')}`);
  }
  if (topTestLines.length > 0) {
    parts.push(`Checks: ${topTestLines.join(' | ')}`);
  }
  if (decisionLines.length > 0) {
    parts.push(`Key: ${decisionLines.slice(0, 2).join(' | ')}`);
  } else if (numericLines.length > 0) {
    parts.push(`Metrics: ${numericLines.slice(0, 2).join(' | ')}`);
  } else if (leadLine && topTestLines.length === 0) {
    parts.push(`Summary: ${leadLine}`);
  } else if (topTestLines.length === 0) {
    const fallback = truncateClean(text.replace(/\s+/g, ' ').trim(), 120);
    if (fallback) parts.push(`Summary: ${fallback}`);
  }

  // Enforce strict token cap on the produced anchor
  let anchor = parts.join('\n');
  const maxChars = Math.max(80, Math.floor(maxAnchorTokens * 3.2));
  if (estimateTokens(anchor) > maxAnchorTokens || anchor.length > maxChars) {
    while (parts.length > 2 && (estimateTokens(parts.join('\n')) > maxAnchorTokens || parts.join('\n').length > maxChars)) {
      parts.pop();
    }
    anchor = truncateClean(parts.join('\n'), maxChars);
  }

  // Never expand a message beyond its original token size
  if (estimateTokens(anchor) >= origTokens) {
    return { text, compressed: false };
  }
  return { text: anchor, compressed: true };
}

function buildHierarchicalRollup(olderRecords, activeFileSet, targetTokens) {
  const allFiles = [];
  const fileSeen = new Set();
  const checkSnippets = [];
  const keySnippets = [];
  const seenSnippets = new Set();

  for (let i = 0; i < olderRecords.length; i += 1) {
    const txt = olderRecords[i].currentText;
    const files = extractFilePaths(txt, activeFileSet, 8);
    for (const f of files) {
      if (!fileSeen.has(f)) {
        fileSeen.add(f);
        allFiles.push(f);
      }
    }
    const lines = normalizeNewlines(txt).split('\n');
    for (const raw of lines) {
      const line = raw.replace(/^(?:Checks|Key|Metrics|Summary):\s*/i, '').trim();
      if (!line || line.startsWith('[Anchor') || line.startsWith('Files:') || line.startsWith('Symbols:')) {
        continue;
      }
      const normKey = line.toLowerCase();
      if (seenSnippets.has(normKey)) continue;
      seenSnippets.add(normKey);
      if (TEST_OR_ERROR_LINE_RE.test(line) && checkSnippets.length < 4) {
        checkSnippets.push(truncateClean(line, 110));
      } else if (keySnippets.length < 5) {
        keySnippets.push(truncateClean(line, 110));
      }
    }
  }

  const lines = [`[Hierarchical Context Rollup · turns 1-${olderRecords.length}]`];
  if (allFiles.length > 0) lines.push(`Files: ${allFiles.slice(0, 8).join(', ')}`);
  if (checkSnippets.length > 0) lines.push(`Checks: ${checkSnippets.join(' | ')}`);
  if (keySnippets.length > 0) lines.push(`Decisions: ${keySnippets.join(' | ')}`);

  let text = lines.join('\n');
  let maxChars = Math.max(16, Math.floor(targetTokens * 3.1));
  if (estimateTokens(text) > targetTokens || text.length > maxChars) {
    text = truncateClean(text, maxChars);
  }
  while (estimateTokens(text) > targetTokens && text.length > 16) {
    maxChars = Math.max(12, Math.floor(text.length * 0.85));
    text = truncateClean(text, maxChars);
  }
  return text;
}

/**
 * Compresses multi-turn conversation history for long-horizon coding & reasoning:
 * - Preserves `systemPrompt` + `memoryBlock` in a 100% deterministic stable prefix
 *   so KV / prompt-cache prefix hashes remain identical across turns.
 * - Preserves the last `keepRecent` turns verbatim.
 * - Deduplicates repeated file dumps & workspace snapshots across older turns.
 * - Distills verbose older turns & oversized tool outputs (> 320 tokens) into
 *   high-signal dense episodic anchors.
 * - Enforces `budgetTokens` cleanly via progressive compression and hierarchical rollup.
 *
 * @param {object} [options]
 * @param {Array<object>} [options.messages=[]]
 * @param {string} [options.systemPrompt='']
 * @param {string} [options.memoryBlock='']
 * @param {Array|Map|Record<string,string>|null} [options.activeFiles=null]
 * @param {number} [options.budgetTokens=4096]
 * @param {number} [options.keepRecent=4]
 */
export function compressConversationContext({
  messages = [],
  systemPrompt = '',
  memoryBlock = '',
  activeFiles = null,
  budgetTokens = 4096,
  keepRecent = 4,
} = {}) {
  const safeMessages = Array.isArray(messages)
    ? messages.filter((m) => m && typeof m === 'object')
    : [];
  const safeBudget =
    Number.isFinite(Number(budgetTokens)) && Number(budgetTokens) > 0
      ? Math.floor(Number(budgetTokens))
      : 4096;
  const safeKeepRecent =
    Number.isFinite(Number(keepRecent)) && Number(keepRecent) >= 0
      ? Math.floor(Number(keepRecent))
      : 4;

  // 1. Deterministic stable prefix for KV / prompt-cache reuse
  const stableSystemPrompt = buildStableSystemPrefix(systemPrompt, memoryBlock);
  const cachePrefixHash = computePrefixFingerprint(stableSystemPrompt);
  const systemTokens = estimateTokens(stableSystemPrompt);

  // Measure original token count across system + all messages
  let originalMessageTokens = 0;
  for (let i = 0; i < safeMessages.length; i += 1) {
    originalMessageTokens += estimateMessageTokens(safeMessages[i]);
  }
  const originalTokens = systemTokens + originalMessageTokens;

  // 2. Partition into older compressible window vs verbatim recent window
  const recentCount = Math.min(safeMessages.length, safeKeepRecent);
  const splitIndex = safeMessages.length - recentCount;
  const olderSource = safeMessages.slice(0, splitIndex);
  const recentMessages = safeMessages.slice(splitIndex).map(cloneMessage);

  let recentTokens = 0;
  for (let i = 0; i < recentMessages.length; i += 1) {
    recentTokens += estimateMessageTokens(recentMessages[i]);
  }

  // 3. Seed deduplication registry from activeFiles + verbatim recent messages
  const activeNormalized = normalizeActiveFiles(activeFiles);
  const dedupRegistry = createDedupRegistry(activeNormalized);
  for (let i = recentMessages.length - 1; i >= 0; i -= 1) {
    recordMessageIntoDedupRegistry(extractMessageText(recentMessages[i]), dedupRegistry);
  }

  // Working records for older turns (do not mutate input messages)
  const olderRecords = olderSource.map((msg, idx) => {
    const rawText = extractMessageText(msg);
    return {
      index: idx,
      originalMsg: msg,
      currentText: rawText,
      compressed: false,
      tokens: rawText ? estimateTokens(rawText) + MESSAGE_FRAMING_TOKENS : 0,
    };
  });

  // 4. Pass 1: Walk older turns newest -> oldest to deduplicate repeated dumps/snapshots
  for (let i = olderRecords.length - 1; i >= 0; i -= 1) {
    const rec = olderRecords[i];
    const { text: dedupedText, deduped } = deduplicateOlderMessageText(rec.currentText, dedupRegistry);
    if (deduped && estimateTokens(dedupedText) < estimateTokens(rec.currentText)) {
      rec.currentText = dedupedText;
      rec.compressed = true;
      rec.tokens = dedupedText ? estimateTokens(dedupedText) + MESSAGE_FRAMING_TOKENS : 0;
    }
  }

  // 5. Pass 2: Compress all older verbose messages & oversized tool outputs (> 320 tokens)
  for (let i = 0; i < olderRecords.length; i += 1) {
    const rec = olderRecords[i];
    const bodyTokens = estimateTokens(rec.currentText);
    if (bodyTokens > OVERSIZED_TURN_TOKENS) {
      const { text: anchored, compressed } = distillMessageToEpisodicAnchor(
        rec.originalMsg,
        rec.currentText,
        {
          turnIndex: rec.index,
          activeFileSet: activeNormalized.names,
          maxAnchorTokens: 95,
        }
      );
      if (compressed) {
        rec.currentText = anchored;
        rec.compressed = true;
        rec.tokens = estimateTokens(anchored) + MESSAGE_FRAMING_TOKENS;
      }
    }
  }

  const computeOlderTokens = () => olderRecords.reduce((acc, r) => acc + r.tokens, 0);

  // 6. Pass 3: Progressive budget pressure if still exceeding budgetTokens
  let totalTokens = systemTokens + recentTokens + computeOlderTokens();
  if (totalTokens > safeBudget && olderRecords.length > 0) {
    // Pressure Level A: compress older turns > 100 tokens down to <= 65 tokens
    for (let i = 0; i < olderRecords.length && totalTokens > safeBudget; i += 1) {
      const rec = olderRecords[i];
      if (estimateTokens(rec.currentText) > 100) {
        const { text: anchored, compressed } = distillMessageToEpisodicAnchor(
          rec.originalMsg,
          rec.currentText,
          {
            turnIndex: rec.index,
            activeFileSet: activeNormalized.names,
            maxAnchorTokens: 65,
          }
        );
        if (compressed) {
          rec.currentText = anchored;
          rec.compressed = true;
          rec.tokens = estimateTokens(anchored) + MESSAGE_FRAMING_TOKENS;
          totalTokens = systemTokens + recentTokens + computeOlderTokens();
        }
      }
    }
  }

  if (totalTokens > safeBudget && olderRecords.length > 0) {
    // Pressure Level B: tighten all older turns > 45 tokens down to <= 38 tokens
    for (let i = 0; i < olderRecords.length && totalTokens > safeBudget; i += 1) {
      const rec = olderRecords[i];
      if (estimateTokens(rec.currentText) > 45) {
        const { text: anchored, compressed } = distillMessageToEpisodicAnchor(
          rec.originalMsg,
          rec.currentText,
          {
            turnIndex: rec.index,
            activeFileSet: activeNormalized.names,
            maxAnchorTokens: 38,
          }
        );
        if (compressed) {
          rec.currentText = anchored;
          rec.compressed = true;
          rec.tokens = estimateTokens(anchored) + MESSAGE_FRAMING_TOKENS;
          totalTokens = systemTokens + recentTokens + computeOlderTokens();
        }
      }
    }
  }

  // Final assembly of older messages (with Level C hierarchical rollup if still over budget)
  let compressedOlderMessages = [];
  let turnsCompressed = olderRecords.reduce((acc, r) => acc + (r.compressed ? 1 : 0), 0);

  if (totalTokens > safeBudget && olderRecords.length > 0) {
    const remainingOlderBudget = safeBudget - systemTokens - recentTokens;
    if (remainingOlderBudget >= 24) {
      const rollupTarget = Math.max(18, remainingOlderBudget - MESSAGE_FRAMING_TOKENS);
      const rollupText = buildHierarchicalRollup(olderRecords, activeNormalized.names, rollupTarget);
      compressedOlderMessages = [
        {
          role: 'assistant',
          content: rollupText,
          compressed: true,
        },
      ];
      turnsCompressed = olderRecords.length;
    } else {
      // System + verbatim recent turns alone fill or exceed budget; evict older turns cleanly
      compressedOlderMessages = [];
      turnsCompressed = olderRecords.length;
    }
  } else {
    compressedOlderMessages = olderRecords.map((rec) => {
      const cloned = cloneMessage(rec.originalMsg);
      if (rec.compressed) {
        cloned.content = rec.currentText;
        if (cloned.attachments) delete cloned.attachments;
      }
      return cloned;
    });
  }

  const compressedMessages = [...compressedOlderMessages, ...recentMessages];

  let compressedMessageTokens = 0;
  for (let i = 0; i < compressedMessages.length; i += 1) {
    compressedMessageTokens += estimateMessageTokens(compressedMessages[i]);
  }
  const compressedTokens = systemTokens + compressedMessageTokens;
  const tokensSaved = Math.max(0, originalTokens - compressedTokens);
  const compressionRatio =
    originalTokens === 0
      ? 1
      : compressedTokens > 0
        ? round3(originalTokens / compressedTokens)
        : originalTokens;
  const savingsPct = originalTokens > 0 ? round2((tokensSaved / originalTokens) * 100) : 0;
  const withinBudget = compressedTokens <= safeBudget;

  return {
    messages: compressedMessages,
    systemPrompt: stableSystemPrompt,
    stats: {
      originalTokens,
      compressedTokens,
      tokensSaved,
      compressionRatio,
      savingsPct,
      turnsCompressed,
      cachePrefixHash,
      withinBudget,
    },
  };
}

/* -------------------------------------------------------------------------- */
/* 4. Local Desktop OpenAI-Compatible Inference Server Auto-Discovery         */
/* -------------------------------------------------------------------------- */

function nowMs() {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

function extractModelIds(payload) {
  const ids = [];
  const seen = new Set();

  const pushId = (val) => {
    if (typeof val === 'string') {
      const clean = val.trim();
      if (clean && !seen.has(clean)) {
        seen.add(clean);
        ids.push(clean);
      }
    }
  };

  if (!payload || typeof payload !== 'object') return ids;

  const list = Array.isArray(payload.data)
    ? payload.data
    : Array.isArray(payload.models)
      ? payload.models
      : Array.isArray(payload)
        ? payload
        : [];

  for (let i = 0; i < list.length; i += 1) {
    const item = list[i];
    if (typeof item === 'string') {
      pushId(item);
    } else if (item && typeof item === 'object') {
      pushId(item.id || item.name || item.model);
    }
  }
  return ids;
}

async function probeSingleLocalServer(server, fetchImpl, timeoutMs) {
  const startedAt = nowMs();
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  let timerId = null;

  const timeoutPromise = new Promise((resolve) => {
    timerId = setTimeout(() => {
      if (controller) {
        try {
          controller.abort();
        } catch {
          // ignore abort errors
        }
      }
      resolve(null);
    }, timeoutMs);
  });

  const probePromise = (async () => {
    try {
      const response = await fetchImpl(server.modelsUrl, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        ...(controller ? { signal: controller.signal } : {}),
      });
      if (!response || !response.ok) return null;

      let payload = null;
      if (typeof response.json === 'function') {
        payload = await response.json();
      } else if (typeof response.text === 'function') {
        const raw = await response.text();
        payload = raw ? JSON.parse(raw) : null;
      }

      const models = extractModelIds(payload);
      const latencyMs = Math.max(0, round2(nowMs() - startedAt));
      return {
        id: server.id,
        name: server.name,
        baseUrl: server.baseUrl,
        models,
        latencyMs,
      };
    } catch {
      // Connection refused, CORS failure, timeout abort, or non-JSON response
      return null;
    }
  })();

  try {
    return await Promise.race([probePromise, timeoutPromise]);
  } catch {
    return null;
  } finally {
    if (timerId !== null) clearTimeout(timerId);
  }
}

/**
 * Probes standard local OpenAI-compatible desktop inference servers in parallel
 * (Ollama, LM Studio, llama.cpp, vLLM) with strict AbortController timeouts.
 * Never throws on connection refused, CORS errors, or offline ports.
 *
 * @param {object} [options]
 * @param {typeof fetch} [options.fetchImpl=globalThis.fetch]
 * @param {number} [options.timeoutMs=550]
 * @returns {Promise<{ detected: Array<{ id: string, name: string, baseUrl: string, models: string[], latencyMs: number }>, checkedCount: number }>}
 */
export async function detectLocalInferenceServers({
  fetchImpl = globalThis.fetch,
  timeoutMs = 550,
} = {}) {
  const checkedCount = LOCAL_INFERENCE_SERVERS.length;
  if (typeof fetchImpl !== 'function') {
    return { detected: [], checkedCount };
  }

  const safeTimeout =
    Number.isFinite(Number(timeoutMs)) && Number(timeoutMs) > 0
      ? Math.min(Math.floor(Number(timeoutMs)), 15000)
      : 550;

  try {
    const results = await Promise.all(
      LOCAL_INFERENCE_SERVERS.map((server) => probeSingleLocalServer(server, fetchImpl, safeTimeout))
    );
    const detected = results.filter(Boolean);
    return { detected, checkedCount };
  } catch {
    return { detected: [], checkedCount };
  }
}

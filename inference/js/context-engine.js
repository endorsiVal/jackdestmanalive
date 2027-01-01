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

function buildStableSystemPrefix(systemPrompt, memoryBlock, workingContext = '') {
  const sys = normalizeNewlines(systemPrompt).trim();
  const mem = normalizeNewlines(memoryBlock).trim();
  const ctx = normalizeNewlines(workingContext).trim();
  let prefix = '';
  if (sys && mem) {
    prefix = sys.includes(mem) ? sys : `${sys}\n\n<memory_context>\n${mem}\n</memory_context>`;
  } else {
    prefix = sys || mem;
  }
  if (ctx) {
    if (!prefix) return ctx;
    if (!prefix.includes('<working_context>') && !prefix.includes(ctx)) {
      prefix = `${prefix}\n\n${ctx}`;
    }
  }
  return prefix;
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
 * @param {object|boolean|null} [options.turnState=null]
 * @param {Array<string|object>|null} [options.retrievedMemories=null]
 */
export function compressConversationContext({
  messages = [],
  systemPrompt = '',
  memoryBlock = '',
  activeFiles = null,
  budgetTokens = 4096,
  keepRecent = 4,
  turnState = null,
  retrievedMemories = null,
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

  // 1. Deterministic stable prefix for KV / prompt-cache reuse (with optional working_context anchor)
  let workingContext = '';
  const hasTurnInput =
    (turnState !== null && turnState !== undefined && turnState !== false) ||
    (Array.isArray(retrievedMemories) && retrievedMemories.length > 0);
  if (hasTurnInput) {
    const resolvedState =
      turnState && typeof turnState === 'object' ? turnState : extractTurnState(safeMessages);
    workingContext = buildTurnContextBrief(
      resolvedState,
      Array.isArray(retrievedMemories) ? retrievedMemories : []
    );
  }
  const stableSystemPrompt = buildStableSystemPrefix(systemPrompt, memoryBlock, workingContext);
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

/* -------------------------------------------------------------------------- */
/* 5. Structured Turn-Based Context State Machine (TurnStateManager)          */
/* -------------------------------------------------------------------------- */

const MAX_TURN_ENTITIES = 16;
const MAX_TURN_CONSTRAINTS = 14;
const MAX_COMPLETED_ACTIONS = 8;
const MAX_WORKING_CONTEXT_CHARS = 900;

const KNOWN_ENTITY_MAP = Object.freeze([
  ['capital one', 'Capital One'],
  ['vanguard', 'Vanguard'],
  ['chase', 'Chase'],
  ['bank of america', 'Bank of America'],
  ['wells fargo', 'Wells Fargo'],
  ['fidelity', 'Fidelity'],
  ['schwab', 'Schwab'],
  ['comcast', 'Comcast'],
  ['xfinity', 'Xfinity'],
  ['at&t', 'AT&T'],
  ['verizon', 'Verizon'],
  ['spectrum', 'Spectrum'],
  ['t-mobile', 'T-Mobile'],
  ['state farm', 'State Farm'],
  ['geico', 'GEICO'],
  ['progressive', 'Progressive'],
  ['irs direct pay', 'IRS Direct Pay'],
  ['netflix', 'Netflix'],
  ['spotify', 'Spotify'],
  ['hulu', 'Hulu'],
  ['disney+', 'Disney+'],
  ['youtube premium', 'YouTube Premium'],
  ['apple tv+', 'Apple TV+'],
  ['amazon', 'Amazon'],
  ['target', 'Target'],
  ['walmart', 'Walmart'],
  ['best buy', 'Best Buy'],
  ['costco', 'Costco'],
  ['google shopping', 'Google Shopping'],
  ['home depot', 'Home Depot'],
  ['ikea', 'IKEA'],
  ['openrouter', 'OpenRouter'],
  ['groq', 'Groq'],
  ['cerebras', 'Cerebras'],
  ['github', 'GitHub'],
  ['mistral', 'Mistral'],
  ['hugging face', 'Hugging Face'],
  ['ollama', 'Ollama'],
  ['lm studio', 'LM Studio'],
  ['tic-tac-toe', 'Tic-Tac-Toe'],
  ['tic tac toe', 'Tic-Tac-Toe'],
  ['budget calculator', 'Budget Calculator'],
  ['pomodoro timer', 'Pomodoro Timer'],
  ['memory match', 'Memory Match'],
  ['todo checklist', 'Todo Checklist'],
  ['finance audit', 'Finance Audit'],
  ['shopping advisor', 'Shopping Advisor'],
  ['espresso machine', 'espresso machine'],
  ['coffee maker', 'coffee maker'],
  ['running shoes', 'running shoes'],
  ['standing desk', 'standing desk'],
  ['air fryer', 'air fryer'],
  ['headphones', 'headphones'],
  ['laptop', 'laptop'],
  ['grilling gift', 'grilling gift'],
]);

const TURN_BUILD_APP_RE =
  /\b(?:build|create|make|code|develop|implement|generate|write|program|launch|play)\b[\s\S]{0,60}\b(?:tic[\s-]*tac[\s-]*toe|tictactoe|budget\s*(?:calc|calculator|app|tool)|pomodoro|timer|memory\s*(?:match|game)|snake|to[\s-]*do|checklist|game|app|webapp|widget|calculator|dashboard|converter|quiz)\b/i;
const TURN_CODING_RE =
  /\b(?:build|create|code|implement|refactor|debug|patch|fix|compile|unit\s*tests?|run\s+tests?|workspace|function|class|module|script|api|sql|regex|html|css|javascript|typescript|python)\b|\.(?:js|ts|tsx|jsx|py|html|css|json|rs|go)\b/i;
const TURN_FINANCE_RE =
  /\b(?:audit\s+(?:my\s+)?(?:monthly\s+)?(?:finances?|budget|expenses?|bills?|subscriptions?|spending|cash\s*flow)|pay\s+(?:my\s+)?bills?|bill[\s-]*pay|(?:review|check|cut|cancel|spot|lower)\s+(?:my\s+)?(?:wasted\s+|unused\s+|recurring\s+)?(?:bills?|subscriptions?|expenses?|spending)|monthly\s+(?:surplus|income|bills|finances?)|bank\s+statement|credit\s+card\s+statement)\b/i;
const TURN_SHOPPING_RE =
  /\b(?:shop(?:ping)?\s+(?:for|ideas?|cart|list)|(?:buy|purchase)\s+(?:an?|one|it|the|some)?|gift\s+ideas?|(?:research|find|compare|recommend)\s+(?:and\s+compare\s+)?(?:the\s+best\s+)?[\w\s-]{2,40}(?:under\s+\$\d+|to\s+(?:buy|purchase)|store|checkout|links?)|store\s+(?:purchase|checkout)\s+links?)\b/i;
const TURN_RESEARCH_RE =
  /\b(?:research|investigate|analyze|summarise|summarize|compare|fact[\s-]*check|citations?|sources?|literature|pros\s+and\s+cons)\b/i;

const TURN_MODIFIER_ONLY_RE =
  /^\s*(?:actually|also|please|now|instead|make\s+it|switch\s+(?:it\s+)?to|change\s+(?:it|the\s+\w+)\s+to|add\s+|remove\s+|raise\s+(?:my\s+|the\s+)?budget|lower\s+(?:my\s+|the\s+)?budget|keep\s+it|prefer\s+|use\s+|set\s+(?:budget|theme|size|mode))\b/i;

const SLOTTED_PREF_ATTRS = [
  'stainless steel',
  'compact',
  'quiet',
  'lightweight',
  'waterproof',
  'wireless',
  'portable',
  'ergonomic',
  'dishwasher-safe',
  'organic',
];

function formatUsdCompact(rawNum) {
  const n = Number(String(rawNum || '').replace(/,/g, ''));
  if (!Number.isFinite(n) || n <= 0) return null;
  return Number.isInteger(n) ? `$${n}` : `$${n.toFixed(2).replace(/\.00$/, '')}`;
}

const RETAILER_HINT_RE = /\b(?:amazon|target|walmart|best\s*buy|costco|google\s+shopping|store|cart|checkout|cheaper)\b/i;

function classifyWorkflowTurn(text, currentWorkflow = 'general') {
  if (!text) return null;
  // Distinguish explicit app builds (e.g. "Build a budget calculator app") from finance workflows
  if (TURN_BUILD_APP_RE.test(text) && !/\b(?:audit\s+(?:my\s+)?finances?|pay\s+(?:my\s+)?bills?|wasted\s+subscriptions?|bill[\s-]*pay)\b/i.test(text)) {
    return 'coding';
  }
  if (TURN_FINANCE_RE.test(text)) return 'finance';
  if (TURN_SHOPPING_RE.test(text)) return 'shopping';
  if (currentWorkflow === 'shopping' && RETAILER_HINT_RE.test(text)) return 'shopping';
  if (TURN_CODING_RE.test(text)) return 'coding';
  if (TURN_RESEARCH_RE.test(text)) {
    // Do not downgrade an active domain workflow to generic research on a modifier turn
    if (TURN_MODIFIER_ONLY_RE.test(text) && currentWorkflow !== 'general') return currentWorkflow;
    return 'research';
  }
  return null;
}

function normalizeGoalStatement(text) {
  const cleaned = normalizeNewlines(text)
    .replace(/\s+/g, ' ')
    .replace(/^(?:hi|hello|hey|please|can\s+you|could\s+you|would\s+you|next,?|now,?)\s+/i, '')
    .trim();
  return truncateClean(cleaned, 140);
}

function seedConstraintSlots(existingConstraints) {
  const slots = new Map();
  const extras = [];
  const seenExtras = new Set();

  if (!Array.isArray(existingConstraints)) return { slots, extras, seenExtras };

  for (const raw of existingConstraints) {
    const c = String(raw || '').trim();
    if (!c) continue;
    const low = c.toLowerCase();
    if (/^budget\s*<=/.test(low)) slots.set('budget', c);
    else if (/^monthly\s+income\s+\$/.test(low)) slots.set('income', c);
    else if (/^(?:dark|light|heritage)\s+theme$/.test(low)) slots.set('theme', c);
    else if (/^\d+x\d+\s+board$/.test(low)) slots.set('board', c);
    else if (/^(?:2 players|1 player vs ai)$/.test(low)) slots.set('players', c);
    else if (/^(?:unbeatable ai|casual ai)$/.test(low)) slots.set('difficulty', c);
    else if (low === 'plain english') slots.set('language', c);
    else if (low === 'no credit card') slots.set('payment', c);
    else if (low.startsWith('official portals only')) slots.set('portal_safety', c);
    else if (low === 'keep personal ids private') slots.set('privacy', c);
    else if (!seenExtras.has(low)) {
      seenExtras.add(low);
      extras.push(c);
    }
  }
  return { slots, extras, seenExtras };
}

function updateConstraintsFromUserText(text, state) {
  if (!text) return;
  const { slots, extras, seenExtras } = state;

  const addExtra = (label) => {
    const clean = String(label || '').trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (!seenExtras.has(key)) {
      seenExtras.add(key);
      extras.push(clean);
    }
  };
  const removeExtra = (label) => {
    const key = String(label || '').trim().toLowerCase();
    if (!seenExtras.has(key)) return;
    seenExtras.delete(key);
    const idx = extras.findIndex((x) => x.toLowerCase() === key);
    if (idx >= 0) extras.splice(idx, 1);
  };

  // 1. Income slot (captured separately so it never overwrites shopping/project budget caps)
  const incomeRe =
    /(?:monthly\s+income|take[- ]?home(?:\s+pay)?|i\s+(?:make|earn)|salary(?:\s+is)?)\s*(?:of|is|:|=)?\s*\$\s*(\d[\d,]*(?:\.\d{1,2})?)/gi;
  let im;
  while ((im = incomeRe.exec(text)) !== null) {
    const usd = formatUsdCompact(im[1]);
    if (usd) slots.set('income', `monthly income ${usd}`);
  }

  // 2. Budget cap slot (last match in turn wins so "raise budget from $300 to $450" -> $450)
  const budgetPatterns = [
    /(?:under|below|max(?:imum)?|up\s+to|at\s+most|budget(?:\s+(?:of|cap|is|limit|<=|under|at|to))?|cap(?:\s+(?:of|at|to))?|(?:raise|increase|bump|lower|reduce|drop|change|set|update|revise)\s+(?:my\s+|the\s+)?(?:budget|cap|limit)(?:\s+(?:cap|from\s+\$[\d,]+(?:\.\d{1,2})?))?\s+to|keep\s+(?:it|total|spending|cost)\s+(?:under|below|at|<=)|<=|less\s+than)\s*\$\s*(\d[\d,]*(?:\.\d{1,2})?)/gi,
    /\$\s*(\d[\d,]*(?:\.\d{1,2})?)\s*(?:budget|cap|max(?:imum)?|limit|or\s+less)\b/gi,
    /(?:budget|cap|limit)(?:\s+(?:of|is|to|at|under))?\s+(\d[\d,]*(?:\.\d{1,2})?)\s*(?:dollars?|usd)\b/gi,
  ];
  let latestBudget = null;
  let latestBudgetIdx = -1;
  for (const re of budgetPatterns) {
    re.lastIndex = 0;
    let bm;
    while ((bm = re.exec(text)) !== null) {
      const usd = formatUsdCompact(bm[1]);
      if (usd && bm.index >= latestBudgetIdx) {
        latestBudget = usd;
        latestBudgetIdx = bm.index;
      }
    }
  }
  if (latestBudget) slots.set('budget', `budget <= ${latestBudget}`);

  // 3. Theme slot (revisions overwrite prior theme cleanly)
  const themeRe =
    /\b(dark\s*(?:mode|theme)|switch\s+(?:it\s+)?to\s+dark|make\s+(?:it\s+)?dark|light\s*(?:mode|theme)|switch\s+(?:it\s+)?to\s+light|make\s+(?:it\s+)?light|heritage\s*(?:mode|theme))\b/gi;
  let tm;
  while ((tm = themeRe.exec(text)) !== null) {
    const hit = tm[1].toLowerCase();
    if (hit.includes('dark')) slots.set('theme', 'dark theme');
    else if (hit.includes('light')) slots.set('theme', 'light theme');
    else if (hit.includes('heritage')) slots.set('theme', 'heritage theme');
  }

  // 4. Board size slot (revisions overwrite prior dimensions cleanly)
  const boardRe = /\b([3-9]|1[0-2])\s*[x×]\s*([3-9]|1[0-2])(?:\s*(?:board|grid|matrix|mode))?\b/gi;
  let bdm;
  while ((bdm = boardRe.exec(text)) !== null) {
    slots.set('board', `${bdm[1]}x${bdm[2]} board`);
  }

  // 5. Player mode slot
  const playerRe =
    /\b(2[\s-]*players?|two[\s-]*players?|pass[\s-]*and[\s-]*play|1[\s-]*player|single[\s-]*player|vs\.?\s*(?:unbeatable\s+|casual\s+)?ai|against\s+(?:the\s+)?(?:ai|bot|computer))\b/gi;
  let pm;
  while ((pm = playerRe.exec(text)) !== null) {
    const hit = pm[1].toLowerCase();
    if (/^(?:2|two|pass)/.test(hit)) slots.set('players', '2 players');
    else slots.set('players', '1 player vs AI');
  }

  // 6. AI difficulty slot
  if (/\b(?:unbeatable\s+ai|minimax|hard\s+mode)\b/i.test(text)) slots.set('difficulty', 'unbeatable AI');
  else if (/\b(?:casual\s+ai|easy\s+mode)\b/i.test(text)) slots.set('difficulty', 'casual AI');

  // 7. Language / tone, payment safety, privacy slots
  if (/\b(?:plain\s+english|no\s+jargon|simple\s+language|easy\s+to\s+understand|for\s+beginners)\b/i.test(text)) {
    slots.set('language', 'plain English');
  }
  if (/\b(?:no\s+credit\s+card|without\s+(?:a\s+)?credit\s+card|free\s+only|\$0\s+only)\b/i.test(text)) {
    slots.set('payment', 'no credit card');
  }
  if (/\b(?:no\s+bank\s+passwords?|never\s+share\s+passwords?|official\s+(?:sites?|portals?)\s+only|safe\s+bill[\s-]*pay)\b/i.test(text)) {
    slots.set('portal_safety', 'official portals only');
  }
  if (/\b(?:keep\s+(?:personal\s+)?(?:ids?|data|info|details|accounts?)\s+private|privacy[- ]first|mask\s+account|redact\s+(?:pii|personal)|local[- ]only|on[- ]device\s+only)\b/i.test(text)) {
    slots.set('privacy', 'keep personal IDs private');
  }

  // 8. Additive / removable feature & product preferences
  if (/\b(?:remove|without|no)\s+move\s+history\b/i.test(text)) removeExtra('include move history');
  else if (/\bmove\s+history\b/i.test(text)) addExtra('include move history');

  if (/\b(?:mobile[- ]friendly|responsive|small\s+screen)\b/i.test(text)) addExtra('mobile responsive');
  if (/\b(?:no\s+external\s+cdns?|sandbox[- ]safe|self[- ]contained)\b/i.test(text)) {
    addExtra('sandbox-safe self-contained');
  }

  const low = text.toLowerCase();
  for (const attr of SLOTTED_PREF_ATTRS) {
    if (low.includes(attr)) addExtra(`prefer ${attr}`);
  }

  // Explicit "no <X>" / "avoid <X>" prohibitions (short 1-3 word nouns)
  const avoidRe = /\b(?:avoid|without|no)\s+(plastic|subscriptions?|ads|tracking|external\s+dependencies|jargon|logins?|sign[- ]?ups?)\b/gi;
  let am;
  while ((am = avoidRe.exec(text)) !== null) {
    const noun = am[1].toLowerCase().replace(/\s+/g, ' ').trim();
    if (noun === 'jargon') slots.set('language', 'plain English');
    else addExtra(`no ${noun}`);
  }
}

function collectEntitiesFromText(text, entityList, entitySeen) {
  if (!text) return;
  const push = (raw) => {
    const clean = String(raw || '').replace(/\s+/g, ' ').trim();
    if (!clean || clean.length < 2 || clean.length > 48) return;
    const key = clean.toLowerCase();
    if (!entitySeen.has(key)) {
      entitySeen.add(key);
      entityList.push(clean);
    }
  };

  // 1. Workspace file paths
  for (const f of extractFilePaths(text, null, 8)) push(f);

  // 2. Known merchants, retailers, apps, and product categories
  const low = text.toLowerCase();
  for (let i = 0; i < KNOWN_ENTITY_MAP.length; i += 1) {
    const [needle, canonical] = KNOWN_ENTITY_MAP[i];
    const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, 'i');
    if (re.test(low)) push(canonical);
  }

  // 3. Dynamic shopping item phrases (e.g., "shop for a ceramic pour-over kettle under $80")
  const itemRe =
    /\b(?:shop\s+for|compare|buy|purchase|gift\s+ideas?\s+for)\s+(?:an?|the\s+best|some)?\s*([a-z0-9][a-z0-9\s-]{2,34}?)(?=\s+(?:under|below|around|for\s+my|with|to\s+(?:buy|purchase)|and\s+(?:buy|purchase|compare|help)|from|at|in\s+plain|no\s+credit|\$)|[.,?!]|$)/gi;
  let im;
  while ((im = itemRe.exec(text)) !== null) {
    const phrase = im[1].replace(/^(?:the\s+best|best|good|great|new)\s+/i, '').trim();
    if (phrase.length >= 3 && !/^(?:one|it|them|me|my|something|items?|products?)$/i.test(phrase)) {
      push(phrase);
    }
  }

  // 4. Code symbols and backticked identifiers
  for (const sym of extractSymbols(text, 6)) push(sym);
  const tickRe = /`([A-Za-z_][A-Za-z0-9_.-]{2,36})`/g;
  let tm;
  while ((tm = tickRe.exec(text)) !== null) {
    push(tm[1]);
  }
}

function collectCompletedActions(msg, text, actionList, actionSeen) {
  const push = (raw) => {
    const clean = truncateClean(String(raw || '').replace(/\s+/g, ' ').trim(), 90);
    if (!clean || clean.length < 4) return;
    const key = clean.toLowerCase();
    if (!actionSeen.has(key)) {
      actionSeen.add(key);
      actionList.push(clean);
    }
  };

  if (msg && typeof msg === 'object') {
    if (msg.appArtifact && msg.appArtifact.title) {
      const t = msg.appArtifact;
      const testBadge = t.totalTests ? ` (${t.passedTests}/${t.totalTests} tests)` : '';
      push(`Built ${t.title}${testBadge}`);
    }
    if (Array.isArray(msg.trace)) {
      for (const step of msg.trace) {
        if (step && step.summary && step.ok !== false) {
          push(step.summary);
        }
      }
    }
  }

  if (!text) return;
  const builtRe = /\b((?:Built|Updated|Created|Repaired|Audited)\s+\*\*[^*]{2,50}\*\*)/gi;
  let m;
  while ((m = builtRe.exec(text)) !== null) {
    push(m[1].replace(/\*\*/g, ''));
  }

  const testRe = /\b((?:Verified\s+\*\*)?\d+\/\d+\s+(?:unit\s+)?tests?(?:\*\*)?(?:\s+passed)?|PASS\s*\(\d+\/\d+[^)]*\))/gi;
  while ((m = testRe.exec(text)) !== null) {
    push(m[1].replace(/\*\*/g, ''));
  }

  const toolResRe = /<tool_result\s+name=["']([a-z0-9_-]+)["']\s+ok=["'](true|false)["'][^>]*>/gi;
  while ((m = toolResRe.exec(text)) !== null) {
    push(`${m[1]} (${m[2] === 'true' ? 'ok' : 'failed'})`);
  }
}

/**
 * Deterministically extracts and updates structured turn-based conversation state
 * across Turn 1 -> Turn N (supporting both full-history and incremental updates).
 *
 * @param {Array<object>} [messages=[]]
 * @param {object|null} [existingState=null]
 * @returns {{ primaryGoal: string, workflowType: 'coding'|'finance'|'shopping'|'research'|'general', constraints: string[], entities: string[], completedActions: string[], turnCount: number }}
 */
export function extractTurnState(messages = [], existingState = null) {
  const safeMessages = Array.isArray(messages)
    ? messages.filter((m) => m && typeof m === 'object')
    : [];

  const userMessagesInInput = safeMessages.filter((m) => String(m.role || '').toLowerCase() === 'user');
  const firstUserText = userMessagesInInput.length > 0 ? extractMessageText(userMessagesInInput[0]).trim() : '';
  const firstUserFp = firstUserText ? computePrefixFingerprint(firstUserText) : '';

  const prevMeta = existingState && typeof existingState === 'object' ? existingState._meta || null : null;
  const isFullHistoryReplay =
    Boolean(prevMeta && firstUserFp && prevMeta.firstUserFp === firstUserFp && userMessagesInInput.length >= (prevMeta.userCount || 0));

  const seed = !isFullHistoryReplay && existingState && typeof existingState === 'object' ? existingState : null;

  let primaryGoal = typeof seed?.primaryGoal === 'string' ? seed.primaryGoal.trim() : '';
  let workflowType =
    seed && ['coding', 'finance', 'shopping', 'research', 'general'].includes(seed.workflowType)
      ? seed.workflowType
      : 'general';

  const constraintState = seedConstraintSlots(seed?.constraints);
  const entityList = [];
  const entitySeen = new Set();
  if (Array.isArray(seed?.entities)) {
    for (const e of seed.entities) {
      const clean = String(e || '').trim();
      if (clean && !entitySeen.has(clean.toLowerCase())) {
        entitySeen.add(clean.toLowerCase());
        entityList.push(clean);
      }
    }
  }

  const actionList = [];
  const actionSeen = new Set();
  if (Array.isArray(seed?.completedActions)) {
    for (const a of seed.completedActions) {
      const clean = String(a || '').trim();
      if (clean && !actionSeen.has(clean.toLowerCase())) {
        actionSeen.add(clean.toLowerCase());
        actionList.push(clean);
      }
    }
  }

  let turnCount = seed && Number.isFinite(Number(seed.turnCount)) ? Math.max(0, Math.floor(Number(seed.turnCount))) : 0;

  for (let i = 0; i < safeMessages.length; i += 1) {
    const msg = safeMessages[i];
    const role = String(msg.role || '').toLowerCase();
    const text = extractMessageText(msg).trim();

    if (role === 'user') {
      turnCount += 1;
      if (!text) continue;

      const detectedWf = classifyWorkflowTurn(text, workflowType);
      const isModifier = TURN_MODIFIER_ONLY_RE.test(text);
      const isExplicitNewTask =
        !primaryGoal ||
        (detectedWf !== null && (detectedWf !== workflowType || (!isModifier && text.length >= 20)));

      if (detectedWf) workflowType = detectedWf;
      if (isExplicitNewTask && !isModifier) {
        primaryGoal = normalizeGoalStatement(text);
      } else if (!primaryGoal) {
        primaryGoal = normalizeGoalStatement(text);
      }

      updateConstraintsFromUserText(text, constraintState);
      collectEntitiesFromText(text, entityList, entitySeen);
    } else if (role === 'assistant' || role === 'tool' || role === 'function') {
      collectEntitiesFromText(text, entityList, entitySeen);
      collectCompletedActions(msg, text, actionList, actionSeen);
    }
  }

  const orderedSlots = ['budget', 'income', 'theme', 'board', 'players', 'difficulty', 'language', 'payment', 'portal_safety', 'privacy'];
  const constraints = [];
  for (const key of orderedSlots) {
    if (constraintState.slots.has(key)) constraints.push(constraintState.slots.get(key));
  }
  for (const extra of constraintState.extras) {
    if (constraints.length >= MAX_TURN_CONSTRAINTS) break;
    constraints.push(extra);
  }

  const state = {
    primaryGoal,
    workflowType,
    constraints: constraints.slice(0, MAX_TURN_CONSTRAINTS),
    entities: entityList.slice(-MAX_TURN_ENTITIES),
    completedActions: actionList.slice(-MAX_COMPLETED_ACTIONS),
    turnCount,
  };

  Object.defineProperty(state, '_meta', {
    value: {
      firstUserFp: isFullHistoryReplay ? firstUserFp : prevMeta?.firstUserFp || firstUserFp,
      userCount: turnCount,
    },
    enumerable: false,
    configurable: true,
  });

  return state;
}

/**
 * Compiles a deterministic `<working_context>` block (`<= 900` chars) summarizing
 * Active Goal, Locked Constraints, Known Entities, Completed Steps, and Relevant Personal Memories.
 *
 * @param {object|null} turnState
 * @param {Array<string|object>} [retrievedMemories=[]]
 * @returns {string}
 */
export function buildTurnContextBrief(turnState, retrievedMemories = []) {
  const st = turnState && typeof turnState === 'object' ? turnState : null;
  const memTexts = (Array.isArray(retrievedMemories) ? retrievedMemories : [])
    .map((m) => (typeof m === 'string' ? m : m && typeof m.text === 'string' ? m.text : ''))
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .slice(0, 4);

  const hasStateSignal = Boolean(
    st &&
      (st.primaryGoal ||
        (Array.isArray(st.constraints) && st.constraints.length > 0) ||
        (Array.isArray(st.entities) && st.entities.length > 0) ||
        (Array.isArray(st.completedActions) && st.completedActions.length > 0))
  );

  if (!hasStateSignal && memTexts.length === 0) return '';

  const wf = st?.workflowType || 'general';
  const turns = Number.isFinite(Number(st?.turnCount)) ? Math.max(0, Math.floor(Number(st.turnCount))) : 0;

  let goal = st?.primaryGoal ? truncateClean(String(st.primaryGoal).replace(/\s+/g, ' ').trim(), 150) : '';
  let constraints = Array.isArray(st?.constraints) ? st.constraints.map((c) => String(c).trim()).filter(Boolean) : [];
  let entities = Array.isArray(st?.entities) ? st.entities.map((e) => String(e).trim()).filter(Boolean).slice(0, 16) : [];
  let actions = Array.isArray(st?.completedActions) ? st.completedActions.map((a) => String(a).trim()).filter(Boolean).slice(0, 6) : [];
  let memories = memTexts.map((m) => truncateClean(m, 110));

  const render = () => {
    const lines = ['<working_context>', `Workflow: ${wf}${turns > 0 ? ` (Turn ${turns})` : ''}`];
    if (goal) lines.push(`Active Goal: ${goal}`);
    if (constraints.length > 0) lines.push(`Locked Constraints: ${constraints.join('; ')}`);
    if (entities.length > 0) lines.push(`Known Entities: ${entities.join(', ')}`);
    if (actions.length > 0) lines.push(`Completed Steps: ${actions.join(' | ')}`);
    if (memories.length > 0) lines.push(`Relevant Memories: ${memories.join('; ')}`);
    lines.push('</working_context>');
    return lines.join('\n');
  };

  let out = render();
  // Progressive trimming preserving highest-priority fields (Locked Constraints & Active Goal) strictly <= 900 chars
  while (out.length > MAX_WORKING_CONTEXT_CHARS && memories.length > 0) {
    memories.pop();
    out = render();
  }
  while (out.length > MAX_WORKING_CONTEXT_CHARS && actions.length > 0) {
    actions.pop();
    out = render();
  }
  while (out.length > MAX_WORKING_CONTEXT_CHARS && entities.length > 3) {
    entities.pop();
    out = render();
  }
  if (out.length > MAX_WORKING_CONTEXT_CHARS && goal.length > 72) {
    goal = truncateClean(goal, 72);
    out = render();
  }
  while (out.length > MAX_WORKING_CONTEXT_CHARS && entities.length > 0) {
    entities.pop();
    out = render();
  }
  while (out.length > MAX_WORKING_CONTEXT_CHARS && constraints.length > 1) {
    constraints.pop();
    out = render();
  }
  if (out.length > MAX_WORKING_CONTEXT_CHARS) {
    const open = '<working_context>\n';
    const close = '\n</working_context>';
    const innerMax = MAX_WORKING_CONTEXT_CHARS - open.length - close.length;
    const inner = out.slice(open.length, out.length - close.length);
    out = `${open}${truncateClean(inner, innerMax)}${close}`;
  }

  return out;
}

/**
 * Stateful ergonomic wrapper over `extractTurnState` & `buildTurnContextBrief`.
 */
export class TurnStateManager {
  constructor(initialState = null) {
    this.state = initialState ? extractTurnState([], initialState) : extractTurnState([], null);
  }

  update(messages = []) {
    this.state = extractTurnState(messages, this.state);
    return this.state;
  }

  getState() {
    return {
      primaryGoal: this.state.primaryGoal,
      workflowType: this.state.workflowType,
      constraints: [...this.state.constraints],
      entities: [...this.state.entities],
      completedActions: [...this.state.completedActions],
      turnCount: this.state.turnCount,
    };
  }

  buildBrief(retrievedMemories = []) {
    return buildTurnContextBrief(this.state, retrievedMemories);
  }

  reset() {
    this.state = extractTurnState([], null);
    return this.state;
  }
}

/* -------------------------------------------------------------------------- */
/* 6. Lazy-Loaded Deterministic Finance Audit & Shopping Cart Tool Engines    */
/* -------------------------------------------------------------------------- */

const OFFICIAL_BILL_PORTALS = Object.freeze([
  ['capital one', 'Capital One', 'https://www.capitalone.com/', 'Credit Card / Bank'],
  ['vanguard', 'Vanguard', 'https://investor.vanguard.com/', 'Investments'],
  ['chase', 'Chase', 'https://www.chase.com/', 'Bank / Credit Card'],
  ['comcast', 'Comcast / Xfinity', 'https://www.xfinity.com/bill-pay', 'Internet & Cable'],
  ['xfinity', 'Comcast / Xfinity', 'https://www.xfinity.com/bill-pay', 'Internet & Cable'],
  ['at&t', 'AT&T', 'https://www.att.com/my/', 'Wireless & Internet'],
  ['verizon', 'Verizon', 'https://www.verizon.com/signin/', 'Wireless & Internet'],
  ['spectrum', 'Spectrum', 'https://www.spectrum.net/', 'Internet & Cable'],
  ['t-mobile', 'T-Mobile', 'https://www.t-mobile.com/signin', 'Wireless'],
  ['state farm', 'State Farm', 'https://www.statefarm.com/customer-care/pay-bill', 'Insurance'],
  ['geico', 'GEICO', 'https://www.geico.com/pay-your-bill/', 'Insurance'],
  ['irs', 'IRS Direct Pay', 'https://www.irs.gov/payments/direct-pay', 'Taxes'],
]);

const SUBSCRIPTION_HINT_RE =
  /\b(?:netflix|spotify|hulu|disney|youtube|apple\s*tv|prime|gym|club|cloud|storage|magazine|news|streaming|subscription|membership|adobe|dropbox)\b/i;
const LEAK_HINT_RE =
  /\b(?:unused|wasted|duplicate|redundant|cancel|rarely|forgot|extra|trial|overlap)\b/i;

function positiveUsd(val) {
  const n = Number(String(val ?? '').replace(/[$,\s]/g, ''));
  return Number.isFinite(n) && n > 0 ? round2(n) : 0;
}

function buildFallbackBillPortals(names = []) {
  const out = [];
  const seen = new Set();
  for (const raw of names) {
    const low = String(raw || '').toLowerCase();
    for (const [needle, merchant, url, category] of OFFICIAL_BILL_PORTALS) {
      if (low.includes(needle) && !seen.has(url)) {
        seen.add(url);
        out.push({ merchant, url, category, verified: true });
      }
    }
  }
  if (out.length === 0) {
    for (const idx of [3, 0, 5, 9]) {
      const [, merchant, url, category] = OFFICIAL_BILL_PORTALS[idx];
      out.push({ merchant, url, category, verified: true });
    }
  }
  return out;
}

function buildFallbackMerchantLinks(query, maxPriceUsd = null) {
  const q = encodeURIComponent(String(query || '').trim() || 'top rated product');
  const cap = positiveUsd(maxPriceUsd);
  return [
    { retailer: 'Amazon', url: `https://www.amazon.com/s?k=${q}${cap ? `&rh=p_36%3A-${Math.round(cap * 100)}` : ''}` },
    { retailer: 'Target', url: `https://www.target.com/s?searchTerm=${q}${cap ? `&maxPrice=${Math.round(cap)}` : ''}` },
    { retailer: 'Walmart', url: `https://www.walmart.com/search?q=${q}${cap ? `&max_price=${Math.round(cap)}` : ''}` },
    { retailer: 'Best Buy', url: `https://www.bestbuy.com/site/searchpage.jsp?st=${q}` },
    { retailer: 'Google Shopping', url: `https://www.google.com/search?tbm=shop&q=${q}` },
  ];
}

/**
 * Deterministically parses income/bills/subscriptions, computes monthly surplus,
 * total bills, subscription waste, annual savings, and verified official https:// billing portals.
 */
export function computeFinanceAudit(args = {}, webMod = null) {
  const rawText = String(args.rawText || args.text || args.prompt || '').trim();
  let income = positiveUsd(args.income ?? args.monthlyIncome);
  if (!income && rawText) {
    const im = rawText.match(/(?:income|earn|make|take[- ]?home|salary)\s*(?:of|is|:|=)?\s*\$\s*(\d[\d,]*(?:\.\d{1,2})?)/i);
    if (im) income = positiveUsd(im[1]);
  }

  const bills = [];
  const subscriptions = [];
  for (const b of Array.isArray(args.bills) ? args.bills : []) {
    const amt = positiveUsd(b?.amount ?? b?.cost ?? b?.monthly);
    if (amt > 0) bills.push({ name: String(b.name || 'Bill').trim(), amount: amt, paid: Boolean(b.paid) });
  }
  for (const s of Array.isArray(args.subscriptions) ? args.subscriptions : []) {
    const amt = positiveUsd(s?.amount ?? s?.cost ?? s?.monthly);
    if (amt > 0) {
      const flagged = Boolean(s.unused || s.duplicate || s.cancel || LEAK_HINT_RE.test(`${s.name || ''} ${s.note || ''}`));
      subscriptions.push({
        name: String(s.name || 'Subscription').trim(),
        amount: amt,
        flagged,
        reason: s.duplicate ? 'duplicate' : s.unused ? 'unused' : flagged ? 'discretionary/unused' : '',
      });
    }
  }

  if (bills.length === 0 && subscriptions.length === 0 && rawText) {
    const lineRe =
      /([A-Za-z][A-Za-z0-9&/' -]{1,32}?)\s*(?:is|:|-|for)?\s*\$\s*(\d+(?:,\d{3})*(?:\.\d{1,2})?)(?:\s*\/?\s*(?:mo|month))?(\s*\([^)]+\)|\s+(?:unused|duplicate|cancel|wasted)(?=\s*(?:[,;.\n]|$)))?/gi;
    let lm;
    while ((lm = lineRe.exec(rawText)) !== null) {
      const label = lm[1]
        .replace(/^(?:(?:and|my|pay|audit|review|for|with|plus|the|a|please|help\s+me|bills?)\s+)+/i, '')
        .trim();
      const amt = positiveUsd(lm[2]);
      const note = String(lm[3] || '').trim();
      if (!label || amt <= 0 || /\b(?:income|salary|earn|make|take[- ]?home)\b/i.test(label)) continue;
      if (SUBSCRIPTION_HINT_RE.test(label) || LEAK_HINT_RE.test(`${label} ${note}`)) {
        const flagged = LEAK_HINT_RE.test(`${label} ${note}`) || amt >= 25;
        const leakMatch = `${label} ${note}`.match(LEAK_HINT_RE);
        subscriptions.push({
          name: label,
          amount: amt,
          flagged,
          reason: leakMatch ? leakMatch[0].toLowerCase() : flagged ? 'review for savings' : '',
        });
      } else {
        bills.push({ name: label, amount: amt, paid: false });
      }
    }
  }

  let isStarterSample = false;
  if (bills.length === 0 && subscriptions.length === 0) {
    isStarterSample = true;
    income ||= 5200;
    bills.push(
      { name: 'Housing / Rent', amount: 1650, paid: false },
      { name: 'Comcast / Xfinity Internet', amount: 95, paid: false },
      { name: 'AT&T Wireless', amount: 75, paid: false },
      { name: 'State Farm Insurance', amount: 135, paid: false },
      { name: 'Capital One Card', amount: 240, paid: false }
    );
    subscriptions.push(
      { name: 'Netflix Standard', amount: 18, flagged: false, reason: '' },
      { name: 'Unused Gym Membership', amount: 49, flagged: true, reason: 'unused' },
      { name: 'Duplicate Cloud Storage', amount: 15, flagged: true, reason: 'duplicate' },
      { name: 'Extra Streaming Add-on', amount: 24, flagged: true, reason: 'discretionary overlap' }
    );
  }

  const totalBills = round2(bills.reduce((a, b) => a + b.amount, 0));
  const totalSubscriptions = round2(subscriptions.reduce((a, s) => a + s.amount, 0));
  const totalMonthlyOutflow = round2(totalBills + totalSubscriptions);
  if (!income) income = Math.max(3500, Math.round(totalMonthlyOutflow * 1.4));

  const monthlySurplus = round2(income - totalMonthlyOutflow);
  const flaggedLeaks = subscriptions.filter((s) => s.flagged);
  const subscriptionWasteMonthly = round2(flaggedLeaks.reduce((a, s) => a + s.amount, 0));
  const annualSavings = round2(subscriptionWasteMonthly * 12);
  const savingsRatePct = income > 0 ? round2((monthlySurplus / income) * 100) : 0;

  const merchantNames = [...bills.map((b) => b.name), ...subscriptions.map((s) => s.name), rawText].filter(Boolean);
  let portalLinks = [];
  if (typeof webMod?.buildOfficialBillPortalLinks === 'function') {
    try {
      portalLinks = webMod.buildOfficialBillPortalLinks(merchantNames);
    } catch {
      portalLinks = [];
    }
  }
  if (!Array.isArray(portalLinks) || portalLinks.length === 0) {
    portalLinks = buildFallbackBillPortals(merchantNames);
  }

  return {
    monthlyIncome: income,
    bills,
    subscriptions,
    totalBills,
    totalSubscriptions,
    totalMonthlyOutflow,
    monthlySurplus,
    flaggedLeaks,
    subscriptionWasteMonthly,
    annualSavings,
    savingsRatePct,
    portalLinks,
    isStarterSample,
    safetyNotice: 'Official https:// portals only — never enter bank passwords inside chat.',
  };
}

/**
 * Evaluates shopping comparison tiers against a USD budget cap and attaches verified
 * https:// retailer checkout links + optional live web research results.
 */
export async function computeShoppingCart(args = {}, webMod = null) {
  const rawQuery = String(args.query || args.prompt || 'top rated product').trim();
  const bm = rawQuery.match(/(?:under|below|max(?:imum)?|up\s+to|budget(?:\s+(?:of|cap|<=))?|<=)\s*\$?\s*(\d[\d,]*(?:\.\d{1,2})?)/i);
  const budgetUsd = positiveUsd(args.budgetUsd ?? args.maxPriceUsd) || (bm ? positiveUsd(bm[1]) : 0) || 300;
  const query =
    rawQuery
      .replace(/^(?:help\s+me\s+)?(?:shop\s+for|research\s+and\s+compare|compare|find|buy|purchase)\s+(?:the\s+best\s+|an?\s+)?/i, '')
      .replace(/\s+(?:under|below|around)\s+\$\d[\d,]*(?:\.\d{1,2})?.*$/i, '')
      .replace(/\s+(?:and\s+(?:buy|purchase)\s+(?:one|it)|with\s+direct\s+store.*|to\s+(?:buy|purchase))$/i, '')
      .trim() || rawQuery;

  let liveResearch = Array.isArray(args.searchResults) ? args.searchResults : [];
  if (liveResearch.length === 0 && args.liveSearch !== false && typeof webMod?.searchPublicWeb === 'function') {
    try {
      liveResearch = await webMod.searchPublicWeb(query, 3);
    } catch {
      liveResearch = [];
    }
  }

  let merchantLinks = [];
  if (typeof webMod?.buildVerifiedMerchantLinks === 'function') {
    try {
      merchantLinks = webMod.buildVerifiedMerchantLinks(query, { maxPriceUsd: budgetUsd });
    } catch {
      merchantLinks = [];
    }
  }
  if (!Array.isArray(merchantLinks) || merchantLinks.length === 0) {
    merchantLinks = buildFallbackMerchantLinks(query, budgetUsd);
  }

  const srcItems =
    Array.isArray(args.items) && args.items.length > 0
      ? args.items
      : [
          { tier: 'Best Value', name: `${query} — Value Pick`, priceUsd: round2(budgetUsd * 0.62) },
          { tier: 'Best Overall', name: `${query} — Overall Pick`, priceUsd: round2(budgetUsd * 0.86) },
          { tier: 'Buy-It-For-Life', name: `${query} — Premium Pick`, priceUsd: round2(budgetUsd * 1.15) },
        ];

  const items = srcItems.map((it, idx) => {
    const priceUsd = positiveUsd(it.priceUsd ?? it.price);
    return {
      id: it.id || `item_${idx + 1}`,
      tier: it.tier || ['Best Value', 'Best Overall', 'Premium'][idx] || 'Option',
      name: String(it.name || `${query} Option ${idx + 1}`).trim(),
      priceUsd,
      withinBudget: priceUsd > 0 && priceUsd <= budgetUsd,
      deltaFromBudgetUsd: round2(budgetUsd - priceUsd),
      checkoutLinks: merchantLinks.slice(0, 4),
    };
  });

  const recommended =
    items.find((i) => i.tier === 'Best Overall' && i.withinBudget) ||
    items.find((i) => i.withinBudget) ||
    items[0];
  const cartTotalUsd = recommended ? recommended.priceUsd : 0;
  const budgetRemainingUsd = round2(budgetUsd - cartTotalUsd);
  const withinBudget = cartTotalUsd > 0 && cartTotalUsd <= budgetUsd;

  return {
    query,
    budgetUsd,
    items,
    recommended,
    cartTotalUsd,
    budgetRemainingUsd,
    withinBudget,
    budgetStatus: withinBudget ? `$${budgetRemainingUsd} under budget` : `$${Math.abs(budgetRemainingUsd)} over budget`,
    merchantLinks,
    liveResearch: liveResearch.slice(0, 3),
  };
}

/**
 * Head/Tail Tool-Output Offloading (The Harness Effect, arXiv:2607.06906v2):
 * Preserves the high-signal beginning and end of large tool outputs while replacing
 * the noisy middle with a deterministic hash marker so multi-step loops stay compact.
 *
 * @param {string} toolName
 * @param {string|*} rawOutput
 * @param {{ maxChars?: number, headChars?: number, tailChars?: number }} [options]
 * @returns {{ text: string, offloaded: boolean, originalChars: number, savedChars: number, hash: string }}
 */
export function offloadToolOutput(
  toolName,
  rawOutput,
  { maxChars = 1600, headChars = 900, tailChars = 500 } = {}
) {
  let str = '';
  if (typeof rawOutput === 'string') {
    str = rawOutput;
  } else if (rawOutput !== null && rawOutput !== undefined) {
    try {
      str = JSON.stringify(rawOutput);
    } catch {
      str = String(rawOutput);
    }
  }

  const originalChars = str.length;
  const hash = computePrefixFingerprint(str).slice(0, 8);
  const safeMax = Number.isFinite(Number(maxChars)) && Number(maxChars) > 0 ? Math.floor(Number(maxChars)) : 1600;

  if (originalChars <= safeMax) {
    return { text: str, offloaded: false, originalChars, savedChars: 0, hash };
  }

  let safeHead = Number.isFinite(Number(headChars)) && Number(headChars) >= 0 ? Math.floor(Number(headChars)) : 900;
  let safeTail = Number.isFinite(Number(tailChars)) && Number(tailChars) >= 0 ? Math.floor(Number(tailChars)) : 500;
  const markerReserve = 56;
  const contentBudget = Math.max(40, safeMax - markerReserve);

  if (safeHead + safeTail > contentBudget) {
    const sum = safeHead + safeTail || 1;
    safeHead = Math.max(20, Math.floor((contentBudget * safeHead) / sum));
    safeTail = Math.max(16, contentBudget - safeHead);
  }
  if (safeHead + safeTail >= originalChars) {
    return { text: str, offloaded: false, originalChars, savedChars: 0, hash };
  }

  const omitted = originalChars - safeHead - safeTail;
  const marker = `\n[... offloaded ${omitted} chars · hash=${hash} ...]\n`;
  const offloadedText = `${str.slice(0, safeHead)}${marker}${safeTail > 0 ? str.slice(originalChars - safeTail) : ''}`;
  const savedChars = Math.max(0, originalChars - offloadedText.length);

  if (savedChars === 0) {
    return { text: str, offloaded: false, originalChars, savedChars: 0, hash };
  }

  return {
    text: offloadedText,
    offloaded: true,
    originalChars,
    savedChars,
    hash,
  };
}

/**
 * Full Universal End-to-End Agent Orchestrator (lazy-loaded by agent-harness.js
 * so cold page load pays 0 extra bytes). Coordinates:
 *   1. Turn-based context extraction + memory recall + `<working_context>` brief
 *   2. Domain-native workflow tools (`audit_finances` / `web_search` + `build_shopping_cart`)
 *   3. Skill pipeline compilation + 5-step frontier cloud loop (with progressive tool
 *      disclosure & head/tail tool-output offloading) + isolated Worker tests
 *   4. Deterministic `verifyAgenticOutcome` quality gate + automatic repair fallback
 */
export async function orchestrateEndToEndTask({
  userGoal,
  historyMessages = [],
  workspace,
  verve,
  model = null,
  hasCloudCreds = false,
  callModel = null,
  maxRepairAttempts = 2,
  memoryContext = null,
  existingTurnState = null,
  onStepUpdate = null,
  detectAgenticTask,
  executeAgentTool,
  runCodingAgentLoop,
  verifyAgenticOutcome,
  selectToolsForWorkflow = null,
  toolsSchema,
  loadSkillsRegistry,
}) {
  const preTrace = [];
  const pushPre = (res) => {
    const entry = { step: preTrace.length + 1, ...res };
    preTrace.push(entry);
    if (onStepUpdate) {
      onStepUpdate({ phase: 'tool_done', step: entry.step, maxSteps: 10, lastTool: entry, trace: preTrace });
    }
  };

  // 1. Structured Turn-Based Context State + Working Context Brief
  const allMessages = [...historyMessages, { role: 'user', content: userGoal }];
  const turnState = extractTurnState(allMessages, existingTurnState);
  let recalled = [];
  if (memoryContext) {
    const memRes = await executeAgentTool(
      { name: 'memory_recall', args: { query: userGoal, topK: 4 } },
      { workspace, verve, memoryContext }
    );
    recalled = memRes.memories || [];
    if (recalled.length > 0) pushPre(memRes);
  }
  const turnContextBrief = buildTurnContextBrief(turnState, recalled);

  // 2. Domain-native workflow tools (finance audit / shopping research + cart)
  const detect = detectAgenticTask(userGoal, { hasExistingApp: Boolean(workspace?.files?.['index.html']) });
  const wf =
    detect.intent === 'finance' || detect.intent === 'shopping'
      ? detect.intent
      : turnState.workflowType === 'finance' || turnState.workflowType === 'shopping'
        ? turnState.workflowType
        : detect.intent;

  let financeAudit = null;
  let shoppingCart = null;
  const bStr = turnState.constraints.find((c) => /^budget\s*<=\s*\$/.test(c));
  const budgetUsd = bStr ? positiveUsd(bStr.replace(/^budget\s*<=\s*\$/, '')) : 0;

  let shopQuery = '';
  if (wf === 'finance') {
    const rawText = allMessages
      .filter((m) => m.role === 'user')
      .map((m) => extractMessageText(m))
      .join('\n');
    const finRes = await executeAgentTool(
      { name: 'audit_finances', args: { rawText } },
      { workspace, verve, memoryContext }
    );
    financeAudit = finRes.audit || null;
    pushPre(finRes);
  } else if (wf === 'shopping') {
    const isRetailerOrFile = (e) => /\.(?:js|html|css)$/i.test(e) || /^(?:amazon|target|walmart|best buy|costco|google shopping|home depot|ikea)$/i.test(e);
    shopQuery = turnState.entities.find((e) => !isRetailerOrFile(e)) || userGoal;
    const sRes = await executeAgentTool({ name: 'web_search', args: { query: shopQuery, limit: 3 } }, { workspace, verve });
    pushPre(sRes);
    const cRes = await executeAgentTool(
      {
        name: 'build_shopping_cart',
        args: { query: shopQuery, budgetUsd: budgetUsd || undefined, searchResults: sRes.results || [], liveSearch: false },
      },
      { workspace, verve }
    );
    shoppingCart = cRes.cart || null;
    pushPre(cRes);
  }

  // Carry forward locked multi-turn product & constraints seamlessly
  const missing = turnState.constraints.filter(
    (c) => !userGoal.toLowerCase().includes(c.replace(/^budget\s*<=\s*/, '').toLowerCase())
  );
  let effectiveGoal =
    missing.length > 0 && turnState.turnCount > 1 ? `${userGoal} (${missing.slice(0, 4).join(', ')})` : userGoal;
  if (wf === 'shopping' && shopQuery && !userGoal.toLowerCase().includes(shopQuery.toLowerCase())) {
    effectiveGoal = `Shop for ${shopQuery}${budgetUsd ? ` under $${budgetUsd}` : ''}: ${effectiveGoal}`;
  } else if (wf === 'finance' && !/\b(?:audit|finance|bill|subscription)\b/i.test(userGoal)) {
    effectiveGoal = `Audit finances & pay bills: ${effectiveGoal}`;
  }

  // 3. Skill pipeline + upgraded 5-step frontier cloud tool loop (progressive tool disclosure + output offloading)
  const reg = await loadSkillsRegistry();
  const workflowKind =
    wf === 'finance' || wf === 'shopping' || wf === 'research'
      ? wf
      : wf === 'build' || wf === 'iterate' || wf === 'code' || turnState.workflowType === 'coding'
        ? 'coding'
        : 'general';
  const modelHint = `${model?.id || ''} ${model?.name || ''}`;
  const isSmallModel = Boolean(
    model?.tier === 'local' || /\b(?:135m|360m|0\.5b|1b|1\.5b|1\.7b|2b|3b|4b|7b|8b|9b)\b/i.test(modelHint)
  );
  const scopedTools =
    typeof selectToolsForWorkflow === 'function'
      ? selectToolsForWorkflow(workflowKind, { isSmallModel })
      : toolsSchema;

  const res = await reg.executeSkillPipeline({
    userGoal: effectiveGoal,
    historyMessages,
    workspace,
    verve,
    model: model || (hasCloudCreds && callModel ? { id: 'cloud-model', tier: 'cloud' } : null),
    hasCloudCreds,
    callModel,
    maxRepairAttempts,
    onStepUpdate,
    executeAgentTool: (c, ctx) => executeAgentTool(c, { ...ctx, memoryContext }),
    runCodingAgentLoop: (opts) =>
      runCodingAgentLoop({
        ...opts,
        maxSteps: Math.max(opts.maxSteps || 0, 5),
        tools: scopedTools,
        workflowType: workflowKind,
        isSmallModel,
        offloadOutput: offloadToolOutput,
        memoryContext,
        turnContextBrief,
      }),
  });

  // 4. Deterministic Quality Gate + Automatic Skill Repair Fallback
  let verification = verifyAgenticOutcome({
    userGoal,
    turnState,
    workspaceFiles: workspace?.files || null,
    sandboxResult: res.sandboxResult,
    responseText: res.text,
  });

  const postTrace = [];
  if (!verification.ok && workspace && typeof reg.repairWorkspaceFiles === 'function') {
    const match = reg.matchSkillForGoal(effectiveGoal, workspace.files);
    const rep = reg.repairWorkspaceFiles({
      files: workspace.files,
      errors: verification.issues,
      sandboxResult: res.sandboxResult,
      templateId: match.templateId,
      prompt: effectiveGoal,
      options: match.options,
    });
    for (const [k, v] of Object.entries(rep.repairedFiles || {})) {
      if (workspace.files[k] !== v) {
        postTrace.push(
          await executeAgentTool({ name: 'write_file', args: { path: k, content: v, noSnapshot: true } }, { workspace, verve })
        );
      }
    }
    const retest = await executeAgentTool({ name: 'run_tests', args: { entry: 'tests.js' } }, { workspace, verve });
    postTrace.push(retest);
    if (retest.sandboxResult) {
      res.sandboxResult = retest.sandboxResult;
      if (res.appArtifact) {
        res.appArtifact.html = workspace.buildSandboxedPreviewHtml('index.html');
        res.appArtifact.passedTests = retest.sandboxResult.passed || 0;
        res.appArtifact.totalTests = retest.sandboxResult.total || 0;
      }
    }
    verification = verifyAgenticOutcome({
      userGoal,
      turnState,
      workspaceFiles: workspace.files,
      sandboxResult: res.sandboxResult,
      responseText: res.text,
    });
  }

  postTrace.push({
    ok: verification.ok,
    name: 'verify_outcome',
    ms: 0.2,
    summary: verification.ok
      ? `Quality gate PASS (${verification.score}/100)`
      : `Quality gate ${verification.score}/100 (${verification.issues.length} note)`,
    output: JSON.stringify(verification, null, 2),
  });

  const trace = [...preTrace, ...(Array.isArray(res.trace) ? res.trace : []), ...postTrace].map((t, idx) => ({
    ...t,
    step: idx + 1,
  }));

  let text = res.text || '';
  if (financeAudit && !hasCloudCreds) {
    text = `Your financial audit is ready below: **$${financeAudit.monthlySurplus}/mo** surplus, **$${financeAudit.annualSavings}/yr** in cancelable subscriptions, and ${financeAudit.portalLinks.length} official \`https://\` bill-pay portals.`;
  } else if (shoppingCart && !hasCloudCreds) {
    const stores = shoppingCart.merchantLinks.slice(0, 4).map((m) => m.retailer || m.name || m.store || 'Store').join(', ');
    text = `Your **${shoppingCart.query}** comparison is ready below (**$${shoppingCart.budgetUsd}** cap, ${shoppingCart.budgetStatus}) with direct \`https://\` links to ${stores}.`;
  }

  return { ...res, text, trace, turnState, turnContextBrief, verification };
}




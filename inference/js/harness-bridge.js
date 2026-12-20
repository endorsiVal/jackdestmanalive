/**
 * Freedom AI — Zero-API "Use Your Own Subscription" (BYOS) Harness Bridge.
 *
 * Lets users who already pay for ChatGPT, Claude, or Gemini / Antigravity
 * leverage Freedom AI's Code Studio, Verve WASM search, isolated Web Worker
 * test runner, sandboxed Live Preview, and atomic Undo snapshots — with zero
 * extra API cost and zero credential scraping or ToS violations.
 */

const MAX_PACKET_BYTES = 32 * 1024;
const SAFE_SEGMENT_RE = /^[A-Za-z0-9._-]+$/;
const ALLOWED_TOOL_NAMES = new Set(['write_file', 'patch_file']);

const utf8Encoder = new TextEncoder();

export const HARNESS_PROVIDERS = Object.freeze([
  {
    id: 'chatgpt',
    label: 'ChatGPT / OpenAI Sub',
    url: 'https://chatgpt.com',
    kind: 'web-sub',
    note: 'Paste the packet into ChatGPT, then bring the reply back to patch & test locally.',
  },
  {
    id: 'claude',
    label: 'Claude Sub',
    url: 'https://claude.ai',
    kind: 'web-sub',
    note: 'Works cleanly with Claude Sonnet / Opus web chats using XML or fenced file blocks.',
  },
  {
    id: 'gemini',
    label: 'Gemini / Antigravity Sub',
    url: 'https://gemini.google.com',
    kind: 'web-sub',
    note: 'Use your existing Gemini or Antigravity session with zero extra API billing.',
  },
  {
    id: 'aistudio',
    label: 'Google AI Studio (Free API)',
    url: 'https://aistudio.google.com/apikey',
    kind: 'free-api',
    note: 'Optional official free-tier Gemini API key for direct in-app streaming.',
  },
  {
    id: 'openrouter',
    label: 'OpenRouter (Free PKCE / 28 Models)',
    url: 'https://openrouter.ai',
    kind: 'router',
    note: 'Optional 1-click OAuth PKCE router with $0.00 free models and 0%-margin paid routing.',
  },
]);

function byteLen(str) {
  return utf8Encoder.encode(String(str || '')).byteLength;
}

function truncateUtf8(str, maxBytes, suffix = '\n... [truncated for 32 KB packet limit]') {
  const s = String(str ?? '');
  if (maxBytes <= 0) return '';
  if (byteLen(s) <= maxBytes) return s;
  const target = Math.max(0, maxBytes - byteLen(suffix));
  if (target === 0) return '';
  let lo = 0;
  let hi = s.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (byteLen(s.slice(0, mid)) <= target) lo = mid;
    else hi = mid - 1;
  }
  let end = lo;
  if (end > 0) {
    const code = s.charCodeAt(end - 1);
    if (code >= 0xd800 && code <= 0xdbff) end -= 1;
  }
  return s.slice(0, end) + suffix;
}

function chooseFence(content) {
  const matches = String(content || '').match(/`+/g);
  let maxTicks = 2;
  if (matches) {
    for (const m of matches) {
      if (m.length > maxTicks) maxTicks = m.length;
    }
  }
  return '`'.repeat(Math.max(3, maxTicks + 1));
}

function langForPath(path) {
  const low = String(path || '').toLowerCase();
  if (low.endsWith('.js') || low.endsWith('.mjs') || low.endsWith('.cjs')) return 'js';
  if (low.endsWith('.ts') || low.endsWith('.tsx')) return 'ts';
  if (low.endsWith('.jsx')) return 'jsx';
  if (low.endsWith('.html') || low.endsWith('.htm')) return 'html';
  if (low.endsWith('.css')) return 'css';
  if (low.endsWith('.json')) return 'json';
  if (low.endsWith('.py')) return 'py';
  if (low.endsWith('.md')) return 'md';
  if (low.endsWith('.xml') || low.endsWith('.svg')) return 'xml';
  if (low.endsWith('.sh')) return 'sh';
  return 'txt';
}

/**
 * Strictly validates a relative workspace file path.
 * Rejects path traversal (`..`), leading `/`, drive letters, backslashes, URLs, and odd chars.
 *
 * @param {string} rawPath
 * @returns {string | null}
 */
export function validateSafeWorkspacePath(rawPath) {
  if (typeof rawPath !== 'string') return null;
  const trimmed = rawPath.trim().replace(/^["']|["']$/g, '').trim();
  if (!trimmed || trimmed.length > 200) return null;
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) return null;
  if (trimmed.includes('\\')) return null;
  if (trimmed.startsWith('/') || trimmed.startsWith('~')) return null;
  if (trimmed.endsWith('/')) return null;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) return null; // URL schemes or Windows drive letters
  if (trimmed.includes('..')) return null;

  const segments = trimmed.split('/');
  for (const seg of segments) {
    if (!seg || seg === '.' || seg === '..') return null;
    if (!SAFE_SEGMENT_RE.test(seg)) return null;
  }
  return segments.join('/');
}

/**
 * Builds a compact, self-contained Context Packet (<= 32 KB UTF-8) ready to paste
 * into any consumer AI subscription chat. Prioritizes Verve search matches first.
 *
 * @param {object} opts
 * @param {string} opts.goal
 * @param {object} opts.workspace
 * @param {object | null} [opts.verve]
 * @param {string} [opts.lastTestSummary]
 * @param {string} [opts.providerName]
 * @returns {string}
 */
export function buildHarnessContextPacket({
  goal = '',
  workspace,
  verve = null,
  lastTestSummary = '',
  providerName = 'your AI subscription',
} = {}) {
  const cleanGoal = String(goal || '').trim() || 'Inspect the workspace and propose clean, tested improvements.';
  const cleanProvider = String(providerName || 'your AI subscription').trim();
  const cleanTestSummary = String(lastTestSummary || '').trim();
  const filesMap = workspace && typeof workspace.files === 'object' && workspace.files ? workspace.files : {};
  const projectName = workspace?.projectName || 'Freedom AI Workspace';
  const allPaths = Object.keys(filesMap).sort();

  // Order files by Verve WASM relevance first when a goal is provided.
  const rankedPaths = [];
  const seen = new Set();
  if (cleanGoal && typeof workspace?.searchWorkspace === 'function') {
    try {
      const searchRes = workspace.searchWorkspace(cleanGoal, verve);
      const hits = Array.isArray(searchRes?.hits) ? searchRes.hits : [];
      for (const h of hits) {
        if (h && typeof h.path === 'string' && h.path in filesMap && !seen.has(h.path)) {
          seen.add(h.path);
          rankedPaths.push(h.path);
        }
      }
    } catch {
      // Fall back to alphabetical order if search fails.
    }
  }
  for (const p of allPaths) {
    if (!seen.has(p)) {
      seen.add(p);
      rankedPaths.push(p);
    }
  }

  const manifestLines = allPaths.length
    ? allPaths.map((p) => {
        const lines = String(filesMap[p] ?? '').split('\n').length;
        return `- ${p} (${lines} lines)`;
      })
    : ['- (workspace is currently empty)'];

  const headerParts = [
    `# Freedom AI Code Studio — Context Packet`,
    '',
    `You are helping me edit **${projectName}** via **${cleanProvider}**.`,
    `I will paste your reply straight back into Freedom AI's local Code Studio, which auto-applies your file edits with an atomic Undo checkpoint and runs unit tests in an isolated Web Worker sandbox.`,
    '',
    '## Task Goal',
    cleanGoal,
    '',
    '## Workspace Files',
    ...manifestLines,
    '',
  ];

  if (cleanTestSummary) {
    headerParts.push(
      '## Latest Sandbox / Test Output',
      '```text',
      truncateUtf8(cleanTestSummary, 3500, '\n... [test log truncated]'),
      '```',
      ''
    );
  }

  const footer = [
    '## Reply Format (Required for 1-Click Auto-Apply)',
    'Return ONLY the files you want to create or modify using either format below:',
    '',
    'Option A — XML `<tool>` blocks (best for targeted patches or full writes):',
    '```xml',
    '<tool name="patch_file" path="app.js">{"find":"exact old snippet","replace":"new snippet"}</tool>',
    '<tool name="write_file" path="utils.js"><![CDATA[',
    '// complete file contents',
    ']]></tool>',
    '```',
    '',
    'Option B — Standard Markdown fenced code blocks labeled with a filename:',
    '- ```` ```js file="app.js" ````',
    '- ```` ```js:app.js ````',
    '- Or put `// file: app.js` (or `<!-- file: index.html -->`) on the very first line inside the block.',
    '',
    'Keep edits minimal, safe, and free of placeholder TODOs. Update `tests.js` if you change logic.',
  ].join('\n');

  const header = headerParts.join('\n') + '## Current File Contents (Most Relevant First)\n\n';
  const reserveBytes = byteLen(header) + byteLen(footer) + 128;
  let remaining = Math.max(0, MAX_PACKET_BYTES - reserveBytes);

  const fileSections = [];
  const omitted = [];

  for (const path of rankedPaths) {
    const content = String(filesMap[path] ?? '');
    const fence = chooseFence(content);
    const lang = langForPath(path);
    const blockHeader = `### ${path}\n${fence}${lang} file="${path}"\n`;
    const blockFooter = `\n${fence}\n\n`;
    const fullBlock = blockHeader + content + blockFooter;
    const fullBytes = byteLen(fullBlock);

    if (fullBytes <= remaining) {
      fileSections.push(fullBlock);
      remaining -= fullBytes;
      continue;
    }

    const overhead = byteLen(blockHeader) + byteLen(blockFooter);
    if (remaining > overhead + 240) {
      const snippet = truncateUtf8(content, remaining - overhead);
      fileSections.push(blockHeader + snippet + blockFooter);
      remaining = 0;
    } else {
      omitted.push(path);
    }
  }

  if (omitted.length > 0) {
    fileSections.push(`_Omitted due to 32 KB packet cap: ${omitted.join(', ')}_\n\n`);
  }

  const combined = header + fileSections.join('') + footer;
  return byteLen(combined) <= MAX_PACKET_BYTES
    ? combined
    : truncateUtf8(combined, MAX_PACKET_BYTES, '\n... [packet truncated]');
}

function parseAttributes(attrStr) {
  const attrs = Object.create(null);
  const re = /([a-zA-Z_:][a-zA-Z0-9_.:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
  let m;
  while ((m = re.exec(attrStr)) !== null) {
    attrs[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4] ?? '';
  }
  return attrs;
}

function unwrapCdata(rawBody) {
  const trimmed = String(rawBody ?? '').trim();
  const cdataMatch = trimmed.match(/^<!\[CDATA\[([\s\S]*?)\]\]>$/);
  if (cdataMatch) {
    return { unwrapped: cdataMatch[1], wasCdata: true };
  }
  return { unwrapped: rawBody, wasCdata: false };
}

function parseFenceHeader(infoStr, body) {
  const info = String(infoStr || '').trim();
  let candidatePath = null;
  let strippedBody = body;

  // Pattern 1: ```js file="app.js" | file='app.js' | filename="app.js" | path="app.js"
  const attrMatch = info.match(/(?:^|\s)(?:file|filename|path)\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s"']+))/i);
  if (attrMatch) {
    candidatePath = attrMatch[1] ?? attrMatch[2] ?? attrMatch[3] ?? null;
  }

  // Pattern 2: ```js:app.js (avoid matching URLs like http://...)
  if (!candidatePath) {
    const colonMatch = info.match(/^[A-Za-z0-9_+#.-]+:([^\s"'`]+)$/);
    if (colonMatch && !colonMatch[1].startsWith('//')) {
      candidatePath = colonMatch[1];
    }
  }

  // Pattern 3: First-line file comment (// file: app.js, /* file: app.js */, <!-- file: index.html -->, # file: main.py)
  if (!candidatePath && typeof body === 'string') {
    const firstNl = body.indexOf('\n');
    const firstLine = (firstNl >= 0 ? body.slice(0, firstNl) : body).trim();
    const commentMatch = firstLine.match(
      /^(?:\/\/\s*(?:file|filename|path)\s*:\s*([^\s]+)|\/\*\s*(?:file|filename|path)\s*:\s*([^\s*]+)\s*\*\/|<!--\s*(?:file|filename|path)\s*:\s*([^\s>]+?)\s*-->|#\s*(?:file|filename|path)\s*:\s*([^\s]+))$/i
    );
    if (commentMatch) {
      candidatePath = commentMatch[1] ?? commentMatch[2] ?? commentMatch[3] ?? commentMatch[4] ?? null;
      strippedBody = firstNl >= 0 ? body.slice(firstNl + 1) : '';
    }
  }

  return { candidatePath, content: strippedBody };
}

function isRangeExcluded(start, end, ranges) {
  for (const r of ranges) {
    if (start < r.end && end > r.start) return true;
  }
  return false;
}

/**
 * Extracts validated `write_file` and `patch_file` operations from an external AI reply.
 * Supports `<tool>` XML/JSON blocks and filename-labeled Markdown fenced blocks.
 * Strictly rejects unsafe paths (`..`, leading `/`, schemes, invalid chars).
 *
 * @param {string} replyText
 * @returns {{ operations: Array<object>, warnings: Array<string> }}
 */
export function parseExternalHarnessReply(replyText) {
  const operations = [];
  const warnings = [];
  if (typeof replyText !== 'string' || !replyText.trim()) {
    return { operations, warnings };
  }

  const source = replyText.replace(/\r\n/g, '\n');
  const consumedRanges = [];

  // Pass 1: `<tool name="..." [path="..."]>...</tool>` blocks.
  const toolRe = /<tool\s+([^>]*?)>([\s\S]*?)<\/tool>/gi;
  let tm;
  while ((tm = toolRe.exec(source)) !== null) {
    const attrs = parseAttributes(tm[1] || '');
    const toolName = String(attrs.name || '').toLowerCase().trim();
    if (!ALLOWED_TOOL_NAMES.has(toolName)) continue;

    consumedRanges.push({ start: tm.index, end: tm.index + tm[0].length });
    const { unwrapped, wasCdata } = unwrapCdata(tm[2] || '');
    const trimmedInner = String(unwrapped).trim();

    let parsedJson = null;
    if (!wasCdata && trimmedInner.startsWith('{') && trimmedInner.endsWith('}')) {
      try {
        parsedJson = JSON.parse(trimmedInner);
      } catch {
        parsedJson = null;
      }
    } else if (wasCdata && toolName === 'patch_file' && trimmedInner.startsWith('{') && trimmedInner.endsWith('}')) {
      try {
        parsedJson = JSON.parse(trimmedInner);
      } catch {
        parsedJson = null;
      }
    }

    const rawPath = attrs.path || (parsedJson && typeof parsedJson.path === 'string' ? parsedJson.path : '');
    const safePath = validateSafeWorkspacePath(rawPath);
    if (!safePath) {
      warnings.push(`Rejected unsafe or missing file path in <tool name="${toolName}">: "${String(rawPath || '').slice(0, 80)}"`);
      continue;
    }

    if (toolName === 'write_file') {
      let content = '';
      if (parsedJson && typeof parsedJson.content === 'string') {
        content = parsedJson.content;
      } else {
        // Strip leading/trailing single newline introduced by pretty XML formatting inside CDATA.
        content = String(unwrapped).replace(/^\r?\n/, '');
        if (wasCdata) content = content.replace(/\r?\n$/, '');
      }
      operations.push({ type: 'write_file', path: safePath, content });
    } else if (toolName === 'patch_file') {
      if (!parsedJson || typeof parsedJson.find !== 'string' || typeof parsedJson.replace !== 'string') {
        warnings.push(`Skipped invalid patch_file JSON for "${safePath}" (expected {"find": "...", "replace": "..."}).`);
        continue;
      }
      operations.push({
        type: 'patch_file',
        path: safePath,
        find: parsedJson.find,
        replace: parsedJson.replace,
      });
    }
  }

  // Pass 2: Fenced Markdown code blocks outside `<tool>` ranges.
  const lines = source.split('\n');
  let lineOffset = 0;
  let inFence = false;
  let fenceChar = '';
  let fenceLen = 0;
  let fenceInfo = '';
  let fenceStart = 0;
  let fenceBodyLines = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const lineStart = lineOffset;
    lineOffset += line.length + 1;

    if (!inFence) {
      const openMatch = line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
      if (openMatch && !isRangeExcluded(lineStart, lineStart + line.length, consumedRanges)) {
        inFence = true;
        fenceChar = openMatch[1][0];
        fenceLen = openMatch[1].length;
        fenceInfo = openMatch[2] || '';
        fenceStart = lineStart;
        fenceBodyLines = [];
      }
      continue;
    }

    const closeRe = new RegExp(`^ {0,3}${fenceChar}{${fenceLen},}\\s*$`);
    if (closeRe.test(line)) {
      const fenceEnd = lineStart + line.length;
      if (!isRangeExcluded(fenceStart, fenceEnd, consumedRanges)) {
        const rawBody = fenceBodyLines.join('\n');
        const { candidatePath, content } = parseFenceHeader(fenceInfo, rawBody);
        if (candidatePath !== null) {
          const safePath = validateSafeWorkspacePath(candidatePath);
          if (!safePath) {
            warnings.push(`Rejected unsafe file path in code block: "${String(candidatePath).slice(0, 80)}"`);
          } else {
            operations.push({ type: 'write_file', path: safePath, content });
          }
        }
      }
      inFence = false;
      fenceChar = '';
      fenceLen = 0;
      fenceInfo = '';
      fenceBodyLines = [];
      continue;
    }

    fenceBodyLines.push(line);
  }

  return { operations, warnings };
}

/**
 * Parses an external AI subscription reply, takes ONE atomic Undo snapshot,
 * and applies all validated writes/patches directly into `workspace`.
 *
 * @param {{ replyText: string, workspace: object }} opts
 * @returns {{ ok: boolean, appliedFiles: string[], operationsCount: number, warnings: string[] }}
 */
export function applyExternalHarnessReply({ replyText, workspace } = {}) {
  const { operations, warnings } = parseExternalHarnessReply(replyText);

  if (!workspace || typeof workspace.writeFile !== 'function' || typeof workspace.patchFile !== 'function') {
    return {
      ok: false,
      appliedFiles: [],
      operationsCount: 0,
      warnings: [...warnings, 'Workspace is not available to apply changes.'],
    };
  }

  if (!operations.length) {
    return {
      ok: false,
      appliedFiles: [],
      operationsCount: 0,
      warnings: warnings.length
        ? warnings
        : ['No valid <tool> blocks or filename-labeled code blocks were found in the pasted reply.'],
    };
  }

  let snapshotTaken = false;
  if (typeof workspace.pushSnapshot === 'function') {
    workspace.pushSnapshot('Before BYOS Harness apply');
    snapshotTaken = true;
  }

  const appliedFiles = [];
  const appliedSet = new Set();
  let operationsCount = 0;

  for (const op of operations) {
    try {
      if (op.type === 'write_file') {
        const res = workspace.writeFile(op.path, op.content, null);
        const appliedPath = res?.path || op.path;
        if (!appliedSet.has(appliedPath)) {
          appliedSet.add(appliedPath);
          appliedFiles.push(appliedPath);
        }
        operationsCount += 1;
      } else if (op.type === 'patch_file') {
        const res = workspace.patchFile(op.path, op.find, op.replace, null);
        const appliedPath = res?.path || op.path;
        if (!appliedSet.has(appliedPath)) {
          appliedSet.add(appliedPath);
          appliedFiles.push(appliedPath);
        }
        operationsCount += 1;
      }
    } catch (err) {
      warnings.push(
        `Failed ${op.type} on "${op.path}": ${err?.message ? String(err.message) : 'Unknown error.'}`
      );
    }
  }

  if (operationsCount === 0 && snapshotTaken && typeof workspace.rollback === 'function') {
    workspace.rollback();
  }

  return {
    ok: operationsCount > 0,
    appliedFiles,
    operationsCount,
    warnings,
  };
}

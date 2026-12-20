/**
 * Freedom AI — Zero-API "Use Your Own Subscription" (BYOS) Harness Bridge.
 *
 * Lets users who already pay for OpenAI ChatGPT Pro / Codex Pro, Anthropic
 * Claude Max / Claude Code, Google Gemini AI Ultra / Antigravity, or GitHub
 * Copilot / GitHub Models execute full coding, financial audit, and shopping
 * workflows inside Freedom AI's local sandbox — with $0 extra API cost and
 * zero credential scraping or ToS violations.
 */

const MAX_PACKET_BYTES = 32 * 1024;
const SAFE_SEGMENT_RE = /^[A-Za-z0-9._-]+$/;
const ALLOWED_TOOL_NAMES = new Set(['write_file', 'patch_file']);

const utf8Encoder = new TextEncoder();

export const HARNESS_PROVIDERS = Object.freeze([
  Object.freeze({
    id: 'chatgpt',
    slug: 'codex',
    aliases: Object.freeze(['codex', 'codex-pro', 'chatgpt', 'chatgpt-pro', 'openai']),
    label: 'OpenAI ChatGPT Pro / Codex Pro',
    url: 'https://chatgpt.com/',
    kind: 'web-sub',
    supportsWorkflows: true,
    note: 'Use your ChatGPT Pro or Codex Pro subscription at $0 extra API cost — paste the workflow/code packet, then bring the reply back to apply & test locally.',
  }),
  Object.freeze({
    id: 'claude',
    slug: 'claude',
    aliases: Object.freeze(['claude', 'claude-max', 'claude-code', 'anthropic']),
    label: 'Anthropic Claude Max / Claude Code',
    url: 'https://claude.ai/',
    kind: 'web-sub',
    supportsWorkflows: true,
    note: 'Works seamlessly with Claude Max, Claude Pro, or Claude Code at $0 extra API cost using XML <tool> blocks or structured workflow replies.',
  }),
  Object.freeze({
    id: 'gemini',
    slug: 'gemini',
    aliases: Object.freeze(['gemini', 'gemini-ultra', 'gemini-ai-ultra', 'antigravity', 'google']),
    label: 'Google Gemini AI Ultra / Antigravity',
    url: 'https://gemini.google.com/',
    kind: 'web-sub',
    supportsWorkflows: true,
    note: 'Use your existing Gemini AI Ultra or Antigravity subscription with $0 extra API billing and full sandbox verification.',
  }),
  Object.freeze({
    id: 'github-copilot',
    slug: 'github-copilot',
    aliases: Object.freeze(['github-copilot', 'copilot', 'github', 'github-models']),
    label: 'GitHub Copilot / GitHub Models',
    url: 'https://github.com/copilot',
    kind: 'web-sub',
    supportsWorkflows: true,
    note: 'Run coding, finance, or research packets with your GitHub Copilot subscription or free GitHub Models quota.',
  }),
  Object.freeze({
    id: 'aistudio',
    slug: 'aistudio',
    aliases: Object.freeze(['aistudio', 'google-ai-studio']),
    label: 'Google AI Studio (Free API)',
    url: 'https://aistudio.google.com/apikey',
    kind: 'free-api',
    supportsWorkflows: true,
    note: 'Optional official free-tier Gemini API key for direct in-app streaming.',
  }),
  Object.freeze({
    id: 'openrouter',
    slug: 'openrouter',
    aliases: Object.freeze(['openrouter']),
    label: 'OpenRouter (Free PKCE / 36 Models)',
    url: 'https://openrouter.ai',
    kind: 'router',
    supportsWorkflows: true,
    note: 'Optional 1-click OAuth PKCE router with $0.00 free open-source models and 0%-margin paid routing.',
  }),
]);

export const LOCAL_BRIDGE_PRESETS = Object.freeze([
  Object.freeze({
    id: 'sub-cli-proxy',
    label: 'Codex / Claude / Gemini Local OpenAI Proxy',
    shortLabel: 'Sub CLI Proxy (:8317)',
    baseUrl: 'http://localhost:8317/v1',
    defaultModelId: 'gpt-5-codex',
    requiresApiKey: false,
    note: 'Connect a local Codex Pro, Claude Max, or Gemini AI Ultra OpenAI-compatible proxy on port 8317 at $0 extra API cost.',
  }),
  Object.freeze({
    id: 'litellm',
    label: 'LiteLLM Local Proxy (:4000)',
    shortLabel: 'LiteLLM (:4000)',
    baseUrl: 'http://localhost:4000/v1',
    defaultModelId: 'gpt-4o-mini',
    requiresApiKey: false,
    note: 'Connect a local LiteLLM OpenAI-compatible gateway on port 4000 for multi-provider or subscription CLI routing.',
  }),
  Object.freeze({
    id: 'ollama',
    label: 'Ollama (Local)',
    shortLabel: 'Ollama',
    baseUrl: 'http://localhost:11434/v1',
    defaultModelId: 'llama3.2',
    requiresApiKey: false,
    note: 'Connect your local Ollama server directly with zero API key or cloud billing.',
  }),
  Object.freeze({
    id: 'lmstudio',
    label: 'LM Studio (Local)',
    shortLabel: 'LM Studio',
    baseUrl: 'http://localhost:1234/v1',
    defaultModelId: 'local-model',
    requiresApiKey: false,
    note: 'Connect a local LM Studio OpenAI-compatible server with zero API key.',
  }),
  Object.freeze({
    id: 'vllm',
    label: 'vLLM Server (Local)',
    shortLabel: 'vLLM',
    baseUrl: 'http://localhost:8000/v1',
    defaultModelId: 'default',
    requiresApiKey: false,
    note: 'Connect a self-hosted vLLM OpenAI-compatible inference endpoint.',
  }),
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
 * Applies an already-parsed array of validated `write_file` / `patch_file`
 * operations into `workspace` behind ONE atomic Undo snapshot.
 * Accepts either `(operations, workspace)` or `({ operations, workspace, warnings })`.
 *
 * @returns {{ ok: boolean, appliedFiles: string[], operationsCount: number, warnings: string[] }}
 */
export function applyParsedOperations(opsOrOpts, maybeWorkspace) {
  const isObj = opsOrOpts && !Array.isArray(opsOrOpts) && typeof opsOrOpts === 'object';
  const operations = isObj
    ? Array.isArray(opsOrOpts.operations)
      ? opsOrOpts.operations
      : []
    : Array.isArray(opsOrOpts)
      ? opsOrOpts
      : [];
  const workspace = isObj ? opsOrOpts.workspace : maybeWorkspace;
  const warnings = isObj && Array.isArray(opsOrOpts.warnings) ? opsOrOpts.warnings.slice() : [];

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
    if (!op || typeof op !== 'object') continue;
    const safePath = validateSafeWorkspacePath(op.path);
    if (!safePath) {
      warnings.push(`Rejected unsafe or missing file path in operation: "${String(op.path || '').slice(0, 80)}"`);
      continue;
    }
    try {
      if (op.type === 'write_file') {
        const res = workspace.writeFile(safePath, op.content ?? '', null);
        const appliedPath = res?.path || safePath;
        if (!appliedSet.has(appliedPath)) {
          appliedSet.add(appliedPath);
          appliedFiles.push(appliedPath);
        }
        operationsCount += 1;
      } else if (op.type === 'patch_file') {
        const res = workspace.patchFile(safePath, op.find, op.replace, null);
        const appliedPath = res?.path || safePath;
        if (!appliedSet.has(appliedPath)) {
          appliedSet.add(appliedPath);
          appliedFiles.push(appliedPath);
        }
        operationsCount += 1;
      }
    } catch (err) {
      warnings.push(
        `Failed ${op.type} on "${safePath}": ${err?.message ? String(err.message) : 'Unknown error.'}`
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

/**
 * Parses an external AI subscription reply, takes ONE atomic Undo snapshot,
 * and applies all validated writes/patches directly into `workspace`.
 *
 * @param {{ replyText: string, workspace: object }} opts
 * @returns {{ ok: boolean, appliedFiles: string[], operationsCount: number, warnings: string[] }}
 */
export function applyExternalHarnessReply({ replyText, workspace } = {}) {
  const { operations, warnings } = parseExternalHarnessReply(replyText);
  return applyParsedOperations({ operations, workspace, warnings });
}

function resolveHarnessProvider(providerId) {
  const key = String(providerId || '').trim().toLowerCase();
  if (!key) return HARNESS_PROVIDERS[0];
  for (const p of HARNESS_PROVIDERS) {
    if (p.id === key || p.slug === key) return p;
    if (Array.isArray(p.aliases) && p.aliases.includes(key)) return p;
  }
  return {
    id: key,
    slug: key,
    label: String(providerId).trim(),
    url: '',
    kind: 'web-sub',
  };
}

function normalizeWorkflowType(rawType, goal) {
  const t = String(rawType || '').trim().toLowerCase();
  if (t === 'coding' || t === 'finance' || t === 'shopping' || t === 'general') return t;
  const low = String(goal || '').toLowerCase();
  if (/\b(audit|finances?|bills?|subscriptions?|cashflow|cash flow)\b/.test(low)) return 'finance';
  if (/\b(shop|shopping|gift ideas?|compare|buy|purchase)\b/.test(low)) return 'shopping';
  if (/\b(code|build|app|game|bug|refactor|tests?\.js|app\.js)\b/.test(low)) return 'coding';
  return 'general';
}

function getWorkflowGuidance(workflowType, hasFiles) {
  if (workflowType === 'finance') {
    return [
      '## Safety & Finance Audit Contract (Human-in-the-Loop Safe Mode)',
      '- NEVER ask for bank passwords, PINs, card numbers, SSNs, or perform unauthorized transfers.',
      '- Compute exact monthly income, bills, subscription totals, recurring leak flags, monthly surplus, and 12-month cancellation savings.',
      '- List ONLY verified official `https://` billing domains (never shortened or guessed URLs) so the user pays bills safely on official sites.',
      '- Provide a short, polite 1-click cancellation / retention-discount phone & chat script for flagged subscriptions.',
    ].join('\n');
  }
  if (workflowType === 'shopping') {
    return [
      '## Safety & Shopping Research Contract (Human-in-the-Loop Safe Mode)',
      '- Compare 3 honest tiers (**Best Value**, **Best Overall**, **Buy-It-For-Life**) calibrated to the user\'s stated `$` budget cap.',
      '- For each pick include: realistic price, estimated 1-year ownership cost, 2 genuine pros, and 1 honest trade-off.',
      '- Include strictly safe `https://` retailer search/store links (Amazon, Target, Walmart, Best Buy, Google Shopping). Never request payment credentials.',
    ].join('\n');
  }
  if (workflowType === 'coding' || hasFiles) {
    return [
      '## Code Studio Safety & Verification Contract',
      '- Keep workspace files self-contained and `<iframe sandbox="allow-scripts">` safe (no `window.parent`, `localStorage`, external CDNs, or HTML form-submission tags).',
      '- Export pure deterministic logic from `app.js` via `module.exports` and keep DOM wiring inside `if (typeof document !== "undefined")`.',
      '- Update `tests.js` so 100% of isolated Web Worker unit tests pass.',
    ].join('\n');
  }
  return [
    '## Response Contract',
    '- Give a clear, plain-English, directly actionable answer honoring every locked constraint above.',
    '- Keep calculations exact and cite verified `https://` sources where relevant.',
  ].join('\n');
}

/**
 * Builds a clean, structured copy-paste workflow packet (<= 32 KB UTF-8) so
 * OpenAI ChatGPT Pro / Codex Pro, Anthropic Claude Max / Claude Code, Google
 * Gemini AI Ultra / Antigravity, or GitHub Copilot subscribers can run coding,
 * finance, or shopping workflows at $0 extra API cost and paste replies right
 * back into Freedom AI.
 *
 * @param {object} opts
 * @param {string} [opts.providerId]
 * @param {string} opts.userGoal
 * @param {string} [opts.turnContext]
 * @param {Record<string, string> | { files?: Record<string, string> } | null} [opts.workspaceFiles]
 * @param {'coding' | 'finance' | 'shopping' | 'general'} [opts.workflowType]
 * @returns {string}
 */
export function buildWorkflowSubscriptionPacket({
  providerId = 'codex',
  userGoal = '',
  turnContext = '',
  workspaceFiles = null,
  workflowType = 'general',
} = {}) {
  const provider = resolveHarnessProvider(providerId);
  const cleanGoal = String(userGoal || '').trim() || 'Help me complete the active Freedom AI workflow safely.';
  const cleanTurnContext = String(turnContext || '').trim();
  const rawFiles =
    workspaceFiles && typeof workspaceFiles === 'object'
      ? workspaceFiles.files && typeof workspaceFiles.files === 'object'
        ? workspaceFiles.files
        : workspaceFiles
      : null;

  const validPaths = [];
  if (rawFiles) {
    for (const p of Object.keys(rawFiles).sort()) {
      const safe = validateSafeWorkspacePath(p);
      if (safe && typeof rawFiles[p] === 'string') validPaths.push({ raw: p, safe });
    }
  }

  const wf = normalizeWorkflowType(workflowType, cleanGoal);
  const hasFiles = validPaths.length > 0;

  const headerParts = [
    `# Freedom AI — BYOS Workflow Packet ($0 Extra API Cost)`,
    '',
    `- **Subscription Provider:** ${provider.label}${provider.url ? ` (${provider.url})` : ''}`,
    `- **Workflow Mode:** \`${wf}\``,
    '- **Return Loop:** Copy your reply straight back into Freedom AI to apply, verify, and run locally.',
    '',
    '## User Goal',
    cleanGoal,
    '',
  ];

  if (cleanTurnContext) {
    headerParts.push(
      '## Turn Context & Locked Constraints',
      truncateUtf8(cleanTurnContext, 3000, '\n... [turn context truncated]'),
      ''
    );
  }

  headerParts.push(getWorkflowGuidance(wf, hasFiles), '');

  const footer = hasFiles || wf === 'coding'
    ? [
        '## Reply Format (Paste Back into Freedom AI for 1-Click Auto-Apply)',
        'Return file updates using `<tool name="patch_file" path="app.js">{"find":"...","replace":"..."}</tool>`, `<tool name="write_file" path="app.js"><![CDATA[...]]></tool>`, or fenced blocks labeled with `file="app.js"`.',
        'Keep edits minimal, tested, and free of placeholder TODOs.',
      ].join('\n')
    : [
        '## Reply Format (Paste Back into Freedom AI)',
        wf === 'finance'
          ? 'Return: (1) Monthly Summary Table (Income, Bills, Leaks, Surplus, 12-Month Cancel Savings), (2) Safe Bill-Pay Checklist with verified `https://` domains only, and (3) Ready-to-use Cancellation Script.'
          : wf === 'shopping'
            ? 'Return: (1) 3-Tier Comparison Table (`Best Value`, `Best Overall`, `Buy-It-For-Life`) vs Budget Cap, (2) 1-Year Ownership Cost & Honest Trade-offs, and (3) Verified `https://` Retailer Links.'
            : 'Return a structured, concise Markdown response I can paste straight back into Freedom AI.',
      ].join('\n');

  if (!hasFiles) {
    const combined = headerParts.join('\n') + '\n' + footer;
    return byteLen(combined) <= MAX_PACKET_BYTES
      ? combined
      : truncateUtf8(combined, MAX_PACKET_BYTES, '\n... [packet truncated]');
  }

  const manifestLines = validPaths.map(({ raw, safe }) => {
    const lines = String(rawFiles[raw] ?? '').split('\n').length;
    return `- ${safe} (${lines} lines)`;
  });
  headerParts.push('## Workspace Files', ...manifestLines, '', '## File Contents', '');

  const header = headerParts.join('\n');
  const reserveBytes = byteLen(header) + byteLen(footer) + 128;
  let remaining = Math.max(0, MAX_PACKET_BYTES - reserveBytes);
  const sections = [];
  const omitted = [];

  for (const { raw, safe } of validPaths) {
    const content = String(rawFiles[raw] ?? '');
    const fence = chooseFence(content);
    const lang = langForPath(safe);
    const blockHead = `### ${safe}\n${fence}${lang} file="${safe}"\n`;
    const blockFoot = `\n${fence}\n\n`;
    const fullBlock = blockHead + content + blockFoot;
    const fullBytes = byteLen(fullBlock);
    if (fullBytes <= remaining) {
      sections.push(fullBlock);
      remaining -= fullBytes;
    } else {
      const overhead = byteLen(blockHead) + byteLen(blockFoot);
      if (remaining > overhead + 220) {
        sections.push(blockHead + truncateUtf8(content, remaining - overhead) + blockFoot);
        remaining = 0;
      } else {
        omitted.push(safe);
      }
    }
  }

  if (omitted.length > 0) {
    sections.push(`_Omitted due to 32 KB packet cap: ${omitted.join(', ')}_\n\n`);
  }

  const combined = header + sections.join('') + footer;
  return byteLen(combined) <= MAX_PACKET_BYTES
    ? combined
    : truncateUtf8(combined, MAX_PACKET_BYTES, '\n... [packet truncated]');
}


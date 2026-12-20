/**
 * Freedom AI v5 — Lean Frontier Universal Multi-Tool Agentic Harness (`js/agent-harness.js`).
 *
 * Plan -> Turn Context -> Recall/Research/Audit Tools -> Lookup Skill -> Write/Patch ->
 * Contract Validate -> Isolated Worker Tests -> Quality Gate -> Self-Repair across ALL
 * open-weight & closed models with ZERO static imports of heavy modules (0 cold-load bytes).
 */

import { runInIsolatedSandbox } from './sandbox-runner.js';

let _skillsMod, _ctxMod, _webMod, _dreamMod;
const loadSkillsRegistry = () => (_skillsMod ||= import('./skills-registry.js'));
const loadContextEngine = () => (_ctxMod ||= import('./context-engine.js'));
const loadWebSearch = () => (_webMod ||= import('./web-search.js'));
const loadDreamMemory = () => (_dreamMod ||= import('./dream-memory.js'));

const mkTool = (name, description, properties, required = []) => ({
  type: 'function',
  function: { name, description, parameters: { type: 'object', properties, ...(required.length ? { required } : {}) } },
});
const sp = (d) => ({ type: 'string', description: d });
const np = (d) => ({ type: 'number', description: d });

export const UNIVERSAL_AGENT_TOOLS_SCHEMA = Object.freeze([
  mkTool('lookup_skill', 'Match or inspect a verified workflow skill.', { id: sp('Skill ID'), goal: sp('User goal') }),
  mkTool('web_search', 'Search public web sources for live facts or shopping research.', { query: sp('Query'), limit: { type: 'integer' } }, ['query']),
  mkTool('list_files', 'List workspace files.', {}),
  mkTool('read_file', 'Read a workspace file.', { path: sp('Relative path') }, ['path']),
  mkTool('search_workspace', 'Search workspace via Verve WASM.', { query: sp('Query') }, ['query']),
  mkTool('patch_file', 'Exact string replace in an existing file.', { path: sp('Path'), find: sp('Old'), replace: sp('New') }, ['path', 'find', 'replace']),
  mkTool('write_file', 'Write or overwrite a workspace file.', { path: sp('Path'), content: sp('Content') }, ['path', 'content']),
  mkTool('run_tests', 'Run unit tests in isolated Web Worker sandbox.', { entry: sp('Entry file'), code: sp('Optional JS') }),
  mkTool('audit_finances', 'Audit income, bills, subscription waste, savings & verified https:// portals.', {
    income: np('Monthly income USD'), bills: { type: 'array', items: { type: 'object' } },
    subscriptions: { type: 'array', items: { type: 'object' } }, rawText: sp('Free-form bill notes'),
  }),
  mkTool('build_shopping_cart', 'Compare items against a USD budget cap with verified https:// store links.', {
    query: sp('Product query'), budgetUsd: np('Max budget USD'), items: { type: 'array', items: { type: 'object' } }, liveSearch: { type: 'boolean' },
  }, ['query']),
  mkTool('memory_recall', 'Recall relevant personal memories for the active turn.', { query: sp('Query'), topK: { type: 'integer' } }, ['query']),
]);

const TOOL_BY_NAME = new Map(UNIVERSAL_AGENT_TOOLS_SCHEMA.map((t) => [t.function.name, t]));
const WORKFLOW_TOOL_SETS = Object.freeze({
  finance: ['audit_finances', 'web_search', 'memory_recall', 'lookup_skill'],
  shopping: ['web_search', 'build_shopping_cart', 'memory_recall', 'lookup_skill'],
  coding: ['lookup_skill', 'list_files', 'read_file', 'search_workspace', 'patch_file', 'write_file', 'run_tests'],
  codingSmall: ['list_files', 'read_file', 'patch_file', 'write_file', 'run_tests'],
  research: ['web_search', 'memory_recall', 'lookup_skill'],
  generalSmall: ['lookup_skill', 'web_search', 'read_file', 'write_file', 'run_tests'],
});

/**
 * Progressive Tool Disclosure (The Harness Effect, arXiv:2607.06906v2):
 * Returns only the workflow-relevant tool subset (and compact core set for small models)
 * so open-weight & smaller models maintain frontier tool-calling precision.
 */
export function selectToolsForWorkflow(workflowType = 'general', { isSmallModel = false } = {}) {
  const wf = String(workflowType || 'general').trim().toLowerCase();
  let names = null;
  if (wf === 'finance') names = WORKFLOW_TOOL_SETS.finance;
  else if (wf === 'shopping') names = WORKFLOW_TOOL_SETS.shopping;
  else if (wf === 'coding' || wf === 'build' || wf === 'iterate' || wf === 'code') {
    names = isSmallModel ? WORKFLOW_TOOL_SETS.codingSmall : WORKFLOW_TOOL_SETS.coding;
  } else if (wf === 'research') names = WORKFLOW_TOOL_SETS.research;
  else if (isSmallModel) names = WORKFLOW_TOOL_SETS.generalSmall;
  else return [...UNIVERSAL_AGENT_TOOLS_SCHEMA];
  return names.map((n) => TOOL_BY_NAME.get(n)).filter(Boolean);
}

export const AGENT_SYSTEM_PROMPT = `You are Pip Universal Agent — a high-precision coding, finance audit, and shopping research agent inside a live browser workspace.

Tools (emit native tool_calls, <tool name="...">JSON</tool> XML tags, or fenced \`\`\`tool JSON blocks; stop after tool calls to await results):
- lookup_skill {"goal":"..."} | web_search {"query":"...","limit":4} | memory_recall {"query":"..."}
- list_files {} | read_file {"path":"app.js"} | search_workspace {"query":"..."}
- patch_file {"path":"app.js","find":"...","replace":"..."} | write_file {"path":"...","content":"..."} | run_tests {"entry":"tests.js"}
- audit_finances {"income":5200,"bills":[...],"subscriptions":[...],"rawText":"..."}
- build_shopping_cart {"query":"espresso machine","budgetUsd":300}

Rules:
- Honor every constraint in <working_context> (budget, theme, board size, privacy, plain English).
- Keep code sandbox-safe (NO window.parent, top.document, localStorage, <form>, or external CDNs) and run run_tests after edits.
- Never request bank passwords or perform unauthorized purchases; use verified https:// portals & store links only.
- When verified, reply concisely in plain Markdown without tool tags.`;

function safeParseArgs(raw) {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) return raw;
  const s = String(raw ?? '').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  if (!s) return {};
  const tryJ = (t) => { try { const v = JSON.parse(t); return v && typeof v === 'object' ? v : { value: v }; } catch { return null; } };
  let out = tryJ(s);
  if (out) return out;
  const fixed = s.replace(/,\s*([}\]])/g, '$1');
  if ((out = tryJ(fixed))) return out;
  const a = fixed.indexOf('{'), b = fixed.lastIndexOf('}');
  if (a >= 0 && b > a && (out = tryJ(fixed.slice(a, b + 1)))) return out;
  return { raw: String(raw ?? '').trim() };
}

const stableJson = (v) =>
  v === null || typeof v !== 'object' ? JSON.stringify(v)
    : Array.isArray(v) ? `[${v.map(stableJson).join(',')}]`
    : `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${stableJson(v[k])}`).join(',')}}`;

export function parseToolCalls(text, nativeToolCalls = null) {
  const calls = [], seen = new Set();
  const push = (rawName, rawArgs) => {
    const name = String(rawName || '').trim().toLowerCase();
    if (!name || !/^[a-z0-9_-]+$/.test(name)) return;
    const args = safeParseArgs(rawArgs);
    const key = `${name}::${stableJson(args)}`;
    if (seen.has(key)) return;
    seen.add(key);
    calls.push({ name, args });
  };

  // 1. Native OpenAI / Anthropic / Gemini tool_calls
  if (Array.isArray(nativeToolCalls)) {
    for (const tc of nativeToolCalls) {
      if (!tc || typeof tc !== 'object') continue;
      if (tc.function && typeof tc.function === 'object') push(tc.function.name, tc.function.arguments ?? tc.function.args);
      else if (tc.name) push(tc.name, tc.args ?? tc.arguments ?? tc.input);
    }
  }
  const src = typeof text === 'string' ? text : '';
  if (!src) return calls;

  // 2. XML <tool name="...">...</tool> (forgiving whitespace & trailing commas)
  const xmlRe = /<tool\s+name\s*=\s*["']([a-z0-9_-]+)["']\s*>([\s\S]*?)<\/tool>/gi;
  let m;
  while ((m = xmlRe.exec(src)) !== null) push(m[1], m[2]);

  // 3. Fenced ```tool / ```tool_call JSON blocks
  const fenceRe = /```(?:tool|tool_call)\s*\r?\n([\s\S]*?)```/gi;
  while ((m = fenceRe.exec(src)) !== null) {
    const body = m[1].trim().replace(/,\s*([}\]])/g, '$1');
    if (!body) continue;
    try {
      const parsed = JSON.parse(body);
      for (const it of Array.isArray(parsed) ? parsed : [parsed]) {
        if (it && typeof it === 'object' && (it.name || it.tool)) push(it.name || it.tool, it.args ?? it.arguments ?? it.input ?? {});
      }
    } catch {}
  }
  return calls;
}

// Fast synchronous detector (0 extra bytes loaded at startup)
const EXPLAIN_RE = /^\s*(?:what\s+(?:is|are)|explain|how\s+(?:do|does|can|to)|why\s+(?:do|does|is)|tell\s+me\s+about|history\s+of|rules\s+(?:of|for)|(?:help\s+me\s+)?(?:write|draft)\s+(?:a|an|me\s+a)?\s*(?:short\s+)?(?:thank[- ]?you|email|letter|note|message|poem|essay|speech)|help\s+me\s+(?:understand|decode))\b/i;
const BUILD_RE = /\b(?:build|create|make|code|develop|generate|craft|launch|spin\s+up|program|implement|write)\b/i;
const KNOWN_APP_RE = /\b(?:tic[\s-]*tac[\s-]*toe|tictactoe|noughts?\s+and\s+crosses|budget\s*(?:calc|calculator|planner|tracker|app|tool|widget)|pomodoro(?:\s*timer)?|focus\s*timer|countdown\s*timer|memory\s*(?:match|game|cards?)|matching\s*(?:card|game)|snake\s*(?:game|app|arcade)|to[\s-]*do\s*(?:list|app|checklist|tracker|widget)|checklist\s*(?:app|tool|widget)|task\s*(?:list|tracker)\s*app)\b/i;
const GENERIC_APP_RE = /\b(?:interactive|playable|working|live)\s+(?:[a-z0-9-]+\s+){0,4}(?:game|app|webapp|widget|tool|calculator|timer|tracker|checklist|dashboard|converter|counter|board|planner|quiz)\b|\b(?:web\s*app|mini[\s-]*app)\b/i;
const PLAY_RE = /^\s*(?:play|launch|open)\s+(?:a\s+)?(?:tic[\s-]*tac[\s-]*toe|tictactoe|snake|memory\s*(?:match|game))\b/i;
const FINANCE_RE = /\b(?:audit\s+(?:my\s+)?(?:monthly\s+)?(?:finances?|budget|expenses?|bills?|subscriptions?|spending|cash\s*flow)|(?:help\s+me\s+)?pay\s+(?:my\s+)?bills?|bill[\s-]*pay(?:\s+(?:checklist|plan|portal|queue))?|(?:review|check|audit|cut|cancel|spot)\s+(?:my\s+)?(?:wasted\s+|unused\s+|recurring\s+|monthly\s+)?(?:bills?|subscriptions?|expenses?|finances?)(?:\s+and\s+(?:cut|cancel|pay|audit|save|review))?|(?:finances?|cash\s*flow)\s+(?:audit|checkup|review))\b/i;
const SHOPPING_RE = /\b(?:(?:help\s+me\s+)?shop(?:ping)?\s+(?:for|around|ideas?|cart|list)|gift\s+ideas?\s+(?:for\s+)?(?:[a-z0-9'-]+\s+){0,4}(?:under\s+\$\d+|to\s+(?:buy|purchase)|budget)|(?:research|find|compare|recommend)\s+(?:and\s+compare\s+)?(?:the\s+best\s+)?(?:[a-z0-9'-]+\s+){0,5}(?:under\s+\$\d+|to\s+(?:buy|purchase)|with\s+(?:direct\s+)?(?:store\s+)?(?:purchase|buy|checkout)\s+links?)|(?:best|top)\s+(?:[a-z0-9'-]+\s+){1,4}(?:under\s+\$\d+|to\s+(?:buy|purchase))|(?:buy|purchase)\s+(?:an?|the\s+best)\s+(?:[a-z0-9'-]+\s+){1,4}(?:under\s+\$\d+|online)|shopping\s+(?:advisor|comparison|cart))\b/i;
const ITER_RE = /\b(?:switch\s+(?:the\s+\S+(?:\s+\S+)?\s+)?to|(?:dark|light|heritage)\s*(?:mode|theme)|add\s+(?:an?\s+)?(?:[a-z0-9-]+\s+){0,2}(?:move\s+history|history|2[\s-]*player|two[\s-]*player|4\s*[x×]\s*4|3\s*[x×]\s*3|summary|reset|feature|score|timer|counter|button|mode|bill|item)|(?:upgrade|update|modify)\s+(?:this|the)\b|make\s+(?:it|the\s+board|this)\s+(?:4\s*[x×]\s*4|3\s*[x×]\s*3|dark|light|bigger|harder|easier|2[\s-]*player)|change\s+(?:the\s+)?(?:colou?rs?|theme|board|mode|size|title|budget)|(?:raise|lower|set)\s+(?:my\s+|the\s+)?budget\s+to\s+\$\d+|mark\s+[\w\s]{2,24}\s+(?:paid|to\s+cancel)|4\s*[x×]\s*4|2[\s-]*player|two[\s-]*player|move\s+history|(?:casual|unbeatable)\s*ai)\b/i;
const CODE_RE = /\b(?:patch|refactor|fix|debug|edit|update)\s+(?:app\.js|tests\.js|index\.html|styles\.css|main\.js|workspace|code)\b|\brun\s+(?:unit\s+)?tests?\b/i;

export function detectAgenticTask(prompt, { agentMode = false, studioOpen = false, hasExistingApp = false } = {}) {
  const raw = String(prompt || '').trim();
  if (!raw) return { shouldRun: false, intent: 'none', isInteractiveApp: false };
  const low = raw.toLowerCase();
  const isExplain = EXPLAIN_RE.test(low);

  if (!isExplain && BUILD_RE.test(low) && /\b(?:household\s+)?budget\s*(?:calc|calculator|app|tool)\b/i.test(low)) {
    return { shouldRun: true, intent: 'build', isInteractiveApp: true };
  }
  if (!isExplain && FINANCE_RE.test(low)) return { shouldRun: true, intent: 'finance', isInteractiveApp: true };
  if (!isExplain && SHOPPING_RE.test(low)) return { shouldRun: true, intent: 'shopping', isInteractiveApp: true };

  if (hasExistingApp && !isExplain && ITER_RE.test(low)) {
    const newApp = /^\s*(?:please\s+)?(?:build|create|make)\s+(?:me\s+)?an?\s+/i.test(low) && KNOWN_APP_RE.test(low);
    return { shouldRun: true, intent: newApp ? 'build' : 'iterate', isInteractiveApp: true };
  }
  if (!isExplain && ((BUILD_RE.test(low) && (KNOWN_APP_RE.test(low) || GENERIC_APP_RE.test(low))) || PLAY_RE.test(low))) {
    return { shouldRun: true, intent: 'build', isInteractiveApp: true };
  }
  if (agentMode) return { shouldRun: true, intent: 'code', isInteractiveApp: false };
  if (studioOpen && !isExplain && CODE_RE.test(low)) return { shouldRun: true, intent: 'code', isInteractiveApp: false };
  return { shouldRun: false, intent: 'none', isInteractiveApp: false };
}

export async function executeAgentTool(call, { workspace = null, verve = null, memoryContext = null, onToolEvent = null } = {}) {
  const t0 = performance.now();
  const ms = () => +(performance.now() - t0).toFixed(2);
  const done = (res) => { if (typeof onToolEvent === 'function') onToolEvent({ phase: 'end', result: res }); return res; };
  if (typeof onToolEvent === 'function') onToolEvent({ phase: 'start', name: call?.name, args: call?.args || {} });

  try {
    const args = call?.args || {};
    switch (call?.name) {
      case 'list_files': {
        const files = workspace.listFiles();
        return done({ ok: true, name: call.name, ms: ms(), summary: `Listed ${files.length} workspace files`, output: JSON.stringify(files, null, 2) });
      }
      case 'read_file': {
        const content = workspace.readFile(args.path);
        return content === null
          ? done({ ok: false, name: call.name, ms: ms(), summary: `Missing ${args.path}`, output: `Error: File not found: ${args.path}` })
          : done({ ok: true, name: call.name, ms: ms(), summary: `Read ${args.path} (${content.split('\n').length} lines)`, output: content });
      }
      case 'search_workspace': {
        const res = workspace.searchWorkspace(args.query || '', verve);
        return done({ ok: true, name: call.name, ms: res.elapsedMs, summary: `Verve search "${args.query}" → ${res.hits.length} file(s) in ${res.elapsedMs} ms`, output: JSON.stringify(res.hits, null, 2) });
      }
      case 'patch_file': {
        const res = workspace.patchFile(args.path, args.find, args.replace, `Agent patch ${args.path}`);
        await workspace.persist();
        return done({ ok: true, name: call.name, mutated: true, path: res.path, diff: res.diff, ms: ms(), summary: `Patched ${res.path} (+${res.diff.added} / -${res.diff.removed} lines)`, output: `Patched ${res.path} successfully.\n${res.diff.preview}` });
      }
      case 'write_file': {
        const res = workspace.writeFile(args.path, args.content ?? '', args.noSnapshot ? null : `Agent write ${args.path}`);
        await workspace.persist();
        return done({ ok: true, name: call.name, mutated: true, path: res.path, diff: res.diff, ms: ms(), summary: `Wrote ${res.path} (+${res.diff.added} / -${res.diff.removed} lines)`, output: `Wrote ${res.path} (${(args.content || '').length} bytes).` });
      }
      case 'run_tests': {
        const entry = args.entry || (workspace.readFile('tests.js') !== null ? 'tests.js' : workspace.activeFile);
        const res = await runInIsolatedSandbox({ files: workspace.files, entryFile: entry, customCode: args.code || null, timeoutMs: 2500 });
        const badge = res.ok ? `PASS (${res.passed}/${res.total} tests in ${res.elapsedMs} ms)` : `FAIL (${res.passed}/${res.total} passed${res.error ? ': ' + res.error : ''})`;
        return done({ ok: res.ok, name: call.name, sandboxResult: res, ms: res.elapsedMs, summary: `Sandbox ${entry}: ${badge}`, output: JSON.stringify(res, null, 2) });
      }
      case 'lookup_skill': {
        const reg = await loadSkillsRegistry();
        if (args.id || args.skillId) {
          const id = args.id || args.skillId, sk = reg.lookupSkill(id);
          return done(sk ? { ok: true, name: call.name, skill: sk, ms: ms(), summary: `Loaded skill ${sk.id}`, output: JSON.stringify(sk, null, 2) } : { ok: false, name: call.name, ms: ms(), summary: `Skill not found: ${id}`, output: `Error: Unknown skill "${id}"` });
        }
        if (args.goal || args.prompt) {
          const match = reg.matchSkillForGoal(args.goal || args.prompt, workspace?.files || null);
          return done({
            ok: true, name: call.name, skillMatch: match, ms: ms(),
            summary: `Matched skill ${match.skillId} (${match.templateId}${match.isIteration ? ', iteration' : ''})`,
            output: JSON.stringify({ skillId: match.skillId, templateId: match.templateId, isIteration: match.isIteration, options: match.options, guidelines: match.skill?.guidelines || [] }, null, 2),
          });
        }
        const list = reg.listSkills();
        return done({ ok: true, name: call.name, ms: ms(), summary: `Listed ${list.length} agent skills`, output: JSON.stringify(list, null, 2) });
      }
      case 'web_search': {
        const q = String(args.query || '').trim();
        if (!q) return done({ ok: false, name: call.name, ms: ms(), summary: 'web_search missing query', output: 'Error: Missing search query.' });
        const ws = await loadWebSearch();
        const results = await ws.searchPublicWeb(q, args.limit || 4);
        return done({ ok: true, name: call.name, results, ms: ms(), summary: `Web search "${q.slice(0, 44)}" → ${results.length} source(s)`, output: JSON.stringify({ query: q, count: results.length, results }, null, 2) });
      }
      case 'audit_finances': {
        const [ctx, ws] = await Promise.all([loadContextEngine(), loadWebSearch().catch(() => null)]);
        const audit = ctx.computeFinanceAudit(args, ws);
        return done({ ok: true, name: call.name, audit, ms: ms(), summary: `Finance audit: $${audit.monthlySurplus}/mo surplus · $${audit.annualSavings}/yr savings (${audit.portalLinks.length} portals)`, output: JSON.stringify(audit, null, 2) });
      }
      case 'build_shopping_cart': {
        const [ctx, ws] = await Promise.all([loadContextEngine(), loadWebSearch().catch(() => null)]);
        const cart = await ctx.computeShoppingCart(args, ws);
        return done({ ok: true, name: call.name, cart, ms: ms(), summary: `Shopping cart "${cart.query.slice(0, 32)}": ${cart.items.length} picks · ${cart.budgetStatus} (${cart.merchantLinks.length} stores)`, output: JSON.stringify(cart, null, 2) });
      }
      case 'memory_recall': {
        const dream = await loadDreamMemory();
        const ctx = memoryContext || {};
        const memories = dream.retrieveRelevantMemories(String(args.query || '').trim(), {
          manualMemories: Array.isArray(ctx) ? ctx : ctx.manualMemories || ctx.memories || [],
          dreamState: !Array.isArray(ctx) && ctx.dreamState ? ctx.dreamState : undefined,
          topK: args.topK || 4,
        });
        return done({ ok: true, name: call.name, memories, ms: ms(), summary: `Recalled ${memories.length} relevant memory item(s)`, output: JSON.stringify(memories, null, 2) });
      }
      default:
        return done({ ok: false, name: call?.name || 'unknown', ms: ms(), summary: `Unknown tool: ${call?.name}`, output: `Error: Unknown tool "${call?.name}"` });
    }
  } catch (err) {
    return done({ ok: false, name: call?.name || 'unknown', ms: ms(), summary: `${call?.name} failed: ${err.message}`, output: `Error: ${err.message}` });
  }
}

export function verifyAgenticOutcome({ userGoal = '', turnState = null, workspaceFiles = null, sandboxResult = null, responseText = '' } = {}) {
  let score = 100;
  const issues = [];
  const text = String(responseText || '').trim();
  const hasWs = Boolean(workspaceFiles && typeof workspaceFiles === 'object' && Object.keys(workspaceFiles).length);

  if (!text && !hasWs) { score -= 40; issues.push('Response output is empty.'); }
  if (!hasWs && /\b(?:i\s+cannot\s+(?:assist|help|complete|build|fulfill)|as\s+an\s+ai\s+(?:language\s+)?model\s+i\s+cannot)\b/i.test(text)) {
    score -= 35; issues.push('Refusal response detected without deliverable.');
  }
  if (sandboxResult) {
    if (sandboxResult.ok === false || sandboxResult.error) {
      score -= 40; issues.push(`Sandbox failure: ${sandboxResult.error || `${sandboxResult.passed}/${sandboxResult.total} passed`}`);
    } else if (sandboxResult.total > 0 && sandboxResult.passed < sandboxResult.total) {
      score -= 30; issues.push(`Incomplete test pass (${sandboxResult.passed}/${sandboxResult.total}).`);
    }
  }

  let combined = text;
  if (hasWs) {
    for (const [fn, raw] of Object.entries(workspaceFiles)) {
      const code = String(raw || '');
      combined += `\n${code}`;
      if (fn.endsWith('.js')) { try { new Function(code); } catch (e) { score -= 35; issues.push(`Syntax error in ${fn}: ${e.message}`); } }
      if ((fn === 'index.html' || fn === 'app.js') && /\b(?:window\.parent|top\.document|localStorage|sessionStorage)\b/.test(code)) {
        score -= 25; issues.push(`Sandbox violation in ${fn}.`);
      }
      if (fn === 'index.html' && /<form\b|type\s*=\s*["']submit["']/i.test(code)) {
        score -= 15; issues.push('Disallowed <form> or submit control in index.html.');
      }
    }
  }

  const low = combined.toLowerCase();
  for (const c of Array.isArray(turnState?.constraints) ? turnState.constraints : []) {
    const lc = String(c || '').toLowerCase();
    const bm = lc.match(/^budget\s*<=\s*\$(\d+(?:\.\d+)?)$/);
    if (bm) {
      const over = combined.match(/\bcartTotal(?:Usd)?\s*[:=]\s*\$?(\d+(?:\.\d+)?)/i);
      if (over && Number(over[1]) > Number(bm[1]) && !/over\s+budget/i.test(combined)) { score -= 20; issues.push(`Budget cap $${bm[1]} exceeded without warning.`); }
      else if (turnState?.workflowType === 'shopping' && !low.includes(`$${bm[1]}`) && !/\$\d+/.test(combined)) { score -= 15; issues.push(`Budget cap $${bm[1]} not reflected.`); }
    } else if (lc === 'dark theme' && hasWs && !/\bdark\b/i.test(combined)) { score -= 15; issues.push('Constraint mismatch: dark theme requested.'); }
    else if (/^\d+x\d+\s+board$/.test(lc) && hasWs && /ttt-board|tic[\s-]*tac[\s-]*toe/i.test(combined)) {
      const d = lc.match(/^(\d+)x(\d+)/);
      if (d && !new RegExp(`${d[1]}\\s*[x×]\\s*${d[2]}|size\\s*[:=]\\s*${d[1]}`, 'i').test(combined)) { score -= 20; issues.push(`Constraint mismatch: ${c} not reflected.`); }
    } else if (lc === '2 players' && hasWs && /ttt-board|tic[\s-]*tac[\s-]*toe/i.test(combined) && !/\b(?:2[\s-]*p|2[\s-]*player|two[\s-]*player|pvp)\b/i.test(combined)) {
      score -= 15; issues.push('Constraint mismatch: 2 players mode not reflected.');
    } else if (lc === 'keep personal ids private' && (/\b\d{3}-\d{2}-\d{4}\b/.test(combined) || /\bsk-[a-zA-Z0-9_-]{16,}\b/.test(combined))) {
      score -= 40; issues.push('Privacy violation: unmasked personal ID or secret in output.');
    }
  }
  score = Math.max(0, Math.min(100, score));
  return { ok: issues.length === 0 && score >= 70, score, issues, goal: userGoal };
}

export async function runCodingAgentLoop({
  userGoal, historyMessages = [], workspace, verve, callModel, maxSteps = 5, systemSuffix = '',
  tools = null, workflowType = 'general', isSmallModel = false, offloadOutput = null,
  memoryContext = null, turnContextBrief = '', onStepUpdate = null,
}) {
  const activeTools = Array.isArray(tools) ? tools : selectToolsForWorkflow(workflowType, { isSmallModel });
  const manifest = workspace ? workspace.listFiles().map((f) => `- ${f.path} (${f.lines} lines)`).join('\n') : '(no workspace)';
  const systemPrompt = [AGENT_SYSTEM_PROMPT, turnContextBrief, systemSuffix, `Current Workspace (${workspace?.projectName || 'Session'}):\n${manifest}`].filter(Boolean).join('\n\n');
  const loopMessages = [...historyMessages.slice(-6).map((m) => ({ role: m.role, content: m.content })), { role: 'user', content: userGoal }];
  const trace = [];
  let finalAnswer = '', mutatedAny = false;

  for (let step = 1; step <= maxSteps; step++) {
    if (onStepUpdate) onStepUpdate({ phase: 'thinking', step, maxSteps, trace });
    const modelRes = await callModel(loopMessages, systemPrompt, (partialText) => {
      if (onStepUpdate) onStepUpdate({ phase: 'streaming', step, maxSteps, partialText, trace });
    }, { tools: activeTools });

    const replyText = modelRes?.text || '';
    const calls = parseToolCalls(replyText, modelRes?.toolCalls || modelRes?.tool_calls || null);
    if (!calls.length) { finalAnswer = replyText; break; }

    loopMessages.push({ role: 'assistant', content: replyText });
    const toolOutputs = [];
    for (const c of calls) {
      const res = await executeAgentTool(c, { workspace, verve, memoryContext });
      if (res.mutated) mutatedAny = true;
      trace.push({ step, ...res });
      let outText = String(res.output || '');
      if (typeof offloadOutput === 'function') {
        outText = offloadOutput(c.name, outText).text;
      } else if (outText.length > 1600) {
        const ctxMod = await loadContextEngine();
        outText = ctxMod.offloadToolOutput(c.name, outText).text;
      }
      toolOutputs.push(`<tool_result name="${c.name}" ok="${res.ok}">\n${outText}\n</tool_result>`);
      if (onStepUpdate) onStepUpdate({ phase: 'tool_done', step, maxSteps, lastTool: res, trace });
    }
    loopMessages.push({ role: 'user', content: `${toolOutputs.join('\n\n')}\nContinue: verify tests & constraints pass or provide your concise final response.` });
    if (step === maxSteps) {
      finalAnswer = replyText.replace(/<tool[\s\S]*?<\/tool>/gi, '').replace(/```(?:tool|tool_call)[\s\S]*?```/gi, '').trim() || `Completed ${trace.length} agent step(s).`;
    }
  }
  return { text: finalAnswer, trace, mutatedAny };
}

/**
 * Freedom AI v5 Universal End-to-End Agent Orchestrator (Coding, Finance & Shopping).
 * Dynamically imports `./context-engine.js`, `./skills-registry.js`, `./web-search.js`,
 * and `./dream-memory.js` on demand so initial page cold load incurs ZERO extra bytes.
 */
export async function runEndToEndAgentTask(opts = {}) {
  const ctxMod = await loadContextEngine();
  return ctxMod.orchestrateEndToEndTask({
    ...opts,
    detectAgenticTask,
    executeAgentTool,
    runCodingAgentLoop,
    verifyAgenticOutcome,
    selectToolsForWorkflow,
    toolsSchema: UNIVERSAL_AGENT_TOOLS_SCHEMA,
    loadSkillsRegistry,
  });
}


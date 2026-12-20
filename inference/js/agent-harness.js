/**
 * Freedom AI v4 — Lean Skill-Driven Coding & Interactive App Agent Harness (`js/agent-harness.js`).
 *
 * Implements Plan -> Lookup Skill -> Write/Patch -> Contract Validate -> Isolated Worker
 * Unit Tests -> Automated Self-Repair across EVERY model tier (from local 135M GGUF to
 * frontier cloud models), while dynamically importing `./skills-registry.js` on demand
 * so initial page cold load incurs ZERO extra bytes.
 */

import { runInIsolatedSandbox } from './sandbox-runner.js';

let _skillsModPromise = null;
function loadSkillsRegistry() {
  if (!_skillsModPromise) _skillsModPromise = import('./skills-registry.js');
  return _skillsModPromise;
}

export const AGENT_SYSTEM_PROMPT = `You are Pip Code Agent — an ultra-fast, high-precision software engineering agent operating inside a live browser workspace.

Available tools (emit one or more tool calls using exact tags whenever you need to inspect, edit, or test files; stop and wait for tool results before writing your final summary):

1. List workspace files:
<tool name="list_files">{}</tool>

2. Read a file:
<tool name="read_file">{"path": "app.js"}</tool>

3. Search across workspace (powered by Verve WASM):
<tool name="search_workspace">{"query": "computeTotal"}</tool>

4. Patch an existing file (exact string replace — preferred for targeted edits):
<tool name="patch_file">{"path": "app.js", "find": "old code", "replace": "new code"}</tool>

5. Write or create a complete file:
<tool name="write_file">{"path": "utils.js", "content": "..."}</tool>

6. Run unit tests or JS code in the isolated Web Worker sandbox:
<tool name="run_tests">{"entry": "tests.js"}</tool>

7. Look up an agent skill & verification checklist:
<tool name="lookup_skill">{"goal": "build an interactive tic tac toe game"}</tool>

Rules:
- Keep edits clean, minimal, sandbox-safe (no window.parent, top.document, localStorage, or external CDNs), and bug-free.
- Always run \`run_tests\` after modifying logic to verify everything passes.
- When all tests pass and no more edits are needed, respond directly to the user in plain, concise Markdown without any <tool> tags.`;

export function parseToolCalls(text) {
  if (!text) return [];
  const calls = [];
  const re = /<tool\s+name=["']([a-z0-9_]+)["']\s*>([\s\S]*?)<\/tool>/gi;
  let m;
  while ((m = re.exec(text)) !== null) {
    const name = m[1].trim();
    const rawBody = m[2].trim();
    let args = {};
    try {
      args = rawBody ? JSON.parse(rawBody) : {};
    } catch {
      args = { raw: rawBody };
    }
    calls.push({ name, args });
  }
  return calls;
}

// Fast synchronous detector (0 extra bytes loaded at startup)
const EXPLAIN_ONLY_RE = /^\s*(?:what\s+(?:is|are)|explain|how\s+(?:do|does|can|to)|why\s+(?:do|does|is)|tell\s+me\s+about|history\s+of|rules\s+(?:of|for)|help\s+me\s+(?:lower|cut|negotiate|write|draft|plan|understand|decode))\b/i;
const BUILD_VERB_RE = /\b(?:build|create|make|code|develop|generate|craft|launch|spin\s+up|program|implement|write)\b/i;
const KNOWN_APP_RE = /\b(?:tic[\s-]*tac[\s-]*toe|tictactoe|noughts?\s+and\s+crosses|budget\s*(?:calc|calculator|planner|tracker|app|tool|widget)|household\s+budget\s+(?:calc|calculator|app|tool)|pomodoro(?:\s*timer)?|focus\s*timer|countdown\s*timer|memory\s*(?:match|game|cards?)|matching\s*(?:card|game)|snake\s*(?:game|app|arcade)|to[\s-]*do\s*(?:list|app|checklist|tracker|widget)|checklist\s*(?:app|tool|widget)|task\s*(?:list|tracker)\s*app)\b/i;
const GENERIC_APP_RE = /\b(?:interactive|playable|working|live)\s+(?:[a-z0-9-]+\s+){0,4}(?:game|app|webapp|widget|tool|calculator|timer|tracker|checklist|dashboard|converter|counter|board|planner|quiz)\b|\b(?:web\s*app|mini[\s-]*app)\b/i;
const DIRECT_PLAY_RE = /^\s*(?:play|launch|open)\s+(?:a\s+)?(?:tic[\s-]*tac[\s-]*toe|tictactoe|snake|memory\s*(?:match|game))\b/i;
const ITERATION_RE = /\b(?:switch\s+(?:the\s+\S+(?:\s+\S+)?\s+)?to|dark\s*(?:mode|theme)|light\s*(?:mode|theme)|heritage\s*(?:theme|mode)|add\s+(?:an?\s+)?(?:[a-z0-9-]+\s+){0,2}(?:move\s+history|history|2[\s-]*player|two[\s-]*player|4\s*[x×]\s*4|3\s*[x×]\s*3|summary|reset|feature|score|timer|counter|button|mode)|upgrade\s+(?:this|the)\b|update\s+(?:this|the)\s+(?:interactive\s+)?(?:app|game|tool|widget|board|calculator|timer|checklist)|modify\s+(?:this|the)\s+(?:app|game|tool|widget)|make\s+(?:it|the\s+board|this)\s+(?:4\s*[x×]\s*4|3\s*[x×]\s*3|dark|light|bigger|harder|easier|2[\s-]*player)|change\s+(?:the\s+)?(?:colors?|colours?|theme|board|mode|size|title)|4\s*[x×]\s*4\s*(?:board|grid|challenge|mode)?|2[\s-]*player\s*(?:mode)?|two[\s-]*player\s*(?:mode)?|move\s+history|casual\s*ai|unbeatable\s*ai|to\s+this\s+(?:interactive\s+)?(?:app|game|tool|widget))\b/i;
const WORKSPACE_CODE_RE = /\b(?:patch|refactor|fix|debug|edit|update)\s+(?:app\.js|tests\.js|index\.html|styles\.css|main\.js|workspace|code)\b|\brun\s+(?:unit\s+)?tests?\b/i;

export function detectAgenticTask(prompt, { agentMode = false, studioOpen = false, hasExistingApp = false } = {}) {
  const raw = String(prompt || '').trim();
  if (!raw) return { shouldRun: false, intent: 'none', isInteractiveApp: false };
  const low = raw.toLowerCase();

  const isExplain = EXPLAIN_ONLY_RE.test(low);
  const explicitNewBuild =
    !isExplain &&
    ((BUILD_VERB_RE.test(low) && (KNOWN_APP_RE.test(low) || GENERIC_APP_RE.test(low))) || DIRECT_PLAY_RE.test(low));

  if (hasExistingApp && !isExplain && ITERATION_RE.test(low)) {
    const isSwitchingToNewApp = /^\s*(?:please\s+)?(?:build|create|make)\s+(?:me\s+)?an?\s+/i.test(low) && KNOWN_APP_RE.test(low);
    return { shouldRun: true, intent: isSwitchingToNewApp ? 'build' : 'iterate', isInteractiveApp: true };
  }
  if (explicitNewBuild) return { shouldRun: true, intent: 'build', isInteractiveApp: true };
  if (agentMode) return { shouldRun: true, intent: 'code', isInteractiveApp: false };
  if (studioOpen && !isExplain && WORKSPACE_CODE_RE.test(low)) return { shouldRun: true, intent: 'code', isInteractiveApp: false };
  return { shouldRun: false, intent: 'none', isInteractiveApp: false };
}

export async function executeAgentTool(call, { workspace, verve }) {
  const t0 = performance.now();
  const ms = () => +(performance.now() - t0).toFixed(2);
  try {
    switch (call.name) {
      case 'list_files': {
        const files = workspace.listFiles();
        return { ok: true, name: call.name, ms: ms(), summary: `Listed ${files.length} workspace files`, output: JSON.stringify(files, null, 2) };
      }
      case 'read_file': {
        const content = workspace.readFile(call.args.path);
        if (content === null) {
          return { ok: false, name: call.name, ms: ms(), summary: `Missing ${call.args.path}`, output: `Error: File not found: ${call.args.path}` };
        }
        return { ok: true, name: call.name, ms: ms(), summary: `Read ${call.args.path} (${content.split('\n').length} lines)`, output: content };
      }
      case 'search_workspace': {
        const res = workspace.searchWorkspace(call.args.query || '', verve);
        return { ok: true, name: call.name, ms: res.elapsedMs, summary: `Verve search "${call.args.query}" → ${res.hits.length} file(s) in ${res.elapsedMs} ms`, output: JSON.stringify(res.hits, null, 2) };
      }
      case 'patch_file': {
        const res = workspace.patchFile(call.args.path, call.args.find, call.args.replace, `Agent patch ${call.args.path}`);
        await workspace.persist();
        return { ok: true, name: call.name, mutated: true, path: res.path, diff: res.diff, ms: ms(), summary: `Patched ${res.path} (+${res.diff.added} / -${res.diff.removed} lines)`, output: `Patched ${res.path} successfully.\n${res.diff.preview}` };
      }
      case 'write_file': {
        const snapLabel = call.args.noSnapshot ? null : `Agent write ${call.args.path}`;
        const res = workspace.writeFile(call.args.path, call.args.content ?? '', snapLabel);
        await workspace.persist();
        return { ok: true, name: call.name, mutated: true, path: res.path, diff: res.diff, ms: ms(), summary: `Wrote ${res.path} (+${res.diff.added} / -${res.diff.removed} lines)`, output: `Wrote ${res.path} (${(call.args.content || '').length} bytes).` };
      }
      case 'run_tests': {
        const entry = call.args.entry || (workspace.readFile('tests.js') !== null ? 'tests.js' : workspace.activeFile);
        const res = await runInIsolatedSandbox({ files: workspace.files, entryFile: entry, customCode: call.args.code || null, timeoutMs: 2500 });
        const badge = res.ok
          ? `PASS (${res.passed}/${res.total} tests in ${res.elapsedMs} ms)`
          : `FAIL (${res.passed}/${res.total} passed${res.error ? ': ' + res.error : ''})`;
        return { ok: res.ok, name: call.name, sandboxResult: res, ms: res.elapsedMs, summary: `Sandbox ${entry}: ${badge}`, output: JSON.stringify(res, null, 2) };
      }
      case 'lookup_skill': {
        const reg = await loadSkillsRegistry();
        const args = call.args || {};
        if (args.id || args.skillId) {
          const id = args.id || args.skillId;
          const sk = reg.lookupSkill(id);
          return sk
            ? { ok: true, name: call.name, skill: sk, ms: ms(), summary: `Loaded skill ${sk.id}`, output: JSON.stringify(sk, null, 2) }
            : { ok: false, name: call.name, ms: ms(), summary: `Skill not found: ${id}`, output: `Error: Unknown skill "${id}"` };
        }
        if (args.goal || args.prompt) {
          const match = reg.matchSkillForGoal(args.goal || args.prompt, workspace?.files || null);
          return {
            ok: true,
            name: call.name,
            skillMatch: match,
            ms: ms(),
            summary: `Matched skill ${match.skillId} (${match.templateId}${match.isIteration ? ', iteration' : ''})`,
            output: JSON.stringify({ skillId: match.skillId, templateId: match.templateId, isIteration: match.isIteration, options: match.options, guidelines: match.skill?.guidelines || [] }, null, 2),
          };
        }
        const list = reg.listSkills();
        return { ok: true, name: call.name, ms: ms(), summary: `Listed ${list.length} agent skills`, output: JSON.stringify(list, null, 2) };
      }
      default:
        return { ok: false, name: call.name, ms: ms(), summary: `Unknown tool: ${call.name}`, output: `Error: Unknown tool "${call.name}"` };
    }
  } catch (err) {
    return { ok: false, name: call.name, ms: ms(), summary: `${call.name} failed: ${err.message}`, output: `Error: ${err.message}` };
  }
}

export async function runCodingAgentLoop({
  userGoal,
  historyMessages = [],
  workspace,
  verve,
  callModel,
  maxSteps = 5,
  systemSuffix = '',
  onStepUpdate = null,
}) {
  const fileManifest = workspace.listFiles().map((f) => `- ${f.path} (${f.lines} lines)`).join('\n');
  const systemPrompt = `${AGENT_SYSTEM_PROMPT}${systemSuffix ? `\n\n${systemSuffix}` : ''}\n\nCurrent Workspace (${workspace.projectName}):\n${fileManifest}`;

  const loopMessages = [
    ...historyMessages.slice(-6).map((m) => ({ role: m.role, content: m.content })),
    { role: 'user', content: userGoal },
  ];

  const trace = [];
  let finalAnswer = '';
  let mutatedAny = false;

  for (let step = 1; step <= maxSteps; step++) {
    if (onStepUpdate) onStepUpdate({ phase: 'thinking', step, maxSteps, trace });

    const modelRes = await callModel(loopMessages, systemPrompt, (partialText) => {
      if (onStepUpdate) onStepUpdate({ phase: 'streaming', step, maxSteps, partialText, trace });
    });

    const replyText = modelRes.text || '';
    const calls = parseToolCalls(replyText);

    if (calls.length === 0) {
      finalAnswer = replyText;
      break;
    }

    loopMessages.push({ role: 'assistant', content: replyText });
    const toolOutputs = [];

    for (const c of calls) {
      const res = await executeAgentTool(c, { workspace, verve });
      if (res.mutated) mutatedAny = true;
      trace.push({ step, ...res });
      toolOutputs.push(`<tool_result name="${c.name}" ok="${res.ok}">\n${res.output.slice(0, 4000)}\n</tool_result>`);
      if (onStepUpdate) onStepUpdate({ phase: 'tool_done', step, maxSteps, lastTool: res, trace });
    }

    loopMessages.push({
      role: 'user',
      content: `${toolOutputs.join('\n\n')}\nContinue: verify tests pass or provide your concise final response.`,
    });

    if (step === maxSteps) {
      finalAnswer =
        replyText.replace(/<tool[\s\S]*?<\/tool>/gi, '').trim() ||
        `Completed ${trace.length} agent step(s) across the workspace.`;
    }
  }

  return { text: finalAnswer, trace, mutatedAny };
}

/**
 * Freedom AI v4 End-to-End Skill-Driven App Builder & Self-Healing Verifier.
 * Dynamically loads `./skills-registry.js` on demand (0 bytes added to page cold load).
 */
export async function runEndToEndAgentTask({
  userGoal,
  historyMessages = [],
  workspace,
  verve,
  model = null,
  hasCloudCreds = false,
  callModel = null,
  maxRepairAttempts = 2,
  onStepUpdate = null,
}) {
  const reg = await loadSkillsRegistry();
  return reg.executeSkillPipeline({
    userGoal,
    historyMessages,
    workspace,
    verve,
    model,
    hasCloudCreds,
    callModel,
    maxRepairAttempts,
    onStepUpdate,
    executeAgentTool,
    runCodingAgentLoop,
  });
}


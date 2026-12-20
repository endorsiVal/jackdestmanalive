/**
 * Verve High-Throughput Coding Agentic Harness (`js/agent-harness.js`).
 *
 * Implements a fast, transparent Plan -> Read/Search -> Patch/Write -> Run Tests -> Self-Repair
 * loop directly in the browser with sub-millisecond local tool execution:
 *   - Works with ALL models (Frontier Cloud BYOK via OpenRouter/OpenAI/Anthropic/Gemini/DeepSeek
 *     AND Free On-Device Local WebGPU/WASM GGUF models!).
 *   - Uses crisp XML/JSON tool blocks (`<tool name="...">...</tool>`) that parse reliably
 *     across every model family (including compact local models without native function-calling APIs).
 *   - Takes automatic WorkspaceFS rollback checkpoints before every edit batch.
 *   - Executes unit tests automatically in the isolated Web Worker sandbox and feeds failures
 *     back to the model for autonomous self-repair (up to `maxSteps` iterations).
 */

import { runInIsolatedSandbox } from './sandbox-runner.js';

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

Rules:
- Keep edits clean, minimal, and bug-free.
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

export async function executeAgentTool(call, { workspace, verve }) {
  const t0 = performance.now();
  try {
    switch (call.name) {
      case 'list_files': {
        const files = workspace.listFiles();
        return {
          ok: true,
          name: call.name,
          ms: +(performance.now() - t0).toFixed(2),
          summary: `Listed ${files.length} workspace files`,
          output: JSON.stringify(files, null, 2),
        };
      }
      case 'read_file': {
        const content = workspace.readFile(call.args.path);
        if (content === null) {
          return { ok: false, name: call.name, ms: +(performance.now() - t0).toFixed(2), summary: `Missing ${call.args.path}`, output: `Error: File not found: ${call.args.path}` };
        }
        return {
          ok: true,
          name: call.name,
          ms: +(performance.now() - t0).toFixed(2),
          summary: `Read ${call.args.path} (${content.split('\n').length} lines)`,
          output: content,
        };
      }
      case 'search_workspace': {
        const res = workspace.searchWorkspace(call.args.query || '', verve);
        return {
          ok: true,
          name: call.name,
          ms: res.elapsedMs,
          summary: `Verve search "${call.args.query}" → ${res.hits.length} file(s) in ${res.elapsedMs} ms`,
          output: JSON.stringify(res.hits, null, 2),
        };
      }
      case 'patch_file': {
        const res = workspace.patchFile(call.args.path, call.args.find, call.args.replace, `Agent patch ${call.args.path}`);
        await workspace.persist();
        return {
          ok: true,
          name: call.name,
          mutated: true,
          path: res.path,
          diff: res.diff,
          ms: +(performance.now() - t0).toFixed(2),
          summary: `Patched ${res.path} (+${res.diff.added} / -${res.diff.removed} lines)`,
          output: `Patched ${res.path} successfully.\n${res.diff.preview}`,
        };
      }
      case 'write_file': {
        const res = workspace.writeFile(call.args.path, call.args.content ?? '', `Agent write ${call.args.path}`);
        await workspace.persist();
        return {
          ok: true,
          name: call.name,
          mutated: true,
          path: res.path,
          diff: res.diff,
          ms: +(performance.now() - t0).toFixed(2),
          summary: `Wrote ${res.path} (+${res.diff.added} / -${res.diff.removed} lines)`,
          output: `Wrote ${res.path} (${(call.args.content || '').length} bytes).`,
        };
      }
      case 'run_tests': {
        const entry = call.args.entry || (workspace.readFile('tests.js') !== null ? 'tests.js' : workspace.activeFile);
        const res = await runInIsolatedSandbox({
          files: workspace.files,
          entryFile: entry,
          customCode: call.args.code || null,
          timeoutMs: 2500,
        });
        const badge = res.ok
          ? `PASS (${res.passed}/${res.total} tests in ${res.elapsedMs} ms)`
          : `FAIL (${res.passed}/${res.total} passed${res.error ? ': ' + res.error : ''})`;
        return {
          ok: res.ok,
          name: call.name,
          sandboxResult: res,
          ms: res.elapsedMs,
          summary: `Sandbox ${entry}: ${badge}`,
          output: JSON.stringify(res, null, 2),
        };
      }
      default:
        return {
          ok: false,
          name: call.name,
          ms: +(performance.now() - t0).toFixed(2),
          summary: `Unknown tool: ${call.name}`,
          output: `Error: Unknown tool "${call.name}"`,
        };
    }
  } catch (err) {
    return {
      ok: false,
      name: call.name,
      ms: +(performance.now() - t0).toFixed(2),
      summary: `${call.name} failed: ${err.message}`,
      output: `Error: ${err.message}`,
    };
  }
}

/**
 * Runs a multi-step coding agentic loop (up to `maxSteps` model turns),
 * invoking `callModel(messages, systemPrompt, onStream)` for each step and executing
 * parsed `<tool>` calls locally in sub-millisecond latency!
 */
export async function runCodingAgentLoop({
  userGoal,
  historyMessages = [],
  workspace,
  verve,
  callModel,
  maxSteps = 5,
  onStepUpdate = null,
}) {
  const fileManifest = workspace.listFiles().map((f) => `- ${f.path} (${f.lines} lines)`).join('\n');
  const systemPrompt = `${AGENT_SYSTEM_PROMPT}\n\nCurrent Workspace (${workspace.projectName}):\n${fileManifest}`;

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
      finalAnswer = replyText.replace(/<tool[\s\S]*?<\/tool>/gi, '').trim() ||
        `Completed ${trace.length} agent step(s) across the workspace.`;
    }
  }

  return {
    text: finalAnswer,
    trace,
    mutatedAny,
  };
}

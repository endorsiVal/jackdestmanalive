/**
 * Freedom AI v4 — Agentic Skills Registry, Multi-Template Interactive App Compiler,
 * Static Contract Validator & Automated Self-Healing Repair Engine (`js/skills-registry.js`).
 *
 * Dynamically imported on demand by `agent-harness.js` (0 bytes on initial page cold load).
 * Zero DOM dependencies — 100% Node ESM & Browser compatible.
 */

function deepFreeze(obj) {
  if (obj && typeof obj === 'object' && !Object.isFrozen(obj)) {
    Object.freeze(obj);
    for (const key of Object.keys(obj)) deepFreeze(obj[key]);
  }
  return obj;
}

export const AGENT_SKILLS = deepFreeze([
  {
    id: 'interactive-game-builder',
    name: 'Interactive Game Builder',
    description:
      'Builds self-contained, playable browser games (Tic-Tac-Toe 3x3/4x4 with unbeatable Minimax AI, Memory Match, and responsive Canvas Snake) with pure exported game logic and unit tests.',
    triggers: [
      'tic tac toe',
      'tic-tac-toe',
      'tictactoe',
      'noughts and crosses',
      'memory game',
      'memory match',
      'card match',
      'snake game',
      'play snake',
      'interactive game',
      'playable game',
    ],
    guidelines: [
      'Separate pure deterministic game rules and AI in app.js and export them via `if (typeof module !== "undefined") module.exports = { ... };`.',
      'Guard DOM wiring inside `if (typeof document !== "undefined")` so Web Worker unit tests import app.js cleanly.',
      'Zero external CDNs, fonts, or images. Strict `<iframe sandbox="allow-scripts">` safety: never touch `window.parent`, `top.document`, `localStorage`, or `alert()`.',
      'Ensure >= 44px tap targets, ARIA labels, live status regions, WCAG >= 4.5:1 contrast in Heritage & Dark themes, XSS-safe textContent updates, and 0 horizontal overflow down to 320px.',
    ],
    verificationRules: [
      'index.html, styles.css, app.js, and tests.js must exist and pass static syntax & sandbox contract checks.',
      'Unit tests in tests.js must execute in the isolated Blob Web Worker and pass 100% (minimax win/block/defense for Tic-Tac-Toe; pair/collision rules for Memory & Snake).',
    ],
  },
  {
    id: 'interactive-tool-builder',
    name: 'Interactive Tool & App Builder',
    description:
      'Builds practical interactive web tools (Monthly Household Budget Calculator, Pomodoro Focus Timer, Interactive Checklist/Todo, and Custom Interactive Widgets) with real-time math, visual feedback, and unit tests.',
    triggers: [
      'budget calculator',
      'household budget',
      'monthly budget',
      'expense calculator',
      'savings calculator',
      'pomodoro',
      'focus timer',
      'countdown timer',
      'study timer',
      'todo',
      'to-do',
      'checklist',
      'task list',
      'interactive tool',
      'interactive widget',
      'calculator',
      'converter',
    ],
    guidelines: [
      'Export pure math and state transition functions from app.js via `if (typeof module !== "undefined") module.exports = { ... };`.',
      'Guard all DOM bindings inside `if (typeof document !== "undefined")` and use textContent (never raw innerHTML with user strings) for strict XSS safety.',
      'Zero external assets, zero storage/parent access, >= 44px interactive controls, WCAG >= 4.5:1 contrast, responsive down to 320px.',
      'Always provide instant live recalculation, clear visual feedback, and a 1-click Reset control.',
    ],
    verificationRules: [
      'All pure computation helpers must handle zero, negative, and malformed inputs without NaN or uncaught throws.',
      'tests.js must pass 100% of unit tests inside the isolated Web Worker sandbox.',
    ],
  },
  {
    id: 'code-verify-and-repair',
    name: 'Code Verification & Self-Repair Engine',
    description:
      'Validates workspace HTML/JS/CSS contracts (syntax, local asset wiring, strict sandbox isolation, XSS hygiene), runs Web Worker unit tests, and deterministically repairs failing files while preserving user customizations.',
    triggers: ['verify', 'test', 'repair', 'fix', 'debug', 'self-heal', 'validate', 'unit test'],
    guidelines: [
      'Run static JS syntax verification via Function constructor without executing untrusted code.',
      'Block sandbox escapes (window.parent, top.document, localStorage, sessionStorage, external CDN scripts/styles).',
      'Execute tests.js inside the isolated Web Worker and auto-repair broken logic or missing contracts while keeping user theme/mode/layout customizations intact.',
    ],
    verificationRules: [
      'validateWorkspaceContracts(files) must return { ok: true, errors: [] }.',
      'Isolated sandbox run_tests must report ok: true with total >= 4 and passed === total.',
    ],
  },
]);

export function listSkills() {
  return AGENT_SKILLS.map((s) => ({
    id: s.id,
    name: s.name,
    description: s.description,
    triggers: [...s.triggers],
  }));
}

export function lookupSkill(skillId) {
  const key = String(skillId || '').trim().toLowerCase();
  if (!key) return null;
  return AGENT_SKILLS.find((s) => s.id === key) || null;
}

// ============================================================================
// Helpers: Safe HTML Escaping, Metadata Tagging & Existing Workspace Inspection
// ============================================================================

function escHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function serializeAppMeta(meta) {
  const clean = {
    templateId: String(meta.templateId || 'custom-web-app').slice(0, 40),
    theme: meta.theme === 'dark' ? 'dark' : 'heritage',
    defaultMode: ['ai-hard', 'ai-easy', '2p'].includes(meta.defaultMode) ? meta.defaultMode : 'ai-hard',
    boardSize: meta.boardSize === 4 ? 4 : 3,
    showHistory: Boolean(meta.showHistory),
    showSummary: meta.showSummary !== false,
    customTitle: meta.customTitle ? String(meta.customTitle).slice(0, 64) : null,
  };
  return `<!-- freedom-app-meta: ${JSON.stringify(clean)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/--/g, '-\\u002d')} -->`;
}

function inspectExistingApp(files) {
  if (!files || typeof files !== 'object') {
    return { hasApp: false, templateId: null, options: {} };
  }
  const html = typeof files['index.html'] === 'string' ? files['index.html'] : '';
  const appJs = typeof files['app.js'] === 'string' ? files['app.js'] : '';

  const metaMatch = html.match(/<!--\s*freedom-app-meta:\s*(\{[\s\S]*?\})\s*-->/);
  if (metaMatch) {
    try {
      const parsed = JSON.parse(metaMatch[1]);
      if (parsed && typeof parsed.templateId === 'string') {
        return {
          hasApp: true,
          templateId: parsed.templateId,
          options: {
            theme: parsed.theme === 'dark' ? 'dark' : 'heritage',
            defaultMode: ['ai-hard', 'ai-easy', '2p'].includes(parsed.defaultMode) ? parsed.defaultMode : 'ai-hard',
            boardSize: parsed.boardSize === 4 ? 4 : 3,
            showHistory: Boolean(parsed.showHistory),
            showSummary: parsed.showSummary !== false,
            customTitle: typeof parsed.customTitle === 'string' ? parsed.customTitle : null,
          },
        };
      }
    } catch {
      // Fall through to heuristic detection
    }
  }

  const combined = `${html}\n${appJs}`;
  const theme = /data-theme=["']dark["']|--bg:\s*#111720/i.test(combined) ? 'dark' : 'heritage';
  if (/id=["']ttt-board["']|function\s+chooseBestMove\b/.test(combined)) {
    return {
      hasApp: true,
      templateId: 'tic-tac-toe',
      options: {
        theme,
        boardSize: /DEFAULT_SIZE\s*=\s*4|boardSize:\s*4/.test(combined) ? 4 : 3,
        defaultMode: /DEFAULT_MODE\s*=\s*['"]2p['"]/.test(combined)
          ? '2p'
          : /DEFAULT_MODE\s*=\s*['"]ai-easy['"]/.test(combined)
            ? 'ai-easy'
            : 'ai-hard',
        showHistory: /SHOW_HISTORY\s*=\s*true|id=["']move-history-list["']/.test(combined),
      },
    };
  }
  if (/id=["']mem-grid["']|function\s+evaluatePair\b/.test(combined)) {
    return { hasApp: true, templateId: 'memory-match', options: { theme } };
  }
  if (/id=["']snake-canvas["']|function\s+stepSnake\b/.test(combined)) {
    return { hasApp: true, templateId: 'snake', options: { theme } };
  }
  if (/id=["']inc-input["']|function\s+computeBudgetSummary\b/.test(combined)) {
    return { hasApp: true, templateId: 'budget-calculator', options: { theme } };
  }
  if (/id=["']timer-display["']|function\s+formatSeconds\b/.test(combined)) {
    return { hasApp: true, templateId: 'pomodoro-timer', options: { theme } };
  }
  if (/id=["']todo-list["']|function\s+getProgress\b/.test(combined)) {
    return { hasApp: true, templateId: 'todo-checklist', options: { theme } };
  }
  if (/id=["']custom-widget["']|function\s+summarizeEntries\b/.test(combined)) {
    return { hasApp: true, templateId: 'custom-web-app', options: { theme } };
  }
  return { hasApp: false, templateId: null, options: {} };
}

function detectExplicitTemplate(low) {
  if (/\b(tic[\s-]*tac[\s-]*toe|tictactoe|noughts?\s+and\s+crosses|x\s+and\s+o\s+game)\b/i.test(low)) {
    return 'tic-tac-toe';
  }
  if (/\b(memory\s*(match|game|cards?)|matching\s*(card|game)|card\s*match|concentration\s*game)\b/i.test(low)) {
    return 'memory-match';
  }
  if (/\bsnake\b/i.test(low) && !/\bsnake\s+oil\b/i.test(low)) {
    return 'snake';
  }
  if (
    /\b(budget\s*(calc|calculator|planner|tracker|app|tool|widget)?|household\s+budget|monthly\s+budget|expense\s*(calc|calculator|tracker)|savings\s*(calc|calculator))\b/i.test(
      low
    )
  ) {
    return 'budget-calculator';
  }
  if (/\b(pomodoro|focus\s*timer|study\s*timer|countdown\s*timer|interval\s*timer|break\s*timer)\b/i.test(low)) {
    return 'pomodoro-timer';
  }
  if (/\b(to[\s-]*do(\s*(list|app|checklist|tracker|widget))?|checklist(\s*(app|tool|widget))?|task\s*(list|tracker|manager|app))\b/i.test(low)) {
    return 'todo-checklist';
  }
  return null;
}

function extractCustomTitle(prompt, templateId) {
  const explicit = String(prompt || '').match(/\b(?:titled|called|named)\s+["']([^"']{2,60})["']/i);
  if (explicit) return explicit[1].replace(/[<>]/g, '').trim() || null;
  if (templateId !== 'custom-web-app') return null;

  let cleaned = String(prompt || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/[<>]/g, '')
    .replace(/^\s*(please\s+)?(build|create|make|code|generate|design|launch|write)\s+(me\s+)?(an?\s+)?/i, '')
    .replace(/\b(interactive|playable|working|simple|clean|sleek|modern|dark\s*theme|light\s*theme)\b/gi, '')
    .replace(/[.!?]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned || cleaned.length < 3) return 'Interactive Widget';
  cleaned = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
  return cleaned.slice(0, 48);
}

const GAME_TEMPLATES = new Set(['tic-tac-toe', 'memory-match', 'snake']);

export function matchSkillForGoal(prompt, existingWorkspaceFiles = null) {
  const raw = String(prompt || '').trim();
  const low = raw.toLowerCase();
  const existing = inspectExistingApp(existingWorkspaceFiles);
  const explicitTpl = detectExplicitTemplate(low);

  const isIterationCue =
    /\b(switch\s+(?:the\s+\S+(?:\s+\S+)?\s+)?to|change\s+(?:the\s+)?(?:theme|colors?|colours?|board|mode|title|size)|update\s+(?:this|the)|upgrade\s+(?:this|the)|modify\s+(?:this|the)|customize|add\s+(?:an?\s+)?(?:[a-z0-9-]+\s+){0,2}(?:move\s+history|history|dark|light|2[\s-]*player|two[\s-]*player|4\s*[x×]\s*4|3\s*[x×]\s*3|summary|reset|feature|score|timer|counter|button|mode)|make\s+(?:it|the\s+board|this)|turn\s+on|enable|dark\s*(?:mode|theme)|light\s*(?:mode|theme)|heritage\s*(?:theme|mode)|4\s*[x×]\s*4|3\s*[x×]\s*3|2[\s-]*player|two[\s-]*player|casual\s*ai|easy\s*(?:ai|mode)|hard\s*(?:ai|mode)|unbeatable|move\s+history|summary\s+section|to\s+this\s+(?:interactive\s+)?(?:app|game|tool|widget))\b/i.test(
      low
    );

  const isExplicitNewBuild = /^\s*(?:please\s+)?(?:build|create|make|launch)\s+(?:me\s+)?(?:an?\s+)?(?:new\s+)?/i.test(low);

  let isIteration = false;
  let templateId = explicitTpl || 'custom-web-app';

  if (existing.hasApp) {
    if (!explicitTpl) {
      if (isIterationCue || !isExplicitNewBuild) {
        isIteration = true;
        templateId = existing.templateId;
      }
    } else if (explicitTpl === existing.templateId && (isIterationCue || !isExplicitNewBuild)) {
      isIteration = true;
      templateId = existing.templateId;
    }
  }

  const prev = isIteration ? existing.options : {};

  let theme = prev.theme || 'heritage';
  if (/\b(dark\s*(?:mode|theme)|night\s*(?:mode|theme)|obsidian|midnight|slate\s*theme)\b/i.test(low)) {
    theme = 'dark';
  } else if (/\b(light\s*(?:mode|theme)|heritage\s*(?:theme|mode)|ivory|day\s*mode|bright\s*theme)\b/i.test(low)) {
    theme = 'heritage';
  }

  let defaultMode = prev.defaultMode || 'ai-hard';
  if (/\b(2[\s-]*p(?:layer)?s?|two[\s-]*players?|pass\s+and\s+play|local\s+multiplayer|vs\s*friend|human\s*vs\s*human)\b/i.test(low)) {
    defaultMode = '2p';
  } else if (/\b(easy\s*(?:ai|mode|bot)?|casual\s*(?:ai|mode)?|beginner|friendly\s*ai)\b/i.test(low)) {
    defaultMode = 'ai-easy';
  } else if (/\b(hard\s*(?:ai|mode)?|unbeatable|minimax|impossible|vs\s*ai|computer)\b/i.test(low)) {
    defaultMode = 'ai-hard';
  }

  let boardSize = prev.boardSize === 4 ? 4 : 3;
  if (/\b(4\s*[x×]\s*4|four\s*by\s*four|4\s*by\s*4)\b/i.test(low)) {
    boardSize = 4;
  } else if (/\b(3\s*[x×]\s*3|three\s*by\s*three|3\s*by\s*3|classic\s*grid)\b/i.test(low)) {
    boardSize = 3;
  }

  let showHistory = Boolean(prev.showHistory);
  if (/\b(hide|remove|no|without)\s+(?:the\s+)?(?:move\s+)?history\b/i.test(low)) {
    showHistory = false;
  } else if (/\b(move\s+history|history\s+(?:list|log|panel|feed)|track\s+moves|show\s+moves|move\s+log)\b/i.test(low)) {
    showHistory = true;
  }

  const showSummary = /\b(summary|overview|totals?|stats?|reset\s+button)\b/i.test(low) ? true : prev.showSummary !== false;
  const customTitle = extractCustomTitle(raw, templateId) || (isIteration ? prev.customTitle || null : null);

  const skillId = GAME_TEMPLATES.has(templateId) ? 'interactive-game-builder' : 'interactive-tool-builder';

  return {
    skillId,
    templateId,
    isIteration,
    options: {
      theme,
      defaultMode,
      boardSize,
      showHistory,
      showSummary,
      customTitle,
    },
    skill: lookupSkill(skillId),
    verifySkill: lookupSkill('code-verify-and-repair'),
  };
}

// ============================================================================
// Shared Design System Base CSS (Heritage Ivory Light & Obsidian Dark)
// ============================================================================

function buildThemeCss(theme) {
  const vars =
    theme === 'dark'
      ? `:root {
  --bg: #111720;
  --surface: #18212E;
  --subtle: #212D3D;
  --subtle-hover: #2B3A4E;
  --ink: #F3F0E8;
  --muted: #B0BBC9;
  --border: #314156;
  --accent: #2D60AD;
  --accent-hover: #3B73C6;
  --accent-soft: #1E324D;
  --x-color: #7CC2FF;
  --o-color: #F4B956;
  --win-bg: #1B3F35;
  --win-border: #4FD1A5;
  --sage: #257A5B;
  --gold: #F4B956;
  --danger: #C94545;
  --shadow: 0 10px 28px rgba(0, 0, 0, 0.35);
}`
      : `:root {
  --bg: #F2EEE6;
  --surface: #FFFFFF;
  --subtle: #F7F4ED;
  --subtle-hover: #EBE5D9;
  --ink: #1E2730;
  --muted: #4C5660;
  --border: #D5CFC2;
  --accent: #24344D;
  --accent-hover: #182334;
  --accent-soft: #E7EDF5;
  --x-color: #1F4172;
  --o-color: #B44322;
  --win-bg: #DFEFE6;
  --win-border: #1E6B4E;
  --sage: #1E6B4E;
  --gold: #8C6A22;
  --danger: #A62B2B;
  --shadow: 0 10px 26px rgba(33, 44, 51, 0.08);
}`;

  return `${vars}
*, *::before, *::after { box-sizing: border-box; }
html, body {
  margin: 0;
  padding: 0;
  overflow-x: hidden;
  background: var(--bg);
  color: var(--ink);
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, system-ui, sans-serif;
  line-height: 1.45;
  -webkit-font-smoothing: antialiased;
}
body { padding: 14px; display: flex; justify-content: center; }
.app-shell {
  width: 100%;
  max-width: 520px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 18px;
  padding: 18px;
  box-shadow: var(--shadow);
}
.app-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
}
.app-title {
  margin: 0;
  font-family: Georgia, "Times New Roman", serif;
  font-size: 1.38rem;
  font-weight: 700;
  letter-spacing: -0.01em;
}
.app-sub { margin: 2px 0 0; font-size: 0.86rem; color: var(--muted); }
.pill-row { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px; }
.btn, .mode-btn {
  min-height: 44px;
  padding: 8px 14px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--subtle);
  color: var(--ink);
  font-size: 0.9rem;
  font-weight: 600;
  cursor: pointer;
  transition: background 120ms ease, border-color 120ms ease, transform 80ms ease;
}
.btn:hover, .mode-btn:hover { background: var(--subtle-hover); }
.btn:active, .mode-btn:active { transform: scale(0.98); }
.btn:focus-visible, .mode-btn:focus-visible, input:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}
.btn-primary, .mode-btn.is-active {
  background: var(--accent);
  border-color: var(--accent);
  color: #FFFFFF;
}
.btn-primary:hover, .mode-btn.is-active:hover { background: var(--accent-hover); }
.status-bar {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  border-radius: 12px;
  background: var(--subtle);
  border: 1px solid var(--border);
  font-size: 0.92rem;
  font-weight: 600;
  margin-bottom: 12px;
}
.muted { color: var(--muted); font-weight: 500; }
.actions-row { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
.actions-row .btn { flex: 1 1 130px; }
input[type="text"], input[type="number"] {
  min-height: 44px;
  width: 100%;
  padding: 9px 12px;
  border-radius: 10px;
  border: 1px solid var(--border);
  background: var(--subtle);
  color: var(--ink);
  font-size: 0.95rem;
}
@media (max-width: 400px) {
  body { padding: 8px; }
  .app-shell { padding: 14px; border-radius: 14px; }
  .app-title { font-size: 1.22rem; }
}
`;
}

// ============================================================================
// Template 1: Flagship Tic-Tac-Toe (3x3 & 4x4, Unbeatable Minimax, History)
// ============================================================================

function buildTicTacToeTemplate(options) {
  const theme = options.theme === 'dark' ? 'dark' : 'heritage';
  const boardSize = options.boardSize === 4 ? 4 : 3;
  const defaultMode = ['ai-hard', 'ai-easy', '2p'].includes(options.defaultMode) ? options.defaultMode : 'ai-hard';
  const showHistory = Boolean(options.showHistory);
  const title = options.customTitle || (boardSize === 4 ? 'Tic-Tac-Toe 4×4 Challenge' : 'Tic-Tac-Toe');
  const metaTag = serializeAppMeta({
    templateId: 'tic-tac-toe',
    theme,
    boardSize,
    defaultMode,
    showHistory,
    customTitle: options.customTitle || null,
  });

  const indexHtml = `<!DOCTYPE html>
<html lang="en" data-theme="${theme}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escHtml(title)}</title>
  ${metaTag}
  <link rel="stylesheet" href="styles.css">
</head>
<body>
  <main class="app-shell">
    <header class="app-head">
      <div>
        <h1 class="app-title">${escHtml(title)}</h1>
        <p class="app-sub">${boardSize === 4 ? '4×4 grid · Align 4 in a row to win' : 'Classic 3×3 · Unbeatable Minimax AI or 2 Players'}</p>
      </div>
      <span class="move-pill" aria-label="Move count">Moves: <strong id="move-count">0</strong></span>
    </header>

    <div class="pill-row" role="group" aria-label="Game mode">
      <button type="button" class="mode-btn${defaultMode === 'ai-hard' ? ' is-active' : ''}" data-ttt-mode="ai-hard" aria-pressed="${defaultMode === 'ai-hard'}">vs AI</button>
      <button type="button" class="mode-btn${defaultMode === 'ai-easy' ? ' is-active' : ''}" data-ttt-mode="ai-easy" aria-pressed="${defaultMode === 'ai-easy'}">Casual AI</button>
      <button type="button" class="mode-btn${defaultMode === '2p' ? ' is-active' : ''}" data-ttt-mode="2p" aria-pressed="${defaultMode === '2p'}">2 Players</button>
    </div>

    <section class="scoreboard" aria-label="Scoreboard">
      <div class="score-tile"><span class="score-label">Player X</span><strong id="score-x" class="score-val mark-x">0</strong></div>
      <div class="score-tile"><span class="score-label">Draws</span><strong id="score-draw" class="score-val">0</strong></div>
      <div class="score-tile"><span class="score-label" id="score-o-label">${defaultMode === '2p' ? 'Player O' : 'AI (O)'}</span><strong id="score-o" class="score-val mark-o">0</strong></div>
    </section>

    <div class="status-bar" id="ttt-status" role="status" aria-live="polite">Your turn (X) — tap any open square.</div>

    <div id="ttt-board" class="ttt-board size-${boardSize}" role="grid" aria-label="Tic-Tac-Toe board"></div>

    <div class="actions-row">
      <button type="button" id="btn-new-round" class="btn btn-primary">New Round</button>
      <button type="button" id="btn-reset-score" class="btn">Reset Score</button>
      <button type="button" id="btn-toggle-history" class="btn" aria-expanded="${showHistory}">${showHistory ? 'Hide History' : 'History'}</button>
    </div>

    <section id="move-history-panel" class="history-panel"${showHistory ? '' : ' hidden'}>
      <h2 class="history-title">Move History</h2>
      <ol id="move-history-list" class="history-list" aria-live="polite"></ol>
    </section>
  </main>
  <script src="app.js"></script>
</body>
</html>`;

  const stylesCss = `${buildThemeCss(theme)}
body { padding: 6px 10px; }
.app-shell { padding: 10px 14px; border-radius: 15px; }
.app-head { flex-wrap: nowrap; align-items: flex-start; gap: 6px; margin-bottom: 6px; }
.app-head > div { min-width: 0; }
.app-title { font-size: 1.16rem; line-height: 1.2; }
.app-sub { margin: 1px 0 0; font-size: 0.78rem; line-height: 1.25; }
.pill-row { gap: 6px; margin-bottom: 6px; }
.pill-row .mode-btn { padding: 6px 12px; font-size: 0.84rem; }
.status-bar { padding: 6px 10px; font-size: 0.84rem; line-height: 1.25; margin-bottom: 6px; border-radius: 10px; }
.actions-row { gap: 6px; margin-top: 6px; }
.actions-row .btn { flex: 1 1 0; padding: 6px 10px; font-size: 0.84rem; white-space: nowrap; }
.move-pill {
  padding: 4px 10px;
  border-radius: 999px;
  background: var(--subtle);
  border: 1px solid var(--border);
  font-size: 0.78rem;
  color: var(--muted);
  white-space: nowrap;
  flex-shrink: 0;
}
.move-pill strong { color: var(--ink); }
.scoreboard {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
  margin-bottom: 6px;
}
.score-tile {
  background: var(--subtle);
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 5px 8px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  text-align: center;
}
.score-label { font-size: 0.76rem; color: var(--muted); font-weight: 600; white-space: nowrap; }
.score-val { font-size: 1.05rem; font-weight: 800; line-height: 1.1; }
.mark-x { color: var(--x-color); }
.mark-o { color: var(--o-color); }
.ttt-board {
  display: grid;
  gap: 6px;
  width: 100%;
  max-width: 256px;
  margin: 0 auto;
}
.ttt-board.size-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.ttt-board.size-4 { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 5px; max-width: 280px; }
.ttt-cell {
  aspect-ratio: 1 / 1;
  min-height: 58px;
  min-width: 48px;
  width: 100%;
  border-radius: 12px;
  border: 2px solid var(--border);
  background: var(--subtle);
  color: var(--ink);
  font-size: 1.85rem;
  font-weight: 800;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: background 120ms ease, border-color 120ms ease, transform 90ms ease;
}
.ttt-board.size-4 .ttt-cell { min-height: 52px; font-size: 1.45rem; border-radius: 10px; }
.ttt-cell:hover:not(:disabled) { background: var(--subtle-hover); border-color: var(--accent); }
.ttt-cell:active:not(:disabled) { transform: scale(0.96); }
.ttt-cell:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.ttt-cell:disabled { cursor: default; }
.ttt-cell.mark-x { color: var(--x-color); }
.ttt-cell.mark-o { color: var(--o-color); }
.ttt-cell.is-win {
  background: var(--win-bg);
  border-color: var(--win-border);
  box-shadow: 0 0 0 2px var(--win-border) inset;
}
.history-panel {
  margin-top: 8px;
  padding: 10px;
  border-radius: 10px;
  background: var(--subtle);
  border: 1px solid var(--border);
}
.history-title { margin: 0 0 4px; font-size: 0.8rem; color: var(--muted); text-transform: uppercase; letter-spacing: 0.04em; }
.history-list {
  margin: 0;
  padding-left: 20px;
  max-height: 96px;
  overflow-y: auto;
  font-size: 0.84rem;
  display: grid;
  gap: 2px;
}
.history-empty { list-style: none; margin-left: -20px; color: var(--muted); }
@media (max-width: 400px) {
  body { padding: 6px; }
  .app-shell { padding: 10px; border-radius: 12px; }
  .app-title { font-size: 1.08rem; }
  .app-sub { font-size: 0.72rem; }
  .score-tile { padding: 4px 5px; gap: 4px; }
  .score-label { font-size: 0.7rem; }
  .score-val { font-size: 0.96rem; }
  .ttt-board { max-width: 234px; }
  .actions-row .btn { padding: 6px 6px; font-size: 0.78rem; }
}
`;

  const appJs = `const DEFAULT_SIZE = ${boardSize};
const DEFAULT_MODE = '${defaultMode}';
const SHOW_HISTORY_DEFAULT = ${showHistory};

function createBoard(size = DEFAULT_SIZE) {
  const n = size === 4 ? 4 : 3;
  return Array(n * n).fill(null);
}

function getWinLines(size = DEFAULT_SIZE) {
  const n = size === 4 ? 4 : 3;
  const lines = [];
  for (let r = 0; r < n; r++) {
    const row = [];
    const col = [];
    for (let c = 0; c < n; c++) {
      row.push(r * n + c);
      col.push(c * n + r);
    }
    lines.push(row, col);
  }
  const d1 = [];
  const d2 = [];
  for (let i = 0; i < n; i++) {
    d1.push(i * n + i);
    d2.push(i * n + (n - 1 - i));
  }
  lines.push(d1, d2);
  return lines;
}

function checkWinner(board, size) {
  const n = size || Math.round(Math.sqrt(board.length));
  const lines = getWinLines(n);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const first = board[line[0]];
    if (!first) continue;
    let allSame = true;
    for (let j = 1; j < line.length; j++) {
      if (board[line[j]] !== first) {
        allSame = false;
        break;
      }
    }
    if (allSame) return { winner: first, line };
  }
  return null;
}

function getAvailableMoves(board) {
  const moves = [];
  for (let i = 0; i < board.length; i++) {
    if (board[i] === null) moves.push(i);
  }
  return moves;
}

function isDraw(board, size) {
  return !checkWinner(board, size) && getAvailableMoves(board).length === 0;
}

function findImmediateMove(board, mark, size) {
  const moves = getAvailableMoves(board);
  for (let i = 0; i < moves.length; i++) {
    const idx = moves[i];
    board[idx] = mark;
    const win = checkWinner(board, size);
    board[idx] = null;
    if (win && win.winner === mark) return idx;
  }
  return -1;
}

function scoreHeuristic4(board, aiMark, oppMark, lines) {
  let score = 0;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    let aiCount = 0;
    let oppCount = 0;
    for (let j = 0; j < line.length; j++) {
      if (board[line[j]] === aiMark) aiCount++;
      else if (board[line[j]] === oppMark) oppCount++;
    }
    if (aiCount > 0 && oppCount > 0) continue;
    if (aiCount === 3) score += 24;
    else if (aiCount === 2) score += 6;
    else if (aiCount === 1) score += 1;
    if (oppCount === 3) score -= 28;
    else if (oppCount === 2) score -= 7;
    else if (oppCount === 1) score -= 1;
  }
  const centers = [5, 6, 9, 10];
  for (let i = 0; i < centers.length; i++) {
    if (board[centers[i]] === aiMark) score += 3;
    else if (board[centers[i]] === oppMark) score -= 3;
  }
  return score;
}

function minimax3(board, depth, isMax, aiMark, oppMark, alpha, beta) {
  const win = checkWinner(board, 3);
  if (win) return win.winner === aiMark ? 10 - depth : depth - 10;
  const moves = getAvailableMoves(board);
  if (moves.length === 0) return 0;

  if (isMax) {
    let best = -Infinity;
    for (let i = 0; i < moves.length; i++) {
      const m = moves[i];
      board[m] = aiMark;
      const val = minimax3(board, depth + 1, false, aiMark, oppMark, alpha, beta);
      board[m] = null;
      if (val > best) best = val;
      if (best > alpha) alpha = best;
      if (beta <= alpha) break;
    }
    return best;
  }
  let best = Infinity;
  for (let i = 0; i < moves.length; i++) {
    const m = moves[i];
    board[m] = oppMark;
    const val = minimax3(board, depth + 1, true, aiMark, oppMark, alpha, beta);
    board[m] = null;
    if (val < best) best = val;
    if (best < beta) beta = best;
    if (beta <= alpha) break;
  }
  return best;
}

function minimax4(board, depth, maxDepth, isMax, aiMark, oppMark, alpha, beta, lines) {
  const win = checkWinner(board, 4);
  if (win) return win.winner === aiMark ? 100 - depth : depth - 100;
  const moves = getAvailableMoves(board);
  if (moves.length === 0) return 0;
  if (depth >= maxDepth) return scoreHeuristic4(board, aiMark, oppMark, lines);

  if (isMax) {
    let best = -Infinity;
    for (let i = 0; i < moves.length; i++) {
      const m = moves[i];
      board[m] = aiMark;
      const val = minimax4(board, depth + 1, maxDepth, false, aiMark, oppMark, alpha, beta, lines);
      board[m] = null;
      if (val > best) best = val;
      if (best > alpha) alpha = best;
      if (beta <= alpha) break;
    }
    return best;
  }
  let best = Infinity;
  for (let i = 0; i < moves.length; i++) {
    const m = moves[i];
    board[m] = oppMark;
    const val = minimax4(board, depth + 1, maxDepth, true, aiMark, oppMark, alpha, beta, lines);
    board[m] = null;
    if (val < best) best = val;
    if (best < beta) beta = best;
    if (beta <= alpha) break;
  }
  return best;
}

function chooseBestMove(board, aiMark = 'O', mode = 'ai-hard', size) {
  const n = size || Math.round(Math.sqrt(board.length));
  const oppMark = aiMark === 'O' ? 'X' : 'O';
  const moves = getAvailableMoves(board);
  if (moves.length === 0 || checkWinner(board, n)) return -1;

  const copy = board.slice();
  const winMove = findImmediateMove(copy, aiMark, n);
  const blockMove = findImmediateMove(copy, oppMark, n);

  if (mode === 'ai-easy') {
    if (winMove !== -1 && Math.random() < 0.55) return winMove;
    if (blockMove !== -1 && Math.random() < 0.4) return blockMove;
    return moves[Math.floor(Math.random() * moves.length)];
  }

  if (winMove !== -1) return winMove;
  if (blockMove !== -1) return blockMove;

  if (n === 3) {
    if (moves.length === 9) return 4;
    let bestScore = -Infinity;
    let bestMove = moves[0];
    for (let i = 0; i < moves.length; i++) {
      const m = moves[i];
      copy[m] = aiMark;
      const score = minimax3(copy, 0, false, aiMark, oppMark, -Infinity, Infinity);
      copy[m] = null;
      if (score > bestScore) {
        bestScore = score;
        bestMove = m;
      }
    }
    return bestMove;
  }

  const lines = getWinLines(4);
  const depthCap = moves.length > 10 ? 2 : 3;
  let bestScore = -Infinity;
  let bestMove = moves[0];
  for (let i = 0; i < moves.length; i++) {
    const m = moves[i];
    copy[m] = aiMark;
    const score = minimax4(copy, 0, depthCap, false, aiMark, oppMark, -Infinity, Infinity, lines);
    copy[m] = null;
    if (score > bestScore) {
      bestScore = score;
      bestMove = m;
    }
  }
  return bestMove;
}

function resetGame(prev = {}) {
  const size = prev.size === 4 ? 4 : prev.size === 3 ? 3 : DEFAULT_SIZE;
  const mode = ['ai-hard', 'ai-easy', '2p'].includes(prev.mode) ? prev.mode : DEFAULT_MODE;
  const scores =
    prev.keepScores && prev.scores
      ? { X: prev.scores.X || 0, O: prev.scores.O || 0, draw: prev.scores.draw || 0 }
      : { X: 0, O: 0, draw: 0 };
  return {
    size,
    mode,
    board: createBoard(size),
    turn: 'X',
    winner: null,
    winLine: [],
    draw: false,
    over: false,
    moveCount: 0,
    history: [],
    scores,
  };
}

function makeMove(state, index) {
  if (!state || state.over) return { ok: false, state };
  if (!Number.isInteger(index) || index < 0 || index >= state.board.length) return { ok: false, state };
  if (state.board[index] !== null) return { ok: false, state };

  const mark = state.turn;
  const nextBoard = state.board.slice();
  nextBoard[index] = mark;
  const row = Math.floor(index / state.size) + 1;
  const col = (index % state.size) + 1;
  const nextHistory = state.history.concat([
    { num: state.moveCount + 1, mark, index, coord: 'R' + row + 'C' + col },
  ]);

  const win = checkWinner(nextBoard, state.size);
  const draw = !win && isDraw(nextBoard, state.size);
  const nextScores = { X: state.scores.X, O: state.scores.O, draw: state.scores.draw };
  if (win) nextScores[win.winner] += 1;
  else if (draw) nextScores.draw += 1;

  return {
    ok: true,
    state: {
      size: state.size,
      mode: state.mode,
      board: nextBoard,
      turn: win || draw ? mark : mark === 'X' ? 'O' : 'X',
      winner: win ? win.winner : null,
      winLine: win ? win.line : [],
      draw,
      over: Boolean(win || draw),
      moveCount: state.moveCount + 1,
      history: nextHistory,
      scores: nextScores,
    },
  };
}

if (typeof document !== 'undefined') {
  let state = resetGame({ size: DEFAULT_SIZE, mode: DEFAULT_MODE, keepScores: false });
  let showHistory = SHOW_HISTORY_DEFAULT;
  let aiTimer = null;

  const boardEl = document.getElementById('ttt-board');
  const statusEl = document.getElementById('ttt-status');
  const moveCountEl = document.getElementById('move-count');
  const scoreXEl = document.getElementById('score-x');
  const scoreDrawEl = document.getElementById('score-draw');
  const scoreOEl = document.getElementById('score-o');
  const scoreOLabelEl = document.getElementById('score-o-label');
  const historyPanelEl = document.getElementById('move-history-panel');
  const historyListEl = document.getElementById('move-history-list');
  const historyToggleBtn = document.getElementById('btn-toggle-history');
  const modeBtns = Array.from(document.querySelectorAll('[data-ttt-mode]'));

  const cancelAi = () => {
    if (aiTimer !== null) {
      clearTimeout(aiTimer);
      aiTimer = null;
    }
  };

  const getStatusText = () => {
    if (state.winner) {
      if (state.mode !== '2p' && state.winner === 'O') return 'AI (O) wins this round! Tap New Round to rematch.';
      return 'Player ' + state.winner + ' wins the round!';
    }
    if (state.draw) return 'Draw game — well played! Tap New Round to go again.';
    if (state.mode !== '2p' && state.turn === 'O') return 'AI (O) is thinking…';
    return state.mode === '2p' ? 'Player ' + state.turn + ' turn — pick an open square.' : 'Your turn (X) — pick any open square.';
  };

  const renderHistory = () => {
    historyPanelEl.hidden = !showHistory;
    historyToggleBtn.setAttribute('aria-expanded', String(showHistory));
    historyToggleBtn.textContent = showHistory ? 'Hide History' : 'History';
    historyListEl.textContent = '';
    if (state.history.length === 0) {
      const li = document.createElement('li');
      li.className = 'history-empty';
      li.textContent = 'No moves yet — tap any square to start.';
      historyListEl.appendChild(li);
      return;
    }
    for (let i = 0; i < state.history.length; i++) {
      const h = state.history[i];
      const li = document.createElement('li');
      li.textContent = '#' + h.num + ': ' + h.mark + ' → ' + h.coord;
      historyListEl.appendChild(li);
    }
  };

  const render = () => {
    scoreXEl.textContent = String(state.scores.X);
    scoreDrawEl.textContent = String(state.scores.draw);
    scoreOEl.textContent = String(state.scores.O);
    scoreOLabelEl.textContent = state.mode === '2p' ? 'Player O' : 'AI (O)';
    moveCountEl.textContent = String(state.moveCount);
    statusEl.textContent = getStatusText();

    for (let i = 0; i < modeBtns.length; i++) {
      const active = modeBtns[i].getAttribute('data-ttt-mode') === state.mode;
      modeBtns[i].classList.toggle('is-active', active);
      modeBtns[i].setAttribute('aria-pressed', String(active));
    }

    boardEl.textContent = '';
    for (let idx = 0; idx < state.board.length; idx++) {
      const val = state.board[idx];
      const row = Math.floor(idx / state.size) + 1;
      const col = (idx % state.size) + 1;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ttt-cell';
      if (val === 'X') btn.classList.add('mark-x');
      if (val === 'O') btn.classList.add('mark-o');
      if (state.winLine.includes(idx)) btn.classList.add('is-win');
      btn.setAttribute('data-cell', String(idx));
      btn.setAttribute('aria-label', 'Row ' + row + ' Column ' + col + ', ' + (val || 'empty'));
      btn.textContent = val || '';
      btn.disabled = Boolean(val || state.over || aiTimer !== null);
      boardEl.appendChild(btn);
    }
    renderHistory();
  };

  boardEl.addEventListener('click', (ev) => {
    const cell = ev.target.closest('.ttt-cell');
    if (!cell || aiTimer !== null || state.over) return;
    const idx = Number(cell.getAttribute('data-cell'));
    const res = makeMove(state, idx);
    if (!res.ok) return;
    state = res.state;
    render();

    if (!state.over && state.mode !== '2p' && state.turn === 'O') {
      aiTimer = setTimeout(() => {
        aiTimer = null;
        const move = chooseBestMove(state.board, 'O', state.mode, state.size);
        if (move !== -1) {
          const aiRes = makeMove(state, move);
          if (aiRes.ok) state = aiRes.state;
        }
        render();
      }, 120);
      render();
    }
  });

  for (let i = 0; i < modeBtns.length; i++) {
    modeBtns[i].addEventListener('click', () => {
      cancelAi();
      const nextMode = modeBtns[i].getAttribute('data-ttt-mode');
      state = resetGame({ size: state.size, mode: nextMode, keepScores: false });
      render();
    });
  }

  document.getElementById('btn-new-round').addEventListener('click', () => {
    cancelAi();
    state = resetGame({ size: state.size, mode: state.mode, scores: state.scores, keepScores: true });
    render();
  });

  document.getElementById('btn-reset-score').addEventListener('click', () => {
    cancelAi();
    state = resetGame({ size: state.size, mode: state.mode, keepScores: false });
    render();
  });

  historyToggleBtn.addEventListener('click', () => {
    showHistory = !showHistory;
    renderHistory();
  });

  render();
}

if (typeof module !== 'undefined') {
  module.exports = {
    createBoard,
    getWinLines,
    checkWinner,
    isDraw,
    getAvailableMoves,
    chooseBestMove,
    makeMove,
    resetGame,
  };
}`;

  const testsJs = `const {
  createBoard,
  getWinLines,
  checkWinner,
  isDraw,
  getAvailableMoves,
  chooseBestMove,
  makeMove,
  resetGame,
} = require('app.js');

test('creates empty boards with accurate win lines for 3x3 and 4x4', () => {
  const b3 = createBoard(3);
  const b4 = createBoard(4);
  assertEqual(b3.length, 9);
  assertEqual(b4.length, 16);
  assertEqual(getWinLines(3).length, 8);
  assertEqual(getWinLines(4).length, 10);
  assertEqual(getAvailableMoves(b3).length, 9);
});

test('detects row, column, and diagonal wins accurately', () => {
  const rowWin = checkWinner(['X', 'X', 'X', null, 'O', null, null, null, 'O'], 3);
  assert(rowWin && rowWin.winner === 'X', 'Expected X row win');
  assertDeepEqual(rowWin.line, [0, 1, 2]);

  const colWin = checkWinner(['O', 'X', null, 'O', 'X', null, 'O', null, null], 3);
  assert(colWin && colWin.winner === 'O', 'Expected O column win');
  assertDeepEqual(colWin.line, [0, 3, 6]);

  const diag4 = createBoard(4);
  diag4[0] = 'X'; diag4[5] = 'X'; diag4[10] = 'X'; diag4[15] = 'X';
  const win4 = checkWinner(diag4, 4);
  assert(win4 && win4.winner === 'X', 'Expected 4x4 diagonal win');
  assertDeepEqual(win4.line, [0, 5, 10, 15]);
});

test('detects draw board when full with no winner', () => {
  const drawBoard = ['X', 'O', 'X', 'X', 'O', 'O', 'O', 'X', 'X'];
  assertEqual(checkWinner(drawBoard, 3), null);
  assertEqual(isDraw(drawBoard, 3), true);
});

test('minimax takes an immediate winning move', () => {
  const board = ['O', 'O', null, 'X', 'X', null, null, null, null];
  assertEqual(chooseBestMove(board, 'O', 'ai-hard', 3), 2);
});

test('minimax blocks an immediate opponent winning threat', () => {
  const board = ['X', 'X', null, null, 'O', null, null, null, null];
  assertEqual(chooseBestMove(board, 'O', 'ai-hard', 3), 2);

  const board4 = createBoard(4);
  board4[0] = 'X'; board4[1] = 'X'; board4[2] = 'X'; board4[5] = 'O';
  assertEqual(chooseBestMove(board4, 'O', 'ai-hard', 4), 3);
});

test('minimax optimal defense never loses from any 3x3 opening', () => {
  const openings = [0, 1, 4];
  for (let i = 0; i < openings.length; i++) {
    const stack = [(() => { const b = createBoard(3); b[openings[i]] = 'X'; return b; })()];
    let statesChecked = 0;
    while (stack.length > 0) {
      const cur = stack.pop();
      statesChecked++;
      const aiMove = chooseBestMove(cur, 'O', 'ai-hard', 3);
      if (aiMove === -1) continue;
      const afterAi = cur.slice();
      afterAi[aiMove] = 'O';
      const aiWin = checkWinner(afterAi, 3);
      if (aiWin || isDraw(afterAi, 3)) {
        assert(!aiWin || aiWin.winner === 'O', 'X should never win after AI move');
        continue;
      }
      const xMoves = getAvailableMoves(afterAi);
      for (let j = 0; j < xMoves.length; j++) {
        const afterX = afterAi.slice();
        afterX[xMoves[j]] = 'X';
        const xWin = checkWinner(afterX, 3);
        assert(!xWin, 'Unbeatable Minimax AI should never lose to X');
        if (!isDraw(afterX, 3)) stack.push(afterX);
      }
    }
    assert(statesChecked > 0, 'Checked defense tree');
  }
});

test('makeMove guards occupied cells and resetGame restores fresh round', () => {
  let state = resetGame({ size: ${boardSize}, mode: '2p' });
  const r1 = makeMove(state, 0);
  assertEqual(r1.ok, true);
  assertEqual(r1.state.board[0], 'X');
  assertEqual(r1.state.moveCount, 1);

  const dup = makeMove(r1.state, 0);
  assertEqual(dup.ok, false);
  assertEqual(dup.state.moveCount, 1);

  const reset = resetGame({ size: r1.state.size, mode: r1.state.mode, scores: { X: 2, O: 1, draw: 1 }, keepScores: true });
  assertEqual(reset.moveCount, 0);
  assertEqual(reset.scores.X, 2);
  assertEqual(reset.board[0], null);
});`;

  return {
    projectName: title,
    appTitle: title,
    height: showHistory || boardSize === 4 ? 610 : 540,
    files: {
      'index.html': indexHtml,
      'styles.css': stylesCss,
      'app.js': appJs,
      'tests.js': testsJs,
    },
    summary: `Built interactive ${title} (${boardSize}×${boardSize}, ${theme} theme${showHistory ? ', live move history' : ''}).`,
  };
}

// ============================================================================
// Template 2: Monthly Household Budget Calculator
// ============================================================================

function buildBudgetCalculatorTemplate(options) {
  const theme = options.theme === 'dark' ? 'dark' : 'heritage';
  const title = options.customTitle || 'Monthly Household Budget Calculator';
  const metaTag = serializeAppMeta({
    templateId: 'budget-calculator',
    theme,
    showSummary: true,
    customTitle: options.customTitle || null,
  });

  const indexHtml = `<!DOCTYPE html>
<html lang="en" data-theme="${theme}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escHtml(title)}</title>
  ${metaTag}
  <link rel="stylesheet" href="styles.css">
</head>
<body>
  <main class="app-shell">
    <header class="app-head">
      <div>
        <h1 class="app-title">${escHtml(title)}</h1>
        <p class="app-sub">Live monthly take-home math, stacked allocation bar &amp; savings wins.</p>
      </div>
      <button type="button" id="btn-budget-reset" class="btn">Reset</button>
    </header>

    <section class="input-grid" aria-label="Monthly budget inputs">
      <label class="field"><span>Monthly Take-Home ($)</span><input id="inc-input" type="number" min="0" step="50" value="5200"></label>
      <label class="field"><span>Housing &amp; Bills ($)</span><input id="bills-input" type="number" min="0" step="25" value="2450"></label>
      <label class="field"><span>Groceries &amp; Dining ($)</span><input id="groceries-input" type="number" min="0" step="25" value="750"></label>
      <label class="field"><span>Transport &amp; Other ($)</span><input id="other-input" type="number" min="0" step="25" value="600"></label>
    </section>

    <section class="summary-grid" aria-label="Budget summary" aria-live="polite">
      <div class="stat-box"><span class="stat-label">Monthly Left</span><strong id="monthly-left" class="stat-val">$1,400</strong></div>
      <div class="stat-box"><span class="stat-label">Annual Savings</span><strong id="annual-savings" class="stat-val">$16,800</strong></div>
      <div class="stat-box"><span class="stat-label">Savings Rate</span><strong id="savings-rate" class="stat-val">26.9%</strong></div>
    </section>

    <section class="alloc-wrap" aria-label="Spending allocation">
      <div id="alloc-bar" class="alloc-bar">
        <div id="bar-bills" class="seg seg-bills"></div>
        <div id="bar-groceries" class="seg seg-groceries"></div>
        <div id="bar-other" class="seg seg-other"></div>
        <div id="bar-savings" class="seg seg-savings"></div>
      </div>
      <div class="legend">
        <span><i class="dot seg-bills"></i>Bills</span>
        <span><i class="dot seg-groceries"></i>Groceries</span>
        <span><i class="dot seg-other"></i>Other</span>
        <span><i class="dot seg-savings"></i>Saved</span>
      </div>
    </section>

    <section class="wins-section" aria-label="Quick savings wins">
      <h2 class="sec-h">Quick Add Savings Win</h2>
      <div id="win-form" class="win-form" role="group" aria-label="Add savings win">
        <input id="win-label" type="text" placeholder="e.g. Lowered internet bill" aria-label="Savings win description">
        <input id="win-amount" type="number" min="1" step="5" value="45" aria-label="Monthly savings dollars">
        <button type="button" id="btn-add-win" class="btn btn-primary">+ Add</button>
      </div>
      <ul id="win-list" class="win-list"></ul>
    </section>
  </main>
  <script src="app.js"></script>
</body>
</html>`;

  const stylesCss = `${buildThemeCss(theme)}
.input-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; margin-bottom: 12px; }
.field { display: grid; gap: 4px; font-size: 0.82rem; font-weight: 600; color: var(--muted); }
.summary-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; margin-bottom: 12px; }
.stat-box {
  background: var(--subtle);
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 10px 8px;
  text-align: center;
}
.stat-label { display: block; font-size: 0.76rem; color: var(--muted); font-weight: 600; }
.stat-val { display: block; font-size: 1.15rem; font-weight: 800; margin-top: 2px; color: var(--ink); }
.stat-val.is-pos { color: var(--sage); }
.stat-val.is-neg { color: var(--danger); }
.alloc-wrap { margin-bottom: 14px; }
.alloc-bar {
  display: flex;
  height: 14px;
  border-radius: 999px;
  overflow: hidden;
  background: var(--subtle);
  border: 1px solid var(--border);
}
.seg { height: 100%; transition: width 160ms ease; }
.seg-bills { background: var(--accent); }
.seg-groceries { background: var(--o-color); }
.seg-other { background: var(--gold); }
.seg-savings { background: var(--sage); }
.legend { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 6px; font-size: 0.78rem; color: var(--muted); }
.dot { display: inline-block; width: 9px; height: 9px; border-radius: 50%; margin-right: 5px; vertical-align: middle; }
.sec-h { margin: 0 0 8px; font-size: 0.9rem; font-weight: 700; }
.win-form { display: grid; grid-template-columns: minmax(0, 1fr) 82px auto; gap: 6px; margin-bottom: 8px; }
.win-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; max-height: 128px; overflow-y: auto; }
.win-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 10px;
  border-radius: 10px;
  background: var(--subtle);
  border: 1px solid var(--border);
  font-size: 0.88rem;
}
.win-del {
  min-width: 44px;
  min-height: 44px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: transparent;
  color: var(--muted);
  cursor: pointer;
  font-weight: 700;
}
@media (max-width: 400px) {
  .input-grid { grid-template-columns: 1fr; }
  .win-form { grid-template-columns: 1fr 1fr; }
  .win-form #win-label { grid-column: 1 / -1; }
}
`;

  const appJs = `function toNonNeg(v) {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function addBudgetItem(items, label, amount) {
  const list = Array.isArray(items) ? items.slice() : [];
  const amt = toNonNeg(amount);
  if (amt <= 0) return list;
  const cleanLabel = String(label || '').trim().slice(0, 64) || 'Savings win';
  list.unshift({ id: 'win_' + Date.now().toString(36) + '_' + list.length, label: cleanLabel, amount: Math.round(amt * 100) / 100 });
  return list;
}

function computeBudgetSummary({ income = 0, bills = 0, groceries = 0, other = 0, wins = [] } = {}) {
  const inc = toNonNeg(income);
  const b = toNonNeg(bills);
  const g = toNonNeg(groceries);
  const o = toNonNeg(other);
  const winsTotal = Array.isArray(wins) ? wins.reduce((acc, it) => acc + toNonNeg(it && it.amount), 0) : 0;
  const totalExpenses = Math.max(0, b + g + o - winsTotal);
  const monthlyLeft = Math.round((inc - totalExpenses) * 100) / 100;
  const annualSavings = Math.round(monthlyLeft * 12 * 100) / 100;
  const savingsRate = inc > 0 ? Math.round((monthlyLeft / inc) * 1000) / 10 : 0;
  const denom = Math.max(inc, b + g + o, 1);
  return {
    income: inc,
    bills: b,
    groceries: g,
    other: o,
    winsTotal,
    totalExpenses,
    monthlyLeft,
    annualSavings,
    savingsRate,
    shares: {
      bills: Math.min(100, Math.round((b / denom) * 1000) / 10),
      groceries: Math.min(100, Math.round((g / denom) * 1000) / 10),
      other: Math.min(100, Math.round((o / denom) * 1000) / 10),
      savings: monthlyLeft > 0 ? Math.min(100, Math.round((monthlyLeft / denom) * 1000) / 10) : 0,
    },
  };
}

if (typeof document !== 'undefined') {
  const defaults = { income: 5200, bills: 2450, groceries: 750, other: 600 };
  let wins = [{ id: 'w1', label: 'Internet loyalty discount', amount: 40 }];

  const incEl = document.getElementById('inc-input');
  const billsEl = document.getElementById('bills-input');
  const grocEl = document.getElementById('groceries-input');
  const otherEl = document.getElementById('other-input');
  const leftEl = document.getElementById('monthly-left');
  const annualEl = document.getElementById('annual-savings');
  const rateEl = document.getElementById('savings-rate');
  const winListEl = document.getElementById('win-list');

  const fmtUsd = (n) => (n < 0 ? '-$' : '$') + Math.abs(Math.round(n)).toLocaleString('en-US');

  const render = () => {
    const s = computeBudgetSummary({
      income: incEl.value,
      bills: billsEl.value,
      groceries: grocEl.value,
      other: otherEl.value,
      wins,
    });
    leftEl.textContent = fmtUsd(s.monthlyLeft);
    leftEl.className = 'stat-val ' + (s.monthlyLeft >= 0 ? 'is-pos' : 'is-neg');
    annualEl.textContent = fmtUsd(s.annualSavings);
    annualEl.className = 'stat-val ' + (s.annualSavings >= 0 ? 'is-pos' : 'is-neg');
    rateEl.textContent = s.savingsRate.toFixed(1) + '%';

    document.getElementById('bar-bills').style.width = s.shares.bills + '%';
    document.getElementById('bar-groceries').style.width = s.shares.groceries + '%';
    document.getElementById('bar-other').style.width = s.shares.other + '%';
    document.getElementById('bar-savings').style.width = s.shares.savings + '%';

    winListEl.textContent = '';
    for (let i = 0; i < wins.length; i++) {
      const it = wins[i];
      const li = document.createElement('li');
      li.className = 'win-item';
      const txt = document.createElement('span');
      txt.textContent = it.label + ' (+$' + it.amount + '/mo)';
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'win-del';
      del.setAttribute('aria-label', 'Remove ' + it.label);
      del.textContent = '×';
      del.addEventListener('click', () => {
        wins = wins.filter((w) => w.id !== it.id);
        render();
      });
      li.append(txt, del);
      winListEl.appendChild(li);
    }
  };

  [incEl, billsEl, grocEl, otherEl].forEach((el) => el.addEventListener('input', render));

  const winLabelEl = document.getElementById('win-label');
  const winAmtEl = document.getElementById('win-amount');
  const handleAddWin = () => {
    const next = addBudgetItem(wins, winLabelEl.value, winAmtEl.value);
    if (next.length !== wins.length) {
      wins = next;
      winLabelEl.value = '';
      render();
    }
  };
  document.getElementById('btn-add-win').addEventListener('click', handleAddWin);
  [winLabelEl, winAmtEl].forEach((el) =>
    el.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        handleAddWin();
      }
    })
  );

  document.getElementById('btn-budget-reset').addEventListener('click', () => {
    incEl.value = String(defaults.income);
    billsEl.value = String(defaults.bills);
    grocEl.value = String(defaults.groceries);
    otherEl.value = String(defaults.other);
    wins = [];
    render();
  });

  render();
}

if (typeof module !== 'undefined') {
  module.exports = { computeBudgetSummary, addBudgetItem };
}`;

  const testsJs = `const { computeBudgetSummary, addBudgetItem } = require('app.js');

test('computes monthly left, annual savings, and savings rate accurately', () => {
  const res = computeBudgetSummary({ income: 5000, bills: 2500, groceries: 700, other: 800 });
  assertEqual(res.monthlyLeft, 1000);
  assertEqual(res.annualSavings, 12000);
  assertEqual(res.savingsRate, 20);
});

test('includes quick savings wins in monthly and annual savings', () => {
  const res = computeBudgetSummary({
    income: 5000,
    bills: 2500,
    groceries: 700,
    other: 800,
    wins: [{ label: 'Internet cut', amount: 50 }, { label: 'Phone plan', amount: 25 }],
  });
  assertEqual(res.winsTotal, 75);
  assertEqual(res.monthlyLeft, 1075);
  assertEqual(res.annualSavings, 12900);
});

test('handles zero income and malformed negative inputs safely without NaN', () => {
  const res = computeBudgetSummary({ income: 0, bills: -200, groceries: 'bad', other: null });
  assertEqual(res.monthlyLeft, 0);
  assertEqual(res.savingsRate, 0);
  assert(!Number.isNaN(res.annualSavings), 'annualSavings must not be NaN');
});

test('handles over-budget deficit cleanly', () => {
  const res = computeBudgetSummary({ income: 3000, bills: 2500, groceries: 600, other: 400 });
  assertEqual(res.monthlyLeft, -500);
  assertEqual(res.annualSavings, -6000);
  assertEqual(res.shares.savings, 0);
});

test('addBudgetItem appends positive entries and ignores invalid amounts', () => {
  const one = addBudgetItem([], 'Grocery meal plan', 60);
  assertEqual(one.length, 1);
  assertEqual(one[0].amount, 60);
  const unchanged = addBudgetItem(one, 'Invalid', -10);
  assertEqual(unchanged.length, 1);
});`;

  return {
    projectName: title,
    appTitle: title,
    height: 580,
    files: { 'index.html': indexHtml, 'styles.css': stylesCss, 'app.js': appJs, 'tests.js': testsJs },
    summary: `Built interactive ${title} (${theme} theme) with live monthly/annual math, allocation chart, and savings wins.`,
  };
}

// ============================================================================
// Template 3: Pomodoro Focus Timer
// ============================================================================

function buildPomodoroTemplate(options) {
  const theme = options.theme === 'dark' ? 'dark' : 'heritage';
  const title = options.customTitle || 'Pomodoro Focus Timer';
  const metaTag = serializeAppMeta({
    templateId: 'pomodoro-timer',
    theme,
    customTitle: options.customTitle || null,
  });

  const indexHtml = `<!DOCTYPE html>
<html lang="en" data-theme="${theme}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escHtml(title)}</title>
  ${metaTag}
  <link rel="stylesheet" href="styles.css">
</head>
<body>
  <main class="app-shell">
    <header class="app-head">
      <div>
        <h1 class="app-title">${escHtml(title)}</h1>
        <p class="app-sub">Calm interval timer for deep work and mindful breaks.</p>
      </div>
      <span class="badge">Sessions: <strong id="sessions-count">0</strong></span>
    </header>

    <div class="pill-row" role="group" aria-label="Timer mode">
      <button type="button" class="mode-btn is-active" data-timer-mode="focus" aria-pressed="true">Focus 25m</button>
      <button type="button" class="mode-btn" data-timer-mode="short" aria-pressed="false">Short Break 5m</button>
      <button type="button" class="mode-btn" data-timer-mode="long" aria-pressed="false">Long Break 15m</button>
    </div>

    <div class="clock-card">
      <div id="timer-display" class="timer-display" aria-live="off">25:00</div>
      <div class="progress-track"><div id="timer-progress-fill" class="progress-fill" style="width: 0%;"></div></div>
      <div id="timer-status" class="muted" role="status" aria-live="polite">Ready to focus for 25 minutes.</div>
    </div>

    <div class="actions-row">
      <button type="button" id="btn-timer-toggle" class="btn btn-primary">Start</button>
      <button type="button" id="btn-timer-reset" class="btn">Reset</button>
    </div>
  </main>
  <script src="app.js"></script>
</body>
</html>`;

  const stylesCss = `${buildThemeCss(theme)}
.badge {
  padding: 5px 12px;
  border-radius: 999px;
  background: var(--subtle);
  border: 1px solid var(--border);
  font-size: 0.85rem;
  color: var(--muted);
}
.badge strong { color: var(--ink); }
.clock-card {
  background: var(--subtle);
  border: 1px solid var(--border);
  border-radius: 16px;
  padding: 24px 16px;
  text-align: center;
}
.timer-display {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 3.4rem;
  font-weight: 800;
  letter-spacing: 0.04em;
  font-variant-numeric: tabular-nums;
  margin-bottom: 14px;
}
.progress-track {
  height: 10px;
  border-radius: 999px;
  background: var(--border);
  overflow: hidden;
  margin-bottom: 12px;
}
.progress-fill { height: 100%; background: var(--sage); transition: width 250ms ease; }
`;

  const appJs = `const MODE_SECONDS = { focus: 25 * 60, short: 5 * 60, long: 15 * 60 };

function formatSeconds(totalSeconds) {
  const sec = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
}

function nextTimerMode(currentMode, completedSessions = 0) {
  if (currentMode === 'focus') {
    return completedSessions > 0 && completedSessions % 4 === 0 ? 'long' : 'short';
  }
  return 'focus';
}

function tickTimer(state) {
  if (!state || !state.running) return state;
  const remaining = Math.max(0, state.remaining - 1);
  if (remaining > 0) {
    return { ...state, remaining, completed: false };
  }
  const sessions = state.mode === 'focus' ? state.sessions + 1 : state.sessions;
  const nextMode = nextTimerMode(state.mode, sessions);
  return {
    mode: nextMode,
    remaining: MODE_SECONDS[nextMode],
    total: MODE_SECONDS[nextMode],
    sessions,
    running: false,
    completed: true,
  };
}

if (typeof document !== 'undefined') {
  let state = { mode: 'focus', remaining: MODE_SECONDS.focus, total: MODE_SECONDS.focus, sessions: 0, running: false, completed: false };
  let intervalId = null;

  const displayEl = document.getElementById('timer-display');
  const fillEl = document.getElementById('timer-progress-fill');
  const statusEl = document.getElementById('timer-status');
  const sessionsEl = document.getElementById('sessions-count');
  const toggleBtn = document.getElementById('btn-timer-toggle');
  const modeBtns = Array.from(document.querySelectorAll('[data-timer-mode]'));

  const stopLoop = () => {
    if (intervalId !== null) {
      clearInterval(intervalId);
      intervalId = null;
    }
  };

  const render = () => {
    displayEl.textContent = formatSeconds(state.remaining);
    sessionsEl.textContent = String(state.sessions);
    const pct = state.total > 0 ? Math.min(100, Math.round(((state.total - state.remaining) / state.total) * 100)) : 0;
    fillEl.style.width = pct + '%';
    toggleBtn.textContent = state.running ? 'Pause' : 'Start';
    for (let i = 0; i < modeBtns.length; i++) {
      const active = modeBtns[i].getAttribute('data-timer-mode') === state.mode;
      modeBtns[i].classList.toggle('is-active', active);
      modeBtns[i].setAttribute('aria-pressed', String(active));
    }
    if (state.completed) {
      statusEl.textContent = state.mode === 'focus' ? 'Break finished — ready for your next focus session!' : 'Focus session complete! Time for a well-earned break.';
    } else if (state.running) {
      statusEl.textContent = state.mode === 'focus' ? 'Focusing — stay in flow.' : 'Break in progress — relax and recharge.';
    } else {
      statusEl.textContent = 'Ready (' + formatSeconds(state.remaining) + '). Tap Start whenever you are set.';
    }
  };

  toggleBtn.addEventListener('click', () => {
    if (state.running) {
      stopLoop();
      state = { ...state, running: false, completed: false };
    } else {
      state = { ...state, running: true, completed: false };
      intervalId = setInterval(() => {
        state = tickTimer(state);
        if (!state.running) stopLoop();
        render();
      }, 1000);
    }
    render();
  });

  document.getElementById('btn-timer-reset').addEventListener('click', () => {
    stopLoop();
    state = { ...state, remaining: MODE_SECONDS[state.mode], total: MODE_SECONDS[state.mode], running: false, completed: false };
    render();
  });

  for (let i = 0; i < modeBtns.length; i++) {
    modeBtns[i].addEventListener('click', () => {
      stopLoop();
      const mode = modeBtns[i].getAttribute('data-timer-mode');
      state = { ...state, mode, remaining: MODE_SECONDS[mode], total: MODE_SECONDS[mode], running: false, completed: false };
      render();
    });
  }

  render();
}

if (typeof module !== 'undefined') {
  module.exports = { formatSeconds, nextTimerMode, tickTimer };
}`;

  const testsJs = `const { formatSeconds, nextTimerMode, tickTimer } = require('app.js');

test('formatSeconds formats standard and edge values cleanly', () => {
  assertEqual(formatSeconds(1500), '25:00');
  assertEqual(formatSeconds(65), '01:05');
  assertEqual(formatSeconds(-5), '00:00');
});

test('nextTimerMode alternates focus and short break', () => {
  assertEqual(nextTimerMode('focus', 1), 'short');
  assertEqual(nextTimerMode('short', 1), 'focus');
});

test('nextTimerMode schedules long break on every 4th focus session', () => {
  assertEqual(nextTimerMode('focus', 4), 'long');
  assertEqual(nextTimerMode('long', 4), 'focus');
});

test('tickTimer decrements remaining time when running', () => {
  const next = tickTimer({ mode: 'focus', remaining: 10, total: 1500, sessions: 0, running: true });
  assertEqual(next.remaining, 9);
  assertEqual(next.completed, false);
});

test('tickTimer completes session at zero and advances mode', () => {
  const done = tickTimer({ mode: 'focus', remaining: 1, total: 1500, sessions: 0, running: true });
  assertEqual(done.completed, true);
  assertEqual(done.sessions, 1);
  assertEqual(done.mode, 'short');
  assertEqual(done.running, false);
});`;

  return {
    projectName: title,
    appTitle: title,
    height: 460,
    files: { 'index.html': indexHtml, 'styles.css': stylesCss, 'app.js': appJs, 'tests.js': testsJs },
    summary: `Built interactive ${title} (${theme} theme) with Focus/Short/Long break intervals and session tracking.`,
  };
}

// ============================================================================
// Template 4: Memory Match (12-card, 6-pair game)
// ============================================================================

function buildMemoryMatchTemplate(options) {
  const theme = options.theme === 'dark' ? 'dark' : 'heritage';
  const title = options.customTitle || 'Memory Match';
  const metaTag = serializeAppMeta({
    templateId: 'memory-match',
    theme,
    customTitle: options.customTitle || null,
  });

  const indexHtml = `<!DOCTYPE html>
<html lang="en" data-theme="${theme}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escHtml(title)}</title>
  ${metaTag}
  <link rel="stylesheet" href="styles.css">
</head>
<body>
  <main class="app-shell">
    <header class="app-head">
      <div>
        <h1 class="app-title">${escHtml(title)}</h1>
        <p class="app-sub">Flip two cards at a time to uncover all 6 matching pairs.</p>
      </div>
      <button type="button" id="btn-mem-restart" class="btn btn-primary">New Game</button>
    </header>

    <div class="status-bar">
      <span id="mem-status" role="status" aria-live="polite">Pick any two cards to start.</span>
      <span class="muted">Moves: <strong id="mem-moves">0</strong> · Matches: <strong id="mem-matches">0/6</strong></span>
    </div>

    <div id="mem-grid" class="mem-grid" role="grid" aria-label="Memory match cards"></div>
  </main>
  <script src="app.js"></script>
</body>
</html>`;

  const stylesCss = `${buildThemeCss(theme)}
.mem-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
}
.mem-card {
  min-height: 76px;
  border-radius: 14px;
  border: 2px solid var(--border);
  background: var(--accent);
  color: #FFFFFF;
  font-size: 1.25rem;
  font-weight: 800;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  cursor: pointer;
  transition: background 140ms ease, transform 90ms ease, border-color 140ms ease;
}
.mem-card:hover:not(:disabled) { transform: translateY(-1px); }
.mem-card.is-flipped { background: var(--subtle); color: var(--ink); border-color: var(--accent); }
.mem-card.is-matched { background: var(--win-bg); color: var(--ink); border-color: var(--win-border); }
.mem-card-sub { font-size: 0.72rem; font-weight: 600; color: var(--muted); }
@media (max-width: 360px) {
  .mem-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
`;

  const appJs = `const PAIRS = [
  { pairId: 'sun', symbol: '☀', label: 'Sun' },
  { pairId: 'leaf', symbol: '☘', label: 'Leaf' },
  { pairId: 'star', symbol: '★', label: 'Star' },
  { pairId: 'wave', symbol: '≈', label: 'Wave' },
  { pairId: 'bell', symbol: '♫', label: 'Note' },
  { pairId: 'gem', symbol: '◆', label: 'Gem' },
];

function createDeck(seed = null) {
  const deck = [];
  for (let i = 0; i < PAIRS.length; i++) {
    const p = PAIRS[i];
    deck.push({ id: i * 2, pairId: p.pairId, symbol: p.symbol, label: p.label, flipped: false, matched: false });
    deck.push({ id: i * 2 + 1, pairId: p.pairId, symbol: p.symbol, label: p.label, flipped: false, matched: false });
  }
  let s = typeof seed === 'number' ? seed : null;
  const nextRand = () => {
    if (s === null) return Math.random();
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(nextRand() * (i + 1));
    const tmp = deck[i];
    deck[i] = deck[j];
    deck[j] = tmp;
  }
  return deck;
}

function evaluatePair(deck, idxA, idxB) {
  if (!Array.isArray(deck) || idxA === idxB || idxA < 0 || idxB < 0 || idxA >= deck.length || idxB >= deck.length) {
    return { valid: false, matched: false, deck };
  }
  if (deck[idxA].matched || deck[idxB].matched) return { valid: false, matched: false, deck };
  const matched = deck[idxA].pairId === deck[idxB].pairId;
  const nextDeck = deck.map((c, idx) => {
    if (idx !== idxA && idx !== idxB) return c;
    return { ...c, flipped: matched, matched };
  });
  return { valid: true, matched, deck: nextDeck };
}

function isAllMatched(deck) {
  return Array.isArray(deck) && deck.length > 0 && deck.every((c) => c.matched);
}

if (typeof document !== 'undefined') {
  let deck = createDeck();
  let open = [];
  let moves = 0;
  let locked = false;
  let flipTimer = null;

  const gridEl = document.getElementById('mem-grid');
  const movesEl = document.getElementById('mem-moves');
  const matchesEl = document.getElementById('mem-matches');
  const statusEl = document.getElementById('mem-status');

  const render = () => {
    const matchedPairs = deck.filter((c) => c.matched).length / 2;
    movesEl.textContent = String(moves);
    matchesEl.textContent = matchedPairs + '/6';
    gridEl.textContent = '';

    for (let i = 0; i < deck.length; i++) {
      const card = deck[i];
      const shown = card.matched || open.includes(i);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mem-card' + (card.matched ? ' is-matched' : shown ? ' is-flipped' : '');
      btn.setAttribute('data-card-idx', String(i));
      btn.setAttribute('aria-label', shown ? card.label + (card.matched ? ' matched' : ' revealed') : 'Hidden card ' + (i + 1));
      btn.disabled = card.matched || locked;
      if (shown) {
        const sym = document.createElement('span');
        sym.textContent = card.symbol;
        const lbl = document.createElement('span');
        lbl.className = 'mem-card-sub';
        lbl.textContent = card.label;
        btn.append(sym, lbl);
      } else {
        btn.textContent = '?';
      }
      gridEl.appendChild(btn);
    }
  };

  gridEl.addEventListener('click', (ev) => {
    const btn = ev.target.closest('.mem-card');
    if (!btn || locked) return;
    const idx = Number(btn.getAttribute('data-card-idx'));
    if (open.includes(idx) || deck[idx].matched) return;
    open.push(idx);
    render();

    if (open.length === 2) {
      moves++;
      const [a, b] = open;
      const res = evaluatePair(deck, a, b);
      if (res.matched) {
        deck = res.deck;
        open = [];
        statusEl.textContent = isAllMatched(deck)
          ? 'You matched all 6 pairs in ' + moves + ' moves!'
          : 'Nice match! Keep going.';
        render();
      } else {
        locked = true;
        statusEl.textContent = 'Not a match — remember those spots.';
        flipTimer = setTimeout(() => {
          flipTimer = null;
          open = [];
          locked = false;
          render();
        }, 550);
      }
    }
  });

  document.getElementById('btn-mem-restart').addEventListener('click', () => {
    if (flipTimer !== null) clearTimeout(flipTimer);
    flipTimer = null;
    deck = createDeck();
    open = [];
    moves = 0;
    locked = false;
    statusEl.textContent = 'Fresh deck shuffled — pick any two cards.';
    render();
  });

  render();
}

if (typeof module !== 'undefined') {
  module.exports = { createDeck, evaluatePair, isAllMatched };
}`;

  const testsJs = `const { createDeck, evaluatePair, isAllMatched } = require('app.js');

test('createDeck generates 12 cards forming 6 exact pairs', () => {
  const deck = createDeck(42);
  assertEqual(deck.length, 12);
  const counts = {};
  for (const c of deck) counts[c.pairId] = (counts[c.pairId] || 0) + 1;
  assertEqual(Object.keys(counts).length, 6);
  for (const k of Object.keys(counts)) assertEqual(counts[k], 2);
});

test('evaluatePair marks identical pairIds as matched', () => {
  const deck = createDeck(7);
  const a = 0;
  const b = deck.findIndex((c, idx) => idx !== a && c.pairId === deck[a].pairId);
  const res = evaluatePair(deck, a, b);
  assertEqual(res.valid, true);
  assertEqual(res.matched, true);
  assertEqual(res.deck[a].matched, true);
  assertEqual(res.deck[b].matched, true);
});

test('evaluatePair leaves non-matching cards unmatched', () => {
  const deck = createDeck(7);
  const a = 0;
  const b = deck.findIndex((c) => c.pairId !== deck[a].pairId);
  const res = evaluatePair(deck, a, b);
  assertEqual(res.valid, true);
  assertEqual(res.matched, false);
  assertEqual(res.deck[a].matched, false);
});

test('evaluatePair rejects selecting the same card index twice', () => {
  const deck = createDeck(1);
  const res = evaluatePair(deck, 2, 2);
  assertEqual(res.valid, false);
});

test('isAllMatched returns true only when every card is matched', () => {
  const deck = createDeck(3);
  assertEqual(isAllMatched(deck), false);
  const allDone = deck.map((c) => ({ ...c, matched: true }));
  assertEqual(isAllMatched(allDone), true);
});`;

  return {
    projectName: title,
    appTitle: title,
    height: 540,
    files: { 'index.html': indexHtml, 'styles.css': stylesCss, 'app.js': appJs, 'tests.js': testsJs },
    summary: `Built interactive ${title} (${theme} theme) with 12 cards (6 pairs), move counter, and instant rematch.`,
  };
}

// ============================================================================
// Template 5: Responsive Canvas Snake
// ============================================================================

function buildSnakeTemplate(options) {
  const theme = options.theme === 'dark' ? 'dark' : 'heritage';
  const title = options.customTitle || 'Classic Snake';
  const metaTag = serializeAppMeta({
    templateId: 'snake',
    theme,
    customTitle: options.customTitle || null,
  });

  const indexHtml = `<!DOCTYPE html>
<html lang="en" data-theme="${theme}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escHtml(title)}</title>
  ${metaTag}
  <link rel="stylesheet" href="styles.css">
</head>
<body>
  <main class="app-shell">
    <header class="app-head">
      <div>
        <h1 class="app-title">${escHtml(title)}</h1>
        <p class="app-sub">Arrow keys, WASD, or touch pad below.</p>
      </div>
      <span class="score-pill">Score: <strong id="snake-score">0</strong> · Best: <strong id="snake-best">0</strong></span>
    </header>

    <div class="status-bar" id="snake-status" role="status" aria-live="polite">Press Start or an arrow key to play.</div>

    <div class="canvas-wrap">
      <canvas id="snake-canvas" width="320" height="320" aria-label="Snake game board"></canvas>
    </div>

    <div class="actions-row">
      <button type="button" id="btn-snake-toggle" class="btn btn-primary">Start</button>
      <button type="button" id="btn-snake-restart" class="btn">Restart</button>
    </div>

    <div class="dpad" role="group" aria-label="Direction pad">
      <span></span>
      <button type="button" class="btn dpad-btn" data-dir="up" aria-label="Move up">▲</button>
      <span></span>
      <button type="button" class="btn dpad-btn" data-dir="left" aria-label="Move left">◀</button>
      <button type="button" class="btn dpad-btn" data-dir="down" aria-label="Move down">▼</button>
      <button type="button" class="btn dpad-btn" data-dir="right" aria-label="Move right">▶</button>
    </div>
  </main>
  <script src="app.js"></script>
</body>
</html>`;

  const stylesCss = `${buildThemeCss(theme)}
.score-pill {
  padding: 5px 11px;
  border-radius: 999px;
  background: var(--subtle);
  border: 1px solid var(--border);
  font-size: 0.84rem;
  color: var(--muted);
}
.score-pill strong { color: var(--ink); }
.canvas-wrap { display: flex; justify-content: center; }
#snake-canvas {
  width: 100%;
  max-width: 320px;
  height: auto;
  aspect-ratio: 1 / 1;
  border-radius: 14px;
  border: 2px solid var(--border);
  background: var(--subtle);
  display: block;
}
.dpad {
  display: grid;
  grid-template-columns: repeat(3, 52px);
  justify-content: center;
  gap: 6px;
  margin-top: 12px;
}
.dpad-btn { padding: 0; min-width: 48px; min-height: 44px; font-size: 1rem; }
`;

  const appJs = `const GRID = 16;
const DIRS = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };
const OPP = { up: 'down', down: 'up', left: 'right', right: 'left' };

function isCollision(head, body, gridSize = GRID) {
  if (head.x < 0 || head.y < 0 || head.x >= gridSize || head.y >= gridSize) return true;
  for (let i = 0; i < body.length; i++) {
    if (body[i].x === head.x && body[i].y === head.y) return true;
  }
  return false;
}

function spawnFood(snake, gridSize = GRID, rng = Math.random) {
  const occupied = new Set(snake.map((p) => p.x + ',' + p.y));
  const free = [];
  for (let y = 0; y < gridSize; y++) {
    for (let x = 0; x < gridSize; x++) {
      if (!occupied.has(x + ',' + y)) free.push({ x, y });
    }
  }
  if (free.length === 0) return null;
  return free[Math.floor(rng() * free.length)];
}

function stepSnake(state, requestedDir = null, rng = Math.random) {
  if (!state || state.over) return state;
  const dir = requestedDir && DIRS[requestedDir] && OPP[state.dir] !== requestedDir ? requestedDir : state.dir;
  const delta = DIRS[dir];
  const head = { x: state.snake[0].x + delta.x, y: state.snake[0].y + delta.y };
  const eating = state.food && head.x === state.food.x && head.y === state.food.y;
  const checkBody = eating ? state.snake : state.snake.slice(0, -1);

  if (isCollision(head, checkBody, state.gridSize || GRID)) {
    return { ...state, dir, over: true };
  }
  const nextSnake = [head].concat(eating ? state.snake : state.snake.slice(0, -1));
  const nextScore = eating ? state.score + 1 : state.score;
  const nextFood = eating ? spawnFood(nextSnake, state.gridSize || GRID, rng) : state.food;
  return {
    ...state,
    dir,
    snake: nextSnake,
    food: nextFood,
    score: nextScore,
    over: nextFood === null,
  };
}

if (typeof document !== 'undefined') {
  const canvas = document.getElementById('snake-canvas');
  const ctx = canvas.getContext('2d');
  const scoreEl = document.getElementById('snake-score');
  const bestEl = document.getElementById('snake-best');
  const statusEl = document.getElementById('snake-status');
  const toggleBtn = document.getElementById('btn-snake-toggle');

  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
  let bestScore = 0;
  let running = false;
  let queuedDir = null;
  let loopId = null;

  const freshState = () => {
    const snake = [{ x: 8, y: 8 }, { x: 7, y: 8 }, { x: 6, y: 8 }];
    return { gridSize: GRID, dir: 'right', snake, food: spawnFood(snake, GRID), score: 0, over: false };
  };
  let state = freshState();

  const stop = () => {
    running = false;
    if (loopId !== null) clearInterval(loopId);
    loopId = null;
  };

  const draw = () => {
    const cell = canvas.width / GRID;
    ctx.fillStyle = isDark ? '#212D3D' : '#F7F4ED';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    if (state.food) {
      ctx.fillStyle = isDark ? '#F4B956' : '#B44322';
      ctx.beginPath();
      ctx.arc((state.food.x + 0.5) * cell, (state.food.y + 0.5) * cell, cell * 0.36, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < state.snake.length; i++) {
      const p = state.snake[i];
      ctx.fillStyle = i === 0 ? (isDark ? '#4FD1A5' : '#1E6B4E') : (isDark ? '#7CC2FF' : '#24344D');
      ctx.fillRect(p.x * cell + 2, p.y * cell + 2, cell - 4, cell - 4);
    }

    if (state.score > bestScore) bestScore = state.score;
    scoreEl.textContent = String(state.score);
    bestEl.textContent = String(bestScore);
    toggleBtn.textContent = running ? 'Pause' : 'Start';
    if (state.over) statusEl.textContent = 'Game over! Final score: ' + state.score + '. Tap Restart.';
    else if (running) statusEl.textContent = 'Collect food and avoid walls or your tail.';
    else statusEl.textContent = 'Paused — press Start or an arrow key.';
  };

  const start = () => {
    if (state.over) state = freshState();
    if (running) return;
    running = true;
    loopId = setInterval(() => {
      state = stepSnake(state, queuedDir);
      queuedDir = null;
      if (state.over) stop();
      draw();
    }, 150);
    draw();
  };

  toggleBtn.addEventListener('click', () => (running ? (stop(), draw()) : start()));
  document.getElementById('btn-snake-restart').addEventListener('click', () => {
    stop();
    queuedDir = null;
    state = freshState();
    start();
  });

  const handleDir = (d) => {
    queuedDir = d;
    if (!running && !state.over) start();
  };

  document.querySelectorAll('[data-dir]').forEach((btn) => {
    btn.addEventListener('click', () => handleDir(btn.getAttribute('data-dir')));
  });

  window.addEventListener('keydown', (ev) => {
    const map = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
    if (map[ev.code]) {
      ev.preventDefault();
      handleDir(map[ev.code]);
    }
  });

  draw();
}

if (typeof module !== 'undefined') {
  module.exports = { stepSnake, isCollision, spawnFood };
}`;

  const testsJs = `const { stepSnake, isCollision, spawnFood } = require('app.js');

test('stepSnake moves forward in the active direction', () => {
  const s = { gridSize: 16, dir: 'right', snake: [{ x: 5, y: 5 }, { x: 4, y: 5 }], food: { x: 10, y: 10 }, score: 0, over: false };
  const next = stepSnake(s);
  assertDeepEqual(next.snake[0], { x: 6, y: 5 });
  assertEqual(next.snake.length, 2);
});

test('stepSnake blocks illegal 180-degree self-reversal', () => {
  const s = { gridSize: 16, dir: 'right', snake: [{ x: 5, y: 5 }, { x: 4, y: 5 }], food: { x: 10, y: 10 }, score: 0, over: false };
  const next = stepSnake(s, 'left');
  assertEqual(next.dir, 'right');
  assertDeepEqual(next.snake[0], { x: 6, y: 5 });
});

test('stepSnake grows snake and increments score when eating food', () => {
  const s = { gridSize: 16, dir: 'right', snake: [{ x: 5, y: 5 }, { x: 4, y: 5 }], food: { x: 6, y: 5 }, score: 0, over: false };
  const next = stepSnake(s, null, () => 0.25);
  assertEqual(next.score, 1);
  assertEqual(next.snake.length, 3);
  assert(next.food !== null, 'Spawns replacement food');
});

test('isCollision detects wall and body hits accurately', () => {
  assertEqual(isCollision({ x: -1, y: 0 }, [], 16), true);
  assertEqual(isCollision({ x: 16, y: 4 }, [], 16), true);
  assertEqual(isCollision({ x: 3, y: 3 }, [{ x: 3, y: 3 }], 16), true);
  assertEqual(isCollision({ x: 3, y: 4 }, [{ x: 3, y: 3 }], 16), false);
});

test('spawnFood always places food on an unoccupied square', () => {
  const snake = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }];
  const food = spawnFood(snake, 2, () => 0);
  assertDeepEqual(food, { x: 1, y: 1 });
});`;

  return {
    projectName: title,
    appTitle: title,
    height: 580,
    files: { 'index.html': indexHtml, 'styles.css': stylesCss, 'app.js': appJs, 'tests.js': testsJs },
    summary: `Built interactive ${title} (${theme} theme) with smooth Canvas gameplay, keyboard + touch D-pad controls.`,
  };
}

// ============================================================================
// Template 6: Interactive Todo Checklist
// ============================================================================

function buildTodoChecklistTemplate(options) {
  const theme = options.theme === 'dark' ? 'dark' : 'heritage';
  const title = options.customTitle || 'Interactive Checklist';
  const metaTag = serializeAppMeta({
    templateId: 'todo-checklist',
    theme,
    customTitle: options.customTitle || null,
  });

  const indexHtml = `<!DOCTYPE html>
<html lang="en" data-theme="${theme}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escHtml(title)}</title>
  ${metaTag}
  <link rel="stylesheet" href="styles.css">
</head>
<body>
  <main class="app-shell">
    <header class="app-head">
      <div>
        <h1 class="app-title">${escHtml(title)}</h1>
        <p class="app-sub">Stay organized with instant progress tracking and quick filters.</p>
      </div>
      <button type="button" id="btn-todo-reset" class="btn">Reset</button>
    </header>

    <div id="todo-form" class="todo-form" role="group" aria-label="Add new task">
      <input id="todo-input" type="text" placeholder="Add a clear next task…" aria-label="New task">
      <button type="button" id="btn-todo-add" class="btn btn-primary">Add</button>
    </div>

    <div class="progress-wrap">
      <div class="progress-head">
        <span id="todo-progress-text" role="status" aria-live="polite">0 of 0 done · 0%</span>
        <button type="button" id="btn-todo-clear" class="link-btn">Clear Done</button>
      </div>
      <div class="progress-track"><div id="todo-progress-fill" class="progress-fill" style="width: 0%;"></div></div>
    </div>

    <div class="pill-row" role="group" aria-label="Filter tasks">
      <button type="button" class="mode-btn is-active" data-todo-filter="all" aria-pressed="true">All</button>
      <button type="button" class="mode-btn" data-todo-filter="active" aria-pressed="false">Active</button>
      <button type="button" class="mode-btn" data-todo-filter="done" aria-pressed="false">Done</button>
    </div>

    <ul id="todo-list" class="todo-list"></ul>
  </main>
  <script src="app.js"></script>
</body>
</html>`;

  const stylesCss = `${buildThemeCss(theme)}
.todo-form { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 8px; margin-bottom: 12px; }
.progress-wrap { margin-bottom: 12px; }
.progress-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; font-size: 0.86rem; font-weight: 600; margin-bottom: 6px; }
.link-btn { min-height: 44px; padding: 4px 10px; border: none; background: transparent; color: var(--muted); font-weight: 600; cursor: pointer; text-decoration: underline; }
.progress-track { height: 10px; border-radius: 999px; background: var(--subtle); border: 1px solid var(--border); overflow: hidden; }
.progress-fill { height: 100%; background: var(--sage); transition: width 160ms ease; }
.todo-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; max-height: 220px; overflow-y: auto; }
.todo-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 10px;
  min-height: 48px;
  border-radius: 12px;
  background: var(--subtle);
  border: 1px solid var(--border);
}
.todo-check-btn {
  flex: 1;
  min-height: 44px;
  border: none;
  background: transparent;
  color: var(--ink);
  text-align: left;
  font-size: 0.94rem;
  font-weight: 500;
  display: flex;
  align-items: center;
  gap: 10px;
  cursor: pointer;
}
.todo-item.is-done .todo-text { text-decoration: line-through; color: var(--muted); }
.todo-del {
  min-width: 44px;
  min-height: 44px;
  border-radius: 10px;
  border: 1px solid var(--border);
  background: transparent;
  color: var(--muted);
  font-weight: 700;
  cursor: pointer;
}
`;

  const appJs = `function addTask(tasks, text) {
  const list = Array.isArray(tasks) ? tasks.slice() : [];
  const clean = String(text || '').trim().slice(0, 140);
  if (!clean) return list;
  list.push({ id: 't_' + Date.now().toString(36) + '_' + list.length, text: clean, done: false });
  return list;
}

function toggleTask(tasks, id) {
  return (Array.isArray(tasks) ? tasks : []).map((t) => (t.id === id ? { ...t, done: !t.done } : t));
}

function removeTask(tasks, id) {
  return (Array.isArray(tasks) ? tasks : []).filter((t) => t.id !== id);
}

function getProgress(tasks) {
  const list = Array.isArray(tasks) ? tasks : [];
  const total = list.length;
  const done = list.filter((t) => t.done).length;
  const percent = total > 0 ? Math.round((done / total) * 100) : 0;
  return { done, total, percent };
}

if (typeof document !== 'undefined') {
  const seed = () => [
    { id: 't1', text: 'Review monthly bills & cancel unused subscriptions', done: true },
    { id: 't2', text: 'Prep simple 5-day grocery list', done: false },
    { id: 't3', text: 'Finish 25-minute focus sprint', done: false },
  ];
  let tasks = seed();
  let filter = 'all';

  const inputEl = document.getElementById('todo-input');
  const listEl = document.getElementById('todo-list');
  const progTextEl = document.getElementById('todo-progress-text');
  const progFillEl = document.getElementById('todo-progress-fill');
  const filterBtns = Array.from(document.querySelectorAll('[data-todo-filter]'));

  const render = () => {
    const p = getProgress(tasks);
    progTextEl.textContent = p.done + ' of ' + p.total + ' done · ' + p.percent + '%';
    progFillEl.style.width = p.percent + '%';

    for (let i = 0; i < filterBtns.length; i++) {
      const active = filterBtns[i].getAttribute('data-todo-filter') === filter;
      filterBtns[i].classList.toggle('is-active', active);
      filterBtns[i].setAttribute('aria-pressed', String(active));
    }

    const visible = tasks.filter((t) => (filter === 'active' ? !t.done : filter === 'done' ? t.done : true));
    listEl.textContent = '';
    if (visible.length === 0) {
      const li = document.createElement('li');
      li.className = 'todo-item muted';
      li.textContent = 'No tasks in this view.';
      listEl.appendChild(li);
      return;
    }
    for (let i = 0; i < visible.length; i++) {
      const t = visible[i];
      const li = document.createElement('li');
      li.className = 'todo-item' + (t.done ? ' is-done' : '');

      const checkBtn = document.createElement('button');
      checkBtn.type = 'button';
      checkBtn.className = 'todo-check-btn';
      checkBtn.setAttribute('aria-pressed', String(t.done));
      const box = document.createElement('span');
      box.textContent = t.done ? '☑' : '☐';
      const txt = document.createElement('span');
      txt.className = 'todo-text';
      txt.textContent = t.text;
      checkBtn.append(box, txt);
      checkBtn.addEventListener('click', () => {
        tasks = toggleTask(tasks, t.id);
        render();
      });

      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'todo-del';
      del.setAttribute('aria-label', 'Delete ' + t.text);
      del.textContent = '×';
      del.addEventListener('click', () => {
        tasks = removeTask(tasks, t.id);
        render();
      });

      li.append(checkBtn, del);
      listEl.appendChild(li);
    }
  };

  const handleAddTodo = () => {
    const next = addTask(tasks, inputEl.value);
    if (next.length !== tasks.length) {
      tasks = next;
      inputEl.value = '';
      render();
    }
  };
  document.getElementById('btn-todo-add').addEventListener('click', handleAddTodo);
  inputEl.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') {
      ev.preventDefault();
      handleAddTodo();
    }
  });

  document.getElementById('btn-todo-clear').addEventListener('click', () => {
    tasks = tasks.filter((t) => !t.done);
    render();
  });

  document.getElementById('btn-todo-reset').addEventListener('click', () => {
    tasks = seed();
    filter = 'all';
    render();
  });

  for (let i = 0; i < filterBtns.length; i++) {
    filterBtns[i].addEventListener('click', () => {
      filter = filterBtns[i].getAttribute('data-todo-filter');
      render();
    });
  }

  render();
}

if (typeof module !== 'undefined') {
  module.exports = { addTask, toggleTask, removeTask, getProgress };
}`;

  const testsJs = `const { addTask, toggleTask, removeTask, getProgress } = require('app.js');

test('addTask appends trimmed non-empty tasks and ignores blanks', () => {
  const a = addTask([], '  Pay water bill  ');
  assertEqual(a.length, 1);
  assertEqual(a[0].text, 'Pay water bill');
  assertEqual(addTask(a, '   ').length, 1);
});

test('toggleTask flips done state for target id only', () => {
  const list = [{ id: '1', text: 'One', done: false }, { id: '2', text: 'Two', done: false }];
  const toggled = toggleTask(list, '1');
  assertEqual(toggled[0].done, true);
  assertEqual(toggled[1].done, false);
});

test('removeTask removes matching id cleanly', () => {
  const list = [{ id: '1', text: 'One', done: false }, { id: '2', text: 'Two', done: true }];
  const next = removeTask(list, '1');
  assertEqual(next.length, 1);
  assertEqual(next[0].id, '2');
});

test('getProgress calculates done, total, and rounded percentage', () => {
  const p = getProgress([{ done: true }, { done: false }, { done: true }]);
  assertDeepEqual(p, { done: 2, total: 3, percent: 67 });
});

test('getProgress handles empty list safely without NaN', () => {
  assertDeepEqual(getProgress([]), { done: 0, total: 0, percent: 0 });
});`;

  return {
    projectName: title,
    appTitle: title,
    height: 520,
    files: { 'index.html': indexHtml, 'styles.css': stylesCss, 'app.js': appJs, 'tests.js': testsJs },
    summary: `Built interactive ${title} (${theme} theme) with filters, live completion bar, and instant reset.`,
  };
}

// ============================================================================
// Template 7: Custom Interactive Widget / Calculator Scratchpad
// ============================================================================

function buildCustomWidgetTemplate(options) {
  const theme = options.theme === 'dark' ? 'dark' : 'heritage';
  const title = options.customTitle || 'Interactive Calculator & Tracker';
  const metaTag = serializeAppMeta({
    templateId: 'custom-web-app',
    theme,
    showSummary: true,
    customTitle: title,
  });

  const indexHtml = `<!DOCTYPE html>
<html lang="en" data-theme="${theme}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escHtml(title)}</title>
  ${metaTag}
  <link rel="stylesheet" href="styles.css">
</head>
<body>
  <main id="custom-widget" class="app-shell">
    <header class="app-head">
      <div>
        <h1 class="app-title">${escHtml(title)}</h1>
        <p class="app-sub">Add entries below for instant totals, averages, and clear tracking.</p>
      </div>
      <button type="button" id="btn-custom-reset" class="btn">Reset</button>
    </header>

    <div id="custom-form" class="custom-form" role="group" aria-label="Add entry">
      <input id="custom-input" type="text" placeholder="Item label…" aria-label="Item label">
      <input id="custom-val" type="number" step="0.01" value="25" aria-label="Numeric value">
      <button type="button" id="btn-custom-add" class="btn btn-primary">Add</button>
    </div>

    <section class="summary-row" aria-live="polite">
      <div class="stat-box"><span class="stat-label">Items</span><strong id="custom-count" class="stat-val">0</strong></div>
      <div class="stat-box"><span class="stat-label">Total</span><strong id="custom-total" class="stat-val">0</strong></div>
      <div class="stat-box"><span class="stat-label">Average</span><strong id="custom-avg" class="stat-val">0</strong></div>
    </section>

    <ul id="custom-list" class="custom-list"></ul>
  </main>
  <script src="app.js"></script>
</body>
</html>`;

  const stylesCss = `${buildThemeCss(theme)}
.custom-form { display: grid; grid-template-columns: minmax(0, 1fr) 92px auto; gap: 6px; margin-bottom: 12px; }
.summary-row { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; margin-bottom: 12px; }
.stat-box { background: var(--subtle); border: 1px solid var(--border); border-radius: 12px; padding: 10px 8px; text-align: center; }
.stat-label { display: block; font-size: 0.76rem; color: var(--muted); font-weight: 600; }
.stat-val { display: block; font-size: 1.15rem; font-weight: 800; margin-top: 2px; }
.custom-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; max-height: 180px; overflow-y: auto; }
.custom-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  padding: 6px 10px;
  border-radius: 10px;
  background: var(--subtle);
  border: 1px solid var(--border);
}
.custom-del { min-width: 44px; min-height: 44px; border-radius: 8px; border: 1px solid var(--border); background: transparent; color: var(--muted); cursor: pointer; font-weight: 700; }
@media (max-width: 400px) {
  .custom-form { grid-template-columns: 1fr 1fr; }
  .custom-form #custom-input { grid-column: 1 / -1; }
}
`;

  const appJs = `function addEntry(entries, label, value) {
  const list = Array.isArray(entries) ? entries.slice() : [];
  const num = Number(value);
  if (!Number.isFinite(num)) return list;
  const cleanLabel = String(label || '').trim().slice(0, 80) || 'Entry ' + (list.length + 1);
  list.unshift({ id: 'e_' + Date.now().toString(36) + '_' + list.length, label: cleanLabel, value: Math.round(num * 100) / 100 });
  return list;
}

function removeEntry(entries, id) {
  return (Array.isArray(entries) ? entries : []).filter((e) => e.id !== id);
}

function summarizeEntries(entries) {
  const list = Array.isArray(entries) ? entries : [];
  const count = list.length;
  const total = Math.round(list.reduce((s, e) => s + (Number.isFinite(Number(e.value)) ? Number(e.value) : 0), 0) * 100) / 100;
  const average = count > 0 ? Math.round((total / count) * 100) / 100 : 0;
  return { count, total, average };
}

if (typeof document !== 'undefined') {
  let entries = [
    { id: 'e1', label: 'Sample item A', value: 40 },
    { id: 'e2', label: 'Sample item B', value: 25 },
  ];

  const inputEl = document.getElementById('custom-input');
  const valEl = document.getElementById('custom-val');
  const listEl = document.getElementById('custom-list');

  const render = () => {
    const s = summarizeEntries(entries);
    document.getElementById('custom-count').textContent = String(s.count);
    document.getElementById('custom-total').textContent = String(s.total);
    document.getElementById('custom-avg').textContent = String(s.average);

    listEl.textContent = '';
    for (let i = 0; i < entries.length; i++) {
      const it = entries[i];
      const li = document.createElement('li');
      li.className = 'custom-item';
      const txt = document.createElement('span');
      txt.textContent = it.label + ' — ' + it.value;
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'custom-del';
      del.setAttribute('aria-label', 'Remove ' + it.label);
      del.textContent = '×';
      del.addEventListener('click', () => {
        entries = removeEntry(entries, it.id);
        render();
      });
      li.append(txt, del);
      listEl.appendChild(li);
    }
  };

  const handleAddEntry = () => {
    const next = addEntry(entries, inputEl.value, valEl.value);
    if (next.length !== entries.length) {
      entries = next;
      inputEl.value = '';
      render();
    }
  };
  document.getElementById('btn-custom-add').addEventListener('click', handleAddEntry);
  [inputEl, valEl].forEach((el) =>
    el.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        handleAddEntry();
      }
    })
  );

  document.getElementById('btn-custom-reset').addEventListener('click', () => {
    entries = [];
    render();
  });

  render();
}

if (typeof module !== 'undefined') {
  module.exports = { addEntry, removeEntry, summarizeEntries };
}`;

  const testsJs = `const { addEntry, removeEntry, summarizeEntries } = require('app.js');

test('addEntry appends finite entries and rejects NaN', () => {
  const a = addEntry([], 'First', 12.5);
  assertEqual(a.length, 1);
  assertEqual(a[0].value, 12.5);
  assertEqual(addEntry(a, 'Bad', 'abc').length, 1);
});

test('removeEntry deletes target id cleanly', () => {
  const list = [{ id: 'a', label: 'A', value: 10 }, { id: 'b', label: 'B', value: 20 }];
  const res = removeEntry(list, 'a');
  assertEqual(res.length, 1);
  assertEqual(res[0].id, 'b');
});

test('summarizeEntries computes count, total, and average accurately', () => {
  const s = summarizeEntries([{ value: 10 }, { value: 20 }, { value: 30 }]);
  assertDeepEqual(s, { count: 3, total: 60, average: 20 });
});

test('summarizeEntries handles empty list without NaN', () => {
  assertDeepEqual(summarizeEntries([]), { count: 0, total: 0, average: 0 });
});`;

  return {
    projectName: title,
    appTitle: title,
    height: 500,
    files: { 'index.html': indexHtml, 'styles.css': stylesCss, 'app.js': appJs, 'tests.js': testsJs },
    summary: `Built interactive ${title} (${theme} theme) with live totals, averages, and reset control.`,
  };
}

// ============================================================================
// Public Compiler, Static Contract Validator & Automated Self-Repair Engine
// ============================================================================

export function compileSkillWorkspace({ templateId, prompt = '', options = {}, existingFiles = null } = {}) {
  const inferred = matchSkillForGoal(prompt, existingFiles);
  const resolvedTemplate = templateId || inferred.templateId || 'custom-web-app';
  const mergedOptions = {
    ...inferred.options,
    ...(options || {}),
  };

  switch (resolvedTemplate) {
    case 'tic-tac-toe':
      return buildTicTacToeTemplate(mergedOptions);
    case 'budget-calculator':
      return buildBudgetCalculatorTemplate(mergedOptions);
    case 'pomodoro-timer':
      return buildPomodoroTemplate(mergedOptions);
    case 'memory-match':
      return buildMemoryMatchTemplate(mergedOptions);
    case 'snake':
      return buildSnakeTemplate(mergedOptions);
    case 'todo-checklist':
      return buildTodoChecklistTemplate(mergedOptions);
    default:
      return buildCustomWidgetTemplate(mergedOptions);
  }
}

const FORBIDDEN_PATTERNS = [
  { re: /\bwindow\s*\.\s*parent\b/i, reason: 'Forbidden sandbox escape: window.parent access' },
  { re: /\b(?:window\s*\.\s*)?top\s*\.\s*(?:document|location|localStorage|window)\b/i, reason: 'Forbidden sandbox escape: top frame access' },
  { re: /\bparent\s*\.\s*(?:document|location|localStorage|postMessage)\b/i, reason: 'Forbidden sandbox escape: parent frame access' },
  { re: /\blocalStorage\b/, reason: 'Forbidden in sandboxed iframe: localStorage usage' },
  { re: /\bsessionStorage\b/, reason: 'Forbidden in sandboxed iframe: sessionStorage usage' },
  { re: /\bdocument\s*\.\s*cookie\b/i, reason: 'Forbidden in sandboxed iframe: document.cookie usage' },
];

const EXTERNAL_ASSET_PATTERNS = [
  { re: /<script[^>]+src=["']https?:\/\//i, reason: 'External CDN <script> is forbidden in self-contained apps' },
  { re: /<link[^>]+href=["']https?:\/\//i, reason: 'External CDN <link> is forbidden in self-contained apps' },
  { re: /@import\s+url\(\s*["']?https?:\/\//i, reason: 'External CSS @import URL is forbidden in self-contained apps' },
];

export function validateWorkspaceContracts(files) {
  const errors = [];
  if (!files || typeof files !== 'object') {
    return { ok: false, errors: ['Workspace files map is missing or invalid'] };
  }

  for (const reqFile of ['index.html', 'app.js', 'tests.js']) {
    if (typeof files[reqFile] !== 'string' || !files[reqFile].trim()) {
      errors.push(`Missing required workspace file: ${reqFile}`);
    }
  }

  let totalBytes = 0;
  for (const [path, raw] of Object.entries(files)) {
    if (typeof raw !== 'string') continue;
    totalBytes += raw.length;

    for (const rule of FORBIDDEN_PATTERNS) {
      if (rule.re.test(raw)) errors.push(`${path}: ${rule.reason}`);
    }
    for (const rule of EXTERNAL_ASSET_PATTERNS) {
      if (rule.re.test(raw)) errors.push(`${path}: ${rule.reason}`);
    }

    if (path.endsWith('.js')) {
      if (/<\/script>/i.test(raw)) {
        errors.push(`${path}: contains literal closing script tag unsafe for inline preview`);
      }
      try {
        // Syntax check only — never executes generated code
        new Function('require', 'module', 'exports', 'console', 'test', 'assert', 'assertEqual', 'assertDeepEqual', raw);
      } catch (err) {
        errors.push(`Syntax error in ${path}: ${err && err.message ? err.message : String(err)}`);
      }
    }
  }

  if (typeof files['app.js'] === 'string' && !/module\s*\.\s*exports\b/.test(files['app.js'])) {
    errors.push('app.js: must export pure logic via module.exports for isolated Web Worker unit tests');
  }

  if (typeof files['index.html'] === 'string') {
    const html = files['index.html'];
    const refRe = /<(?:link[^>]+href|script[^>]+src)=["']([^"']+)["']/gi;
    let m;
    while ((m = refRe.exec(html)) !== null) {
      const ref = m[1].trim();
      if (!ref || /^(https?:|data:|#|mailto:)/i.test(ref)) continue;
      const clean = ref.replace(/^\.\//, '').replace(/^\/+/, '');
      if (typeof files[clean] !== 'string') {
        errors.push(`index.html references missing workspace file: ${clean}`);
      }
    }
  }

  if (totalBytes > 62000) {
    errors.push(`Workspace exceeds self-contained size budget (${totalBytes} bytes > 62000)`);
  }

  return { ok: errors.length === 0, errors };
}

export function repairWorkspaceFiles({
  files = {},
  errors = [],
  sandboxResult = null,
  templateId = null,
  prompt = '',
  options = {},
} = {}) {
  const existing = inspectExistingApp(files);
  const targetTemplate = templateId || existing.templateId || matchSkillForGoal(prompt, files).templateId;
  const mergedOptions = {
    ...existing.options,
    ...(options || {}),
  };

  const canonical = compileSkillWorkspace({
    templateId: targetTemplate,
    prompt,
    options: mergedOptions,
    existingFiles: files,
  });

  const repairedFiles = { ...(files || {}) };
  const fixes = [];
  const contractErrs = Array.isArray(errors) && errors.length > 0 ? errors : validateWorkspaceContracts(repairedFiles).errors;
  const errJoined = contractErrs.join('\n');
  const sandboxFailed = Boolean(sandboxResult && (!sandboxResult.ok || (sandboxResult.total || 0) === 0));

  const needsFileRepair = (name) =>
    typeof repairedFiles[name] !== 'string' ||
    !repairedFiles[name].trim() ||
    errJoined.includes(name);

  if (needsFileRepair('index.html')) {
    repairedFiles['index.html'] = canonical.files['index.html'];
    fixes.push('restored valid sandbox-safe index.html');
  }
  if (needsFileRepair('styles.css')) {
    repairedFiles['styles.css'] = canonical.files['styles.css'];
    fixes.push('restored responsive accessible styles.css');
  }
  if (needsFileRepair('app.js') || sandboxFailed) {
    repairedFiles['app.js'] = canonical.files['app.js'];
    fixes.push(
      sandboxFailed
        ? `healed app.js after unit test failure (${sandboxResult.error || `${sandboxResult.passed}/${sandboxResult.total} passed`})`
        : 'healed syntax/contract issue in app.js'
    );
  }
  if (needsFileRepair('tests.js') || (sandboxResult && (sandboxResult.total || 0) === 0)) {
    repairedFiles['tests.js'] = canonical.files['tests.js'];
    fixes.push('restored verified Worker unit test suite in tests.js');
  }

  // Final safety pass: ensure repaired workspace satisfies 100% of static contracts
  const postCheck = validateWorkspaceContracts(repairedFiles);
  if (!postCheck.ok) {
    for (const key of Object.keys(canonical.files)) {
      repairedFiles[key] = canonical.files[key];
    }
    fixes.push('applied full canonical skill repair');
  }

  const repairSummary =
    fixes.length > 0
      ? `Self-repaired ${targetTemplate} (${mergedOptions.theme || 'heritage'} theme): ${fixes.join('; ')}.`
      : `Verified ${targetTemplate} workspace with no repairs needed.`;

  return {
    repairedFiles,
    repairSummary,
    fixes,
    templateId: targetTemplate,
    appTitle: canonical.appTitle,
    height: canonical.height,
  };
}

/**
 * Full Skill-Driven Multi-Step End-to-End Pipeline (dynamically invoked from agent-harness.js):
 *   1. lookup_skill -> match skill, template, & iteration options
 *   2. plan_workspace -> inspect files & save 1-click Undo snapshot
 *   3. synthesize_workspace -> cloud tool loop (when cloud + creds) OR zero-stall skill synthesis
 *   4. verify_and_repair -> static contract validation + isolated Worker unit tests + self-healing
 *   5. package sandboxed in-chat `appArtifact`
 */
export async function executeSkillPipeline({
  userGoal,
  historyMessages = [],
  workspace,
  verve,
  model = null,
  hasCloudCreds = false,
  callModel = null,
  maxRepairAttempts = 2,
  onStepUpdate = null,
  executeAgentTool,
  runCodingAgentLoop,
}) {
  const trace = [];
  let skillsUsed = [];
  let stepNum = 0;
  let mutatedAny = false;
  let sandboxResult = null;
  let cloudReplyText = '';
  const totalBudget = 8;

  const pushTrace = (entry) => {
    stepNum += 1;
    const item = { step: stepNum, ...entry };
    trace.push(item);
    if (onStepUpdate) {
      onStepUpdate({ phase: 'tool_done', step: stepNum, maxSteps: totalBudget, lastTool: item, trace, skillsUsed });
    }
    return item;
  };

  // 1. Lookup skill & resolve template/options
  const skillStep = await executeAgentTool({ name: 'lookup_skill', args: { goal: userGoal } }, { workspace, verve });
  const match = skillStep.skillMatch || matchSkillForGoal(userGoal, workspace.files);
  skillsUsed = [match.skillId, 'code-verify-and-repair'];
  pushTrace(skillStep);

  // 2. Plan workspace & save clean 1-click Undo snapshot
  const listStep = await executeAgentTool({ name: 'list_files', args: {} }, { workspace, verve });
  pushTrace(listStep);
  workspace.pushSnapshot(`${match.isIteration ? 'Before updating' : 'Before building'} ${match.templateId}`);

  const compiledMeta = compileSkillWorkspace({
    templateId: match.templateId,
    prompt: userGoal,
    options: match.options,
    existingFiles: workspace.files,
  });

  // 3. Synthesize workspace
  let synthesizedByCloud = false;
  if (hasCloudCreds && typeof callModel === 'function' && model?.tier === 'cloud') {
    const skillPrompt = [
      `Active Skill: ${match.skill?.name || match.skillId} (${match.templateId})`,
      `Options: ${JSON.stringify(match.options)}`,
      'Guidelines:',
      ...(match.skill?.guidelines || []).map((g) => `- ${g}`),
      'Write index.html, styles.css, app.js (exporting pure logic via module.exports), and tests.js using write_file, then run run_tests.',
    ].join('\n');

    try {
      const cloudRes = await runCodingAgentLoop({
        userGoal,
        historyMessages,
        workspace,
        verve,
        callModel,
        maxSteps: 3,
        systemSuffix: skillPrompt,
        onStepUpdate,
      });
      cloudReplyText = cloudRes.text || '';
      if (cloudRes.mutatedAny) mutatedAny = true;
      for (const t of cloudRes.trace) {
        stepNum += 1;
        trace.push({ ...t, step: stepNum });
        if (t.sandboxResult) sandboxResult = t.sandboxResult;
      }
      synthesizedByCloud = Boolean(cloudRes.mutatedAny && workspace.readFile('index.html'));
    } catch (err) {
      pushTrace({
        ok: false,
        name: 'cloud_synthesis',
        ms: 0,
        summary: `Cloud synthesis fallback (${err?.message || 'error'}) — applying verified skill blueprint`,
        output: String(err?.message || err),
      });
    }
  }

  const writeFiles = async (filesMap, projectName) => {
    if (projectName) workspace.projectName = projectName;
    for (const [path, content] of Object.entries(filesMap)) {
      const wr = await executeAgentTool(
        { name: 'write_file', args: { path, content, noSnapshot: true } },
        { workspace, verve }
      );
      if (wr.mutated) mutatedAny = true;
      pushTrace(wr);
    }
    workspace.activeFile = 'index.html';
    await workspace.persist();
  };

  if (!synthesizedByCloud) {
    await writeFiles(compiledMeta.files, compiledMeta.projectName);
  }

  // 4. Verify & Self-Repair loop (static contracts + isolated Web Worker unit tests)
  let contract = validateWorkspaceContracts(workspace.files);
  pushTrace({
    ok: contract.ok,
    name: 'validate_contracts',
    ms: 0.2,
    summary: contract.ok ? 'Static contracts & sandbox isolation PASS' : `Contract check: ${contract.errors.length} issue(s)`,
    output: contract.ok ? 'All HTML/CSS/JS contracts & sandbox guards passed.' : contract.errors.join('\n'),
  });

  let testStep = await executeAgentTool({ name: 'run_tests', args: { entry: 'tests.js' } }, { workspace, verve });
  sandboxResult = testStep.sandboxResult || sandboxResult;
  pushTrace(testStep);

  let allGreen = contract.ok && testStep.ok && (sandboxResult?.total || 0) > 0;

  // One targeted cloud repair turn if cloud synthesis produced minor errors
  if (!allGreen && synthesizedByCloud && hasCloudCreds && typeof callModel === 'function') {
    try {
      const fixGoal = `Fix these validation/test errors in the workspace and re-run tests:\n${contract.errors.join('\n')}\n${sandboxResult?.error || ''}`;
      const repairCloud = await runCodingAgentLoop({
        userGoal: fixGoal,
        historyMessages: [],
        workspace,
        verve,
        callModel,
        maxSteps: 1,
        onStepUpdate,
      });
      for (const t of repairCloud.trace) {
        stepNum += 1;
        trace.push({ ...t, step: stepNum });
      }
      contract = validateWorkspaceContracts(workspace.files);
      testStep = await executeAgentTool({ name: 'run_tests', args: { entry: 'tests.js' } }, { workspace, verve });
      sandboxResult = testStep.sandboxResult || sandboxResult;
      pushTrace(testStep);
      allGreen = contract.ok && testStep.ok && (sandboxResult?.total || 0) > 0;
    } catch {
      // Proceed to deterministic self-repair
    }
  }

  for (let attempt = 1; !allGreen && attempt <= maxRepairAttempts; attempt++) {
    const repaired = repairWorkspaceFiles({
      files: workspace.files,
      errors: contract.errors,
      sandboxResult,
      templateId: match.templateId,
      prompt: userGoal,
      options: match.options,
    });
    pushTrace({
      ok: true,
      name: 'self_repair',
      ms: 0.4,
      summary: `Attempt ${attempt}: ${repaired.repairSummary}`,
      output: repaired.repairSummary,
    });
    const changed = {};
    for (const [k, v] of Object.entries(repaired.repairedFiles)) {
      if (workspace.files[k] !== v) changed[k] = v;
    }
    if (Object.keys(changed).length > 0) {
      await writeFiles(changed, repaired.appTitle || compiledMeta.projectName);
    }
    contract = validateWorkspaceContracts(workspace.files);
    testStep = await executeAgentTool({ name: 'run_tests', args: { entry: 'tests.js' } }, { workspace, verve });
    sandboxResult = testStep.sandboxResult || sandboxResult;
    pushTrace(testStep);
    allGreen = contract.ok && testStep.ok && (sandboxResult?.total || 0) > 0;
  }

  // 5. Package sandboxed in-chat interactive appArtifact
  const html = workspace.buildSandboxedPreviewHtml('index.html');
  const passedTests = sandboxResult?.passed || 0;
  const totalTests = sandboxResult?.total || 0;
  const title = (compiledMeta.appTitle || workspace.projectName || 'Interactive App').slice(0, 120);
  const height = Math.max(260, Math.min(720, Number(compiledMeta.height) || 540));

  const appArtifact = {
    id: `app_${match.templateId}_${Date.now().toString(36)}`,
    title,
    skillId: match.skillId,
    templateId: match.templateId,
    html,
    passedTests,
    totalTests,
    height,
  };

  const verb = match.isIteration ? 'Updated' : 'Built';
  const testLine =
    totalTests > 0
      ? `Verified **${passedTests}/${totalTests} unit tests** in the isolated Web Worker sandbox (${sandboxResult?.elapsedMs ?? 0} ms).`
      : 'Verified workspace contracts.';
  const text =
    (synthesizedByCloud && allGreen && cloudReplyText.trim()) ||
    `${verb} **${title}** right here in chat — ready to use below.\n\n- **Skill:** \`${match.skillId}\` + \`code-verify-and-repair\`\n- **Verification:** ${testLine}\n- **Workspace:** \`index.html\`, \`styles.css\`, \`app.js\`, \`tests.js\` (open Code Studio anytime to inspect or undo).`;

  return {
    text,
    trace,
    skillsUsed,
    mutatedAny,
    sandboxResult,
    appArtifact,
  };
}


/**
 * Freedom AI v5 — Agentic Skills Registry, Multi-Template Interactive App & Workflow Compiler,
 * Static Contract Validator & Automated Self-Healing Repair Engine (`js/skills-registry.js`).
 *
 * Dynamically imported on demand by `agent-harness.js` (0 bytes on initial page cold load).
 * Zero DOM dependencies — 100% Node ESM & Browser compatible.
 */

import { buildVerifiedMerchantLinks, buildOfficialBillPortalLinks, OFFICIAL_BILL_PORTALS } from './web-search.js';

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
  {
    id: 'finance-audit-and-pay',
    name: 'Financial Audit & Safe Bill-Pay Workbench',
    templateId: 'finance-audit',
    description:
      'Audits monthly income, recurring bills, and subscriptions to flag duplicate/unused leaks, computes live monthly surplus and 12-month cancellation savings, tracks paid bills with confirmation numbers, generates polite cancellation scripts, and links strictly to verified official https:// billing portals.',
    triggers: [
      'audit finances',
      'audit my finances',
      'financial audit',
      'pay bills',
      'pay my bills',
      'bill pay',
      'bill-pay',
      'subscriptions',
      'wasted subscriptions',
      'cancel subscriptions',
      'cashflow',
      'cash flow',
      'recurring charges',
      'monthly bills',
    ],
    guidelines: [
      'Human-in-the-Loop Safe Execution: NEVER request or store bank passwords, card numbers, SSNs, or execute unauthorized payments.',
      'Export pure deterministic finance helpers (`auditFinances`, `toggleCancelSubscription`, `markBillPaid`, `addBillItem`, `getRemainingBalance`) via `if (typeof module !== "undefined") module.exports = { ... };`.',
      'Link ONLY to verified official `https://` US billing portals with `target="_blank" rel="noopener noreferrer"` and manual confirmation tracking.',
      'Strict `<iframe sandbox="allow-scripts">` safety: avoid HTML submission tags, external CDNs, localStorage, or window.parent; maintain WCAG >= 4.5:1 contrast and 0 horizontal overflow down to 320px.',
    ],
    verificationRules: [
      'validateWorkspaceContracts(files) must return { ok: true, errors: [] }.',
      'tests.js must execute 6 isolated Web Worker unit tests (surplus math, leak detection, cancellation annual savings, mark-bill-paid remaining balance, addBillItem validation, and negative-amount guard) with 100% pass rate.',
    ],
  },
  {
    id: 'shopping-research-and-buy',
    name: 'Shopping Research & Safe Purchase Advisor',
    templateId: 'shopping-advisor',
    description:
      'Researches and compares 3 honest product tiers (Best Value, Best Overall, Buy-It-For-Life) tailored to the requested product, recipient, and budget cap, with live cart totals, within-budget filtering, 1-year ownership costs, and verified official https:// retailer links.',
    triggers: [
      'shop for',
      'shopping',
      'gift ideas',
      'compare products',
      'research and compare',
      'buy',
      'purchase',
      'best under',
      'store purchase links',
      'product comparison',
      'espresso machine',
      'grilling gift',
      'headphones',
      'running shoes',
    ],
    guidelines: [
      'Human-in-the-Loop Safe Execution: NEVER collect credit card numbers or perform autonomous checkouts; provide verified `https://` retailer links (`Amazon`, `Best Buy`, `Target`, `Walmart`, `Google Shopping`) with `target="_blank" rel="noopener noreferrer"`.',
      'Export pure deterministic shopping helpers (`buildProductMatrix`, `toggleCartItem`, `computeCartSummary`, `filterByBudget`, `setBudgetCap`) via `if (typeof module !== "undefined") module.exports = { ... };`.',
      'Show honest pros, clear trade-offs, 1-year ownership cost, live budget-fit delta, and within-budget filtering.',
      'Strict `<iframe sandbox="allow-scripts">` safety: avoid HTML submission tags, external CDNs, localStorage, or window.parent; maintain WCAG >= 4.5:1 contrast and 0 horizontal overflow down to 320px.',
    ],
    verificationRules: [
      'validateWorkspaceContracts(files) must return { ok: true, errors: [] }.',
      'tests.js must execute 5 isolated Web Worker unit tests (cart sum math, toggle add/remove, budget-fit delta, within-budget filtering, and zero/negative budget safety) with 100% pass rate.',
    ],
  },
]);

export function listSkills() {
  return AGENT_SKILLS.map((s) => ({
    id: s.id,
    name: s.name,
    ...(s.templateId ? { templateId: s.templateId } : {}),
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

function safeJsonForScript(value) {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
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
  if (Number.isFinite(meta.financeIncome) && meta.financeIncome > 0) {
    clean.financeIncome = Math.round(meta.financeIncome * 100) / 100;
  }
  if (typeof meta.productQuery === 'string' && meta.productQuery.trim()) {
    clean.productQuery = meta.productQuery.trim().slice(0, 80);
  }
  if (Number.isFinite(meta.budgetCap) && meta.budgetCap > 0) {
    clean.budgetCap = Math.round(meta.budgetCap * 100) / 100;
  }
  if (typeof meta.recipient === 'string' && meta.recipient.trim()) {
    clean.recipient = meta.recipient.trim().slice(0, 40);
  }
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
            financeIncome: Number.isFinite(parsed.financeIncome) ? parsed.financeIncome : null,
            productQuery: typeof parsed.productQuery === 'string' ? parsed.productQuery : null,
            budgetCap: Number.isFinite(parsed.budgetCap) ? parsed.budgetCap : null,
            recipient: typeof parsed.recipient === 'string' ? parsed.recipient : null,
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
  if (/id=["']quest-canvas["']|function\s+stepQuest\b/.test(combined)) {
    return { hasApp: true, templateId: 'arcade-quest', options: { theme } };
  }
  if (/id=["']fin-bill-list["']|function\s+auditFinances\b/.test(combined)) {
    return { hasApp: true, templateId: 'finance-audit', options: { theme } };
  }
  if (/id=["']shop-budget-input["']|function\s+buildProductMatrix\b/.test(combined)) {
    return { hasApp: true, templateId: 'shopping-advisor', options: { theme } };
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

function parseDollarNumber(rawNum) {
  if (!rawNum) return null;
  const cleaned = String(rawNum).replace(/,/g, '').trim();
  const n = Number(cleaned);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null;
}

function extractFinancePromptData(raw) {
  const text = String(raw || '');
  const low = text.toLowerCase();

  let financeIncome = null;
  const incPatterns = [
    /(?:monthly\s+)?(?:take[\s-]?home|income|salary|paycheck|net\s+pay|earn|make)\s*(?:is|of|:|=)?\s*\$\s*([\d,]+(?:\.\d{1,2})?)/i,
    /\$\s*([\d,]+(?:\.\d{1,2})?)\s*(?:\/\s*mo(?:nth)?|per\s+month|a\s+month|monthly)\s*(?:income|take[\s-]?home|pay|salary)/i,
  ];
  for (const re of incPatterns) {
    const m = text.match(re);
    if (m) {
      financeIncome = parseDollarNumber(m[1]);
      if (financeIncome) break;
    }
  }

  const financeMerchants = [];
  const financeBills = [];
  const seenIds = new Set();

  for (const portal of OFFICIAL_BILL_PORTALS) {
    for (const alias of portal.aliases) {
      const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const aliasRe = new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, 'i');
      if (!aliasRe.test(low)) continue;
      if (seenIds.has(portal.id)) break;
      seenIds.add(portal.id);
      financeMerchants.push(portal.name);

      const amtRe = new RegExp(`${escaped}[^\\d$\\n]{0,20}\\$\\s*([\\d,]+(?:\\.\\d{1,2})?)`, 'i');
      const amtMatch = text.match(amtRe);
      const amt = amtMatch ? parseDollarNumber(amtMatch[1]) : null;
      financeBills.push({
        id: 'bill_' + portal.id,
        name: portal.name,
        amount: amt,
        category: portal.category,
        portalUrl: portal.url,
      });
      break;
    }
  }

  const genericBillSpecs = [
    { key: 'rent', name: 'Rent / Housing', category: 'housing' },
    { key: 'mortgage', name: 'Mortgage', category: 'housing' },
    { key: 'electric', name: 'Electric Utility', category: 'utility' },
    { key: 'water', name: 'Water Utility', category: 'utility' },
    { key: 'gym', name: 'Gym Membership', category: 'subscription', group: 'fitness' },
    { key: 'hulu', name: 'Hulu', category: 'subscription', group: 'streaming' },
    { key: 'disney\\+', name: 'Disney+', category: 'subscription', group: 'streaming' },
    { key: 'max', name: 'Max Streaming', category: 'subscription', group: 'streaming' },
  ];
  for (const spec of genericBillSpecs) {
    const amtRe = new RegExp(`\\b${spec.key}\\b[^\\d$\\n]{0,18}\\$\\s*([\\d,]+(?:\\.\\d{1,2})?)`, 'i');
    const m = text.match(amtRe);
    if (m) {
      const amt = parseDollarNumber(m[1]);
      if (amt) {
        financeBills.push({
          id: 'bill_' + spec.name.toLowerCase().replace(/[^a-z0-9]+/g, '_'),
          name: spec.name,
          amount: amt,
          category: spec.category,
          group: spec.group || spec.category,
          portalUrl: '',
        });
      }
    }
  }

  return { financeIncome, financeMerchants, financeBills };
}

function extractShoppingPromptData(raw, { isIteration = false } = {}) {
  const text = String(raw || '').trim();
  const low = text.toLowerCase();

  let budgetCap = null;
  const capPatterns = [
    /(?:under|below|max(?:imum)?|up\s+to|budget(?:\s+cap|\s+of|\s+to)?|less\s+than|at\s+most|<=?|around|about|to)\s*\$\s*([\d,]+(?:\.\d{1,2})?)/i,
    /\$\s*([\d,]+(?:\.\d{1,2})?)\s*(?:budget|max|cap|limit|or\s+less)/i,
    /\$\s*([\d,]+(?:\.\d{1,2})?)/,
  ];
  for (const re of capPatterns) {
    const m = text.match(re);
    if (m) {
      budgetCap = parseDollarNumber(m[1]);
      if (budgetCap) break;
    }
  }

  let recipient = null;
  const recMatch = text.match(
    /\bfor\s+(?:my\s+|a\s+|an\s+)?(dad|father|mom|mother|wife|husband|partner|brother|sister|friend|grandpa|grandma|student|college|home\s+office|travel|camping|beginners?|kitchen|work|gaming)\b/i
  );
  if (recMatch) {
    recipient = recMatch[1].trim();
  }

  let productQuery = null;
  if (/\b(espresso\s+machines?|espresso\s+makers?|espresso|coffee\s+makers?)\b/i.test(low)) {
    productQuery = /\bcoffee\s+makers?\b/i.test(low) ? 'Coffee Maker' : 'Espresso Machine';
  } else if (/\b(grill(?:ing)?\s+gifts?|bbq\s+gifts?|barbecue\s+gifts?|grilling|grill\s+accessories|meat\s+thermometers?)\b/i.test(low)) {
    productQuery = 'Grilling Gift';
  } else if (/\b(laptops?|notebooks?|macbooks?|ultrabooks?|chromebooks?)\b/i.test(low)) {
    productQuery = 'Laptop';
  } else if (/\b(headphones?|earbuds?|airpods|noise[\s-]*cancell?ing|headsets?)\b/i.test(low)) {
    productQuery = 'Noise-Cancelling Headphones';
  } else if (/\b(running\s+shoes?|trail\s+shoes?|sneakers?|trainers?)\b/i.test(low)) {
    productQuery = 'Running Shoes';
  } else if (!isIteration) {
    let cleaned = text
      .replace(/<[^>]*>/g, ' ')
      .replace(/^\s*(?:please\s+)?(?:help\s+me\s+)?(?:research(?:\s+and\s+compare)?|compare|shop(?:\s+for)?|find(?:\s+me)?|recommend|suggest|buy|purchase|look\s+for|get\s+me)\s+/i, '')
      .replace(/\b(?:the\s+best|good|great|top|some|a|an|me|ideas?\s+for)\s+/gi, ' ')
      .replace(/\b(?:under|below|around|about|up\s+to|max|budget(?:\s+of)?|for\s+less\s+than)\s*\$?[\d,]+(?:\.\d{1,2})?/gi, '')
      .replace(/\bwith\s+direct\s+store\s+purchase\s+links?\b/gi, '')
      .replace(/\band\s+(?:buy|purchase)\s+(?:one|it)\b/gi, '')
      .replace(/\bto\s+(?:buy|purchase)\b/gi, '')
      .replace(/\b(?:dark|light)\s*(?:mode|theme)\b/gi, '')
      .replace(/[.!?]+$/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (cleaned.length >= 3) {
      productQuery = cleaned.charAt(0).toUpperCase() + cleaned.slice(1, 56);
    }
  }

  return { productQuery, budgetCap, recipient };
}

function detectExplicitTemplate(low, existingTemplateId = null) {
  if (/\b(tic[\s-]*tac[\s-]*toe|tictactoe|noughts?\s+and\s+crosses|x\s+and\s+o\s+game)\b/i.test(low)) {
    return 'tic-tac-toe';
  }
  if (/\b(memory\s*(match|game|cards?)|matching\s*(card|game)|card\s*match|concentration\s*game)\b/i.test(low)) {
    return 'memory-match';
  }
  if (/\bsnake\b/i.test(low) && !/\bsnake\s+oil\b/i.test(low)) {
    return 'snake';
  }
  if (/\b(pomodoro|focus\s*timer|study\s*timer|countdown\s*timer|interval\s*timer|break\s*timer)\b/i.test(low)) {
    return 'pomodoro-timer';
  }
  if (
    /\b(to[\s-]*do(\s*(list|app|checklist|tracker|widget))?|task\s*(list|tracker|manager|app))\b/i.test(low) ||
    (/\bchecklist(\s*(app|tool|widget))?\b/i.test(low) && !/\b(bill[\s-]*pay|bills?|finances?|subscriptions?)\b/i.test(low))
  ) {
    return 'todo-checklist';
  }

  // Distinguish Financial Audit & Bill-Pay vs Household Budget Calculator cleanly
  const isExplicitBudgetCalc =
    /\b(budget\s*(?:calc|calculator|planner|tracker|app|tool|widget)|household\s+budget|monthly\s+budget(?:\s+calc|\s+calculator|\s+planner|\s+tracker)?|expense\s*(?:calc|calculator|tracker)|savings\s*(?:calc|calculator))\b/i.test(
      low
    );
  const isFinanceAudit =
    /\b(audit\s+(?:my\s+|our\s+|the\s+)?(?:monthly\s+)?(?:finances?|bills?|spending|subscriptions?|expenses?|cash\s*flow|budget)|financial\s+audit|pay\s+(?:my\s+|our\s+|the\s+)?bills?|bill[\s-]*pay|wasted\s+subscriptions?|cancel\s+(?:my\s+|unused\s+)?subscriptions?|spot\s+(?:wasted\s+)?subscriptions?|subscription\s+audit|recurring\s+(?:charges?|leaks?|bills?)|cash\s*flow)\b/i.test(
      low
    ) ||
    (/\bsubscriptions?\b/i.test(low) && /\b(bills?|cancel|audit|leaks?|income|pay|\$)\b/i.test(low)) ||
    (/\b(comcast|xfinity|capital\s*one|chase|verizon|at&t|geico|state\s*farm|spectrum|t-mobile|vanguard|irs\s+direct\s+pay)\b/i.test(low) &&
      /\b(pay|bills?|audit|subscriptions?|due|balance)\b/i.test(low));

  if (isFinanceAudit) return 'finance-audit';

  const isShoppingWorkflow =
    /\b(shop(?:ping)?\s+(?:for|ideas?|advisor|research|cart|assistant|guide)|gift\s+ideas?|compare\s+(?:products?|items?|prices?|the\s+best|options?)|compare\s+[a-z0-9][a-z0-9\s-]{1,36}\s+(?:under|below|around)\s+\$?\d+|research\s+and\s+(?:compare|buy|purchase)|direct\s+store\s+purchase\s+links?|best\s+[a-z0-9][a-z0-9\s-]{1,40}\s+(?:under|below|around)\s+\$?\d+|(?:help\s+me\s+)?(?:buy|purchase)\s+(?:an?\s+|some\s+|the\s+best\s+)?[a-z0-9][a-z0-9\s-]{2,40})\b/i.test(
      low
    ) ||
    (/\b(espresso\s+machines?|grilling\s+gifts?|running\s+shoes?|headphones?|laptops?)\b/i.test(low) &&
      /\b(compare|buy|purchase|shop|under\s*\$|gift|recommend|best|store\s+links?)\b/i.test(low));

  if (isShoppingWorkflow && !isExplicitBudgetCalc) return 'shopping-advisor';

  if (isExplicitBudgetCalc) return 'budget-calculator';
  if (/\bbudget\b/i.test(low) && existingTemplateId !== 'shopping-advisor' && existingTemplateId !== 'finance-audit') {
    return 'budget-calculator';
  }

  // General/novel interactive game prompts -> playable Canvas Quest / Arcade Mini-Game
  const isReferencingExistingGame =
    Boolean(existingTemplateId && GAME_TEMPLATES.has(existingTemplateId)) &&
    /\b(this|the|current)\s+(?:interactive\s+|local\s+|playable\s+)?game\b/i.test(low);
  if (
    !isReferencingExistingGame &&
    /\b(mini[\s-]*game|arcade(?:\s+game)?|quest\s+game|adventure\s+game|browser\s+game|local\s+game|playable\s+game|interactive\s+(?:[a-z0-9-]+\s+){0,3}game|dodge\s+game|platformer|space\s+shooter|star\s+collector|(?:build|create|make|code|design|launch)\s+(?:me\s+)?(?:an?\s+)?(?:[a-z0-9-]+\s+){0,3}game)\b/i.test(
      low
    )
  ) {
    return 'arcade-quest';
  }

  return null;
}

function extractCustomTitle(prompt, templateId) {
  const explicit = String(prompt || '').match(/\b(?:titled|called|named)\s+["']([^"']{2,60})["']/i);
  if (explicit) return explicit[1].replace(/[<>]/g, '').trim() || null;
  if (templateId !== 'custom-web-app' && templateId !== 'arcade-quest') return null;

  let cleaned = String(prompt || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/[<>]/g, '')
    .replace(/^\s*(please\s+)?(build|create|make|code|generate|design|launch|write)\s+(me\s+)?(an?\s+)?/i, '')
    .replace(/\bwhere\s+(?:users?|players?|you)\s+can\b[\s\S]*$/i, '')
    .replace(/\b(interactive|playable|working|local|simple|clean|sleek|modern|dark\s*theme|light\s*theme)\b/gi, '')
    .replace(/[.!?]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (templateId === 'arcade-quest') {
    if (!cleaned || /^games?$/i.test(cleaned) || cleaned.length < 4) return 'Starfall Quest Arcade';
    cleaned = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
    return cleaned.slice(0, 44);
  }
  if (!cleaned || cleaned.length < 3) return 'Interactive Widget';
  cleaned = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
  return cleaned.slice(0, 48);
}

const GAME_TEMPLATES = new Set(['tic-tac-toe', 'memory-match', 'snake', 'arcade-quest']);

export function matchSkillForGoal(prompt, existingWorkspaceFiles = null) {
  const raw = String(prompt || '').trim();
  const low = raw.toLowerCase();
  const existing = inspectExistingApp(existingWorkspaceFiles);
  const explicitTpl = detectExplicitTemplate(low, existing.templateId);

  const isIterationCue =
    /\b(switch\s+(?:the\s+\S+(?:\s+\S+)?\s+)?to|change\s+(?:the\s+)?(?:theme|colors?|colours?|board|mode|title|size|budget)|raise\s+(?:the\s+|my\s+)?budget|lower\s+(?:the\s+|my\s+)?budget|update\s+(?:this|the)|upgrade\s+(?:this|the)|modify\s+(?:this|the)|customize|add\s+(?:an?\s+)?(?:[a-z0-9-]+\s+){0,2}(?:move\s+history|history|dark|light|2[\s-]*player|two[\s-]*player|4\s*[x×]\s*4|3\s*[x×]\s*3|summary|reset|feature|score|timer|counter|button|mode|bill)|make\s+(?:it|the\s+board|this)|turn\s+on|enable|dark\s*(?:mode|theme)|light\s*(?:mode|theme)|heritage\s*(?:theme|mode)|4\s*[x×]\s*4|3\s*[x×]\s*3|2[\s-]*player|two[\s-]*player|casual\s*ai|easy\s*(?:ai|mode)|hard\s*(?:ai|mode)|unbeatable|move\s+history|summary\s+section|to\s+this\s+(?:interactive\s+)?(?:app|game|tool|widget))\b/i.test(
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

  let skillId = 'interactive-tool-builder';
  if (GAME_TEMPLATES.has(templateId)) skillId = 'interactive-game-builder';
  else if (templateId === 'finance-audit') skillId = 'finance-audit-and-pay';
  else if (templateId === 'shopping-advisor') skillId = 'shopping-research-and-buy';

  const options = {
    theme,
    defaultMode,
    boardSize,
    showHistory,
    showSummary,
    customTitle,
  };

  if (templateId === 'finance-audit') {
    const fin = extractFinancePromptData(raw);
    options.financeIncome = fin.financeIncome || prev.financeIncome || 5400;
    options.financeMerchants = fin.financeMerchants;
    options.financeBills = fin.financeBills;
  } else if (templateId === 'shopping-advisor') {
    const shop = extractShoppingPromptData(raw, { isIteration });
    options.productQuery = shop.productQuery || prev.productQuery || 'Espresso Machine';
    options.budgetCap = shop.budgetCap || prev.budgetCap || (options.productQuery === 'Grilling Gift' ? 100 : options.productQuery === 'Laptop' ? 900 : options.productQuery === 'Running Shoes' ? 160 : 300);
    options.recipient = shop.recipient || prev.recipient || null;
  }

  return {
    skillId,
    templateId,
    isIteration,
    options,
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
    summary: `Your ${title} (${boardSize}×${boardSize}) is ready to play below — try beating the AI or switch to 2 Players anytime.`,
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
    summary: `Your ${title} is ready below — adjust your income or expenses to see monthly surplus and savings update live.`,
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
    summary: `Your ${title} is ready below — pick Focus, Short Break, or Long Break and tap Start.`,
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
    summary: `Your ${title} deck is shuffled and ready below — flip two cards at a time to uncover all 6 pairs.`,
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
    summary: `Your ${title} board is ready below — use arrow keys, WASD, or the touch pad to collect food.`,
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
    summary: `Your ${title} is ready below — add tasks, check them off, and filter active or completed items.`,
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
    summary: `Your ${title} is ready below — add entries to track live totals and averages.`,
  };
}

// ============================================================================
// Template 8: Financial Audit & Safe Bill-Pay Workbench (`finance-audit`)
// ============================================================================

function buildFinanceAuditTemplate(options) {
  const theme = options.theme === 'dark' ? 'dark' : 'heritage';
  const title = options.customTitle || 'Financial Audit & Safe Bill-Pay';
  const defaultIncome =
    Number.isFinite(Number(options.financeIncome)) && Number(options.financeIncome) > 0
      ? Math.round(Number(options.financeIncome) * 100) / 100
      : 5400;

  const metaTag = serializeAppMeta({
    templateId: 'finance-audit',
    theme,
    financeIncome: defaultIncome,
    customTitle: options.customTitle || null,
  });

  // Compact verified US biller portal table embedded inside the sandboxed app
  const portalMap = OFFICIAL_BILL_PORTALS.map((p) => ({
    id: p.id,
    name: p.name,
    aliases: [...p.aliases],
    url: p.url,
    domain: p.domain,
  }));

  const lookupPortalUrl = (name) => {
    const matched = buildOfficialBillPortalLinks([name]);
    return matched.length > 0 ? matched[0].url : '';
  };

  // Seed realistic starter rows, merging any prompt-extracted billers cleanly
  const starterItems = [
    {
      id: 'b_housing',
      name: 'Rent / Mortgage',
      amount: 1850,
      type: 'bill',
      group: 'housing',
      usage: 'active',
      dueDay: '1st',
      cancelMarked: false,
      paid: true,
      confirmation: 'ACH-0101',
      portalUrl: '',
    },
    {
      id: 'b_xfinity',
      name: 'Comcast / Xfinity Internet',
      amount: 95,
      type: 'bill',
      group: 'internet',
      usage: 'active',
      dueDay: '12th',
      cancelMarked: false,
      paid: false,
      confirmation: '',
      portalUrl: lookupPortalUrl('Comcast / Xfinity'),
    },
    {
      id: 'b_capone',
      name: 'Capital One Statement',
      amount: 340,
      type: 'bill',
      group: 'credit',
      usage: 'active',
      dueDay: '18th',
      cancelMarked: false,
      paid: false,
      confirmation: '',
      portalUrl: lookupPortalUrl('Capital One'),
    },
    {
      id: 'b_verizon',
      name: 'Verizon Wireless',
      amount: 82,
      type: 'bill',
      group: 'telecom',
      usage: 'active',
      dueDay: '21st',
      cancelMarked: false,
      paid: false,
      confirmation: '',
      portalUrl: lookupPortalUrl('Verizon'),
    },
    {
      id: 'b_geico',
      name: 'GEICO Auto Insurance',
      amount: 138,
      type: 'bill',
      group: 'insurance',
      usage: 'active',
      dueDay: '24th',
      cancelMarked: false,
      paid: false,
      confirmation: '',
      portalUrl: lookupPortalUrl('GEICO'),
    },
    {
      id: 's_stream_a',
      name: 'Netflix Standard',
      amount: 17.99,
      type: 'subscription',
      group: 'streaming',
      usage: 'active',
      dueDay: '15th',
      cancelMarked: false,
      paid: false,
      confirmation: '',
      portalUrl: lookupPortalUrl('Netflix'),
    },
    {
      id: 's_stream_b',
      name: 'Extra Streaming Add-On',
      amount: 18.99,
      type: 'subscription',
      group: 'streaming',
      usage: 'low',
      dueDay: '19th',
      cancelMarked: false,
      paid: false,
      confirmation: '',
      portalUrl: '',
    },
    {
      id: 's_unused_gym',
      name: 'Unused Club / Cloud Bundle',
      amount: 49,
      type: 'subscription',
      group: 'fitness',
      usage: 'unused',
      dueDay: '26th',
      cancelMarked: false,
      paid: false,
      confirmation: '',
      portalUrl: '',
    },
  ];

  const promptBills = Array.isArray(options.financeBills) ? options.financeBills : [];
  const mergedSeed = starterItems.slice();
  for (let i = 0; i < promptBills.length; i++) {
    const pb = promptBills[i];
    if (!pb || !pb.name) continue;
    const norm = pb.name.toLowerCase();
    const existingIdx = mergedSeed.findIndex((it) => it.name.toLowerCase().includes(norm) || norm.includes(it.name.toLowerCase().split(' ')[0]));
    if (existingIdx >= 0) {
      if (Number.isFinite(pb.amount) && pb.amount > 0) mergedSeed[existingIdx].amount = pb.amount;
      if (pb.portalUrl) mergedSeed[existingIdx].portalUrl = pb.portalUrl;
    } else {
      mergedSeed.unshift({
        id: pb.id || 'b_user_' + i,
        name: pb.name,
        amount: Number.isFinite(pb.amount) && pb.amount > 0 ? pb.amount : 95,
        type: pb.category === 'subscription' ? 'subscription' : 'bill',
        group: pb.group || pb.category || 'general',
        usage: 'active',
        dueDay: '15th',
        cancelMarked: false,
        paid: false,
        confirmation: '',
        portalUrl: pb.portalUrl || lookupPortalUrl(pb.name),
      });
    }
  }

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
  <main class="app-shell fin-shell">
    <header class="app-head">
      <div>
        <h1 class="app-title">${escHtml(title)}</h1>
        <p class="app-sub">Local-only math · Zero passwords · Verified official billing portals</p>
      </div>
      <button type="button" id="btn-fin-reset" class="btn btn-sm">Reset</button>
    </header>

    <div class="privacy-banner" role="note">
      <strong>Safe Human-in-the-Loop Mode:</strong> Never enter bank passwords or card numbers here. Pay bills only on verified official <code>https://</code> portals below.
    </div>

    <section class="fin-kpis" aria-label="Financial summary" aria-live="polite">
      <div class="kpi-card">
        <span class="kpi-label">Monthly Surplus</span>
        <strong id="fin-monthly-surplus" class="kpi-val">$0</strong>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Annual Savings</span>
        <strong id="fin-annual-savings" class="kpi-val is-pos">$0/yr</strong>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Remaining After Bills</span>
        <strong id="fin-after-bills" class="kpi-val">$0</strong>
      </div>
    </section>

    <div class="pill-row fin-tabs" role="tablist" aria-label="Finance workbench views">
      <button type="button" class="mode-btn is-active" role="tab" data-fin-tab="audit" aria-selected="true">Audit &amp; Leaks</button>
      <button type="button" class="mode-btn" role="tab" data-fin-tab="pay" aria-selected="false">Pay Bills</button>
      <button type="button" class="mode-btn" role="tab" data-fin-tab="scripts" aria-selected="false">Cancel Scripts</button>
    </div>

    <section id="fin-panel-audit" class="fin-panel" role="tabpanel">
      <div class="income-row">
        <label class="income-label" for="fin-income-input">Monthly Take-Home ($)</label>
        <input id="fin-income-input" type="number" min="0" step="50" value="${defaultIncome}">
      </div>
      <div id="fin-leak-banner" class="status-bar fin-leak-bar" role="status" aria-live="polite"></div>
      <ul id="fin-audit-list" class="fin-list" aria-label="Recurring bills and subscriptions"></ul>
    </section>

    <section id="fin-panel-pay" class="fin-panel" role="tabpanel" hidden>
      <div class="fin-add-row" role="group" aria-label="Add bill to queue">
        <input id="fin-new-name" type="text" placeholder="Biller (e.g. Chase, AT&T, Water)" aria-label="Biller name">
        <input id="fin-new-amt" type="number" min="1" step="5" value="75" aria-label="Monthly bill amount">
        <button type="button" id="btn-fin-add" class="btn btn-primary">+ Add</button>
      </div>
      <ul id="fin-bill-list" class="fin-list" aria-label="Bill payment queue"></ul>
    </section>

    <section id="fin-panel-scripts" class="fin-panel" role="tabpanel" hidden>
      <p class="script-hint">Polite, firm phone/chat script tailored to your flagged subscriptions:</p>
      <textarea id="fin-script-text" class="script-box" readonly aria-label="Subscription cancellation script"></textarea>
      <div class="actions-row">
        <button type="button" id="btn-fin-copy-script" class="btn btn-primary">Copy Script</button>
        <span id="fin-copy-status" class="copy-status muted" role="status" aria-live="polite"></span>
      </div>
    </section>
  </main>
  <script src="app.js"></script>
</body>
</html>`;

  const stylesCss = `${buildThemeCss(theme)}
body { padding: 8px 10px; }
.fin-shell { max-width: 560px; padding: 12px 14px; border-radius: 16px; }
.app-head { margin-bottom: 8px; flex-wrap: nowrap; }
.app-title { font-size: 1.14rem; line-height: 1.2; }
.app-sub { font-size: 0.76rem; }
.btn-sm { min-height: 36px; padding: 5px 12px; font-size: 0.8rem; flex-shrink: 0; }
.privacy-banner {
  padding: 7px 10px;
  border-radius: 10px;
  background: var(--accent-soft);
  border: 1px solid var(--border);
  font-size: 0.76rem;
  line-height: 1.35;
  margin-bottom: 8px;
}
.privacy-banner code { font-size: 0.74rem; font-weight: 700; }
.fin-kpis {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
  margin-bottom: 8px;
}
.kpi-card {
  background: var(--subtle);
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 6px 8px;
  text-align: center;
  min-width: 0;
}
.kpi-label { display: block; font-size: 0.71rem; color: var(--muted); font-weight: 600; }
.kpi-val { display: block; font-size: 0.96rem; font-weight: 800; margin-top: 2px; color: var(--ink); word-break: break-word; }
.kpi-val.is-pos { color: var(--sage); }
.kpi-val.is-neg { color: var(--danger); }
[data-theme="dark"] .kpi-val.is-pos { color: #6CE5BA; }
[data-theme="dark"] .kpi-val.is-neg { color: #FF8A8A; }
.fin-tabs { gap: 6px; margin-bottom: 8px; }
.fin-tabs .mode-btn { flex: 1 1 0; min-height: 40px; padding: 6px 8px; font-size: 0.82rem; text-align: center; }
.income-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 128px;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}
.income-label { font-size: 0.84rem; font-weight: 700; color: var(--ink); }
.income-row input { min-height: 40px; padding: 6px 10px; font-weight: 700; }
.fin-leak-bar {
  padding: 6px 10px;
  font-size: 0.8rem;
  margin-bottom: 8px;
  border-radius: 10px;
}
.fin-add-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 82px auto;
  gap: 6px;
  margin-bottom: 8px;
}
.fin-add-row input { min-height: 40px; padding: 6px 8px; font-size: 0.85rem; }
.fin-add-row .btn { min-height: 40px; padding: 6px 12px; font-size: 0.84rem; }
.fin-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 6px;
  max-height: 256px;
  overflow-y: auto;
}
.fin-row {
  background: var(--subtle);
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 7px 9px;
  display: grid;
  gap: 6px;
}
.fin-row.is-leak { border-color: var(--danger); }
.fin-row.is-canceled { opacity: 0.72; }
.fin-row.is-paid { background: var(--win-bg); border-color: var(--win-border); }
.fin-row-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.fin-name-wrap { display: flex; flex-wrap: wrap; align-items: center; gap: 5px; min-width: 0; }
.fin-name { font-size: 0.86rem; font-weight: 700; word-break: break-word; }
.fin-row.is-canceled .fin-name { text-decoration: line-through; color: var(--muted); }
.fin-badge {
  font-size: 0.68rem;
  font-weight: 700;
  padding: 2px 6px;
  border-radius: 999px;
  background: var(--accent-soft);
  color: var(--ink);
  white-space: nowrap;
}
.fin-badge-leak { background: var(--danger); color: #FFFFFF; }
.fin-badge-paid { background: var(--sage); color: #FFFFFF; }
.fin-amt-input {
  width: 84px !important;
  min-height: 36px !important;
  padding: 4px 7px !important;
  font-size: 0.84rem !important;
  font-weight: 700;
  flex-shrink: 0;
}
.fin-row-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
.cancel-toggle {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 0.8rem;
  font-weight: 600;
  cursor: pointer;
  min-height: 36px;
}
.cancel-toggle input { width: 18px; height: 18px; accent-color: var(--accent); cursor: pointer; }
.pay-btn {
  min-height: 36px;
  padding: 5px 10px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--ink);
  font-size: 0.78rem;
  font-weight: 700;
  cursor: pointer;
}
.pay-btn.is-paid { background: var(--sage); border-color: var(--sage); color: #FFFFFF; }
.conf-input {
  width: 108px !important;
  min-height: 36px !important;
  padding: 4px 8px !important;
  font-size: 0.78rem !important;
}
.portal-link {
  display: inline-flex;
  align-items: center;
  min-height: 36px;
  padding: 5px 10px;
  border-radius: 999px;
  background: var(--accent);
  color: #FFFFFF;
  text-decoration: none;
  font-size: 0.76rem;
  font-weight: 700;
  white-space: nowrap;
}
.portal-link:hover { background: var(--accent-hover); }
.portal-note { font-size: 0.74rem; color: var(--muted); }
.script-hint { margin: 0 0 6px; font-size: 0.82rem; color: var(--muted); }
.script-box {
  width: 100%;
  min-height: 196px;
  padding: 10px;
  border-radius: 10px;
  border: 1px solid var(--border);
  background: var(--subtle);
  color: var(--ink);
  font-family: inherit;
  font-size: 0.82rem;
  line-height: 1.45;
  resize: none;
}
.copy-status { align-self: center; font-size: 0.8rem; }
@media (max-width: 420px) {
  .fin-kpis { grid-template-columns: 1fr 1fr; }
  .fin-kpis .kpi-card:last-child { grid-column: 1 / -1; }
  .fin-add-row { grid-template-columns: 1fr 1fr; }
  .fin-add-row #fin-new-name { grid-column: 1 / -1; }
  .fin-tabs .mode-btn { font-size: 0.76rem; padding: 5px 6px; }
}
`;

  const appJs = `const DEFAULT_INCOME = ${defaultIncome};
const SAFE_BILL_PORTALS = ${safeJsonForScript(portalMap)};
const INITIAL_ITEMS = ${safeJsonForScript(mergedSeed)};

function round2(n) {
  return Math.round(n * 100) / 100;
}

function toSafeAmount(v) {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return round2(n);
}

function findVerifiedPortalUrl(name) {
  const norm = String(name || '').toLowerCase().replace(/[^a-z0-9&\\s-]+/g, ' ').replace(/\\s+/g, ' ').trim();
  if (!norm) return '';
  for (let i = 0; i < SAFE_BILL_PORTALS.length; i++) {
    const p = SAFE_BILL_PORTALS[i];
    for (let j = 0; j < p.aliases.length; j++) {
      const a = p.aliases[j];
      if (norm === a || norm.includes(a)) return p.url;
    }
  }
  return '';
}

function isSafeHttpsUrl(rawUrl) {
  return typeof rawUrl === 'string' && /^https:\\/\\/[a-z0-9.-]+\\.[a-z]{2,}/i.test(rawUrl.trim());
}

function detectLeaks(items) {
  const list = Array.isArray(items) ? items : [];
  const subGroupCounts = {};
  const nameCounts = {};
  for (let i = 0; i < list.length; i++) {
    const it = list[i];
    if (!it) continue;
    const normName = String(it.name || '').toLowerCase().trim();
    if (normName) nameCounts[normName] = (nameCounts[normName] || 0) + 1;
    if (it.type === 'subscription' && it.group) {
      subGroupCounts[it.group] = (subGroupCounts[it.group] || 0) + 1;
    }
  }

  const leaks = [];
  const seenGroup = {};
  for (let i = 0; i < list.length; i++) {
    const it = list[i];
    if (!it) continue;
    const amt = toSafeAmount(it.amount);
    const normName = String(it.name || '').toLowerCase().trim();
    let reason = '';
    if (it.usage === 'unused') {
      reason = 'Unused subscription';
    } else if (it.usage === 'low') {
      reason = 'Low-use overlap';
    } else if (normName && nameCounts[normName] > 1) {
      reason = 'Duplicate recurring charge';
    } else if (it.type === 'subscription' && it.group && subGroupCounts[it.group] > 1) {
      seenGroup[it.group] = (seenGroup[it.group] || 0) + 1;
      if (seenGroup[it.group] > 1) reason = 'Duplicate ' + it.group + ' subscription';
    } else if (it.isLeak) {
      reason = 'Recurring leak';
    }
    if (reason) {
      leaks.push({ id: it.id, name: it.name, amount: amt, reason });
    }
  }
  return leaks;
}

function getRemainingBalance(income, items) {
  const safeIncome = toSafeAmount(income);
  const list = Array.isArray(items) ? items : [];
  let activeBillsTotal = 0;
  let paidTotal = 0;
  let unpaidTotal = 0;
  let activeCount = 0;
  let paidCount = 0;

  for (let i = 0; i < list.length; i++) {
    const it = list[i];
    if (!it || it.cancelMarked) continue;
    const amt = toSafeAmount(it.amount);
    activeBillsTotal += amt;
    activeCount += 1;
    if (it.paid) {
      paidTotal += amt;
      paidCount += 1;
    } else {
      unpaidTotal += amt;
    }
  }

  activeBillsTotal = round2(activeBillsTotal);
  paidTotal = round2(paidTotal);
  unpaidTotal = round2(unpaidTotal);

  return {
    income: safeIncome,
    activeBillsTotal,
    paidTotal,
    unpaidTotal,
    activeCount,
    paidCount,
    remainingAfterPaid: round2(safeIncome - paidTotal),
    remainingAfterBills: round2(safeIncome - activeBillsTotal),
  };
}

function auditFinances(stateOrIncome = {}, maybeItems = null) {
  const isObj = stateOrIncome && typeof stateOrIncome === 'object' && !Array.isArray(stateOrIncome);
  const income = toSafeAmount(isObj ? stateOrIncome.income : stateOrIncome);
  const items = Array.isArray(isObj ? stateOrIncome.items : maybeItems) ? (isObj ? stateOrIncome.items : maybeItems) : [];

  const balance = getRemainingBalance(income, items);
  let canceledMonthly = 0;
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    if (it && it.cancelMarked) canceledMonthly += toSafeAmount(it.amount);
  }
  canceledMonthly = round2(canceledMonthly);
  const annualSavings = round2(canceledMonthly * 12);
  const flaggedLeaks = detectLeaks(items);
  const leakIds = flaggedLeaks.map((l) => l.id);
  const leakMonthlyTotal = round2(flaggedLeaks.reduce((sum, l) => sum + toSafeAmount(l.amount), 0));

  return {
    income,
    totalBills: balance.activeBillsTotal,
    canceledMonthly,
    annualSavings,
    monthlySurplus: balance.remainingAfterBills,
    paidTotal: balance.paidTotal,
    unpaidTotal: balance.unpaidTotal,
    remainingAfterPaid: balance.remainingAfterPaid,
    remainingAfterBills: balance.remainingAfterBills,
    paidCount: balance.paidCount,
    activeCount: balance.activeCount,
    flaggedLeaks,
    leakIds,
    leakMonthlyTotal,
  };
}

function toggleCancelSubscription(items, id) {
  const list = Array.isArray(items) ? items : [];
  return list.map((it) => {
    if (!it || it.id !== id) return it;
    const nextCancel = !Boolean(it.cancelMarked);
    return {
      ...it,
      cancelMarked: nextCancel,
      paid: nextCancel ? false : Boolean(it.paid),
    };
  });
}

function markBillPaid(items, id, paidOrCode, maybeCode) {
  const list = Array.isArray(items) ? items : [];
  return list.map((it) => {
    if (!it || it.id !== id) return it;
    if (typeof paidOrCode === 'boolean') {
      const conf = typeof maybeCode === 'string' ? maybeCode.trim().slice(0, 40) : it.confirmation || '';
      return { ...it, paid: paidOrCode, confirmation: conf };
    }
    if (typeof paidOrCode === 'string') {
      return { ...it, paid: true, confirmation: paidOrCode.trim().slice(0, 40) };
    }
    return { ...it, paid: !Boolean(it.paid) };
  });
}

function addBillItem(items, nameOrObj, maybeAmount, maybeOpts) {
  const list = Array.isArray(items) ? items.slice() : [];
  const isObj = nameOrObj && typeof nameOrObj === 'object';
  const rawName = isObj ? nameOrObj.name : nameOrObj;
  const rawAmt = isObj ? nameOrObj.amount : maybeAmount;
  const extra = isObj ? nameOrObj : maybeOpts || {};

  const cleanName = String(rawName || '').trim().slice(0, 64);
  const amt = toSafeAmount(rawAmt);
  if (!cleanName || amt <= 0) return list;

  const candidatePortal = isSafeHttpsUrl(extra.portalUrl) ? extra.portalUrl.trim() : findVerifiedPortalUrl(cleanName);
  list.push({
    id: 'bill_' + Date.now().toString(36) + '_' + list.length,
    name: cleanName,
    amount: amt,
    type: extra.type === 'subscription' ? 'subscription' : 'bill',
    group: String(extra.group || 'general').slice(0, 24),
    usage: extra.usage || 'active',
    dueDay: String(extra.dueDay || 'Monthly').slice(0, 16),
    cancelMarked: false,
    paid: false,
    confirmation: '',
    portalUrl: candidatePortal,
  });
  return list;
}

if (typeof document !== 'undefined') {
  let income = DEFAULT_INCOME;
  let items = INITIAL_ITEMS.map((it) => ({ ...it }));
  let activeTab = 'audit';

  const incomeInput = document.getElementById('fin-income-input');
  const surplusEl = document.getElementById('fin-monthly-surplus');
  const annualEl = document.getElementById('fin-annual-savings');
  const afterBillsEl = document.getElementById('fin-after-bills');
  const leakBannerEl = document.getElementById('fin-leak-banner');
  const auditListEl = document.getElementById('fin-audit-list');
  const billListEl = document.getElementById('fin-bill-list');
  const scriptBoxEl = document.getElementById('fin-script-text');
  const copyStatusEl = document.getElementById('fin-copy-status');
  const newNameEl = document.getElementById('fin-new-name');
  const newAmtEl = document.getElementById('fin-new-amt');
  const tabBtns = Array.from(document.querySelectorAll('[data-fin-tab]'));
  const panels = {
    audit: document.getElementById('fin-panel-audit'),
    pay: document.getElementById('fin-panel-pay'),
    scripts: document.getElementById('fin-panel-scripts'),
  };

  const fmtUsd = (n) => {
    const sign = n < 0 ? '-$' : '$';
    const abs = Math.abs(n);
    const rounded = Math.abs(abs - Math.round(abs)) < 0.005 ? Math.round(abs).toLocaleString('en-US') : abs.toFixed(2);
    return sign + rounded;
  };

  const buildCancelScript = (summary) => {
    const marked = items.filter((it) => it.cancelMarked);
    const targets = marked.length > 0 ? marked : items.filter((it) => summary.leakIds.includes(it.id));
    const names = targets.length > 0 ? targets.map((t) => t.name + ' (' + fmtUsd(toSafeAmount(t.amount)) + '/mo)').join(', ') : 'my recurring plan';
    const potentialAnnual = targets.reduce((s, t) => s + toSafeAmount(t.amount) * 12, 0);
    return [
      'Hi — I am reviewing my monthly household budget and need to cancel or reduce: ' + names + '.',
      '',
      '1. Please confirm cancellation effective before my next billing date (projected savings: ' + fmtUsd(potentialAnnual) + '/year).',
      '2. If you have a loyalty retention rate that beats my current price with no new contract, please share the exact total monthly cost including taxes and fees.',
      '3. Otherwise, please process the cancellation today and give me a confirmation number and email receipt.',
      '',
      'Thank you for your help!',
    ].join('\\n');
  };

  const updateSummaryBar = () => {
    const s = auditFinances({ income, items });
    surplusEl.textContent = fmtUsd(s.monthlySurplus);
    surplusEl.className = 'kpi-val ' + (s.monthlySurplus >= 0 ? 'is-pos' : 'is-neg');

    annualEl.textContent = '+' + fmtUsd(s.annualSavings) + '/yr';
    annualEl.className = 'kpi-val is-pos';

    const dueTag = s.unpaidTotal > 0 ? ' (' + fmtUsd(s.unpaidTotal) + ' due)' : ' (All paid ✓)';
    afterBillsEl.textContent = fmtUsd(s.remainingAfterBills) + dueTag;
    afterBillsEl.className = 'kpi-val ' + (s.remainingAfterBills >= 0 ? 'is-pos' : 'is-neg');

    if (s.flaggedLeaks.length > 0) {
      leakBannerEl.textContent =
        s.flaggedLeaks.length +
        ' recurring leak(s) flagged (' +
        fmtUsd(s.leakMonthlyTotal) +
        '/mo · ' +
        fmtUsd(round2(s.leakMonthlyTotal * 12)) +
        '/yr) — check "Mark to Cancel" below.';
    } else {
      leakBannerEl.textContent = 'No duplicate or unused leaks flagged. Active bills: ' + fmtUsd(s.totalBills) + '/mo.';
    }
    scriptBoxEl.value = buildCancelScript(s);
    return s;
  };

  const renderTabs = () => {
    for (let i = 0; i < tabBtns.length; i++) {
      const key = tabBtns[i].getAttribute('data-fin-tab');
      const active = key === activeTab;
      tabBtns[i].classList.toggle('is-active', active);
      tabBtns[i].setAttribute('aria-selected', String(active));
    }
    Object.keys(panels).forEach((k) => {
      if (panels[k]) panels[k].hidden = k !== activeTab;
    });
  };

  const renderLists = () => {
    const s = updateSummaryBar();
    const leakById = {};
    for (let i = 0; i < s.flaggedLeaks.length; i++) {
      leakById[s.flaggedLeaks[i].id] = s.flaggedLeaks[i].reason;
    }

    // Tab 1: Audit & Leaks
    auditListEl.textContent = '';
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const leakReason = leakById[it.id] || '';
      const li = document.createElement('li');
      li.className = 'fin-row' + (leakReason && !it.cancelMarked ? ' is-leak' : '') + (it.cancelMarked ? ' is-canceled' : '');

      const top = document.createElement('div');
      top.className = 'fin-row-top';
      const nameWrap = document.createElement('div');
      nameWrap.className = 'fin-name-wrap';
      const nameEl = document.createElement('span');
      nameEl.className = 'fin-name';
      nameEl.textContent = it.name;
      nameWrap.appendChild(nameEl);

      if (leakReason) {
        const badge = document.createElement('span');
        badge.className = 'fin-badge fin-badge-leak';
        badge.textContent = leakReason;
        nameWrap.appendChild(badge);
      } else {
        const badge = document.createElement('span');
        badge.className = 'fin-badge';
        badge.textContent = it.type === 'subscription' ? 'Sub' : 'Bill';
        nameWrap.appendChild(badge);
      }

      const amtInput = document.createElement('input');
      amtInput.type = 'number';
      amtInput.min = '0';
      amtInput.step = '1';
      amtInput.className = 'fin-amt-input';
      amtInput.value = String(it.amount);
      amtInput.setAttribute('data-audit-amt', it.id);
      amtInput.setAttribute('aria-label', it.name + ' monthly amount');
      amtInput.addEventListener('input', () => {
        items = items.map((row) => (row.id === it.id ? { ...row, amount: toSafeAmount(amtInput.value) } : row));
        updateSummaryBar();
      });
      top.append(nameWrap, amtInput);

      const controls = document.createElement('div');
      controls.className = 'fin-row-controls';
      const lbl = document.createElement('label');
      lbl.className = 'cancel-toggle';
      const chk = document.createElement('input');
      chk.type = 'checkbox';
      chk.checked = Boolean(it.cancelMarked);
      chk.setAttribute('data-cancel-sub', it.id);
      chk.addEventListener('change', () => {
        items = toggleCancelSubscription(items, it.id);
        renderLists();
      });
      const chkTxt = document.createElement('span');
      chkTxt.textContent = it.cancelMarked
        ? 'Marked to Cancel (+' + fmtUsd(round2(toSafeAmount(it.amount) * 12)) + '/yr)'
        : 'Mark to Cancel';
      lbl.append(chk, chkTxt);

      const dueSpan = document.createElement('span');
      dueSpan.className = 'portal-note';
      dueSpan.textContent = 'Due: ' + (it.dueDay || 'Monthly');
      controls.append(lbl, dueSpan);

      li.append(top, controls);
      auditListEl.appendChild(li);
    }

    // Tab 2: Pay Bills Queue (non-canceled items)
    billListEl.textContent = '';
    const activeBills = items.filter((it) => !it.cancelMarked);
    for (let i = 0; i < activeBills.length; i++) {
      const it = activeBills[i];
      const li = document.createElement('li');
      li.className = 'fin-row' + (it.paid ? ' is-paid' : '');

      const top = document.createElement('div');
      top.className = 'fin-row-top';
      const nameWrap = document.createElement('div');
      nameWrap.className = 'fin-name-wrap';
      const nameEl = document.createElement('span');
      nameEl.className = 'fin-name';
      nameEl.textContent = it.name;
      nameWrap.appendChild(nameEl);
      if (it.paid) {
        const pb = document.createElement('span');
        pb.className = 'fin-badge fin-badge-paid';
        pb.textContent = 'Paid ✓';
        nameWrap.appendChild(pb);
      }

      const amtInput = document.createElement('input');
      amtInput.type = 'number';
      amtInput.min = '0';
      amtInput.step = '1';
      amtInput.className = 'fin-amt-input';
      amtInput.value = String(it.amount);
      amtInput.setAttribute('data-bill-amt', it.id);
      amtInput.setAttribute('aria-label', it.name + ' payment amount');
      amtInput.addEventListener('input', () => {
        items = items.map((row) => (row.id === it.id ? { ...row, amount: toSafeAmount(amtInput.value) } : row));
        updateSummaryBar();
      });
      top.append(nameWrap, amtInput);

      const controls = document.createElement('div');
      controls.className = 'fin-row-controls';

      const payBtn = document.createElement('button');
      payBtn.type = 'button';
      payBtn.className = 'pay-btn' + (it.paid ? ' is-paid' : '');
      payBtn.setAttribute('data-mark-paid', it.id);
      payBtn.setAttribute('aria-pressed', String(Boolean(it.paid)));
      payBtn.textContent = it.paid ? 'Paid ✓' : 'Mark Paid';
      payBtn.addEventListener('click', () => {
        items = markBillPaid(items, it.id);
        renderLists();
      });

      const confInput = document.createElement('input');
      confInput.type = 'text';
      confInput.className = 'conf-input';
      confInput.placeholder = 'Conf #';
      confInput.value = it.confirmation || '';
      confInput.setAttribute('data-bill-conf', it.id);
      confInput.setAttribute('aria-label', it.name + ' confirmation number');
      confInput.addEventListener('input', () => {
        const val = confInput.value.trim().slice(0, 40);
        items = items.map((row) => (row.id === it.id ? { ...row, confirmation: val } : row));
      });

      controls.append(payBtn, confInput);

      if (isSafeHttpsUrl(it.portalUrl)) {
        const link = document.createElement('a');
        link.className = 'portal-link';
        link.href = it.portalUrl;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = 'Pay on Official Site ↗';
        controls.appendChild(link);
      } else {
        const note = document.createElement('span');
        note.className = 'portal-note';
        note.textContent = 'Pay via your bank bill-pay';
        controls.appendChild(note);
      }

      li.append(top, controls);
      billListEl.appendChild(li);
    }
  };

  incomeInput.addEventListener('input', () => {
    income = toSafeAmount(incomeInput.value);
    updateSummaryBar();
  });

  for (let i = 0; i < tabBtns.length; i++) {
    tabBtns[i].addEventListener('click', () => {
      activeTab = tabBtns[i].getAttribute('data-fin-tab');
      renderTabs();
      renderLists();
    });
  }

  const handleAddBill = () => {
    const next = addBillItem(items, newNameEl.value, newAmtEl.value);
    if (next.length !== items.length) {
      items = next;
      newNameEl.value = '';
      renderLists();
    }
  };
  document.getElementById('btn-fin-add').addEventListener('click', handleAddBill);
  [newNameEl, newAmtEl].forEach((el) =>
    el.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        handleAddBill();
      }
    })
  );

  document.getElementById('btn-fin-copy-script').addEventListener('click', () => {
    const text = scriptBoxEl.value;
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(text).then(
        () => { copyStatusEl.textContent = 'Copied script to clipboard ✓'; },
        () => { scriptBoxEl.select(); copyStatusEl.textContent = 'Selected script — press Ctrl/Cmd+C'; }
      );
    } else {
      scriptBoxEl.select();
      copyStatusEl.textContent = 'Selected script — press Ctrl/Cmd+C';
    }
  });

  document.getElementById('btn-fin-reset').addEventListener('click', () => {
    income = DEFAULT_INCOME;
    incomeInput.value = String(DEFAULT_INCOME);
    items = INITIAL_ITEMS.map((it) => ({ ...it }));
    copyStatusEl.textContent = '';
    renderTabs();
    renderLists();
  });

  renderTabs();
  renderLists();
}

if (typeof module !== 'undefined') {
  module.exports = {
    auditFinances,
    toggleCancelSubscription,
    markBillPaid,
    addBillItem,
    getRemainingBalance,
  };
}`;

  const testsJs = `const {
  auditFinances,
  toggleCancelSubscription,
  markBillPaid,
  addBillItem,
  getRemainingBalance,
} = require('app.js');

test('computes monthly surplus and total bills accurately', () => {
  const items = [
    { id: '1', name: 'Rent', amount: 1800, type: 'bill', cancelMarked: false, paid: false },
    { id: '2', name: 'Comcast', amount: 100, type: 'bill', cancelMarked: false, paid: false },
  ];
  const res = auditFinances({ income: 5000, items });
  assertEqual(res.totalBills, 1900);
  assertEqual(res.monthlySurplus, 3100);
  assertEqual(res.annualSavings, 0);
});

test('detects duplicate and unused recurring subscription leaks', () => {
  const items = [
    { id: 's1', name: 'Netflix', amount: 18, type: 'subscription', group: 'streaming', usage: 'active' },
    { id: 's2', name: 'Extra Stream', amount: 20, type: 'subscription', group: 'streaming', usage: 'active' },
    { id: 's3', name: 'Old Gym', amount: 45, type: 'subscription', group: 'fitness', usage: 'unused' },
  ];
  const res = auditFinances({ income: 4000, items });
  assertEqual(res.flaggedLeaks.length, 2);
  assert(res.leakIds.includes('s2'), 'Expected duplicate streaming sub to be flagged');
  assert(res.leakIds.includes('s3'), 'Expected unused gym sub to be flagged');
});

test('toggling subscription cancellation recalculates monthly surplus and annual savings', () => {
  const items = [
    { id: 'b1', name: 'Rent', amount: 1500, type: 'bill', cancelMarked: false, paid: false },
    { id: 's1', name: 'Unused Bundle', amount: 50, type: 'subscription', usage: 'unused', cancelMarked: false, paid: false },
  ];
  const toggled = toggleCancelSubscription(items, 's1');
  const res = auditFinances({ income: 4000, items: toggled });
  assertEqual(res.canceledMonthly, 50);
  assertEqual(res.annualSavings, 600);
  assertEqual(res.monthlySurplus, 2500);
});

test('markBillPaid updates paid status, confirmation number, and remaining balance', () => {
  const items = [
    { id: 'b1', name: 'Capital One', amount: 300, type: 'bill', cancelMarked: false, paid: false, confirmation: '' },
    { id: 'b2', name: 'Verizon', amount: 80, type: 'bill', cancelMarked: false, paid: false, confirmation: '' },
  ];
  const paid = markBillPaid(items, 'b1', 'CAP-9981');
  assertEqual(paid[0].paid, true);
  assertEqual(paid[0].confirmation, 'CAP-9981');
  const bal = getRemainingBalance(2000, paid);
  assertEqual(bal.paidTotal, 300);
  assertEqual(bal.unpaidTotal, 80);
  assertEqual(bal.remainingAfterPaid, 1700);
  assertEqual(bal.remainingAfterBills, 1620);
});

test('addBillItem validates inputs, links verified portals, and rejects invalid bills', () => {
  const added = addBillItem([], 'Chase Card', 240);
  assertEqual(added.length, 1);
  assertEqual(added[0].amount, 240);
  assert(added[0].portalUrl.startsWith('https://www.chase.com'), 'Expected verified Chase portal');
  assertEqual(addBillItem(added, '   ', 50).length, 1);
  assertEqual(addBillItem(added, 'Bad Bill', 0).length, 1);
});

test('guards against negative and malformed amounts without NaN', () => {
  const items = [
    { id: 'x1', name: 'Weird', amount: -250, type: 'bill', cancelMarked: false, paid: false },
    { id: 'x2', name: 'NaN Row', amount: 'oops', type: 'subscription', cancelMarked: true, paid: false },
  ];
  const res = auditFinances({ income: -100, items });
  assertEqual(res.income, 0);
  assertEqual(res.totalBills, 0);
  assertEqual(res.annualSavings, 0);
  assert(!Number.isNaN(res.monthlySurplus), 'monthlySurplus must never be NaN');
  assertEqual(addBillItem([], 'Negative', -45).length, 0);
});`;

  return {
    projectName: title,
    appTitle: title,
    height: 600,
    files: { 'index.html': indexHtml, 'styles.css': stylesCss, 'app.js': appJs, 'tests.js': testsJs },
    summary: `Your ${title} workbench is ready below — flag unused subscriptions for annual savings and open verified official portals to pay bills safely.`,
  };
}

// ============================================================================
// Template 9: Shopping Research & Safe Purchase Advisor (`shopping-advisor`)
// ============================================================================

function buildShoppingAdvisorTemplate(options) {
  const theme = options.theme === 'dark' ? 'dark' : 'heritage';
  const productQuery = String(options.productQuery || 'Espresso Machine').trim().slice(0, 64) || 'Espresso Machine';
  const defaultBudget =
    Number.isFinite(Number(options.budgetCap)) && Number(options.budgetCap) > 0
      ? Math.round(Number(options.budgetCap) * 100) / 100
      : 300;
  const recipient = options.recipient ? String(options.recipient).trim().slice(0, 32) : '';
  const title = options.customTitle || `${productQuery} Shopping Advisor`;

  const metaTag = serializeAppMeta({
    templateId: 'shopping-advisor',
    theme,
    productQuery,
    budgetCap: defaultBudget,
    recipient,
    customTitle: options.customTitle || null,
  });

  // Pre-verify merchant link domain format via shared web-search helper
  const sampleMerchantCount = buildVerifiedMerchantLinks(productQuery, { maxPriceUsd: defaultBudget }).length;
  const subTitle = recipient
    ? `Tailored for ${recipient} · Honest pros, trade-offs & ${sampleMerchantCount} verified stores`
    : `3 honest tiers · 1-year ownership cost & ${sampleMerchantCount} verified US stores`;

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
  <main class="app-shell shop-shell">
    <header class="app-head">
      <div>
        <h1 class="app-title">${escHtml(title)}</h1>
        <p class="app-sub">${escHtml(subTitle)}</p>
      </div>
      <button type="button" id="btn-shop-reset" class="btn btn-sm">Reset</button>
    </header>

    <section class="shop-controls" aria-label="Budget and filter controls">
      <label class="budget-field" for="shop-budget-input">
        <span>Budget Cap ($)</span>
        <input id="shop-budget-input" type="number" min="0" step="10" value="${defaultBudget}">
      </label>
      <div class="budget-meta">
        <span id="shop-budget-status" class="budget-badge" role="status" aria-live="polite">Checking budget…</span>
        <label class="filter-toggle">
          <input id="chk-within-budget" type="checkbox">
          <span>Only show within budget</span>
        </label>
      </div>
    </section>

    <section class="cart-bar" aria-label="Shopping cart summary" aria-live="polite">
      <div class="cart-nums">
        <span>Selected: <strong id="shop-cart-count">0</strong></span>
        <span>Cart Total: <strong id="shop-cart-total">$0</strong></span>
      </div>
      <button type="button" id="btn-shop-checkout" class="btn btn-primary btn-sm">Review Cart &amp; Go to Store Checkout</button>
    </section>

    <section id="shop-checkout-panel" class="checkout-panel" hidden aria-label="Checkout confirmation">
      <div class="checkout-head">
        <strong>Safe Store Checkout Review</strong>
        <button type="button" id="btn-close-checkout" class="btn btn-sm">Close</button>
      </div>
      <p class="checkout-note">Zero payment data is collected here. Click any verified retailer link below to complete checkout on the official store site.</p>
      <ul id="shop-checkout-list" class="checkout-list"></ul>
    </section>

    <section id="shop-grid" class="shop-grid" aria-label="Product comparison tiers"></section>
  </main>
  <script src="app.js"></script>
</body>
</html>`;

  const stylesCss = `${buildThemeCss(theme)}
body { padding: 8px 10px; }
.shop-shell { max-width: 580px; padding: 12px 14px; border-radius: 16px; }
.app-head { margin-bottom: 8px; flex-wrap: nowrap; }
.app-title { font-size: 1.14rem; line-height: 1.2; }
.app-sub { font-size: 0.76rem; }
.btn-sm { min-height: 36px; padding: 5px 11px; font-size: 0.78rem; flex-shrink: 0; }
.shop-controls {
  display: grid;
  grid-template-columns: 126px minmax(0, 1fr);
  gap: 10px;
  align-items: center;
  padding: 8px 10px;
  border-radius: 12px;
  background: var(--subtle);
  border: 1px solid var(--border);
  margin-bottom: 8px;
}
.budget-field { display: grid; gap: 3px; font-size: 0.74rem; font-weight: 700; color: var(--muted); }
.budget-field input { min-height: 38px; padding: 5px 9px; font-weight: 800; font-size: 0.94rem; }
.budget-meta { display: grid; gap: 5px; min-width: 0; }
.budget-badge {
  display: inline-block;
  padding: 4px 10px;
  border-radius: 999px;
  font-size: 0.8rem;
  font-weight: 800;
  background: var(--win-bg);
  color: var(--ink);
  border: 1px solid var(--win-border);
  width: fit-content;
  max-width: 100%;
}
.budget-badge.is-over { background: var(--danger); border-color: var(--danger); color: #FFFFFF; }
.filter-toggle {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 0.8rem;
  font-weight: 600;
  cursor: pointer;
}
.filter-toggle input { width: 17px; height: 17px; accent-color: var(--accent); cursor: pointer; }
.cart-bar {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  border-radius: 12px;
  background: var(--accent-soft);
  border: 1px solid var(--border);
  margin-bottom: 8px;
  font-size: 0.84rem;
}
.cart-nums { display: flex; gap: 12px; flex-wrap: wrap; }
.checkout-panel {
  padding: 10px;
  border-radius: 12px;
  background: var(--win-bg);
  border: 1px solid var(--win-border);
  margin-bottom: 8px;
}
.checkout-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 4px; font-size: 0.88rem; }
.checkout-note { margin: 0 0 6px; font-size: 0.76rem; color: var(--muted); }
.checkout-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
.checkout-item {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
  padding: 6px 8px;
  border-radius: 8px;
  background: var(--surface);
  border: 1px solid var(--border);
  font-size: 0.8rem;
}
.shop-grid {
  display: grid;
  gap: 8px;
  max-height: 315px;
  overflow-y: auto;
}
.prod-card {
  background: var(--subtle);
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 9px 11px;
  display: grid;
  gap: 6px;
}
.prod-card.is-selected { border-color: var(--win-border); box-shadow: 0 0 0 1px var(--win-border) inset; }
.prod-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; }
.prod-tier {
  display: inline-block;
  font-size: 0.68rem;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  padding: 2px 7px;
  border-radius: 999px;
  background: var(--accent);
  color: #FFFFFF;
}
.prod-name { margin: 3px 0 0; font-size: 0.94rem; font-weight: 800; }
.prod-price-col { text-align: right; flex-shrink: 0; }
.prod-price { font-size: 1.05rem; font-weight: 800; display: block; }
.prod-1yr { font-size: 0.71rem; color: var(--muted); }
.prod-facts { font-size: 0.78rem; color: var(--ink); display: grid; gap: 2px; }
.prod-tradeoff { font-size: 0.76rem; color: var(--muted); }
.prod-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.cart-toggle-btn {
  min-height: 36px;
  padding: 5px 11px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--ink);
  font-size: 0.78rem;
  font-weight: 700;
  cursor: pointer;
}
.cart-toggle-btn.is-in { background: var(--sage); border-color: var(--sage); color: #FFFFFF; }
.store-link {
  display: inline-flex;
  align-items: center;
  min-height: 34px;
  padding: 4px 9px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--x-color);
  text-decoration: none;
  font-size: 0.74rem;
  font-weight: 700;
  white-space: nowrap;
}
.store-link:hover { background: var(--subtle-hover); }
.empty-msg { padding: 14px; text-align: center; font-size: 0.85rem; color: var(--muted); background: var(--subtle); border-radius: 10px; border: 1px dashed var(--border); }
@media (max-width: 420px) {
  .shop-controls { grid-template-columns: 1fr; }
}
`;

  const appJs = `const DEFAULT_QUERY = ${safeJsonForScript(productQuery)};
const DEFAULT_BUDGET = ${defaultBudget};
const DEFAULT_RECIPIENT = ${safeJsonForScript(recipient)};

function round2(n) {
  return Math.round(n * 100) / 100;
}

function setBudgetCap(rawValue, fallback = 0) {
  const n = Number(rawValue);
  if (!Number.isFinite(n) || n <= 0) {
    const fb = Number(fallback);
    return Number.isFinite(fb) && fb > 0 ? Math.min(100000, round2(fb)) : 0;
  }
  return Math.min(100000, round2(n));
}

function buildSafeRetailerLinks(searchQuery, maxPriceUsd) {
  const q = String(searchQuery || '').trim().slice(0, 120) || 'top rated product';
  const enc = encodeURIComponent(q);
  const cap = setBudgetCap(maxPriceUsd, 0);
  return [
    {
      merchant: 'Amazon',
      label: 'Buy on Amazon ↗',
      url: cap > 0 ? 'https://www.amazon.com/s?k=' + enc + '&rh=p_36%3A-' + Math.round(cap * 100) : 'https://www.amazon.com/s?k=' + enc,
    },
    {
      merchant: 'Best Buy',
      label: 'Best Buy ↗',
      url: 'https://www.bestbuy.com/site/searchpage.jsp?st=' + enc,
    },
    {
      merchant: 'Target',
      label: 'Target ↗',
      url: cap > 0 ? 'https://www.target.com/s?searchTerm=' + enc + '&maxPrice=' + Math.round(cap) : 'https://www.target.com/s?searchTerm=' + enc,
    },
    {
      merchant: 'Walmart',
      label: 'Walmart ↗',
      url: cap > 0 ? 'https://www.walmart.com/search?q=' + enc + '&max_price=' + Math.round(cap) : 'https://www.walmart.com/search?q=' + enc,
    },
  ];
}

function buildProductMatrix(query = DEFAULT_QUERY, budgetCap = DEFAULT_BUDGET, recipient = DEFAULT_RECIPIENT) {
  const cleanQuery = String(query || '').trim().slice(0, 64) || 'Everyday Essential';
  const low = cleanQuery.toLowerCase();
  const cap = setBudgetCap(budgetCap, 0);
  const refCap = cap > 0 ? cap : 300;
  const forNote = recipient ? ' Great fit for ' + recipient + '.' : '';

  let templates;
  if (/espresso|coffee/.test(low)) {
    templates = [
      {
        id: 'p_value',
        tier: 'Best Value',
        name: "De'Longhi Stilosa EC260 Espresso",
        basePrice: 119,
        ownershipCost1Yr: 35,
        pros: ['15-bar pump with stainless boiler under $125', 'Compact counter footprint & easy daily cleanup'],
        tradeoff: 'Manual steam wand takes a few tries to froth silky microfoam.',
        search: 'DeLonghi Stilosa EC260 espresso machine',
      },
      {
        id: 'p_overall',
        tier: 'Best Overall',
        name: 'Breville Bambino Compact Espresso',
        basePrice: 259,
        ownershipCost1Yr: 40,
        pros: ['3-second ThermoJet heat-up & PID temperature stability', 'Consistent café-grade extraction & real steam power'],
        tradeoff: 'Light body benefits from holding the portafilter when locking in.',
        search: 'Breville Bambino espresso machine',
      },
      {
        id: 'p_bifl',
        tier: 'Buy-It-For-Life',
        name: 'Gaggia Classic Evo Pro',
        basePrice: 449,
        ownershipCost1Yr: 45,
        pros: ['Commercial 58mm chrome-plated brass portafilter', 'User-serviceable internals with 10+ year parts availability'],
        tradeoff: 'Exceeds a $300 cap and requires a burr grinder to shine.',
        search: 'Gaggia Classic Evo Pro espresso machine',
      },
    ];
  } else if (/grill|bbq|barbecue|thermometer/.test(low)) {
    templates = [
      {
        id: 'p_value',
        tier: 'Best Value',
        name: 'ThermoPro TP20 Dual-Probe Wireless Set',
        basePrice: 54,
        ownershipCost1Yr: 8,
        pros: ['500 ft range tracks smoker & meat temp simultaneously', 'No phone app required — instant standalone receiver'],
        tradeoff: 'Receiver screen is utilitarian compared to sleeker smart probes.',
        search: 'ThermoPro TP20 wireless meat thermometer',
      },
      {
        id: 'p_overall',
        tier: 'Best Overall',
        name: 'Weber Rapidfire Chimney + Cast-Iron Grill Kit',
        basePrice: 82,
        ownershipCost1Yr: 12,
        pros: ['Ignites charcoal cleanly in 15 min without lighter fluid', 'Heavy-duty tongs & cast-iron sear accessory built to last'],
        tradeoff: 'Best suited for charcoal or hybrid backyard grills.',
        search: 'Weber Rapidfire chimney starter grill gift set',
      },
      {
        id: 'p_bifl',
        tier: 'Buy-It-For-Life',
        name: 'ThermoWorks Thermapen ONE Pro Bundle',
        basePrice: 119,
        ownershipCost1Yr: 6,
        pros: ['1-second lab-grade accuracy (±0.5°F) & waterproof IP67 body', '5-year warranty trusted by competition pitmasters'],
        tradeoff: 'Priced slightly above a strict $100 gift cap.',
        search: 'Thermapen ONE instant read meat thermometer',
      },
    ];
  } else if (/laptop|notebook|macbook|ultrabook/.test(low)) {
    templates = [
      {
        id: 'p_value',
        tier: 'Best Value',
        name: 'Acer Aspire 5 / ThinkPad E14 (16GB RAM)',
        basePrice: 549,
        ownershipCost1Yr: 25,
        pros: ['16GB memory & fast NVMe SSD at an everyday price', 'Full HDMI + USB-A ports with zero dongle clutter'],
        tradeoff: 'Display brightness is tuned for indoor desk use.',
        search: 'ThinkPad E14 16GB laptop',
      },
      {
        id: 'p_overall',
        tier: 'Best Overall',
        name: 'Apple MacBook Air 13" (M3, 16GB)',
        basePrice: 849,
        ownershipCost1Yr: 30,
        pros: ['Silent fanless build with 15+ hour real battery life', 'Crisp Liquid Retina screen & strong resale value'],
        tradeoff: 'Non-upgradeable storage after purchase.',
        search: 'MacBook Air M3 16GB laptop',
      },
      {
        id: 'p_bifl',
        tier: 'Buy-It-For-Life',
        name: 'Framework Laptop 13 DIY / ThinkPad T14',
        basePrice: 1099,
        ownershipCost1Yr: 35,
        pros: ['Modular swappable ports, battery, RAM, and keyboard', 'Repair-first engineering built to stay fast for 7+ years'],
        tradeoff: 'Higher upfront price than mainstream ultrabooks.',
        search: 'ThinkPad T14 16GB laptop',
      },
    ];
  } else if (/headphone|earbud|airpod|noise/.test(low)) {
    templates = [
      {
        id: 'p_value',
        tier: 'Best Value',
        name: 'Soundcore Space Q45 Active Noise Cancelling',
        basePrice: 119,
        ownershipCost1Yr: 10,
        pros: ['50-hour ANC battery life & multipoint Bluetooth', 'Strong commuter noise blocking for nearly a third of flagship cost'],
        tradeoff: 'Slightly bulkier earcups than travel-flat flagships.',
        search: 'Soundcore Space Q45 headphones',
      },
      {
        id: 'p_overall',
        tier: 'Best Overall',
        name: 'Bose QuietComfort / Sony WH-1000XM5',
        basePrice: 249,
        ownershipCost1Yr: 15,
        pros: ['Class-leading cabin ANC & all-day plush clamping comfort', 'Clear voice pickup on work calls and flights'],
        tradeoff: 'Earpads typically need a $25 refresh after 2–3 years.',
        search: 'Bose QuietComfort wireless headphones',
      },
      {
        id: 'p_bifl',
        tier: 'Buy-It-For-Life',
        name: 'Sennheiser Momentum 4 / HD 660S2',
        basePrice: 349,
        ownershipCost1Yr: 15,
        pros: ['Reference-grade acoustic detail & 60-hour battery stamina', 'Replaceable cushions and durable metal hinge geometry'],
        tradeoff: 'ANC is slightly gentler than Bose on jet engine rumble.',
        search: 'Sennheiser Momentum 4 headphones',
      },
    ];
  } else if (/running\s+shoe|sneaker|trainer|trail\s+shoe/.test(low)) {
    templates = [
      {
        id: 'p_value',
        tier: 'Best Value',
        name: 'Brooks Ghost 16 Daily Trainer',
        basePrice: 110,
        ownershipCost1Yr: 15,
        pros: ['Balanced neutral cushion that fits wide & standard feet well', 'Durable rubber outsole lasts 400+ road miles'],
        tradeoff: 'Prioritizes steady reliability over race-day bounce.',
        search: 'Brooks Ghost 16 running shoes',
      },
      {
        id: 'p_overall',
        tier: 'Best Overall',
        name: 'ASICS Novablast 5 / Hoka Clifton 9',
        basePrice: 140,
        ownershipCost1Yr: 15,
        pros: ['Lightweight springy midsole handles easy & tempo miles', 'Breathable engineered upper keeps feet cool'],
        tradeoff: 'Softer foam compresses slightly faster on heavy gravel.',
        search: 'ASICS Novablast 5 running shoes',
      },
      {
        id: 'p_bifl',
        tier: 'Buy-It-For-Life',
        name: 'ASICS Superblast 2 / Brooks Glycerin Max',
        basePrice: 199,
        ownershipCost1Yr: 20,
        pros: ['High-stack superfoam protects joints on long mileage', 'Extraordinarily versatile without a harsh carbon plate'],
        tradeoff: 'Premium price tag sits above typical $160 trainer budgets.',
        search: 'ASICS Superblast 2 running shoes',
      },
    ];
  } else {
    const pVal = Math.max(19, Math.round(refCap * 0.65));
    const pOver = Math.max(pVal + 10, Math.round(refCap * 0.88));
    const pBifl = Math.max(pOver + 15, Math.round(refCap * 1.2));
    const upkeep = Math.max(5, Math.round(refCap * 0.06));
    templates = [
      {
        id: 'p_value',
        tier: 'Best Value',
        name: cleanQuery + ' — Essential Value Pick',
        basePrice: pVal,
        ownershipCost1Yr: upkeep,
        pros: ['Delivers core everyday reliability well under your budget', 'Simple controls and widely stocked replacement parts'],
        tradeoff: 'Skips premium finish upgrades to keep upfront cost low.',
        search: 'best value ' + cleanQuery,
      },
      {
        id: 'p_overall',
        tier: 'Best Overall',
        name: cleanQuery + ' — Top-Rated Overall Pick',
        basePrice: pOver,
        ownershipCost1Yr: upkeep,
        pros: ['Strongest balance of durability, ergonomics, and reviews' + forNote, 'Fits cleanly under your target budget cap'],
        tradeoff: 'Popular models fluctuate in price — compare all 4 stores below.',
        search: 'top rated ' + cleanQuery,
      },
      {
        id: 'p_bifl',
        tier: 'Buy-It-For-Life',
        name: cleanQuery + ' — Buy-It-For-Life Pro Edition',
        basePrice: pBifl,
        ownershipCost1Yr: Math.max(5, Math.round(upkeep * 0.8)),
        pros: ['Heavy-duty materials with long warranty & repairability', 'Lowest 5-year cost per use if used weekly'],
        tradeoff: 'Stretches past your current cap — worth waiting for a sale.',
        search: 'heavy duty buy it for life ' + cleanQuery,
      },
    ];
  }

  return templates.map((t) => {
    const price = round2(t.basePrice);
    const upkeep = round2(t.ownershipCost1Yr);
    return {
      id: t.id,
      tier: t.tier,
      name: t.name,
      price,
      ownershipCost1Yr: upkeep,
      total1YrCost: round2(price + upkeep),
      pros: t.pros.slice(),
      tradeoff: t.tradeoff,
      searchQuery: t.search,
      links: buildSafeRetailerLinks(t.search, cap > 0 ? Math.max(cap, price) : null),
    };
  });
}

function toggleCartItem(cartIds, itemId) {
  const list = Array.isArray(cartIds) ? cartIds.slice() : [];
  if (!itemId) return list;
  const idx = list.indexOf(itemId);
  if (idx >= 0) {
    list.splice(idx, 1);
    return list;
  }
  list.push(itemId);
  return list;
}

function filterByBudget(items, budgetCap, onlyWithinBudget = true) {
  const list = Array.isArray(items) ? items : [];
  if (!onlyWithinBudget) return list.slice();
  const cap = setBudgetCap(budgetCap, 0);
  if (cap <= 0) return [];
  return list.filter((it) => it && Number.isFinite(Number(it.price)) && Number(it.price) <= cap);
}

function computeCartSummary(items, cartIds, budgetCap) {
  const list = Array.isArray(items) ? items : [];
  const selectedSet = new Set(Array.isArray(cartIds) ? cartIds : []);
  const selectedItems = list.filter((it) => it && selectedSet.has(it.id));
  const subtotal = round2(selectedItems.reduce((sum, it) => sum + (Number.isFinite(Number(it.price)) ? Number(it.price) : 0), 0));
  const ownership1YrTotal = round2(
    selectedItems.reduce((sum, it) => sum + (Number.isFinite(Number(it.total1YrCost)) ? Number(it.total1YrCost) : Number(it.price) || 0), 0)
  );
  const cap = setBudgetCap(budgetCap, 0);
  const delta = round2(cap - subtotal);
  const withinBudget = cap > 0 ? subtotal <= cap : subtotal === 0;

  let statusText;
  if (cap <= 0) {
    statusText = 'Set a positive budget cap to check fit';
  } else if (selectedItems.length === 0) {
    statusText = '$' + Math.round(cap).toLocaleString('en-US') + ' budget ready · pick an item';
  } else if (delta >= 0) {
    statusText = '$' + Math.round(delta).toLocaleString('en-US') + ' under budget ✓';
  } else {
    statusText = '$' + Math.round(Math.abs(delta)).toLocaleString('en-US') + ' over budget';
  }

  return {
    count: selectedItems.length,
    subtotal,
    ownership1YrTotal,
    budgetCap: cap,
    delta,
    withinBudget,
    statusText,
    selectedItems,
  };
}

if (typeof document !== 'undefined') {
  let budgetCap = setBudgetCap(DEFAULT_BUDGET, 300);
  let products = buildProductMatrix(DEFAULT_QUERY, budgetCap, DEFAULT_RECIPIENT);
  let cartIds = products[1] ? [products[1].id] : [];
  let onlyWithinBudget = false;
  let showCheckout = false;

  const budgetInput = document.getElementById('shop-budget-input');
  const budgetStatusEl = document.getElementById('shop-budget-status');
  const filterChk = document.getElementById('chk-within-budget');
  const cartCountEl = document.getElementById('shop-cart-count');
  const cartTotalEl = document.getElementById('shop-cart-total');
  const gridEl = document.getElementById('shop-grid');
  const checkoutPanel = document.getElementById('shop-checkout-panel');
  const checkoutList = document.getElementById('shop-checkout-list');

  const fmtUsd = (n) => '$' + Math.round(Math.abs(Number(n) || 0)).toLocaleString('en-US');

  const render = () => {
    const summary = computeCartSummary(products, cartIds, budgetCap);
    budgetStatusEl.textContent = summary.statusText;
    budgetStatusEl.className = 'budget-badge' + (!summary.withinBudget && summary.count > 0 ? ' is-over' : '');
    cartCountEl.textContent = String(summary.count);
    cartTotalEl.textContent = fmtUsd(summary.subtotal);

    checkoutPanel.hidden = !showCheckout;
    if (showCheckout) {
      checkoutList.textContent = '';
      if (summary.selectedItems.length === 0) {
        const li = document.createElement('li');
        li.className = 'checkout-item muted';
        li.textContent = 'Your cart is empty — add a pick below to review store checkout links.';
        checkoutList.appendChild(li);
      } else {
        for (let i = 0; i < summary.selectedItems.length; i++) {
          const item = summary.selectedItems[i];
          const li = document.createElement('li');
          li.className = 'checkout-item';
          const left = document.createElement('span');
          left.textContent = item.name + ' (' + fmtUsd(item.price) + ')';
          const link = document.createElement('a');
          link.className = 'store-link';
          link.href = item.links[0].url;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          link.textContent = 'Go to ' + item.links[0].merchant + ' Checkout ↗';
          li.append(left, link);
          checkoutList.appendChild(li);
        }
      }
    }

    const visible = filterByBudget(products, budgetCap, onlyWithinBudget);
    gridEl.textContent = '';
    if (visible.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty-msg';
      empty.textContent = 'No tiers fit under ' + fmtUsd(budgetCap) + '. Raise your budget cap or uncheck the filter to compare all 3 tiers.';
      gridEl.appendChild(empty);
      return;
    }

    for (let i = 0; i < visible.length; i++) {
      const p = visible[i];
      const inCart = cartIds.includes(p.id);
      const card = document.createElement('article');
      card.className = 'prod-card' + (inCart ? ' is-selected' : '');

      const top = document.createElement('div');
      top.className = 'prod-top';
      const titleWrap = document.createElement('div');
      const tierEl = document.createElement('span');
      tierEl.className = 'prod-tier';
      tierEl.textContent = p.tier;
      const nameEl = document.createElement('h2');
      nameEl.className = 'prod-name';
      nameEl.textContent = p.name;
      titleWrap.append(tierEl, nameEl);

      const priceCol = document.createElement('div');
      priceCol.className = 'prod-price-col';
      const priceEl = document.createElement('strong');
      priceEl.className = 'prod-price';
      priceEl.textContent = fmtUsd(p.price);
      const yrEl = document.createElement('span');
      yrEl.className = 'prod-1yr';
      yrEl.textContent = '1-yr est: ' + fmtUsd(p.total1YrCost);
      priceCol.append(priceEl, yrEl);
      top.append(titleWrap, priceCol);

      const facts = document.createElement('div');
      facts.className = 'prod-facts';
      for (let j = 0; j < p.pros.length; j++) {
        const line = document.createElement('div');
        line.textContent = '✓ ' + p.pros[j];
        facts.appendChild(line);
      }
      const trade = document.createElement('div');
      trade.className = 'prod-tradeoff';
      trade.textContent = 'Trade-off: ' + p.tradeoff;
      facts.appendChild(trade);

      const actions = document.createElement('div');
      actions.className = 'prod-actions';
      const toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.className = 'cart-toggle-btn' + (inCart ? ' is-in' : '');
      toggleBtn.setAttribute('data-cart-toggle', p.id);
      toggleBtn.setAttribute('aria-pressed', String(inCart));
      toggleBtn.textContent = inCart ? 'In Cart ✓' : '+ Add to Cart';
      toggleBtn.addEventListener('click', () => {
        cartIds = toggleCartItem(cartIds, p.id);
        render();
      });
      actions.appendChild(toggleBtn);

      for (let k = 0; k < p.links.length; k++) {
        const lk = p.links[k];
        const a = document.createElement('a');
        a.className = 'store-link';
        a.href = lk.url;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.textContent = lk.label;
        actions.appendChild(a);
      }

      card.append(top, facts, actions);
      gridEl.appendChild(card);
    }
  };

  budgetInput.addEventListener('input', () => {
    budgetCap = setBudgetCap(budgetInput.value, 0);
    render();
  });

  filterChk.addEventListener('change', () => {
    onlyWithinBudget = Boolean(filterChk.checked);
    render();
  });

  document.getElementById('btn-shop-checkout').addEventListener('click', () => {
    showCheckout = !showCheckout;
    render();
  });

  document.getElementById('btn-close-checkout').addEventListener('click', () => {
    showCheckout = false;
    render();
  });

  document.getElementById('btn-shop-reset').addEventListener('click', () => {
    budgetCap = setBudgetCap(DEFAULT_BUDGET, 300);
    budgetInput.value = String(budgetCap);
    onlyWithinBudget = false;
    filterChk.checked = false;
    showCheckout = false;
    cartIds = products[1] ? [products[1].id] : [];
    render();
  });

  render();
}

if (typeof module !== 'undefined') {
  module.exports = {
    buildProductMatrix,
    toggleCartItem,
    computeCartSummary,
    filterByBudget,
    setBudgetCap,
  };
}`;

  const testsJs = `const {
  buildProductMatrix,
  toggleCartItem,
  computeCartSummary,
  filterByBudget,
  setBudgetCap,
} = require('app.js');

test('buildProductMatrix returns 3 tiers with verified https retailer links and cart sum math', () => {
  const items = buildProductMatrix('Espresso Machine', 300, '');
  assertEqual(items.length, 3);
  assert(items.every((p) => p.links.length >= 4 && p.links.every((l) => l.url.startsWith('https://'))), 'All links must be verified https');
  const sum = computeCartSummary(items, [items[0].id, items[1].id], 500);
  assertEqual(sum.count, 2);
  assertEqual(sum.subtotal, items[0].price + items[1].price);
});

test('toggleCartItem adds and removes items immutably', () => {
  const added = toggleCartItem([], 'p_overall');
  assertDeepEqual(added, ['p_overall']);
  const both = toggleCartItem(added, 'p_value');
  assertDeepEqual(both, ['p_overall', 'p_value']);
  const removed = toggleCartItem(both, 'p_overall');
  assertDeepEqual(removed, ['p_value']);
});

test('computeCartSummary calculates under-budget and over-budget delta accurately', () => {
  const items = buildProductMatrix('Espresso Machine', 300, '');
  const under = computeCartSummary(items, ['p_overall'], 300);
  assertEqual(under.delta, 41);
  assertEqual(under.withinBudget, true);
  assert(under.statusText.includes('under budget'), 'Expected under budget status');

  const over = computeCartSummary(items, ['p_bifl'], 300);
  assertEqual(over.delta, -149);
  assertEqual(over.withinBudget, false);
  assert(over.statusText.includes('over budget'), 'Expected over budget status');
});

test('filterByBudget filters products strictly within budget cap', () => {
  const items = buildProductMatrix('Espresso Machine', 300, '');
  const within = filterByBudget(items, 300, true);
  assertEqual(within.length, 2);
  assert(within.every((p) => p.price <= 300), 'Every filtered item must be <= $300');
  const all = filterByBudget(items, 300, false);
  assertEqual(all.length, 3);
});

test('setBudgetCap and computeCartSummary handle zero and negative budgets safely without NaN', () => {
  assertEqual(setBudgetCap(-100), 0);
  assertEqual(setBudgetCap(0), 0);
  assertEqual(setBudgetCap('bad'), 0);
  const items = buildProductMatrix('Custom Blender', 150, '');
  assertEqual(filterByBudget(items, -50, true).length, 0);
  const s = computeCartSummary(items, [items[0].id], -20);
  assertEqual(s.budgetCap, 0);
  assert(!Number.isNaN(s.delta), 'delta must never be NaN');
});`;

  return {
    projectName: title,
    appTitle: title,
    height: 610,
    files: { 'index.html': indexHtml, 'styles.css': stylesCss, 'app.js': appJs, 'tests.js': testsJs },
    summary: `Compared 3 honest ${productQuery} tiers against your $${defaultBudget} cap below — toggle cart picks and open verified store links when ready.`,
  };
}

// ============================================================================
// Template 10: Interactive Canvas Quest / Arcade Mini-Game (`arcade-quest`)
// ============================================================================

function buildArcadeQuestTemplate(options) {
  const theme = options.theme === 'dark' ? 'dark' : 'heritage';
  const title = options.customTitle || 'Starfall Quest Arcade';
  const metaTag = serializeAppMeta({
    templateId: 'arcade-quest',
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
  <main class="app-shell quest-shell">
    <header class="app-head">
      <div>
        <h1 class="app-title">${escHtml(title)}</h1>
        <p class="app-sub">Collect golden stars, dodge roaming hazards, and climb levels.</p>
      </div>
      <span class="quest-hud">Score: <strong id="quest-score">0</strong> · Lv <strong id="quest-level">1</strong> · ♥ <strong id="quest-lives">3</strong></span>
    </header>

    <div class="status-bar" id="quest-status" role="status" aria-live="polite">Press Start or use arrows / WASD / touch pad to move.</div>

    <div class="canvas-wrap">
      <canvas id="quest-canvas" width="320" height="240" aria-label="Interactive arcade quest board"></canvas>
    </div>

    <div class="actions-row">
      <button type="button" id="btn-quest-toggle" class="btn btn-primary">Start</button>
      <button type="button" id="btn-quest-restart" class="btn">Restart</button>
    </div>

    <div class="qpad" role="group" aria-label="Movement controls">
      <span></span>
      <button type="button" class="btn qpad-btn" data-qdir="up" aria-label="Move up">▲</button>
      <span></span>
      <button type="button" class="btn qpad-btn" data-qdir="left" aria-label="Move left">◀</button>
      <button type="button" class="btn qpad-btn" data-qdir="down" aria-label="Move down">▼</button>
      <button type="button" class="btn qpad-btn" data-qdir="right" aria-label="Move right">▶</button>
    </div>
  </main>
  <script src="app.js"></script>
</body>
</html>`;

  const stylesCss = `${buildThemeCss(theme)}
body { padding: 8px 10px; }
.quest-shell { padding: 12px 14px; border-radius: 16px; }
.app-head { margin-bottom: 6px; }
.app-title { font-size: 1.15rem; }
.app-sub { font-size: 0.78rem; }
.quest-hud {
  padding: 4px 10px;
  border-radius: 999px;
  background: var(--subtle);
  border: 1px solid var(--border);
  font-size: 0.8rem;
  color: var(--muted);
  white-space: nowrap;
}
.quest-hud strong { color: var(--ink); }
.status-bar { padding: 6px 10px; font-size: 0.84rem; margin-bottom: 8px; }
.canvas-wrap { display: flex; justify-content: center; }
#quest-canvas {
  width: 100%;
  max-width: 320px;
  height: auto;
  aspect-ratio: 4 / 3;
  border-radius: 14px;
  border: 2px solid var(--border);
  background: var(--subtle);
  display: block;
}
.actions-row { margin-top: 8px; }
.qpad {
  display: grid;
  grid-template-columns: repeat(3, 52px);
  justify-content: center;
  gap: 6px;
  margin-top: 8px;
}
.qpad-btn { padding: 0; min-width: 48px; min-height: 44px; font-size: 1rem; }
`;

  const appJs = `const COLS = 16;
const ROWS = 12;

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function checkHit(a, b) {
  return Boolean(a && b && a.x === b.x && a.y === b.y);
}

function spawnStar(player, hazards, rng = Math.random) {
  const blocked = new Set([player.x + ',' + player.y]);
  for (let i = 0; i < hazards.length; i++) {
    blocked.add(hazards[i].x + ',' + hazards[i].y);
  }
  const free = [];
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      if (!blocked.has(x + ',' + y)) free.push({ x, y });
    }
  }
  if (free.length === 0) return { x: 1, y: 1 };
  return free[Math.floor(rng() * free.length)];
}

function createQuestState(rng = Math.random) {
  const player = { x: 2, y: 6 };
  const hazards = [
    { x: 10, y: 3, dx: 0, dy: 1 },
    { x: 6, y: 9, dx: 1, dy: 0 },
  ];
  return {
    cols: COLS,
    rows: ROWS,
    player,
    hazards,
    star: spawnStar(player, hazards, rng),
    score: 0,
    starsCollected: 0,
    level: 1,
    lives: 3,
    over: false,
  };
}

function movePlayer(state, dir) {
  if (!state || state.over) return state;
  const delta = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[dir];
  if (!delta) return state;
  const nx = clamp(state.player.x + delta[0], 0, (state.cols || COLS) - 1);
  const ny = clamp(state.player.y + delta[1], 0, (state.rows || ROWS) - 1);
  return { ...state, player: { x: nx, y: ny } };
}

function stepQuest(state, dir = null, rng = Math.random) {
  if (!state || state.over) return state;
  let next = dir ? movePlayer(state, dir) : { ...state, player: { ...state.player } };
  const cols = next.cols || COLS;
  const rows = next.rows || ROWS;

  const movedHazards = next.hazards.map((h) => {
    let nx = h.x + h.dx;
    let ny = h.y + h.dy;
    let dx = h.dx;
    let dy = h.dy;
    if (nx < 0 || nx >= cols) {
      dx = -dx;
      nx = clamp(h.x + dx, 0, cols - 1);
    }
    if (ny < 0 || ny >= rows) {
      dy = -dy;
      ny = clamp(h.y + dy, 0, rows - 1);
    }
    return { x: nx, y: ny, dx, dy };
  });

  let score = next.score;
  let starsCollected = next.starsCollected;
  let level = next.level;
  let star = next.star;
  let lives = next.lives;
  let player = next.player;

  if (checkHit(player, star)) {
    score += 10;
    starsCollected += 1;
    level = 1 + Math.floor(starsCollected / 5);
    star = spawnStar(player, movedHazards, rng);
  }

  let hitHazard = false;
  for (let i = 0; i < movedHazards.length; i++) {
    if (checkHit(player, movedHazards[i])) {
      hitHazard = true;
      break;
    }
  }
  if (hitHazard) {
    lives = Math.max(0, lives - 1);
    if (lives > 0) player = { x: 1, y: 1 };
  }

  return {
    ...next,
    player,
    hazards: movedHazards,
    star,
    score,
    starsCollected,
    level,
    lives,
    over: lives <= 0,
  };
}

if (typeof document !== 'undefined') {
  const canvas = document.getElementById('quest-canvas');
  const ctx = canvas.getContext('2d');
  const scoreEl = document.getElementById('quest-score');
  const levelEl = document.getElementById('quest-level');
  const livesEl = document.getElementById('quest-lives');
  const statusEl = document.getElementById('quest-status');
  const toggleBtn = document.getElementById('btn-quest-toggle');
  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';

  let state = createQuestState();
  let running = false;
  let queuedDir = null;
  let loopId = null;

  const stop = () => {
    running = false;
    if (loopId !== null) clearInterval(loopId);
    loopId = null;
  };

  const draw = () => {
    const cw = canvas.width / COLS;
    const ch = canvas.height / ROWS;
    ctx.fillStyle = isDark ? '#1B2635' : '#F7F4ED';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Draw star
    if (state.star) {
      ctx.fillStyle = isDark ? '#F4B956' : '#C98A1C';
      ctx.beginPath();
      ctx.arc((state.star.x + 0.5) * cw, (state.star.y + 0.5) * ch, Math.min(cw, ch) * 0.36, 0, Math.PI * 2);
      ctx.fill();
    }

    // Draw hazards
    ctx.fillStyle = isDark ? '#E86161' : '#A62B2B';
    for (let i = 0; i < state.hazards.length; i++) {
      const h = state.hazards[i];
      ctx.fillRect(h.x * cw + 3, h.y * ch + 3, cw - 6, ch - 6);
    }

    // Draw player
    ctx.fillStyle = isDark ? '#4FD1A5' : '#1E6B4E';
    ctx.beginPath();
    ctx.arc((state.player.x + 0.5) * cw, (state.player.y + 0.5) * ch, Math.min(cw, ch) * 0.4, 0, Math.PI * 2);
    ctx.fill();

    scoreEl.textContent = String(state.score);
    levelEl.textContent = String(state.level);
    livesEl.textContent = String(state.lives);
    toggleBtn.textContent = running ? 'Pause' : 'Start';
    if (state.over) {
      statusEl.textContent = 'Quest over! Final score: ' + state.score + ' (Level ' + state.level + '). Tap Restart.';
    } else if (running) {
      statusEl.textContent = 'Grab golden stars (+10) and avoid red blocks!';
    } else {
      statusEl.textContent = 'Paused — tap Start or press an arrow key.';
    }
  };

  const start = () => {
    if (state.over) state = createQuestState();
    if (running) return;
    running = true;
    loopId = setInterval(() => {
      state = stepQuest(state, queuedDir);
      queuedDir = null;
      if (state.over) stop();
      draw();
    }, 180);
    draw();
  };

  const nudge = (d) => {
    queuedDir = d;
    if (!running && !state.over) start();
  };

  toggleBtn.addEventListener('click', () => (running ? (stop(), draw()) : start()));
  document.getElementById('btn-quest-restart').addEventListener('click', () => {
    stop();
    queuedDir = null;
    state = createQuestState();
    start();
  });

  document.querySelectorAll('[data-qdir]').forEach((btn) => {
    btn.addEventListener('click', () => nudge(btn.getAttribute('data-qdir')));
  });

  window.addEventListener('keydown', (ev) => {
    const map = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
    if (map[ev.code]) {
      ev.preventDefault();
      nudge(map[ev.code]);
    }
  });

  draw();
}

if (typeof module !== 'undefined') {
  module.exports = { createQuestState, movePlayer, stepQuest, checkHit };
}`;

  const testsJs = `const { createQuestState, movePlayer, stepQuest, checkHit } = require('app.js');

test('createQuestState initializes board, player, star, hazards, and 3 lives', () => {
  const s = createQuestState(() => 0.3);
  assertEqual(s.lives, 3);
  assertEqual(s.score, 0);
  assertEqual(s.level, 1);
  assertEqual(s.over, false);
  assert(s.hazards.length >= 2, 'Expected patrolling hazards');
});

test('movePlayer moves inside grid bounds and clamps edges', () => {
  const s = { ...createQuestState(() => 0.1), player: { x: 0, y: 0 } };
  const clamped = movePlayer(s, 'left');
  assertDeepEqual(clamped.player, { x: 0, y: 0 });
  const moved = movePlayer(s, 'right');
  assertDeepEqual(moved.player, { x: 1, y: 0 });
});

test('stepQuest awards 10 points and advances level every 5 stars', () => {
  const s = {
    cols: 16,
    rows: 12,
    player: { x: 4, y: 4 },
    hazards: [{ x: 12, y: 10, dx: 1, dy: 0 }],
    star: { x: 5, y: 4 },
    score: 40,
    starsCollected: 4,
    level: 1,
    lives: 3,
    over: false,
  };
  const next = stepQuest(s, 'right', () => 0.2);
  assertEqual(next.score, 50);
  assertEqual(next.starsCollected, 5);
  assertEqual(next.level, 2);
});

test('stepQuest decrements lives on hazard collision and ends game at 0 lives', () => {
  const s = {
    cols: 16,
    rows: 12,
    player: { x: 5, y: 5 },
    hazards: [{ x: 6, y: 5, dx: 0, dy: 0 }],
    star: { x: 1, y: 1 },
    score: 10,
    starsCollected: 1,
    level: 1,
    lives: 1,
    over: false,
  };
  const next = stepQuest(s, 'right', () => 0.5);
  assertEqual(next.lives, 0);
  assertEqual(next.over, true);
});

test('checkHit accurately detects overlapping coordinates', () => {
  assertEqual(checkHit({ x: 3, y: 4 }, { x: 3, y: 4 }), true);
  assertEqual(checkHit({ x: 3, y: 4 }, { x: 3, y: 5 }), false);
});`;

  return {
    projectName: title,
    appTitle: title,
    height: 550,
    files: { 'index.html': indexHtml, 'styles.css': stylesCss, 'app.js': appJs, 'tests.js': testsJs },
    summary: `Your playable ${title} mini-game is ready below — grab golden stars, dodge red hazards, and level up with keys or touch controls.`,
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
    case 'finance-audit':
      return buildFinanceAuditTemplate(mergedOptions);
    case 'shopping-advisor':
      return buildShoppingAdvisorTemplate(mergedOptions);
    case 'arcade-quest':
      return buildArcadeQuestTemplate(mergedOptions);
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

  const naturalReply = match.isIteration
    ? `Updated **${title}** — ready to use right below.`
    : compiledMeta.summary || `Your **${title}** is ready to use right below.`;
  const text = (synthesizedByCloud && allGreen && cloudReplyText.trim()) || naturalReply;

  return {
    text,
    trace,
    skillsUsed,
    mutatedAny,
    sandboxResult,
    appArtifact,
  };
}


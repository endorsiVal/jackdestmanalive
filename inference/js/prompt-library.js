/**
 * Freedom AI v3.3 — Saved Answers, Personal Prompt Library & `//` Slash Prompt Recall.
 *
 * Pure zero-dependency ES module, Node ESM importable with zero DOM dependencies
 * and strict XSS & prototype-pollution safety (plain validated strings only).
 */

export const MAX_SAVED_ANSWERS = 100;
export const MAX_SAVED_PROMPTS = 60;
export const MAX_ANSWER_TITLE_CHARS = 120;
export const MAX_ANSWER_CONTENT_CHARS = 12000;
export const MAX_PROMPT_TITLE_CHARS = 80;
export const MAX_PROMPT_SHORTCUT_CHARS = 24;
export const MAX_PROMPT_BODY_CHARS = 2000;

const MAX_ID_CHARS = 80;
const MAX_MODEL_LABEL_CHARS = 80;
const MAX_THREAD_TITLE_CHARS = 120;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const ALLOWED_PROMPT_CATEGORIES = new Set([
  'bills',
  'medical',
  'meals',
  'emails',
  'business',
  'custom',
]);

export const PROMPT_CATEGORIES = Object.freeze([
  Object.freeze({ id: 'all', label: 'All' }),
  Object.freeze({ id: 'bills', label: 'Bills & Money' }),
  Object.freeze({ id: 'medical', label: 'Medical & Forms' }),
  Object.freeze({ id: 'meals', label: 'Meals & Home' }),
  Object.freeze({ id: 'emails', label: 'Letters & Emails' }),
  Object.freeze({ id: 'business', label: 'Work & Small Biz' }),
]);

const CATEGORY_LABELS = Object.freeze({
  bills: 'Bills & Money',
  medical: 'Medical & Forms',
  meals: 'Meals & Home',
  emails: 'Letters & Emails',
  business: 'Work & Small Biz',
  custom: 'My Prompts',
});

export const STARTER_PROMPT_TEMPLATES = Object.freeze([
  // Bills & Money (4)
  Object.freeze({
    id: 'starter-lower-bill',
    category: 'bills',
    shortcut: 'lower-bill',
    title: 'Lower Your Internet or Cable Bill',
    summary: 'A calm, word-for-word phone script to ask for a better monthly rate.',
    prompt:
      'Write a calm, polite, word-for-word phone script I can read aloud to lower my monthly internet or cable bill with [Provider Name]. I currently pay [$Amount/month] and have been a customer for [X years]. Include how to ask nicely for a loyalty discount or competitor price match, what to say if the first representative says no, and a quick checklist of what to write down before hanging up.',
    isStarter: true,
  }),
  Object.freeze({
    id: 'starter-cancel-sub',
    category: 'bills',
    shortcut: 'cancel-sub',
    title: 'Cancel an Unwanted Subscription Politely',
    summary: 'A short email or chat message to stop recurring charges and get written confirmation.',
    prompt:
      'Write a short, polite, clear message I can send by email or live chat to cancel my recurring subscription to [Service Name] under the email [Account Email]. Ask them to confirm that no further charges will be billed, confirm the final day of access, and reply with a written cancellation confirmation number.',
    isStarter: true,
  }),
  Object.freeze({
    id: 'starter-insurance-quote',
    category: 'bills',
    shortcut: 'insurance-quote',
    title: 'Compare Auto or Home Insurance Quotes',
    summary: 'A simple side-by-side checklist to compare deductibles, coverage limits, and hidden gaps.',
    prompt:
      'Help me compare two auto or home insurance quotes in plain English. Put them in a simple side-by-side table showing monthly price, deductible, coverage limits, and key differences, then list the 5 most important questions to ask the insurance agent before switching. First, ask me to paste the two quotes (with personal account numbers removed).',
    isStarter: true,
  }),
  Object.freeze({
    id: 'starter-budget-check',
    category: 'bills',
    shortcut: 'budget-check',
    title: 'Simple 4-Bucket Monthly Budget',
    summary: 'Sort monthly income into Bills, Everyday Spending, Savings, and Flexible without spreadsheets.',
    prompt:
      'Help me create a simple, realistic 4-bucket monthly household budget in U.S. dollars: (1) Must-Pay Bills, (2) Groceries & Everyday Needs, (3) Savings & Rainy-Day Fund, and (4) Personal & Fun Money. Point out 3 practical ways to lower monthly expenses without feeling deprived. Start by asking me for my monthly take-home income and main fixed bills.',
    isStarter: true,
  }),

  // Medical & Forms (4)
  Object.freeze({
    id: 'starter-medical-bill',
    category: 'medical',
    shortcut: 'medical-bill',
    title: 'Spot Medical Bill Errors & Request Itemized Bill',
    summary: 'Check a hospital or clinic bill for errors and draft a polite request for an itemized statement.',
    prompt:
      'Give me a plain-English checklist of the most common billing mistakes to look for on a hospital or doctor bill (like duplicate charges or insurance not applied yet). Then write a short, polite letter and phone script I can use to request a fully itemized bill with billing codes and ask about financial assistance or an interest-free payment plan. Remind me to leave out sensitive numbers like my Social Security number.',
    isStarter: true,
  }),
  Object.freeze({
    id: 'starter-doctor-prep',
    category: 'medical',
    shortcut: 'doctor-prep',
    title: 'Prepare 5 Clear Questions Before a Doctor Visit',
    summary: 'Turn symptoms or test results into a tidy 1-page note to bring to your appointment.',
    prompt:
      'Help me prepare a clean, easy-to-read 1-page note to bring to my upcoming doctor appointment. Organize it into: (1) Main reason for the visit, (2) Key symptoms and when they started, (3) Current medications or supplements, and (4) The 5 clearest questions to ask the doctor, with space to jot down answers. Start by asking what my appointment is for.',
    isStarter: true,
  }),
  Object.freeze({
    id: 'starter-eob-decode',
    category: 'medical',
    shortcut: 'eob-decode',
    title: 'Explain an Insurance Letter in Plain English',
    summary: 'Translate a confusing Explanation of Benefits (EOB) or coverage letter into simple next steps.',
    prompt:
      'I am going to paste text from an insurance letter or Explanation of Benefits (EOB) with my personal details removed. Please explain it in clear, calm, plain English: (1) What this letter actually means, (2) Whether I owe any money right now, (3) Any important deadlines to watch, and (4) The exact next step to take if something looks wrong. Here is the letter: [paste letter text]',
    isStarter: true,
  }),
  Object.freeze({
    id: 'starter-medicare-compare',
    category: 'medical',
    shortcut: 'medicare-compare',
    title: 'Compare Medicare or Insurance Plan Options',
    summary: 'Compare premiums, out-of-pocket maximums, doctors, and prescriptions side by side.',
    prompt:
      'Help me compare two Medicare or health insurance plan options side by side in plain everyday English. Focus on what actually matters for my wallet and care: monthly premium, yearly deductible, out-of-pocket maximum, whether my regular doctors are in-network, and prescription costs. Tell me the 4 quick details to paste from each plan summary so you can compare them clearly.',
    isStarter: true,
  }),

  // Meals & Home (3)
  Object.freeze({
    id: 'starter-dinner-plan',
    category: 'meals',
    shortcut: 'dinner-plan',
    title: '5-Night Budget Dinner Plan + Aisle Grocery List',
    summary: 'Five realistic 30-minute weeknight dinners with one tidy grocery list grouped by store aisle.',
    prompt:
      'Create a realistic 5-night weeknight dinner plan for [2] adults on a grocery budget of about [$60] total, using everyday American supermarket ingredients that overlap so nothing goes to waste. Keep each meal under 30 minutes with Fahrenheit oven temperatures and U.S. measurements, and include one tidy grocery list grouped by store aisle (Produce, Meat & Protein, Dairy, Pantry).',
    isStarter: true,
  }),
  Object.freeze({
    id: 'starter-fridge-recipe',
    category: 'meals',
    shortcut: 'fridge-recipe',
    title: "Cook Dinner With What's Already in the Fridge",
    summary: 'Turn leftover vegetables, pantry staples, and proteins into 2 easy dinner ideas right now.',
    prompt:
      'Give me 2 simple, tasty dinner ideas using only what I already have in my fridge and pantry, with minimal dishes to wash. Write short numbered steps using U.S. measurements and Fahrenheit temperatures, and list any optional pantry seasonings. Here is what I have on hand: [list ingredients]',
    isStarter: true,
  }),
  Object.freeze({
    id: 'starter-slow-cooker',
    category: 'meals',
    shortcut: 'slow-cooker',
    title: 'Easy Slow-Cooker Meals With Minimal Cleanup',
    summary: 'Three dump-and-go Crock-Pot comfort meals with prep under 10 minutes and great leftovers.',
    prompt:
      'Suggest 3 comforting, budget-friendly slow-cooker (Crock-Pot) dinners that take under 10 minutes to prep, use simple everyday supermarket ingredients, require almost no cleanup, and reheat well for next-day lunches. Include both Low and High cooking times plus one quick side dish idea for each meal.',
    isStarter: true,
  }),

  // Letters & Emails (4)
  Object.freeze({
    id: 'starter-polite-decline',
    category: 'emails',
    shortcut: 'polite-decline',
    title: 'Say No Politely Without Awkwardness',
    summary: 'Warm, clear wording to turn down an invitation, favor, or sales pitch gracefully.',
    prompt:
      'Write 2 warm, polite, natural ways to say no without sounding guilty or over-explaining—one short text message and one friendly email. Keep the tone kind, firm, and appreciative. Here is the situation: [describe who asked and what they asked for]',
    isStarter: true,
  }),
  Object.freeze({
    id: 'starter-contractor-quote',
    category: 'emails',
    shortcut: 'contractor-quote',
    title: 'Ask a Contractor for a Written Quote',
    summary: 'A clear message to a plumber, roofer, or handyman requesting an itemized written estimate.',
    prompt:
      'Write a polite, clear email or text message to a local [plumber / electrician / roofer / handyman] asking for a written, itemized estimate for [describe the home repair]. Ask them to include parts and labor separately, estimated start date, how long the job should take, warranty details, and confirmation that they are licensed and insured.',
    isStarter: true,
  }),
  Object.freeze({
    id: 'starter-thank-you',
    category: 'emails',
    shortcut: 'thank-you',
    title: 'Write a Warm Personal Thank-You Note',
    summary: 'A heartfelt, natural-sounding thank-you card or email that never feels stiff or robotic.',
    prompt:
      'Write a warm, genuine, personal thank-you note that sounds natural and heartfelt—never stiff or formal. Give me two short versions: one concise enough to handwrite inside a greeting card and one for a quick email. Here is who I am thanking and what they did: [add name and reason]',
    isStarter: true,
  }),
  Object.freeze({
    id: 'starter-plain-rewrite',
    category: 'emails',
    shortcut: 'plain-rewrite',
    title: 'Rewrite Confusing Text in Clear Plain English',
    summary: 'Turn dense fine print, long emails, or stiff language into clear, friendly sentences.',
    prompt:
      'Rewrite the text below in clear, warm, plain English using short sentences and simple bullet points for any action items. Keep every important fact, date, and dollar amount accurate while removing confusing jargon. Here is the text: [paste text]',
    isStarter: true,
  }),

  // Work & Small Biz (3)
  Object.freeze({
    id: 'starter-invoice-reminder',
    category: 'business',
    shortcut: 'invoice-reminder',
    title: 'Friendly Past-Due Invoice Reminder',
    summary: 'A polite, professional payment nudge that protects client relationships.',
    prompt:
      'Write a friendly, professional follow-up email reminding a client about a past-due invoice without sounding pushy or awkward. Include a clear subject line and clean placeholders for [Client Name], [Invoice Number], [Amount Due], [Original Due Date], and [Payment Link or Method], plus a gentle closing line.',
    isStarter: true,
  }),
  Object.freeze({
    id: 'starter-customer-reply',
    category: 'business',
    shortcut: 'customer-reply',
    title: 'Calm Reply to an Upset Customer',
    summary: 'Acknowledge frustration, state the fix clearly, and turn a tense moment into trust.',
    prompt:
      'Write a calm, empathetic, professional reply to an upset customer. Acknowledge their frustration sincerely without making excuses, explain the exact fix or next step clearly, and give them a simple way to reply if they need anything else. Here is what happened: [paste customer message or summary]',
    isStarter: true,
  }),
  Object.freeze({
    id: 'starter-one-page-plan',
    category: 'business',
    shortcut: 'one-page-plan',
    title: 'Turn a Business Idea Into a 1-Page Plan',
    summary: 'Map out customers, pricing, startup costs, and your first 30 days on a single clean page.',
    prompt:
      'Turn my small-business or side-income idea into a practical, plain-English 1-page plan covering: (1) Who the ideal customer is, (2) What problem it solves, (3) Simple pricing and estimated startup costs in U.S. dollars, (4) How to find the first 5 paying customers locally or online, and (5) A realistic 30-day step-by-step checklist. Here is my idea: [describe idea]',
    isStarter: true,
  }),
]);

let _idSeq = 0;

function makeLibraryId(prefix) {
  _idSeq += 1;
  return `${prefix}_${Date.now()}_${_idSeq}`;
}

function isPlainObject(val) {
  return val !== null && typeof val === 'object' && !Array.isArray(val);
}

function hasForbiddenOwnKey(obj) {
  const keys = Object.getOwnPropertyNames(obj);
  for (let i = 0; i < keys.length; i++) {
    if (FORBIDDEN_KEYS.has(keys[i])) return true;
  }
  return false;
}

function sliceSafeUtf16(str, maxChars) {
  if (str.length <= maxChars) return str;
  let end = maxChars;
  if (end > 0) {
    const code = str.charCodeAt(end - 1);
    if (code >= 0xd800 && code <= 0xdbff) {
      end -= 1;
    }
  }
  return str.slice(0, end);
}

function stripNullsAndControls(str) {
  return String(str ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '');
}

function cleanSingleLine(raw, maxChars) {
  if (typeof raw !== 'string') return '';
  const cleaned = stripNullsAndControls(raw).replace(/\s+/g, ' ').trim();
  if (!cleaned) return '';
  return sliceSafeUtf16(cleaned, maxChars).trim();
}

function cleanMultiline(raw, maxChars) {
  if (typeof raw !== 'string') return '';
  const cleaned = stripNullsAndControls(raw).trim();
  if (!cleaned) return '';
  return sliceSafeUtf16(cleaned, maxChars).trim();
}

function fnv1aHex(str) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function stripMarkdownForTitle(line) {
  return String(line || '')
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^#{1,6}\s+/, '')
    .replace(/^>\s+/, '')
    .replace(/^(?:[-*+]|\d+[.)])\s+/, '')
    .replace(/[`*_~]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function deriveAnswerTitle(content) {
  const lines = String(content || '').split('\n');
  let candidate = '';
  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i].trim();
    if (!rawLine || /^```/.test(rawLine) || /^[-*_]{3,}$/.test(rawLine)) continue;
    const cleaned = stripMarkdownForTitle(rawLine);
    if (cleaned) {
      candidate = cleaned;
      break;
    }
  }
  if (!candidate) {
    candidate = stripMarkdownForTitle(String(content || '').replace(/\s+/g, ' '));
  }
  if (!candidate) return 'Saved Answer';

  const maxLen = Math.min(80, MAX_ANSWER_TITLE_CHARS);
  if (candidate.length <= maxLen) return candidate;

  let cut = sliceSafeUtf16(candidate, maxLen - 1);
  const lastSpace = cut.lastIndexOf(' ');
  if (lastSpace > Math.floor(maxLen * 0.5)) {
    cut = cut.slice(0, lastSpace);
  }
  const trimmed = cut.replace(/[\s,.;:!?-]+$/, '').trim();
  return `${trimmed || sliceSafeUtf16(candidate, maxLen - 1)}…`;
}

/**
 * Sanitizes a slash shortcut into lowercase `a-z0-9-` (max 24 chars),
 * stripping forbidden object keys (`__proto__`, `constructor`, `prototype`).
 *
 * @param {unknown} raw
 * @returns {string}
 */
export function sanitizeShortcut(raw) {
  if (typeof raw !== 'string') return '';
  const stripped = stripNullsAndControls(raw)
    .trim()
    .replace(/^\/+/, '')
    .trim()
    .toLowerCase();
  if (!stripped || FORBIDDEN_KEYS.has(stripped)) return '';

  const slug = stripped
    .replace(/[\s_/]+/g, '-')
    .replace(/[^a-z0-9-]+/g, '')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '');

  if (!slug || FORBIDDEN_KEYS.has(slug)) return '';
  const bounded = slug.slice(0, MAX_PROMPT_SHORTCUT_CHARS).replace(/-+$/g, '');
  if (!bounded || FORBIDDEN_KEYS.has(bounded)) return '';
  return bounded;
}

/**
 * Computes a deterministic normalized fingerprint for bookmark toggling & deduplication.
 * Uses trimmed/collapsed bounded content slice + hash + normalized modelLabel.
 *
 * @param {unknown} content
 * @param {unknown} [modelLabel]
 * @returns {string}
 */
export function createSavedAnswerKey(content, modelLabel = '') {
  const bounded = cleanMultiline(content, MAX_ANSWER_CONTENT_CHARS);
  if (!bounded) return '';
  const collapsed = bounded.replace(/\s+/g, ' ').trim().toLowerCase();
  if (!collapsed) return '';
  const model = cleanSingleLine(
    typeof modelLabel === 'string' ? modelLabel : '',
    MAX_MODEL_LABEL_CHARS
  ).toLowerCase();
  const slice = sliceSafeUtf16(collapsed, 160);
  const hash = fnv1aHex(collapsed);
  return `${model}|${collapsed.length}:${hash}|${slice}`;
}

/**
 * Validates and normalizes a Saved Answer entry.
 * Strips null/control bytes, auto-derives a plain-English title from content if missing,
 * caps field lengths, and rejects empty content or forbidden own keys.
 *
 * @param {unknown} entry
 * @returns {{ id: string, key: string, title: string, content: string, modelLabel: string, threadTitle: string, createdAt: number } | null}
 */
export function normalizeSavedAnswer(entry) {
  if (!isPlainObject(entry) || hasForbiddenOwnKey(entry)) return null;

  const content = cleanMultiline(entry.content, MAX_ANSWER_CONTENT_CHARS);
  if (!content) return null;

  const modelLabel = cleanSingleLine(entry.modelLabel, MAX_MODEL_LABEL_CHARS);
  const threadTitle = cleanSingleLine(entry.threadTitle, MAX_THREAD_TITLE_CHARS);
  const explicitTitle = cleanSingleLine(entry.title, MAX_ANSWER_TITLE_CHARS);
  const title = explicitTitle || deriveAnswerTitle(content);
  const key = createSavedAnswerKey(content, modelLabel);

  const rawId = cleanSingleLine(entry.id, MAX_ID_CHARS);
  const id =
    rawId && !FORBIDDEN_KEYS.has(rawId.toLowerCase())
      ? rawId
      : makeLibraryId('ans');

  const tsNum = Number(entry.createdAt);
  const createdAt = Number.isFinite(tsNum) && tsNum > 0 ? Math.floor(tsNum) : Date.now();

  return {
    id,
    key,
    title,
    content,
    modelLabel,
    threadTitle,
    createdAt,
  };
}

/**
 * Validates and normalizes a Saved Personal Prompt entry.
 * Auto-derives shortcut from title if empty, validates category against
 * `bills|medical|meals|emails|business|custom`, caps lengths, and rejects
 * empty title/prompt or forbidden own keys.
 *
 * @param {unknown} entry
 * @returns {{ id: string, title: string, shortcut: string, category: string, prompt: string, createdAt: number } | null}
 */
export function normalizeSavedPrompt(entry) {
  if (!isPlainObject(entry) || hasForbiddenOwnKey(entry)) return null;

  const title = cleanSingleLine(entry.title, MAX_PROMPT_TITLE_CHARS);
  const prompt = cleanMultiline(entry.prompt, MAX_PROMPT_BODY_CHARS);
  if (!title || !prompt) return null;

  const shortcut = sanitizeShortcut(entry.shortcut) || sanitizeShortcut(title);

  const rawCategory =
    typeof entry.category === 'string'
      ? stripNullsAndControls(entry.category).trim().toLowerCase()
      : '';
  const category = ALLOWED_PROMPT_CATEGORIES.has(rawCategory) ? rawCategory : 'custom';

  const rawId = cleanSingleLine(entry.id, MAX_ID_CHARS);
  const id =
    rawId && !FORBIDDEN_KEYS.has(rawId.toLowerCase())
      ? rawId
      : makeLibraryId('prm');

  const tsNum = Number(entry.createdAt);
  const createdAt = Number.isFinite(tsNum) && tsNum > 0 ? Math.floor(tsNum) : Date.now();

  return {
    id,
    title,
    shortcut,
    category,
    prompt,
    createdAt,
  };
}

/**
 * Parses a composer input string for the `//` quick-recall slash trigger.
 * Active ONLY when single-line input starts with `//` (optional leading spaces/tabs).
 * Never triggers on `https://...`, mid-sentence `//`, or multi-line input.
 *
 * @param {unknown} inputValue
 * @returns {{ active: boolean, query: string }}
 */
export function parseSlashTrigger(inputValue) {
  if (typeof inputValue !== 'string') {
    return { active: false, query: '' };
  }
  if (/[\r\n]/.test(inputValue)) {
    return { active: false, query: '' };
  }
  const match = inputValue.match(/^[ \t]*\/\/([^\r\n]*)$/);
  if (!match) {
    return { active: false, query: '' };
  }
  const query = stripNullsAndControls(match[1]).replace(/\s+/g, ' ').trim();
  return { active: true, query };
}

function hasWordPrefix(text, query) {
  if (!text || !query) return false;
  const parts = text.split(/[^a-z0-9]+/);
  for (let i = 0; i < parts.length; i++) {
    if (parts[i] && parts[i].startsWith(query)) return true;
  }
  return false;
}

function scorePromptCandidate(item, cleanQuery, slugQuery, queryTokens) {
  const shortcut = (item.shortcut || '').toLowerCase();
  const title = (item.title || '').toLowerCase();
  const category = (item.category || '').toLowerCase();
  const categoryLabel = (CATEGORY_LABELS[category] || category).toLowerCase();
  const summary = (item.summary || '').toLowerCase();
  const promptText = (item.prompt || '').toLowerCase();

  if (shortcut && (shortcut === cleanQuery || (slugQuery && shortcut === slugQuery))) {
    return 1000;
  }
  if (title === cleanQuery) {
    return 900;
  }
  if (shortcut && (shortcut.startsWith(cleanQuery) || (slugQuery && shortcut.startsWith(slugQuery)))) {
    return 750;
  }
  if (title.startsWith(cleanQuery)) {
    return 650;
  }
  if (shortcut && (hasWordPrefix(shortcut, cleanQuery) || (slugQuery && hasWordPrefix(shortcut, slugQuery)))) {
    return 550;
  }
  if (hasWordPrefix(title, cleanQuery)) {
    return 500;
  }
  if (shortcut && (shortcut.includes(cleanQuery) || (slugQuery && shortcut.includes(slugQuery)))) {
    return 400;
  }
  if (title.includes(cleanQuery)) {
    return 350;
  }
  if (
    category === cleanQuery ||
    category.startsWith(cleanQuery) ||
    categoryLabel.includes(cleanQuery)
  ) {
    return 250;
  }
  if (summary.includes(cleanQuery)) {
    return 180;
  }
  if (promptText.includes(cleanQuery)) {
    return 100;
  }

  if (queryTokens.length > 1) {
    const haystack = `${shortcut} ${title} ${category} ${categoryLabel} ${summary} ${promptText}`;
    if (queryTokens.every((tok) => haystack.includes(tok))) {
      return 80;
    }
  }

  return 0;
}

/**
 * Filters and ranks custom prompts (first) and starter templates for `//` quick recall.
 * Ranks exact/prefix shortcut & title matches highest, then substring matches across
 * shortcut, title, category, summary, and prompt body.
 *
 * @param {unknown} query
 * @param {Array<object>} [customPrompts]
 * @param {number} [limit]
 * @returns {Array<object>}
 */
export function filterSlashPrompts(query, customPrompts = [], limit = 8) {
  const maxResults = Math.max(
    0,
    Math.min(100, Number.isFinite(Number(limit)) ? Math.floor(Number(limit)) : 8)
  );
  if (maxResults === 0) return [];

  const pool = [];
  if (Array.isArray(customPrompts)) {
    let customCount = 0;
    for (let i = 0; i < customPrompts.length && customCount < MAX_SAVED_PROMPTS; i++) {
      const norm = normalizeSavedPrompt(customPrompts[i]);
      if (!norm) continue;
      pool.push({
        id: norm.id,
        category: norm.category,
        shortcut: norm.shortcut,
        title: norm.title,
        summary: '',
        prompt: norm.prompt,
        createdAt: norm.createdAt,
        isCustom: true,
        isStarter: false,
      });
      customCount += 1;
    }
  }

  for (let i = 0; i < STARTER_PROMPT_TEMPLATES.length; i++) {
    pool.push({
      ...STARTER_PROMPT_TEMPLATES[i],
      isCustom: false,
    });
  }

  const cleanQuery =
    typeof query === 'string'
      ? stripNullsAndControls(query)
          .replace(/^[ \t]*\/+/, '')
          .replace(/\s+/g, ' ')
          .trim()
          .toLowerCase()
      : '';

  if (!cleanQuery) {
    return pool.slice(0, maxResults);
  }

  const slugQuery = cleanQuery.replace(/[\s_/]+/g, '-').replace(/^-+|-+$/g, '');
  const queryTokens = cleanQuery.split(/\s+/).filter(Boolean);

  const scored = [];
  for (let i = 0; i < pool.length; i++) {
    const item = pool[i];
    const score = scorePromptCandidate(item, cleanQuery, slugQuery, queryTokens);
    if (score > 0) {
      scored.push({ item, score, idx: i });
    }
  }

  scored.sort(
    (a, b) =>
      b.score - a.score ||
      (b.item.isCustom ? 1 : 0) - (a.item.isCustom ? 1 : 0) ||
      a.idx - b.idx
  );

  return scored.slice(0, maxResults).map((entry) => entry.item);
}

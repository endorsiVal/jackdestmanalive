/**
 * Freedom AI v4 — Living Memory, Episodic Context Graph & Nightly Dreaming /
 * Memory Consolidation System.
 *
 * Pure zero-dependency ES module (Node ESM importable, zero DOM dependencies,
 * strictly XSS-safe, prototype-pollution safe, privacy-preserving). Designed
 * to be lazy-loaded on demand by app.js (0 cold-load bytes).
 */

export const MAX_INSIGHTS = 60;
export const MAX_EPISODES = 80;
export const MAX_JOURNAL_ENTRIES = 20;
export const MAX_INSIGHT_CHARS = 200;
export const MAX_MEMORY_PROMPT_CHARS = 1800;

export const INSIGHT_CATEGORIES = Object.freeze([
  'style',
  'goals',
  'topics',
  'tools',
  'preferences',
]);

export const DEFAULT_DREAM_STATE = Object.freeze({
  enabled: false,
  scheduleHour: 2,
  lastRunAt: 0,
  totalCycles: 0,
  insights: Object.freeze([]),
  episodes: Object.freeze([]),
  journal: Object.freeze([]),
});

const VALID_CATEGORIES = new Set(INSIGHT_CATEGORIES);
const VALID_FOLDERS = new Set(['bills', 'health', 'recipes', 'work', 'general']);
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const NIGHTLY_COOLDOWN_MS = 18 * 60 * 60 * 1000;
const OVERDUE_DREAM_MS = 24 * 60 * 60 * 1000;
const RECENCY_HALF_LIFE_MS = 21 * 24 * 60 * 60 * 1000;
const DEDUP_JACCARD_THRESHOLD = 0.72;

const MAX_TITLE_CHARS = 96;
const MAX_SUMMARY_CHARS = 220;
const MAX_GOAL_CHARS = 140;
const MAX_JOURNAL_SUMMARY_CHARS = 260;
const MAX_LLM_DIGEST_CHARS = 2400;
const MAX_LLM_INSIGHTS = 3;

const STOPWORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'been', 'being', 'but', 'by',
  'can', 'could', 'did', 'do', 'does', 'for', 'from', 'get', 'got', 'had',
  'has', 'have', 'he', 'her', 'here', 'hers', 'him', 'his', 'how', 'i', 'if',
  'in', 'into', 'is', 'it', 'its', 'just', 'like', 'me', 'more', 'most', 'my',
  'of', 'on', 'one', 'or', 'our', 'out', 'please', 'prefers', 'prefer',
  'really', 'she', 'should', 'so', 'some', 'such', 'than', 'that', 'the',
  'their', 'them', 'then', 'there', 'these', 'they', 'this', 'to', 'too',
  'up', 'us', 'use', 'uses', 'using', 'very', 'want', 'was', 'we', 'were',
  'what', 'when', 'where', 'which', 'who', 'will', 'with', 'would', 'write',
  'you', 'your', 'yours',
]);

// ---------------------------------------------------------------------------
// Low-level safety & text utilities
// ---------------------------------------------------------------------------

function isPlainObject(val) {
  return val !== null && typeof val === 'object' && !Array.isArray(val);
}

function hasOwnSafe(obj, key) {
  if (!isPlainObject(obj) || FORBIDDEN_KEYS.has(key)) return false;
  return Object.prototype.hasOwnProperty.call(obj, key);
}

function stripControls(str) {
  return String(str ?? '').replace(
    /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,
    ''
  );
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

function cleanSingleLine(str, maxChars) {
  const collapsed = stripControls(str).replace(/\s+/g, ' ').trim();
  if (!collapsed) return '';
  return sliceSafeUtf16(collapsed, maxChars).trim();
}

function clampNumber(val, min, max, fallback) {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  if (num < min) return min;
  if (num > max) return max;
  return num;
}

function clampInt(val, min, max, fallback) {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  const rounded = Math.floor(num);
  if (rounded < min) return min;
  if (rounded > max) return max;
  return rounded;
}

function makeSafeId(prefix, seedStr, maxLen = 64) {
  const cleanSeed = String(seedStr ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 28);
  let hash = 2166136261;
  const src = String(seedStr ?? '');
  for (let i = 0; i < src.length; i++) {
    hash ^= src.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const hex = (hash >>> 0).toString(36);
  const raw = `${prefix}_${cleanSeed || 'item'}_${hex}`;
  return raw.slice(0, maxLen);
}

// ---------------------------------------------------------------------------
// 1. PII & Secret Scrubbing
// ---------------------------------------------------------------------------

// Ordered deliberately so specific API key prefixes and SSNs run before
// generic numeric card sequences and password assignments.
const API_KEY_PATTERNS = [
  /\bsk-or-(?:v\d+-)?[A-Za-z0-9_-]{6,}\b/g,
  /\bsk-ant-(?:api\d+-)?[A-Za-z0-9_-]{6,}\b/g,
  /\bsk-proj-[A-Za-z0-9_-]{8,}\b/g,
  /\bsk-(?:live|test)?-?[A-Za-z0-9_-]{12,}\b/g,
  /\bgsk_[A-Za-z0-9_-]{8,}\b/g,
  /\bcsk-[A-Za-z0-9_-]{8,}\b/g,
  /\bAIza[0-9A-Za-z_-]{12,}\b/g,
  /\bgithub_pat_[A-Za-z0-9_]{12,}\b/g,
  /\bgh[pousr]_[A-Za-z0-9]{12,}\b/g,
  /\bhf_[A-Za-z0-9]{10,}\b/g,
  /\bxai-[A-Za-z0-9_-]{10,}\b/g,
  /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/g,
  /\bAKIA[0-9A-Z]{16}\b/g,
  /\bBearer\s+[A-Za-z0-9._~+/-]{16,}=*/gi,
];

const SSN_DASHED_RE = /\b\d{3}-\d{2}-\d{4}\b/g;
const SSN_LABELED_RE =
  /\b((?:ssn|social\s+security(?:\s+(?:number|num|no\.?))?)\s*(?:is|:|=|#)?\s*)(\d{3}[-\s]?\d{2}[-\s]?\d{4})\b/gi;

// Matches contiguous 13-19 digits OR card-style hyphen/space-grouped 13-19 digits.
const CARD_CANDIDATE_RE =
  /(?<![\dA-Za-z])(?:\d{13,19}|(?:\d{3,6}[ -]){2,4}\d{1,6})(?![\dA-Za-z])/g;

const PASSWORD_JSON_RE =
  /("(?:password|passwd|pwd|passcode|passphrase|secret|secretKey|apiKey|api_key|accessToken|access_token|authToken|privateKey)"\s*:\s*")([^"\r\n]{1,200})(")/gi;

const PASSWORD_INLINE_RE =
  /\b((?:my\s+)?(?:password|passwd|pwd|passcode|passphrase|pin\s*code|secret\s*key|api[\s_-]?key|access[\s_-]?token|auth[\s_-]?token|private[\s_-]?key))\s*(?:is|=|:)\s*(?:"([^"\r\n]{1,160})"|'([^'\r\n]{1,160})'|([^\s,;'"`]{2,160}))/gi;

/**
 * Scrubs SSNs, 13-19 digit payment card numbers, API keys/tokens, and
 * passwords/secrets before any episodic or semantic memory extraction.
 *
 * @param {unknown} text
 * @returns {{ cleaned: string, redactedCount: number }}
 */
export function redactSensitiveText(text) {
  if (text === null || text === undefined) {
    return { cleaned: '', redactedCount: 0 };
  }
  let cleaned = stripControls(typeof text === 'string' ? text : String(text));
  if (!cleaned) {
    return { cleaned: '', redactedCount: 0 };
  }

  let redactedCount = 0;

  // 1. API keys & bearer tokens
  for (let i = 0; i < API_KEY_PATTERNS.length; i++) {
    const re = API_KEY_PATTERNS[i];
    cleaned = cleaned.replace(re, (match) => {
      redactedCount += 1;
      if (/^bearer\s+/i.test(match)) {
        return 'Bearer [REDACTED-KEY]';
      }
      return '[REDACTED-KEY]';
    });
  }

  // 2. SSNs (dashed and labeled)
  cleaned = cleaned.replace(SSN_DASHED_RE, () => {
    redactedCount += 1;
    return '[REDACTED-SSN]';
  });
  cleaned = cleaned.replace(SSN_LABELED_RE, (full, prefix, digits) => {
    if (!digits || digits.includes('[REDACTED')) return full;
    redactedCount += 1;
    return `${prefix}[REDACTED-SSN]`;
  });

  // 3. Payment card numbers (13-19 digits, contiguous or space/hyphen grouped)
  cleaned = cleaned.replace(CARD_CANDIDATE_RE, (match) => {
    const digitsOnly = match.replace(/[^0-9]/g, '');
    if (digitsOnly.length < 13 || digitsOnly.length > 19) {
      return match;
    }
    redactedCount += 1;
    return '[REDACTED-CARD]';
  });

  // 4. JSON-encoded passwords / secrets
  cleaned = cleaned.replace(PASSWORD_JSON_RE, (full, before, secretVal, after) => {
    if (!secretVal || secretVal.startsWith('[REDACTED')) return full;
    redactedCount += 1;
    return `${before}[REDACTED-SECRET]${after}`;
  });

  // 5. Inline natural-language passwords / passcodes / secrets
  cleaned = cleaned.replace(
    PASSWORD_INLINE_RE,
    (full, label, dqVal, sqVal, bareVal) => {
      const val = dqVal ?? sqVal ?? bareVal ?? '';
      if (!val || val.startsWith('[REDACTED')) return full;
      redactedCount += 1;
      return `${label}: [REDACTED-SECRET]`;
    }
  );

  return { cleaned, redactedCount };
}

// ---------------------------------------------------------------------------
// 2. Tokenization, Stemming & Jaccard Similarity
// ---------------------------------------------------------------------------

function normalizeToken(raw) {
  let t = raw.toLowerCase();
  if (t.length >= 6 && t.endsWith('ations')) t = t.slice(0, -6);
  else if (t.length >= 6 && t.endsWith('ation')) t = t.slice(0, -5);
  else if (t.length >= 6 && t.endsWith('ingly')) t = t.slice(0, -5);
  else if (t.length >= 5 && t.endsWith('ing')) t = t.slice(0, -3);
  else if (t.length >= 5 && t.endsWith('ies')) t = `${t.slice(0, -3)}y`;
  else if (t.length >= 5 && t.endsWith('ed')) t = t.slice(0, -2);
  else if (t.length >= 5 && t.endsWith('es') && !t.endsWith('ses')) t = t.slice(0, -2);
  else if (t.length >= 4 && t.endsWith('s') && !t.endsWith('ss') && !t.endsWith('us')) {
    t = t.slice(0, -1);
  }
  return t;
}

function tokenize(text, { dropStopwords = true } = {}) {
  if (typeof text !== 'string' || !text) return [];
  const matches = text.toLowerCase().match(/[a-z0-9]+/g);
  if (!matches) return [];
  const out = [];
  for (let i = 0; i < matches.length; i++) {
    const raw = matches[i];
    if (raw.length < 2) continue;
    if (dropStopwords && STOPWORDS.has(raw)) continue;
    const stemmed = normalizeToken(raw);
    if (stemmed.length < 2) continue;
    if (dropStopwords && STOPWORDS.has(stemmed)) continue;
    out.push(stemmed);
  }
  return out;
}

/**
 * Computes normalized token Jaccard similarity in [0, 1] between two texts.
 *
 * @param {string} textA
 * @param {string} textB
 * @returns {number}
 */
export function computeTokenJaccard(textA, textB) {
  const tokensA = tokenize(textA, { dropStopwords: true });
  const tokensB = tokenize(textB, { dropStopwords: true });
  if (tokensA.length === 0 && tokensB.length === 0) return 0;
  const setA = new Set(tokensA);
  const setB = new Set(tokensB);
  let intersection = 0;
  for (const t of setA) {
    if (setB.has(t)) intersection += 1;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

// ---------------------------------------------------------------------------
// 3. Domain, Skill, Style & Goal Classifiers
// ---------------------------------------------------------------------------

const FOLDER_SIGNALS = Object.freeze({
  health:
    /\b(?:medicare|medicaid|doctor|physician|hospital|clinic|pharmacy|prescription|medication|medicine|symptom|diagnosis|lab\s+results?|blood\s+pressure|cholesterol|diabetes|copay|deductible|medical\s+bill|medical|dental|vaccine|allergy|dosage|side\s+effects?|health\s+insurance|eob)\b/gi,
  bills:
    /\b(?:cable\s+bill|internet\s+bill|phone\s+bill|electric\s+bill|utility\s+bill|bill|bills|billing|budget|budgeting|negotiate|comcast|xfinity|spectrum|verizon|mortgage|tax|taxes|irs|401k|social\s+security|credit\s+card|late\s+fee|subscription|insurance|refund|save\s+money|lower\s+my\s+bill|rate\s+hike|overcharged?)\b/gi,
  recipes:
    /\b(?:recipe|recipes|grocery|groceries|meal\s+plan|meal\s+prep|dinner|lunch|breakfast|slow\s+cooker|crockpot|air\s+fryer|ingredients?|cook|cooking|bake|baking|kitchen|soup|salad|pasta|chicken|salmon|veggies|casserole)\b/gi,
  work:
    /\b(?:javascript|typescript|python|html|css|sql|rust|react|node\.?js|github|git|docker|wasm|algorithm|database|unit\s+tests?|debug|debugging|api|json|web\s+app|webapp|spreadsheet|excel|resume|cover\s+letter|code|coding|programming|software|function|tic[- ]?tac[- ]?toe|calculator\s+app|pomodoro|snake\s+game|todo\s+app)\b/gi,
});

const TOPIC_RULES = Object.freeze([
  { label: 'bills & budgeting', re: FOLDER_SIGNALS.bills },
  { label: 'health & medical', re: FOLDER_SIGNALS.health },
  { label: 'meals & groceries', re: FOLDER_SIGNALS.recipes },
  { label: 'coding & web apps', re: FOLDER_SIGNALS.work },
  {
    label: 'writing & emails',
    re: /\b(?:email|e-mail|letter|draft|rewrite|proofread|thank[- ]you\s+note|cover\s+letter|complaint\s+letter|reply|subject\s+line)\b/gi,
  },
  {
    label: 'investing & retirement',
    re: /\b(?:vanguard|index\s+fund|etf|ira|roth\s+ira|401k|portfolio|dividend|retirement|brokerage|capital\s+one|savings\s+account)\b/gi,
  },
  {
    label: 'interactive games',
    re: /\b(?:tic[- ]?tac[- ]?toe|snake\s+game|memory\s+match|chess|checkers|puzzle\s+game|playable\s+game|interactive\s+game|board\s+game|4x4\s+board)\b/gi,
  },
  {
    label: 'calculators & tools',
    re: /\b(?:budget\s+calculator|mortgage\s+calculator|tip\s+calculator|pomodoro\s+timer|todo\s+(?:app|checklist)|interactive\s+(?:tool|calculator|widget|timer))\b/gi,
  },
  {
    label: 'travel & planning',
    re: /\b(?:itinerary|vacation|flight|hotel|road\s+trip|packing\s+list|travel\s+plan)\b/gi,
  },
]);

const STYLE_SIGNAL_RULES = Object.freeze([
  {
    id: 'plain-english',
    re: /\b(?:plain\s+english|simple\s+terms?|no\s+jargon|without\s+(?:technical|medical|any)?\s*jargon|explain\s+simply|easy\s+to\s+understand|eli5|like\s+i'?m\s+new)\b/i,
  },
  {
    id: 'concise',
    re: /\b(?:keep\s+it\s+short|concise|brief|short\s+steps?|bullet\s+points?|tl;?dr|quick\s+summary|step[- ]by[- ]step)\b/i,
  },
  {
    id: 'detailed',
    re: /\b(?:in\s+detail|thorough|deep\s+dive|comprehensive|full\s+explanation|detailed\s+breakdown)\b/i,
  },
  {
    id: 'polite-warm',
    re: /\b(?:polite|warm\s+tone|friendly\s+tone|courteous|respectful\s+tone)\b/i,
  },
  {
    id: 'us-conventions',
    re: /\b(?:usd|fahrenheit|u\.s\.|united\s+states|us\s+spelling|medicare|401k|irs)\b/i,
  },
  {
    id: 'dark-theme',
    re: /\b(?:dark\s+mode|dark\s+theme)\b/i,
  },
  {
    id: 'light-theme',
    re: /\b(?:light\s+mode|light\s+theme)\b/i,
  },
  {
    id: 'large-text',
    re: /\b(?:larger\s+text|large\s+text|bigger\s+font|large\s+print|extra[- ]large\s+text)\b/i,
  },
  {
    id: 'interactive-apps',
    re: /\b(?:build\s+(?:me\s+)?an?\s+(?:interactive\s+)?(?:app|game|calculator|tool|timer|widget)|playable\s+game|tic[- ]?tac[- ]?toe|budget\s+calculator|pomodoro\s+timer)\b/i,
  },
]);

const SKILL_INFERENCE_RULES = Object.freeze([
  {
    id: 'interactive-game-builder',
    re: /\b(?:tic[- ]?tac[- ]?toe|snake\s+game|memory\s+match|interactive\s+game|playable\s+game)\b/i,
  },
  {
    id: 'interactive-tool-builder',
    re: /\b(?:budget\s+calculator|pomodoro\s+timer|todo\s+checklist|interactive\s+(?:tool|calculator|widget|app))\b/i,
  },
  {
    id: 'code-verify-and-repair',
    re: /\b(?:unit\s+tests?|fix\s+the\s+bug|repair\s+the\s+code|debug\s+this|verify\s+tests?)\b/i,
  },
  {
    id: 'web-search',
    re: /\b(?:search\s+the\s+web|look\s+up\s+latest|current\s+news|live\s+web\s+search)\b/i,
  },
]);

const GAME_APP_RE = /\b(?:tic[- ]?tac[- ]?toe|snake|memory[- ]match|game)\b/i;
const TOOL_APP_RE = /\b(?:budget[- ]calculator|calculator|pomodoro|timer|todo|checklist|tool)\b/i;

const GOAL_EXTRACT_RES = [
  /\b(?:my\s+goal\s+is\s+to|i(?:'m|\s+am)\s+trying\s+to|i\s+want\s+to|i\s+need\s+to|help\s+me(?:\s+to)?|i(?:'m|\s+am)\s+working\s+on|i(?:'m|\s+am)\s+planning\s+to|trying\s+to)\s+([^.!?\n]{8,140})/i,
  /\b(build\s+(?:me\s+)?an?\s+[^.!?\n]{6,110}|lower\s+my\s+[^.!?\n]{4,100}|save\s+money\s+on\s+[^.!?\n]{4,100}|prepare\s+for\s+[^.!?\n]{4,100}|plan\s+(?:a|my|our)\s+[^.!?\n]{5,100})/i,
];

const TRIVIAL_GREETING_RE =
  /^(?:hi|hello|hey|thanks|thank\s+you|ok|okay|yes|no|sure|good\s+morning|good\s+evening)[!.\s]*$/i;

function countRegexHits(text, globalRe) {
  if (!text) return 0;
  const re = new RegExp(globalRe.source, globalRe.flags);
  const m = text.match(re);
  if (!m) return 0;
  return new Set(m.map((x) => x.toLowerCase().trim())).size;
}

function inferFolderFromText(text) {
  let best = 'general';
  let bestScore = 0;
  const order = ['health', 'bills', 'recipes', 'work'];
  for (let i = 0; i < order.length; i++) {
    const folder = order[i];
    const score =
      countRegexHits(text, FOLDER_SIGNALS[folder]) +
      (folder === 'work' && text.includes('```') ? 2 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = folder;
    }
  }
  return bestScore > 0 ? best : 'general';
}

function extractGoalSnippet(userText) {
  if (!userText || TRIVIAL_GREETING_RE.test(userText.trim())) return '';
  for (let i = 0; i < GOAL_EXTRACT_RES.length; i++) {
    const m = userText.match(GOAL_EXTRACT_RES[i]);
    if (m && m[1]) {
      const candidate = cleanSingleLine(m[1].replace(/^to\s+/i, ''), MAX_GOAL_CHARS);
      if (candidate.length >= 8 && !candidate.includes('[REDACTED')) {
        return candidate;
      }
      if (candidate.length >= 8) {
        // Keep scrubbed goal cleanly without raw secrets
        return candidate;
      }
    }
  }
  return '';
}

// ---------------------------------------------------------------------------
// 4. Episodic Interaction Extraction
// ---------------------------------------------------------------------------

/**
 * Extracts a scrubbed episodic memory summary from a conversation thread.
 * Skips temporary or empty threads by returning null.
 *
 * @param {object} thread
 * @returns {object | null}
 */
export function extractEpisodeFromThread(thread) {
  if (!isPlainObject(thread)) return null;

  // Skip temporary / incognito threads
  if (
    thread.temporary === true ||
    thread.isTemporary === true ||
    (typeof thread.id === 'string' && thread.id.startsWith('temp_'))
  ) {
    return null;
  }

  if (!Array.isArray(thread.messages) || thread.messages.length === 0) {
    return null;
  }

  let redactedCount = 0;
  const userTexts = [];
  const allTexts = [];
  const skillsSet = new Set();
  const appTypes = new Set();
  let nonEmptyMessages = 0;
  let latestMsgTs = 0;

  if (Array.isArray(thread.skillsUsed)) {
    for (let i = 0; i < thread.skillsUsed.length; i++) {
      const sk = cleanSingleLine(thread.skillsUsed[i], 48);
      if (sk) skillsSet.add(sk);
    }
  }

  for (let i = 0; i < thread.messages.length; i++) {
    const msg = thread.messages[i];
    if (!isPlainObject(msg)) continue;

    if (Array.isArray(msg.skillsUsed)) {
      for (let j = 0; j < msg.skillsUsed.length; j++) {
        const sk = cleanSingleLine(msg.skillsUsed[j], 48);
        if (sk) skillsSet.add(sk);
      }
    }
    if (isPlainObject(msg.appArtifact)) {
      if (typeof msg.appArtifact.skillId === 'string') {
        const sk = cleanSingleLine(msg.appArtifact.skillId, 48);
        if (sk) skillsSet.add(sk);
      }
      if (typeof msg.appArtifact.templateId === 'string') {
        const tpl = cleanSingleLine(msg.appArtifact.templateId, 48);
        if (tpl) {
          skillsSet.add(tpl);
          appTypes.add(tpl);
        }
      }
    }
    if (Array.isArray(msg.trace)) {
      for (let j = 0; j < msg.trace.length; j++) {
        const step = msg.trace[j];
        if (isPlainObject(step) && typeof step.skillId === 'string') {
          const sk = cleanSingleLine(step.skillId, 48);
          if (sk) skillsSet.add(sk);
        }
      }
    }

    const rawContent =
      typeof msg.content === 'string'
        ? msg.content
        : typeof msg.text === 'string'
          ? msg.text
          : '';
    const trimmed = rawContent.trim();
    if (!trimmed) continue;

    nonEmptyMessages += 1;
    const msgTs = Number(msg.ts || msg.createdAt || 0);
    if (Number.isFinite(msgTs) && msgTs > latestMsgTs) {
      latestMsgTs = msgTs;
    }

    const { cleaned, redactedCount: hits } = redactSensitiveText(trimmed);
    redactedCount += hits;
    const normalized = cleanSingleLine(cleaned, 1200);
    if (!normalized) continue;

    allTexts.push(normalized);
    if (msg.role === 'user' || !msg.role) {
      userTexts.push(normalized);
    }
  }

  if (nonEmptyMessages === 0 || allTexts.length === 0) {
    return null;
  }

  const rawTitle = typeof thread.title === 'string' ? thread.title : '';
  const titleScrub = redactSensitiveText(rawTitle);
  redactedCount += titleScrub.redactedCount;
  let title = cleanSingleLine(titleScrub.cleaned, MAX_TITLE_CHARS);
  if (!title || /^new\s+conversation$/i.test(title)) {
    const fallbackSeed = userTexts[0] || allTexts[0] || 'Conversation';
    title = cleanSingleLine(fallbackSeed, 64);
  }

  const combinedText = `${title}\n${allTexts.join('\n')}`.slice(0, 6000);
  const userCombined = `${title}\n${userTexts.join('\n')}`.slice(0, 4000);

  const explicitFolder =
    typeof thread.folder === 'string' && VALID_FOLDERS.has(thread.folder)
      ? thread.folder
      : 'general';
  const inferredFolder = inferFolderFromText(combinedText);
  const folder = explicitFolder !== 'general' ? explicitFolder : inferredFolder;

  // Topics
  const topics = [];
  const topicSeen = new Set();
  for (let i = 0; i < TOPIC_RULES.length && topics.length < 6; i++) {
    const rule = TOPIC_RULES[i];
    if (countRegexHits(combinedText, rule.re) > 0 && !topicSeen.has(rule.label)) {
      topicSeen.add(rule.label);
      topics.push(rule.label);
    }
  }
  if (topics.length === 0 && folder !== 'general') {
    const folderTopicMap = {
      bills: 'bills & budgeting',
      health: 'health & medical',
      recipes: 'meals & groceries',
      work: 'coding & web apps',
    };
    if (folderTopicMap[folder]) topics.push(folderTopicMap[folder]);
  }

  // Skills inference from scrubbed text (in addition to explicit metadata)
  for (let i = 0; i < SKILL_INFERENCE_RULES.length; i++) {
    if (SKILL_INFERENCE_RULES[i].re.test(combinedText)) {
      skillsSet.add(SKILL_INFERENCE_RULES[i].id);
    }
  }
  const skillsUsed = Array.from(skillsSet).slice(0, 8);

  // Style signals (from user utterances primarily)
  const styleSignals = [];
  for (let i = 0; i < STYLE_SIGNAL_RULES.length; i++) {
    const rule = STYLE_SIGNAL_RULES[i];
    if (rule.re.test(userCombined)) {
      styleSignals.push(rule.id);
    }
  }

  // Goals from user messages
  const goals = [];
  for (let i = 0; i < userTexts.length && goals.length < 4; i++) {
    const g = extractGoalSnippet(userTexts[i]);
    if (g && !goals.some((prev) => computeTokenJaccard(prev, g) >= 0.72)) {
      goals.push(g);
    }
  }
  if (goals.length === 0 && userTexts.length > 0) {
    const firstSubstantive = userTexts.find(
      (t) => t.length >= 14 && !TRIVIAL_GREETING_RE.test(t)
    );
    if (firstSubstantive) {
      goals.push(cleanSingleLine(firstSubstantive, MAX_GOAL_CHARS));
    }
  }

  // Concise scrubbed plain-English summary
  const summaryParts = [];
  if (title) summaryParts.push(title);
  if (goals.length > 0 && computeTokenJaccard(title, goals[0]) < 0.65) {
    summaryParts.push(`Focus: ${goals[0]}`);
  }
  if (topics.length > 0) {
    summaryParts.push(`Topics: ${topics.slice(0, 3).join(', ')}`);
  } else if (appTypes.size > 0) {
    summaryParts.push(`Built: ${Array.from(appTypes).slice(0, 2).join(', ')}`);
  }
  const summaryScrub = redactSensitiveText(summaryParts.join(' — '));
  redactedCount += summaryScrub.redactedCount;
  const summary = cleanSingleLine(summaryScrub.cleaned, MAX_SUMMARY_CHARS);

  const threadId =
    typeof thread.id === 'string' && thread.id.trim()
      ? cleanSingleLine(thread.id, 80)
      : makeSafeId('ep', `${title}_${latestMsgTs || 0}`, 64);

  const rawUpdatedAt = Number(thread.updatedAt || thread.createdAt || latestMsgTs);
  const updatedAt =
    Number.isFinite(rawUpdatedAt) && rawUpdatedAt > 0 ? Math.floor(rawUpdatedAt) : Date.now();

  return {
    threadId,
    title,
    folder,
    updatedAt,
    messageCount: nonEmptyMessages,
    topics,
    skillsUsed,
    goals,
    styleSignals,
    summary,
    redactedCount,
  };
}

// ---------------------------------------------------------------------------
// 5. Preference Slot Detection (Contradiction Resolution)
// ---------------------------------------------------------------------------

function inferPreferenceSlot(text, explicitKey = null, explicitVal = null) {
  if (explicitKey && explicitVal) {
    return { key: String(explicitKey), value: String(explicitVal) };
  }
  const s = String(text ?? '');
  if (/\bdark\s+(?:mode|theme)\b/i.test(s)) {
    return { key: 'ui:theme', value: 'dark' };
  }
  if (/\blight\s+(?:mode|theme)\b/i.test(s)) {
    return { key: 'ui:theme', value: 'light' };
  }
  if (/\b(?:extra[- ]?large|xlarge|a\+\+)\b/i.test(s)) {
    return { key: 'ui:textSize', value: 'xlarge' };
  }
  if (/\b(?:large\s+(?:text|font|print)|a\+)\b/i.test(s)) {
    return { key: 'ui:textSize', value: 'large' };
  }
  if (/\b(?:standard|normal|default)\s+(?:text|font)\s*size\b/i.test(s)) {
    return { key: 'ui:textSize', value: 'normal' };
  }
  if (/\b(?:concise|brief|short\s+steps?|bullet\s+points?)\b/i.test(s)) {
    return { key: 'style:depth', value: 'concise' };
  }
  if (/\b(?:detailed|thorough|comprehensive|deep\s+dive)\b/i.test(s)) {
    return { key: 'style:depth', value: 'detailed' };
  }
  if (/\b(?:plain[- ]english|without\s+(?:technical|medical|any)?\s*jargon|no\s+jargon)\b/i.test(s)) {
    return { key: 'style:clarity', value: 'plain-english' };
  }
  if (/\b(?:technical\s+engineering|deep\s+technical)\b/i.test(s)) {
    return { key: 'style:clarity', value: 'technical' };
  }
  if (/\bfahrenheit\b/i.test(s)) {
    return { key: 'units:temp', value: 'fahrenheit' };
  }
  if (/\bcelsius\b/i.test(s)) {
    return { key: 'units:temp', value: 'celsius' };
  }
  return { key: explicitKey || null, value: explicitVal || null };
}

// ---------------------------------------------------------------------------
// 6. State Sanitizer (Prototype-Pollution Safe)
// ---------------------------------------------------------------------------

function normalizeStringArray(arr, maxItems, maxItemChars, scrub = false) {
  if (!Array.isArray(arr)) return [];
  const out = [];
  const seen = new Set();
  for (let i = 0; i < arr.length && out.length < maxItems; i++) {
    if (typeof arr[i] !== 'string') continue;
    const raw = scrub ? redactSensitiveText(arr[i]).cleaned : arr[i];
    const clean = cleanSingleLine(raw, maxItemChars);
    if (!clean) continue;
    const lower = clean.toLowerCase();
    if (seen.has(lower)) continue;
    seen.add(lower);
    out.push(clean);
  }
  return out;
}

function normalizeInsightRecord(raw, idx) {
  if (!isPlainObject(raw)) return null;
  const rawText = hasOwnSafe(raw, 'text') && typeof raw.text === 'string' ? raw.text : '';
  const scrubbed = redactSensitiveText(rawText).cleaned;
  const text = cleanSingleLine(scrubbed, MAX_INSIGHT_CHARS);
  if (!text) return null;

  const rawCat = hasOwnSafe(raw, 'category') && typeof raw.category === 'string' ? raw.category : '';
  const category = VALID_CATEGORIES.has(rawCat) ? rawCat : 'preferences';

  const rawKey =
    hasOwnSafe(raw, 'preferenceKey') && typeof raw.preferenceKey === 'string'
      ? cleanSingleLine(raw.preferenceKey, 48)
      : null;
  const rawVal =
    hasOwnSafe(raw, 'preferenceValue') && typeof raw.preferenceValue === 'string'
      ? cleanSingleLine(raw.preferenceValue, 48)
      : null;
  const slot = inferPreferenceSlot(text, rawKey, rawVal);

  const createdAt = hasOwnSafe(raw, 'createdAt')
    ? clampInt(raw.createdAt, 0, Number.MAX_SAFE_INTEGER, 0)
    : 0;
  const updatedAt = hasOwnSafe(raw, 'updatedAt')
    ? clampInt(raw.updatedAt, 0, Number.MAX_SAFE_INTEGER, createdAt)
    : createdAt;

  const id =
    hasOwnSafe(raw, 'id') && typeof raw.id === 'string' && raw.id.trim()
      ? cleanSingleLine(raw.id, 64)
      : makeSafeId('ins', `${category}_${text}_${idx}`, 64);

  const supersededBy =
    hasOwnSafe(raw, 'supersededBy') &&
    typeof raw.supersededBy === 'string' &&
    raw.supersededBy.trim()
      ? cleanSingleLine(raw.supersededBy, 64)
      : null;

  const source =
    hasOwnSafe(raw, 'source') && raw.source === 'llm' ? 'llm' : 'offline';

  return {
    id,
    category,
    text,
    preferenceKey: slot.key,
    preferenceValue: slot.value,
    importance: clampNumber(hasOwnSafe(raw, 'importance') ? raw.importance : 0.65, 0.1, 1.0, 0.65),
    confidence: clampNumber(hasOwnSafe(raw, 'confidence') ? raw.confidence : 0.75, 0.1, 1.0, 0.75),
    evidenceCount: clampInt(hasOwnSafe(raw, 'evidenceCount') ? raw.evidenceCount : 1, 1, 10000, 1),
    pinned: Boolean(hasOwnSafe(raw, 'pinned') && raw.pinned === true),
    source,
    createdAt,
    updatedAt,
    supersededBy,
  };
}

function normalizeEpisodeRecord(raw) {
  if (!isPlainObject(raw)) return null;
  const threadId =
    hasOwnSafe(raw, 'threadId') && typeof raw.threadId === 'string'
      ? cleanSingleLine(raw.threadId, 80)
      : '';
  if (!threadId || threadId.startsWith('temp_')) return null;

  const title = cleanSingleLine(
    redactSensitiveText(hasOwnSafe(raw, 'title') ? raw.title : '').cleaned,
    MAX_TITLE_CHARS
  );
  const summary = cleanSingleLine(
    redactSensitiveText(hasOwnSafe(raw, 'summary') ? raw.summary : '').cleaned,
    MAX_SUMMARY_CHARS
  );
  if (!title && !summary) return null;

  const rawFolder =
    hasOwnSafe(raw, 'folder') && typeof raw.folder === 'string' ? raw.folder : 'general';
  const folder = VALID_FOLDERS.has(rawFolder) ? rawFolder : 'general';

  return {
    threadId,
    title: title || cleanSingleLine(summary, 64),
    folder,
    updatedAt: hasOwnSafe(raw, 'updatedAt')
      ? clampInt(raw.updatedAt, 0, Number.MAX_SAFE_INTEGER, 0)
      : 0,
    messageCount: hasOwnSafe(raw, 'messageCount')
      ? clampInt(raw.messageCount, 0, 100000, 0)
      : 0,
    topics: normalizeStringArray(hasOwnSafe(raw, 'topics') ? raw.topics : [], 6, 48, true),
    skillsUsed: normalizeStringArray(
      hasOwnSafe(raw, 'skillsUsed') ? raw.skillsUsed : [],
      8,
      48,
      false
    ),
    goals: normalizeStringArray(
      hasOwnSafe(raw, 'goals') ? raw.goals : [],
      4,
      MAX_GOAL_CHARS,
      true
    ),
    styleSignals: normalizeStringArray(
      hasOwnSafe(raw, 'styleSignals') ? raw.styleSignals : [],
      8,
      32,
      false
    ),
    summary: summary || title,
  };
}

function normalizeJournalRecord(raw, idx) {
  if (!isPlainObject(raw)) return null;
  const summary = cleanSingleLine(
    redactSensitiveText(hasOwnSafe(raw, 'summary') ? raw.summary : '').cleaned,
    MAX_JOURNAL_SUMMARY_CHARS
  );
  const ts = hasOwnSafe(raw, 'ts') ? clampInt(raw.ts, 0, Number.MAX_SAFE_INTEGER, 0) : 0;
  const id =
    hasOwnSafe(raw, 'id') && typeof raw.id === 'string' && raw.id.trim()
      ? cleanSingleLine(raw.id, 64)
      : makeSafeId('jrn', `${ts}_${idx}`, 64);

  return {
    id,
    ts,
    threadsReviewed: hasOwnSafe(raw, 'threadsReviewed')
      ? clampInt(raw.threadsReviewed, 0, 100000, 0)
      : 0,
    insightsAdded: hasOwnSafe(raw, 'insightsAdded')
      ? clampInt(raw.insightsAdded, 0, 10000, 0)
      : 0,
    duplicatesMerged: hasOwnSafe(raw, 'duplicatesMerged')
      ? clampInt(raw.duplicatesMerged, 0, 10000, 0)
      : 0,
    supersededCount: hasOwnSafe(raw, 'supersededCount')
      ? clampInt(raw.supersededCount, 0, 10000, 0)
      : 0,
    redactedPatterns: hasOwnSafe(raw, 'redactedPatterns')
      ? clampInt(raw.redactedPatterns, 0, 100000, 0)
      : 0,
    summary: summary || 'Completed memory review cycle.',
  };
}

/**
 * Strictly validates and bounds loaded/restored dream state, rejecting
 * prototype pollution (`__proto__`, `constructor`, `prototype`) and capping
 * all arrays and string lengths.
 *
 * @param {unknown} raw
 * @returns {object}
 */
export function normalizeDreamState(raw) {
  if (!isPlainObject(raw)) {
    return {
      enabled: false,
      scheduleHour: 2,
      lastRunAt: 0,
      totalCycles: 0,
      insights: [],
      episodes: [],
      journal: [],
    };
  }

  const enabled = hasOwnSafe(raw, 'enabled') ? Boolean(raw.enabled) : false;
  const scheduleHour = hasOwnSafe(raw, 'scheduleHour')
    ? clampInt(raw.scheduleHour, 0, 23, 2)
    : 2;
  const lastRunAt = hasOwnSafe(raw, 'lastRunAt')
    ? clampInt(raw.lastRunAt, 0, Number.MAX_SAFE_INTEGER, 0)
    : 0;
  const totalCycles = hasOwnSafe(raw, 'totalCycles')
    ? clampInt(raw.totalCycles, 0, 1000000, 0)
    : 0;

  const insights = [];
  if (hasOwnSafe(raw, 'insights') && Array.isArray(raw.insights)) {
    const seenIds = new Set();
    for (let i = 0; i < raw.insights.length && insights.length < MAX_INSIGHTS; i++) {
      const item = normalizeInsightRecord(raw.insights[i], i);
      if (!item || seenIds.has(item.id)) continue;
      seenIds.add(item.id);
      insights.push(item);
    }
  }

  const episodes = [];
  if (hasOwnSafe(raw, 'episodes') && Array.isArray(raw.episodes)) {
    const seenThreads = new Set();
    for (let i = 0; i < raw.episodes.length && episodes.length < MAX_EPISODES; i++) {
      const ep = normalizeEpisodeRecord(raw.episodes[i]);
      if (!ep || seenThreads.has(ep.threadId)) continue;
      seenThreads.add(ep.threadId);
      episodes.push(ep);
    }
  }

  const journal = [];
  if (hasOwnSafe(raw, 'journal') && Array.isArray(raw.journal)) {
    const seenIds = new Set();
    for (let i = 0; i < raw.journal.length && journal.length < MAX_JOURNAL_ENTRIES; i++) {
      const entry = normalizeJournalRecord(raw.journal[i], i);
      if (!entry || seenIds.has(entry.id)) continue;
      seenIds.add(entry.id);
      journal.push(entry);
    }
  }

  return {
    enabled,
    scheduleHour,
    lastRunAt,
    totalCycles,
    insights,
    episodes,
    journal,
  };
}

// ---------------------------------------------------------------------------
// 7. BM25 + Recency + Importance Hybrid Retrieval
// ---------------------------------------------------------------------------

function normalizeManualEntry(entry, idx, nowMs, { scrub = false } = {}) {
  if (typeof entry === 'string') {
    const raw = scrub ? redactSensitiveText(entry).cleaned : entry;
    const text = cleanSingleLine(raw, 240);
    if (!text) return null;
    return {
      id: makeSafeId('man', `${text}_${idx}`, 64),
      source: 'manual',
      text,
      indexText: text,
      category: 'manual',
      importance: 0.95,
      pinned: true,
      createdAt: nowMs,
    };
  }
  if (!isPlainObject(entry)) return null;
  const rawText = hasOwnSafe(entry, 'text') && typeof entry.text === 'string' ? entry.text : '';
  const scrubbed = scrub ? redactSensitiveText(rawText).cleaned : rawText;
  const text = cleanSingleLine(scrubbed, 240);
  if (!text) return null;
  const id =
    hasOwnSafe(entry, 'id') && typeof entry.id === 'string' && entry.id.trim()
      ? cleanSingleLine(entry.id, 64)
      : makeSafeId('man', `${text}_${idx}`, 64);
  const createdAt = hasOwnSafe(entry, 'createdAt')
    ? clampInt(entry.createdAt, 0, Number.MAX_SAFE_INTEGER, nowMs)
    : nowMs;
  const category =
    hasOwnSafe(entry, 'category') && typeof entry.category === 'string' && entry.category.trim()
      ? cleanSingleLine(entry.category, 32)
      : 'manual';
  const importance = hasOwnSafe(entry, 'importance')
    ? clampNumber(entry.importance, 0.1, 1.0, 0.95)
    : 0.95;
  const pinned = hasOwnSafe(entry, 'pinned') ? Boolean(entry.pinned) : true;

  return {
    id,
    source: 'manual',
    text,
    indexText: text,
    category,
    importance,
    pinned,
    createdAt,
  };
}

const SOURCE_WEIGHT = Object.freeze({
  manual: 1.35,
  dream: 1.0,
  episode: 0.72,
});

const SOURCE_TIE_ORDER = Object.freeze({
  manual: 3,
  dream: 2,
  episode: 1,
});

/**
 * Ranks active manual notes, non-superseded dream insights, and recent
 * episode summaries using Okapi BM25 lexical overlap + exponential recency
 * decay (half-life ~21 days) + importance + pinned boost.
 *
 * @param {string} query
 * @param {{ manualMemories?: Array, dreamState?: object, now?: number, topK?: number }} [options]
 * @returns {Array<{ id: string, source: 'manual' | 'dream' | 'episode', text: string, category: string, score: number, createdAt: number }>}
 */
export function retrieveRelevantMemories(
  query = '',
  {
    manualMemories = [],
    dreamState = DEFAULT_DREAM_STATE,
    now = Date.now(),
    topK = 6,
  } = {}
) {
  const limit = clampInt(topK, 0, 50, 6);
  if (limit === 0) return [];

  const nowMs = Number.isFinite(now) ? now : Date.now();
  const safeState = isPlainObject(dreamState) ? dreamState : DEFAULT_DREAM_STATE;
  const rawInsights =
    hasOwnSafe(safeState, 'insights') && Array.isArray(safeState.insights)
      ? safeState.insights
      : [];
  const rawEpisodes =
    hasOwnSafe(safeState, 'episodes') && Array.isArray(safeState.episodes)
      ? safeState.episodes
      : [];
  const docs = [];

  if (Array.isArray(manualMemories)) {
    const cap = Math.min(manualMemories.length, 80);
    for (let i = 0; i < cap; i++) {
      const m = normalizeManualEntry(manualMemories[i], i, nowMs);
      if (m) docs.push(m);
    }
  }

  const insCap = Math.min(rawInsights.length, MAX_INSIGHTS);
  for (let i = 0; i < insCap; i++) {
    const ins = rawInsights[i];
    if (!isPlainObject(ins)) continue;
    if (hasOwnSafe(ins, 'supersededBy') && ins.supersededBy) continue;
    const text =
      hasOwnSafe(ins, 'text') && typeof ins.text === 'string'
        ? cleanSingleLine(ins.text, MAX_INSIGHT_CHARS)
        : '';
    if (!text) continue;
    const rawCat =
      hasOwnSafe(ins, 'category') && typeof ins.category === 'string' ? ins.category : '';
    const category = VALID_CATEGORIES.has(rawCat) ? rawCat : 'preferences';
    const id =
      hasOwnSafe(ins, 'id') && typeof ins.id === 'string' && ins.id.trim()
        ? cleanSingleLine(ins.id, 64)
        : makeSafeId('ins', `${category}_${text}_${i}`, 64);
    const createdAt = hasOwnSafe(ins, 'updatedAt') && Number.isFinite(Number(ins.updatedAt))
      ? Number(ins.updatedAt)
      : hasOwnSafe(ins, 'createdAt') && Number.isFinite(Number(ins.createdAt))
        ? Number(ins.createdAt)
        : nowMs;
    docs.push({
      id,
      source: 'dream',
      text,
      indexText: `${category} ${text}`,
      category,
      importance: clampNumber(hasOwnSafe(ins, 'importance') ? ins.importance : 0.65, 0.1, 1.0, 0.65),
      pinned: Boolean(hasOwnSafe(ins, 'pinned') && ins.pinned === true),
      createdAt,
    });
  }

  const epCap = Math.min(rawEpisodes.length, MAX_EPISODES);
  for (let i = 0; i < epCap; i++) {
    const ep = rawEpisodes[i];
    if (!isPlainObject(ep)) continue;
    const threadId =
      hasOwnSafe(ep, 'threadId') && typeof ep.threadId === 'string'
        ? cleanSingleLine(ep.threadId, 80)
        : '';
    if (!threadId || threadId.startsWith('temp_')) continue;
    const summary =
      hasOwnSafe(ep, 'summary') && typeof ep.summary === 'string'
        ? cleanSingleLine(ep.summary, MAX_SUMMARY_CHARS)
        : '';
    if (!summary) continue;
    const title =
      hasOwnSafe(ep, 'title') && typeof ep.title === 'string'
        ? cleanSingleLine(ep.title, MAX_TITLE_CHARS)
        : '';
    const topicsStr =
      hasOwnSafe(ep, 'topics') && Array.isArray(ep.topics) ? ep.topics.join(' ') : '';
    const goalsStr =
      hasOwnSafe(ep, 'goals') && Array.isArray(ep.goals) ? ep.goals.join(' ') : '';
    const skillsStr =
      hasOwnSafe(ep, 'skillsUsed') && Array.isArray(ep.skillsUsed)
        ? ep.skillsUsed.join(' ')
        : '';
    const folder =
      hasOwnSafe(ep, 'folder') && typeof ep.folder === 'string' && VALID_FOLDERS.has(ep.folder)
        ? ep.folder
        : 'general';
    const updatedAt =
      hasOwnSafe(ep, 'updatedAt') && Number.isFinite(Number(ep.updatedAt))
        ? Number(ep.updatedAt)
        : nowMs;
    docs.push({
      id: threadId,
      source: 'episode',
      text: summary,
      indexText: `${title} ${summary} ${topicsStr} ${goalsStr} ${skillsStr}`,
      category: folder,
      importance: 0.45,
      pinned: false,
      createdAt: updatedAt,
    });
  }

  if (docs.length === 0) return [];

  const queryTokens = tokenize(typeof query === 'string' ? query : '', {
    dropStopwords: true,
  });
  const uniqueQueryTokens = Array.from(new Set(queryTokens));
  const hasQuery = uniqueQueryTokens.length > 0;

  // Build lightweight corpus stats for BM25 only when query is non-empty
  let avgDocLen = 1;
  const df = new Map();
  const docTermFreqs = new Array(docs.length);
  const docLengths = new Array(docs.length);

  if (hasQuery) {
    let totalLen = 0;
    for (let i = 0; i < docs.length; i++) {
      const tokens = tokenize(docs[i].indexText, { dropStopwords: true });
      docLengths[i] = tokens.length;
      totalLen += tokens.length;
      const tfMap = new Map();
      for (let j = 0; j < tokens.length; j++) {
        const t = tokens[j];
        tfMap.set(t, (tfMap.get(t) || 0) + 1);
      }
      docTermFreqs[i] = tfMap;
      for (const term of tfMap.keys()) {
        df.set(term, (df.get(term) || 0) + 1);
      }
    }
    avgDocLen = Math.max(1, totalLen / docs.length);
  }

  const N = docs.length;
  const k1 = 1.2;
  const b = 0.75;
  const scored = new Array(N);

  for (let i = 0; i < N; i++) {
    const doc = docs[i];
    const sourceWeight = SOURCE_WEIGHT[doc.source] || 1.0;
    const ageMs = Math.max(0, nowMs - (doc.createdAt || nowMs));
    const recency = Math.pow(0.5, ageMs / RECENCY_HALF_LIFE_MS);
    const pinnedBoost = doc.pinned ? 0.35 : 0;

    let score = 0;
    if (hasQuery) {
      const tfMap = docTermFreqs[i];
      const dl = docLengths[i] || 1;
      let bm25 = 0;
      let matchedTerms = 0;
      for (let j = 0; j < uniqueQueryTokens.length; j++) {
        const qt = uniqueQueryTokens[j];
        const tf = tfMap.get(qt) || 0;
        if (tf === 0) continue;
        matchedTerms += 1;
        const docFreq = df.get(qt) || 0;
        const idf = Math.log(1 + (N - docFreq + 0.5) / (docFreq + 0.5));
        const denom = tf + k1 * (1 - b + b * (dl / avgDocLen));
        bm25 += idf * ((tf * (k1 + 1)) / denom);
      }
      const coverage = matchedTerms / uniqueQueryTokens.length;
      const bm25Norm = bm25 > 0 ? bm25 / (bm25 + 1.15) : 0;
      const lexicalScore = (bm25Norm * 4.5 + coverage * 1.2) * (0.85 + 0.15 * sourceWeight);
      const priorScore = (0.32 * doc.importance + 0.24 * recency + pinnedBoost) * sourceWeight;
      score = lexicalScore + priorScore;
    } else {
      score = (0.45 * doc.importance + 0.35 * recency + pinnedBoost) * sourceWeight;
    }

    scored[i] = {
      id: doc.id,
      source: doc.source,
      text: doc.text,
      category: doc.category,
      score: Math.round(score * 10000) / 10000,
      createdAt: doc.createdAt,
    };
  }

  scored.sort(
    (a, bItem) =>
      bItem.score - a.score ||
      (SOURCE_TIE_ORDER[bItem.source] || 0) - (SOURCE_TIE_ORDER[a.source] || 0) ||
      bItem.createdAt - a.createdAt ||
      (a.id < bItem.id ? -1 : a.id > bItem.id ? 1 : 0)
  );

  // Scrub only the final top-K returned items so privacy is preserved at < 1 ms latency
  const top = scored.slice(0, limit);
  for (let i = 0; i < top.length; i++) {
    top[i].text = cleanSingleLine(redactSensitiveText(top[i].text).cleaned, 240);
  }
  return top;
}

// ---------------------------------------------------------------------------
// 8. Nightly Schedule Evaluator
// ---------------------------------------------------------------------------

function formatHour12(hour24) {
  const h = clampInt(hour24, 0, 23, 2);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:00 ${suffix}`;
}

/**
 * Evaluates whether a nightly dreaming / memory consolidation cycle is due.
 * Returns true ONLY when `dreamState.enabled === true` AND:
 * - For prior runs (`lastRunAt > 0`): at least 18 hours have passed since
 *   `lastRunAt` AND (`localHour >= scheduleHour` OR `> 24 hours` have passed),
 * - Or for first-ever run (`lastRunAt === 0`): threads are present (or local
 *   hour `>= scheduleHour` when thread count is not explicitly supplied).
 *
 * @param {object} dreamState
 * @param {number} [now]
 * @param {{ threadCount?: number, hasThreads?: boolean, threads?: Array }} [options]
 * @returns {boolean}
 */
export function isNightlyDreamDue(dreamState, now = Date.now(), options = {}) {
  if (!isPlainObject(dreamState) || dreamState.enabled !== true) {
    return false;
  }

  const nowMs = Number.isFinite(now) ? now : Date.now();
  const scheduleHour = clampInt(
    hasOwnSafe(dreamState, 'scheduleHour') ? dreamState.scheduleHour : 2,
    0,
    23,
    2
  );
  const lastRunAt = hasOwnSafe(dreamState, 'lastRunAt')
    ? clampInt(dreamState.lastRunAt, 0, Number.MAX_SAFE_INTEGER, 0)
    : 0;
  const localHour = new Date(nowMs).getHours();

  const opts = isPlainObject(options) ? options : {};
  const explicitThreadsProvided =
    typeof opts.threadCount === 'number' ||
    typeof opts.hasThreads === 'boolean' ||
    Array.isArray(opts.threads);
  const hasThreads =
    typeof opts.threadCount === 'number'
      ? opts.threadCount > 0
      : typeof opts.hasThreads === 'boolean'
        ? opts.hasThreads
        : Array.isArray(opts.threads)
          ? opts.threads.some((t) => isPlainObject(t) && !t.temporary && Array.isArray(t.messages) && t.messages.length > 0)
          : Array.isArray(dreamState.episodes) && dreamState.episodes.length > 0;

  if (lastRunAt === 0) {
    if (explicitThreadsProvided) {
      return hasThreads;
    }
    if (hasThreads) return true;
    return localHour >= scheduleHour;
  }

  const elapsed = nowMs - lastRunAt;
  if (elapsed < NIGHTLY_COOLDOWN_MS) {
    return false;
  }
  if (elapsed > OVERDUE_DREAM_MS) {
    return true;
  }
  return localHour >= scheduleHour;
}

/**
 * Returns a calm plain-English label for the next scheduled nightly dream run.
 *
 * @param {object} dreamState
 * @param {number} [now]
 * @returns {string}
 */
export function getNextDreamTimeLabel(dreamState, now = Date.now()) {
  if (!isPlainObject(dreamState) || dreamState.enabled !== true) {
    return 'Disabled (turn on to enable)';
  }

  const nowMs = Number.isFinite(now) ? now : Date.now();
  const scheduleHour = clampInt(
    hasOwnSafe(dreamState, 'scheduleHour') ? dreamState.scheduleHour : 2,
    0,
    23,
    2
  );
  const lastRunAt = hasOwnSafe(dreamState, 'lastRunAt')
    ? clampInt(dreamState.lastRunAt, 0, Number.MAX_SAFE_INTEGER, 0)
    : 0;
  const timeStr = formatHour12(scheduleHour);
  const localHour = new Date(nowMs).getHours();
  const isNightHour = scheduleHour >= 18 || scheduleHour < 5;

  if (lastRunAt > 0) {
    const elapsed = nowMs - lastRunAt;
    if (elapsed >= NIGHTLY_COOLDOWN_MS && (elapsed > OVERDUE_DREAM_MS || localHour >= scheduleHour)) {
      return `Ready now (nightly at ${timeStr})`;
    }
    if (elapsed < NIGHTLY_COOLDOWN_MS) {
      // Ran recently; describe next cycle naturally
      if (scheduleHour < 5 && localHour >= 12) {
        return `Tonight at ${timeStr}`;
      }
      if (scheduleHour >= 18 && localHour < scheduleHour && nowMs + (scheduleHour - localHour) * 3600000 - lastRunAt >= NIGHTLY_COOLDOWN_MS) {
        return `Tonight at ${timeStr}`;
      }
      return `Tomorrow at ${timeStr}`;
    }
  }

  if (isNightHour) {
    return `Tonight at ${timeStr}`;
  }
  return localHour < scheduleHour ? `Today at ${timeStr}` : `Tomorrow at ${timeStr}`;
}

// ---------------------------------------------------------------------------
// 9. Nightly Dreaming / Memory Consolidation Engine
// ---------------------------------------------------------------------------

function discoverOfflineCandidates(episodes, settings, nowMs) {
  const candidates = [];
  const pushCandidate = (spec) => {
    const scrubbed = redactSensitiveText(spec.text);
    const text = cleanSingleLine(scrubbed.cleaned, MAX_INSIGHT_CHARS);
    if (!text) return;
    const slot = inferPreferenceSlot(text, spec.preferenceKey || null, spec.preferenceValue || null);
    candidates.push({
      category: VALID_CATEGORIES.has(spec.category) ? spec.category : 'preferences',
      text,
      preferenceKey: slot.key,
      preferenceValue: slot.value,
      importance: clampNumber(spec.importance ?? 0.7, 0.1, 1.0, 0.7),
      confidence: clampNumber(spec.confidence ?? 0.8, 0.1, 1.0, 0.8),
      evidenceCount: clampInt(spec.evidenceCount ?? 1, 1, 1000, 1),
      source: 'offline',
      createdAt: nowMs,
      updatedAt: nowMs,
    });
  };

  // --- A. Explicit UI & reading preferences from settings ---
  const theme = typeof settings.theme === 'string' ? settings.theme.toLowerCase() : '';
  if (theme === 'dark') {
    pushCandidate({
      category: 'preferences',
      text: 'Prefers dark mode for reading and interactive apps.',
      preferenceKey: 'ui:theme',
      preferenceValue: 'dark',
      importance: 0.78,
      confidence: 0.95,
    });
  } else if (theme === 'light') {
    pushCandidate({
      category: 'preferences',
      text: 'Prefers light mode with clear high-contrast styling.',
      preferenceKey: 'ui:theme',
      preferenceValue: 'light',
      importance: 0.72,
      confidence: 0.9,
    });
  }

  const textSize = typeof settings.textSize === 'string' ? settings.textSize.toLowerCase() : '';
  if (textSize === 'xlarge') {
    pushCandidate({
      category: 'preferences',
      text: 'Prefers extra-large text size (A++) for maximum reading comfort.',
      preferenceKey: 'ui:textSize',
      preferenceValue: 'xlarge',
      importance: 0.9,
      confidence: 0.95,
    });
  } else if (textSize === 'large') {
    pushCandidate({
      category: 'preferences',
      text: 'Prefers large text size (A+) for comfortable reading.',
      preferenceKey: 'ui:textSize',
      preferenceValue: 'large',
      importance: 0.85,
      confidence: 0.95,
    });
  } else if (textSize === 'normal') {
    pushCandidate({
      category: 'preferences',
      text: 'Prefers standard text size (A) for reading.',
      preferenceKey: 'ui:textSize',
      preferenceValue: 'normal',
      importance: 0.65,
      confidence: 0.85,
    });
  }

  if (settings.webSearchEnabled === true) {
    pushCandidate({
      category: 'tools',
      text: 'Uses live web search when verifying up-to-date facts.',
      importance: 0.62,
      confidence: 0.85,
    });
  }

  if (settings.systemPreset === 'concise') {
    pushCandidate({
      category: 'style',
      text: 'Prefers concise, step-by-step answers with short actionable bullets.',
      preferenceKey: 'style:depth',
      preferenceValue: 'concise',
      importance: 0.82,
      confidence: 0.9,
    });
  } else if (settings.systemPreset === 'engineer') {
    pushCandidate({
      category: 'style',
      text: 'Prefers direct technical engineering explanations with concrete code.',
      preferenceKey: 'style:clarity',
      preferenceValue: 'technical',
      importance: 0.8,
      confidence: 0.9,
    });
  }

  if (episodes.length === 0) return candidates;

  // --- B. Aggregate episodic signals (recency-weighted for conflict resolution) ---
  const styleCounts = new Map();
  const styleRecency = new Map();
  const folderCounts = new Map();
  const topicCounts = new Map();
  const skillCounts = new Map();
  const builtGames = new Set();
  const builtTools = new Set();

  for (let i = 0; i < episodes.length; i++) {
    const ep = episodes[i];
    const ageMs = Math.max(0, nowMs - (ep.updatedAt || nowMs));
    const recWeight = Math.pow(0.5, ageMs / (14 * 24 * 60 * 60 * 1000));

    if (ep.folder && ep.folder !== 'general') {
      folderCounts.set(ep.folder, (folderCounts.get(ep.folder) || 0) + 1);
    }

    for (let j = 0; j < ep.topics.length; j++) {
      const t = ep.topics[j];
      topicCounts.set(t, (topicCounts.get(t) || 0) + 1);
    }

    for (let j = 0; j < ep.styleSignals.length; j++) {
      const sig = ep.styleSignals[j];
      styleCounts.set(sig, (styleCounts.get(sig) || 0) + 1);
      styleRecency.set(sig, (styleRecency.get(sig) || 0) + recWeight);
    }

    for (let j = 0; j < ep.skillsUsed.length; j++) {
      const sk = ep.skillsUsed[j];
      skillCounts.set(sk, (skillCounts.get(sk) || 0) + 1);
      if (GAME_APP_RE.test(sk)) builtGames.add(sk);
      if (TOOL_APP_RE.test(sk)) builtTools.add(sk);
    }
  }

  // --- C. Communication style insights ---
  const plainCount = styleCounts.get('plain-english') || 0;
  if (plainCount >= 1 && settings.systemPreset !== 'engineer') {
    pushCandidate({
      category: 'style',
      text: 'Prefers clear, plain English without jargon.',
      preferenceKey: 'style:clarity',
      preferenceValue: 'plain-english',
      importance: Math.min(0.95, 0.78 + plainCount * 0.05),
      confidence: Math.min(0.95, 0.75 + plainCount * 0.08),
      evidenceCount: plainCount,
    });
  }

  const conciseScore = styleRecency.get('concise') || 0;
  const detailedScore = styleRecency.get('detailed') || 0;
  if (conciseScore > 0 || detailedScore > 0) {
    if (conciseScore >= detailedScore && settings.systemPreset !== 'concise') {
      const cnt = styleCounts.get('concise') || 1;
      pushCandidate({
        category: 'style',
        text: 'Prefers concise, step-by-step answers with short actionable bullets.',
        preferenceKey: 'style:depth',
        preferenceValue: 'concise',
        importance: Math.min(0.9, 0.74 + cnt * 0.05),
        evidenceCount: cnt,
      });
    } else if (detailedScore > conciseScore) {
      const cnt = styleCounts.get('detailed') || 1;
      pushCandidate({
        category: 'style',
        text: 'Prefers thorough, detailed explanations with full context.',
        preferenceKey: 'style:depth',
        preferenceValue: 'detailed',
        importance: Math.min(0.9, 0.74 + cnt * 0.05),
        evidenceCount: cnt,
      });
    }
  }

  if ((styleCounts.get('polite-warm') || 0) >= 1) {
    const cnt = styleCounts.get('polite-warm');
    pushCandidate({
      category: 'style',
      text: 'Prefers a polite, warm, and courteous tone for emails and letters.',
      preferenceKey: 'style:tone',
      preferenceValue: 'polite-warm',
      importance: 0.72,
      evidenceCount: cnt,
    });
  }

  if ((styleCounts.get('us-conventions') || 0) >= 2) {
    const cnt = styleCounts.get('us-conventions');
    pushCandidate({
      category: 'preferences',
      text: 'Uses U.S. conventions (USD, Fahrenheit, and American terminology).',
      preferenceKey: 'units:temp',
      preferenceValue: 'fahrenheit',
      importance: 0.75,
      evidenceCount: cnt,
    });
  }

  // Fallback theme/textSize signals from episodes if not set in settings
  if (!theme) {
    const darkScore = styleRecency.get('dark-theme') || 0;
    const lightScore = styleRecency.get('light-theme') || 0;
    if (darkScore > lightScore && darkScore > 0) {
      pushCandidate({
        category: 'preferences',
        text: 'Prefers dark mode for reading and interactive apps.',
        preferenceKey: 'ui:theme',
        preferenceValue: 'dark',
        importance: 0.76,
        evidenceCount: styleCounts.get('dark-theme') || 1,
      });
    } else if (lightScore > darkScore && lightScore > 0) {
      pushCandidate({
        category: 'preferences',
        text: 'Prefers light mode with clear high-contrast styling.',
        preferenceKey: 'ui:theme',
        preferenceValue: 'light',
        importance: 0.72,
        evidenceCount: styleCounts.get('light-theme') || 1,
      });
    }
  }
  if (!textSize && (styleCounts.get('large-text') || 0) >= 1) {
    pushCandidate({
      category: 'preferences',
      text: 'Prefers large text size (A+) for comfortable reading.',
      preferenceKey: 'ui:textSize',
      preferenceValue: 'large',
      importance: 0.84,
      evidenceCount: styleCounts.get('large-text'),
    });
  }

  // --- D. Recurring life domains (topics) ---
  const domainSpecs = [
    {
      key: 'bills',
      topic: 'bills & budgeting',
      recurringText: 'Regularly works on lowering household bills, budgeting, and saving money.',
      singleText: 'Recently worked on household bills and saving money.',
    },
    {
      key: 'health',
      topic: 'health & medical',
      recurringText: 'Frequently reviews health, prescription, and medical billing questions in plain language.',
      singleText: 'Recently reviewed health or medical billing questions.',
    },
    {
      key: 'recipes',
      topic: 'meals & groceries',
      recurringText: 'Regularly plans budget-friendly meals, recipes, and grocery lists.',
      singleText: 'Recently planned meals, recipes, or grocery lists.',
    },
    {
      key: 'work',
      topic: 'coding & web apps',
      recurringText: 'Regularly collaborates on coding, interactive web apps, and work tasks.',
      singleText: 'Recently collaborated on coding and interactive web apps.',
    },
  ];

  let addedRecurringTopic = false;
  for (let i = 0; i < domainSpecs.length; i++) {
    const spec = domainSpecs[i];
    const cnt = Math.max(folderCounts.get(spec.key) || 0, topicCounts.get(spec.topic) || 0);
    if (cnt >= 2) {
      addedRecurringTopic = true;
      pushCandidate({
        category: 'topics',
        text: spec.recurringText,
        importance: Math.min(0.92, 0.68 + cnt * 0.06),
        confidence: Math.min(0.95, 0.72 + cnt * 0.06),
        evidenceCount: cnt,
      });
    }
  }

  // Additional recurring non-folder topics
  const extraTopics = [
    {
      topic: 'writing & emails',
      text: 'Frequently drafts polite emails, letters, and everyday messages.',
    },
    {
      topic: 'investing & retirement',
      text: 'Regularly reviews personal finance, retirement, and investment holdings.',
    },
  ];
  for (let i = 0; i < extraTopics.length; i++) {
    const cnt = topicCounts.get(extraTopics[i].topic) || 0;
    if (cnt >= 2) {
      addedRecurringTopic = true;
      pushCandidate({
        category: 'topics',
        text: extraTopics[i].text,
        importance: Math.min(0.88, 0.66 + cnt * 0.05),
        evidenceCount: cnt,
      });
    }
  }

  // If user only has 1-2 chats total, note top single-occurrence domain honestly
  if (!addedRecurringTopic && episodes.length <= 2) {
    for (let i = 0; i < domainSpecs.length; i++) {
      const spec = domainSpecs[i];
      const cnt = Math.max(folderCounts.get(spec.key) || 0, topicCounts.get(spec.topic) || 0);
      if (cnt >= 1) {
        pushCandidate({
          category: 'topics',
          text: spec.singleText,
          importance: 0.56,
          confidence: 0.65,
          evidenceCount: cnt,
        });
        break;
      }
    }
  }

  // --- E. Tools & favorite built app types ---
  const gameCount =
    (topicCounts.get('interactive games') || 0) +
    (skillCounts.get('interactive-game-builder') || 0);
  if (gameCount >= 1 || builtGames.size > 0) {
    const namedGames = Array.from(builtGames)
      .filter((g) => g !== 'interactive-game-builder')
      .slice(0, 3);
    const suffix = namedGames.length > 0 ? ` (including ${namedGames.join(', ')})` : '';
    pushCandidate({
      category: 'tools',
      text: `Enjoys building and playing interactive browser games${suffix}.`,
      importance: Math.min(0.86, 0.66 + Math.min(gameCount, 4) * 0.05),
      evidenceCount: Math.max(1, gameCount),
    });
  }

  const toolCount =
    (topicCounts.get('calculators & tools') || 0) +
    (skillCounts.get('interactive-tool-builder') || 0);
  if (toolCount >= 1 || builtTools.size > 0) {
    const namedTools = Array.from(builtTools)
      .filter((t) => t !== 'interactive-tool-builder')
      .slice(0, 3);
    const suffix = namedTools.length > 0 ? ` (including ${namedTools.join(', ')})` : '';
    pushCandidate({
      category: 'tools',
      text: `Builds practical interactive calculators and productivity tools${suffix}.`,
      importance: Math.min(0.86, 0.66 + Math.min(toolCount, 4) * 0.05),
      evidenceCount: Math.max(1, toolCount),
    });
  }

  if ((skillCounts.get('code-verify-and-repair') || 0) >= 2) {
    const cnt = skillCounts.get('code-verify-and-repair');
    pushCandidate({
      category: 'tools',
      text: 'Uses automated test verification and repair when building code projects.',
      importance: 0.7,
      evidenceCount: cnt,
    });
  }

  // --- F. Active follow-up goals (most recent distinct goals within 30 days) ---
  const recentCutoff = nowMs - 30 * 24 * 60 * 60 * 1000;
  const sortedEps = episodes.slice().sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  const pickedGoals = [];
  for (let i = 0; i < sortedEps.length && pickedGoals.length < 3; i++) {
    const ep = sortedEps[i];
    if (ep.updatedAt && ep.updatedAt < recentCutoff) continue;
    for (let j = 0; j < ep.goals.length && pickedGoals.length < 3; j++) {
      const g = cleanSingleLine(ep.goals[j], MAX_INSIGHT_CHARS - 16);
      if (!g || g.length < 12) continue;
      if (pickedGoals.some((prev) => computeTokenJaccard(prev, g) >= 0.72)) continue;
      pickedGoals.push(g);
      pushCandidate({
        category: 'goals',
        text: `Active goal: ${g}`,
        importance: 0.74,
        confidence: 0.76,
        evidenceCount: 1,
      });
    }
  }

  return candidates;
}

function buildLlmReflectionPrompt(episodes) {
  const recent = episodes
    .slice()
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
    .slice(0, 12);

  let digest =
    'You are distilling private, PII-scrubbed user conversation summaries into at most 3 helpful, plain-English personal insights.\n' +
    'Never include secrets, account numbers, or sensitive personal identifiers.\n' +
    'Return ONLY a JSON array of up to 3 objects: [{"category":"style|goals|topics|tools|preferences","text":"concise plain-English insight"}].\n\n' +
    'Recent scrubbed episode summaries:\n';

  for (let i = 0; i < recent.length; i++) {
    const ep = recent[i];
    const line = `- [${ep.folder}] ${ep.summary}\n`;
    if (digest.length + line.length > MAX_LLM_DIGEST_CHARS) break;
    digest += line;
  }

  return redactSensitiveText(digest).cleaned;
}

function parseLlmInsights(rawOutput, nowMs) {
  const candidates = [];
  let redactedCount = 0;
  if (rawOutput === null || rawOutput === undefined) {
    return { candidates, redactedCount };
  }

  let items = [];
  if (Array.isArray(rawOutput)) {
    items = rawOutput;
  } else if (typeof rawOutput === 'string') {
    const trimmed = rawOutput.trim();
    // Try extracting a JSON array first
    const jsonMatch = trimmed.match(/\[[\s\S]*\]/);
    if (jsonMatch) {
      try {
        const parsed = JSON.parse(jsonMatch[0]);
        if (Array.isArray(parsed)) items = parsed;
      } catch {
        // Fallback to line parsing below
      }
    }
    if (items.length === 0) {
      const lines = trimmed.split(/\r?\n/);
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i].replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim();
        if (line.length < 10) continue;
        const catMatch = line.match(/^\[(style|goals|topics|tools|preferences)\]\s*(.+)$/i);
        if (catMatch) {
          items.push({ category: catMatch[1].toLowerCase(), text: catMatch[2] });
        } else {
          items.push({ category: 'preferences', text: line });
        }
      }
    }
  } else if (isPlainObject(rawOutput) && Array.isArray(rawOutput.insights)) {
    items = rawOutput.insights;
  }

  for (let i = 0; i < items.length && candidates.length < MAX_LLM_INSIGHTS; i++) {
    const item = items[i];
    const rawText =
      typeof item === 'string'
        ? item
        : isPlainObject(item) && hasOwnSafe(item, 'text') && typeof item.text === 'string'
          ? item.text
          : '';
    if (!rawText) continue;

    const scrub = redactSensitiveText(rawText);
    redactedCount += scrub.redactedCount;
    const text = cleanSingleLine(scrub.cleaned, MAX_INSIGHT_CHARS);
    if (text.length < 8) continue;

    const rawCat =
      isPlainObject(item) && hasOwnSafe(item, 'category') && typeof item.category === 'string'
        ? item.category.toLowerCase()
        : 'preferences';
    const category = VALID_CATEGORIES.has(rawCat) ? rawCat : 'preferences';
    const slot = inferPreferenceSlot(text, null, null);

    candidates.push({
      category,
      text,
      preferenceKey: slot.key,
      preferenceValue: slot.value,
      importance: clampNumber(
        isPlainObject(item) && hasOwnSafe(item, 'importance') ? item.importance : 0.72,
        0.1,
        1.0,
        0.72
      ),
      confidence: 0.75,
      evidenceCount: 1,
      source: 'llm',
      createdAt: nowMs,
      updatedAt: nowMs,
    });
  }

  return { candidates, redactedCount };
}

function mergeCandidatesIntoInsights(existingInsights, candidates, manualTexts, nowMs) {
  // Clone existing insights so inputs are never mutated
  const pool = existingInsights.map((ins) => ({ ...ins }));
  let insightsAdded = 0;
  let duplicatesMerged = 0;
  let supersededCount = 0;

  // Step 0: Deduplicate any near-duplicate active entries already inside pool
  for (let i = 0; i < pool.length; i++) {
    const a = pool[i];
    if (a.supersededBy) continue;
    for (let j = i + 1; j < pool.length; j++) {
      const b = pool[j];
      if (b.supersededBy) continue;
      const sameSlotConflict =
        a.preferenceKey &&
        b.preferenceKey &&
        a.preferenceKey === b.preferenceKey &&
        a.preferenceValue &&
        b.preferenceValue &&
        a.preferenceValue !== b.preferenceValue;
      if (sameSlotConflict) {
        if ((b.updatedAt || 0) >= (a.updatedAt || 0)) {
          a.supersededBy = b.id;
        } else {
          b.supersededBy = a.id;
        }
        supersededCount += 1;
        continue;
      }
      if (computeTokenJaccard(a.text, b.text) >= DEDUP_JACCARD_THRESHOLD) {
        a.evidenceCount = Math.min(10000, (a.evidenceCount || 1) + (b.evidenceCount || 1));
        a.importance = Math.min(1, Math.max(a.importance, b.importance));
        a.updatedAt = Math.max(a.updatedAt || 0, b.updatedAt || 0);
        pool.splice(j, 1);
        j -= 1;
        duplicatesMerged += 1;
      }
    }
  }

  // Step 1: Integrate each new candidate with contradiction resolution + Jaccard dedup
  for (let c = 0; c < candidates.length; c++) {
    const cand = candidates[c];

    // Check against active pool for exact preferenceKey slot (conflict OR reinforcement)
    let matchedExisting = null;
    const conflictingExisting = [];

    for (let i = 0; i < pool.length; i++) {
      const ex = pool[i];
      if (ex.supersededBy) continue;

      if (cand.preferenceKey && ex.preferenceKey === cand.preferenceKey) {
        if (cand.preferenceValue && ex.preferenceValue && ex.preferenceValue !== cand.preferenceValue) {
          conflictingExisting.push(ex);
        } else if (cand.preferenceValue === ex.preferenceValue) {
          matchedExisting = ex;
          break;
        }
      }
    }

    // If identical slot already exists, merge as reinforcement
    if (matchedExisting) {
      matchedExisting.evidenceCount = Math.min(
        10000,
        (matchedExisting.evidenceCount || 1) + (cand.evidenceCount || 1)
      );
      matchedExisting.importance = Math.min(
        1,
        Math.round((Math.max(matchedExisting.importance, cand.importance) + 0.03) * 1000) / 1000
      );
      matchedExisting.updatedAt = nowMs;
      duplicatesMerged += 1;
      continue;
    }

    // Check Jaccard >= 0.72 against existing active insights (excluding contradictions)
    if (conflictingExisting.length === 0) {
      let jaccardMatch = null;
      for (let i = 0; i < pool.length; i++) {
        const ex = pool[i];
        if (ex.supersededBy) continue;
        if (computeTokenJaccard(cand.text, ex.text) >= DEDUP_JACCARD_THRESHOLD) {
          jaccardMatch = ex;
          break;
        }
      }
      if (jaccardMatch) {
        jaccardMatch.evidenceCount = Math.min(
          10000,
          (jaccardMatch.evidenceCount || 1) + (cand.evidenceCount || 1)
        );
        jaccardMatch.importance = Math.min(
          1,
          Math.round((Math.max(jaccardMatch.importance, cand.importance) + 0.03) * 1000) / 1000
        );
        jaccardMatch.updatedAt = nowMs;
        duplicatesMerged += 1;
        continue;
      }
    }

    // Check Jaccard >= 0.72 against manual user memories (unless resolving a contradiction)
    let overlapsManual = false;
    for (let m = 0; m < manualTexts.length; m++) {
      const mText = manualTexts[m];
      const mSlot = inferPreferenceSlot(mText, null, null);
      if (
        cand.preferenceKey &&
        mSlot.key === cand.preferenceKey &&
        cand.preferenceValue &&
        mSlot.value === cand.preferenceValue
      ) {
        overlapsManual = true;
        break;
      }
      if (computeTokenJaccard(cand.text, mText) >= DEDUP_JACCARD_THRESHOLD) {
        overlapsManual = true;
        break;
      }
    }

    if (overlapsManual && conflictingExisting.length === 0) {
      duplicatesMerged += 1;
      continue;
    }

    // Add new insight record
    const newId = makeSafeId(
      'drm',
      `${cand.category}_${cand.preferenceKey || ''}_${cand.preferenceValue || ''}_${cand.text}_${nowMs}_${c}`,
      64
    );

    if (overlapsManual && conflictingExisting.length > 0) {
      // Manual memory already carries the new preference; supersede old conflicting insight(s)
      for (let k = 0; k < conflictingExisting.length; k++) {
        conflictingExisting[k].supersededBy = 'manual_memory';
        supersededCount += 1;
      }
      duplicatesMerged += 1;
      continue;
    }

    const newRecord = {
      id: newId,
      category: cand.category,
      text: cand.text,
      preferenceKey: cand.preferenceKey || null,
      preferenceValue: cand.preferenceValue || null,
      importance: cand.importance,
      confidence: cand.confidence,
      evidenceCount: cand.evidenceCount || 1,
      pinned: false,
      source: cand.source || 'offline',
      createdAt: nowMs,
      updatedAt: nowMs,
      supersededBy: null,
    };

    for (let k = 0; k < conflictingExisting.length; k++) {
      conflictingExisting[k].supersededBy = newId;
      supersededCount += 1;
    }

    pool.push(newRecord);
    insightsAdded += 1;
  }

  // Enforce MAX_INSIGHTS: keep active insights prioritized, then recent superseded records
  const active = pool
    .filter((i) => !i.supersededBy)
    .sort(
      (a, b) =>
        (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) ||
        b.importance - a.importance ||
        b.updatedAt - a.updatedAt
    );
  const superseded = pool
    .filter((i) => Boolean(i.supersededBy))
    .sort((a, b) => b.updatedAt - a.updatedAt);

  const boundedActive = active.slice(0, MAX_INSIGHTS);
  const remainingSlots = Math.max(0, MAX_INSIGHTS - boundedActive.length);
  const nextInsights = boundedActive.concat(superseded.slice(0, remainingSlots));

  return {
    nextInsights,
    insightsAdded,
    duplicatesMerged,
    supersededCount,
  };
}

/**
 * Runs a full 5-phase Nightly Dreaming / Memory Consolidation Cycle:
 * 1. Replay & Scrub (PII/secret redaction + episodic extraction)
 * 2. Pattern & Preference Discovery across 5 categories
 * 3. Deduplication (Jaccard >= 0.72) & Contradiction Resolution
 * 4. Optional LLM Reflection (bounded <= 3 scrubbed plain-English insights)
 * 5. Dream Journal Record
 *
 * Works 100% deterministically offline; calls `llmSynthesize` only if provided.
 *
 * @param {object} [params]
 * @returns {Promise<{ nextDreamState: object, journalEntry: object, stats: object }>}
 */
export async function runDreamConsolidationCycle({
  threads = [],
  manualMemories = [],
  settings = {},
  dreamState = DEFAULT_DREAM_STATE,
  llmSynthesize = null,
  now = Date.now(),
} = {}) {
  const startedAt = Date.now();
  const nowMs = Number.isFinite(now) ? Math.floor(now) : startedAt;
  const baseState = normalizeDreamState(dreamState);
  const safeThreads = Array.isArray(threads) ? threads : [];
  const safeManual = Array.isArray(manualMemories) ? manualMemories : [];
  const safeSettings = isPlainObject(settings) ? settings : {};

  // Phase 1: Replay & Scrub
  let redactedPatterns = 0;
  let threadsReviewed = 0;
  const episodeMap = new Map();

  for (let i = 0; i < baseState.episodes.length; i++) {
    const ep = baseState.episodes[i];
    episodeMap.set(ep.threadId, { ...ep });
  }

  for (let i = 0; i < safeThreads.length; i++) {
    const ep = extractEpisodeFromThread(safeThreads[i]);
    if (!ep) continue;
    threadsReviewed += 1;
    redactedPatterns += ep.redactedCount || 0;
    const { redactedCount: _omit, ...cleanEp } = ep;
    episodeMap.set(cleanEp.threadId, cleanEp);
  }

  const nextEpisodes = Array.from(episodeMap.values())
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
    .slice(0, MAX_EPISODES);

  // Scrub manual memories for comparison
  const manualTexts = [];
  for (let i = 0; i < safeManual.length; i++) {
    const entry = safeManual[i];
    const rawText =
      typeof entry === 'string'
        ? entry
        : isPlainObject(entry) && hasOwnSafe(entry, 'text') && typeof entry.text === 'string'
          ? entry.text
          : '';
    if (!rawText) continue;
    const scrub = redactSensitiveText(rawText);
    redactedPatterns += scrub.redactedCount;
    const clean = cleanSingleLine(scrub.cleaned, 240);
    if (clean) manualTexts.push(clean);
  }

  // Phase 2: Pattern & Preference Discovery
  const candidates = discoverOfflineCandidates(nextEpisodes, safeSettings, nowMs);

  // Phase 4 (prepared before Phase 3 final merge so LLM insights go through the
  // exact same deduplication and contradiction resolution pipeline)
  let usedLlmReflection = false;
  if (typeof llmSynthesize === 'function' && nextEpisodes.length > 0) {
    try {
      const digestPrompt = buildLlmReflectionPrompt(nextEpisodes);
      const llmResp = await llmSynthesize(digestPrompt);
      const parsed = parseLlmInsights(llmResp, nowMs);
      redactedPatterns += parsed.redactedCount;
      if (parsed.candidates.length > 0) {
        usedLlmReflection = true;
        for (let i = 0; i < parsed.candidates.length; i++) {
          candidates.push(parsed.candidates[i]);
        }
      }
    } catch {
      // Fail safely — offline deterministic consolidation still completes cleanly.
    }
  }

  // Phase 3: Deduplication & Contradiction Resolution
  const { nextInsights, insightsAdded, duplicatesMerged, supersededCount } =
    mergeCandidatesIntoInsights(baseState.insights, candidates, manualTexts, nowMs);

  // Phase 5: Dream Journal Record
  const summaryBits = [
    `Reviewed ${threadsReviewed} chat${threadsReviewed === 1 ? '' : 's'}`,
  ];
  if (insightsAdded > 0) {
    summaryBits.push(`learned ${insightsAdded} new insight${insightsAdded === 1 ? '' : 's'}`);
  }
  if (duplicatesMerged > 0) {
    summaryBits.push(
      `merged ${duplicatesMerged} duplicate${duplicatesMerged === 1 ? '' : 's'}`
    );
  }
  if (supersededCount > 0) {
    summaryBits.push(
      `updated ${supersededCount} changed preference${supersededCount === 1 ? '' : 's'}`
    );
  }
  if (redactedPatterns > 0) {
    summaryBits.push(
      `scrubbed ${redactedPatterns} sensitive pattern${redactedPatterns === 1 ? '' : 's'}`
    );
  }
  if (insightsAdded === 0 && duplicatesMerged === 0 && supersededCount === 0) {
    summaryBits.push('memory is already up to date');
  }

  const nextCycleNumber = baseState.totalCycles + 1;
  const journalEntry = {
    id: `drm_j_${nowMs}_${nextCycleNumber}`,
    ts: nowMs,
    threadsReviewed,
    insightsAdded,
    duplicatesMerged,
    supersededCount,
    redactedPatterns,
    summary: cleanSingleLine(`${summaryBits.join(', ')}.`, MAX_JOURNAL_SUMMARY_CHARS),
  };

  const nextJournal = [journalEntry, ...baseState.journal].slice(0, MAX_JOURNAL_ENTRIES);

  const nextDreamState = {
    enabled: baseState.enabled,
    scheduleHour: baseState.scheduleHour,
    lastRunAt: nowMs,
    totalCycles: nextCycleNumber,
    insights: nextInsights,
    episodes: nextEpisodes,
    journal: nextJournal,
  };

  const activeInsights = nextInsights.filter((i) => !i.supersededBy).length;
  const stats = {
    threadsReviewed,
    episodesStored: nextEpisodes.length,
    activeInsights,
    totalInsights: nextInsights.length,
    insightsAdded,
    duplicatesMerged,
    supersededCount,
    redactedPatterns,
    usedLlmReflection,
    durationMs: Math.max(0, Date.now() - startedAt),
  };

  return {
    nextDreamState,
    journalEntry,
    stats,
  };
}

// ---------------------------------------------------------------------------
// 10. Living Context Prompt Compiler
// ---------------------------------------------------------------------------

const LIVING_MEMORY_HEADER =
  '\n\nHelpful personal context stored privately on this device (respect naturally without repeating this list):\n';

/**
 * Compiles pinned/manual user notes + top-K retrieved dream insights and
 * relevant episodes into a calm plain-English prompt suffix strictly bounded
 * within MAX_MEMORY_PROMPT_CHARS (1800 chars). Returns '' when disabled.
 *
 * @param {{ query?: string, manualMemories?: Array, memoryEnabled?: boolean, dreamState?: object, now?: number }} [options]
 * @returns {string}
 */
export function buildLivingMemoryPrompt({
  query = '',
  manualMemories = [],
  memoryEnabled = true,
  dreamState = DEFAULT_DREAM_STATE,
  now = Date.now(),
} = {}) {
  if (memoryEnabled !== true) {
    return '';
  }

  const nowMs = Number.isFinite(now) ? now : Date.now();
  const safeManual = Array.isArray(manualMemories) ? manualMemories : [];

  const ranked = retrieveRelevantMemories(query, {
    manualMemories: safeManual,
    dreamState,
    now: nowMs,
    topK: 10,
  });

  if (ranked.length === 0) {
    return '';
  }

  const manualLines = [];
  const dreamLines = [];
  const episodeLines = [];
  const seenNormalized = new Set();

  const tryCollect = (item, targetArr, maxCount) => {
    if (targetArr.length >= maxCount) return;
    const clean = cleanSingleLine(redactSensitiveText(item.text).cleaned, MAX_INSIGHT_CHARS);
    if (!clean) return;
    const key = clean.toLowerCase();
    if (seenNormalized.has(key)) return;
    seenNormalized.add(key);
    targetArr.push(clean);
  };

  for (let i = 0; i < ranked.length; i++) {
    const item = ranked[i];
    if (item.source === 'manual') tryCollect(item, manualLines, 5);
    else if (item.source === 'dream') tryCollect(item, dreamLines, 5);
    else if (item.source === 'episode') tryCollect(item, episodeLines, 2);
  }

  // Ensure any high-priority manual notes that weren't in top-10 still have a chance if budget allows
  if (manualLines.length < 4 && safeManual.length > 0) {
    for (let i = 0; i < safeManual.length && manualLines.length < 4; i++) {
      const m = normalizeManualEntry(safeManual[i], i, nowMs);
      if (m) tryCollect(m, manualLines, 4);
    }
  }

  if (manualLines.length === 0 && dreamLines.length === 0 && episodeLines.length === 0) {
    return '';
  }

  let out = LIVING_MEMORY_HEADER;
  let addedAny = false;

  const appendSection = (heading, lines) => {
    if (lines.length === 0) return;
    const headerLine = `${heading}:\n`;
    // Only add section header if header + at least the first bullet fit
    const firstBullet = `- ${lines[0]}\n`;
    if (out.length + headerLine.length + firstBullet.length > MAX_MEMORY_PROMPT_CHARS) {
      return;
    }
    out += headerLine;
    for (let i = 0; i < lines.length; i++) {
      const bullet = `- ${lines[i]}\n`;
      if (out.length + bullet.length > MAX_MEMORY_PROMPT_CHARS) {
        break;
      }
      out += bullet;
      addedAny = true;
    }
  };

  appendSection('Saved personal notes', manualLines);
  appendSection('Learned preferences & patterns', dreamLines);
  appendSection('Relevant recent context', episodeLines);

  if (!addedAny) return '';
  return out.length <= MAX_MEMORY_PROMPT_CHARS
    ? out
    : sliceSafeUtf16(out, MAX_MEMORY_PROMPT_CHARS);
}

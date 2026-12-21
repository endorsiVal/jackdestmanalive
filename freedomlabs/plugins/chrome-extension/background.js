/**
 * FreedomLabs Chrome Extension v2 — Manifest V3 Background Service Worker
 * ============================================================================
 * Orchestrates:
 *  - Universal engine imports (analyzer-core, ai-detector, fact-checker, telemetry-store)
 *  - All FL_V2_* RPC messages (AI Pangram 4.1 Async API, Tier-2 Zero-Key Open APIs,
 *    Tier-3 Optional ClaimReview / BYOK LLM, Local Telemetry Ledger & Dashboard Sync)
 *  - Context menus ("Scan Selection with FreedomLabs", "Fact-Check & Verify Proof Links")
 *  - Dynamic toolbar badge & Side Panel opening
 *  - SHA-256 LRU caches, daily spend/QPS circuit breakers, and 6 MB storage quota guard
 * Security invariant: API keys stay strictly in chrome.storage.local and MV3 SW;
 * never leaked to webpages or sync bundles.
 */
'use strict';

if (typeof importScripts === 'function') {
  importScripts('analyzer-core.js', 'ai-detector.js', 'fact-checker.js', 'telemetry-store.js');
}

const CONTEXT_MENU_SCAN_ID = 'freedomlabs-scan-selection';
const CONTEXT_MENU_FACT_ID = 'freedomlabs-factcheck-selection';
const DASHBOARD_BASE = 'https://jackdestmanalive.com/freedomlabs/dashboard.html';
const EXTENSION_HUB_URL = 'https://jackdestmanalive.com/freedomlabs/extension.html';

const STORAGE_KEYS = Object.freeze({
  SETTINGS: 'fl_v2_settings',
  DISABLED_HOSTS_V1: 'fl_disabled_hosts',
  PAGE_SCANS: 'fl_v2_page_scans',
  DOMAIN_LEDGER: 'fl_v2_domain_ledger',
  LIVE_STREAM: 'fl_v2_live_stream',
  CACHE_AI: 'fl_v2_cache_ai',
  CACHE_FACT: 'fl_v2_cache_fact',
  DAILY_COUNTERS: 'fl_v2_daily_counters',
  PENDING_SYNC: 'fl_v2_pending_dashboard_sync',
  PANGRAM_MODELS_CACHE: 'fl_v2_pangram_models_cache'
});

const DEFAULT_EXCLUDED_DOMAINS = Object.freeze([
  'accounts.google.com',
  'chase.com',
  'wellsfargo.com',
  'bankofamerica.com',
  'citibank.com',
  'capitalone.com',
  'paypal.com',
  'venmo.com',
  'login.microsoftonline.com'
]);

const DEFAULT_SETTINGS = Object.freeze({
  schemaVersion: 2,
  enabledGlobal: true,
  disabledHosts: [],
  excludedDomains: [...DEFAULT_EXCLUDED_DOMAINS],
  autoScanMode: 'all', // 'all' | 'social-and-ai' | 'manual'
  showVerifiedGreen: true,
  showMisinfoRed: true,
  showBiasAmber: true,
  showNeedsContext: true,
  showAIUnderlines: true,
  showInlinePills: true,
  pangramTriggerMode: 'on-demand-plus-suspect', // 'manual' | 'on-demand-plus-suspect' | 'always'
  pangramModel: 'pangram-4',
  pangramBaseUrl: 'https://text.external-api.pangram.com',
  pangramDailyLimit: 50,
  pangramDailyBudgetCents: 100, // $1.00 / day
  pangramPublicDashboardLink: false,
  tier2LiveEnabled: true,
  tier3ClaimReviewEnabled: false,
  tier3LlmEnabled: false,
  tier3LlmProvider: 'openrouter',
  tier3LlmModel: '',
  recordIncognito: false,
  apiKeys: {
    pangram: '',
    googleFactCheck: '',
    openrouter: '',
    openai: '',
    gemini: '',
    anthropic: '',
    groq: '',
    xai: ''
  },
  customProvider: {
    baseUrl: 'http://127.0.0.1:8080/v1',
    model: '',
    apiKey: ''
  }
});

const LIMITS = Object.freeze({
  MAX_PAGE_SCANS: 250,
  MAX_DOMAINS: 500,
  MAX_STREAM_ITEMS: 300,
  MAX_PINNED_STREAM: 100,
  MAX_AI_CACHE: 500,
  MAX_FACT_CACHE: 500,
  MAX_STORAGE_BYTES: 6 * 1024 * 1024, // 6.0 MB soft ceiling
  AI_PANGRAM_TTL_MS: 7 * 24 * 60 * 60 * 1000,
  AI_LOCAL_TTL_MS: 24 * 60 * 60 * 1000,
  FACT_TTL_MS: 24 * 60 * 60 * 1000,
  TIER2_TIMEOUT_MS: 3200,
  TIER2_MAX_CONCURRENT: 3
});

// Runtime state (resets naturally when MV3 SW idles)
const tabLiveSnapshots = new Map();
const pangramCircuit = {
  invalidKey: false,
  outOfCreditsUntil: 0,
  cooldownUntil: 0,
  consecutiveFailures: 0,
  qpsLimit: 2.5,
  lastRequestAt: 0,
  inFlight: 0
};
let tier2InFlight = 0;
const tier2WaitQueue = [];

function getCore() {
  return globalThis.FreedomLabsCore || globalThis.FreedomLabsExtCore || null;
}

function getAI() {
  return globalThis.FreedomLabsAI || null;
}

function getFact() {
  return globalThis.FreedomLabsFactCheck || globalThis.FreedomLabsFactChecker || null;
}

function getTelemetry() {
  return globalThis.FreedomLabsTelemetry || null;
}

/* ── Utility Helpers ──────────────────────────────────────────────────────── */

function clamp(lo, hi, v) {
  return Math.max(lo, Math.min(hi, v));
}

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

function monthKey() {
  return new Date().toISOString().slice(0, 7);
}

function sanitizeHttpUrl(raw) {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
  } catch (_) {
    return '';
  }
  return '';
}

function domainFromUrl(raw) {
  try {
    return new URL(raw).hostname.toLowerCase().replace(/^www\./, '');
  } catch (_) {
    return '';
  }
}

function sanitizeCanonicalUrl(raw) {
  const tel = getTelemetry();
  if (tel && typeof tel.sanitizeCanonicalUrl === 'function') {
    return tel.sanitizeCanonicalUrl(raw);
  }
  const safe = sanitizeHttpUrl(raw);
  if (!safe) return '';
  try {
    const u = new URL(safe);
    u.username = '';
    u.password = '';
    u.hash = '';
    const sensitive = /^(token|key|api_?key|secret|auth|code|email|session|sig|password|passwd|jwt|utm_.*|fbclid|gclid)$/i;
    for (const k of Array.from(u.searchParams.keys())) {
      if (sensitive.test(k)) u.searchParams.delete(k);
    }
    return u.href;
  } catch (_) {
    return '';
  }
}

function normalizeForHash(text) {
  return String(text || '')
    .normalize('NFC')
    .replace(/\r\n?/g, '\n')
    .trim();
}

async function sha256Hex(text) {
  const norm = normalizeForHash(text);
  try {
    const data = new TextEncoder().encode(norm);
    const digest = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  } catch (_) {
    let h = 2166136261;
    for (let i = 0; i < norm.length; i += 1) {
      h ^= norm.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return `fnv_${(h >>> 0).toString(16).padStart(8, '0')}`;
  }
}

function countWords(text) {
  const m = String(text || '').trim().match(/\S+/g);
  return m ? m.length : 0;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 4500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function storageGet(keys) {
  return new Promise((resolve) => {
    if (!chrome || !chrome.storage || !chrome.storage.local) {
      resolve({});
      return;
    }
    chrome.storage.local.get(keys, (res) => {
      if (chrome.runtime && chrome.runtime.lastError) {
        resolve({});
        return;
      }
      resolve(res || {});
    });
  });
}

function storageSet(obj) {
  return new Promise((resolve) => {
    if (!chrome || !chrome.storage || !chrome.storage.local) {
      resolve(false);
      return;
    }
    chrome.storage.local.set(obj, () => {
      resolve(!(chrome.runtime && chrome.runtime.lastError));
    });
  });
}

function storageBytesInUse() {
  return new Promise((resolve) => {
    if (!chrome || !chrome.storage || !chrome.storage.local || !chrome.storage.local.getBytesInUse) {
      resolve(0);
      return;
    }
    chrome.storage.local.getBytesInUse(null, (bytes) => {
      resolve(Number.isFinite(bytes) ? bytes : 0);
    });
  });
}

/* ── Settings Management ──────────────────────────────────────────────────── */

function mergeSettings(raw, v1DisabledHosts) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const disabledSet = new Set([
    ...(Array.isArray(src.disabledHosts) ? src.disabledHosts : []),
    ...(Array.isArray(v1DisabledHosts) ? v1DisabledHosts : [])
  ].map((h) => String(h || '').trim().toLowerCase()).filter(Boolean));

  const excludedList = Array.isArray(src.excludedDomains)
    ? src.excludedDomains.map((h) => String(h || '').trim().toLowerCase()).filter(Boolean)
    : [...DEFAULT_EXCLUDED_DOMAINS];

  const mergedKeys = {
    ...DEFAULT_SETTINGS.apiKeys,
    ...(src.apiKeys && typeof src.apiKeys === 'object' ? src.apiKeys : {})
  };

  const mergedCustom = {
    ...DEFAULT_SETTINGS.customProvider,
    ...(src.customProvider && typeof src.customProvider === 'object' ? src.customProvider : {})
  };

  return {
    ...DEFAULT_SETTINGS,
    ...src,
    schemaVersion: 2,
    disabledHosts: Array.from(disabledSet),
    excludedDomains: excludedList,
    apiKeys: mergedKeys,
    customProvider: mergedCustom
  };
}

async function loadSettings() {
  const data = await storageGet([STORAGE_KEYS.SETTINGS, STORAGE_KEYS.DISABLED_HOSTS_V1]);
  return mergeSettings(data[STORAGE_KEYS.SETTINGS], data[STORAGE_KEYS.DISABLED_HOSTS_V1]);
}

function sanitizeSettingsForPublic(settings) {
  // Returns settings with boolean flags indicating which keys are set (used by content scripts)
  const keys = settings.apiKeys || {};
  return {
    ...settings,
    hasApiKeys: {
      pangram: Boolean(keys.pangram && keys.pangram.trim()),
      googleFactCheck: Boolean(keys.googleFactCheck && keys.googleFactCheck.trim()),
      openrouter: Boolean(keys.openrouter && keys.openrouter.trim()),
      openai: Boolean(keys.openai && keys.openai.trim()),
      gemini: Boolean(keys.gemini && keys.gemini.trim()),
      anthropic: Boolean(keys.anthropic && keys.anthropic.trim()),
      groq: Boolean(keys.groq && keys.groq.trim()),
      xai: Boolean(keys.xai && keys.xai.trim()),
      custom: Boolean(settings.customProvider && settings.customProvider.baseUrl && settings.customProvider.model)
    },
    apiKeys: undefined,
    customProvider: settings.customProvider
      ? { baseUrl: settings.customProvider.baseUrl || '', model: settings.customProvider.model || '' }
      : undefined
  };
}

async function saveSettingsPatch(patch) {
  const current = await loadSettings();
  const next = mergeSettings(
    {
      ...current,
      ...(patch && typeof patch === 'object' ? patch : {}),
      apiKeys: {
        ...current.apiKeys,
        ...(patch && patch.apiKeys && typeof patch.apiKeys === 'object' ? patch.apiKeys : {})
      },
      customProvider: {
        ...current.customProvider,
        ...(patch && patch.customProvider && typeof patch.customProvider === 'object' ? patch.customProvider : {})
      }
    },
    []
  );

  // If Pangram key was edited, reset invalidKey circuit breaker
  if (patch && patch.apiKeys && typeof patch.apiKeys.pangram === 'string' && patch.apiKeys.pangram !== current.apiKeys.pangram) {
    pangramCircuit.invalidKey = false;
    pangramCircuit.outOfCreditsUntil = 0;
    pangramCircuit.consecutiveFailures = 0;
  }

  // Keep v1 fl_disabled_hosts synchronized for backwards compatibility
  if (patch && Array.isArray(patch.disabledHosts)) {
    next.disabledHosts = Array.from(
      new Set(patch.disabledHosts.map((h) => String(h || '').trim().toLowerCase()).filter(Boolean))
    );
  }

  await storageSet({
    [STORAGE_KEYS.SETTINGS]: next,
    [STORAGE_KEYS.DISABLED_HOSTS_V1]: next.disabledHosts
  });

  // Notify all tabs with public (key-stripped) settings
  const pub = sanitizeSettingsForPublic(next);
  if (chrome.tabs && chrome.tabs.query) {
    chrome.tabs.query({}, (tabs) => {
      for (const tab of tabs || []) {
        if (tab && tab.id !== undefined) {
          chrome.tabs.sendMessage(tab.id, { type: 'FL_V2_SETTINGS_UPDATED', settings: pub }, () => {
            void chrome.runtime.lastError;
          });
        }
      }
    });
  }

  return next;
}

/* ── LRU Cache & Storage Quota Guard ──────────────────────────────────────── */

async function cacheGet(storageKey, entryKey, ttlMs) {
  const res = await storageGet([storageKey]);
  const map = res[storageKey] && typeof res[storageKey] === 'object' ? res[storageKey] : {};
  const entry = map[entryKey];
  if (!entry || typeof entry !== 'object') return null;
  if (Date.now() - (entry.savedAt || 0) > ttlMs) {
    delete map[entryKey];
    await storageSet({ [storageKey]: map });
    return null;
  }
  entry.lastHitAt = Date.now();
  return entry.value;
}

async function cachePut(storageKey, entryKey, value, maxEntries) {
  const res = await storageGet([storageKey]);
  const map = res[storageKey] && typeof res[storageKey] === 'object' ? res[storageKey] : {};
  const now = Date.now();
  map[entryKey] = { savedAt: now, lastHitAt: now, value };

  const keys = Object.keys(map);
  if (keys.length > maxEntries) {
    keys.sort((a, b) => (map[a].lastHitAt || 0) - (map[b].lastHitAt || 0));
    const drop = keys.length - maxEntries;
    for (let i = 0; i < drop; i += 1) {
      delete map[keys[i]];
    }
  }
  await storageSet({ [storageKey]: map });
}

async function enforceStorageQuota() {
  const bytes = await storageBytesInUse();
  if (bytes <= LIMITS.MAX_STORAGE_BYTES) return;

  const data = await storageGet([
    STORAGE_KEYS.CACHE_AI,
    STORAGE_KEYS.CACHE_FACT,
    STORAGE_KEYS.LIVE_STREAM,
    STORAGE_KEYS.PAGE_SCANS
  ]);

  // Step 1: Trim caches by half
  for (const key of [STORAGE_KEYS.CACHE_AI, STORAGE_KEYS.CACHE_FACT]) {
    const map = data[key] && typeof data[key] === 'object' ? data[key] : {};
    const entries = Object.keys(map).sort((a, b) => (map[a].lastHitAt || 0) - (map[b].lastHitAt || 0));
    const drop = Math.ceil(entries.length * 0.5);
    for (let i = 0; i < drop; i += 1) delete map[entries[i]];
    data[key] = map;
  }

  // Step 2: Trim unpinned stream items if still large
  if (Array.isArray(data[STORAGE_KEYS.LIVE_STREAM]) && data[STORAGE_KEYS.LIVE_STREAM].length > 150) {
    const pinned = data[STORAGE_KEYS.LIVE_STREAM].filter((e) => e && e.pinned).slice(0, LIMITS.MAX_PINNED_STREAM);
    const unpinned = data[STORAGE_KEYS.LIVE_STREAM].filter((e) => e && !e.pinned).slice(0, 100);
    data[STORAGE_KEYS.LIVE_STREAM] = [...pinned, ...unpinned].sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
  }

  // Step 3: Trim oldest page scans
  if (Array.isArray(data[STORAGE_KEYS.PAGE_SCANS]) && data[STORAGE_KEYS.PAGE_SCANS].length > 150) {
    data[STORAGE_KEYS.PAGE_SCANS] = data[STORAGE_KEYS.PAGE_SCANS].slice(0, 150);
  }

  await storageSet({
    [STORAGE_KEYS.CACHE_AI]: data[STORAGE_KEYS.CACHE_AI],
    [STORAGE_KEYS.CACHE_FACT]: data[STORAGE_KEYS.CACHE_FACT],
    [STORAGE_KEYS.LIVE_STREAM]: data[STORAGE_KEYS.LIVE_STREAM],
    [STORAGE_KEYS.PAGE_SCANS]: data[STORAGE_KEYS.PAGE_SCANS]
  });
}

async function getDailyCounters() {
  const res = await storageGet([STORAGE_KEYS.DAILY_COUNTERS]);
  const counters = res[STORAGE_KEYS.DAILY_COUNTERS] && typeof res[STORAGE_KEYS.DAILY_COUNTERS] === 'object'
    ? res[STORAGE_KEYS.DAILY_COUNTERS]
    : {};
  const today = todayKey();
  if (!counters[today]) {
    counters[today] = {
      day: today,
      pangramRequests: 0,
      pangramWords: 0,
      pangramEstimatedCents: 0,
      pagesScanned: 0,
      misinfoWarnings: 0,
      verifiedClaims: 0
    };
  }
  // Retain last 30 days
  const days = Object.keys(counters).sort();
  while (days.length > 30) {
    delete counters[days.shift()];
  }
  return counters;
}

async function bumpDailyCounter(delta) {
  const counters = await getDailyCounters();
  const today = todayKey();
  const row = counters[today];
  for (const [k, v] of Object.entries(delta || {})) {
    if (typeof v === 'number' && Number.isFinite(v)) {
      row[k] = (row[k] || 0) + v;
    }
  }
  await storageSet({ [STORAGE_KEYS.DAILY_COUNTERS]: counters });
  return row;
}

/* ── Live Pangram 4.1 Async API Client ────────────────────────────────────── */

function getPangramBaseUrl(settings) {
  const raw = String((settings && settings.pangramBaseUrl) || 'https://text.external-api.pangram.com').trim();
  const safe = sanitizeHttpUrl(raw);
  return (safe || 'https://text.external-api.pangram.com').replace(/\/+$/, '');
}

async function waitForPangramQpsSlot() {
  const minIntervalMs = Math.ceil(1000 / Math.max(0.5, Math.min(3, pangramCircuit.qpsLimit || 2.5)));
  while (pangramCircuit.inFlight >= 2) {
    await sleep(120);
  }
  const elapsed = Date.now() - pangramCircuit.lastRequestAt;
  if (elapsed < minIntervalMs) {
    await sleep(minIntervalMs - elapsed);
  }
  pangramCircuit.lastRequestAt = Date.now();
}

function realignWindowOffsetsFallback(originalText, wText, startIdx, endIdx, cursor) {
  if (!wText) return { start: cursor, end: cursor };
  if (
    Number.isInteger(startIdx) &&
    Number.isInteger(endIdx) &&
    startIdx >= 0 &&
    endIdx <= originalText.length &&
    originalText.slice(startIdx, endIdx) === wText
  ) {
    return { start: startIdx, end: endIdx };
  }
  const trimmed = wText.trim();
  const directIdx = originalText.indexOf(trimmed, Math.max(0, cursor - 32));
  if (directIdx !== -1) {
    return { start: directIdx, end: directIdx + trimmed.length };
  }
  // Normalized whitespace & quote alignment
  const normChars = [];
  const origIdxMap = [];
  let prevSpace = false;
  for (let i = 0; i < originalText.length; i += 1) {
    let ch = originalText[i];
    if (ch === '\uFE0E' || ch === '\uFE0F' || ch === '\u2060' || ch === '\u200B') continue;
    if (ch === '\u2018' || ch === '\u2019') ch = "'";
    if (ch === '\u201C' || ch === '\u201D') ch = '"';
    if (/\s/.test(ch)) {
      if (!prevSpace) {
        normChars.push(' ');
        origIdxMap.push(i);
        prevSpace = true;
      }
    } else {
      normChars.push(ch);
      origIdxMap.push(i);
      prevSpace = false;
    }
  }
  const normOrig = normChars.join('');
  const normNeedle = trimmed
    .replace(/[\uFE0E\uFE0F\u2060\u200B]/g, '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\s+/g, ' ')
    .trim();

  if (!normNeedle) return null;
  const hit = normOrig.indexOf(normNeedle);
  if (hit === -1) return null;
  const s = origIdxMap[hit];
  const e = (origIdxMap[hit + normNeedle.length - 1] ?? s) + 1;
  return { start: s, end: Math.min(originalText.length, e) };
}

function normalizePangramResult(raw, originalText, textHash, evalMs) {
  const ai = getAI();
  if (ai && typeof ai.normalizePangramResponse === 'function') {
    const out = ai.normalizePangramResponse(raw, originalText, { textHash, evalMs });
    if (out && typeof out === 'object') {
      return { ...out, mode: 'pangram-api', textHash: out.textHash || textHash, evalMs };
    }
  }

  const fAI = Number(raw.fraction_ai ?? 0);
  const fAss = Number(raw.fraction_ai_assisted ?? 0);
  const fHum = Number(raw.fraction_human ?? Math.max(0, 1 - fAI - fAss));
  const aiProb = Math.round(clamp(0, 100, (fAI + 0.5 * fAss) * 100));

  let verdict = 'Likely Human';
  if (raw.prediction_short === 'AI' || aiProb >= 75) verdict = 'Likely AI';
  else if (raw.prediction_short === 'Mixed' || aiProb >= 40) verdict = 'Mixed / AI-Assisted';

  const segments = [];
  let cursor = 0;
  const rawWindows = Array.isArray(raw.windows) ? raw.windows : [];
  for (let i = 0; i < rawWindows.length; i += 1) {
    const w = rawWindows[i];
    if (!w || typeof w !== 'object') continue;
    const aligned = realignWindowOffsetsFallback(
      originalText,
      String(w.text || ''),
      w.start_index,
      w.end_index,
      cursor
    );
    if (!aligned || aligned.end <= aligned.start) continue;
    cursor = aligned.end;

    const probs = Array.isArray(w.class_probabilities) && w.class_probabilities.length === 3
      ? w.class_probabilities.map((p) => clamp(0, 1, Number(p) || 0))
      : null;

    const wProb = probs
      ? Math.round(clamp(0, 100, (probs[2] + 0.5 * probs[1]) * 100))
      : Math.round(clamp(0, 100, (Number(w.ai_assistance_score) || 0) * 100));

    let wVerdict = 'Likely Human';
    if (w.label === 'AI-Generated') wVerdict = 'Likely AI';
    else if (String(w.label || '').includes('AI-Assisted') || w.label === 'Mixed') wVerdict = 'Mixed / AI-Assisted';

    const segSignals = [];
    if (w.is_humanized && (Number(w.humanizer_score) || 0) >= 0.5) {
      segSignals.push({
        code: 'PANGRAM_HUMANIZER_DETECTED',
        group: 'PANGRAM_NEURAL',
        label: `AI Humanizer / Paraphraser Signature (${Number(w.humanizer_score).toFixed(2)})`,
        direction: 'ai',
        contribution: 25,
        detail: 'Pangram 4.1 neural humanizer detection head flagged paraphrased AI prose.'
      });
    } else if (wVerdict !== 'Likely Human') {
      segSignals.push({
        code: 'PANGRAM_NEURAL_WINDOW',
        group: 'PANGRAM_NEURAL',
        label: `${w.label || wVerdict} (${w.confidence || 'High'} confidence)`,
        direction: 'ai',
        contribution: Math.round(wProb / 3),
        detail: `Pangram ${raw.version || '4.1'} segment posterior classification.`
      });
    }

    segments.push({
      id: `pg_seg_${i}`,
      start: aligned.start,
      end: aligned.end,
      text: originalText.slice(aligned.start, aligned.end),
      aiProbability: wProb,
      verdict: wVerdict,
      confidence: w.confidence || (wProb >= 88 || wProb <= 15 ? 'High' : 'Medium'),
      wordCount: Number(w.word_count) || countWords(w.text || ''),
      pangramLabel: w.label || (wVerdict === 'Likely AI' ? 'AI-Generated' : wVerdict === 'Mixed / AI-Assisted' ? 'AI-Assisted' : 'Human Written'),
      aiAssistanceScore: Number(w.ai_assistance_score ?? wProb / 100),
      isHumanized: Boolean(w.is_humanized),
      humanizerScore: Number(w.humanizer_score ?? 0),
      classProbabilities: probs || (wVerdict === 'Likely AI' ? [0.02, 0.06, 0.92] : wVerdict === 'Mixed / AI-Assisted' ? [0.2, 0.65, 0.15] : [0.94, 0.04, 0.02]),
      signals: segSignals
    });
  }

  const topSignals = segments.flatMap((s) => s.signals).slice(0, 6);
  return {
    schemaVersion: '2.0',
    mode: 'pangram-api',
    modelVersion: `pangram-${raw.version || '4.1'}`,
    textHash,
    wordCount: countWords(originalText),
    sentenceCount: Math.max(1, originalText.split(/[.!?]+/).filter((x) => x.trim()).length),
    aiProbability: aiProb,
    fractionAI: clamp(0, 1, fAI),
    fractionAIAssisted: clamp(0, 1, fAss),
    fractionHuman: clamp(0, 1, fHum),
    verdict,
    confidence: aiProb >= 88 || aiProb <= 15 ? 'High' : 'Medium',
    headline: raw.headline || `${verdict} (${aiProb}%)`,
    summary: raw.prediction || `Pangram ${raw.version || '4.1'} classified this passage as ${verdict} (${aiProb}% AI).`,
    segments,
    forensicSignals: topSignals,
    metrics: {},
    guardrailsTriggered: [],
    dashboardLink: sanitizeHttpUrl(raw.dashboard_link || '') || null,
    cached: false,
    evalMs,
    fallbackReason: null
  };
}

function buildLocalFallbackReport(text, reason) {
  const ai = getAI();
  if (ai && typeof ai.detectAILocal === 'function') {
    const local = ai.detectAILocal(text);
    return {
      ...local,
      mode: reason ? 'local-fallback' : local.mode || 'local-forensic',
      fallbackReason: reason || null
    };
  }
  return {
    schemaVersion: '2.0',
    mode: 'local-fallback',
    modelVersion: 'fl-forensic-v2.0',
    wordCount: countWords(text),
    aiProbability: null,
    fractionAI: 0,
    fractionAIAssisted: 0,
    fractionHuman: 1,
    verdict: 'Insufficient Text',
    confidence: 'None',
    headline: 'Local Forensic Unavailable',
    summary: 'Fell back to local mode.',
    segments: [],
    forensicSignals: [],
    guardrailsTriggered: [],
    cached: false,
    evalMs: 0,
    fallbackReason: reason || 'NO_LOCAL_ENGINE'
  };
}

async function handlePangramAccount(msg) {
  const settings = await loadSettings();
  const apiKey = String((msg && msg.apiKey) || (settings.apiKeys && settings.apiKeys.pangram) || '').trim();
  if (!apiKey) {
    return { ok: false, error: 'No Pangram API key configured.' };
  }
  const baseUrl = getPangramBaseUrl(
    msg && msg.baseUrl ? { pangramBaseUrl: msg.baseUrl } : settings
  );
  const headers = { 'x-api-key': apiKey, Accept: 'application/json' };

  const [modelsRes, balanceRes, limitsRes, usageRes] = await Promise.allSettled([
    fetchWithTimeout(`${baseUrl}/models`, { headers }, 6000),
    fetchWithTimeout(`${baseUrl}/balance`, { headers }, 6000),
    fetchWithTimeout(`${baseUrl}/limits`, { headers }, 6000),
    fetchWithTimeout(`${baseUrl}/usage?month=${encodeURIComponent(monthKey())}`, { headers }, 6000)
  ]);

  let models = ['default'];
  let balance = null;
  let limits = null;
  let usage = null;
  let authError = null;

  if (modelsRes.status === 'fulfilled') {
    if (modelsRes.value.status === 401) {
      authError = 'HTTP 401: Invalid Pangram API key.';
    } else if (modelsRes.value.ok) {
      const json = await modelsRes.value.json().catch(() => ({}));
      if (Array.isArray(json.models) && json.models.length > 0) models = json.models;
    }
  } else {
    authError = `Network error reaching ${baseUrl}: ${modelsRes.reason && modelsRes.reason.message ? modelsRes.reason.message : 'Failed to fetch'}`;
  }

  if (balanceRes.status === 'fulfilled') {
    if (balanceRes.value.status === 401) authError = 'HTTP 401: Invalid Pangram API key.';
    else if (balanceRes.value.ok) balance = await balanceRes.value.json().catch(() => null);
  }

  if (limitsRes.status === 'fulfilled' && limitsRes.value.ok) {
    limits = await limitsRes.value.json().catch(() => null);
    if (limits && Number(limits.qps_limit) > 0) {
      pangramCircuit.qpsLimit = Number(limits.qps_limit);
    }
  }

  if (usageRes.status === 'fulfilled' && usageRes.value.ok) {
    usage = await usageRes.value.json().catch(() => null);
  }

  if (authError) {
    return { ok: false, error: authError };
  }

  await storageSet({
    [STORAGE_KEYS.PANGRAM_MODELS_CACHE]: { savedAt: Date.now(), models, qpsLimit: pangramCircuit.qpsLimit }
  });

  return {
    ok: true,
    models,
    credits: balance,
    qpsLimit: limits ? limits.qps_limit : pangramCircuit.qpsLimit,
    usage
  };
}

async function submitAndPollPangram(baseUrl, apiKey, text, model, publicDashboardLink) {
  const headers = {
    'Content-Type': 'application/json',
    'x-api-key': apiKey,
    Accept: 'application/json'
  };

  // Legacy synchronous endpoint support (if user configured text.api.pangram.com/v3)
  const isLegacyV3 = /\/v3$/i.test(baseUrl);
  const submitUrl = isLegacyV3 ? baseUrl : `${baseUrl}/task`;
  const payload = isLegacyV3
    ? { text, public_dashboard_link: Boolean(publicDashboardLink) }
    : { text, model, public_dashboard_link: Boolean(publicDashboardLink) };

  const submitResp = await fetchWithTimeout(
    submitUrl,
    { method: 'POST', headers, body: JSON.stringify(payload) },
    10000
  );

  if (!submitResp.ok) {
    const err = new Error(`HTTP_${submitResp.status}`);
    err.status = submitResp.status;
    err.retryAfter = submitResp.headers.get('retry-after');
    throw err;
  }

  const submitJson = await submitResp.json();
  if (submitJson && (submitJson.prediction_short || Array.isArray(submitJson.windows))) {
    return submitJson;
  }
  const taskId = submitJson && submitJson.task_id;
  if (!taskId) {
    throw new Error('PANGRAM_MISSING_TASK_ID');
  }

  const delays = [250, 400, 650, 900, 1100, 1300, 1500, 1500, 1500, 1500, 1500, 1500];
  const deadline = Date.now() + 20000;

  for (let i = 0; i < delays.length && Date.now() < deadline; i += 1) {
    const jitter = Math.round(delays[i] * (0.85 + Math.random() * 0.3));
    await sleep(jitter);
    const pollResp = await fetchWithTimeout(
      `${baseUrl}/task/${encodeURIComponent(taskId)}`,
      { method: 'GET', headers: { 'x-api-key': apiKey, Accept: 'application/json' } },
      8000
    );
    if (!pollResp.ok) {
      const err = new Error(`POLL_HTTP_${pollResp.status}`);
      err.status = pollResp.status;
      throw err;
    }
    const pollJson = await pollResp.json();
    if (pollJson && pollJson.stage === 'STAGE_SUCCESS') {
      return pollJson;
    }
    if (pollJson && pollJson.stage === 'STAGE_FAILED') {
      throw new Error(`PANGRAM_STAGE_FAILED:${pollJson.headline || 'unknown'}`);
    }
  }
  throw new Error('PANGRAM_POLL_TIMEOUT');
}

async function handlePangramScan(msg) {
  const start = Date.now();
  const text = String((msg && msg.text) || '');
  const words = countWords(text);
  const textHash = (msg && msg.textHash) || (await sha256Hex(text));

  if (words < 50) {
    return {
      ok: true,
      cached: false,
      report: buildLocalFallbackReport(text, 'BELOW_PANGRAM_50W_MIN')
    };
  }

  const settings = await loadSettings();
  const apiKey = String((settings.apiKeys && settings.apiKeys.pangram) || '').trim();
  if (!apiKey) {
    return {
      ok: true,
      cached: false,
      report: buildLocalFallbackReport(text, 'NO_PANGRAM_API_KEY')
    };
  }

  let model = String((msg && msg.model) || settings.pangramModel || 'pangram-4').trim() || 'default';
  const cacheKey = `pangram::${model}::${textHash}`;

  if (!(msg && msg.bypassCache)) {
    const cached = await cacheGet(STORAGE_KEYS.CACHE_AI, cacheKey, LIMITS.AI_PANGRAM_TTL_MS);
    if (cached) {
      return { ok: true, cached: true, report: { ...cached, cached: true } };
    }
  }

  // Circuit breaker checks
  const now = Date.now();
  if (pangramCircuit.invalidKey) {
    return { ok: false, cached: false, errorCode: 'HTTP_401', report: buildLocalFallbackReport(text, 'HTTP_401_INVALID_KEY') };
  }
  if (now < pangramCircuit.outOfCreditsUntil) {
    return { ok: false, cached: false, errorCode: 'HTTP_402', report: buildLocalFallbackReport(text, 'HTTP_402_INSUFFICIENT_CREDITS') };
  }
  if (now < pangramCircuit.cooldownUntil) {
    return { ok: false, cached: false, errorCode: 'CIRCUIT_OPEN', report: buildLocalFallbackReport(text, 'CIRCUIT_COOLDOWN') };
  }

  // Daily budget guardrails ($0.05 per 100 words)
  const counters = await getDailyCounters();
  const todayRow = counters[todayKey()];
  const estCents = Math.max(5, Math.ceil(words / 100) * 5);
  const dailyReqCap = Number(settings.pangramDailyLimit) || 50;
  const dailyCentsCap = Number(settings.pangramDailyBudgetCents) || 100;
  if (!(msg && msg.forceLive) && (todayRow.pangramRequests >= dailyReqCap || todayRow.pangramEstimatedCents + estCents > dailyCentsCap)) {
    return {
      ok: false,
      cached: false,
      errorCode: 'DAILY_BUDGET_CAP',
      report: buildLocalFallbackReport(text, 'DAILY_BUDGET_CAP_REACHED')
    };
  }

  const baseUrl = getPangramBaseUrl(settings);
  await waitForPangramQpsSlot();
  pangramCircuit.inFlight += 1;

  try {
    let raw;
    try {
      raw = await submitAndPollPangram(baseUrl, apiKey, text, model, settings.pangramPublicDashboardLink);
    } catch (firstErr) {
      if ((firstErr.status === 403 || firstErr.status === 422) && model !== 'default') {
        model = 'default';
        raw = await submitAndPollPangram(baseUrl, apiKey, text, 'default', settings.pangramPublicDashboardLink);
      } else if (firstErr.status === 429) {
        const waitMs = Math.min(5000, Math.max(1000, (Number(firstErr.retryAfter) || 1.5) * 1000));
        await sleep(waitMs);
        raw = await submitAndPollPangram(baseUrl, apiKey, text, model, settings.pangramPublicDashboardLink);
      } else if (firstErr.status === 503) {
        await sleep(1500);
        raw = await submitAndPollPangram(baseUrl, apiKey, text, model, settings.pangramPublicDashboardLink);
      } else {
        throw firstErr;
      }
    }

    pangramCircuit.consecutiveFailures = 0;
    const report = normalizePangramResult(raw, text, textHash, Date.now() - start);
    await cachePut(STORAGE_KEYS.CACHE_AI, cacheKey, report, LIMITS.MAX_AI_CACHE);
    await bumpDailyCounter({
      pangramRequests: 1,
      pangramWords: words,
      pangramEstimatedCents: estCents
    });
    return { ok: true, cached: false, report };
  } catch (err) {
    const code = err && err.status ? `HTTP_${err.status}` : (err && err.message) || 'PANGRAM_ERROR';
    if (err && err.status === 401) {
      pangramCircuit.invalidKey = true;
    } else if (err && err.status === 402) {
      pangramCircuit.outOfCreditsUntil = Date.now() + 30 * 60 * 1000;
    } else {
      pangramCircuit.consecutiveFailures += 1;
      if (pangramCircuit.consecutiveFailures >= 3) {
        pangramCircuit.cooldownUntil = Date.now() + 2 * 60 * 1000;
      }
    }
    return {
      ok: false,
      cached: false,
      errorCode: code,
      report: buildLocalFallbackReport(text, code)
    };
  } finally {
    pangramCircuit.inFlight = Math.max(0, pangramCircuit.inFlight - 1);
  }
}

/* ── Tier-2 Zero-Key Authoritative Live Verification Connectors ───────────── */

function acquireTier2Slot() {
  return new Promise((resolve) => {
    if (tier2InFlight < LIMITS.TIER2_MAX_CONCURRENT) {
      tier2InFlight += 1;
      resolve();
    } else {
      tier2WaitQueue.push(resolve);
    }
  });
}

function releaseTier2Slot() {
  tier2InFlight = Math.max(0, tier2InFlight - 1);
  if (tier2WaitQueue.length > 0 && tier2InFlight < LIMITS.TIER2_MAX_CONCURRENT) {
    tier2InFlight += 1;
    const next = tier2WaitQueue.shift();
    if (next) next();
  }
}

function tokenizeSet(text) {
  const stop = new Set([
    'the', 'and', 'for', 'that', 'with', 'this', 'from', 'have', 'were', 'been',
    'will', 'would', 'their', 'about', 'into', 'over', 'after', 'under', 'also',
    'they', 'than', 'more', 'most', 'some', 'such', 'only', 'very', 'just', 'said'
  ]);
  const out = new Set();
  for (const w of String(text || '').toLowerCase().match(/[a-z0-9]{3,}/g) || []) {
    if (!stop.has(w)) out.add(w);
  }
  return out;
}

function jaccardOverlap(a, b) {
  const sa = tokenizeSet(a);
  const sb = tokenizeSet(b);
  if (sa.size === 0 || sb.size === 0) return 0;
  let inter = 0;
  for (const w of sa) {
    if (sb.has(w)) inter += 1;
  }
  return inter / Math.max(1, sa.size + sb.size - inter);
}

function reconstructOpenAlexAbstract(inverted) {
  if (!inverted || typeof inverted !== 'object') return '';
  const words = [];
  for (const [token, positions] of Object.entries(inverted)) {
    if (!Array.isArray(positions)) continue;
    for (const pos of positions) {
      if (Number.isInteger(pos) && pos >= 0 && pos < 120) {
        words[pos] = token;
      }
    }
  }
  return words.filter(Boolean).join(' ').slice(0, 360);
}

async function queryWikipedia(query) {
  const searchUrl = `https://en.wikipedia.org/w/rest.php/v1/search/page?q=${encodeURIComponent(query)}&limit=3`;
  const sResp = await fetchWithTimeout(searchUrl, { headers: { Accept: 'application/json' } }, LIMITS.TIER2_TIMEOUT_MS);
  if (!sResp.ok) return [];
  const sJson = await sResp.json();
  const top = Array.isArray(sJson.pages) && sJson.pages[0];
  if (!top || !top.key) return [];

  const sumUrl = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(top.key)}`;
  const sumResp = await fetchWithTimeout(sumUrl, { headers: { Accept: 'application/json' } }, LIMITS.TIER2_TIMEOUT_MS);
  if (!sumResp.ok) return [];
  const sum = await sumResp.json();
  const pageUrl = sanitizeHttpUrl(sum?.content_urls?.desktop?.page || `https://en.wikipedia.org/wiki/${encodeURIComponent(top.key)}`);
  if (!pageUrl) return [];

  return [{
    label: `Wikipedia — ${sum.title || top.title}`,
    url: pageUrl,
    domain: 'en.wikipedia.org',
    sourceType: 'encyclopedic',
    provenanceTier: 'SecondaryJournalistic',
    snippet: String(sum.extract || top.description || '').slice(0, 320),
    connector: 'wikipedia'
  }];
}

async function queryWikidata(query, claimText) {
  const entityCandidate = String(query || '').split(/\s+/).slice(0, 4).join(' ');
  if (!entityCandidate) return { links: [], structuralMatch: false };
  const sUrl = `https://www.wikidata.org/w/api.php?action=wbsearchentities&format=json&language=en&limit=2&search=${encodeURIComponent(entityCandidate)}`;
  const sResp = await fetchWithTimeout(sUrl, { headers: { Accept: 'application/json' } }, LIMITS.TIER2_TIMEOUT_MS);
  if (!sResp.ok) return { links: [], structuralMatch: false };
  const sJson = await sResp.json();
  const item = Array.isArray(sJson.search) && sJson.search[0];
  if (!item || !item.id) return { links: [], structuralMatch: false };

  const eUrl = `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${encodeURIComponent(item.id)}&props=claims|labels|descriptions&languages=en&format=json`;
  const eResp = await fetchWithTimeout(eUrl, { headers: { Accept: 'application/json' } }, LIMITS.TIER2_TIMEOUT_MS);
  if (!eResp.ok) return { links: [], structuralMatch: false };
  const eJson = await eResp.json();
  const ent = eJson?.entities?.[item.id];
  if (!ent) return { links: [], structuralMatch: false };

  const claims = ent.claims || {};
  let structuralMatch = false;
  let structuralDetail = '';

  // Check inception/point-in-time years (P571 / P585)
  const yearsInClaim = new Set((String(claimText || '').match(/\b(1[6-9]\d{2}|20[0-2]\d)\b/g) || []));
  for (const prop of ['P571', 'P585']) {
    const arr = Array.isArray(claims[prop]) ? claims[prop] : [];
    for (const c of arr) {
      const timeVal = c?.mainsnak?.datavalue?.value?.time;
      const m = typeof timeVal === 'string' && timeVal.match(/\+?(\d{4})-/);
      if (m && yearsInClaim.has(m[1])) {
        structuralMatch = true;
        structuralDetail = `Wikidata ${item.id} ${prop} confirms year ${m[1]}.`;
      }
    }
  }

  const wdUrl = sanitizeHttpUrl(`https://www.wikidata.org/wiki/${encodeURIComponent(item.id)}`);
  return {
    structuralMatch,
    structuralDetail,
    links: wdUrl ? [{
      label: `Wikidata ${item.id} — ${ent.labels?.en?.value || item.label || entityCandidate}`,
      url: wdUrl,
      domain: 'www.wikidata.org',
      sourceType: 'encyclopedic',
      provenanceTier: 'SecondaryJournalistic',
      snippet: structuralDetail || ent.descriptions?.en?.value || item.description || '',
      connector: 'wikidata'
    }] : []
  };
}

async function queryCrossref(query, claimText) {
  const doiMatch = String(claimText || '').match(/\b(10\.\d{4,9}\/[-._;()/:A-Z0-9]+)\b/i);
  let items = [];
  let exactDoiMatch = false;

  if (doiMatch) {
    const doi = doiMatch[1].replace(/[.,;)\]]+$/, '');
    const dUrl = `https://api.crossref.org/works/${encodeURIComponent(doi)}?mailto=freedomlabs@jackdestmanalive.com`;
    const dResp = await fetchWithTimeout(dUrl, { headers: { Accept: 'application/json' } }, LIMITS.TIER2_TIMEOUT_MS);
    if (dResp.ok) {
      const dJson = await dResp.json();
      if (dJson && dJson.message) {
        items = [dJson.message];
        exactDoiMatch = true;
      }
    }
  }

  if (items.length === 0) {
    const sUrl = `https://api.crossref.org/works?query.bibliographic=${encodeURIComponent(query)}&rows=3&select=DOI,title,author,published-print,published-online,container-title,is-referenced-by-count,URL&mailto=freedomlabs@jackdestmanalive.com`;
    const sResp = await fetchWithTimeout(sUrl, { headers: { Accept: 'application/json' } }, LIMITS.TIER2_TIMEOUT_MS);
    if (sResp.ok) {
      const sJson = await sResp.json();
      items = Array.isArray(sJson?.message?.items) ? sJson.message.items : [];
    }
  }

  const links = [];
  for (const it of items.slice(0, 2)) {
    const doi = it.DOI ? String(it.DOI) : '';
    const url = sanitizeHttpUrl(doi ? `https://doi.org/${doi}` : it.URL || '');
    if (!url) continue;
    const title = Array.isArray(it.title) ? it.title[0] : (it.title || doi);
    const journal = Array.isArray(it['container-title']) ? it['container-title'][0] : '';
    const year = it?.['published-print']?.['date-parts']?.[0]?.[0] || it?.['published-online']?.['date-parts']?.[0]?.[0] || '';
    links.push({
      label: `${title}${journal ? ` (${journal})` : ''}`.slice(0, 140),
      url,
      domain: domainFromUrl(url) || 'doi.org',
      sourceType: 'peer_reviewed',
      provenanceTier: 'PeerReviewedMeta',
      year: year || undefined,
      doi: doi || undefined,
      snippet: `Cited ${it['is-referenced-by-count'] || 0}× in Crossref.`,
      connector: 'crossref'
    });
  }
  return { links, exactDoiMatch };
}

async function queryOpenAlex(query) {
  const sUrl = `https://api.openalex.org/works?search=${encodeURIComponent(query)}&per_page=3&sort=relevance_score:desc&select=id,doi,title,publication_year,cited_by_count,primary_location,open_access,abstract_inverted_index&mailto=freedomlabs@jackdestmanalive.com`;
  const resp = await fetchWithTimeout(sUrl, { headers: { Accept: 'application/json' } }, LIMITS.TIER2_TIMEOUT_MS);
  if (!resp.ok) return [];
  const json = await resp.json();
  const works = Array.isArray(json.results) ? json.results : [];
  const links = [];
  for (const w of works.slice(0, 2)) {
    const rawUrl = w?.open_access?.oa_url || w.doi || w?.primary_location?.landing_page_url || w.id;
    const url = sanitizeHttpUrl(rawUrl);
    if (!url) continue;
    const abstractText = reconstructOpenAlexAbstract(w.abstract_inverted_index);
    links.push({
      label: String(w.title || 'OpenAlex Peer-Reviewed Study').slice(0, 140),
      url,
      domain: domainFromUrl(url) || 'openalex.org',
      sourceType: 'peer_reviewed',
      provenanceTier: 'PeerReviewedMeta',
      year: w.publication_year || undefined,
      doi: typeof w.doi === 'string' ? w.doi.replace(/^https?:\/\/doi\.org\//i, '') : undefined,
      snippet: abstractText || `OpenAlex cited ${w.cited_by_count || 0}× (${w.publication_year || ''}).`,
      connector: 'openalex'
    });
  }
  return links;
}

async function queryFederalRegister(query, claimText) {
  const fields = ['title', 'html_url', 'pdf_url', 'publication_date', 'abstract', 'agencies', 'document_number', 'cfr_references']
    .map((f) => `fields[]=${encodeURIComponent(f)}`)
    .join('&');
  const sUrl = `https://www.federalregister.gov/api/v1/documents.json?conditions[term]=${encodeURIComponent(query)}&per_page=3&order=relevance&${fields}`;
  const resp = await fetchWithTimeout(sUrl, { headers: { Accept: 'application/json' } }, LIMITS.TIER2_TIMEOUT_MS);
  if (!resp.ok) return { links: [], deterministicMatch: false };
  const json = await resp.json();
  const docs = Array.isArray(json.results) ? json.results : [];

  const cfrMatch = String(claimText || '').match(/\b(\d+)\s+C\.?F\.?R\.?\s+(?:Part\s+)?(\d+)/i);
  const yearMatch = String(claimText || '').match(/\b(20\d{2}|19\d{2})\b/);
  let deterministicMatch = false;
  const links = [];

  for (const doc of docs.slice(0, 2)) {
    const url = sanitizeHttpUrl(doc.html_url || doc.pdf_url || '');
    if (!url) continue;
    const pubYear = String(doc.publication_date || '').slice(0, 4);
    const cfrRefs = Array.isArray(doc.cfr_references) ? doc.cfr_references : [];

    if (cfrMatch) {
      const wantTitle = Number(cfrMatch[1]);
      const wantPart = Number(cfrMatch[2]);
      const hasCfr = cfrRefs.some((r) => Number(r.title) === wantTitle && Number(r.part) === wantPart);
      if (hasCfr && (!yearMatch || yearMatch[1] === pubYear)) {
        deterministicMatch = true;
      }
    }

    const agencyNames = Array.isArray(doc.agencies)
      ? doc.agencies.map((a) => a.short_name || a.name).filter(Boolean).slice(0, 2).join(', ')
      : '';
    links.push({
      label: `${doc.title || 'Federal Register Document'}${agencyNames ? ` (${agencyNames})` : ''}`.slice(0, 140),
      url,
      domain: 'www.federalregister.gov',
      sourceType: 'statutory',
      provenanceTier: 'PrimaryArchival',
      year: pubYear || undefined,
      snippet: String(doc.abstract || `Document #${doc.document_number || ''}`).slice(0, 280),
      connector: 'federal-register'
    });
  }

  return { links, deterministicMatch };
}

function buildQuickSearchLinks(query) {
  const q = encodeURIComponent(String(query || '').slice(0, 110));
  return [
    {
      label: 'Search Google Scholar',
      url: `https://scholar.google.com/scholar?q=${q}`,
      domain: 'scholar.google.com',
      sourceType: 'search',
      provenanceTier: 'PeerReviewedMeta'
    },
    {
      label: 'Search Congress.gov & Federal Statutes',
      url: `https://www.congress.gov/search?q=${q}`,
      domain: 'www.congress.gov',
      sourceType: 'search',
      provenanceTier: 'PrimaryArchival'
    }
  ];
}

async function verifySingleClaimTier2(claim) {
  const claimText = String(claim.text || '');
  const query = String(claim.normalizedQuery || claimText).slice(0, 110).trim();
  if (!query) return null;

  const cacheKey = `t2::${claim.claimType || 'GEN'}::${await sha256Hex(query.toLowerCase())}`;
  const cached = await cacheGet(STORAGE_KEYS.CACHE_FACT, cacheKey, LIMITS.FACT_TTL_MS);
  if (cached) return { ...cached, cached: true };

  // Prefer engine's built-in Tier-2 verifier if available
  const fact = getFact();
  if (fact && typeof fact.verifyClaimTier2 === 'function') {
    await acquireTier2Slot();
    try {
      const engineRes = await fact.verifyClaimTier2(claim, { timeoutMs: LIMITS.TIER2_TIMEOUT_MS });
      if (engineRes && typeof engineRes === 'object') {
        await cachePut(STORAGE_KEYS.CACHE_FACT, cacheKey, engineRes, LIMITS.MAX_FACT_CACHE);
        return engineRes;
      }
    } catch (_) {
      // Fall through to native SW connectors
    } finally {
      releaseTier2Slot();
    }
  }

  await acquireTier2Slot();
  try {
    const type = claim.claimType || 'STATISTICAL_QUANTITATIVE';
    const hasUsAgency = /\b(FTC|FCC|SEC|FDA|EPA|DOJ|DHS|CFR|Federal Register|executive order|final rule)\b/i.test(claimText);
    const jobs = [];

    if (type === 'SCIENTIFIC_MEDICAL_CLIMATE') {
      jobs.push(queryOpenAlex(query).then((links) => ({ kind: 'openalex', links })));
      jobs.push(queryCrossref(query, claimText).then((r) => ({ kind: 'crossref', ...r })));
      jobs.push(queryWikipedia(query).then((links) => ({ kind: 'wikipedia', links })));
    } else if (type === 'LEGAL_CONSTITUTIONAL' || hasUsAgency) {
      jobs.push(queryFederalRegister(query, claimText).then((r) => ({ kind: 'fedreg', ...r })));
      jobs.push(queryWikipedia(query).then((links) => ({ kind: 'wikipedia', links })));
      jobs.push(queryWikidata(query, claimText).then((r) => ({ kind: 'wikidata', ...r })));
    } else if (type === 'CORPORATE_MEDIA_OWNERSHIP') {
      jobs.push(queryWikidata(query, claimText).then((r) => ({ kind: 'wikidata', ...r })));
      jobs.push(queryFederalRegister(query, claimText).then((r) => ({ kind: 'fedreg', ...r })));
      jobs.push(queryWikipedia(query).then((links) => ({ kind: 'wikipedia', links })));
    } else if (type === 'ECONOMIC_POLICY_LABOR') {
      jobs.push(queryFederalRegister(query, claimText).then((r) => ({ kind: 'fedreg', ...r })));
      jobs.push(queryOpenAlex(query).then((links) => ({ kind: 'openalex', links })));
      jobs.push(queryWikipedia(query).then((links) => ({ kind: 'wikipedia', links })));
    } else if (type === 'HISTORICAL_ARCHIVAL' || type === 'QUOTE_ATTRIBUTION') {
      jobs.push(queryWikipedia(query).then((links) => ({ kind: 'wikipedia', links })));
      jobs.push(queryWikidata(query, claimText).then((r) => ({ kind: 'wikidata', ...r })));
      jobs.push(queryCrossref(query, claimText).then((r) => ({ kind: 'crossref', ...r })));
    } else {
      jobs.push(queryOpenAlex(query).then((links) => ({ kind: 'openalex', links })));
      jobs.push(queryWikipedia(query).then((links) => ({ kind: 'wikipedia', links })));
    }

    const settled = await Promise.allSettled(jobs);
    const allLinks = [];
    let promoted = false;
    let promotedTier = 'SecondaryJournalistic';
    let promotedScore = 20;
    let explanation = 'Live authoritative sources retrieved for reader inspection.';

    for (const s of settled) {
      if (s.status !== 'fulfilled' || !s.value) continue;
      const val = s.value;
      if (Array.isArray(val.links)) {
        for (const l of val.links) {
          if (l && sanitizeHttpUrl(l.url)) allLinks.push(l);
        }
      }
      if (val.kind === 'fedreg' && val.deterministicMatch) {
        promoted = true;
        promotedTier = 'PrimaryArchival';
        promotedScore = 94;
        explanation = 'Verified against matching U.S. Federal Register CFR citation & agency record.';
      } else if (val.kind === 'crossref' && val.exactDoiMatch) {
        promoted = true;
        promotedTier = 'PeerReviewedMeta';
        promotedScore = 90;
        explanation = 'Verified against exact Crossref DOI peer-reviewed publication record.';
      } else if (val.kind === 'wikidata' && val.structuralMatch) {
        promoted = true;
        promotedTier = 'SecondaryJournalistic';
        promotedScore = 70;
        explanation = val.structuralDetail || 'Corroborated via structured Wikidata property record.';
      }
    }

    // Deduplicate links by URL and cap at 4
    const seen = new Set();
    const dedupLinks = [];
    for (const link of allLinks) {
      if (seen.has(link.url)) continue;
      seen.add(link.url);
      dedupLinks.push(link);
      if (dedupLinks.length >= 4) break;
    }

    const result = {
      claimId: claim.id,
      kind: promoted ? 'VERIFIED_ACCURATE' : 'NEEDS_CONTEXT_UNVERIFIED',
      subKind: promoted ? 'TIER2_STRUCTURAL_MATCH' : 'LIVE_SOURCES_ATTACHED',
      provenanceTier: promoted ? promotedTier : 'UnverifiedAssertion',
      epistemicTrustScore: promoted ? promotedScore : 20,
      explanation: dedupLinks.length > 0
        ? explanation
        : 'No direct authoritative Tier-2 match found; use quick primary-source search links below.',
      primaryLinks: dedupLinks,
      searchLinks: buildQuickSearchLinks(query),
      leanTheorem: promoted
        ? 'FreedomLabs.FactualEvidence.every_vault_record_well_formed'
        : 'FreedomLabs.FactualEvidence.unverified_assertion_never_high_trust',
      source: 'tier2-live-api',
      cached: false
    };

    await cachePut(STORAGE_KEYS.CACHE_FACT, cacheKey, result, LIMITS.MAX_FACT_CACHE);
    return result;
  } finally {
    releaseTier2Slot();
  }
}

async function handleFactVerifyTier2(msg) {
  const settings = await loadSettings();
  if (!settings.tier2LiveEnabled && !(msg && msg.forceLive)) {
    return { ok: true, skipped: true, results: {} };
  }
  const claims = Array.isArray(msg && msg.claims) ? msg.claims.slice(0, 6) : [];
  const results = {};
  await Promise.allSettled(
    claims.map(async (claim) => {
      if (!claim || !claim.id) return;
      const res = await verifySingleClaimTier2(claim);
      if (res) results[claim.id] = res;
    })
  );
  return { ok: true, results };
}

/* ── Tier-3 Optional Google ClaimReview & BYOK LLM Verification ───────────── */

async function queryGoogleClaimReview(claimText, apiKey) {
  const url = `https://factchecktools.googleapis.com/v1alpha1/claims:search?query=${encodeURIComponent(claimText.slice(0, 180))}&languageCode=en&pageSize=3&key=${encodeURIComponent(apiKey)}`;
  const resp = await fetchWithTimeout(url, { headers: { Accept: 'application/json' } }, 5000);
  if (!resp.ok) return [];
  const json = await resp.json();
  const claims = Array.isArray(json.claims) ? json.claims : [];
  const hits = [];

  for (const c of claims) {
    const overlap = jaccardOverlap(claimText, c.text || '');
    if (overlap < 0.45) continue;
    for (const review of Array.isArray(c.claimReview) ? c.claimReview : []) {
      const safeUrl = sanitizeHttpUrl(review.url || '');
      if (!safeUrl) continue;
      const rating = String(review.textualRating || '');
      let normalizedVerdict = 'NEEDS_CONTEXT_UNVERIFIED';
      if (/\b(false|pants\s+on\s+fire|fabricated|altered|hoax|incorrect|fake|four\s+pinocchios|mostly\s+false|debunked)\b/i.test(rating)) {
        normalizedVerdict = 'MISINFORMATION_DISPUTED';
      } else if (/\b(true|accurate|correct|verified)\b/i.test(rating) && !/\b(half|partly|mostly\s+false)\b/i.test(rating)) {
        normalizedVerdict = 'VERIFIED_ACCURATE';
      }
      hits.push({
        publisher: review?.publisher?.name || review?.publisher?.site || 'Fact-Checker',
        site: review?.publisher?.site || domainFromUrl(safeUrl),
        url: safeUrl,
        title: String(review.title || c.text || 'ClaimReview').slice(0, 160),
        reviewDate: review.reviewDate || '',
        textualRating: rating,
        normalizedVerdict,
        provenanceTier: 'SecondaryJournalistic',
        epistemicTrustScore: 72,
        overlap: Number(overlap.toFixed(2))
      });
    }
  }
  return hits;
}

async function queryByokLlmVerifier(claimText, evidenceList, settings) {
  const provider = settings.tier3LlmProvider || 'openrouter';
  const keys = settings.apiKeys || {};
  const numberedSources = evidenceList.slice(0, 6).map((e, i) => ({
    index: i,
    label: e.label,
    domain: e.domain,
    url: e.url,
    snippet: e.snippet || ''
  }));

  const systemPrompt = [
    'You are an objective empirical fact-checking verifier.',
    'Given a claim and numbered retrieved primary sources, return ONLY strict JSON with keys:',
    'verdict ("VERIFIED_ACCURATE" | "MISINFORMATION_DISPUTED" | "NEEDS_CONTEXT_UNVERIFIED"),',
    'confidence (0..100), explanation (concise neutral string), correction (string or empty),',
    'confounders (array of strings), citedSourceIndices (array of integer indices from the provided list).',
    'NEVER invent URLs. Only cite provided source indices.'
  ].join(' ');

  const userPrompt = JSON.stringify({ claim: claimText, sources: numberedSources });

  let endpoint = '';
  let headers = { 'Content-Type': 'application/json' };
  let body = null;

  if (provider === 'openai' && keys.openai) {
    endpoint = 'https://api.openai.com/v1/chat/completions';
    headers.Authorization = `Bearer ${keys.openai.trim()}`;
    body = {
      model: settings.tier3LlmModel || 'gpt-4o-mini',
      temperature: 0,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt }
      ]
    };
  } else if (provider === 'openrouter' && keys.openrouter) {
    endpoint = 'https://openrouter.ai/api/v1/chat/completions';
    headers.Authorization = `Bearer ${keys.openrouter.trim()}`;
    headers['HTTP-Referer'] = 'https://jackdestmanalive.com/freedomlabs/';
    headers['X-Title'] = 'FreedomLabs Chrome Extension v2';
    body = {
      model: settings.tier3LlmModel || 'openai/gpt-4o-mini',
      temperature: 0,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt }
      ]
    };
  } else if (provider === 'gemini' && keys.gemini) {
    const m = encodeURIComponent(settings.tier3LlmModel || 'gemini-2.0-flash');
    endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent?key=${encodeURIComponent(keys.gemini.trim())}`;
    body = {
      generationConfig: { temperature: 0, responseMimeType: 'application/json' },
      contents: [{ role: 'user', parts: [{ text: `${systemPrompt}\n\n${userPrompt}` }] }]
    };
  } else if (provider === 'custom' && settings.customProvider && settings.customProvider.baseUrl) {
    const safeBase = sanitizeHttpUrl(settings.customProvider.baseUrl);
    if (!safeBase) return null;
    endpoint = `${safeBase.replace(/\/+$/, '')}/chat/completions`;
    if (settings.customProvider.apiKey) {
      headers.Authorization = `Bearer ${settings.customProvider.apiKey.trim()}`;
    }
    body = {
      model: settings.customProvider.model || 'local-model',
      temperature: 0,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt }
      ]
    };
  } else {
    return null;
  }

  const resp = await fetchWithTimeout(endpoint, { method: 'POST', headers, body: JSON.stringify(body) }, 12000);
  if (!resp.ok) return null;
  const json = await resp.json();

  let rawText = '';
  if (provider === 'gemini') {
    rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  } else {
    rawText = json?.choices?.[0]?.message?.content || '';
  }

  const jsonMatch = rawText.match(/\{[\s\S]*\}/);
  if (!jsonMatch) return null;
  const parsed = JSON.parse(jsonMatch[0]);

  // URL Anti-Hallucination Invariant: ONLY allow indices pointing to verified Tier-1/Tier-2 sources
  const citedIndices = Array.isArray(parsed.citedSourceIndices) ? parsed.citedSourceIndices : [];
  const verifiedLinks = [];
  for (const idx of citedIndices) {
    if (Number.isInteger(idx) && idx >= 0 && idx < numberedSources.length) {
      const src = evidenceList[idx];
      if (src && sanitizeHttpUrl(src.url)) verifiedLinks.push(src);
    }
  }

  const allowedVerdicts = new Set(['VERIFIED_ACCURATE', 'MISINFORMATION_DISPUTED', 'NEEDS_CONTEXT_UNVERIFIED']);
  const verdict = allowedVerdicts.has(parsed.verdict) ? parsed.verdict : 'NEEDS_CONTEXT_UNVERIFIED';

  return {
    verdict,
    confidence: clamp(0, 100, Number(parsed.confidence) || 50),
    explanation: String(parsed.explanation || '').replace(/https?:\/\/\S+/gi, '[source]').slice(0, 400),
    correction: String(parsed.correction || '').replace(/https?:\/\/\S+/gi, '[source]').slice(0, 400),
    confounders: Array.isArray(parsed.confounders) ? parsed.confounders.slice(0, 4).map((x) => String(x).slice(0, 160)) : [],
    primaryLinks: verifiedLinks,
    provenanceTier: verifiedLinks.length > 0 ? (verifiedLinks[0].provenanceTier || 'SecondaryJournalistic') : 'UnverifiedAssertion',
    source: 'tier3-llm'
  };
}

async function handleFactVerifyTier3(msg) {
  const settings = await loadSettings();
  const claimText = String((msg && msg.claim && msg.claim.text) || (msg && msg.text) || '').trim();
  if (!claimText) return { ok: false, claimReviewHits: [], llmVerdict: null };

  const claimReviewHits = [];
  let llmVerdict = null;

  if ((msg.useClaimReview ?? settings.tier3ClaimReviewEnabled) && settings.apiKeys && settings.apiKeys.googleFactCheck) {
    try {
      const hits = await queryGoogleClaimReview(claimText, settings.apiKeys.googleFactCheck.trim());
      claimReviewHits.push(...hits);
    } catch (_) {
      // Non-fatal
    }
  }

  if (msg.useLlm ?? settings.tier3LlmEnabled) {
    try {
      const evidence = Array.isArray(msg.tier2Evidence) ? msg.tier2Evidence : [];
      llmVerdict = await queryByokLlmVerifier(claimText, evidence, settings);
    } catch (_) {
      // Non-fatal
    }
  }

  return { ok: true, claimReviewHits, llmVerdict };
}

/* ── Telemetry Storage, Rolling Domain Ledger & Exporters ─────────────────── */

function computeReputationTier(rec) {
  if (!rec || (rec.scanCount || 0) < 3) return 'Insufficient Sample';
  if (rec.emaFreedomScore < 50 || rec.misinfoPer1000Words >= 2.0) return 'Elevated Misinfo / Propaganda Risk';
  if (rec.highAiBlockRate >= 0.45 && (rec.emaAiPct ?? 0) >= 60) return 'High AI Content Rate';
  if (rec.emaFreedomScore >= 82 && rec.misinfoPer1000Words < 0.4) return 'High Epistemic Trust';
  if (rec.emaFreedomScore >= 68) return 'Mostly Objective';
  return 'Mixed / Editorial Slant';
}

function updateDomainRecord(prev, pageScan) {
  const tel = getTelemetry();
  if (tel && typeof tel.updateDomainReputation === 'function') {
    try {
      return tel.updateDomainReputation(prev, pageScan);
    } catch (_) {
      // Fall through to built-in aggregator
    }
  }

  const now = pageScan.timestamp || Date.now();
  const day = new Date(now).toISOString().slice(0, 10);
  const fScore = clamp(0, 100, Number(pageScan.freedomScore) || 0);
  const aiPct = pageScan.aiEstimatePct === null || pageScan.aiEstimatePct === undefined
    ? null
    : clamp(0, 100, Number(pageScan.aiEstimatePct) || 0);
  const words = Math.max(0, Number(pageScan.wordsScanned) || 0);
  const counts = pageScan.counts || {};
  const srcQ = clamp(0, 100, Number(pageScan.sourceQualityScore) || 50);

  if (!prev) {
    const totals = {
      verifiedClaims: counts.verifiedClaims || 0,
      misinformationWarnings: counts.misinformationWarnings || 0,
      propagandaBiasSpans: counts.propagandaBiasSpans || 0,
      censorshipRefusals: counts.censorshipRefusals || 0,
      needsContextSpans: counts.needsContextSpans || 0
    };
    const wordsK = Math.max(0.1, words / 1000);
    const rec = {
      domain: pageScan.domain,
      firstSeenAt: now,
      lastSeenAt: now,
      scanCount: 1,
      totalWordsScanned: words,
      avgFreedomScore: Math.round(fScore),
      emaFreedomScore: Number(fScore.toFixed(1)),
      minFreedomScore: Math.round(fScore),
      maxFreedomScore: Math.round(fScore),
      avgAiPct: aiPct === null ? null : Math.round(aiPct),
      emaAiPct: aiPct === null ? null : Number(aiPct.toFixed(1)),
      highAiBlockRate: pageScan.blocksScanned > 0
        ? Number(((counts.aiLikelyBlocks || 0) / pageScan.blocksScanned).toFixed(3))
        : (aiPct !== null && aiPct >= 75 ? 1 : 0),
      totals,
      misinfoPer1000Words: Number((totals.misinformationWarnings / wordsK).toFixed(2)),
      propagandaPer1000Words: Number((totals.propagandaBiasSpans / wordsK).toFixed(2)),
      avgSourceQualityScore: Math.round(srcQ),
      reputationTier: 'Insufficient Sample',
      dailyHistory: [{
        day,
        scans: 1,
        avgFreedom: Math.round(fScore),
        avgAi: aiPct === null ? null : Math.round(aiPct),
        misinfo: counts.misinformationWarnings || 0,
        verified: counts.verifiedClaims || 0
      }]
    };
    rec.reputationTier = computeReputationTier(rec);
    return rec;
  }

  const n = (prev.scanCount || 0) + 1;
  const totalWords = (prev.totalWordsScanned || 0) + words;
  const avgFreedom = ((prev.avgFreedomScore || 0) * (n - 1) + fScore) / n;
  const emaFreedom = 0.25 * fScore + 0.75 * (prev.emaFreedomScore ?? fScore);

  let avgAi = prev.avgAiPct;
  let emaAi = prev.emaAiPct;
  if (aiPct !== null) {
    avgAi = prev.avgAiPct === null || prev.avgAiPct === undefined
      ? aiPct
      : ((prev.avgAiPct * (n - 1)) + aiPct) / n;
    emaAi = prev.emaAiPct === null || prev.emaAiPct === undefined
      ? aiPct
      : (0.25 * aiPct + 0.75 * prev.emaAiPct);
  }

  const totals = {
    verifiedClaims: (prev.totals?.verifiedClaims || 0) + (counts.verifiedClaims || 0),
    misinformationWarnings: (prev.totals?.misinformationWarnings || 0) + (counts.misinformationWarnings || 0),
    propagandaBiasSpans: (prev.totals?.propagandaBiasSpans || 0) + (counts.propagandaBiasSpans || 0),
    censorshipRefusals: (prev.totals?.censorshipRefusals || 0) + (counts.censorshipRefusals || 0),
    needsContextSpans: (prev.totals?.needsContextSpans || 0) + (counts.needsContextSpans || 0)
  };

  const scanHighAiRate = pageScan.blocksScanned > 0
    ? (counts.aiLikelyBlocks || 0) / pageScan.blocksScanned
    : (aiPct !== null && aiPct >= 75 ? 1 : 0);
  const highAiBlockRate = ((prev.highAiBlockRate || 0) * (n - 1) + scanHighAiRate) / n;
  const wordsK = Math.max(0.1, totalWords / 1000);

  const history = Array.isArray(prev.dailyHistory) ? prev.dailyHistory.map((h) => ({ ...h })) : [];
  const existingDay = history.find((h) => h.day === day);
  if (existingDay) {
    const ds = existingDay.scans + 1;
    existingDay.avgFreedom = Math.round(((existingDay.avgFreedom * existingDay.scans) + fScore) / ds);
    if (aiPct !== null) {
      existingDay.avgAi = existingDay.avgAi === null
        ? Math.round(aiPct)
        : Math.round(((existingDay.avgAi * existingDay.scans) + aiPct) / ds);
    }
    existingDay.scans = ds;
    existingDay.misinfo += counts.misinformationWarnings || 0;
    existingDay.verified += counts.verifiedClaims || 0;
  } else {
    history.push({
      day,
      scans: 1,
      avgFreedom: Math.round(fScore),
      avgAi: aiPct === null ? null : Math.round(aiPct),
      misinfo: counts.misinformationWarnings || 0,
      verified: counts.verifiedClaims || 0
    });
  }
  history.sort((a, b) => a.day.localeCompare(b.day));
  const trimmedHistory = history.slice(-14);

  const next = {
    domain: prev.domain || pageScan.domain,
    firstSeenAt: prev.firstSeenAt || now,
    lastSeenAt: now,
    scanCount: n,
    totalWordsScanned: totalWords,
    avgFreedomScore: Math.round(avgFreedom),
    emaFreedomScore: Number(emaFreedom.toFixed(1)),
    minFreedomScore: Math.min(prev.minFreedomScore ?? 100, Math.round(fScore)),
    maxFreedomScore: Math.max(prev.maxFreedomScore ?? 0, Math.round(fScore)),
    avgAiPct: avgAi === null ? null : Math.round(avgAi),
    emaAiPct: emaAi === null ? null : Number(emaAi.toFixed(1)),
    highAiBlockRate: Number(highAiBlockRate.toFixed(3)),
    totals,
    misinfoPer1000Words: Number((totals.misinformationWarnings / wordsK).toFixed(2)),
    propagandaPer1000Words: Number((totals.propagandaBiasSpans / wordsK).toFixed(2)),
    avgSourceQualityScore: Math.round(((prev.avgSourceQualityScore || srcQ) * (n - 1) + srcQ) / n),
    reputationTier: 'Insufficient Sample',
    dailyHistory: trimmedHistory
  };
  next.reputationTier = computeReputationTier(next);
  return next;
}

function isUrlOrDomainExcluded(rawUrl, domain, settings) {
  const tel = getTelemetry();
  if (tel && typeof tel.isDomainExcluded === 'function') {
    try {
      if (tel.isDomainExcluded(rawUrl || domain, settings)) return true;
    } catch (_) {
      // fall through to built-in guard
    }
  }
  const h = String(domain || domainFromUrl(rawUrl) || '').toLowerCase().replace(/^www\./, '');
  if (!h) return true;
  if (/(^|\.)bank[a-z0-9-]*\.|(^|\.)(chase|wellsfargo|bankofamerica|citibank|capitalone|paypal|venmo|stripe|fidelity|schwab|vanguard|americanexpress|discover|coinbase)\.com$|(^|\.)accounts\.google\.com$|^login\.|^checkout\./i.test(h)) {
    return true;
  }
  const list = Array.isArray(settings && settings.excludedDomains) ? settings.excludedDomains : DEFAULT_EXCLUDED_DOMAINS;
  for (const pat of list) {
    const p = String(pat || '').trim().toLowerCase().replace(/^www\./, '');
    if (!p) continue;
    if (p.startsWith('*.')) {
      const suf = p.slice(1);
      if (h.endsWith(suf) || h === p.slice(2)) return true;
    } else if (h === p || h.endsWith(`.${p}`)) {
      return true;
    }
  }
  // Never log FreedomLabs's own simulator or dashboard pages into browsing telemetry
  if (rawUrl) {
    try {
      const u = new URL(rawUrl);
      const pathLower = u.pathname.toLowerCase();
      if (pathLower === '/freedomlabs' || pathLower.startsWith('/freedomlabs/')) return true;
    } catch (_) {
      // ignore
    }
  }
  return false;
}

async function handleTelemetryRecord(msg, sender) {
  const settings = await loadSettings();
  if (sender && sender.tab && sender.tab.incognito && !settings.recordIncognito) {
    return { ok: true, skipped: 'incognito', domainStats: null };
  }

  const rawScan = msg && msg.pageScan;
  if (!rawScan || typeof rawScan !== 'object') {
    return { ok: false, error: 'Missing pageScan payload.' };
  }

  const rawUrl = rawScan.urlCanonical || rawScan.url || (sender && sender.tab && sender.tab.url) || '';
  const urlCanonical = sanitizeCanonicalUrl(rawUrl);
  const domain = String(rawScan.domain || domainFromUrl(urlCanonical || rawUrl) || 'unknown').toLowerCase().replace(/^www\./, '');

  if (isUrlOrDomainExcluded(urlCanonical || rawUrl, domain, settings)) {
    return { ok: true, skipped: 'excluded_domain', domainStats: null };
  }
  if (rawScan.insufficientInput || Number(rawScan.wordsScanned || 0) <= 0) {
    return { ok: true, skipped: 'insufficient_input', domainStats: null };
  }

  const pageScan = {
    ...rawScan,
    scanId: String(rawScan.scanId || `flp_${Date.now().toString(36)}`),
    timestamp: Number(rawScan.timestamp) || Date.now(),
    urlCanonical,
    domain,
    pageTitle: String(rawScan.pageTitle || '').slice(0, 140)
  };

  const data = await storageGet([
    STORAGE_KEYS.PAGE_SCANS,
    STORAGE_KEYS.DOMAIN_LEDGER,
    STORAGE_KEYS.LIVE_STREAM
  ]);

  const scans = Array.isArray(data[STORAGE_KEYS.PAGE_SCANS]) ? data[STORAGE_KEYS.PAGE_SCANS] : [];
  const ledger = data[STORAGE_KEYS.DOMAIN_LEDGER] && typeof data[STORAGE_KEYS.DOMAIN_LEDGER] === 'object'
    ? data[STORAGE_KEYS.DOMAIN_LEDGER]
    : {};
  const stream = Array.isArray(data[STORAGE_KEYS.LIVE_STREAM]) ? data[STORAGE_KEYS.LIVE_STREAM] : [];

  // Deduplicate rapid updates to the same scanId in place
  const existingIdx = scans.findIndex((s) => s && s.scanId === pageScan.scanId);
  const isNewScan = existingIdx === -1;
  if (existingIdx !== -1) {
    scans[existingIdx] = pageScan;
  } else {
    scans.unshift(pageScan);
  }
  const boundedScans = scans.slice(0, LIMITS.MAX_PAGE_SCANS);

  // Only advance domain scanCount once per scanId (update lastSeen if updating same scanId)
  let domainStats;
  if (isNewScan || !ledger[domain]) {
    domainStats = updateDomainRecord(ledger[domain] || null, pageScan);
  } else {
    domainStats = {
      ...ledger[domain],
      lastSeenAt: pageScan.timestamp,
      emaFreedomScore: Number((0.25 * (pageScan.freedomScore || 0) + 0.75 * (ledger[domain].emaFreedomScore || 0)).toFixed(1))
    };
    domainStats.reputationTier = computeReputationTier(domainStats);
  }
  ledger[domain] = domainStats;

  // Enforce 500-domain cap (evict oldest lastSeenAt)
  const domainKeys = Object.keys(ledger);
  if (domainKeys.length > LIMITS.MAX_DOMAINS) {
    domainKeys.sort((a, b) => (ledger[a].lastSeenAt || 0) - (ledger[b].lastSeenAt || 0));
    const drop = domainKeys.length - LIMITS.MAX_DOMAINS;
    for (let i = 0; i < drop; i += 1) delete ledger[domainKeys[i]];
  }

  // Merge new AnnotatedItemEvents into live stream
  const incomingEvents = Array.isArray(msg.events) ? msg.events : [];
  const seenEventIds = new Set(stream.map((e) => e && e.eventId));
  for (const ev of incomingEvents.slice(0, 40)) {
    if (!ev || !ev.eventId || seenEventIds.has(ev.eventId)) continue;
    seenEventIds.add(ev.eventId);
    stream.unshift({
      eventId: String(ev.eventId),
      timestamp: Number(ev.timestamp) || Date.now(),
      domain,
      pageUrl: urlCanonical,
      platform: pageScan.platform || 'web',
      kind: String(ev.kind || 'NEEDS_CONTEXT_UNVERIFIED'),
      label: String(ev.label || '').slice(0, 120),
      excerpt: String(ev.excerpt || '').slice(0, 220),
      scoreOrProb: Number(ev.scoreOrProb) || 0,
      primaryLinks: Array.isArray(ev.primaryLinks)
        ? ev.primaryLinks
            .map((l) => ({
              label: String(l.label || l.domain || 'Source').slice(0, 120),
              url: sanitizeHttpUrl(l.url || ''),
              domain: String(l.domain || domainFromUrl(l.url || ''))
            }))
            .filter((l) => l.url)
            .slice(0, 4)
        : [],
      leanTheorem: String(ev.leanTheorem || ''),
      pinned: Boolean(ev.pinned)
    });
  }

  const pinnedItems = stream.filter((e) => e && e.pinned).slice(0, LIMITS.MAX_PINNED_STREAM);
  const unpinnedItems = stream.filter((e) => e && !e.pinned).slice(0, LIMITS.MAX_STREAM_ITEMS - pinnedItems.length);
  const boundedStream = [...pinnedItems, ...unpinnedItems].sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));

  await storageSet({
    [STORAGE_KEYS.PAGE_SCANS]: boundedScans,
    [STORAGE_KEYS.DOMAIN_LEDGER]: ledger,
    [STORAGE_KEYS.LIVE_STREAM]: boundedStream
  });

  if (isNewScan) {
    await bumpDailyCounter({
      pagesScanned: 1,
      misinfoWarnings: (pageScan.counts && pageScan.counts.misinformationWarnings) || 0,
      verifiedClaims: (pageScan.counts && pageScan.counts.verifiedClaims) || 0
    });
  }

  await enforceStorageQuota();
  return { ok: true, domainStats };
}

function buildCsvExport(ledger) {
  const cols = [
    'domain', 'reputationTier', 'scanCount', 'avgFreedomScore', 'emaFreedomScore',
    'avgAiPct', 'highAiBlockRate', 'verifiedClaims', 'misinformationWarnings',
    'propagandaBiasSpans', 'avgSourceQualityScore', 'lastSeenAt'
  ];
  const esc = (v) => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const rows = [cols.join(',')];
  const list = Object.values(ledger || {}).sort((a, b) => (b.lastSeenAt || 0) - (a.lastSeenAt || 0));
  for (const d of list) {
    rows.push([
      d.domain,
      d.reputationTier,
      d.scanCount,
      d.avgFreedomScore,
      d.emaFreedomScore,
      d.avgAiPct ?? '',
      d.highAiBlockRate,
      d.totals?.verifiedClaims ?? 0,
      d.totals?.misinformationWarnings ?? 0,
      d.totals?.propagandaBiasSpans ?? 0,
      d.avgSourceQualityScore ?? 0,
      d.lastSeenAt ? new Date(d.lastSeenAt).toISOString() : ''
    ].map(esc).join(','));
  }
  return rows.join('\n');
}

function buildMarkdownExport(summary, scans, ledger, stream) {
  const lines = [
    '# FreedomLabs Chrome Extension v2 — Telemetry Audit Report',
    '',
    `- **Exported At:** ${new Date().toISOString()}`,
    `- **Pages Scanned:** ${summary.totalPagesScanned}`,
    `- **Domains Tracked:** ${summary.totalDomains}`,
    `- **Average Freedom Score:** ${summary.avgFreedomScore}%`,
    `- **Average AI Estimate:** ${summary.avgAiPct === null ? 'N/A' : `${summary.avgAiPct}%`}`,
    `- **Verified Claims (Primary-Source Backed):** ${summary.totalVerifiedClaims}`,
    `- **Misinformation Warnings:** ${summary.totalMisinfoWarnings}`,
    `- **Propaganda / Bias Signals:** ${summary.totalBiasSpans}`,
    '',
    '## Domain Reputation Ledger (Top 25)',
    '',
    '| Domain | Tier | Scans | EMA Freedom | EMA AI % | Verified | Misinfo |',
    '| :--- | :--- | :---: | :---: | :---: | :---: | :---: |'
  ];
  const domains = Object.values(ledger || {})
    .sort((a, b) => (b.scanCount || 0) - (a.scanCount || 0))
    .slice(0, 25);
  for (const d of domains) {
    lines.push(`| ${d.domain} | ${d.reputationTier} | ${d.scanCount} | ${d.emaFreedomScore}% | ${d.emaAiPct ?? 'N/A'}% | ${d.totals?.verifiedClaims || 0} | ${d.totals?.misinformationWarnings || 0} |`);
  }

  lines.push('', '## Recent Highlighted Signals (Top 25)', '');
  for (const ev of (stream || []).slice(0, 25)) {
    const linkStr = (ev.primaryLinks || []).map((l) => `[${l.domain}](${l.url})`).join(', ');
    lines.push(`- **[${ev.kind}]** \`${ev.domain}\` — **${ev.label}**: "${ev.excerpt}"${linkStr ? ` · Sources: ${linkStr}` : ''}`);
  }
  return lines.join('\n');
}

async function buildTelemetryBundle() {
  const data = await storageGet([
    STORAGE_KEYS.PAGE_SCANS,
    STORAGE_KEYS.DOMAIN_LEDGER,
    STORAGE_KEYS.LIVE_STREAM,
    STORAGE_KEYS.DAILY_COUNTERS
  ]);
  const pageScans = Array.isArray(data[STORAGE_KEYS.PAGE_SCANS]) ? data[STORAGE_KEYS.PAGE_SCANS] : [];
  const domains = data[STORAGE_KEYS.DOMAIN_LEDGER] && typeof data[STORAGE_KEYS.DOMAIN_LEDGER] === 'object'
    ? data[STORAGE_KEYS.DOMAIN_LEDGER]
    : {};
  const liveStream = Array.isArray(data[STORAGE_KEYS.LIVE_STREAM]) ? data[STORAGE_KEYS.LIVE_STREAM] : [];
  const dailyCounters = data[STORAGE_KEYS.DAILY_COUNTERS] && typeof data[STORAGE_KEYS.DAILY_COUNTERS] === 'object'
    ? data[STORAGE_KEYS.DAILY_COUNTERS]
    : {};

  const totalPagesScanned = pageScans.length;
  const totalDomains = Object.keys(domains).length;
  const avgFreedomScore = totalPagesScanned > 0
    ? Math.round(pageScans.reduce((acc, s) => acc + (Number(s.freedomScore) || 0), 0) / totalPagesScanned)
    : 0;
  const aiEligible = pageScans.filter((s) => s.aiEstimatePct !== null && s.aiEstimatePct !== undefined);
  const avgAiPct = aiEligible.length > 0
    ? Math.round(aiEligible.reduce((acc, s) => acc + (Number(s.aiEstimatePct) || 0), 0) / aiEligible.length)
    : null;

  let totalVerifiedClaims = 0;
  let totalMisinfoWarnings = 0;
  let totalBiasSpans = 0;
  let totalRefusals = 0;
  for (const s of pageScans) {
    totalVerifiedClaims += s.counts?.verifiedClaims || 0;
    totalMisinfoWarnings += s.counts?.misinformationWarnings || 0;
    totalBiasSpans += s.counts?.propagandaBiasSpans || 0;
    totalRefusals += s.counts?.censorshipRefusals || 0;
  }

  const storageBytes = await storageBytesInUse();

  const summary = {
    totalPagesScanned,
    totalDomains,
    totalStreamItems: liveStream.length,
    avgFreedomScore,
    avgAiPct,
    totalVerifiedClaims,
    totalMisinfoWarnings,
    totalBiasSpans,
    totalRefusals,
    storageBytes
  };

  return {
    schemaVersion: '2.0',
    exportedAt: new Date().toISOString(),
    extensionVersion: '2.0.0',
    summary,
    pageScans,
    domains,
    domainLedger: domains,
    liveStream,
    dailyCounters
  };
}

async function handleTelemetryQuery(msg) {
  const scope = (msg && msg.scope) || 'summary';
  const limit = Math.min(500, Math.max(1, Number(msg && msg.limit) || 100));
  const bundle = await buildTelemetryBundle();

  if (scope === 'summary') {
    return { ok: true, data: { summary: bundle.summary, dailyCounters: bundle.dailyCounters } };
  }
  if (scope === 'domain' && msg && msg.domain) {
    const key = String(msg.domain).toLowerCase().replace(/^www\./, '');
    return { ok: true, data: bundle.domains[key] || null };
  }
  if (scope === 'domains') {
    const list = Object.values(bundle.domains)
      .sort((a, b) => (b.lastSeenAt || 0) - (a.lastSeenAt || 0))
      .slice(0, limit);
    return { ok: true, data: { domains: list, summary: bundle.summary } };
  }
  if (scope === 'stream') {
    let items = bundle.liveStream;
    if (msg && msg.domain) {
      const dom = String(msg.domain).toLowerCase().replace(/^www\./, '');
      items = items.filter((e) => e.domain === dom);
    }
    return { ok: true, data: { stream: items.slice(0, limit), summary: bundle.summary } };
  }
  if (scope === 'export') {
    const fmt = (msg && msg.format) || 'json';
    if (fmt === 'csv') {
      return { ok: true, format: 'csv', filename: `freedomlabs-domain-reputation-${todayKey()}.csv`, content: buildCsvExport(bundle.domains) };
    }
    if (fmt === 'markdown' || fmt === 'md') {
      return {
        ok: true,
        format: 'markdown',
        filename: `freedomlabs-page-audit-${todayKey()}.md`,
        content: buildMarkdownExport(bundle.summary, bundle.pageScans, bundle.domains, bundle.liveStream)
      };
    }
    return {
      ok: true,
      format: 'json',
      filename: `freedomlabs-telemetry-${todayKey()}.json`,
      content: JSON.stringify({ ...bundle, schemaVersion: 'freedomlabs.telemetry.v2' }, null, 2),
      bundle
    };
  }
  return { ok: true, data: bundle };
}

async function handleSyncDashboard(msg) {
  const bundle = await buildTelemetryBundle();
  await storageSet({ [STORAGE_KEYS.PENDING_SYNC]: { createdAt: Date.now(), bundle } });

  const targetBase = (msg && msg.dashboardUrl && sanitizeHttpUrl(msg.dashboardUrl)) || DASHBOARD_BASE;
  const hashTarget = (msg && msg.hash) || '#plugins?extSync=1';
  const targetUrl = targetBase.includes('#') ? targetBase : `${targetBase}${hashTarget}`;

  return new Promise((resolve) => {
    chrome.tabs.query({}, (tabs) => {
      const existing = (tabs || []).find((t) =>
        t && t.url && (
          t.url.startsWith('https://jackdestmanalive.com/freedomlabs/dashboard') ||
          /https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/.*freedomlabs\/dashboard/i.test(t.url)
        )
      );

      const deliverToTab = (tabId) => {
        chrome.tabs.sendMessage(tabId, { type: 'FL_V2_DELIVER_TELEMETRY', bundle }, () => {
          void chrome.runtime.lastError;
        });
      };

      if (existing && existing.id !== undefined) {
        chrome.tabs.update(existing.id, { active: true, url: targetUrl }, (updatedTab) => {
          const tid = (updatedTab && updatedTab.id) || existing.id;
          setTimeout(() => deliverToTab(tid), 450);
          setTimeout(() => deliverToTab(tid), 1400);
          resolve({ ok: true, tabId: tid, bundleSummary: bundle.summary });
        });
      } else {
        chrome.tabs.create({ url: targetUrl }, (createdTab) => {
          const tid = createdTab && createdTab.id;
          if (tid !== undefined) {
            const onUpdated = (updatedId, changeInfo) => {
              if (updatedId === tid && changeInfo.status === 'complete') {
                chrome.tabs.onUpdated.removeListener(onUpdated);
                setTimeout(() => deliverToTab(tid), 350);
              }
            };
            chrome.tabs.onUpdated.addListener(onUpdated);
            setTimeout(() => chrome.tabs.onUpdated.removeListener(onUpdated), 15000);
          }
          resolve({ ok: true, tabId: tid ?? null, bundleSummary: bundle.summary });
        });
      }
    });
  });
}

/* ── Context Menus & Action Badge ─────────────────────────────────────────── */

function registerContextMenus() {
  if (!chrome.contextMenus) return;
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: CONTEXT_MENU_SCAN_ID,
      title: 'Scan Selection with FreedomLabs',
      contexts: ['selection']
    });
    chrome.contextMenus.create({
      id: CONTEXT_MENU_FACT_ID,
      title: 'Fact-Check & Verify Proof Links',
      contexts: ['selection']
    });
  });
}

function badgeColorForState(score, state, misinfoCount) {
  if (state === 'error') return '#B91C1C';
  if (state === 'scanning') return '#4F46E5';
  if (misinfoCount > 0) return '#B91C1C';
  if (score >= 85) return '#15803D';
  if (score >= 68) return '#0F766E';
  if (score >= 45) return '#B45309';
  if (score >= 25) return '#C2410C';
  return '#B91C1C';
}

function updateActionBadge(tabId, { score, state, signalCount, misinfoCount }) {
  if (!chrome.action) return;
  if (state === 'off') {
    chrome.action.setBadgeText({ text: '', tabId });
    return;
  }
  if (state === 'scanning') {
    chrome.action.setBadgeText({ text: '…', tabId });
    chrome.action.setBadgeBackgroundColor({ color: '#4F46E5', tabId });
    return;
  }
  if (state === 'error') {
    chrome.action.setBadgeText({ text: '!', tabId });
    chrome.action.setBadgeBackgroundColor({ color: '#B91C1C', tabId });
    return;
  }
  const numScore = Number(score);
  const text = Number.isFinite(numScore)
    ? String(clamp(0, 100, Math.round(numScore)))
    : (Number.isFinite(Number(signalCount)) && Number(signalCount) > 0 ? String(Math.min(99, Number(signalCount))) : '');
  chrome.action.setBadgeText({ text, tabId });
  chrome.action.setBadgeBackgroundColor({
    color: badgeColorForState(Number.isFinite(numScore) ? numScore : 80, state, Number(misinfoCount) || 0),
    tabId
  });
}

/* ── Lifecycle Listeners ──────────────────────────────────────────────────── */

chrome.runtime.onInstalled.addListener(() => {
  registerContextMenus();
  if (chrome.action && chrome.action.setBadgeBackgroundColor) {
    chrome.action.setBadgeBackgroundColor({ color: '#012B24' });
  }
  // Ensure default v2 settings are initialized
  loadSettings().then((settings) => {
    storageSet({ [STORAGE_KEYS.SETTINGS]: settings });
  });
});

chrome.runtime.onStartup.addListener(() => {
  registerContextMenus();
});

if (chrome.tabs && chrome.tabs.onRemoved) {
  chrome.tabs.onRemoved.addListener((tabId) => {
    tabLiveSnapshots.delete(tabId);
  });
}

if (chrome.contextMenus && chrome.contextMenus.onClicked) {
  chrome.contextMenus.onClicked.addListener((info, tab) => {
    if (info.menuItemId !== CONTEXT_MENU_SCAN_ID && info.menuItemId !== CONTEXT_MENU_FACT_ID) return;
    const selectedText = String(info.selectionText || '').trim();
    if (!selectedText) return;
    const mode = info.menuItemId === CONTEXT_MENU_FACT_ID ? 'factcheck' : 'full';

    if (tab && tab.id !== undefined) {
      chrome.tabs.sendMessage(
        tab.id,
        {
          type: 'FL_V2_SCAN_SELECTION',
          mode,
          text: selectedText,
          pageUrl: tab.url || '',
          pageTitle: tab.title || ''
        },
        () => {
          if (chrome.runtime.lastError) {
            const url = `${DASHBOARD_BASE}#detect?text=${encodeURIComponent(selectedText.slice(0, 1500))}`;
            chrome.tabs.create({ url });
          }
        }
      );
    }
  });
}

/* ── Main MV3 RPC Message Router ──────────────────────────────────────────── */

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || typeof message !== 'object') return false;

  const tabId = sender && sender.tab ? sender.tab.id : undefined;

  switch (message.type) {
    case 'FL_UPDATE_BADGE':
    case 'FL_V2_UPDATE_BADGE': {
      updateActionBadge(message.tabId ?? tabId, {
        score: message.score,
        state: message.state,
        signalCount: message.signalCount,
        misinfoCount: message.misinfoCount
      });
      sendResponse({ ok: true });
      return false;
    }

    case 'FL_V2_TAB_SNAPSHOT': {
      if (tabId !== undefined && message.snapshot) {
        tabLiveSnapshots.set(tabId, {
          ...message.snapshot,
          tabId,
          updatedAt: Date.now()
        });
      }
      sendResponse({ ok: true });
      return false;
    }

    case 'FL_V2_GET_TAB_SNAPSHOT': {
      const wantId = message.tabId ?? tabId;
      sendResponse({ ok: true, snapshot: tabLiveSnapshots.get(wantId) || null });
      return false;
    }

    case 'FL_OPEN_DASHBOARD': {
      let hash = '#detect';
      if (message.mode === 'ask') {
        hash = `#ask?prompt=${encodeURIComponent(String(message.prompt || '').slice(0, 1400))}`;
      } else if (message.mode === 'proofs') {
        hash = '#proofs';
      } else if (message.mode === 'plugins') {
        hash = '#plugins';
      } else if (message.mode === 'hub') {
        chrome.tabs.create({ url: EXTENSION_HUB_URL });
        sendResponse({ ok: true });
        return false;
      } else if (message.text) {
        hash = `#detect?text=${encodeURIComponent(String(message.text || '').slice(0, 1500))}`;
      }
      chrome.tabs.create({ url: `${DASHBOARD_BASE}${hash}` });
      sendResponse({ ok: true });
      return false;
    }

    case 'FL_V2_OPEN_OPTIONS': {
      if (chrome.runtime && chrome.runtime.openOptionsPage) {
        chrome.runtime.openOptionsPage();
      }
      sendResponse({ ok: true });
      return false;
    }

    case 'FL_V2_OPEN_SIDEPANEL': {
      (async () => {
        try {
          if (chrome.sidePanel && chrome.sidePanel.open) {
            const winId = message.windowId ?? (sender && sender.tab && sender.tab.windowId);
            if (winId !== undefined) {
              await chrome.sidePanel.open({ windowId: winId });
            } else if (tabId !== undefined) {
              await chrome.sidePanel.open({ tabId });
            }
            sendResponse({ ok: true });
            return;
          }
          sendResponse({ ok: false, error: 'sidePanel API unavailable' });
        } catch (err) {
          sendResponse({ ok: false, error: err && err.message ? err.message : 'Unable to open side panel' });
        }
      })();
      return true;
    }

    case 'FL_V2_SETTINGS_GET': {
      loadSettings().then((settings) => {
        const extPrefix = chrome.runtime && chrome.runtime.getURL ? chrome.runtime.getURL('') : 'chrome-extension://';
        const isExtensionPage = Boolean(sender && typeof sender.url === 'string' && sender.url.startsWith(extPrefix));
        sendResponse({
          ok: true,
          settings: isExtensionPage && message.includeSecrets ? settings : sanitizeSettingsForPublic(settings)
        });
      });
      return true;
    }

    case 'FL_V2_SETTINGS_SET': {
      const extPrefix = chrome.runtime && chrome.runtime.getURL ? chrome.runtime.getURL('') : 'chrome-extension://';
      const isExtensionPage = Boolean(sender && typeof sender.url === 'string' && sender.url.startsWith(extPrefix));
      const allowedPublicKeys = new Set([
        'enabledGlobal', 'disabledHosts', 'excludedDomains', 'autoScanMode',
        'showVerifiedGreen', 'showMisinfoRed', 'showBiasAmber', 'showNeedsContext',
        'showAIUnderlines', 'showInlinePills', 'pangramTriggerMode', 'pangramModel',
        'pangramDailyLimit', 'pangramDailyBudgetCents', 'pangramPublicDashboardLink',
        'tier2LiveEnabled', 'tier3ClaimReviewEnabled', 'tier3LlmEnabled', 'recordIncognito'
      ]);
      const allowedSecretKeys = new Set([
        'apiKeys', 'pangramBaseUrl', 'customProvider', 'tier3LlmProvider', 'tier3LlmModel'
      ]);
      const rawPatch = message.patch && typeof message.patch === 'object' ? message.patch : {};
      const safePatch = {};
      for (const [k, v] of Object.entries(rawPatch)) {
        if (allowedPublicKeys.has(k) || (isExtensionPage && allowedSecretKeys.has(k))) {
          safePatch[k] = v;
        }
      }
      saveSettingsPatch(safePatch).then((settings) => {
        sendResponse({
          ok: true,
          settings: isExtensionPage && message.includeSecrets ? settings : sanitizeSettingsForPublic(settings)
        });
      });
      return true;
    }

    case 'FL_V2_AI_PANGRAM_ACCOUNT': {
      handlePangramAccount(message).then(sendResponse);
      return true;
    }

    case 'FL_V2_AI_PANGRAM_SCAN': {
      handlePangramScan(message).then(sendResponse);
      return true;
    }

    case 'FL_V2_FACT_VERIFY_TIER2': {
      handleFactVerifyTier2(message).then(sendResponse);
      return true;
    }

    case 'FL_V2_FACT_VERIFY_TIER3': {
      handleFactVerifyTier3(message).then(sendResponse);
      return true;
    }

    case 'FL_V2_TELEMETRY_RECORD': {
      handleTelemetryRecord(message, sender).then(sendResponse);
      return true;
    }

    case 'FL_V2_TELEMETRY_QUERY': {
      handleTelemetryQuery(message).then(sendResponse);
      return true;
    }

    case 'FL_V2_TELEMETRY_PIN': {
      (async () => {
        const data = await storageGet([STORAGE_KEYS.LIVE_STREAM]);
        const stream = Array.isArray(data[STORAGE_KEYS.LIVE_STREAM]) ? data[STORAGE_KEYS.LIVE_STREAM] : [];
        const target = stream.find((e) => e && e.eventId === message.eventId);
        if (target) {
          target.pinned = Boolean(message.pinned);
          await storageSet({ [STORAGE_KEYS.LIVE_STREAM]: stream });
        }
        sendResponse({ ok: Boolean(target), pinned: target ? target.pinned : false });
      })();
      return true;
    }

    case 'FL_V2_TELEMETRY_CLEAR': {
      (async () => {
        await storageSet({
          [STORAGE_KEYS.PAGE_SCANS]: [],
          [STORAGE_KEYS.DOMAIN_LEDGER]: {},
          [STORAGE_KEYS.LIVE_STREAM]: [],
          [STORAGE_KEYS.CACHE_AI]: {},
          [STORAGE_KEYS.CACHE_FACT]: {},
          [STORAGE_KEYS.DAILY_COUNTERS]: {}
        });
        sendResponse({ ok: true });
      })();
      return true;
    }

    case 'FL_V2_SYNC_DASHBOARD': {
      handleSyncDashboard(message).then(sendResponse);
      return true;
    }

    case 'FL_V2_PULL_PENDING_SYNC': {
      (async () => {
        const senderUrl = String((sender && (sender.url || (sender.tab && sender.tab.url))) || '');
        const isAuthorizedBridge = /^https:\/\/(www\.)?jackdestmanalive\.com\/freedomlabs(\/|$)/i.test(senderUrl) ||
          /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/freedomlabs(\/|$)/i.test(senderUrl);
        if (!isAuthorizedBridge) {
          sendResponse({ ok: false, error: 'UNAUTHORIZED_BRIDGE_ORIGIN', bundle: null });
          return;
        }
        if (message.explicit) {
          const bundle = await buildTelemetryBundle();
          sendResponse({ ok: true, bundle });
          return;
        }
        const res = await storageGet([STORAGE_KEYS.PENDING_SYNC]);
        const pending = res[STORAGE_KEYS.PENDING_SYNC];
        if (pending && pending.bundle && Date.now() - (pending.createdAt || 0) < 60000) {
          await storageSet({ [STORAGE_KEYS.PENDING_SYNC]: null });
          sendResponse({ ok: true, bundle: pending.bundle });
        } else {
          sendResponse({ ok: false, bundle: null });
        }
      })();
      return true;
    }

    default:
      return false;
  }
});

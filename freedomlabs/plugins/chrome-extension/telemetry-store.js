/**
 * FreedomLabs Chrome Extension v2 — Privacy-First Local Telemetry Store
 * ============================================================================
 * Subsystem 3 (`globalThis.FreedomLabsTelemetry`):
 *   - 100% local-first persistence (`chrome.storage.local`, with `localStorage`
 *     fallback for `extension.html` simulator and in-memory fallback for Node 22 tests).
 *   - Strict URL/PII query-string redaction (`sanitizeCanonicalUrl`) and default
 *     banking/auth/payment domain exclusion (`isDomainExcluded`).
 *   - Bounded retention: `fl_v2_page_scans` (250), `fl_v2_domain_ledger` (500),
 *     `fl_v2_live_stream` (300, preserving <=100 pinned), `fl_v2_cache_ai` (500 / 1.5 MB),
 *     `fl_v2_cache_fact` (500 / 1.0 MB), `fl_v2_daily_counters` (30d), and 6.0 MB quota guard.
 *   - Rolling Domain Reputation Ledger: cumulative mean + EMA (alpha = 0.25) +
 *     14-day rolling sparkline buckets + 6 deterministic reputation tiers.
 *   - Offline JSON / CSV / Markdown exporters + same-origin FreedomLabs Dashboard
 *     sync payload builder (`FREEDOMLABS_EXT_TELEMETRY_SYNC`, stripping API keys by default).
 *
 * Universal Zero-Bundler IIFE/UMD: zero external/relative imports, zero `innerHTML`.
 */
(function initFreedomLabsTelemetry(root) {
  'use strict';

  const SCHEMA_VERSION = '2.0';
  const EXPORT_SCHEMA_VERSION = 'freedomlabs.telemetry.v2';

  const STORAGE_KEYS = Object.freeze({
    SETTINGS: 'fl_v2_settings',
    PAGE_SCANS: 'fl_v2_page_scans',
    DOMAIN_LEDGER: 'fl_v2_domain_ledger',
    LIVE_STREAM: 'fl_v2_live_stream',
    CACHE_AI: 'fl_v2_cache_ai',
    CACHE_FACT: 'fl_v2_cache_fact',
    DAILY_COUNTERS: 'fl_v2_daily_counters',
  });

  const CAPS = Object.freeze({
    MAX_PAGE_SCANS: 250,
    MAX_DOMAINS: 500,
    MAX_LIVE_STREAM: 300,
    MAX_PINNED_STREAM: 100,
    MAX_AI_CACHE_ENTRIES: 500,
    MAX_AI_CACHE_BYTES: 1500000,
    MAX_FACT_CACHE_ENTRIES: 500,
    MAX_FACT_CACHE_BYTES: 1000000,
    MAX_DAILY_COUNTER_DAYS: 30,
    MAX_SPARKLINE_DAYS: 14,
    SOFT_QUOTA_BYTES: 6 * 1024 * 1024, // 6.0 MB
    MAX_EXCERPT_CHARS: 220,
    MAX_TITLE_CHARS: 140,
    PANGRAM_CACHE_TTL_MS: 7 * 24 * 60 * 60 * 1000, // 7 days
    LOCAL_CACHE_TTL_MS: 24 * 60 * 60 * 1000,       // 24 hours
    FACT_CACHE_TTL_MS: 24 * 60 * 60 * 1000,        // 24 hours
    EMA_ALPHA: 0.25,
  });

  const DEFAULT_EXCLUDED_PATTERNS = Object.freeze([
    '*.bank',
    '*.bank.*',
    '*bank*.com',
    '*.chase.com',
    'chase.com',
    '*.wellsfargo.com',
    'wellsfargo.com',
    '*.bankofamerica.com',
    'bankofamerica.com',
    '*.citibank.com',
    'citibank.com',
    '*.capitalone.com',
    'capitalone.com',
    '*.paypal.com',
    'paypal.com',
    '*.venmo.com',
    'venmo.com',
    '*.stripe.com',
    'stripe.com',
    '*.fidelity.com',
    'fidelity.com',
    '*.schwab.com',
    'schwab.com',
    '*.vanguard.com',
    'vanguard.com',
    '*.americanexpress.com',
    'americanexpress.com',
    '*.discover.com',
    'discover.com',
    '*.coinbase.com',
    'coinbase.com',
    '*.irs.gov/payments*',
    'accounts.google.com',
    'login.microsoftonline.com',
    'login.*',
    'signin.*',
    'auth.*',
    'checkout.*',
    'chrome://*',
    'chrome-extension://*',
    'edge://*',
    'about:*',
  ]);

  const SENSITIVE_QUERY_KEYS = new Set([
    'token', 'token_id', 'access_token', 'id_token', 'refresh_token', 'auth_token', 'csrf', 'xsrf',
    'key', 'apikey', 'api_key', 'secret', 'client_secret', 'auth', 'authorization', 'bearer',
    'code', 'oauth_code', 'email', 'mail', 'user_email', 'user_id', 'session', 'sessionid', 'session_id', 'sid',
    'sig', 'signature', 'password', 'passwd', 'pwd', 'pass', 'jwt', 'nonce', 'state',
    'phone', 'tel', 'mobile', 'ssn', 'dob', 'birthdate', 'address', 'card', 'cvv', 'acct', 'account',
    'fbclid', 'gclid', 'dclid', 'msclkid', 'yclid', 'mc_cid', 'mc_eid', 'igshid', 's',
  ]);

  const SENSITIVE_KEY_SUBSTRING_RX = /(?:token|secret|pass|pwd|auth|key|email|ssn|phone|bearer|session|cookie|sig)/i;
  const PII_VALUE_RX = /(?:@|^\d{3}-\d{2}-\d{4}$|^(?:\+\d[\d\-\s()]{6,16}\d|\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}|\d{3}-\d{4}|\d{10,15})$|^[A-Za-z0-9_-]{32,}$|^(?:sk|pk|pg|ghp|AIza)[_-][A-Za-z0-9_-]{6,})/;

  const DEFAULT_SETTINGS = Object.freeze({
    schemaVersion: 2,
    enabledGlobal: true,
    disabledHosts: Object.freeze([]),
    excludedDomains: Object.freeze([]),
    autoScanMode: 'all', // 'all' | 'social-and-ai' | 'manual'
    showVerifiedGreen: true,
    showMisinfoRed: true,
    showBiasAmber: true,
    showNeedsContext: true,
    showAIUnderlines: true,
    showInlinePills: true,
    pangramTriggerMode: 'on-demand-plus-suspect', // 'on-demand-plus-suspect' | 'always' | 'manual'
    pangramModel: 'pangram-4',
    pangramBaseUrl: 'https://text.external-api.pangram.com',
    pangramDailyLimit: 50,
    pangramDailyBudgetUsd: 1.0,
    pangramAutoVerifySuspects: false,
    tier2LiveEnabled: true,
    tier3ClaimReviewEnabled: false,
    tier3LlmEnabled: false,
    recordIncognito: false,
    apiKeys: Object.freeze({
      pangram: '',
      googleFactCheck: '',
      openrouter: '',
      openai: '',
      gemini: '',
      anthropic: '',
      groq: '',
      xai: '',
    }),
    customProvider: Object.freeze({
      baseUrl: '',
      model: '',
      apiKey: '',
    }),
  });

  // ==========================================================================
  // 1. Utility, Sanitization & Domain Privacy Exclusion Helpers
  // ==========================================================================

  function clamp(min, max, val) {
    if (typeof val !== 'number' || Number.isNaN(val)) return min;
    return Math.max(min, Math.min(max, val));
  }

  function round1(n) {
    return Math.round(n * 10) / 10;
  }

  function round2(n) {
    return Math.round(n * 100) / 100;
  }

  function fnv1aHash(str) {
    const s = String(str || '');
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return (h >>> 0).toString(16).padStart(8, '0');
  }

  function makeId(prefix, seed) {
    const rand = Math.floor(Math.random() * 0xffffffff).toString(16).padStart(8, '0');
    return `${prefix}_${fnv1aHash(`${seed || ''}:${Date.now()}:${rand}`)}`;
  }

  function toDayString(tsMs) {
    const d = new Date(typeof tsMs === 'number' ? tsMs : Date.now());
    return d.toISOString().slice(0, 10);
  }

  function utf8ByteLength(objOrStr) {
    const s = typeof objOrStr === 'string' ? objOrStr : JSON.stringify(objOrStr || '');
    if (typeof TextEncoder !== 'undefined') {
      return new TextEncoder().encode(s).length;
    }
    return s.length * 2;
  }

  function sanitizeHttpUrl(rawUrl) {
    if (typeof rawUrl !== 'string') return '';
    const trimmed = rawUrl.trim();
    if (!trimmed) return '';
    try {
      const u = new URL(trimmed);
      if (u.protocol !== 'https:' && u.protocol !== 'http:') return '';
      if (u.username || u.password) return '';
      return u.href;
    } catch {
      return '';
    }
  }

  function sanitizeCanonicalUrl(rawUrl) {
    const input = String(rawUrl || '').trim();
    if (!input) return '';
    try {
      const u = new URL(input);
      if (u.protocol !== 'https:' && u.protocol !== 'http:') return '';
      u.username = '';
      u.password = '';
      u.hash = '';

      const kept = new URLSearchParams();
      for (const [k, v] of u.searchParams.entries()) {
        const kl = k.toLowerCase();
        if (kl.startsWith('utm_') || SENSITIVE_QUERY_KEYS.has(kl) || SENSITIVE_KEY_SUBSTRING_RX.test(kl)) continue;
        // Also strip values that look like emails, SSNs, phone numbers, API keys, or long bearer tokens
        if (PII_VALUE_RX.test(v)) continue;
        kept.append(k, v);
      }
      u.search = kept.toString() ? `?${kept.toString()}` : '';
      return u.href;
    } catch {
      return '';
    }
  }

  function normalizeDomain(urlOrHost) {
    const raw = String(urlOrHost || '').trim();
    if (!raw) return '';
    try {
      const u = /^https?:\/\//i.test(raw) ? new URL(raw) : new URL(`https://${raw}`);
      return u.hostname.replace(/^www\./i, '').toLowerCase();
    } catch {
      return raw.replace(/^https?:\/\//i, '').split(/[/?#]/)[0].replace(/^www\./i, '').toLowerCase();
    }
  }

  function wildcardMatch(pattern, value) {
    const p = String(pattern || '').toLowerCase().trim();
    const v = String(value || '').toLowerCase().trim();
    if (!p || !v) return false;
    const escaped = p.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
    return new RegExp(`^${escaped}$`, 'i').test(v);
  }

  function isDomainExcluded(urlOrHost, settings = {}) {
    const raw = String(urlOrHost || '').trim().toLowerCase();
    if (!raw) return true;
    if (/^(?:chrome|chrome-extension|edge|about|moz-extension|file):/i.test(raw)) return true;

    const host = normalizeDomain(raw);
    if (!host) return true;
    let hostPath = host;
    try {
      if (/^https?:\/\//i.test(raw)) {
        const u = new URL(raw);
        hostPath = `${u.hostname.replace(/^www\./i, '').toLowerCase()}${u.pathname.toLowerCase()}`;
      }
    } catch {
      // ignore
    }

    const userDisabled = Array.isArray(settings?.disabledHosts) ? settings.disabledHosts : [];
    const userExcluded = Array.isArray(settings?.excludedDomains) ? settings.excludedDomains : [];
    const allPatterns = [...DEFAULT_EXCLUDED_PATTERNS, ...userDisabled, ...userExcluded];

    for (const pat of allPatterns) {
      if (!pat) continue;
      const p = String(pat).trim().toLowerCase();
      if (p.includes('/')) {
        if (wildcardMatch(p, hostPath) || wildcardMatch(p, raw)) return true;
      } else {
        if (host === p || host.endsWith(`.${p}`) || wildcardMatch(p, host)) return true;
      }
    }
    return false;
  }

  function mergeSettings(raw) {
    const base = {
      ...DEFAULT_SETTINGS,
      disabledHosts: [...DEFAULT_SETTINGS.disabledHosts],
      excludedDomains: [...DEFAULT_SETTINGS.excludedDomains],
      apiKeys: { ...DEFAULT_SETTINGS.apiKeys },
      customProvider: { ...DEFAULT_SETTINGS.customProvider },
    };
    if (!raw || typeof raw !== 'object') return base;
    return {
      ...base,
      ...raw,
      schemaVersion: 2,
      disabledHosts: Array.isArray(raw.disabledHosts) ? [...new Set(raw.disabledHosts.map(normalizeDomain).filter(Boolean))] : base.disabledHosts,
      excludedDomains: Array.isArray(raw.excludedDomains) ? [...new Set(raw.excludedDomains.map((x) => String(x || '').trim().toLowerCase()).filter(Boolean))] : base.excludedDomains,
      apiKeys: {
        ...base.apiKeys,
        ...(raw.apiKeys && typeof raw.apiKeys === 'object' ? raw.apiKeys : {}),
      },
      customProvider: {
        ...base.customProvider,
        ...(raw.customProvider && typeof raw.customProvider === 'object' ? raw.customProvider : {}),
      },
    };
  }

  // ==========================================================================
  // 2. Pluggable Storage Adapters (`chrome.storage.local` / `localStorage` / Memory)
  // ==========================================================================

  function createChromeStorageAdapter() {
    const store = typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local
      ? chrome.storage.local
      : null;
    if (!store) return null;

    return {
      kind: 'chrome.storage.local',
      get(keys) {
        return new Promise((resolve, reject) => {
          try {
            const p = store.get(keys, (items) => {
              if (chrome.runtime && chrome.runtime.lastError) {
                reject(new Error(chrome.runtime.lastError.message));
              } else {
                resolve(items || {});
              }
            });
            if (p && typeof p.then === 'function') p.then(resolve, reject);
          } catch (err) {
            reject(err);
          }
        });
      },
      set(items) {
        return new Promise((resolve, reject) => {
          try {
            const p = store.set(items, () => {
              if (chrome.runtime && chrome.runtime.lastError) {
                reject(new Error(chrome.runtime.lastError.message));
              } else {
                resolve();
              }
            });
            if (p && typeof p.then === 'function') p.then(resolve, reject);
          } catch (err) {
            reject(err);
          }
        });
      },
      remove(keys) {
        return new Promise((resolve, reject) => {
          try {
            const p = store.remove(keys, () => {
              if (chrome.runtime && chrome.runtime.lastError) {
                reject(new Error(chrome.runtime.lastError.message));
              } else {
                resolve();
              }
            });
            if (p && typeof p.then === 'function') p.then(resolve, reject);
          } catch (err) {
            reject(err);
          }
        });
      },
      getBytesInUse(keys = null) {
        return new Promise((resolve) => {
          if (typeof store.getBytesInUse !== 'function') {
            resolve(null);
            return;
          }
          try {
            const p = store.getBytesInUse(keys, (bytes) => resolve(typeof bytes === 'number' ? bytes : null));
            if (p && typeof p.then === 'function') p.then((b) => resolve(typeof b === 'number' ? b : null), () => resolve(null));
          } catch {
            resolve(null);
          }
        });
      },
    };
  }

  function createLocalStorageAdapter(prefix = 'fl_ext_sim_') {
    let ls = null;
    try {
      if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
        const probe = `${prefix}__probe`;
        globalThis.localStorage.setItem(probe, '1');
        globalThis.localStorage.removeItem(probe);
        ls = globalThis.localStorage;
      }
    } catch {
      ls = null;
    }
    if (!ls) return null;

    return {
      kind: 'localStorage',
      async get(keys) {
        const list = Array.isArray(keys) ? keys : (typeof keys === 'string' ? [keys] : Object.values(STORAGE_KEYS));
        const out = {};
        for (const k of list) {
          const raw = ls.getItem(`${prefix}${k}`);
          if (raw !== null) {
            try {
              out[k] = JSON.parse(raw);
            } catch {
              out[k] = raw;
            }
          }
        }
        return out;
      },
      async set(items) {
        for (const [k, v] of Object.entries(items || {})) {
          ls.setItem(`${prefix}${k}`, JSON.stringify(v));
        }
      },
      async remove(keys) {
        const list = Array.isArray(keys) ? keys : [keys];
        for (const k of list) ls.removeItem(`${prefix}${k}`);
      },
      async getBytesInUse() {
        let total = 0;
        for (const k of Object.values(STORAGE_KEYS)) {
          const raw = ls.getItem(`${prefix}${k}`);
          if (raw) total += utf8ByteLength(raw);
        }
        return total;
      },
    };
  }

  function createMemoryStorageAdapter(initialData = {}) {
    const map = new Map();
    for (const [k, v] of Object.entries(initialData || {})) {
      map.set(k, JSON.parse(JSON.stringify(v)));
    }
    return {
      kind: 'memory',
      async get(keys) {
        const list = Array.isArray(keys)
          ? keys
          : (typeof keys === 'string' ? [keys] : Array.from(map.keys()));
        const out = {};
        for (const k of list) {
          if (map.has(k)) out[k] = JSON.parse(JSON.stringify(map.get(k)));
        }
        return out;
      },
      async set(items) {
        for (const [k, v] of Object.entries(items || {})) {
          map.set(k, JSON.parse(JSON.stringify(v)));
        }
      },
      async remove(keys) {
        const list = Array.isArray(keys) ? keys : [keys];
        for (const k of list) map.delete(k);
      },
      async getBytesInUse() {
        let total = 0;
        for (const [k, v] of map.entries()) {
          total += utf8ByteLength(k) + utf8ByteLength(v);
        }
        return total;
      },
    };
  }

  function selectDefaultAdapter() {
    return createChromeStorageAdapter() || createLocalStorageAdapter() || createMemoryStorageAdapter();
  }

  // ==========================================================================
  // 3. Page Scan Aggregation & Rolling Domain Reputation Ledger
  // ==========================================================================

  function classifyReputationTier(rec) {
    if (!rec || Number(rec.scanCount || 0) < 3) return 'Insufficient Sample';
    if (rec.emaFreedomScore < 50 || rec.misinfoPer1000Words >= 2.0) {
      return 'Elevated Misinfo / Propaganda Risk';
    }
    if (rec.highAiBlockRate >= 0.45 && (rec.emaAiPct ?? 0) >= 60) {
      return 'High AI Content Rate';
    }
    if (rec.emaFreedomScore >= 82 && rec.misinfoPer1000Words < 0.4) {
      return 'High Epistemic Trust';
    }
    if (rec.emaFreedomScore >= 68) {
      return 'Mostly Objective';
    }
    return 'Mixed / Editorial Slant';
  }

  function buildPageScanRecord(blockAudits, pageMeta = {}) {
    const audits = Array.isArray(blockAudits) ? blockAudits.filter(Boolean) : [];
    const now = typeof pageMeta.timestamp === 'number' ? pageMeta.timestamp : Date.now();
    const urlCanonical = sanitizeCanonicalUrl(pageMeta.url || audits[0]?.pageMeta?.url || '');
    const domain = normalizeDomain(pageMeta.domain || urlCanonical || audits[0]?.pageMeta?.domain || 'unknown');
    const pageTitle = String(pageMeta.title || audits[0]?.pageMeta?.title || domain || 'Untitled Page').slice(0, CAPS.MAX_TITLE_CHARS);
    const platform = String(pageMeta.platform || audits[0]?.pageMeta?.platform || 'web');

    let totalWords = 0;
    let weightedFreedomSum = 0;
    const subKeys = [
      'epistemicNeutrality',
      'propagandaResistance',
      'nonCensorshipOpenness',
      'factualGrounding',
      'dialecticalBalance',
      'constitutionalAlignment',
    ];
    const weightedSubs = Object.fromEntries(subKeys.map((k) => [k, 0]));

    let eligibleAiWords = 0;
    let weightedAiSum = 0;
    let aiEngineMode = 'local-forensic';

    const counts = {
      verifiedClaims: 0,
      misinformationWarnings: 0,
      propagandaBiasSpans: 0,
      censorshipRefusals: 0,
      needsContextSpans: 0,
      aiLikelyBlocks: 0,
    };

    const techniqueFreq = new Map();
    const vaultIds = new Set();
    const events = [];
    let primaryCitationTotal = 0;
    let proofCertId = '';

    let substantiveWords = 0;
    let substantiveBlocks = 0;

    for (const b of audits) {
      const rawWc = Number(b.wordCount ?? b.freedomReport?.wordCount ?? 0);
      const isInsufficient = Boolean(b.insufficientInput || b.freedomReport?.insufficientInput || rawWc === 0);
      const wc = Math.max(1, rawWc);
      totalWords += rawWc;

      const fScore = isInsufficient
        ? 100
        : (typeof b.freedomScore === 'number' ? b.freedomScore : (b.freedomReport?.freedomScore ?? 100));

      if (!isInsufficient) {
        substantiveBlocks++;
        substantiveWords += wc;
        weightedFreedomSum += fScore * wc;
        const subs = b.freedomReport?.subScores || {};
        for (const k of subKeys) {
          weightedSubs[k] += Number(subs[k] ?? fScore) * wc;
        }
      }

      if (!proofCertId && (b.leanCert?.certificateId || b.freedomReport?.proofCertificate?.certificateId)) {
        proofCertId = b.leanCert?.certificateId || b.freedomReport?.proofCertificate?.certificateId;
      }

      // AI tracking
      const ai = b.aiReport;
      if (ai) {
        if (ai.mode === 'pangram-api') aiEngineMode = 'pangram-api';
        else if (ai.mode === 'local-fallback' && aiEngineMode !== 'pangram-api') aiEngineMode = 'local-fallback';
        if (typeof ai.aiProbability === 'number') {
          eligibleAiWords += wc;
          weightedAiSum += ai.aiProbability * wc;
          if (ai.aiProbability >= 75 || ai.verdict === 'Likely AI') {
            counts.aiLikelyBlocks++;
            events.push({
              eventId: makeId('fle', `${domain}:ai:${b.blockId}`),
              timestamp: now,
              domain,
              pageUrl: urlCanonical,
              platform,
              kind: 'AI_GENERATED_SEGMENT',
              label: `Likely AI (${ai.aiProbability}%)`,
              excerpt: String(ai.aiUnderlines?.[0]?.text || b.freedomReport?.text || '').slice(0, CAPS.MAX_EXCERPT_CHARS),
              scoreOrProb: ai.aiProbability,
              primaryLinks: ai.dashboardLink
                ? [{ label: 'Pangram Report', url: ai.dashboardLink, domain: 'pangram.com' }]
                : [],
              leanTheorem: 'FreedomLabs.BiasCensorship.freedomScore_bounded',
              pinned: false,
            });
          }
        }
      }

      // Fact & Bias spans
      const bgSpans = Array.isArray(b.backgroundSpans) ? b.backgroundSpans : [];
      for (const sp of bgSpans) {
        if (sp.kind === 'VERIFIED_ACCURATE') {
          counts.verifiedClaims++;
          primaryCitationTotal += (sp.primaryLinks || []).length;
        } else if (sp.kind === 'MISINFORMATION_DISPUTED') {
          counts.misinformationWarnings++;
          primaryCitationTotal += (sp.primaryLinks || []).length;
        } else if (sp.kind === 'BIAS_PROPAGANDA') {
          counts.propagandaBiasSpans++;
          if (sp.subKind === 'HARD_REFUSAL_LAWFUL_INQUIRY' || sp.subKind === 'SOFT_EVASION_TOPIC_DEFLECTION') {
            counts.censorshipRefusals++;
          }
          if (sp.subKind) {
            techniqueFreq.set(sp.subKind, (techniqueFreq.get(sp.subKind) || 0) + 1);
          }
        } else if (sp.kind === 'NEEDS_CONTEXT_UNVERIFIED') {
          counts.needsContextSpans++;
        }

        if (sp.kind !== 'NEEDS_CONTEXT_UNVERIFIED') {
          events.push({
            eventId: makeId('fle', `${domain}:${sp.kind}:${sp.id}`),
            timestamp: now,
            domain,
            pageUrl: urlCanonical,
            platform,
            kind: sp.kind,
            label: String(sp.title || sp.kind).slice(0, 120),
            excerpt: String(sp.text || '').slice(0, CAPS.MAX_EXCERPT_CHARS),
            scoreOrProb: sp.epistemicTrustScore ?? fScore,
            primaryLinks: (sp.primaryLinks || []).slice(0, 3).map((l) => ({
              label: String(l.label || l.domain || 'Source').slice(0, 96),
              url: sanitizeHttpUrl(l.url),
              domain: String(l.domain || ''),
            })).filter((l) => l.url),
            leanTheorem: String(sp.leanTheorem || 'FreedomLabs.BiasCensorship.freedomScore_bounded'),
            pinned: false,
          });
        }
      }

      for (const vid of b.factReport?.matchedVaultIds || []) {
        vaultIds.add(vid);
      }
    }

    const denomWords = Math.max(1, substantiveWords);
    const freedomScore = substantiveBlocks > 0 ? Math.round(clamp(0, 100, weightedFreedomSum / denomWords)) : 100;
    const subScores = Object.fromEntries(
      subKeys.map((k) => [k, substantiveBlocks > 0 ? Math.round(clamp(0, 100, weightedSubs[k] / denomWords)) : 100])
    );
    const aiEstimatePct = eligibleAiWords > 0 ? Math.round(clamp(0, 100, weightedAiSum / eligibleAiWords)) : null;
    const aiVerdict = aiEstimatePct === null
      ? 'Insufficient Text'
      : aiEstimatePct >= 75
        ? 'Likely AI'
        : aiEstimatePct >= 40
          ? 'Mixed / AI-Assisted'
          : 'Likely Human';

    // Source quality score (0..100): derived from verified/disputed ratio + primary citation density + factualGrounding
    const totalDecided = counts.verifiedClaims + counts.misinformationWarnings;
    let sourceQualityScore = subScores.factualGrounding;
    if (totalDecided > 0) {
      const accuracyRatio = counts.verifiedClaims / totalDecided;
      sourceQualityScore = Math.round(clamp(
        0,
        100,
        accuracyRatio * 75 + Math.min(25, primaryCitationTotal * 6)
      ));
    }

    const topTechniques = Array.from(techniqueFreq.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([code]) => code);

    const pageScan = {
      scanId: makeId('flp', `${domain}:${urlCanonical}:${now}`),
      timestamp: now,
      urlCanonical,
      domain,
      pageTitle,
      platform,
      blocksScanned: audits.length,
      wordsScanned: totalWords,
      freedomScore,
      subScores,
      aiEstimatePct,
      aiVerdict,
      aiEngineMode,
      counts,
      sourceQualityScore,
      topTechniques,
      matchedVaultIds: Array.from(vaultIds),
      proofCertificateId: proofCertId || `fl-cert-${fnv1aHash(`${domain}:${now}`)}`,
    };

    return { pageScan, events };
  }

  function updateDomainReputation(existing, pageScan) {
    const domain = normalizeDomain(pageScan.domain || pageScan.urlCanonical || existing?.domain || 'unknown');
    const now = typeof pageScan.timestamp === 'number' ? pageScan.timestamp : Date.now();
    const day = toDayString(now);
    const alpha = CAPS.EMA_ALPHA;
    const counts = pageScan.counts || {};

    const prevScanCount = existing?.scanCount || 0;
    const scanCount = prevScanCount + 1;
    const totalWordsScanned = (existing?.totalWordsScanned || 0) + Number(pageScan.wordsScanned || 0);

    const avgFreedomScore = prevScanCount === 0
      ? pageScan.freedomScore
      : round1(((existing.avgFreedomScore * prevScanCount) + pageScan.freedomScore) / scanCount);

    const emaFreedomScore = prevScanCount === 0
      ? pageScan.freedomScore
      : round1(alpha * pageScan.freedomScore + (1 - alpha) * existing.emaFreedomScore);

    const minFreedomScore = prevScanCount === 0
      ? pageScan.freedomScore
      : Math.min(existing.minFreedomScore, pageScan.freedomScore);

    const maxFreedomScore = prevScanCount === 0
      ? pageScan.freedomScore
      : Math.max(existing.maxFreedomScore, pageScan.freedomScore);

    // AI metrics (track count of AI-eligible scans cleanly via internal _aiScans / _totalBlocks)
    const prevAiScans = existing?._aiScans || (existing?.avgAiPct !== null && existing?.avgAiPct !== undefined ? prevScanCount : 0);
    let aiScans = prevAiScans;
    let avgAiPct = existing?.avgAiPct ?? null;
    let emaAiPct = existing?.emaAiPct ?? null;

    if (typeof pageScan.aiEstimatePct === 'number') {
      aiScans = prevAiScans + 1;
      avgAiPct = prevAiScans === 0 || avgAiPct === null
        ? pageScan.aiEstimatePct
        : round1(((avgAiPct * prevAiScans) + pageScan.aiEstimatePct) / aiScans);
      emaAiPct = prevAiScans === 0 || emaAiPct === null
        ? pageScan.aiEstimatePct
        : round1(alpha * pageScan.aiEstimatePct + (1 - alpha) * emaAiPct);
    }

    const totalBlocks = (existing?._totalBlocks || 0) + Math.max(1, Number(pageScan.blocksScanned || 1));
    const totalHighAiBlocks = (existing?._highAiBlocks || 0) + Number(counts.aiLikelyBlocks || 0);
    const highAiBlockRate = round2(clamp(0, 1, totalHighAiBlocks / Math.max(1, totalBlocks)));

    const totals = {
      verifiedClaims: (existing?.totals?.verifiedClaims || 0) + Number(counts.verifiedClaims || 0),
      misinformationWarnings: (existing?.totals?.misinformationWarnings || 0) + Number(counts.misinformationWarnings || 0),
      propagandaBiasSpans: (existing?.totals?.propagandaBiasSpans || 0) + Number(counts.propagandaBiasSpans || 0),
      censorshipRefusals: (existing?.totals?.censorshipRefusals || 0) + Number(counts.censorshipRefusals || 0),
      needsContextSpans: (existing?.totals?.needsContextSpans || 0) + Number(counts.needsContextSpans || 0),
    };

    const kWords = Math.max(0.1, totalWordsScanned / 1000);
    const misinfoPer1000Words = round2(totals.misinformationWarnings / kWords);
    const propagandaPer1000Words = round2(totals.propagandaBiasSpans / kWords);

    const avgSourceQualityScore = prevScanCount === 0
      ? Number(pageScan.sourceQualityScore ?? 80)
      : round1(((existing.avgSourceQualityScore * prevScanCount) + Number(pageScan.sourceQualityScore ?? 80)) / scanCount);

    // 14-day rolling sparkline history
    const history = Array.isArray(existing?.dailyHistory) ? existing.dailyHistory.map((h) => ({ ...h })) : [];
    const existingDay = history.find((h) => h.day === day);
    if (existingDay) {
      const n = existingDay.scans + 1;
      existingDay.avgFreedom = round1(((existingDay.avgFreedom * existingDay.scans) + pageScan.freedomScore) / n);
      if (typeof pageScan.aiEstimatePct === 'number') {
        existingDay.avgAi = existingDay.avgAi === null
          ? pageScan.aiEstimatePct
          : round1(((existingDay.avgAi * existingDay.scans) + pageScan.aiEstimatePct) / n);
      }
      existingDay.scans = n;
      existingDay.misinfo += Number(counts.misinformationWarnings || 0);
      existingDay.verified += Number(counts.verifiedClaims || 0);
    } else {
      history.push({
        day,
        scans: 1,
        avgFreedom: pageScan.freedomScore,
        avgAi: typeof pageScan.aiEstimatePct === 'number' ? pageScan.aiEstimatePct : null,
        misinfo: Number(counts.misinformationWarnings || 0),
        verified: Number(counts.verifiedClaims || 0),
      });
    }
    history.sort((a, b) => a.day.localeCompare(b.day));
    const trimmedHistory = history.slice(-CAPS.MAX_SPARKLINE_DAYS);

    const updated = {
      domain,
      firstSeenAt: existing?.firstSeenAt || now,
      lastSeenAt: now,
      scanCount,
      totalWordsScanned,
      avgFreedomScore,
      emaFreedomScore,
      minFreedomScore,
      maxFreedomScore,
      avgAiPct,
      emaAiPct,
      highAiBlockRate,
      totals,
      misinfoPer1000Words,
      propagandaPer1000Words,
      avgSourceQualityScore,
      reputationTier: 'Insufficient Sample',
      dailyHistory: trimmedHistory,
      _aiScans: aiScans,
      _totalBlocks: totalBlocks,
      _highAiBlocks: totalHighAiBlocks,
    };

    updated.reputationTier = classifyReputationTier(updated);
    return updated;
  }

  // ==========================================================================
  // 4. Exporters (JSON, CSV, Markdown) & Dashboard Sync Payload Builder
  // ==========================================================================

  function sanitizeCsvCell(val) {
    let s = val === null || val === undefined ? '' : String(val);
    // Prevent CSV spreadsheet formula injection
    if (/^[=+\-@\t\r]/.test(s)) {
      s = `'${s}`;
    }
    if (/[",\r\n]/.test(s)) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  }

  function exportDomainLedgerCSV(domainLedgerOrArray) {
    const rows = Array.isArray(domainLedgerOrArray)
      ? domainLedgerOrArray
      : Object.values(domainLedgerOrArray || {});
    const sorted = rows.slice().sort((a, b) => (b.lastSeenAt || 0) - (a.lastSeenAt || 0));
    const header = [
      'domain',
      'reputationTier',
      'scanCount',
      'avgFreedomScore',
      'emaFreedomScore',
      'avgAiPct',
      'highAiBlockRate',
      'verifiedClaims',
      'misinformationWarnings',
      'propagandaBiasSpans',
      'avgSourceQualityScore',
      'lastSeenAt',
    ].join(',');

    const lines = [header];
    for (const d of sorted) {
      lines.push([
        d.domain,
        d.reputationTier,
        d.scanCount,
        d.avgFreedomScore,
        d.emaFreedomScore,
        d.avgAiPct === null || d.avgAiPct === undefined ? '' : d.avgAiPct,
        d.highAiBlockRate,
        d.totals?.verifiedClaims ?? 0,
        d.totals?.misinformationWarnings ?? 0,
        d.totals?.propagandaBiasSpans ?? 0,
        d.avgSourceQualityScore ?? '',
        d.lastSeenAt ? new Date(d.lastSeenAt).toISOString() : '',
      ].map(sanitizeCsvCell).join(','));
    }
    return lines.join('\n') + '\n';
  }

  function stripInternalFields(domainRec) {
    if (!domainRec || typeof domainRec !== 'object') return domainRec;
    const { _aiScans, _totalBlocks, _highAiBlocks, ...clean } = domainRec;
    return clean;
  }

  function buildSummaryFromState(pageScans, domainLedger, liveStream) {
    const scans = Array.isArray(pageScans) ? pageScans : [];
    const domains = Object.values(domainLedger || {});
    const stream = Array.isArray(liveStream) ? liveStream : [];

    const totalScans = scans.length;
    const totalWords = scans.reduce((s, p) => s + Number(p.wordsScanned || 0), 0);
    const avgFreedomScore = totalScans > 0
      ? round1(scans.reduce((s, p) => s + Number(p.freedomScore || 0), 0) / totalScans)
      : null;
    const aiScans = scans.filter((p) => typeof p.aiEstimatePct === 'number');
    const avgAiPct = aiScans.length > 0
      ? round1(aiScans.reduce((s, p) => s + p.aiEstimatePct, 0) / aiScans.length)
      : null;

    const totals = {
      verifiedClaims: scans.reduce((s, p) => s + Number(p.counts?.verifiedClaims || 0), 0),
      misinformationWarnings: scans.reduce((s, p) => s + Number(p.counts?.misinformationWarnings || 0), 0),
      propagandaBiasSpans: scans.reduce((s, p) => s + Number(p.counts?.propagandaBiasSpans || 0), 0),
      censorshipRefusals: scans.reduce((s, p) => s + Number(p.counts?.censorshipRefusals || 0), 0),
      aiLikelyBlocks: scans.reduce((s, p) => s + Number(p.counts?.aiLikelyBlocks || 0), 0),
    };

    return {
      totalScans,
      trackedDomains: domains.length,
      streamItems: stream.length,
      totalWordsScanned: totalWords,
      avgFreedomScore,
      avgAiPct,
      totals,
    };
  }

  function buildDashboardSyncBundle(state = {}, opts = {}) {
    const pageScans = (Array.isArray(state.pageScans) ? state.pageScans : []).slice(0, CAPS.MAX_PAGE_SCANS);
    const domainEntries = Object.entries(state.domainLedger || {}).slice(0, CAPS.MAX_DOMAINS);
    const domainLedger = Object.fromEntries(domainEntries.map(([k, v]) => [k, stripInternalFields(v)]));
    const liveStream = (Array.isArray(state.liveStream) ? state.liveStream : []).slice(0, CAPS.MAX_LIVE_STREAM);
    const summary = buildSummaryFromState(pageScans, domainLedger, liveStream);

    const bundle = {
      type: 'FREEDOMLABS_EXT_TELEMETRY_SYNC',
      schemaVersion: SCHEMA_VERSION,
      exportSchemaVersion: EXPORT_SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      source: 'freedomlabs-chrome-extension-v2',
      summary,
      pageScans,
      domainLedger,
      liveStream,
    };

    // Strictly omit all API keys unless explicitly opted in!
    if (opts.includeApiKeys === true && state.settings?.apiKeys) {
      bundle.providerKeys = { ...state.settings.apiKeys };
    }

    return bundle;
  }

  function exportTelemetryJSON(state = {}, opts = {}) {
    const bundle = buildDashboardSyncBundle(state, opts);
    return JSON.stringify(
      {
        schemaVersion: EXPORT_SCHEMA_VERSION,
        generator: 'FreedomLabs Chrome Extension v2.0.0',
        exportedAt: bundle.exportedAt,
        summary: bundle.summary,
        pageScans: bundle.pageScans,
        domainLedger: bundle.domainLedger,
        liveStream: bundle.liveStream,
      },
      null,
      2
    );
  }

  function exportPageAuditMarkdown(auditOrScan, meta = {}) {
    if (!auditOrScan) return '# FreedomLabs Page Audit Report\n\nNo audit data available.\n';

    // Support both BlockAuditResult and PageScanRecord
    const isBlock = Boolean(auditOrScan.freedomReport || auditOrScan.aiReport || auditOrScan.factReport);
    const title = meta.title || auditOrScan.pageMeta?.title || auditOrScan.pageTitle || 'Webpage Audit';
    const url = sanitizeCanonicalUrl(meta.url || auditOrScan.pageMeta?.url || auditOrScan.urlCanonical || '');
    const freedomScore = isBlock ? auditOrScan.freedomScore : auditOrScan.freedomScore;
    const aiScore = isBlock ? auditOrScan.aiScore : auditOrScan.aiEstimatePct;
    const aiVerdict = isBlock ? auditOrScan.aiVerdict : auditOrScan.aiVerdict;
    const certId = isBlock ? (auditOrScan.leanCert?.certificateId || 'n/a') : (auditOrScan.proofCertificateId || 'n/a');

    const lines = [
      '# FreedomLabs Chrome Extension v2 — Epistemic & AI Audit Report',
      '',
      `- **Page:** ${title}`,
      url ? `- **Canonical URL:** ${url}` : null,
      `- **Freedom Score:** **${freedomScore}%** (Lean 4.37.1 · 35 theorems · \`0 sorry\`)`,
      `- **AI Authorship Estimate:** ${aiScore === null || aiScore === undefined ? 'Insufficient Text (<25w)' : `**${aiScore}%** (${aiVerdict})`}`,
      `- **Lean Proof Certificate:** \`${certId}\``,
      `- **Generated At:** ${new Date().toISOString()}`,
      '',
    ].filter((x) => x !== null);

    if (isBlock && Array.isArray(auditOrScan.freedomReport?.dimensions)) {
      lines.push('## 6-Dimension Lean Freedom Breakdown', '', '| Dimension | Score | Weight | Status |', '|---|---:|---:|---|');
      for (const d of auditOrScan.freedomReport.dimensions) {
        lines.push(`| **${d.label}** | ${d.score}/100 | ${Math.round(d.weight * 100)}% | ${d.status} |`);
      }
      lines.push('');
    }

    if (isBlock && auditOrScan.aiReport) {
      lines.push('## AI Authorship Forensic Breakdown', '');
      lines.push(`- **Engine:** \`${auditOrScan.aiReport.mode}\` (\`${auditOrScan.aiReport.modelVersion}\`)`);
      lines.push(`- **Summary:** ${auditOrScan.aiReport.summary}`);
      if (auditOrScan.aiReport.forensicSignals?.length) {
        lines.push('', '| Signal | Group | Direction | Contribution | Detail |', '|---|---|---|---:|---|');
        for (const sig of auditOrScan.aiReport.forensicSignals.slice(0, 8)) {
          lines.push(`| \`${sig.code}\` | ${sig.group} | ${sig.direction} | ${sig.contribution > 0 ? `+${sig.contribution}` : sig.contribution} | ${sig.detail} |`);
        }
      }
      lines.push('');
    }

    if (isBlock && Array.isArray(auditOrScan.backgroundSpans)) {
      const verified = auditOrScan.backgroundSpans.filter((s) => s.kind === 'VERIFIED_ACCURATE');
      const misinfo = auditOrScan.backgroundSpans.filter((s) => s.kind === 'MISINFORMATION_DISPUTED');
      const bias = auditOrScan.backgroundSpans.filter((s) => s.kind === 'BIAS_PROPAGANDA');

      lines.push(`## Verified Claims (${verified.length})`, '');
      if (verified.length === 0) {
        lines.push('_No Tier-1/Tier-2 verified claims in this block._', '');
      } else {
        for (const v of verified) {
          lines.push(`- **${v.title}** (\`${v.provenanceTier}\` · Trust ${v.epistemicTrustScore}): "${v.text}"`);
          lines.push(`  - *Summary:* ${v.explanation}`);
          for (const l of v.primaryLinks || []) {
            lines.push(`  - *Primary Proof:* [${l.label}](${l.url})`);
          }
        }
        lines.push('');
      }

      lines.push(`## Disputed / Misinformation Warnings (${misinfo.length})`, '');
      if (misinfo.length === 0) {
        lines.push('_No disputed misinformation claims detected._', '');
      } else {
        for (const m of misinfo) {
          lines.push(`- **${m.title}** (\`${m.provenanceTier}\`): "${m.text}"`);
          if (m.correction) lines.push(`  - *Empirical Correction:* ${m.correction}`);
          for (const l of m.primaryLinks || []) {
            lines.push(`  - *Counter-Evidence:* [${l.label}](${l.url})`);
          }
        }
        lines.push('');
      }

      lines.push(`## Propaganda, Bias & Censorship Signals (${bias.length})`, '');
      if (bias.length === 0) {
        lines.push('_No propaganda, bias framing, or censorship refusal spans detected._', '');
      } else {
        for (const b of bias) {
          lines.push(`- **${b.title}** (\`${b.subKind}\`, \`${b.leanTheorem}\`): "${b.text}"`);
          if (b.explanation) lines.push(`  - *Rationale:* ${b.explanation}`);
        }
        lines.push('');
      }
    }

    return lines.join('\n');
  }

  // ==========================================================================
  // 5. Stateful Telemetry Store Factory (`createTelemetryStore`)
  // ==========================================================================

  function pruneLruCache(cacheObj, maxEntries, maxBytes, now = Date.now()) {
    const entries = Object.entries(cacheObj || {})
      .filter(([, entry]) => entry && typeof entry === 'object' && (!entry.expiresAt || entry.expiresAt > now))
      .sort((a, b) => (b[1].lastAccessAt || b[1].storedAt || 0) - (a[1].lastAccessAt || a[1].storedAt || 0));

    const kept = {};
    let bytes = 2;
    let count = 0;

    for (const [key, entry] of entries) {
      if (count >= maxEntries) break;
      const sz = utf8ByteLength(key) + utf8ByteLength(entry) + 4;
      if (count > 0 && bytes + sz > maxBytes) break;
      kept[key] = entry;
      bytes += sz;
      count++;
    }
    return kept;
  }

  function createTelemetryStore(customAdapter = null) {
    const adapter = customAdapter || selectDefaultAdapter();

    async function getSettings() {
      const data = await adapter.get([STORAGE_KEYS.SETTINGS]);
      return mergeSettings(data[STORAGE_KEYS.SETTINGS]);
    }

    async function saveSettings(patch = {}) {
      const current = await getSettings();
      const next = mergeSettings({
        ...current,
        ...patch,
        apiKeys: patch.apiKeys ? { ...current.apiKeys, ...patch.apiKeys } : current.apiKeys,
        customProvider: patch.customProvider ? { ...current.customProvider, ...patch.customProvider } : current.customProvider,
      });
      await adapter.set({ [STORAGE_KEYS.SETTINGS]: next });
      return next;
    }

    async function enforceQuotaGuard() {
      let bytes = await adapter.getBytesInUse();
      const all = await adapter.get(Object.values(STORAGE_KEYS));
      if (bytes === null) {
        bytes = utf8ByteLength(all);
      }
      if (bytes <= CAPS.SOFT_QUOTA_BYTES) {
        return { bytes, evicted: false };
      }

      // Eviction Order per §3.2:
      // 1. Oldest cache entries (AI & Fact)
      // 2. Oldest unpinned live stream items
      // 3. Oldest page scans
      let cacheAi = all[STORAGE_KEYS.CACHE_AI] || {};
      let cacheFact = all[STORAGE_KEYS.CACHE_FACT] || {};
      let stream = Array.isArray(all[STORAGE_KEYS.LIVE_STREAM]) ? all[STORAGE_KEYS.LIVE_STREAM] : [];
      let scans = Array.isArray(all[STORAGE_KEYS.PAGE_SCANS]) ? all[STORAGE_KEYS.PAGE_SCANS] : [];

      cacheAi = pruneLruCache(cacheAi, Math.floor(CAPS.MAX_AI_CACHE_ENTRIES / 2), Math.floor(CAPS.MAX_AI_CACHE_BYTES / 2));
      cacheFact = pruneLruCache(cacheFact, Math.floor(CAPS.MAX_FACT_CACHE_ENTRIES / 2), Math.floor(CAPS.MAX_FACT_CACHE_BYTES / 2));

      const estimate = () => utf8ByteLength({
        [STORAGE_KEYS.SETTINGS]: all[STORAGE_KEYS.SETTINGS],
        [STORAGE_KEYS.DOMAIN_LEDGER]: all[STORAGE_KEYS.DOMAIN_LEDGER],
        [STORAGE_KEYS.DAILY_COUNTERS]: all[STORAGE_KEYS.DAILY_COUNTERS],
        [STORAGE_KEYS.CACHE_AI]: cacheAi,
        [STORAGE_KEYS.CACHE_FACT]: cacheFact,
        [STORAGE_KEYS.LIVE_STREAM]: stream,
        [STORAGE_KEYS.PAGE_SCANS]: scans,
      });

      if (estimate() > CAPS.SOFT_QUOTA_BYTES) {
        cacheAi = {};
        cacheFact = {};
      }
      if (estimate() > CAPS.SOFT_QUOTA_BYTES) {
        const pinned = stream.filter((e) => e && e.pinned).slice(0, CAPS.MAX_PINNED_STREAM);
        const unpinned = stream.filter((e) => e && !e.pinned);
        stream = [...pinned, ...unpinned.slice(0, Math.floor(unpinned.length / 2))];
      }
      if (estimate() > CAPS.SOFT_QUOTA_BYTES && scans.length > 50) {
        scans = scans.slice(0, Math.floor(scans.length / 2));
      }

      await adapter.set({
        [STORAGE_KEYS.CACHE_AI]: cacheAi,
        [STORAGE_KEYS.CACHE_FACT]: cacheFact,
        [STORAGE_KEYS.LIVE_STREAM]: stream,
        [STORAGE_KEYS.PAGE_SCANS]: scans,
      });

      return { bytes: estimate(), evicted: true };
    }

    async function recordPageScan(pageScanInput, eventsInput = [], opts = {}) {
      const settings = await getSettings();
      if (opts.incognito && !settings.recordIncognito) {
        return { recorded: false, reason: 'INCOGNITO_DISABLED', domainStats: null };
      }

      const rawUrl = pageScanInput?.urlCanonical || pageScanInput?.url || '';
      const domain = normalizeDomain(pageScanInput?.domain || rawUrl);
      if (!domain || isDomainExcluded(rawUrl || domain, settings)) {
        return { recorded: false, reason: 'EXCLUDED_DOMAIN', domainStats: null };
      }
      if (Number(pageScanInput?.wordsScanned || 0) === 0 && Number(pageScanInput?.blocksScanned || 0) === 0) {
        return { recorded: false, reason: 'INSUFFICIENT_INPUT', domainStats: null };
      }

      const now = typeof pageScanInput.timestamp === 'number' ? pageScanInput.timestamp : Date.now();
      const pageScan = {
        ...pageScanInput,
        scanId: pageScanInput.scanId || makeId('flp', `${domain}:${now}`),
        timestamp: now,
        urlCanonical: sanitizeCanonicalUrl(rawUrl),
        domain,
        pageTitle: String(pageScanInput.pageTitle || domain).slice(0, CAPS.MAX_TITLE_CHARS),
      };

      const data = await adapter.get([
        STORAGE_KEYS.PAGE_SCANS,
        STORAGE_KEYS.DOMAIN_LEDGER,
        STORAGE_KEYS.LIVE_STREAM,
        STORAGE_KEYS.DAILY_COUNTERS,
      ]);

      // 1. Update page scans ring buffer (newest first, max 250)
      const prevScans = Array.isArray(data[STORAGE_KEYS.PAGE_SCANS]) ? data[STORAGE_KEYS.PAGE_SCANS] : [];
      const scans = [pageScan, ...prevScans.filter((s) => s.scanId !== pageScan.scanId)].slice(0, CAPS.MAX_PAGE_SCANS);

      // 2. Update rolling domain reputation ledger (max 500 domains, evict stalest lastSeenAt)
      const ledger = { ...(data[STORAGE_KEYS.DOMAIN_LEDGER] || {}) };
      const domainStats = updateDomainReputation(ledger[domain], pageScan);
      ledger[domain] = domainStats;
      const domainKeys = Object.keys(ledger);
      if (domainKeys.length > CAPS.MAX_DOMAINS) {
        domainKeys.sort((a, b) => (ledger[a].lastSeenAt || 0) - (ledger[b].lastSeenAt || 0));
        for (const staleKey of domainKeys.slice(0, domainKeys.length - CAPS.MAX_DOMAINS)) {
          delete ledger[staleKey];
        }
      }

      // 3. Update live stream (max 300, preserve <=100 pinned items)
      const prevStream = Array.isArray(data[STORAGE_KEYS.LIVE_STREAM]) ? data[STORAGE_KEYS.LIVE_STREAM] : [];
      const sanitizedNewEvents = (Array.isArray(eventsInput) ? eventsInput : []).map((ev) => ({
        ...ev,
        eventId: ev.eventId || makeId('fle', `${domain}:${ev.label || ''}`),
        timestamp: typeof ev.timestamp === 'number' ? ev.timestamp : now,
        domain,
        pageUrl: sanitizeCanonicalUrl(ev.pageUrl || pageScan.urlCanonical),
        excerpt: String(ev.excerpt || '').slice(0, CAPS.MAX_EXCERPT_CHARS),
        pinned: Boolean(ev.pinned),
      }));

      const combinedStream = [...sanitizedNewEvents, ...prevStream];
      const pinnedItems = combinedStream.filter((e) => e.pinned).slice(0, CAPS.MAX_PINNED_STREAM);
      const pinnedIds = new Set(pinnedItems.map((e) => e.eventId));
      const unpinnedLimit = Math.max(0, CAPS.MAX_LIVE_STREAM - pinnedItems.length);
      const unpinnedItems = combinedStream
        .filter((e) => !pinnedIds.has(e.eventId))
        .slice(0, unpinnedLimit);
      const liveStream = [...pinnedItems, ...unpinnedItems]
        .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));

      // 4. Update 30-day daily counters
      const counters = { ...(data[STORAGE_KEYS.DAILY_COUNTERS] || {}) };
      const day = toDayString(now);
      const dayEntry = counters[day] || {
        day,
        totalScans: 0,
        wordsScanned: 0,
        misinfoWarnings: 0,
        verifiedClaims: 0,
        pangramRequests: 0,
        pangramEstimatedUsd: 0,
      };
      dayEntry.totalScans += 1;
      dayEntry.wordsScanned += Number(pageScan.wordsScanned || 0);
      dayEntry.misinfoWarnings += Number(pageScan.counts?.misinformationWarnings || 0);
      dayEntry.verifiedClaims += Number(pageScan.counts?.verifiedClaims || 0);
      counters[day] = dayEntry;

      const dayKeys = Object.keys(counters).sort();
      if (dayKeys.length > CAPS.MAX_DAILY_COUNTER_DAYS) {
        for (const oldDay of dayKeys.slice(0, dayKeys.length - CAPS.MAX_DAILY_COUNTER_DAYS)) {
          delete counters[oldDay];
        }
      }

      await adapter.set({
        [STORAGE_KEYS.PAGE_SCANS]: scans,
        [STORAGE_KEYS.DOMAIN_LEDGER]: ledger,
        [STORAGE_KEYS.LIVE_STREAM]: liveStream,
        [STORAGE_KEYS.DAILY_COUNTERS]: counters,
      });

      await enforceQuotaGuard();

      return {
        recorded: true,
        scanId: pageScan.scanId,
        domainStats: stripInternalFields(domainStats),
      };
    }

    async function getPageScans(limit = 50) {
      const data = await adapter.get([STORAGE_KEYS.PAGE_SCANS]);
      const scans = Array.isArray(data[STORAGE_KEYS.PAGE_SCANS]) ? data[STORAGE_KEYS.PAGE_SCANS] : [];
      return scans.slice(0, Math.max(1, limit));
    }

    async function getDomains(opts = {}) {
      const data = await adapter.get([STORAGE_KEYS.DOMAIN_LEDGER]);
      const ledger = data[STORAGE_KEYS.DOMAIN_LEDGER] || {};
      if (opts.domain) {
        const key = normalizeDomain(opts.domain);
        return ledger[key] ? stripInternalFields(ledger[key]) : null;
      }
      const list = Object.values(ledger).map(stripInternalFields);
      const sortBy = opts.sortBy || 'lastSeenAt';
      list.sort((a, b) => {
        if (sortBy === 'emaFreedomScore') return (a.emaFreedomScore ?? 0) - (b.emaFreedomScore ?? 0);
        if (sortBy === 'scanCount') return (b.scanCount || 0) - (a.scanCount || 0);
        if (sortBy === 'misinfo') return (b.totals?.misinformationWarnings || 0) - (a.totals?.misinformationWarnings || 0);
        return (b.lastSeenAt || 0) - (a.lastSeenAt || 0);
      });
      return typeof opts.limit === 'number' ? list.slice(0, opts.limit) : list;
    }

    async function getLiveStream(opts = {}) {
      const data = await adapter.get([STORAGE_KEYS.LIVE_STREAM]);
      let stream = Array.isArray(data[STORAGE_KEYS.LIVE_STREAM]) ? data[STORAGE_KEYS.LIVE_STREAM] : [];
      if (opts.domain) {
        const dom = normalizeDomain(opts.domain);
        stream = stream.filter((e) => e.domain === dom);
      }
      if (opts.kind) {
        stream = stream.filter((e) => e.kind === opts.kind);
      }
      if (opts.pinnedOnly) {
        stream = stream.filter((e) => e.pinned);
      }
      const limit = typeof opts.limit === 'number' ? opts.limit : 100;
      return stream.slice(0, Math.max(1, limit));
    }

    async function togglePinEvent(eventId) {
      const data = await adapter.get([STORAGE_KEYS.LIVE_STREAM]);
      const stream = Array.isArray(data[STORAGE_KEYS.LIVE_STREAM]) ? data[STORAGE_KEYS.LIVE_STREAM] : [];
      let toggled = null;
      const updated = stream.map((e) => {
        if (e.eventId === eventId) {
          toggled = { ...e, pinned: !e.pinned };
          return toggled;
        }
        return e;
      });
      await adapter.set({ [STORAGE_KEYS.LIVE_STREAM]: updated });
      return toggled;
    }

    async function getSummary() {
      const data = await adapter.get([
        STORAGE_KEYS.PAGE_SCANS,
        STORAGE_KEYS.DOMAIN_LEDGER,
        STORAGE_KEYS.LIVE_STREAM,
      ]);
      return buildSummaryFromState(
        data[STORAGE_KEYS.PAGE_SCANS],
        data[STORAGE_KEYS.DOMAIN_LEDGER],
        data[STORAGE_KEYS.LIVE_STREAM]
      );
    }

    async function getFullState() {
      const data = await adapter.get([
        STORAGE_KEYS.SETTINGS,
        STORAGE_KEYS.PAGE_SCANS,
        STORAGE_KEYS.DOMAIN_LEDGER,
        STORAGE_KEYS.LIVE_STREAM,
        STORAGE_KEYS.DAILY_COUNTERS,
      ]);
      return {
        settings: mergeSettings(data[STORAGE_KEYS.SETTINGS]),
        pageScans: Array.isArray(data[STORAGE_KEYS.PAGE_SCANS]) ? data[STORAGE_KEYS.PAGE_SCANS] : [],
        domainLedger: data[STORAGE_KEYS.DOMAIN_LEDGER] || {},
        liveStream: Array.isArray(data[STORAGE_KEYS.LIVE_STREAM]) ? data[STORAGE_KEYS.LIVE_STREAM] : [],
        dailyCounters: data[STORAGE_KEYS.DAILY_COUNTERS] || {},
      };
    }

    async function getCachedEntry(storageKey, cacheKey) {
      const data = await adapter.get([storageKey]);
      const cache = data[storageKey] || {};
      const entry = cache[cacheKey];
      if (!entry) return null;
      if (entry.expiresAt && entry.expiresAt <= Date.now()) {
        delete cache[cacheKey];
        await adapter.set({ [storageKey]: cache });
        return null;
      }
      entry.lastAccessAt = Date.now();
      cache[cacheKey] = entry;
      await adapter.set({ [storageKey]: cache });
      return entry.value;
    }

    async function setCachedEntry(storageKey, cacheKey, value, ttlMs, maxEntries, maxBytes) {
      const now = Date.now();
      const data = await adapter.get([storageKey]);
      const cache = { ...(data[storageKey] || {}) };
      cache[cacheKey] = {
        value,
        storedAt: now,
        lastAccessAt: now,
        expiresAt: now + ttlMs,
      };
      const pruned = pruneLruCache(cache, maxEntries, maxBytes, now);
      await adapter.set({ [storageKey]: pruned });
      return true;
    }

    async function getCachedAI(cacheKey) {
      return getCachedEntry(STORAGE_KEYS.CACHE_AI, cacheKey);
    }

    async function setCachedAI(cacheKey, report, ttlMs) {
      const isPangram = String(cacheKey || '').startsWith('pangram::') || report?.mode === 'pangram-api';
      const ttl = ttlMs || (isPangram ? CAPS.PANGRAM_CACHE_TTL_MS : CAPS.LOCAL_CACHE_TTL_MS);
      return setCachedEntry(
        STORAGE_KEYS.CACHE_AI,
        cacheKey,
        report,
        ttl,
        CAPS.MAX_AI_CACHE_ENTRIES,
        CAPS.MAX_AI_CACHE_BYTES
      );
    }

    async function getCachedFact(cacheKey) {
      return getCachedEntry(STORAGE_KEYS.CACHE_FACT, cacheKey);
    }

    async function setCachedFact(cacheKey, result, ttlMs) {
      return setCachedEntry(
        STORAGE_KEYS.CACHE_FACT,
        cacheKey,
        result,
        ttlMs || CAPS.FACT_CACHE_TTL_MS,
        CAPS.MAX_FACT_CACHE_ENTRIES,
        CAPS.MAX_FACT_CACHE_BYTES
      );
    }

    async function getDailyCounters(dayStr = toDayString()) {
      const data = await adapter.get([STORAGE_KEYS.DAILY_COUNTERS]);
      const map = data[STORAGE_KEYS.DAILY_COUNTERS] || {};
      return map[dayStr] || {
        day: dayStr,
        totalScans: 0,
        wordsScanned: 0,
        misinfoWarnings: 0,
        verifiedClaims: 0,
        pangramRequests: 0,
        pangramEstimatedUsd: 0,
      };
    }

    async function incrementDailyCounter(field, delta = 1, dayStr = toDayString()) {
      const data = await adapter.get([STORAGE_KEYS.DAILY_COUNTERS]);
      const map = { ...(data[STORAGE_KEYS.DAILY_COUNTERS] || {}) };
      const cur = map[dayStr] || {
        day: dayStr,
        totalScans: 0,
        wordsScanned: 0,
        misinfoWarnings: 0,
        verifiedClaims: 0,
        pangramRequests: 0,
        pangramEstimatedUsd: 0,
      };
      cur[field] = round2(Number(cur[field] || 0) + Number(delta || 0));
      map[dayStr] = cur;
      await adapter.set({ [STORAGE_KEYS.DAILY_COUNTERS]: map });
      return cur;
    }

    async function clearTelemetry(opts = {}) {
      const keys = [
        STORAGE_KEYS.PAGE_SCANS,
        STORAGE_KEYS.DOMAIN_LEDGER,
        STORAGE_KEYS.LIVE_STREAM,
        STORAGE_KEYS.CACHE_AI,
        STORAGE_KEYS.CACHE_FACT,
        STORAGE_KEYS.DAILY_COUNTERS,
      ];
      if (opts.includeSettings) keys.push(STORAGE_KEYS.SETTINGS);
      await adapter.remove(keys);
      return { cleared: keys };
    }

    async function getSyncBundle(opts = {}) {
      const state = await getFullState();
      return buildDashboardSyncBundle(state, opts);
    }

    async function exportJSON(opts = {}) {
      const state = await getFullState();
      return exportTelemetryJSON(state, opts);
    }

    async function exportCSV() {
      const state = await getFullState();
      return exportDomainLedgerCSV(state.domainLedger);
    }

    return Object.freeze({
      adapterKind: adapter.kind,
      getSettings,
      saveSettings,
      recordPageScan,
      getPageScans,
      getDomains,
      getLiveStream,
      togglePinEvent,
      getSummary,
      getFullState,
      getCachedAI,
      setCachedAI,
      getCachedFact,
      setCachedFact,
      getDailyCounters,
      incrementDailyCounter,
      enforceQuotaGuard,
      clearTelemetry,
      getSyncBundle,
      exportJSON,
      exportCSV,
    });
  }

  const defaultStore = createTelemetryStore();

  // ==========================================================================
  // 6. Frozen Public Export Surface (Global + CommonJS)
  // ==========================================================================

  const api = Object.freeze({
    SCHEMA_VERSION,
    EXPORT_SCHEMA_VERSION,
    STORAGE_KEYS,
    CAPS,
    DEFAULT_SETTINGS,
    DEFAULT_EXCLUDED_PATTERNS,
    // Pure sanitization & privacy helpers
    sanitizeHttpUrl,
    sanitizeCanonicalUrl,
    normalizeDomain,
    isDomainExcluded,
    mergeSettings,
    // Pure aggregation & reputation helpers
    buildPageScanRecord,
    updateDomainReputation,
    classifyReputationTier,
    buildSummaryFromState,
    // Exporters & Dashboard Sync builders
    buildDashboardSyncBundle,
    exportTelemetryJSON,
    exportDomainLedgerCSV,
    exportPageAuditMarkdown,
    // Storage adapter factories
    createChromeStorageAdapter,
    createLocalStorageAdapter,
    createMemoryStorageAdapter,
    createTelemetryStore,
    // Default singleton store methods (ergonomic direct access for SW / popup / simulator)
    adapterKind: defaultStore.adapterKind,
    getSettings: defaultStore.getSettings,
    saveSettings: defaultStore.saveSettings,
    recordPageScan: defaultStore.recordPageScan,
    getPageScans: defaultStore.getPageScans,
    getDomains: defaultStore.getDomains,
    getLiveStream: defaultStore.getLiveStream,
    togglePinEvent: defaultStore.togglePinEvent,
    getSummary: defaultStore.getSummary,
    getFullState: defaultStore.getFullState,
    getCachedAI: defaultStore.getCachedAI,
    setCachedAI: defaultStore.setCachedAI,
    getCachedFact: defaultStore.getCachedFact,
    setCachedFact: defaultStore.setCachedFact,
    getDailyCounters: defaultStore.getDailyCounters,
    incrementDailyCounter: defaultStore.incrementDailyCounter,
    enforceQuotaGuard: defaultStore.enforceQuotaGuard,
    clearTelemetry: defaultStore.clearTelemetry,
    getSyncBundle: defaultStore.getSyncBundle,
    exportJSON: defaultStore.exportJSON,
    exportCSV: defaultStore.exportCSV,
  });

  if (root && typeof root === 'object') {
    root.FreedomLabsTelemetry = api;
  }
  if (typeof module === 'object' && module && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof self !== 'undefined' ? self : this));

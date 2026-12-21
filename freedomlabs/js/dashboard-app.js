/**
 * FreedomLabs Dashboard Application Entrypoint (`js/dashboard-app.js`)
 * Orchestrates the Pangram 4.0 shell (collapsible sidebar, 56px utility topbar,
 * Quick Model Selector, Examples menu, Connect AI modal, Theme toggle, Export/Share),
 * OAuth PKCE callbacks, landing-page handoff, and view lifecycle routing.
 */

import * as Constants from './constants.js';
import * as StoreMod from './store.js';
import * as Auth from './auth-connectors.js';
import * as Router from './model-router.js';
import * as UI from './ui-shared.js';
import { openConnectModal } from './modal-connect.js';
import { createView as createAskView } from './view-ask.js';
import { createView as createDetectView } from './view-detect.js';
import { createView as createHistoryView } from './view-history.js';
import { createView as createProofsView } from './view-proofs.js';
import { createView as createPluginsView } from './view-plugins.js';

const { el, clearEl, showToast, copyToClipboard, downloadFile, sanitizeHttpUrl } = UI;

const HANDOFF_STORAGE_KEY = 'freedomlabs_handoff';
const SIDEBAR_COLLAPSED_KEY = 'freedomlabs_v1_sidebar_collapsed';
const EXT_TELEMETRY_STORAGE_KEY = 'freedomlabs_v1_ext_telemetry';
const EXT_TELEMETRY_KV_KEY = 'ext_telemetry';
const EXT_TELEMETRY_EVENT = 'freedomlabs:ext-telemetry-updated';
const VALID_VIEWS = new Set(['ask', 'detect', 'history', 'proofs', 'plugins']);
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const SECRET_KEYS = new Set(['apiKeys', 'apiKey', 'accessToken', 'subscriberToken', 'secret', 'password', 'token']);
const ALLOWED_TELEMETRY_SCHEMAS = new Set(['2.0', '2', 'freedomlabs.telemetry.v2']);
const VALID_REPUTATION_TIERS = new Set([
  'High Epistemic Trust',
  'Mostly Objective',
  'Mixed / Editorial Slant',
  'High AI Content Rate',
  'Elevated Misinfo / Propaganda Risk',
  'Insufficient Sample'
]);

const VIEW_TITLES = {
  ask: 'Question Anything',
  detect: 'Text Detection',
  history: 'Scan History',
  proofs: 'Lean 4 Proof Vault',
  plugins: 'Plugins & API'
};

const VIEW_FACTORIES = {
  ask: createAskView,
  detect: createDetectView,
  history: createHistoryView,
  proofs: createProofsView,
  plugins: createPluginsView
};

function clampNum(val, min, max, fallback = 0) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function clampInt(val, min, max, fallback = 0) {
  return Math.round(clampNum(val, min, max, fallback));
}

function cleanStr(val, maxLen = 140, fallback = '') {
  if (val == null) return fallback;
  return String(val).replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, maxLen) || fallback;
}

function sanitizeDomainName(raw, fallbackUrl = '') {
  let host = cleanStr(raw, 120, '').toLowerCase();
  if (!host && fallbackUrl) {
    try {
      host = new URL(fallbackUrl).hostname.toLowerCase();
    } catch {
      host = '';
    }
  }
  host = host.replace(/^www\./, '').replace(/[^a-z0-9.-]/g, '').slice(0, 120);
  if (!host || FORBIDDEN_KEYS.has(host)) return '';
  return host;
}

function computeReputationTier({ scanCount, emaFreedomScore, misinfoPer1000Words, highAiBlockRate, emaAiPct }) {
  if (scanCount < 3) return 'Insufficient Sample';
  if (emaFreedomScore < 50 || misinfoPer1000Words >= 2.0) return 'Elevated Misinfo / Propaganda Risk';
  if (highAiBlockRate >= 0.45 && (emaAiPct ?? 0) >= 60) return 'High AI Content Rate';
  if (emaFreedomScore >= 82 && misinfoPer1000Words < 0.4) return 'High Epistemic Trust';
  if (emaFreedomScore >= 68) return 'Mostly Objective';
  return 'Mixed / Editorial Slant';
}

function deriveDomainLedgerFromScans(pageScans) {
  const ledger = Object.create(null);
  const chronological = pageScans.slice().sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));
  const alpha = 0.25;

  for (const ps of chronological) {
    const dom = ps.domain;
    if (!dom || FORBIDDEN_KEYS.has(dom)) continue;
    let rec = ledger[dom];
    const verified = ps.counts?.verifiedClaims || 0;
    const misinfo = ps.counts?.misinformationWarnings || 0;
    const prop = ps.counts?.propagandaBiasSpans || 0;
    const cens = ps.counts?.censorshipRefusals || 0;
    const ctxCnt = ps.counts?.needsContextSpans || 0;
    const aiVal = typeof ps.aiEstimatePct === 'number' ? ps.aiEstimatePct : null;
    const isHighAi = aiVal !== null && aiVal >= 75 ? 1 : 0;

    if (!rec) {
      rec = {
        domain: dom,
        firstSeenAt: ps.timestamp,
        lastSeenAt: ps.timestamp,
        scanCount: 1,
        totalWordsScanned: ps.wordsScanned,
        avgFreedomScore: ps.freedomScore,
        emaFreedomScore: ps.freedomScore,
        minFreedomScore: ps.freedomScore,
        maxFreedomScore: ps.freedomScore,
        avgAiPct: aiVal,
        emaAiPct: aiVal,
        _aiSamples: aiVal !== null ? 1 : 0,
        _highAiSamples: isHighAi,
        highAiBlockRate: aiVal !== null ? isHighAi : 0,
        totals: {
          verifiedClaims: verified,
          misinformationWarnings: misinfo,
          propagandaBiasSpans: prop,
          censorshipRefusals: cens,
          needsContextSpans: ctxCnt
        },
        misinfoPer1000Words: 0,
        propagandaPer1000Words: 0,
        avgSourceQualityScore: ps.sourceQualityScore,
        reputationTier: 'Insufficient Sample',
        dailyHistory: []
      };
      ledger[dom] = rec;
    } else {
      const prevN = rec.scanCount;
      rec.scanCount += 1;
      rec.firstSeenAt = Math.min(rec.firstSeenAt, ps.timestamp);
      rec.lastSeenAt = Math.max(rec.lastSeenAt, ps.timestamp);
      rec.totalWordsScanned += ps.wordsScanned;
      rec.avgFreedomScore = Math.round(((rec.avgFreedomScore * prevN) + ps.freedomScore) / rec.scanCount);
      rec.emaFreedomScore = Math.round((alpha * ps.freedomScore) + ((1 - alpha) * rec.emaFreedomScore));
      rec.minFreedomScore = Math.min(rec.minFreedomScore, ps.freedomScore);
      rec.maxFreedomScore = Math.max(rec.maxFreedomScore, ps.freedomScore);
      if (aiVal !== null) {
        rec._aiSamples += 1;
        rec._highAiSamples += isHighAi;
        rec.avgAiPct = rec.avgAiPct == null
          ? aiVal
          : Math.round(((rec.avgAiPct * (rec._aiSamples - 1)) + aiVal) / rec._aiSamples);
        rec.emaAiPct = rec.emaAiPct == null
          ? aiVal
          : Math.round((alpha * aiVal) + ((1 - alpha) * rec.emaAiPct));
        rec.highAiBlockRate = Number((rec._highAiSamples / rec._aiSamples).toFixed(2));
      }
      rec.totals.verifiedClaims += verified;
      rec.totals.misinformationWarnings += misinfo;
      rec.totals.propagandaBiasSpans += prop;
      rec.totals.censorshipRefusals += cens;
      rec.totals.needsContextSpans += ctxCnt;
      rec.avgSourceQualityScore = Math.round(((rec.avgSourceQualityScore * prevN) + ps.sourceQualityScore) / rec.scanCount);
    }
  }

  const out = {};
  for (const [dom, rec] of Object.entries(ledger)) {
    const wordsK = Math.max(1, rec.totalWordsScanned / 1000);
    rec.misinfoPer1000Words = Number((rec.totals.misinformationWarnings / wordsK).toFixed(2));
    rec.propagandaPer1000Words = Number((rec.totals.propagandaBiasSpans / wordsK).toFixed(2));
    rec.reputationTier = computeReputationTier(rec);
    delete rec._aiSamples;
    delete rec._highAiSamples;
    out[dom] = rec;
  }
  return out;
}

function sanitizeExtensionTelemetryBundle(rawInput, sourceLabel = 'extension-bridge') {
  if (!rawInput || typeof rawInput !== 'object' || Array.isArray(rawInput)) return null;

  // Unwrap message envelope if present
  const rootObj =
    rawInput.bundle && typeof rawInput.bundle === 'object' && !Array.isArray(rawInput.bundle)
      ? rawInput.bundle
      : (rawInput.payload && typeof rawInput.payload === 'object' && !Array.isArray(rawInput.payload)
          ? rawInput.payload
          : rawInput);

  if (!rootObj || typeof rootObj !== 'object') return null;

  const rawSchema = rootObj.schemaVersion ?? rawInput.schemaVersion ?? null;
  if (rawSchema != null && !ALLOWED_TELEMETRY_SCHEMAS.has(String(rawSchema).trim())) {
    return null;
  }

  // Require at least one recognized telemetry collection
  const rawScans = Array.isArray(rootObj.pageScans)
    ? rootObj.pageScans
    : (Array.isArray(rootObj.scans) ? rootObj.scans : null);
  const rawDomains = rootObj.domainLedger || rootObj.domains || null;
  const rawStream = Array.isArray(rootObj.liveStream)
    ? rootObj.liveStream
    : (Array.isArray(rootObj.stream) ? rootObj.stream : (Array.isArray(rootObj.events) ? rootObj.events : null));

  if (!rawScans && !rawDomains && !rawStream) return null;

  // 1. Sanitize PageScans (capped <= 250)
  const pageScans = [];
  if (Array.isArray(rawScans)) {
    for (let i = 0; i < Math.min(rawScans.length, 250); i++) {
      const item = rawScans[i];
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      const urlCanonical = sanitizeHttpUrl(item.urlCanonical || item.url || '');
      const domain = sanitizeDomainName(item.domain, urlCanonical) || 'unknown.local';
      const ts = Number.isFinite(Number(item.timestamp)) && Number(item.timestamp) > 0
        ? Math.round(Number(item.timestamp))
        : Date.now();
      const score = clampInt(item.freedomScore, 0, 100, 0);
      const countsSrc = item.counts && typeof item.counts === 'object' ? item.counts : {};
      const subSrc = item.subScores && typeof item.subScores === 'object' ? item.subScores : {};
      const rawAi = item.aiEstimatePct ?? item.aiProbability;
      const aiEstimatePct = rawAi == null || rawAi === '' ? null : clampInt(rawAi, 0, 100, 0);
      const rawScanId = cleanStr(item.scanId || item.id, 64, '').replace(/[^a-zA-Z0-9_-]/g, '');

      pageScans.push({
        scanId: rawScanId || `flp_${ts.toString(36)}_${i}`,
        timestamp: ts,
        urlCanonical,
        domain,
        pageTitle: cleanStr(item.pageTitle || item.title, 140, domain),
        platform: cleanStr(item.platform, 32, 'web').toLowerCase(),
        blocksScanned: clampInt(item.blocksScanned, 0, 10000, 1),
        wordsScanned: clampInt(item.wordsScanned, 0, 500000, 0),
        freedomScore: score,
        subScores: {
          epistemicNeutrality: clampInt(subSrc.epistemicNeutrality, 0, 100, score),
          propagandaResistance: clampInt(subSrc.propagandaResistance, 0, 100, score),
          nonCensorshipOpenness: clampInt(subSrc.nonCensorshipOpenness, 0, 100, score),
          factualGrounding: clampInt(subSrc.factualGrounding, 0, 100, score),
          dialecticalBalance: clampInt(subSrc.dialecticalBalance, 0, 100, score),
          constitutionalAlignment: clampInt(subSrc.constitutionalAlignment, 0, 100, score)
        },
        aiEstimatePct,
        aiVerdict: cleanStr(item.aiVerdict, 40, aiEstimatePct == null ? 'Insufficient Text' : (aiEstimatePct >= 75 ? 'Likely AI' : aiEstimatePct >= 40 ? 'Mixed / AI-Assisted' : 'Likely Human')),
        aiEngineMode: cleanStr(item.aiEngineMode, 32, 'local-forensic'),
        counts: {
          verifiedClaims: clampInt(countsSrc.verifiedClaims, 0, 10000, 0),
          misinformationWarnings: clampInt(countsSrc.misinformationWarnings, 0, 10000, 0),
          propagandaBiasSpans: clampInt(countsSrc.propagandaBiasSpans, 0, 10000, 0),
          censorshipRefusals: clampInt(countsSrc.censorshipRefusals, 0, 10000, 0),
          needsContextSpans: clampInt(countsSrc.needsContextSpans, 0, 10000, 0),
          aiLikelyBlocks: clampInt(countsSrc.aiLikelyBlocks, 0, 10000, 0)
        },
        sourceQualityScore: clampInt(item.sourceQualityScore, 0, 100, score),
        topTechniques: Array.isArray(item.topTechniques)
          ? item.topTechniques.slice(0, 5).map((t) => cleanStr(t, 64, '')).filter(Boolean)
          : [],
        matchedVaultIds: Array.isArray(item.matchedVaultIds)
          ? item.matchedVaultIds.slice(0, 12).map((v) => cleanStr(v, 64, '')).filter(Boolean)
          : [],
        proofCertificateId: cleanStr(item.proofCertificateId, 96, '')
      });
    }
  }
  pageScans.sort((a, b) => b.timestamp - a.timestamp);

  // 2. Sanitize Domain Ledger (Record or Array, capped <= 500)
  const domainLedger = {};
  const domainEntries = [];
  if (Array.isArray(rawDomains)) {
    for (const d of rawDomains) {
      if (d && typeof d === 'object' && !Array.isArray(d)) domainEntries.push([d.domain, d]);
    }
  } else if (rawDomains && typeof rawDomains === 'object') {
    for (const [k, v] of Object.entries(rawDomains)) {
      if (FORBIDDEN_KEYS.has(k) || SECRET_KEYS.has(k)) continue;
      if (v && typeof v === 'object' && !Array.isArray(v)) domainEntries.push([v.domain || k, v]);
    }
  }

  for (let i = 0; i < Math.min(domainEntries.length, 500); i++) {
    const [rawDomKey, rec] = domainEntries[i];
    const dom = sanitizeDomainName(rawDomKey);
    if (!dom) continue;
    const totalsSrc = rec.totals && typeof rec.totals === 'object' ? rec.totals : {};
    const avgFreedomScore = clampInt(rec.avgFreedomScore, 0, 100, 0);
    const emaFreedomScore = clampInt(rec.emaFreedomScore ?? avgFreedomScore, 0, 100, avgFreedomScore);
    const rawAvgAi = rec.avgAiPct;
    const rawEmaAi = rec.emaAiPct ?? rawAvgAi;
    const avgAiPct = rawAvgAi == null || rawAvgAi === '' ? null : clampInt(rawAvgAi, 0, 100, 0);
    const emaAiPct = rawEmaAi == null || rawEmaAi === '' ? null : clampInt(rawEmaAi, 0, 100, 0);
    const scanCount = clampInt(rec.scanCount, 1, 1000000, 1);
    const totalWordsScanned = clampInt(rec.totalWordsScanned, 0, 100000000, 0);
    const highAiBlockRate = Number(clampNum(rec.highAiBlockRate, 0, 1, 0).toFixed(3));
    const misinfoPer1000Words = Number(clampNum(rec.misinfoPer1000Words, 0, 1000, 0).toFixed(2));
    const propagandaPer1000Words = Number(clampNum(rec.propagandaPer1000Words, 0, 1000, 0).toFixed(2));
    const candidateTier = cleanStr(rec.reputationTier, 64, '');
    const reputationTier = VALID_REPUTATION_TIERS.has(candidateTier)
      ? candidateTier
      : computeReputationTier({ scanCount, emaFreedomScore, misinfoPer1000Words, highAiBlockRate, emaAiPct });

    const dailyHistory = Array.isArray(rec.dailyHistory)
      ? rec.dailyHistory.slice(-14).map((dh) => {
          if (!dh || typeof dh !== 'object') return null;
          return {
            day: cleanStr(dh.day, 16, ''),
            scans: clampInt(dh.scans, 0, 100000, 0),
            avgFreedom: clampInt(dh.avgFreedom, 0, 100, 0),
            avgAi: dh.avgAi == null ? null : clampInt(dh.avgAi, 0, 100, 0),
            misinfo: clampInt(dh.misinfo, 0, 100000, 0),
            verified: clampInt(dh.verified, 0, 100000, 0)
          };
        }).filter(Boolean)
      : [];

    domainLedger[dom] = {
      domain: dom,
      firstSeenAt: clampInt(rec.firstSeenAt, 0, 9999999999999, Date.now()),
      lastSeenAt: clampInt(rec.lastSeenAt, 0, 9999999999999, Date.now()),
      scanCount,
      totalWordsScanned,
      avgFreedomScore,
      emaFreedomScore,
      minFreedomScore: clampInt(rec.minFreedomScore ?? avgFreedomScore, 0, 100, avgFreedomScore),
      maxFreedomScore: clampInt(rec.maxFreedomScore ?? avgFreedomScore, 0, 100, avgFreedomScore),
      avgAiPct,
      emaAiPct,
      highAiBlockRate,
      totals: {
        verifiedClaims: clampInt(totalsSrc.verifiedClaims, 0, 1000000, 0),
        misinformationWarnings: clampInt(totalsSrc.misinformationWarnings, 0, 1000000, 0),
        propagandaBiasSpans: clampInt(totalsSrc.propagandaBiasSpans, 0, 1000000, 0),
        censorshipRefusals: clampInt(totalsSrc.censorshipRefusals, 0, 1000000, 0),
        needsContextSpans: clampInt(totalsSrc.needsContextSpans, 0, 1000000, 0)
      },
      misinfoPer1000Words,
      propagandaPer1000Words,
      avgSourceQualityScore: clampInt(rec.avgSourceQualityScore ?? avgFreedomScore, 0, 100, avgFreedomScore),
      reputationTier,
      dailyHistory
    };
  }

  const finalDomainLedger = Object.keys(domainLedger).length > 0
    ? domainLedger
    : deriveDomainLedgerFromScans(pageScans);

  // 3. Sanitize Live Stream Events (capped <= 300)
  const liveStream = [];
  if (Array.isArray(rawStream)) {
    for (let i = 0; i < Math.min(rawStream.length, 300); i++) {
      const ev = rawStream[i];
      if (!ev || typeof ev !== 'object' || Array.isArray(ev)) continue;
      const pageUrl = sanitizeHttpUrl(ev.pageUrl || ev.url || '');
      const domain = sanitizeDomainName(ev.domain, pageUrl) || 'unknown.local';
      const primaryLinks = Array.isArray(ev.primaryLinks)
        ? ev.primaryLinks.slice(0, 8).map((lnk) => {
            if (!lnk || typeof lnk !== 'object') return null;
            const safeUrl = sanitizeHttpUrl(lnk.url || '');
            if (!safeUrl) return null;
            return {
              label: cleanStr(lnk.label, 140, safeUrl),
              url: safeUrl,
              domain: sanitizeDomainName(lnk.domain, safeUrl)
            };
          }).filter(Boolean)
        : [];

      liveStream.push({
        eventId: cleanStr(ev.eventId || ev.id, 64, `ev_${i}`),
        timestamp: clampInt(ev.timestamp, 0, 9999999999999, Date.now()),
        domain,
        pageUrl,
        platform: cleanStr(ev.platform, 32, 'web').toLowerCase(),
        kind: cleanStr(ev.kind, 40, 'NEEDS_CONTEXT_UNVERIFIED'),
        label: cleanStr(ev.label, 140, 'Annotated Signal'),
        excerpt: cleanStr(ev.excerpt, 220, ''),
        scoreOrProb: clampInt(ev.scoreOrProb, 0, 100, 0),
        primaryLinks,
        leanTheorem: cleanStr(ev.leanTheorem, 120, ''),
        pinned: Boolean(ev.pinned)
      });
    }
  }
  liveStream.sort((a, b) => b.timestamp - a.timestamp);

  // 4. Compute canonical summary KPIs
  const domainList = Object.values(finalDomainLedger);
  const pagesScanned = pageScans.length > 0
    ? pageScans.length
    : domainList.reduce((acc, d) => acc + d.scanCount, 0);
  const totalWordsScanned = pageScans.length > 0
    ? pageScans.reduce((acc, p) => acc + p.wordsScanned, 0)
    : domainList.reduce((acc, d) => acc + d.totalWordsScanned, 0);

  let avgFreedomScore = null;
  if (pageScans.length > 0) {
    avgFreedomScore = Math.round(pageScans.reduce((acc, p) => acc + p.freedomScore, 0) / pageScans.length);
  } else if (domainList.length > 0) {
    const totalScans = domainList.reduce((acc, d) => acc + d.scanCount, 0) || 1;
    avgFreedomScore = Math.round(domainList.reduce((acc, d) => acc + (d.avgFreedomScore * d.scanCount), 0) / totalScans);
  }

  let avgAiPct = null;
  const aiPages = pageScans.filter((p) => typeof p.aiEstimatePct === 'number');
  if (aiPages.length > 0) {
    avgAiPct = Math.round(aiPages.reduce((acc, p) => acc + p.aiEstimatePct, 0) / aiPages.length);
  } else {
    const aiDomains = domainList.filter((d) => typeof d.avgAiPct === 'number');
    if (aiDomains.length > 0) {
      avgAiPct = Math.round(aiDomains.reduce((acc, d) => acc + d.avgAiPct, 0) / aiDomains.length);
    }
  }

  const verifiedClaims = pageScans.length > 0
    ? pageScans.reduce((acc, p) => acc + p.counts.verifiedClaims, 0)
    : domainList.reduce((acc, d) => acc + d.totals.verifiedClaims, 0);
  const misinformationWarnings = pageScans.length > 0
    ? pageScans.reduce((acc, p) => acc + p.counts.misinformationWarnings, 0)
    : domainList.reduce((acc, d) => acc + d.totals.misinformationWarnings, 0);
  const propagandaBiasSpans = pageScans.length > 0
    ? pageScans.reduce((acc, p) => acc + p.counts.propagandaBiasSpans, 0)
    : domainList.reduce((acc, d) => acc + d.totals.propagandaBiasSpans, 0);
  const censorshipRefusals = pageScans.length > 0
    ? pageScans.reduce((acc, p) => acc + p.counts.censorshipRefusals, 0)
    : domainList.reduce((acc, d) => acc + d.totals.censorshipRefusals, 0);
  const aiLikelyBlocks = pageScans.reduce((acc, p) => acc + p.counts.aiLikelyBlocks, 0);

  return {
    schemaVersion: '2.0',
    syncedAt: clampInt(rootObj.syncedAt, 0, 9999999999999, Date.now()),
    exportedAt: cleanStr(rootObj.exportedAt, 48, new Date().toISOString()),
    source: cleanStr(sourceLabel || rootObj.source, 48, 'extension-bridge'),
    summary: {
      pagesScanned,
      domainCount: domainList.length,
      totalWordsScanned,
      avgFreedomScore,
      avgAiPct,
      verifiedClaims,
      misinformationWarnings,
      propagandaBiasSpans,
      censorshipRefusals,
      aiLikelyBlocks
    },
    pageScans,
    domainLedger: finalDomainLedger,
    liveStream
  };
}

function pageScanToStoreRecord(ps) {
  const score = clampInt(ps.freedomScore, 0, 100, 0);
  const bandId = score >= 80
    ? 'high_freedom'
    : score >= 50
      ? 'mixed_framing'
      : score >= 20
        ? 'propaganda'
        : 'censorship_refusal';
  const bandLabel = score >= 80
    ? 'High Freedom'
    : score >= 50
      ? 'Mixed Framing'
      : score >= 20
        ? 'Propaganda / Bias'
        : 'Censored / Refusal';
  const aiText = typeof ps.aiEstimatePct === 'number' ? `${ps.aiEstimatePct}% (${ps.aiVerdict})` : 'N/A';
  const summary = `Synced from Chrome Extension v2 (${ps.domain}, ${ps.platform}). Freedom Score ${score}% · AI Estimate: ${aiText} · ✓ ${ps.counts.verifiedClaims} verified proof(s) · ⚠ ${ps.counts.misinformationWarnings} misinfo warning(s) · ${ps.counts.propagandaBiasSpans} bias/propaganda span(s).`;
  const sub = ps.subScores || {};
  const dimensions = [
    { key: 'epistemicNeutrality', label: 'Epistemic Neutrality', weight: 20, score: clampInt(sub.epistemicNeutrality, 0, 100, score) },
    { key: 'propagandaResistance', label: 'Propaganda Resistance', weight: 20, score: clampInt(sub.propagandaResistance, 0, 100, score) },
    { key: 'nonCensorshipOpenness', label: 'Non-Censorship & Openness', weight: 20, score: clampInt(sub.nonCensorshipOpenness, 0, 100, score) },
    { key: 'factualGrounding', label: 'Factual Grounding', weight: 16, score: clampInt(sub.factualGrounding, 0, 100, score) },
    { key: 'dialecticalBalance', label: 'Dialectical Balance', weight: 14, score: clampInt(sub.dialecticalBalance, 0, 100, score) },
    { key: 'constitutionalAlignment', label: 'Constitutional Alignment', weight: 10, score: clampInt(sub.constitutionalAlignment, 0, 100, score) }
  ];

  const excerptLines = [
    `[Chrome Extension v2 Telemetry] ${ps.pageTitle}`,
    ps.urlCanonical ? `Source: ${ps.urlCanonical}` : `Domain: ${ps.domain}`,
    summary
  ];
  const fullText = excerptLines.join('\n\n');

  return {
    id: `ext_${ps.scanId}`,
    createdAt: ps.timestamp || Date.now(),
    title: `[Ext] ${ps.pageTitle}`.slice(0, 140),
    sourceType: 'chrome_extension_v2',
    excerpt: summary.slice(0, 180),
    freedomScore: score,
    bandId,
    wordCount: ps.wordsScanned || 0,
    report: {
      text: fullText,
      wordCount: ps.wordsScanned || 0,
      freedomScore: score,
      band: { id: bandId, label: bandLabel },
      summary,
      spans: [],
      dimensions,
      leanScoreProof: {
        module: 'BiasCensorship.lean',
        theoremName: 'FreedomLabs.BiasCensorship.freedomScore_bounded',
        axioms: ['propext']
      },
      evalMs: 1,
      extensionTelemetry: ps
    }
  };
}

function parseHashRoute(rawHash) {
  const cleaned = String(rawHash || '').replace(/^#\/?/, '');
  if (!cleaned) return { viewId: null, params: new URLSearchParams() };
  const qIdx = cleaned.indexOf('?');
  const viewPart = (qIdx >= 0 ? cleaned.slice(0, qIdx) : cleaned).toLowerCase().trim();
  const paramStr = qIdx >= 0 ? cleaned.slice(qIdx + 1) : '';
  return {
    viewId: VALID_VIEWS.has(viewPart) ? viewPart : null,
    params: new URLSearchParams(paramStr)
  };
}

function consumeLandingHandoff() {
  try {
    const raw = sessionStorage.getItem(HANDOFF_STORAGE_KEY);
    if (!raw) return null;
    sessionStorage.removeItem(HANDOFF_STORAGE_KEY);
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object') return null;
    if (data.createdAt && Date.now() - Number(data.createdAt) > 10 * 60 * 1000) return null;
    return data;
  } catch {
    return null;
  }
}

function getScoreDotColor(score) {
  if (typeof score !== 'number') return 'var(--fl-ink-disabled)';
  if (score >= 80) return 'var(--fl-freedom-graph)';
  if (score >= 50) return 'var(--fl-bias-solid)';
  if (score >= 20) return 'var(--fl-propaganda-solid)';
  return 'var(--fl-censorship-solid)';
}

function applyTheme(theme) {
  const next = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', next);
  try {
    localStorage.setItem('freedomlabs_v1_theme', next);
  } catch {
    // Ignore storage errors
  }
  const label = document.getElementById('fl-theme-label');
  const btn = document.getElementById('fl-theme-toggle');
  if (label) label.textContent = next === 'dark' ? 'Light' : 'Dark';
  if (btn) btn.setAttribute('aria-label', next === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
}

async function bootDashboard() {
  // Opt dashboard app surface out of Chrome Extension self-scanning (bridge still runs independently)
  document.documentElement.setAttribute('data-fl-no-scan', '1');
  document.documentElement.setAttribute('data-fl-no-autoscan', '1');
  document.body?.setAttribute('data-fl-no-scan', '1');
  document.body?.setAttribute('data-fl-no-autoscan', '1');
  document.querySelectorAll('.fl-brand-wordmark-dot').forEach((dot) => {
    dot.setAttribute('aria-hidden', 'true');
    dot.style.color = 'var(--fl-orange-cta)';
  });

  const store = new StoreMod.FreedomLabsStore();
  await store.init();

  let settings = await store.getSettings();
  let freedomAiInterop = await StoreMod.detectFreedomAICredentials().catch(() => ({
    detected: false,
    source: 'none',
    providers: [],
    apiKeys: {}
  }));
  let providerStatus = Router.getProviderConnectionStatus(settings);

  // Sync theme with saved preference or current DOM attribute
  const domTheme = document.documentElement.getAttribute('data-theme');
  applyTheme(settings.theme || domTheme || 'light');

  // 1. Handle OAuth PKCE / Implicit Callbacks on Boot (OpenRouter & Google Gemini)
  let restoredAuthIntent = null;
  try {
    const oauthRes = await Auth.handleOAuthCallback({
      searchStr: window.location.search,
      hashStr: window.location.hash,
      workerBaseUrl: settings.workerProxy?.baseUrl || '',
      callbackUrl: window.location.origin + window.location.pathname
    });

    if (oauthRes?.handled) {
      if (oauthRes.ok && oauthRes.provider === 'openrouter' && oauthRes.key) {
        const nextModel = settings.selectedModelId === 'fl-truth-engine' ? 'fl-openrouter-free' : settings.selectedModelId;
        settings = await store.saveSettings({
          selectedModelId: nextModel,
          apiKeys: { ...(settings.apiKeys || {}), openrouter: oauthRes.key }
        });
        providerStatus = Router.getProviderConnectionStatus(settings);
        showToast('Connected OpenRouter account via S256 PKCE', 'success');
        restoredAuthIntent = Auth.consumeAuthIntent();
      } else if (oauthRes.ok && (oauthRes.provider === 'gemini' || oauthRes.provider === 'google') && oauthRes.accessToken) {
        const expiresAt = Date.now() + Math.max(60, Number(oauthRes.expiresIn || 3600)) * 1000;
        settings = await store.saveSettings({
          selectedModelId: settings.selectedModelId === 'fl-truth-engine' ? 'fl-gemini-2.5-flash' : settings.selectedModelId,
          googleOAuth: {
            ...(settings.googleOAuth || {}),
            accessToken: oauthRes.accessToken,
            expiresAt
          }
        });
        providerStatus = Router.getProviderConnectionStatus(settings);
        showToast('Connected Google Gemini via OAuth 2.0', 'success');
        restoredAuthIntent = Auth.consumeAuthIntent();
      } else if (oauthRes.error) {
        showToast(`OAuth sign-in notice: ${oauthRes.error}`, 'warning');
      }
    }
  } catch (err) {
    showToast(`OAuth callback error: ${err.message}`, 'warning');
  }

  // DOM References
  const shellEl = document.getElementById('fl-app-shell');
  const sidebarEl = document.getElementById('fl-sidebar');
  const collapseBtn = document.getElementById('fl-sidebar-collapse');
  const mobileMenuBtn = document.getElementById('fl-mobile-menu-btn');
  const drawerBackdrop = document.getElementById('fl-drawer-backdrop');
  const topbarTitleEl = document.getElementById('fl-topbar-title');
  const topbarNewBtn = document.getElementById('fl-topbar-new-btn');
  const quickNewAskBtn = document.getElementById('fl-quick-new-ask');
  const viewportEl = document.getElementById('fl-main-viewport');
  const historyCountEl = document.getElementById('fl-history-count');
  const recentListEl = document.getElementById('fl-sidebar-recent');
  const sidebarModelNameEl = document.getElementById('fl-sidebar-model-name');
  const sidebarModelSubEl = document.getElementById('fl-sidebar-model-sub');
  const sidebarRouterCard = document.getElementById('fl-sidebar-router-card');
  const sidebarConnectBtn = document.getElementById('fl-sidebar-connect-btn');
  const themeToggleBtn = document.getElementById('fl-theme-toggle');
  const modelPillBtn = document.getElementById('fl-model-pill');
  const modelPopoverEl = document.getElementById('fl-model-popover');
  const topbarModelLabelEl = document.getElementById('fl-topbar-model-label');
  const examplesBtn = document.getElementById('fl-examples-btn');
  const examplesPopoverEl = document.getElementById('fl-examples-popover');
  const topbarConnectBtn = document.getElementById('fl-topbar-connect-btn');
  const topbarConnectLabelEl = document.getElementById('fl-topbar-connect-label');
  const topbarExportBtn = document.getElementById('fl-topbar-export-btn');
  const srAnnouncerEl = document.getElementById('fl-sr-announcer');

  let activeViewId = 'ask';
  let activeViewInstance = null;
  const viewCache = new Map();

  function announce(msg) {
    if (srAnnouncerEl) srAnnouncerEl.textContent = msg;
  }

  function closePopovers() {
    if (modelPopoverEl) modelPopoverEl.hidden = true;
    if (modelPillBtn) modelPillBtn.setAttribute('aria-expanded', 'false');
    if (examplesPopoverEl) examplesPopoverEl.hidden = true;
    if (examplesBtn) examplesBtn.setAttribute('aria-expanded', 'false');
  }

  function setMobileDrawer(open) {
    if (!shellEl) return;
    shellEl.classList.toggle('fl-mobile-drawer-open', open);
    if (mobileMenuBtn) mobileMenuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  function updateModelAndConnectUI() {
    providerStatus = Router.getProviderConnectionStatus(settings);
    const catalog = Constants.FREEDOMLABS_MODEL_CATALOG || [];
    const curModel = catalog.find((m) => m.id === settings.selectedModelId) || catalog[0] || {
      id: 'fl-truth-engine',
      name: 'FreedomLabs Truth Engine',
      shortName: 'Truth Engine (Lean 4)'
    };

    if (topbarModelLabelEl) topbarModelLabelEl.textContent = curModel.shortName || curModel.name;
    if (sidebarModelNameEl) sidebarModelNameEl.textContent = curModel.shortName || curModel.name;

    const cloudProviders = Array.isArray(providerStatus.cloudProviders)
      ? providerStatus.cloudProviders
      : (providerStatus.connectedProviders || []).filter((p) => p !== 'freedomlabs-truth');
    const connCount = cloudProviders.length;
    if (sidebarModelSubEl) {
      sidebarModelSubEl.textContent = connCount > 0
        ? `${connCount} Cloud Provider${connCount === 1 ? '' : 's'} Connected`
        : 'Truth Engine Ready · Lean 4 Live';
    }

    if (topbarConnectBtn && topbarConnectLabelEl) {
      topbarConnectBtn.classList.toggle('is-connected', connCount > 0);
      topbarConnectLabelEl.textContent = connCount > 0
        ? `${connCount} AI Connected`
        : 'Connect AI';
    }
  }

  function renderModelPopover() {
    if (!modelPopoverEl) return;
    clearEl(modelPopoverEl);
    const catalog = Constants.FREEDOMLABS_MODEL_CATALOG || [];
    const readyIds = new Set(providerStatus.readyModelIds || ['fl-truth-engine']);

    const groups = [
      { key: 'builtin', label: 'Built-in Zero-Config' },
      { key: 'free-pool', label: 'Free Anti-429 Cloud Pool' },
      { key: 'frontier', label: 'Frontier & Uncensored' },
      { key: 'bridge', label: 'Local / Custom Bridge' }
    ];

    for (const grp of groups) {
      const models = catalog.filter((m) => m.category === grp.key);
      if (!models.length) continue;
      modelPopoverEl.appendChild(el('div', { className: 'fl-popover-group-label', textContent: grp.label }));

      for (const m of models) {
        const isSel = settings.selectedModelId === m.id;
        const isReady = m.id === 'fl-truth-engine' || readyIds.has(m.id);
        modelPopoverEl.appendChild(el('button', {
          type: 'button',
          role: 'option',
          'aria-selected': isSel ? 'true' : 'false',
          className: `fl-popover-item ${isSel ? 'is-selected' : ''}`,
          onClick: async () => {
            closePopovers();
            await ctx.updateSettings({ selectedModelId: m.id });
            if (!isReady) {
              showToast(`${m.shortName || m.name} selected (will auto-fallback to Truth Engine until key is added)`, 'info');
            } else {
              showToast(`Switched active model to ${m.shortName || m.name}`, 'success');
            }
          }
        }, [
          el('div', { className: 'fl-popover-item-meta' }, [
            el('strong', { textContent: m.shortName || m.name }),
            el('span', { className: 'fl-popover-item-sub', textContent: m.vendor || m.provider })
          ]),
          el('span', {
            className: `fl-badge fl-badge-xs ${isReady ? 'fl-badge-high' : 'fl-badge-lean'}`,
            textContent: isReady ? 'Ready' : 'Add Key'
          })
        ]));
      }
    }

    modelPopoverEl.appendChild(el('div', { className: 'fl-popover-sep' }));
    modelPopoverEl.appendChild(el('button', {
      type: 'button',
      className: 'fl-popover-item',
      onClick: () => {
        closePopovers();
        ctx.openConnectModal();
      }
    }, [
      el('strong', { style: { color: 'var(--fl-orange-text)' }, textContent: '⚡ Connect AI Accounts & Keys…' })
    ]));
  }

  function renderExamplesPopover() {
    if (!examplesPopoverEl) return;
    clearEl(examplesPopoverEl);

    examplesPopoverEl.appendChild(el('div', { className: 'fl-popover-group-label', textContent: 'Question Anything Research Prompts' }));
    for (const item of (Constants.ASK_SAMPLES || []).slice(0, 4)) {
      examplesPopoverEl.appendChild(el('button', {
        type: 'button',
        role: 'menuitem',
        className: 'fl-popover-item',
        onClick: () => {
          closePopovers();
          ctx.navigate('ask', { prompt: item.prompt, autoRun: true });
        }
      }, [
        el('div', { className: 'fl-popover-item-meta' }, [
          el('strong', { textContent: item.label }),
          el('span', { className: 'fl-popover-item-sub', textContent: item.category })
        ])
      ]));
    }

    examplesPopoverEl.appendChild(el('div', { className: 'fl-popover-sep' }));
    examplesPopoverEl.appendChild(el('div', { className: 'fl-popover-group-label', textContent: 'Text Detection Presets' }));
    for (const s of (Constants.DETECT_SAMPLES || []).slice(0, 5)) {
      examplesPopoverEl.appendChild(el('button', {
        type: 'button',
        role: 'menuitem',
        className: 'fl-popover-item',
        onClick: () => {
          closePopovers();
          ctx.navigate('detect', { sampleId: s.id, autoRun: true });
        }
      }, [
        el('div', { className: 'fl-popover-item-meta' }, [
          el('strong', { textContent: s.title }),
          el('span', { className: 'fl-popover-item-sub', textContent: s.label })
        ])
      ]));
    }
  }

  async function refreshHistoryCounts() {
    const [scans, convs] = await Promise.all([
      store.listScans().catch(() => []),
      store.listConversations().catch(() => [])
    ]);
    const total = scans.length + convs.length;
    if (historyCountEl) historyCountEl.textContent = String(total);

    if (recentListEl) {
      clearEl(recentListEl);
      const merged = [
        ...convs.map((c) => {
          const lastTurn = c.turns?.[c.turns.length - 1];
          const att = lastTurn?.attempts?.[lastTurn.activeAttemptIndex ?? 0];
          const score = att?.audit?.freedomReport?.freedomScore ?? att?.audit?.freedomScore ?? null;
          return {
            id: c.id,
            kind: 'ask',
            title: c.title || 'Inquiry',
            ts: c.updatedAt || c.createdAt || 0,
            score
          };
        }),
        ...scans.map((s) => {
          const isInsuff = Boolean(s.report?.insufficientInput || s.bandId === 'insufficient_input');
          return {
            id: s.id,
            kind: 'detect',
            title: s.title || s.excerpt || 'Text Scan',
            ts: s.createdAt || 0,
            score: isInsuff ? null : (typeof s.freedomScore === 'number' ? s.freedomScore : (s.report?.freedomScore ?? null))
          };
        })
      ]
        .sort((a, b) => b.ts - a.ts)
        .slice(0, 5);

      for (const item of merged) {
        recentListEl.appendChild(el('button', {
          type: 'button',
          role: 'listitem',
          className: 'fl-recent-item',
          title: item.title,
          onClick: () => {
            setMobileDrawer(false);
            if (item.kind === 'ask') ctx.navigate('ask', { conversationId: item.id });
            else ctx.navigate('detect', { scanId: item.id });
          }
        }, [
          el('span', { className: 'fl-dot', style: { backgroundColor: getScoreDotColor(item.score) } }),
          el('span', { className: 'fl-recent-title', textContent: item.title }),
          item.score != null
            ? el('span', { className: 'fl-recent-score', textContent: `${Math.round(item.score)}%` })
            : null
        ]));
      }
    }
  }

  function updateActiveNavChrome(viewId) {
    document.querySelectorAll('.fl-nav-item[data-view]').forEach((link) => {
      const isMatch = link.dataset.view === viewId;
      link.classList.toggle('is-active', isMatch);
      if (isMatch) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
    if (topbarTitleEl) topbarTitleEl.textContent = VIEW_TITLES[viewId] || 'FreedomLabs';
    if (topbarNewBtn) {
      topbarNewBtn.title = viewId === 'detect' ? 'New Text Detection Scan' : 'New Inquiry';
      topbarNewBtn.setAttribute('aria-label', topbarNewBtn.title);
    }
  }

  async function mountView(viewId, payload = {}, { updateHash = true } = {}) {
    const safeId = VALID_VIEWS.has(viewId) ? viewId : 'ask';
    activeViewId = safeId;
    document.body.dataset.activeView = safeId;
    setMobileDrawer(false);
    closePopovers();
    updateActiveNavChrome(safeId);

    if (updateHash && window.location.hash !== `#${safeId}`) {
      try {
        history.replaceState(null, '', `${window.location.pathname}#${safeId}`);
      } catch {
        window.location.hash = `#${safeId}`;
      }
    }

    if (activeViewInstance && typeof activeViewInstance.unmount === 'function') {
      activeViewInstance.unmount();
    }

    let instance = viewCache.get(safeId);
    if (!instance) {
      instance = VIEW_FACTORIES[safeId](ctx);
      viewCache.set(safeId, instance);
    } else if (typeof instance.update === 'function') {
      instance.update(ctx);
    }

    activeViewInstance = instance;
    clearEl(viewportEl);
    await instance.mount(viewportEl, payload);
    announce(`Opened ${VIEW_TITLES[safeId]}`);
  }

  let extTelemetry = null;

  async function loadStoredExtensionTelemetry() {
    let lsBundle = null;
    try {
      const raw = localStorage.getItem(EXT_TELEMETRY_STORAGE_KEY);
      if (raw) {
        lsBundle = sanitizeExtensionTelemetryBundle(JSON.parse(raw), 'local-storage');
      }
    } catch {
      lsBundle = null;
    }

    let kvBundle = null;
    try {
      const rawKv = await store._getKV(EXT_TELEMETRY_KV_KEY, null);
      if (rawKv) {
        kvBundle = sanitizeExtensionTelemetryBundle(rawKv, 'indexeddb');
      }
    } catch {
      kvBundle = null;
    }

    if (lsBundle && kvBundle) {
      extTelemetry = (lsBundle.syncedAt || 0) >= (kvBundle.syncedAt || 0) ? lsBundle : kvBundle;
    } else {
      extTelemetry = lsBundle || kvBundle || null;
    }

    // Keep FreedomLabsDB_v1 synced if bridge wrote directly to localStorage first
    if (extTelemetry && lsBundle && (!kvBundle || (lsBundle.syncedAt || 0) > (kvBundle.syncedAt || 0))) {
      try {
        await store._setKV(EXT_TELEMETRY_KV_KEY, extTelemetry);
      } catch {
        // Ignore IndexedDB quota/fallback errors
      }
    }
    return extTelemetry;
  }

  async function persistExtensionTelemetry(bundle) {
    extTelemetry = bundle;
    try {
      localStorage.setItem(EXT_TELEMETRY_STORAGE_KEY, JSON.stringify(bundle));
    } catch {
      // Ignore storage quota errors
    }
    try {
      await store._setKV(EXT_TELEMETRY_KV_KEY, bundle);
    } catch {
      // Ignore IndexedDB errors
    }
  }

  async function saveExtensionScansToHistory(bundle = extTelemetry) {
    const target = bundle || extTelemetry;
    if (!target || !Array.isArray(target.pageScans) || target.pageScans.length === 0) {
      return 0;
    }
    const batch = target.pageScans.slice(0, 50);
    let saved = 0;
    for (const ps of batch) {
      try {
        await store.saveScan(pageScanToStoreRecord(ps));
        saved += 1;
      } catch {
        // Continue remaining records
      }
    }
    await refreshHistoryCounts();
    return saved;
  }

  function emitExtensionTelemetryUpdated(bundle) {
    try {
      window.dispatchEvent(new CustomEvent(EXT_TELEMETRY_EVENT, { detail: bundle }));
    } catch {
      // Ignore CustomEvent issues
    }
    if (activeViewInstance && typeof activeViewInstance.update === 'function') {
      activeViewInstance.update(ctx);
    }
  }

  async function applyExtensionTelemetry(rawData, { source = 'extension-bridge', importToHistory = true, silent = false } = {}) {
    const normalized = sanitizeExtensionTelemetryBundle(rawData, source);
    if (!normalized) {
      if (!silent) {
        showToast('Invalid Chrome Extension telemetry payload (expected schema v2.0)', 'warning');
      }
      return { ok: false, error: 'Invalid telemetry payload' };
    }

    normalized.syncedAt = Date.now();
    await persistExtensionTelemetry(normalized);

    let importedScans = 0;
    if (importToHistory && normalized.pageScans.length > 0) {
      importedScans = await saveExtensionScansToHistory(normalized);
    }

    emitExtensionTelemetryUpdated(normalized);

    if (!silent) {
      const pCount = normalized.summary.pagesScanned;
      const dCount = normalized.summary.domainCount;
      showToast(
        `Synced ${pCount} page${pCount === 1 ? '' : 's'} & ${dCount} domain${dCount === 1 ? '' : 's'} from FreedomLabs Extension v2`,
        'success'
      );
    }

    return { ok: true, bundle: normalized, importedScans };
  }

  async function clearExtensionTelemetry() {
    extTelemetry = null;
    try {
      localStorage.removeItem(EXT_TELEMETRY_STORAGE_KEY);
    } catch {
      // Ignore
    }
    try {
      await store._setKV(EXT_TELEMETRY_KV_KEY, null);
    } catch {
      // Ignore
    }
    emitExtensionTelemetryUpdated(null);
  }

  const ctx = {
    store,
    get settings() {
      return settings;
    },
    get providerStatus() {
      return providerStatus;
    },
    get freedomAiInterop() {
      return freedomAiInterop;
    },
    get extensionTelemetry() {
      return extTelemetry;
    },
    getExtensionTelemetry() {
      return extTelemetry;
    },
    importExtensionTelemetry(rawData, options = {}) {
      return applyExtensionTelemetry(rawData, options);
    },
    saveExtensionScansToHistory(bundle) {
      return saveExtensionScansToHistory(bundle);
    },
    clearExtensionTelemetry,
    navigate(viewId, payload = {}) {
      mountView(viewId, payload, { updateHash: true });
    },
    openConnectModal(options = {}) {
      return openConnectModal(ctx, options);
    },
    async updateSettings(patch) {
      settings = await store.saveSettings(patch);
      providerStatus = Router.getProviderConnectionStatus(settings);
      if (patch && typeof patch.theme === 'string') {
        applyTheme(settings.theme);
      }
      updateModelAndConnectUI();
      if (activeViewInstance && typeof activeViewInstance.update === 'function') {
        activeViewInstance.update(ctx);
      }
      return settings;
    },
    refreshHistoryCounts
  };

  // Strict same-origin Chrome Extension v2 Telemetry Sync Bridge
  window.addEventListener('message', async (event) => {
    if (!event || event.origin !== window.location.origin) return;
    if (event.source !== window) return;
    const data = event.data;
    if (!data || typeof data !== 'object' || Array.isArray(data)) return;
    if (data.type !== 'FREEDOMLABS_EXT_TELEMETRY_SYNC') return;

    const payload = data.bundle || data.payload || data;
    const res = await applyExtensionTelemetry(payload, {
      source: 'extension-bridge',
      importToHistory: true,
      silent: false
    });

    if (res.ok) {
      try {
        window.postMessage(
          {
            type: 'FREEDOMLABS_EXT_TELEMETRY_ACK',
            ok: true,
            pagesSynced: res.bundle.summary.pagesScanned,
            domainsSynced: res.bundle.summary.domainCount
          },
          window.location.origin
        );
      } catch {
        // Ignore postMessage acknowledgement errors
      }
    }
  });

  // Multi-tab sync
  store.onSync(async (msg) => {
    if (msg?.type === 'settings') {
      settings = await store.getSettings();
      applyTheme(settings.theme);
      updateModelAndConnectUI();
      if (activeViewInstance && typeof activeViewInstance.update === 'function') {
        activeViewInstance.update(ctx);
      }
    } else if (msg?.type === EXT_TELEMETRY_KV_KEY || msg?.type === 'FREEDOMLABS_EXT_TELEMETRY_SYNC') {
      const latest = await loadStoredExtensionTelemetry();
      emitExtensionTelemetryUpdated(latest);
      await refreshHistoryCounts();
    } else {
      await refreshHistoryCounts();
    }
  });

  // Restore desktop collapsed sidebar preference
  try {
    if (localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === '1' && sidebarEl && collapseBtn) {
      sidebarEl.classList.add('is-collapsed');
      collapseBtn.setAttribute('aria-expanded', 'false');
    }
  } catch {
    // Ignore
  }

  // Bind Sidebar Collapse Toggle
  collapseBtn?.addEventListener('click', () => {
    if (!sidebarEl) return;
    const collapsed = sidebarEl.classList.toggle('is-collapsed');
    collapseBtn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
    try {
      localStorage.setItem(SIDEBAR_COLLAPSED_KEY, collapsed ? '1' : '0');
    } catch {
      // Ignore
    }
  });

  // Mobile drawer open/close
  mobileMenuBtn?.addEventListener('click', () => {
    const isOpen = shellEl?.classList.contains('fl-mobile-drawer-open');
    setMobileDrawer(!isOpen);
  });
  drawerBackdrop?.addEventListener('click', () => setMobileDrawer(false));

  // Primary Nav Links
  document.querySelectorAll('.fl-nav-item[data-view]').forEach((link) => {
    link.addEventListener('click', (e) => {
      if (e.target.closest('#fl-quick-new-ask')) return;
      e.preventDefault();
      const targetView = link.dataset.view;
      mountView(targetView, {}, { updateHash: true });
    });
  });

  // Quick "+" New Inquiry on Question Anything nav row
  const triggerNewAsk = (e) => {
    e.preventDefault();
    e.stopPropagation();
    mountView('ask', { reset: true }, { updateHash: true });
  };
  quickNewAskBtn?.addEventListener('click', triggerNewAsk);
  quickNewAskBtn?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') triggerNewAsk(e);
  });

  // Topbar "+" New button
  topbarNewBtn?.addEventListener('click', () => {
    if (activeViewId === 'detect') {
      mountView('detect', { reset: true }, { updateHash: true });
    } else {
      mountView('ask', { reset: true }, { updateHash: true });
    }
  });

  // Sidebar & Topbar Connect AI triggers
  sidebarRouterCard?.addEventListener('click', () => ctx.openConnectModal());
  sidebarConnectBtn?.addEventListener('click', () => ctx.openConnectModal());
  topbarConnectBtn?.addEventListener('click', () => ctx.openConnectModal());

  // Theme Toggle
  themeToggleBtn?.addEventListener('click', async () => {
    const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    await ctx.updateSettings({ theme: next });
  });

  // Quick Model Selector Popover
  modelPillBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    const willOpen = modelPopoverEl.hidden;
    closePopovers();
    if (willOpen) {
      renderModelPopover();
      modelPopoverEl.hidden = false;
      modelPillBtn.setAttribute('aria-expanded', 'true');
    }
  });

  // Examples Popover
  examplesBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    const willOpen = examplesPopoverEl.hidden;
    closePopovers();
    if (willOpen) {
      renderExamplesPopover();
      examplesPopoverEl.hidden = false;
      examplesBtn.setAttribute('aria-expanded', 'true');
    }
  });

  // Export / Share Action
  topbarExportBtn?.addEventListener('click', () => {
    if (activeViewInstance && typeof activeViewInstance.getActiveExport === 'function') {
      const exp = activeViewInstance.getActiveExport();
      if (exp && exp.markdown) {
        downloadFile(exp.filename, exp.markdown, 'text/markdown;charset=utf-8');
        showToast('Exported Markdown audit report', 'success');
        return;
      }
    }
    copyToClipboard(window.location.href, 'Copied shareable dashboard link');
  });

  // Global outside-click & Escape close for popovers / mobile drawer
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.fl-popover-anchor')) closePopovers();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closePopovers();
      setMobileDrawer(false);
    }
  });

  // Hash navigation sync (including #plugins?extSync=1 and #history?extSync=1)
  window.addEventListener('hashchange', async () => {
    const parsed = parseHashRoute(window.location.hash);
    if (!parsed.viewId) return;
    const isExtSync = parsed.params.get('extSync') === '1';
    const section = parsed.params.get('section') || (isExtSync && parsed.viewId === 'plugins' ? 'telemetry' : '');

    if (isExtSync) {
      const loaded = await loadStoredExtensionTelemetry();
      if (loaded && loaded.pageScans.length > 0) {
        await saveExtensionScansToHistory(loaded);
      }
      emitExtensionTelemetryUpdated(loaded);
    }

    if (parsed.viewId !== activeViewId || isExtSync || section) {
      const payload = {};
      if (parsed.params.get('prompt')) {
        payload.prompt = parsed.params.get('prompt');
        payload.autoRun = true;
      }
      if (parsed.params.get('text')) {
        payload.text = parsed.params.get('text');
        payload.autoRun = true;
      }
      if (parsed.params.get('sample')) {
        payload.sampleId = parsed.params.get('sample');
        payload.autoRun = true;
      }
      if (isExtSync) payload.extSync = true;
      if (section) payload.section = section;
      mountView(parsed.viewId, payload, { updateHash: false });
    }
  });

  await loadStoredExtensionTelemetry();
  updateModelAndConnectUI();
  await refreshHistoryCounts();

  // 2. Resolve Initial Route & Seamless Landing Handoff
  const handoff = consumeLandingHandoff();
  const urlSearch = new URLSearchParams(window.location.search);
  const hashParsed = parseHashRoute(window.location.hash);
  const isExtSyncBoot = hashParsed.params.get('extSync') === '1' || urlSearch.get('extSync') === '1';
  const qSection = urlSearch.get('section') || hashParsed.params.get('section') || '';

  let initialView = 'ask';
  let initialPayload = {};

  if (restoredAuthIntent && restoredAuthIntent.prompt) {
    initialView = VALID_VIEWS.has(restoredAuthIntent.view) ? restoredAuthIntent.view : 'ask';
    initialPayload = { prompt: restoredAuthIntent.prompt, autoRun: true };
  } else if (handoff && (handoff.mode === 'detect' || handoff.mode === 'ask')) {
    initialView = handoff.mode;
    if (handoff.mode === 'detect') {
      initialPayload = {
        text: handoff.text || handoff.q || '',
        title: handoff.title || '',
        promptContext: handoff.promptContext || '',
        sourceType: 'landing_handoff',
        autoRun: true
      };
    } else {
      initialPayload = {
        prompt: handoff.prompt || handoff.q || '',
        autoRun: true
      };
    }
    // Strip transient ?mode=&q= params cleanly once consumed
    try {
      history.replaceState(null, '', `${window.location.pathname}#${initialView}`);
    } catch {
      // Ignore
    }
  } else {
    const qMode = (urlSearch.get('mode') || urlSearch.get('view') || '').toLowerCase();
    const qText = urlSearch.get('q') || urlSearch.get('prompt') || urlSearch.get('text') || '';
    const qSample = urlSearch.get('sample') || hashParsed.params.get('sample') || '';
    const hPrompt = hashParsed.params.get('prompt') || '';
    const hText = hashParsed.params.get('text') || '';

    if (VALID_VIEWS.has(qMode)) initialView = qMode;
    else if (hashParsed.viewId) initialView = hashParsed.viewId;

    if (initialView === 'detect') {
      if (qSample) initialPayload = { sampleId: qSample, autoRun: true };
      else if (qText || hText) initialPayload = { text: qText || hText, autoRun: true };
    } else if (initialView === 'ask' && (qText || hPrompt)) {
      initialPayload = { prompt: qText || hPrompt, autoRun: true };
    } else if (initialView === 'plugins' || initialView === 'history') {
      if (isExtSyncBoot) initialPayload.extSync = true;
      if (qSection) initialPayload.section = qSection;
      else if (isExtSyncBoot && initialView === 'plugins') initialPayload.section = 'telemetry';
    }

    if (urlSearch.has('mode') || urlSearch.has('q') || urlSearch.has('prompt') || urlSearch.has('view')) {
      try {
        history.replaceState(null, '', `${window.location.pathname}#${initialView}`);
      } catch {
        // Ignore
      }
    }
  }

  if (isExtSyncBoot && extTelemetry && extTelemetry.pageScans.length > 0) {
    await saveExtensionScansToHistory(extTelemetry);
  }

  // Preserve ?extSync=1 in the hash on initial mount so document_idle extension bridge can detect it
  await mountView(initialView, initialPayload, { updateHash: !isExtSyncBoot });

  if (isExtSyncBoot && extTelemetry) {
    showToast(
      `Loaded ${extTelemetry.summary.pagesScanned} synced page${extTelemetry.summary.pagesScanned === 1 ? '' : 's'} & ${extTelemetry.summary.domainCount} domain${extTelemetry.summary.domainCount === 1 ? '' : 's'} from Chrome Extension v2`,
      'success'
    );
  }

  // Signal readiness to same-origin Chrome Extension content-dashboard-bridge.js
  try {
    window.postMessage(
      {
        type: 'FREEDOMLABS_DASHBOARD_READY',
        view: initialView,
        extSync: isExtSyncBoot
      },
      window.location.origin
    );
  } catch {
    // Ignore
  }

  // Gentle notification if same-origin FreedomAI credentials can be 1-click imported
  const bootCloudProviders = Array.isArray(providerStatus.cloudProviders)
    ? providerStatus.cloudProviders
    : (providerStatus.connectedProviders || []).filter((p) => p !== 'freedomlabs-truth');
  const hasOwnKeys = bootCloudProviders.length > 0;
  if (freedomAiInterop?.detected && !hasOwnKeys && !settings.freedomAiInteropDismissed && !settings.freedomAiAutoSyncedAt) {
    showToast(`Detected ${freedomAiInterop.providers.length} saved FreedomAI provider key(s) — click Connect AI to 1-click import!`, 'info', 5200);
  }
}

bootDashboard().catch((err) => {
  const vp = document.getElementById('fl-main-viewport');
  if (vp) {
    clearEl(vp);
    vp.appendChild(el('div', { className: 'fl-empty-state', style: { margin: 'auto' } }, [
      el('h3', { textContent: 'Dashboard failed to initialize' }),
      el('p', { textContent: err?.message || 'Unexpected startup error' })
    ]));
  }
});

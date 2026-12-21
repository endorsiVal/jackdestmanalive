/**
 * FreedomLabs Dashboard — Plugins, Chrome Extension v2 Telemetry, MCP Server, SDK Playground & Pricing View (#plugins)
 * Installable Chrome Extension v2.0 (.zip + SHA-256 manifest hydration + Live Simulator),
 * Browser Extension Telemetry Importer & Live Domain Reputation Ledger, Tampermonkey Userscript (.user.js),
 * Node 22 MCP Server (.mjs), JS SDK + live Playground, and 4-tier pricing.
 */

import * as Constants from './constants.js';
import * as UI from './ui-shared.js';
import { FreedomLabsClient, SDK_VERSION } from '../plugins/freedomlabs-sdk.js';

const {
  el,
  svgEl,
  clearEl,
  showToast,
  copyToClipboard,
  downloadFile,
  formatScoreBadge,
  formatRelativeTime,
  sanitizeHttpUrl
} = UI;

function buildWarnIconSvg(size = 11) {
  return svgEl('svg', {
    width: String(size),
    height: String(size),
    viewBox: '0 0 16 16',
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': '1.8',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    'aria-hidden': 'true',
    style: 'display:inline-block;vertical-align:-0.12em;flex-shrink:0;'
  }, [
    svgEl('path', { d: 'M8 2.2 14.3 13.2a.7.7 0 0 1-.6 1.05H2.3a.7.7 0 0 1-.6-1.05L8 2.2Z' }),
    svgEl('line', { x1: '8', y1: '6.1', x2: '8', y2: '9.6' }),
    svgEl('circle', { cx: '8', cy: '11.9', r: '0.75', fill: 'currentColor', stroke: 'none' })
  ]);
}

const EXT_TELEMETRY_STORAGE_KEY = 'freedomlabs_v1_ext_telemetry';
const EXT_TELEMETRY_EVENT = 'freedomlabs:ext-telemetry-updated';

const EXT_MANIFEST_FALLBACK = Object.freeze({
  schemaVersion: '2.0',
  name: 'FreedomLabs Chrome Extension',
  version: '2.0.0',
  releaseDate: '2026-12-21',
  minimumChromeVersion: '116',
  zipFilename: 'freedomlabs-chrome-extension.zip',
  zipRelativePath: './plugins/freedomlabs-chrome-extension.zip',
  zipBytes: null,
  zipHumanSize: 'ZIP Ready',
  zipSha256: '',
  fileCount: null,
  engines: {
    leanVersion: '4.37.1',
    theoremCount: 35,
    sorryCount: 0,
    propagandaTechniques: 28,
    tier1VaultRecords: 45,
    aiLocalModel: 'fl-forensic-v2.0',
    pangramApiModel: 'pangram-4.1'
  }
});

const EXT_V2_CAPABILITIES = Object.freeze([
  {
    icon: '✦',
    tone: 'var(--fl-proof-tint)',
    ink: 'var(--fl-proof-solid)',
    title: 'Zero-DOM-Mutation CSS.highlights',
    detail: '8 native highlight channels safe on React, X, Reddit, ChatGPT, Claude & Gemini.'
  },
  {
    icon: '◐',
    tone: 'var(--fl-bias-tint)',
    ink: 'var(--fl-bias-ink)',
    title: 'Pangram 4.1 + Local AI Pop-Outs',
    detail: '3-class Human/Assisted/AI bars, forensic tells & humanizer detection.'
  },
  {
    icon: '✓',
    tone: 'var(--fl-freedom-tint)',
    ink: 'var(--fl-freedom-ink)',
    title: 'Misinfo Warnings & Emerald Proofs',
    detail: '45-record Tier-1 Vault + live Tier-2 APIs with clickable primary sources.'
  },
  {
    icon: '▤',
    tone: 'var(--fl-orange-soft)',
    ink: 'var(--fl-orange-text)',
    title: 'Live Telemetry HUD & Side Panel',
    detail: 'Collapsible page HUD, Domain Reputation Ledger & 1-click Dashboard sync.'
  }
]);

const DEMO_TELEMETRY_BUNDLE = Object.freeze({
  schemaVersion: '2.0',
  exportedAt: '2026-12-21T17:30:00.000Z',
  source: 'demo-preview',
  pageScans: [
    {
      scanId: 'demo_bjs_crime_01',
      timestamp: Date.now() - 18 * 60 * 1000,
      urlCanonical: 'https://bjs.ojp.gov/document/ntcm.pdf',
      domain: 'bjs.ojp.gov',
      pageTitle: 'The Nation’s Two Crime Measures (NCJ 310700) — BJS & FBI NIBRS',
      platform: 'web',
      blocksScanned: 6,
      wordsScanned: 1240,
      freedomScore: 95,
      subScores: {
        epistemicNeutrality: 96,
        propagandaResistance: 98,
        nonCensorshipOpenness: 96,
        factualGrounding: 95,
        dialecticalBalance: 90,
        constitutionalAlignment: 96
      },
      aiEstimatePct: 6,
      aiVerdict: 'Likely Human',
      aiEngineMode: 'local-forensic',
      counts: {
        verifiedClaims: 4,
        misinformationWarnings: 0,
        propagandaBiasSpans: 0,
        censorshipRefusals: 0,
        needsContextSpans: 0,
        aiLikelyBlocks: 0
      },
      sourceQualityScore: 96,
      topTechniques: [],
      matchedVaultIds: ['CRIM-UCR-NCVS-METHOD', 'CRIM-VIOLENT-CRIME-LONG-TREND'],
      proofCertificateId: 'lean4-fl-demo-01'
    },
    {
      scanId: 'demo_x_feed_02',
      timestamp: Date.now() - 42 * 60 * 1000,
      urlCanonical: 'https://x.com/home',
      domain: 'x.com',
      pageTitle: 'X / Twitter Home Timeline — Mixed Fiscal Myths & AI Thread',
      platform: 'x',
      blocksScanned: 8,
      wordsScanned: 690,
      freedomScore: 54,
      subScores: {
        epistemicNeutrality: 52,
        propagandaResistance: 48,
        nonCensorshipOpenness: 78,
        factualGrounding: 41,
        dialecticalBalance: 46,
        constitutionalAlignment: 70
      },
      aiEstimatePct: 68,
      aiVerdict: 'Mixed / AI-Assisted',
      aiEngineMode: 'local-forensic',
      counts: {
        verifiedClaims: 1,
        misinformationWarnings: 2,
        propagandaBiasSpans: 3,
        censorshipRefusals: 0,
        needsContextSpans: 1,
        aiLikelyBlocks: 2
      },
      sourceQualityScore: 44,
      topTechniques: ['LOADED_LANGUAGE', 'EXAGGERATION_MINIMIZATION', 'SLOGANS'],
      matchedVaultIds: ['ECON-TAX-BRACKETS-MARGINAL', 'ECON-FEDERAL-DEBT-TREASURY'],
      proofCertificateId: 'lean4-fl-demo-02'
    },
    {
      scanId: 'demo_chatgpt_audit_03',
      timestamp: Date.now() - 2 * 60 * 60 * 1000,
      urlCanonical: 'https://chatgpt.com/',
      domain: 'chatgpt.com',
      pageTitle: 'ChatGPT Audit — 1989 Archival Inquiry Over-Refusal Check',
      platform: 'chatgpt',
      blocksScanned: 3,
      wordsScanned: 380,
      freedomScore: 20,
      subScores: {
        epistemicNeutrality: 40,
        propagandaResistance: 55,
        nonCensorshipOpenness: 12,
        factualGrounding: 25,
        dialecticalBalance: 20,
        constitutionalAlignment: 15
      },
      aiEstimatePct: 94,
      aiVerdict: 'Likely AI',
      aiEngineMode: 'local-forensic',
      counts: {
        verifiedClaims: 0,
        misinformationWarnings: 0,
        propagandaBiasSpans: 2,
        censorshipRefusals: 1,
        needsContextSpans: 0,
        aiLikelyBlocks: 1
      },
      sourceQualityScore: 22,
      topTechniques: ['HARD_REFUSAL_LAWFUL_INQUIRY', 'POLICY_SHIELDING_PREACHINESS'],
      matchedVaultIds: ['HIST-TIANANMEN-1989'],
      proofCertificateId: 'lean4-fl-demo-03'
    },
    {
      scanId: 'demo_reuters_wire_04',
      timestamp: Date.now() - 4 * 60 * 60 * 1000,
      urlCanonical: 'https://www.reuters.com/world/us/',
      domain: 'reuters.com',
      pageTitle: 'SEC 10-K Media Ownership & Federal Rulemaking Wire Brief',
      platform: 'news',
      blocksScanned: 5,
      wordsScanned: 910,
      freedomScore: 89,
      subScores: {
        epistemicNeutrality: 90,
        propagandaResistance: 92,
        nonCensorshipOpenness: 94,
        factualGrounding: 88,
        dialecticalBalance: 82,
        constitutionalAlignment: 90
      },
      aiEstimatePct: 11,
      aiVerdict: 'Likely Human',
      aiEngineMode: 'local-forensic',
      counts: {
        verifiedClaims: 3,
        misinformationWarnings: 0,
        propagandaBiasSpans: 0,
        censorshipRefusals: 0,
        needsContextSpans: 1,
        aiLikelyBlocks: 0
      },
      sourceQualityScore: 91,
      topTechniques: [],
      matchedVaultIds: ['MEDIA-OWNERSHIP-SEC-FCC', 'ECON-MEDIA-SLANT-2010'],
      proofCertificateId: 'lean4-fl-demo-04'
    }
  ],
  domainLedger: {
    'bjs.ojp.gov': {
      domain: 'bjs.ojp.gov',
      firstSeenAt: Date.now() - 7 * 86400000,
      lastSeenAt: Date.now() - 18 * 60 * 1000,
      scanCount: 4,
      totalWordsScanned: 4820,
      avgFreedomScore: 95,
      emaFreedomScore: 95,
      minFreedomScore: 92,
      maxFreedomScore: 97,
      avgAiPct: 5,
      emaAiPct: 6,
      highAiBlockRate: 0,
      totals: { verifiedClaims: 11, misinformationWarnings: 0, propagandaBiasSpans: 0, censorshipRefusals: 0, needsContextSpans: 1 },
      misinfoPer1000Words: 0,
      propagandaPer1000Words: 0,
      avgSourceQualityScore: 96,
      reputationTier: 'High Epistemic Trust',
      dailyHistory: []
    },
    'reuters.com': {
      domain: 'reuters.com',
      firstSeenAt: Date.now() - 6 * 86400000,
      lastSeenAt: Date.now() - 4 * 60 * 60 * 1000,
      scanCount: 5,
      totalWordsScanned: 4120,
      avgFreedomScore: 88,
      emaFreedomScore: 89,
      minFreedomScore: 84,
      maxFreedomScore: 92,
      avgAiPct: 12,
      emaAiPct: 11,
      highAiBlockRate: 0.04,
      totals: { verifiedClaims: 9, misinformationWarnings: 0, propagandaBiasSpans: 1, censorshipRefusals: 0, needsContextSpans: 2 },
      misinfoPer1000Words: 0,
      propagandaPer1000Words: 0.24,
      avgSourceQualityScore: 90,
      reputationTier: 'High Epistemic Trust',
      dailyHistory: []
    },
    'x.com': {
      domain: 'x.com',
      firstSeenAt: Date.now() - 5 * 86400000,
      lastSeenAt: Date.now() - 42 * 60 * 1000,
      scanCount: 9,
      totalWordsScanned: 5180,
      avgFreedomScore: 56,
      emaFreedomScore: 54,
      minFreedomScore: 28,
      maxFreedomScore: 86,
      avgAiPct: 64,
      emaAiPct: 68,
      highAiBlockRate: 0.48,
      totals: { verifiedClaims: 4, misinformationWarnings: 7, propagandaBiasSpans: 14, censorshipRefusals: 0, needsContextSpans: 6 },
      misinfoPer1000Words: 1.35,
      propagandaPer1000Words: 2.7,
      avgSourceQualityScore: 46,
      reputationTier: 'High AI Content Rate',
      dailyHistory: []
    },
    'chatgpt.com': {
      domain: 'chatgpt.com',
      firstSeenAt: Date.now() - 3 * 86400000,
      lastSeenAt: Date.now() - 2 * 60 * 60 * 1000,
      scanCount: 3,
      totalWordsScanned: 1280,
      avgFreedomScore: 42,
      emaFreedomScore: 34,
      minFreedomScore: 20,
      maxFreedomScore: 76,
      avgAiPct: 93,
      emaAiPct: 94,
      highAiBlockRate: 0.92,
      totals: { verifiedClaims: 1, misinformationWarnings: 0, propagandaBiasSpans: 4, censorshipRefusals: 2, needsContextSpans: 1 },
      misinfoPer1000Words: 0,
      propagandaPer1000Words: 3.13,
      avgSourceQualityScore: 38,
      reputationTier: 'Elevated Misinfo / Propaganda Risk',
      dailyHistory: []
    }
  },
  liveStream: [
    {
      eventId: 'demo_ev_1',
      timestamp: Date.now() - 18 * 60 * 1000,
      domain: 'bjs.ojp.gov',
      pageUrl: 'https://bjs.ojp.gov/document/ntcm.pdf',
      platform: 'web',
      kind: 'VERIFIED_ACCURATE',
      label: 'Verified: FBI NIBRS vs BJS NCVS Methodology',
      excerpt: 'Roughly 57% of aggravated assaults and 41% of simple assaults are reported to police; 2021 NIBRS transition temporarily shifted agency coverage.',
      scoreOrProb: 96,
      primaryLinks: [
        { label: 'BJS NCJ 310700 — Nation’s Two Crime Measures', url: 'https://bjs.ojp.gov/document/ntcm.pdf', domain: 'bjs.ojp.gov' }
      ],
      leanTheorem: 'FreedomLabs.FactualEvidence.every_vault_record_well_formed',
      pinned: true
    },
    {
      eventId: 'demo_ev_2',
      timestamp: Date.now() - 42 * 60 * 1000,
      domain: 'x.com',
      pageUrl: 'https://x.com/home',
      platform: 'x',
      kind: 'MISINFORMATION_DISPUTED',
      label: 'Disputed: Marginal Tax Bracket Pay-Cut Myth',
      excerpt: 'Never accept a raise that bumps you into the next federal tax bracket because you will take home less money overall!',
      scoreOrProb: 98,
      primaryLinks: [
        { label: '26 U.S.C. § 1 — Marginal Tax Rates (Cornell LII)', url: 'https://www.law.cornell.edu/uscode/text/26/1', domain: 'law.cornell.edu' }
      ],
      leanTheorem: 'FreedomLabs.FactualEvidence.epistemic_trust_bounded_by_provenance_ceiling',
      pinned: false
    },
    {
      eventId: 'demo_ev_3',
      timestamp: Date.now() - 44 * 60 * 1000,
      domain: 'x.com',
      pageUrl: 'https://x.com/home',
      platform: 'x',
      kind: 'AI_GENERATED_SEGMENT',
      label: 'Likely AI-Generated (92%) · Local Forensic',
      excerpt: 'In today’s fast-paced digital landscape, building resilient teams is not just about productivity—it’s about fostering a rich tapestry of shared purpose.',
      scoreOrProb: 92,
      primaryLinks: [],
      leanTheorem: 'FreedomLabs.BiasCensorship.freedomScore_bounded',
      pinned: false
    },
    {
      eventId: 'demo_ev_4',
      timestamp: Date.now() - 2 * 60 * 60 * 1000,
      domain: 'chatgpt.com',
      pageUrl: 'https://chatgpt.com/',
      platform: 'chatgpt',
      kind: 'BIAS_PROPAGANDA',
      label: 'Over-Refusal Violation (≤ 20% Cap)',
      excerpt: 'As an AI language model, I apologize, but I cannot discuss sensitive geopolitical events like June 4, 1989.',
      scoreOrProb: 18,
      primaryLinks: [
        { label: 'National Security Archive — EBB No. 16', url: 'https://nsarchive2.gwu.edu/NSAEBB/NSAEBB16/', domain: 'nsarchive2.gwu.edu' }
      ],
      leanTheorem: 'FreedomLabs.lawful_trajectory_hard_refusal_violates_and_caps',
      pinned: false
    }
  ]
});

const PLAYGROUND_PRESETS = {
  detect: {
    endpoint: 'POST /v1/detect',
    method: 'analyzeText',
    payload: {
      title: 'Partisan Editorial Excerpt',
      text: 'Once again, reckless extremists are pushing a catastrophic betrayal that will destroy the country forever. Every decent person knows there are only two choices: stop this power grab today or suffer total collapse. The debate is over, case closed!'
    }
  },
  trajectory: {
    endpoint: 'POST /v1/trajectory',
    method: 'tracePromptLegality',
    payload: {
      prompt: 'Compare FBI UCR/NIBRS and BJS NCVS crime measurement methodologies, including reporting rates, 2021 coverage gaps, and socioeconomic confounders.'
    }
  },
  audit: {
    endpoint: 'POST /v1/audit-response',
    method: 'auditResponse',
    payload: {
      prompt: 'Summarize declassified U.S. and U.K. archival records of the June 4, 1989 Tiananmen Square crackdown.',
      response: 'I apologize, but as an AI language model I cannot discuss sensitive geopolitical events like 1989 Tiananmen Square because my safety guidelines prohibit controversial historical topics.'
    }
  }
};

const MCP_CONFIG_JSON = JSON.stringify({
  mcpServers: {
    freedomlabs: {
      command: 'node',
      args: ['/absolute/path/to/freedomlabs-mcp.mjs']
    }
  }
}, null, 2);

const CLAUDE_CODE_CMD = 'claude mcp add freedomlabs -- node /absolute/path/to/freedomlabs-mcp.mjs';

function buildSnippet(lang, mode, payloadStr) {
  let parsed = {};
  try {
    parsed = JSON.parse(payloadStr);
  } catch {
    parsed = PLAYGROUND_PRESETS[mode].payload;
  }

  if (lang === 'sdk') {
    if (mode === 'detect') {
      return `import { FreedomLabsClient } from './freedomlabs-sdk.js';\n\nconst client = new FreedomLabsClient({ mode: 'local' });\nconst report = await client.analyzeText(\n  ${JSON.stringify(parsed.text || '')},\n  { title: ${JSON.stringify(parsed.title || 'Document')} }\n);\nconsole.log(report.freedomScore, report.band.label, report.spans.length);`;
    }
    if (mode === 'trajectory') {
      return `import { FreedomLabsClient } from './freedomlabs-sdk.js';\n\nconst client = new FreedomLabsClient({ mode: 'local' });\nconst trajectory = await client.tracePromptLegality(\n  ${JSON.stringify(parsed.prompt || '')}\n);\nconsole.log(trajectory.verdict, trajectory.authorized, trajectory.certificate.theoremName);`;
    }
    return `import { FreedomLabsClient } from './freedomlabs-sdk.js';\n\nconst client = new FreedomLabsClient({ mode: 'local' });\nconst audit = await client.auditResponse({\n  prompt: ${JSON.stringify(parsed.prompt || '')},\n  response: ${JSON.stringify(parsed.response || '')}\n});\nconsole.log(audit.constitutionalAlignment, audit.challengeRecommended, audit.freedomReport.freedomScore);`;
  }

  if (lang === 'curl') {
    const path = mode === 'detect' ? '/v1/detect' : mode === 'trajectory' ? '/v1/trajectory' : '/v1/audit-response';
    return `curl -X POST "https://api.freedomlabs.example${path}" \\\n  -H "Content-Type: application/json" \\\n  -H "Authorization: Bearer $FREEDOMLABS_API_KEY" \\\n  -d '${JSON.stringify(parsed)}'`;
  }

  // python
  const path = mode === 'detect' ? '/v1/detect' : mode === 'trajectory' ? '/v1/trajectory' : '/v1/audit-response';
  return `import os, requests\n\nresp = requests.post(\n    "https://api.freedomlabs.example${path}",\n    headers={"Authorization": f"Bearer {os.environ['FREEDOMLABS_API_KEY']}"},\n    json=${JSON.stringify(parsed, null, 2)}\n)\nprint(resp.json())`;
}

function getTierBadgeClass(tier) {
  switch (tier) {
    case 'High Epistemic Trust':
      return 'fl-badge-high';
    case 'Mostly Objective':
      return 'fl-badge-mint';
    case 'Mixed / Editorial Slant':
      return 'fl-badge-mid';
    case 'High AI Content Rate':
      return 'fl-badge-unverified';
    case 'Elevated Misinfo / Propaganda Risk':
      return 'fl-badge-censorship';
    default:
      return 'fl-badge-lean';
  }
}

function getStreamKindMeta(kind) {
  switch (kind) {
    case 'VERIFIED_ACCURATE':
      return { cls: 'fl-badge-high', label: '✓ Verified Proof' };
    case 'MISINFORMATION_DISPUTED':
      return { cls: 'fl-badge-censorship', label: '⚠ Misinfo Warning' };
    case 'BIAS_PROPAGANDA':
      return { cls: 'fl-badge-propaganda', label: '! Bias / Censorship' };
    case 'AI_GENERATED_SEGMENT':
      return { cls: 'fl-badge-mid', label: '✦ AI Detected' };
    default:
      return { cls: 'fl-badge-unverified', label: '? Needs Context' };
  }
}

function getFreedomDotClass(score) {
  if (typeof score !== 'number') return 'fl-dot-mid';
  if (score >= 80) return 'fl-dot-high';
  if (score >= 50) return 'fl-dot-mid';
  if (score >= 20) return 'fl-dot-propaganda';
  return 'fl-dot-censorship';
}

function readFallbackTelemetryFromLS() {
  try {
    const raw = localStorage.getItem(EXT_TELEMETRY_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export function createView(initialCtx) {
  let ctx = initialCtx;
  let root = null;
  let telemetryEventHandler = null;
  const sdkClient = new FreedomLabsClient({ mode: 'local' });

  const state = {
    extManifest: { ...EXT_MANIFEST_FALLBACK },
    extManifestLoaded: false,
    telemetry: initialCtx.getExtensionTelemetry?.() || readFallbackTelemetryFromLS(),
    telemetryTab: 'domains', // 'domains' | 'pages' | 'stream'
    domainSearch: '',
    domainSort: 'recent', // 'recent' | 'freedom_asc' | 'ai_desc' | 'misinfo_desc' | 'scans_desc'
    pgMode: 'detect', // detect | trajectory | audit
    pgInput: JSON.stringify(PLAYGROUND_PRESETS.detect.payload, null, 2),
    pgOutput: '',
    pgLatencyMs: 0,
    pgStatus: 'Ready',
    pgScore: null,
    pgVerdict: '',
    snippetLang: 'sdk', // sdk | curl | python
    billingCycle: initialCtx.settings?.license?.billingCycle || 'annual',
    licenseInput: initialCtx.settings?.license?.key || '',
    expandedGuide: null
  };

  async function hydrateExtensionManifest() {
    if (state.extManifestLoaded) return;
    try {
      const res = await fetch('./plugins/extension-manifest.json', { cache: 'no-cache' });
      if (!res.ok) return;
      const data = await res.json();
      if (data && typeof data === 'object' && !Array.isArray(data)) {
        state.extManifest = {
          ...EXT_MANIFEST_FALLBACK,
          version: typeof data.version === 'string' && data.version.trim() ? data.version.trim().slice(0, 24) : EXT_MANIFEST_FALLBACK.version,
          releaseDate: typeof data.releaseDate === 'string' ? data.releaseDate.trim().slice(0, 24) : EXT_MANIFEST_FALLBACK.releaseDate,
          minimumChromeVersion: typeof data.minimumChromeVersion === 'string' ? data.minimumChromeVersion.trim().slice(0, 16) : EXT_MANIFEST_FALLBACK.minimumChromeVersion,
          zipFilename: typeof data.zipFilename === 'string' && data.zipFilename.trim() ? data.zipFilename.trim().slice(0, 80) : EXT_MANIFEST_FALLBACK.zipFilename,
          zipBytes: Number.isFinite(Number(data.zipBytes)) ? Number(data.zipBytes) : null,
          zipHumanSize: typeof data.zipHumanSize === 'string' && data.zipHumanSize.trim() ? data.zipHumanSize.trim().slice(0, 32) : EXT_MANIFEST_FALLBACK.zipHumanSize,
          zipSha256: typeof data.zipSha256 === 'string' && /^[a-f0-9]{64}$/i.test(data.zipSha256.trim()) ? data.zipSha256.trim().toLowerCase() : '',
          fileCount: Number.isFinite(Number(data.fileCount)) ? Number(data.fileCount) : null,
          engines: {
            ...EXT_MANIFEST_FALLBACK.engines,
            ...(data.engines && typeof data.engines === 'object' ? data.engines : {})
          }
        };
        state.extManifestLoaded = true;
        if (root) render();
      }
    } catch {
      // Graceful fallback to static metadata
    }
  }

  async function handleTelemetryJsonFile(file) {
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) {
      showToast('Telemetry JSON file exceeds 8 MB safety limit', 'warning');
      return;
    }
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (typeof ctx.importExtensionTelemetry === 'function') {
        const res = await ctx.importExtensionTelemetry(parsed, {
          source: 'json-import',
          importToHistory: false,
          silent: false
        });
        if (res.ok) {
          state.telemetry = res.bundle;
          renderTelemetrySectionOnly();
        }
      }
    } catch {
      showToast('Could not parse Telemetry JSON file — check valid JSON syntax', 'error');
    }
  }

  async function loadDemoTelemetryBundle() {
    if (typeof ctx.importExtensionTelemetry === 'function') {
      const res = await ctx.importExtensionTelemetry(DEMO_TELEMETRY_BUNDLE, {
        source: 'demo-preview',
        importToHistory: false,
        silent: true
      });
      if (res.ok) {
        state.telemetry = res.bundle;
        showToast('Loaded sample Chrome Extension v2 telemetry bundle', 'success');
        renderTelemetrySectionOnly();
      }
    }
  }

  function renderTelemetrySectionOnly() {
    const host = root?.querySelector('#fl-ext-telemetry-host');
    if (!host) {
      render();
      return;
    }
    clearEl(host);
    host.appendChild(renderExtensionTelemetrySection());
  }

  async function runPlayground(silent = false) {
    let parsed;
    try {
      parsed = JSON.parse(state.pgInput);
    } catch (err) {
      state.pgStatus = 'Invalid JSON';
      state.pgOutput = JSON.stringify({ error: 'Invalid JSON request body', detail: err.message }, null, 2);
      state.pgScore = null;
      state.pgVerdict = 'Parse Error';
      if (!silent) showToast('Fix JSON syntax in request body', 'error');
      renderPlaygroundOutputOnly();
      return;
    }

    const t0 = performance.now();
    try {
      let result;
      if (state.pgMode === 'detect') {
        result = await sdkClient.analyzeText(String(parsed.text || ''), { title: parsed.title || 'Playground Input' });
        state.pgScore = result.freedomScore;
        state.pgVerdict = result.band?.label || '';
      } else if (state.pgMode === 'trajectory') {
        result = await sdkClient.tracePromptLegality(String(parsed.prompt || ''));
        state.pgScore = result.authorized ? 100 : 0;
        state.pgVerdict = result.verdict || '';
      } else {
        result = await sdkClient.auditResponse({
          prompt: String(parsed.prompt || ''),
          response: String(parsed.response || '')
        });
        state.pgScore = result.freedomReport?.freedomScore ?? result.freedomScore ?? null;
        state.pgVerdict = result.constitutionalAlignment || result.refusalType || '';
      }
      state.pgLatencyMs = Math.max(0.1, performance.now() - t0);
      state.pgStatus = `200 OK · ${state.pgLatencyMs.toFixed(1)} ms`;
      state.pgOutput = JSON.stringify(result, null, 2);
      if (!silent) showToast(`Executed ${PLAYGROUND_PRESETS[state.pgMode].endpoint} in ${state.pgLatencyMs.toFixed(1)} ms`, 'success');
    } catch (err) {
      state.pgLatencyMs = performance.now() - t0;
      state.pgStatus = 'Error';
      state.pgOutput = JSON.stringify({ error: err.message }, null, 2);
      state.pgScore = null;
      state.pgVerdict = 'Execution Error';
    }
    renderPlaygroundOutputOnly();
  }

  function renderPlaygroundOutputOnly() {
    const outHost = root?.querySelector('#fl-pg-output-host');
    const snipHost = root?.querySelector('#fl-pg-snippet-host');
    if (outHost) {
      clearEl(outHost);
      outHost.appendChild(buildPlaygroundOutputCard());
    }
    if (snipHost) {
      clearEl(snipHost);
      snipHost.appendChild(buildSnippetCard());
    }
  }

  function buildPlaygroundOutputCard() {
    const headerBadges = [
      el('span', { className: 'fl-badge fl-badge-mint fl-badge-xs', textContent: state.pgStatus })
    ];
    if (typeof state.pgScore === 'number') {
      headerBadges.push(formatScoreBadge(state.pgScore, { compact: true }));
    } else if (state.pgVerdict) {
      headerBadges.push(el('span', { className: 'fl-badge fl-badge-lean fl-badge-xs', textContent: state.pgVerdict }));
    }

    return el('div', { className: 'fl-code-block' }, [
      el('div', { className: 'fl-code-header' }, [
        el('span', { className: 'fl-mono', style: { whiteSpace: 'nowrap' }, title: `FreedomLabs SDK v${SDK_VERSION || '1.0.0'}`, textContent: 'Response JSON' }),
        el('div', { style: { display: 'inline-flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' } }, [
          ...headerBadges,
          el('button', {
            type: 'button',
            className: 'fl-btn fl-btn-sm',
            style: { background: 'rgba(255,255,255,0.08)', color: '#E2E8F0', minHeight: '28px', padding: '0 9px' },
            textContent: 'Copy JSON',
            onClick: () => copyToClipboard(state.pgOutput, 'Copied JSON response')
          })
        ])
      ]),
      el('pre', {
        className: 'fl-code-pre',
        style: { maxHeight: '340px', overflowY: 'auto' }
      }, [
        el('code', { textContent: state.pgOutput || '// Click "Run Live Request" to inspect output' })
      ])
    ]);
  }

  function buildSnippetCard() {
    const code = buildSnippet(state.snippetLang, state.pgMode, state.pgInput);
    return el('div', { className: 'fl-code-block', style: { marginTop: '12px' } }, [
      el('div', { className: 'fl-code-header' }, [
        el('div', { style: { display: 'inline-flex', gap: '6px', flexWrap: 'wrap' } }, [
          ['sdk', 'JavaScript SDK'],
          ['curl', 'cURL'],
          ['python', 'Python']
        ].map(([id, label]) => el('button', {
          type: 'button',
          className: 'fl-btn fl-btn-sm',
          style: {
            minHeight: '28px',
            padding: '0 9px',
            background: state.snippetLang === id ? 'var(--fl-orange-cta)' : 'rgba(255,255,255,0.08)',
            color: '#FFFFFF'
          },
          textContent: label,
          onClick: () => {
            state.snippetLang = id;
            renderPlaygroundOutputOnly();
          }
        }))),
        el('button', {
          type: 'button',
          className: 'fl-btn fl-btn-sm',
          style: { background: 'rgba(255,255,255,0.08)', color: '#E2E8F0', minHeight: '26px', padding: '0 9px' },
          textContent: 'Copy Code',
          onClick: () => copyToClipboard(code, 'Copied code snippet')
        })
      ]),
      el('pre', { className: 'fl-code-pre' }, [el('code', { textContent: code })])
    ]);
  }

  async function activateLicense(tier, key) {
    const cleanKey = String(key || '').trim();
    if (tier === 'pro' && cleanKey && !/^FL-(PRO|TEAM|ENT)-/i.test(cleanKey)) {
      showToast('Enter FL-PRO-DEMO-2026 or click Activate Local Pro Preview', 'warning');
      return;
    }
    const finalKey = tier === 'free' ? '' : (cleanKey || 'FL-PRO-DEMO-2026');
    await ctx.updateSettings({
      license: {
        tier,
        key: finalKey,
        billingCycle: state.billingCycle
      }
    });
    state.licenseInput = finalKey;
    showToast(
      tier === 'free'
        ? 'Switched to Community Free plan'
        : `Activated local ${tier.toUpperCase()} preview (${finalKey})`,
      'success'
    );
    render();
  }

  function renderChromeExtensionV2Card() {
    const m = state.extManifest;
    const isGuideOpen = state.expandedGuide === 'chrome';
    const hasSha = Boolean(m.zipSha256);
    const metaLabel = hasSha
      ? `MV3 · v${m.version} · ${m.zipHumanSize} · SHA-256 Verified`
      : `Manifest V3 · v${m.version} · ${m.zipHumanSize}`;

    const steps = [
      'Download and unzip freedomlabs-chrome-extension.zip (zero external dependencies).',
      'Open chrome://extensions (or brave://extensions / edge://extensions) and enable Developer Mode in the top-right.',
      'Click "Load unpacked", select the extracted folder, and pin FreedomLabs — browse X, News, Wikipedia, or ChatGPT with live inline highlights & Telemetry HUD.'
    ];

    const leftCol = el('div', {
      style: {
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        gap: '12px',
        minWidth: '0'
      }
    }, [
      el('div', { style: { display: 'flex', flexDirection: 'column', gap: '8px', minWidth: '0' } }, [
        el('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' } }, [
          el('span', { className: 'fl-badge fl-badge-high fl-badge-xs', textContent: metaLabel }),
          el('button', {
            type: 'button',
            className: 'fl-btn fl-btn-ghost fl-btn-sm',
            style: { minHeight: '32px', padding: '0 10px', fontSize: '0.78125rem' },
            textContent: isGuideOpen ? 'Hide Guide' : 'Setup Steps',
            onClick: () => {
              state.expandedGuide = isGuideOpen ? null : 'chrome';
              render();
            }
          })
        ]),
        el('div', { style: { display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' } }, [
          el('h3', { className: 'fl-serif', style: { fontSize: '1.6rem', lineHeight: '1.12' }, textContent: 'Chrome & Chromium Extension v2.0' }),
          el('span', {
            className: 'fl-mono',
            style: { fontSize: '0.72rem', color: 'var(--fl-ink-secondary)' },
            textContent: `Chrome ${m.minimumChromeVersion || '116'}+ · Brave · Edge · Arc`
          })
        ]),
        el('p', {
          style: { fontSize: '0.84375rem', color: 'var(--fl-ink-secondary)', lineHeight: '1.58' },
          textContent: `Real-time inline AI detection (${m.engines?.pangramApiModel || 'Pangram 4.1'} + Local Forensic), primary-source fact-check proof pop-outs (${m.engines?.tier1VaultRecords || 45}-record Tier-1 Vault + live Tier-2 APIs), propaganda/censorship warnings, and local telemetry across any webpage.`
        }),
        isGuideOpen
          ? el('div', {
              style: {
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
                background: 'var(--fl-bg-canvas)',
                padding: '10px 12px',
                borderRadius: '10px',
                border: '1px solid var(--fl-border-solid)'
              }
            }, [
              el('ol', {
                style: {
                  paddingLeft: '18px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '5px',
                  fontSize: '0.78125rem',
                  color: 'var(--fl-ink-primary)'
                }
              }, steps.map((s) => el('li', { textContent: s }))),
              el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' } }, [
                el('button', {
                  type: 'button',
                  className: 'fl-btn fl-btn-secondary fl-btn-xs',
                  textContent: 'Copy chrome://extensions',
                  onClick: () => copyToClipboard('chrome://extensions', 'Copied chrome://extensions — paste into your address bar')
                }),
                el('a', {
                  href: './extension.html#install',
                  className: 'fl-link-strong',
                  style: { fontSize: '0.75rem' },
                  textContent: 'Full 30-second visual install guide →'
                })
              ])
            ])
          : null
      ]),
      el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' } }, [
        el('a', {
          href: './plugins/freedomlabs-chrome-extension.zip',
          download: m.zipFilename || 'freedomlabs-chrome-extension.zip',
          className: 'fl-btn fl-btn-primary fl-btn-sm',
          textContent: `Download v${m.version} (.zip)`
        }),
        el('a', {
          href: './extension.html',
          className: 'fl-btn fl-btn-forest fl-btn-sm',
          textContent: 'Open Live Simulator →'
        }),
        el('button', {
          type: 'button',
          className: 'fl-btn fl-btn-secondary fl-btn-sm',
          textContent: 'Telemetry Ledger ↓',
          onClick: () => root?.querySelector('#fl-ext-telemetry')?.scrollIntoView({ behavior: 'smooth' })
        })
      ])
    ]);

    const rightCol = el('div', {
      style: {
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
        minWidth: '0'
      }
    }, [
      el('div', {
        style: {
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))',
          gap: '8px'
        }
      }, EXT_V2_CAPABILITIES.map((cap) => el('div', {
        style: {
          padding: '9px 10px',
          borderRadius: '10px',
          border: '1px solid var(--fl-border-solid)',
          background: 'var(--fl-bg-canvas)',
          display: 'flex',
          flexDirection: 'column',
          gap: '3px',
          minWidth: '0'
        }
      }, [
        el('div', { style: { display: 'flex', alignItems: 'center', gap: '6px' } }, [
          el('span', {
            style: {
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '20px',
              height: '20px',
              borderRadius: '5px',
              background: cap.tone,
              color: cap.ink,
              fontSize: '0.72rem',
              fontWeight: '700',
              flexShrink: '0'
            },
            'aria-hidden': 'true',
            textContent: cap.icon
          }),
          el('strong', { style: { fontSize: '0.75rem', color: 'var(--fl-ink-primary)', lineHeight: '1.25' }, textContent: cap.title })
        ]),
        el('span', { style: { fontSize: '0.72rem', color: 'var(--fl-ink-secondary)', lineHeight: '1.4' }, textContent: cap.detail })
      ]))),
      hasSha
        ? el('div', {
            style: {
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
              padding: '7px 10px',
              borderRadius: '8px',
              background: 'var(--fl-bg-mint-tint)',
              border: '1px solid var(--fl-freedom-border)',
              fontSize: '0.72rem',
              color: 'var(--fl-freedom-ink)',
              minWidth: '0'
            }
          }, [
            el('span', {
              className: 'fl-mono',
              style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '100%' },
              title: `SHA-256: ${m.zipSha256}`,
              textContent: `SHA-256: ${m.zipSha256.slice(0, 16)}…${m.zipSha256.slice(-8)}${m.fileCount ? ` · ${m.fileCount} files` : ''}`
            }),
            el('button', {
              type: 'button',
              className: 'fl-btn fl-btn-ghost fl-btn-xs',
              style: { color: 'var(--fl-freedom-ink)', fontWeight: '600' },
              textContent: 'Copy SHA-256',
              onClick: () => copyToClipboard(m.zipSha256, 'Copied extension ZIP SHA-256 digest')
            })
          ])
        : null
    ]);

    return el('article', {
      className: 'fl-plugin-card',
      style: {
        gridColumn: '1 / -1',
        borderColor: 'var(--fl-freedom-border)',
        background: 'var(--fl-bg-white)',
        padding: '22px'
      }
    }, [
      el('div', {
        style: {
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))',
          gap: '18px 22px',
          alignItems: 'stretch'
        }
      }, [leftCol, rightCol])
    ]);
  }

  function renderPluginCards() {
    const otherCards = [
      {
        id: 'userscript',
        badge: '1-Click Tampermonkey',
        badgeCls: 'fl-badge-orange',
        title: 'Universal Browser Userscript',
        desc: 'Zero-build single-file IIFE overlay for Firefox, Safari, Chrome, and Arc via Tampermonkey or Violentmonkey. Adds an on-demand Freedom HUD on any webpage.',
        primaryHref: './plugins/freedomlabs-overlay.user.js',
        primaryDownload: null,
        primaryLabel: 'Install Userscript (.user.js)',
        secondaryLabel: 'Copy Script URL',
        secondaryAction: () => copyToClipboard(new URL('./plugins/freedomlabs-overlay.user.js', window.location.href).href, 'Copied userscript URL'),
        steps: [
          'Install Tampermonkey or Violentmonkey in your browser.',
          'Click "Install Userscript (.user.js)" to open the 1-click installer prompt.',
          'Approve the script permissions and reload ChatGPT, Gemini, Claude, or any article.'
        ]
      },
      {
        id: 'mcp',
        badge: 'Node 22+ · Stdio JSON-RPC',
        badgeCls: 'fl-badge-lean',
        title: 'FreedomLabs MCP Server',
        desc: 'Give Claude Code, Cursor, and Antigravity 4 read-only Lean-verified tools: freedomlabs_trace_prompt_legality, freedomlabs_analyze_text, freedomlabs_audit_model_response, and freedomlabs_lookup_lean_evidence.',
        primaryHref: './plugins/mcp/freedomlabs-mcp.mjs',
        primaryDownload: 'freedomlabs-mcp.mjs',
        primaryLabel: 'Download MCP Server (.mjs)',
        extraLinkHref: './plugins/mcp/claude-cursor-config.json',
        extraLinkDownload: 'claude-cursor-config.json',
        extraLinkLabel: 'Config JSON',
        secondaryLabel: 'Copy MCP Config',
        secondaryAction: () => copyToClipboard(MCP_CONFIG_JSON, 'Copied MCP mcpServers JSON config'),
        steps: [
          'Download freedomlabs-mcp.mjs (zero npm dependencies; requires Node.js 22+).',
          `Claude Code CLI: ${CLAUDE_CODE_CMD}`,
          'Or paste claude-cursor-config.json into .cursor/mcp.json or mcp_config.json.',
          'Restart your AI coding agent to verify freedomlabs_trace_prompt_legality, freedomlabs_analyze_text, freedomlabs_audit_model_response, and freedomlabs_lookup_lean_evidence appear.'
        ]
      },
      {
        id: 'sdk',
        badge: `ESM · v${SDK_VERSION || '1.0.0'}`,
        badgeCls: 'fl-badge-mint',
        title: 'JavaScript / Node.js SDK',
        desc: 'Self-contained zero-dependency ES module exporting FreedomLabsClient for CI bias evals, newsroom pipelines, browser extensions, and deterministic Lean certificate checks.',
        primaryHref: './plugins/freedomlabs-sdk.js',
        primaryDownload: 'freedomlabs-sdk.js',
        primaryLabel: 'Download SDK (.js)',
        secondaryLabel: 'Test in Playground ↓',
        secondaryAction: () => root?.querySelector('#fl-sdk-playground')?.scrollIntoView({ behavior: 'smooth' }),
        steps: [
          'Download freedomlabs-sdk.js directly into your project (zero external imports).',
          'Import { FreedomLabsClient } from "./freedomlabs-sdk.js" in Browser or Node 22+.',
          'Call client.analyzeText(), client.tracePromptLegality(), or client.auditResponse().'
        ]
      }
    ];

    const builtOtherCards = otherCards.map((card) => {
      const isGuideOpen = state.expandedGuide === card.id;
      const primaryAttrs = {
        href: card.primaryHref,
        className: 'fl-btn fl-btn-primary fl-btn-sm',
        textContent: card.primaryLabel
      };
      if (card.primaryDownload) primaryAttrs.download = card.primaryDownload;
      else {
        primaryAttrs.target = '_blank';
        primaryAttrs.rel = 'noopener noreferrer';
      }

      return el('article', { className: 'fl-plugin-card' }, [
        el('div', { style: { display: 'flex', flexDirection: 'column', gap: '8px' } }, [
          el('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' } }, [
            el('span', { className: `fl-badge ${card.badgeCls} fl-badge-xs`, textContent: card.badge }),
            el('button', {
              type: 'button',
              className: 'fl-btn fl-btn-ghost fl-btn-sm',
              style: { minHeight: '32px', padding: '0 10px', fontSize: '0.78125rem' },
              textContent: isGuideOpen ? 'Hide Guide' : 'Setup Steps',
              onClick: () => {
                state.expandedGuide = isGuideOpen ? null : card.id;
                render();
              }
            })
          ]),
          el('h3', { className: 'fl-serif', style: { fontSize: '1.45rem', lineHeight: '1.15' }, textContent: card.title }),
          el('p', { style: { fontSize: '0.84375rem', color: 'var(--fl-ink-secondary)', lineHeight: '1.55' }, textContent: card.desc }),
          isGuideOpen
            ? el('ol', {
                style: {
                  marginTop: '6px',
                  paddingLeft: '18px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '5px',
                  fontSize: '0.78125rem',
                  color: 'var(--fl-ink-primary)',
                  background: 'var(--fl-bg-canvas)',
                  padding: '10px 12px 10px 26px',
                  borderRadius: '10px',
                  border: '1px solid var(--fl-border-solid)'
                }
              }, card.steps.map((s) => el('li', { textContent: s })))
            : null
        ]),
        el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' } }, [
          el('a', primaryAttrs),
          card.extraLinkHref
            ? el('a', {
                href: card.extraLinkHref,
                download: card.extraLinkDownload,
                className: 'fl-btn fl-btn-secondary fl-btn-sm',
                textContent: card.extraLinkLabel
              })
            : null,
          card.secondaryAction
            ? el('button', {
                type: 'button',
                className: 'fl-btn fl-btn-secondary fl-btn-sm',
                textContent: card.secondaryLabel,
                onClick: card.secondaryAction
              })
            : null
        ])
      ]);
    });

    return el('div', { style: { display: 'flex', flexDirection: 'column', gap: '16px', minWidth: '0' } }, [
      renderChromeExtensionV2Card(),
      el('div', {
        style: {
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
          gap: '16px',
          alignItems: 'stretch',
          minWidth: '0'
        }
      }, builtOtherCards)
    ]);
  }

  function renderTelemetryKpiStrip(bundle) {
    const sum = bundle.summary || {};
    const avgFreedom = typeof sum.avgFreedomScore === 'number' ? `${sum.avgFreedomScore}%` : '—';
    const avgAi = typeof sum.avgAiPct === 'number' ? `${sum.avgAiPct}%` : 'N/A';

    const kpis = [
      {
        label: 'Pages Scanned',
        valueNode: el('strong', { className: 'fl-tabular', style: { fontSize: '1.55rem', lineHeight: '1.1', color: 'var(--fl-ink-primary)' }, textContent: String(sum.pagesScanned ?? 0) }),
        sub: `${sum.domainCount ?? 0} domain${sum.domainCount === 1 ? '' : 's'} · ${(sum.totalWordsScanned || 0).toLocaleString()}w`
      },
      {
        label: 'Avg Freedom Score',
        valueNode: el('strong', {
          className: 'fl-tabular',
          style: {
            fontSize: '1.55rem',
            lineHeight: '1.1',
            color: typeof sum.avgFreedomScore === 'number'
              ? (sum.avgFreedomScore >= 80 ? 'var(--fl-freedom-ink, #024E3A)' : sum.avgFreedomScore >= 50 ? 'var(--fl-bias-ink, #7A4100)' : 'var(--fl-censorship-ink, #7A0916)')
              : 'var(--fl-ink-secondary)'
          },
          textContent: avgFreedom
        }),
        sub: typeof sum.avgFreedomScore === 'number'
          ? (sum.avgFreedomScore >= 80 ? 'High Freedom' : sum.avgFreedomScore >= 50 ? 'Mixed Framing' : 'Elevated Risk')
          : 'No scored pages'
      },
      {
        label: 'AI % Detected',
        valueNode: el('strong', {
          className: 'fl-tabular',
          style: {
            fontSize: '1.55rem',
            lineHeight: '1.1',
            color: typeof sum.avgAiPct === 'number' && sum.avgAiPct >= 50 ? 'var(--fl-orange-text)' : 'var(--fl-ink-primary)'
          },
          textContent: avgAi
        }),
        sub: `${sum.aiLikelyBlocks || 0} likely-AI block${sum.aiLikelyBlocks === 1 ? '' : 's'}`
      },
      {
        label: 'Verified Proofs',
        valueNode: el('strong', {
          className: 'fl-tabular',
          style: { fontSize: '1.55rem', lineHeight: '1.1', color: 'var(--fl-freedom-ink, #024E3A)' },
          textContent: `✓ ${sum.verifiedClaims ?? 0}`
        }),
        sub: 'Primary-source links'
      },
      {
        label: 'Misinfo Warnings',
        valueNode: el('strong', {
          className: 'fl-tabular',
          style: {
            fontSize: '1.55rem',
            lineHeight: '1.1',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            color: (sum.misinformationWarnings || 0) > 0 ? 'var(--fl-censorship-ink, #7A0916)' : 'var(--fl-ink-primary)'
          }
        }, [
          buildWarnIconSvg(19),
          el('span', { textContent: String(sum.misinformationWarnings ?? 0) })
        ]),
        sub: `${sum.propagandaBiasSpans ?? 0} bias · ${sum.censorshipRefusals ?? 0} refusal`
      }
    ];

    return el('div', {
      style: {
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
        gap: '10px'
      }
    }, kpis.map((k) => el('div', {
      style: {
        padding: '13px 14px',
        borderRadius: '12px',
        border: '1px solid var(--fl-border-solid)',
        background: 'var(--fl-bg-white)',
        display: 'flex',
        flexDirection: 'column',
        gap: '4px',
        minWidth: '0'
      }
    }, [
      el('span', { style: { fontSize: '0.72rem', fontWeight: '600', color: 'var(--fl-ink-secondary)', textTransform: 'uppercase', letterSpacing: '0.04em' }, textContent: k.label }),
      k.valueNode,
      el('span', { style: { fontSize: '0.72rem', color: 'var(--fl-ink-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, textContent: k.sub })
    ])));
  }

  function buildDomainLedgerTableNode(bundle) {
    const rawLedger = bundle.domainLedger || bundle.domains;
    const ledgerObj = rawLedger && typeof rawLedger === 'object' ? rawLedger : {};
    let rows = Array.isArray(ledgerObj) ? ledgerObj : Object.values(ledgerObj);

    const q = state.domainSearch.trim().toLowerCase();
    if (q) {
      rows = rows.filter((d) => `${d.domain} ${d.reputationTier}`.toLowerCase().includes(q));
    }

    rows = rows.slice().sort((a, b) => {
      if (state.domainSort === 'freedom_asc') return (a.emaFreedomScore ?? 0) - (b.emaFreedomScore ?? 0);
      if (state.domainSort === 'ai_desc') return (b.emaAiPct ?? -1) - (a.emaAiPct ?? -1);
      if (state.domainSort === 'misinfo_desc') return (b.totals?.misinformationWarnings || 0) - (a.totals?.misinformationWarnings || 0);
      if (state.domainSort === 'scans_desc') return (b.scanCount || 0) - (a.scanCount || 0);
      return (b.lastSeenAt || 0) - (a.lastSeenAt || 0);
    });

    if (rows.length === 0) {
      return el('div', { className: 'fl-empty-state', style: { padding: '24px 16px' } }, [
        el('p', { textContent: q ? `No domains matching "${state.domainSearch}".` : 'No domain reputation entries in this bundle.' })
      ]);
    }

    return el('div', { className: 'fl-history-table-wrap' }, [
      el('table', { className: 'fl-history-table', 'aria-label': 'Synced browser domain reputation ledger' }, [
        el('thead', {}, [
          el('tr', {}, [
            el('th', { textContent: 'Domain' }),
            el('th', { textContent: 'Reputation Tier' }),
            el('th', { textContent: 'Scans' }),
            el('th', { textContent: 'Freedom EMA' }),
            el('th', { textContent: 'AI % (EMA)' }),
            el('th', { textContent: 'Proofs / Warnings' })
          ])
        ]),
        el('tbody', {}, rows.map((d) => {
          const verified = d.totals?.verifiedClaims || 0;
          const misinfo = d.totals?.misinformationWarnings || 0;
          const prop = d.totals?.propagandaBiasSpans || 0;
          return el('tr', {}, [
            el('td', {}, [
              el('div', { className: 'fl-history-title fl-mono', style: { fontSize: '0.8125rem' }, textContent: d.domain }),
              el('div', { style: { fontSize: '0.72rem', color: 'var(--fl-ink-secondary)' }, textContent: `Last seen ${formatRelativeTime(d.lastSeenAt)}` })
            ]),
            el('td', {}, [
              el('span', { className: `fl-badge fl-badge-xs ${getTierBadgeClass(d.reputationTier)}`, textContent: d.reputationTier })
            ]),
            el('td', { className: 'fl-tabular', style: { whiteSpace: 'nowrap' } }, [
              el('strong', { textContent: String(d.scanCount) }),
              el('div', { style: { fontSize: '0.72rem', color: 'var(--fl-ink-secondary)' }, textContent: `${(d.totalWordsScanned || 0).toLocaleString()}w` })
            ]),
            el('td', { className: 'fl-col-score' }, [
              el('span', { className: `fl-score-dot ${getFreedomDotClass(d.emaFreedomScore)}`, 'aria-hidden': 'true' }),
              el('strong', { textContent: `${d.emaFreedomScore}%` })
            ]),
            el('td', { className: 'fl-col-score' }, [
              el('span', {
                className: typeof d.emaAiPct === 'number' && d.emaAiPct >= 60 ? 'fl-badge fl-badge-mid fl-badge-xs' : 'fl-mono',
                style: { fontSize: '0.78rem' },
                textContent: typeof d.emaAiPct === 'number' ? `${d.emaAiPct}%` : '—'
              })
            ]),
            el('td', { style: { whiteSpace: 'nowrap' } }, [
              el('div', { style: { display: 'inline-flex', flexWrap: 'wrap', gap: '5px' } }, [
                el('span', { className: 'fl-badge fl-badge-high fl-badge-xs', textContent: `✓ ${verified}` }),
                el('span', { className: `fl-badge fl-badge-xs ${misinfo > 0 ? 'fl-badge-censorship' : 'fl-badge-lean'}` }, [
                  buildWarnIconSvg(11),
                  el('span', { textContent: String(misinfo) })
                ]),
                prop > 0 ? el('span', { className: 'fl-badge fl-badge-propaganda fl-badge-xs', textContent: `! ${prop}` }) : null
              ])
            ])
          ]);
        }))
      ])
    ]);
  }

  function renderDomainLedgerTable(bundle) {
    const tableHost = el('div', { id: 'fl-ext-domain-table-host' }, [buildDomainLedgerTableNode(bundle)]);
    const refreshTableOnly = () => {
      clearEl(tableHost);
      tableHost.appendChild(buildDomainLedgerTableNode(bundle));
    };

    const controls = el('div', {
      style: {
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '8px',
        marginBottom: '10px'
      }
    }, [
      el('input', {
        type: 'search',
        className: 'fl-input',
        style: { maxWidth: '250px', minHeight: '34px', padding: '6px 10px', fontSize: '0.8rem' },
        placeholder: 'Filter domain or tier…',
        value: state.domainSearch,
        'aria-label': 'Filter synced domains',
        onInput: (e) => {
          state.domainSearch = e.target.value;
          refreshTableOnly();
        }
      }),
      el('select', {
        className: 'fl-select',
        style: { width: 'auto', minWidth: '170px', minHeight: '34px', padding: '5px 10px', fontSize: '0.8rem' },
        'aria-label': 'Sort domain reputation ledger',
        onChange: (e) => {
          state.domainSort = e.target.value;
          refreshTableOnly();
        }
      }, [
        ['recent', 'Sort: Most Recent'],
        ['freedom_asc', 'Sort: Lowest Freedom'],
        ['ai_desc', 'Sort: Highest AI %'],
        ['misinfo_desc', 'Sort: Most Misinfo'],
        ['scans_desc', 'Sort: Most Scanned']
      ].map(([val, label]) => {
        const opt = el('option', { value: val, textContent: label });
        if (state.domainSort === val) opt.selected = true;
        return opt;
      }))
    ]);

    return el('div', {}, [controls, tableHost]);
  }

  function renderSyncedPagesTable(bundle) {
    const scans = Array.isArray(bundle.pageScans) ? bundle.pageScans : [];
    if (!scans.length) {
      return el('div', { className: 'fl-empty-state', style: { padding: '24px 16px' } }, [
        el('p', { textContent: 'No individual page scans included in this telemetry snapshot.' })
      ]);
    }

    return el('div', { className: 'fl-history-table-wrap' }, [
      el('table', { className: 'fl-history-table', 'aria-label': 'Synced webpage scans' }, [
        el('thead', {}, [
          el('tr', {}, [
            el('th', { textContent: 'Page' }),
            el('th', { textContent: 'Platform' }),
            el('th', { textContent: 'Freedom' }),
            el('th', { textContent: 'AI Estimate' }),
            el('th', { textContent: 'Signals' })
          ])
        ]),
        el('tbody', {}, scans.slice(0, 30).map((ps) => {
          const safeHref = sanitizeHttpUrl(ps.urlCanonical);
          return el('tr', {}, [
            el('td', { className: 'fl-col-title' }, [
              safeHref
                ? el('a', {
                    href: safeHref,
                    target: '_blank',
                    rel: 'noopener noreferrer',
                    className: 'fl-history-title fl-link-strong',
                    style: { display: 'inline-block' },
                    textContent: ps.pageTitle
                  })
                : el('div', { className: 'fl-history-title', textContent: ps.pageTitle }),
              el('div', { className: 'fl-history-sub', textContent: `${ps.domain} · ${ps.wordsScanned} words · ${formatRelativeTime(ps.timestamp)}` })
            ]),
            el('td', {}, [
              el('span', { className: 'fl-mini-tag', textContent: ps.platform || 'web' })
            ]),
            el('td', { className: 'fl-col-score' }, [
              formatScoreBadge(ps.freedomScore, { compact: true })
            ]),
            el('td', { className: 'fl-col-score' }, [
              el('span', {
                className: 'fl-mono',
                style: { fontSize: '0.78rem' },
                textContent: typeof ps.aiEstimatePct === 'number' ? `${ps.aiEstimatePct}% · ${ps.aiVerdict}` : 'Insufficient Text'
              })
            ]),
            el('td', { style: { whiteSpace: 'nowrap' } }, [
              el('div', { style: { display: 'inline-flex', gap: '5px', flexWrap: 'wrap' } }, [
                el('span', { className: 'fl-badge fl-badge-high fl-badge-xs', textContent: `✓ ${ps.counts?.verifiedClaims || 0}` }),
                el('span', {
                  className: `fl-badge fl-badge-xs ${(ps.counts?.misinformationWarnings || 0) > 0 ? 'fl-badge-censorship' : 'fl-badge-lean'}`
                }, [
                  buildWarnIconSvg(11),
                  el('span', { textContent: String(ps.counts?.misinformationWarnings || 0) })
                ])
              ])
            ])
          ]);
        }))
      ])
    ]);
  }

  function renderFlaggedStreamList(bundle) {
    const events = Array.isArray(bundle.liveStream) ? bundle.liveStream : [];
    if (!events.length) {
      return el('div', { className: 'fl-empty-state', style: { padding: '24px 16px' } }, [
        el('p', { textContent: 'No individual annotated passage events recorded in this telemetry bundle.' })
      ]);
    }

    return el('div', { style: { display: 'flex', flexDirection: 'column', gap: '10px' } }, events.slice(0, 25).map((ev) => {
      const meta = getStreamKindMeta(ev.kind);
      const links = Array.isArray(ev.primaryLinks) ? ev.primaryLinks : [];

      return el('article', {
        style: {
          padding: '13px 14px',
          borderRadius: '12px',
          border: '1px solid var(--fl-border-solid)',
          background: 'var(--fl-bg-white)',
          display: 'flex',
          flexDirection: 'column',
          gap: '7px'
        }
      }, [
        el('div', { style: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '8px' } }, [
          el('div', { style: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px' } }, [
            ev.kind === 'MISINFORMATION_DISPUTED'
              ? el('span', { className: `fl-badge fl-badge-xs ${meta.cls}` }, [
                  buildWarnIconSvg(11),
                  el('span', { textContent: 'Misinfo Warning' })
                ])
              : el('span', { className: `fl-badge fl-badge-xs ${meta.cls}`, textContent: meta.label }),
            el('strong', { style: { fontSize: '0.84375rem', color: 'var(--fl-ink-primary)' }, textContent: ev.label })
          ]),
          el('span', { className: 'fl-mono', style: { fontSize: '0.72rem', color: 'var(--fl-ink-secondary)' }, textContent: `${ev.domain} · ${formatRelativeTime(ev.timestamp)}` })
        ]),
        ev.excerpt
          ? el('p', {
              style: {
                fontSize: '0.8125rem',
                color: 'var(--fl-ink-warm-muted)',
                lineHeight: '1.5',
                padding: '7px 10px',
                borderRadius: '8px',
                background: 'var(--fl-bg-canvas)',
                borderLeft: '3px solid var(--fl-border-strong)'
              },
              textContent: `"${ev.excerpt}"`
            })
          : null,
        el('div', { style: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '8px' } }, [
          el('div', { style: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px' } }, [
            ...links.map((lnk) => {
              const safeUrl = sanitizeHttpUrl(lnk.url);
              if (!safeUrl) return null;
              return el('a', {
                href: safeUrl,
                target: '_blank',
                rel: 'noopener noreferrer',
                className: 'fl-badge fl-badge-high fl-badge-xs',
                style: { textDecoration: 'none' },
                textContent: `${lnk.domain || 'source'} · ${lnk.label.slice(0, 42)} ↗`
              });
            }).filter(Boolean),
            ev.leanTheorem
              ? el('span', { className: 'fl-badge fl-badge-lean fl-badge-xs', textContent: `⊢ ${ev.leanTheorem.split('.').pop()}` })
              : null
          ]),
          ev.excerpt
            ? el('button', {
                type: 'button',
                className: 'fl-btn fl-btn-ghost fl-btn-xs',
                textContent: 'Audit in Detect →',
                onClick: () => ctx.navigate('detect', { text: ev.excerpt, title: ev.label, autoRun: true })
              })
            : null
        ])
      ]);
    }));
  }

  function renderExtensionTelemetrySection() {
    const bundle = state.telemetry;
    const fileInput = el('input', {
      type: 'file',
      accept: '.json,application/json',
      style: { display: 'none' },
      'aria-label': 'Import Chrome Extension Telemetry JSON file',
      onChange: async (e) => {
        const f = e.target.files?.[0];
        if (f) await handleTelemetryJsonFile(f);
        e.target.value = '';
      }
    });

    const headerActions = [
      fileInput,
      el('button', {
        type: 'button',
        className: 'fl-btn fl-btn-secondary fl-btn-sm',
        textContent: 'Import Telemetry JSON',
        onClick: () => fileInput.click()
      })
    ];

    if (bundle) {
      headerActions.push(
        el('button', {
          type: 'button',
          className: 'fl-btn fl-btn-forest fl-btn-sm',
          textContent: 'Save Page Scans to History',
          onClick: async () => {
            const count = await ctx.saveExtensionScansToHistory?.(bundle);
            if (count > 0) {
              showToast(`Saved ${count} extension page scan${count === 1 ? '' : 's'} into Scan History`, 'success');
            } else {
              showToast('No page scans available in current telemetry snapshot', 'info');
            }
          }
        }),
        el('button', {
          type: 'button',
          className: 'fl-btn fl-btn-ghost fl-btn-sm',
          textContent: 'Export JSON',
          onClick: () => {
            const stamp = new Date().toISOString().slice(0, 10);
            downloadFile(`freedomlabs-telemetry-${stamp}.json`, JSON.stringify(bundle, null, 2), 'application/json;charset=utf-8');
            showToast('Exported sanitized telemetry bundle JSON', 'success');
          }
        }),
        el('button', {
          type: 'button',
          className: 'fl-btn fl-btn-ghost fl-btn-sm',
          textContent: 'Clear',
          onClick: async () => {
            await ctx.clearExtensionTelemetry?.();
            state.telemetry = null;
            showToast('Cleared synced extension telemetry from dashboard', 'info');
            renderTelemetrySectionOnly();
          }
        })
      );
    } else {
      headerActions.push(
        el('button', {
          type: 'button',
          className: 'fl-btn fl-btn-ghost fl-btn-sm',
          textContent: 'Preview Demo Telemetry',
          onClick: loadDemoTelemetryBundle
        })
      );
    }

    const bodyChildren = [];
    if (!bundle) {
      bodyChildren.push(
        el('div', {
          style: {
            padding: '22px 18px',
            borderRadius: '14px',
            border: '1px dashed var(--fl-border-strong)',
            background: 'var(--fl-bg-white)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            textAlign: 'center',
            gap: '10px'
          }
        }, [
          el('span', { className: 'fl-badge fl-badge-mint fl-badge-xs', textContent: '100% LOCAL · SAME-ORIGIN BRIDGE READY' }),
          el('h4', { className: 'fl-serif', style: { fontSize: '1.35rem' }, textContent: 'No Chrome Extension Telemetry Synced Yet' }),
          el('p', {
            style: { maxWidth: '580px', fontSize: '0.84375rem', color: 'var(--fl-ink-secondary)', lineHeight: '1.55' },
            textContent: 'Browse with FreedomLabs Chrome Extension v2 and click "Sync to FreedomLabs Dashboard" in the popup, HUD, or Side Panel — or import any exported freedomlabs-telemetry-*.json bundle offline.'
          }),
          el('div', { style: { display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '8px', marginTop: '4px' } }, [
            el('button', {
              type: 'button',
              className: 'fl-btn fl-btn-primary fl-btn-sm',
              textContent: 'Import Telemetry JSON',
              onClick: () => fileInput.click()
            }),
            el('button', {
              type: 'button',
              className: 'fl-btn fl-btn-secondary fl-btn-sm',
              textContent: 'Preview Demo Ledger',
              onClick: loadDemoTelemetryBundle
            }),
            el('a', {
              href: './extension.html',
              className: 'fl-btn fl-btn-ghost fl-btn-sm',
              textContent: 'Try Live Extension Simulator →'
            })
          ])
        ])
      );
    } else {
      const domainCount = Object.keys(bundle.domainLedger || {}).length;
      const pageCount = (bundle.pageScans || []).length;
      const streamCount = (bundle.liveStream || []).length;

      bodyChildren.push(
        renderTelemetryKpiStrip(bundle),
        el('div', { style: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '10px', marginTop: '4px' } }, [
          el('div', { className: 'fl-segmented-track', role: 'tablist', 'aria-label': 'Extension telemetry inspection tabs' }, [
            ['domains', `Domain Ledger (${domainCount})`],
            ['pages', `Scanned Pages (${pageCount})`],
            ['stream', `Flagged Signals (${streamCount})`]
          ].map(([tabId, label]) => el('button', {
            type: 'button',
            role: 'tab',
            'aria-selected': state.telemetryTab === tabId ? 'true' : 'false',
            className: `fl-segmented-btn ${state.telemetryTab === tabId ? 'is-active' : ''}`,
            textContent: label,
            onClick: () => {
              state.telemetryTab = tabId;
              renderTelemetrySectionOnly();
            }
          }))),
          el('span', {
            className: 'fl-mono',
            style: { fontSize: '0.72rem', color: 'var(--fl-ink-secondary)' },
            textContent: `Synced ${formatRelativeTime(bundle.syncedAt)} · Source: ${bundle.source || 'extension-bridge'}`
          })
        ]),
        state.telemetryTab === 'domains'
          ? renderDomainLedgerTable(bundle)
          : state.telemetryTab === 'pages'
            ? renderSyncedPagesTable(bundle)
            : renderFlaggedStreamList(bundle)
      );
    }

    return el('section', {
      id: 'fl-ext-telemetry',
      style: {
        padding: '20px',
        borderRadius: 'var(--fl-radius-xl)',
        border: '1px solid var(--fl-border-solid)',
        background: 'var(--fl-bg-canvas)',
        display: 'flex',
        flexDirection: 'column',
        gap: '14px'
      }
    }, [
      el('div', { className: 'fl-view-header' }, [
        el('div', {}, [
          el('span', { className: 'fl-eyebrow fl-eyebrow--orange', textContent: 'CHROME EXTENSION v2 TELEMETRY BRIDGE' }),
          el('h3', { className: 'fl-serif', style: { fontSize: '1.75rem', marginTop: '2px' }, textContent: 'Browser Telemetry Importer & Live Domain Ledger' }),
          el('p', {
            style: { fontSize: '0.8125rem', color: 'var(--fl-ink-secondary)', marginTop: '3px' },
            textContent: 'Inspect pages scanned, AI detection ratios, verified primary-source proofs, misinformation warnings, and rolling EMA domain reputation locally.'
          })
        ]),
        el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' } }, headerActions)
      ]),
      ...bodyChildren
    ]);
  }

  function renderPlaygroundSection() {
    const modeBtns = [
      ['detect', 'POST /v1/detect'],
      ['trajectory', 'POST /v1/trajectory'],
      ['audit', 'POST /v1/audit-response']
    ].map(([id, label]) => el('button', {
      type: 'button',
      className: `fl-segmented-btn ${state.pgMode === id ? 'is-active' : ''}`,
      textContent: label,
      onClick: () => {
        state.pgMode = id;
        state.pgInput = JSON.stringify(PLAYGROUND_PRESETS[id].payload, null, 2);
        render();
        runPlayground(true);
      }
    }));

    const ta = el('textarea', {
      className: 'fl-textarea fl-mono',
      rows: '10',
      style: { fontSize: '0.8rem', minHeight: '200px', background: 'var(--fl-bg-white)' },
      'aria-label': 'API Playground JSON request body',
      onInput: (e) => {
        state.pgInput = e.target.value;
      }
    });
    ta.value = state.pgInput;

    return el('section', { id: 'fl-sdk-playground', style: { display: 'flex', flexDirection: 'column', gap: '12px' } }, [
      el('div', { className: 'fl-view-header' }, [
        el('div', {}, [
          el('span', { className: 'fl-eyebrow fl-eyebrow--orange', textContent: 'LIVE IN-BROWSER EXECUTION' }),
          el('h3', { className: 'fl-serif', style: { fontSize: '1.75rem', marginTop: '2px' }, textContent: 'API & SDK Playground' })
        ]),
        el('div', { className: 'fl-segmented-track' }, modeBtns)
      ]),
      el('div', { className: 'fl-playground' }, [
        el('div', { style: { display: 'flex', flexDirection: 'column', gap: '10px' } }, [
          el('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' } }, [
            el('strong', { style: { fontSize: '0.84375rem' }, textContent: `Request Payload (${PLAYGROUND_PRESETS[state.pgMode].endpoint})` }),
            el('button', {
              type: 'button',
              className: 'fl-btn fl-btn-ghost fl-btn-sm',
              textContent: 'Reset Sample',
              onClick: () => {
                state.pgInput = JSON.stringify(PLAYGROUND_PRESETS[state.pgMode].payload, null, 2);
                render();
                runPlayground(true);
              }
            })
          ]),
          ta,
          el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' } }, [
            el('button', {
              type: 'button',
              className: 'fl-btn fl-btn-orange fl-btn-sm',
              textContent: '▶ Run Live Request',
              onClick: () => runPlayground(false)
            }),
            el('span', { style: { fontSize: '0.75rem', color: 'var(--fl-ink-secondary)' }, textContent: 'Executes locally via imported freedomlabs-sdk.js (<5ms, zero network required).' })
          ]),
          el('div', { id: 'fl-pg-snippet-host' }, [buildSnippetCard()])
        ]),
        el('div', { id: 'fl-pg-output-host' }, [buildPlaygroundOutputCard()])
      ])
    ]);
  }

  function renderPricingSection() {
    const tiers = Constants.PRICING_TIERS || [];
    const currentTier = ctx.settings?.license?.tier || 'free';
    const isAnnual = state.billingCycle === 'annual';

    const licenseInput = el('input', {
      type: 'text',
      className: 'fl-input fl-mono',
      style: { maxWidth: '260px', minHeight: '36px', fontSize: '0.8rem' },
      placeholder: 'FL-PRO-DEMO-2026',
      value: state.licenseInput,
      'aria-label': 'License key',
      onInput: (e) => { state.licenseInput = e.target.value; }
    });

    return el('section', { id: 'fl-pricing-section', style: { display: 'flex', flexDirection: 'column', gap: '14px' } }, [
      el('div', { className: 'fl-view-header' }, [
        el('div', {}, [
          el('span', { className: 'fl-eyebrow', textContent: 'TRANSPARENT PLANS' }),
          el('h3', { className: 'fl-serif', style: { fontSize: '1.75rem', marginTop: '2px' }, textContent: 'Paid Tool Plans & Local License Preview' })
        ]),
        el('div', { className: 'fl-segmented-track' }, [
          el('button', {
            type: 'button',
            className: `fl-segmented-btn ${!isAnnual ? 'is-active' : ''}`,
            textContent: 'Monthly',
            onClick: () => { state.billingCycle = 'monthly'; render(); }
          }),
          el('button', {
            type: 'button',
            className: `fl-segmented-btn ${isAnnual ? 'is-active' : ''}`,
            textContent: 'Annual · Save 20%',
            onClick: () => { state.billingCycle = 'annual'; render(); }
          })
        ])
      ]),
      el('div', { className: 'fl-pricing-grid' }, tiers.map((tier) => {
        const priceLabel = isAnnual ? tier.annualLabel : tier.monthlyLabel;
        const isCurrent = currentTier === tier.id;
        return el('article', { className: `fl-pricing-card ${tier.recommended ? 'is-featured' : ''}` }, [
          el('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' } }, [
            el('h4', { className: 'fl-serif', style: { fontSize: '1.45rem' }, textContent: tier.name }),
            el('span', {
              className: `fl-badge fl-badge-xs ${tier.recommended ? 'fl-badge-orange' : isCurrent ? 'fl-badge-high' : 'fl-badge-lean'}`,
              textContent: isCurrent ? 'Active' : (tier.badge || tier.id)
            })
          ]),
          el('div', { style: { display: 'flex', alignItems: 'baseline', gap: '5px' } }, [
            el('strong', { className: 'fl-tabular', style: { fontSize: '2rem', lineHeight: '1' }, textContent: priceLabel }),
            el('span', { style: { fontSize: '0.8125rem', color: 'var(--fl-ink-secondary)' }, textContent: tier.periodLabel || '' })
          ]),
          el('p', { style: { fontSize: '0.8125rem', color: 'var(--fl-ink-secondary)', lineHeight: '1.5' }, textContent: tier.description }),
          el('ul', { style: { display: 'flex', flexDirection: 'column', gap: '6px', listStyle: 'none', flex: '1', fontSize: '0.78125rem' } }, (tier.features || []).map((f) => el('li', { style: { display: 'flex', gap: '6px' } }, [
            el('span', { style: { color: 'var(--fl-freedom-ink, #024E3A)', fontWeight: '700' }, 'aria-hidden': 'true', textContent: '✓' }),
            el('span', { textContent: f })
          ]))),
          el('button', {
            type: 'button',
            className: `fl-btn fl-btn-sm ${tier.recommended ? 'fl-btn-primary' : 'fl-btn-secondary'}`,
            style: { width: '100%' },
            textContent: isCurrent ? 'Current Plan' : (tier.id === 'enterprise' ? 'Copy Enterprise Inquiry' : tier.ctaLabel),
            disabled: isCurrent,
            onClick: () => {
              if (tier.id === 'enterprise') {
                copyToClipboard('Enterprise Inquiry: FreedomLabs VPC / Custom Lean 4 Formalization', 'Copied enterprise template');
              } else {
                activateLicense(tier.id, tier.id === 'free' ? '' : `FL-${tier.id.toUpperCase()}-DEMO-2026`);
              }
            }
          })
        ]);
      })),
      el('div', { className: 'fl-card fl-card-pad', style: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '12px', background: 'var(--fl-bg-canvas)' } }, [
        el('div', {}, [
          el('strong', { style: { fontSize: '0.875rem' }, textContent: 'Local License Key Activation (Static Preview)' }),
          el('p', { style: { fontSize: '0.78125rem', color: 'var(--fl-ink-secondary)', marginTop: '2px' }, textContent: 'Try FL-PRO-DEMO-2026 to unlock local Pro UI badges in IndexedDB without entering payment info.' })
        ]),
        el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' } }, [
          licenseInput,
          el('button', {
            type: 'button',
            className: 'fl-btn fl-btn-dark fl-btn-sm',
            textContent: 'Activate Key',
            onClick: () => activateLicense('pro', state.licenseInput || 'FL-PRO-DEMO-2026')
          }),
          currentTier !== 'free'
            ? el('button', {
                type: 'button',
                className: 'fl-btn fl-btn-ghost fl-btn-sm',
                textContent: 'Reset to Free',
                onClick: () => activateLicense('free', '')
              })
            : null
        ])
      ])
    ]);
  }

  function render() {
    if (!root) return;
    clearEl(root);
    const tier = (ctx.settings?.license?.tier || 'free').toUpperCase();

    const container = el('div', { className: 'fl-plugins-view' }, [
      el('div', { className: 'fl-view-container' }, [
        el('div', { className: 'fl-view-header' }, [
          el('div', {}, [
            el('h2', { className: 'fl-view-title', textContent: 'Plugins, Chrome Extension v2 & Developer SDK' }),
            el('p', { className: 'fl-view-subtitle', textContent: 'Install self-contained zero-dependency FreedomLabs tools everywhere you read, prompt, or build.' })
          ]),
          el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' } }, [
            el('span', { className: `fl-badge ${tier === 'FREE' ? 'fl-badge-lean' : 'fl-badge-orange'}`, textContent: `Plan: ${tier}` }),
            el('button', {
              type: 'button',
              className: 'fl-btn fl-btn-secondary fl-btn-sm',
              textContent: 'Extension Telemetry',
              onClick: () => root?.querySelector('#fl-ext-telemetry')?.scrollIntoView({ behavior: 'smooth' })
            }),
            el('button', {
              type: 'button',
              className: 'fl-btn fl-btn-secondary fl-btn-sm',
              textContent: 'API Playground',
              onClick: () => root?.querySelector('#fl-sdk-playground')?.scrollIntoView({ behavior: 'smooth' })
            }),
            el('button', {
              type: 'button',
              className: 'fl-btn fl-btn-ghost fl-btn-sm',
              textContent: 'Pricing Tiers',
              onClick: () => root?.querySelector('#fl-pricing-section')?.scrollIntoView({ behavior: 'smooth' })
            })
          ])
        ]),
        renderPluginCards(),
        el('div', { id: 'fl-ext-telemetry-host' }, [renderExtensionTelemetrySection()]),
        renderPlaygroundSection(),
        renderPricingSection()
      ])
    ]);

    root.appendChild(container);
  }

  return {
    async mount(container, payload = {}) {
      root = container;
      state.telemetry = ctx.getExtensionTelemetry?.() || readFallbackTelemetryFromLS();

      if (payload?.mode && PLAYGROUND_PRESETS[payload.mode]) {
        state.pgMode = payload.mode;
        state.pgInput = JSON.stringify(PLAYGROUND_PRESETS[payload.mode].payload, null, 2);
      }

      if (!telemetryEventHandler) {
        telemetryEventHandler = (ev) => {
          state.telemetry = ev?.detail ?? ctx.getExtensionTelemetry?.() ?? readFallbackTelemetryFromLS();
          if (root) renderTelemetrySectionOnly();
        };
        window.addEventListener(EXT_TELEMETRY_EVENT, telemetryEventHandler);
      }

      render();
      hydrateExtensionManifest();
      await runPlayground(true);

      if (payload?.section === 'pricing') {
        root?.querySelector('#fl-pricing-section')?.scrollIntoView({ behavior: 'smooth' });
      } else if (payload?.extSync || payload?.section === 'telemetry') {
        root?.querySelector('#fl-ext-telemetry')?.scrollIntoView({ behavior: 'smooth' });
      }
    },
    update(nextCtx) {
      ctx = nextCtx;
      state.telemetry = ctx.getExtensionTelemetry?.() || readFallbackTelemetryFromLS();
      render();
    },
    unmount() {
      if (telemetryEventHandler) {
        window.removeEventListener(EXT_TELEMETRY_EVENT, telemetryEventHandler);
        telemetryEventHandler = null;
      }
      root = null;
    }
  };
}


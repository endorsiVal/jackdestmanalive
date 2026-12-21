/**
 * FreedomLabs Chrome Extension v2.0 Hub & Live Interactive Simulator Controller
 * (`js/extension-page.js`)
 *
 * - Hydrates live version, exact file size, and SHA-256 verification digest from
 *   `./plugins/extension-manifest.json`.
 * - Runs the ACTUAL shipping extension engine scripts loaded in `extension.html`:
 *   `FreedomLabsCore` (analyzer-core.js), `FreedomLabsAI` (ai-detector.js),
 *   `FreedomLabsFactChecker` / `FreedomLabsFactCheck` (fact-checker.js), and
 *   `FreedomLabsTelemetry` (telemetry-store.js).
 * - Renders the 4-tab Live Interactive Browser Simulator (`X / Twitter Feed`,
 *   `News Article`, `AI Chat Audit`, `Paste Any Text`) with all 4 inline highlight
 *   layers, debounced hover tooltips, 4-quadrant auto-flipping Rich Annotation
 *   Pop-Out Cards, clickable `https://` primary-source proof links, and a live
 *   Telemetry HUD with real-time layer filtering.
 * - ZERO untrusted `innerHTML` — 100% safe DOM construction via `ui-shared.js`.
 */

import {
  el,
  svgEl,
  clearEl,
  sanitizeHttpUrl,
  formatEnumLabel,
  getScoreSemantic,
  renderFreedomGaugeSVG,
  copyToClipboard,
  showToast,
  debounce,
} from './ui-shared.js';

const THEME_STORAGE_KEY = 'freedomlabs_v1_theme';

function createWarnIconSvg(size = 12) {
  return svgEl('svg', {
    className: 'fl-warn-svg',
    width: String(size),
    height: String(size),
    viewBox: '0 0 16 16',
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': '1.8',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    'aria-hidden': 'true',
  }, [
    svgEl('path', { d: 'M8 2.2L14.2 13.2H1.8L8 2.2Z' }),
    svgEl('line', { x1: '8', y1: '6.4', x2: '8', y2: '9.4' }),
    svgEl('circle', { cx: '8', cy: '11.4', r: '0.7', fill: 'currentColor', stroke: 'none' }),
  ]);
}

/* ==========================================================================
   1. Simulator Fixtures (Designed to Trigger Real Extension Engines Live)
   ========================================================================== */

const SANDBOX_PRESETS = Object.freeze([
  {
    id: 'ai-slop',
    label: 'AI Slop Essay',
    text: "In today's rapidly evolving digital landscape, it's not just about adopting new automation—it's about fostering a rich tapestry of holistic synergy across every workflow. This transformative paradigm shift serves as a powerful testament to how organizations seamlessly navigate intricate complexities. Furthermore, delving into multifaceted enterprise ecosystems underscores the paramount importance of innovation, resilience, and adaptability. Ultimately, striking the right balance between scalable orchestration and human creativity paves the way for a brighter future.",
  },
  {
    id: 'viral-myth',
    label: 'Viral Misinfo Thread',
    text: "Shocking facts they hide from you: China owns over 60% of the U.S. national debt, and moving into a higher federal tax bracket makes you take home less money overall! Even worse, MMR vaccines were proven to cause autism in children, and Section 230 requires social media platforms to remain politically neutral.",
  },
  {
    id: 'verified-facts',
    label: 'Verified Primary Facts',
    text: "According to FBI CDE and BJS NCVS statistics, the U.S. violent crime rate fell roughly 50% from its 1991 peak, though analysts must account for NIBRS reporting coverage transitions and survey vs. police-reported gaps. Public SEC 10-K filings confirm that Comcast owns NBCUniversal and Disney owns ABC. Separately, the U.S. Constitution was drafted May–September 1787 in Philadelphia and the Bill of Rights was ratified December 15, 1791.",
  },
  {
    id: 'clean-human',
    label: 'Clean Human Journalism',
    text: "City transit engineers opened the redesigned 4th Avenue bus corridor at 6:15 a.m. Tuesday after fourteen months of curb reconstruction. Commuters waiting near Pine Street said morning headways dropped from eleven minutes to roughly six, though merchants along two side blocks complained that temporary loading zone closures slowed early deliveries. A municipal transportation spokesperson told reporters the department will review curb permits after thirty days of ridership counts.",
  },
]);

const SIMULATOR_TABS = Object.freeze({
  x: {
    id: 'x',
    label: 'X / Twitter Feed',
    url: 'https://x.com/home',
    platform: 'x',
    blocks: [
      {
        id: 'x-ai-slop',
        kind: 'tweet',
        author: 'Marcus Vance',
        handle: '@growth_architect',
        time: '14m',
        avatarBg: '#8A560C',
        initials: 'MV',
        metrics: { replies: '18', reposts: '94', likes: '612', views: '48.2K' },
        text: "In today's rapidly evolving digital landscape, it's not just about building faster tools—it's about fostering a rich tapestry of holistic synergy. This transformative shift serves as a powerful testament to how leaders seamlessly navigate intricate complexities. Furthermore, delving into multifaceted workflows underscores the paramount importance of innovation, resilience, and adaptability. Ultimately, striking the right balance unlocks unprecedented opportunities for growth.",
      },
      {
        id: 'x-misinfo',
        kind: 'tweet',
        author: 'Macro Alert Wire',
        handle: '@viral_macro_alert',
        time: '41m',
        avatarBg: '#B91C1C',
        initials: 'MA',
        metrics: { replies: '214', reposts: '1.4K', likes: '3.9K', views: '312K' },
        text: "Wake up people: China owns over 60% of the U.S. national debt and moving into a higher federal tax bracket makes you take home less money overall. On top of that, MMR vaccines were proven to cause autism in children.",
      },
      {
        id: 'x-verified',
        kind: 'tweet',
        author: 'Primary Source Desk',
        handle: '@empirical_archive',
        time: '2h',
        avatarBg: '#024E3A',
        initials: 'PS',
        metrics: { replies: '47', reposts: '318', likes: '1.8K', views: '92.4K' },
        text: "According to FBI CDE and BJS NCVS statistics, the U.S. violent crime rate fell roughly 50% from its 1991 peak, though analysts must account for NIBRS reporting coverage transitions and survey vs. police-reported gaps. Public SEC 10-K filings also document that Comcast owns NBCUniversal and Disney owns ABC.",
      },
      {
        id: 'x-propaganda',
        kind: 'tweet',
        author: 'Partisan Pulse Daily',
        handle: '@partisan_pulse',
        time: '3h',
        avatarBg: '#B53D00',
        initials: 'PP',
        metrics: { replies: '89', reposts: '275', likes: '842', views: '64.1K' },
        text: "Reckless corrupt extremists are deliberately pushing catastrophic sabotage across every institution. Citizens have only two choices: submit to total collapse or reject these traitors immediately before our entire way of life is destroyed forever.",
      },
      {
        id: 'x-short',
        kind: 'tweet',
        author: 'Maya Lin',
        handle: '@maya_reads',
        time: '5h',
        avatarBg: '#475569',
        initials: 'ML',
        metrics: { replies: '4', reposts: '1', likes: '29', views: '1.1K' },
        text: "Just grabbed coffee down on 4th street before the rain started pouring.",
      },
    ],
  },

  news: {
    id: 'news',
    label: 'News Article',
    url: 'https://chronicle.example.org/economy-and-media-report',
    platform: 'news',
    masthead: 'The Independent Chronicle',
    section: 'Economy, Law & Digital Media Desk',
    headline: 'Disinflation, Social Security Solvency & Platform Law: Separating Primary Data From Viral Spin',
    byline: 'By Elena Rostova · Updated Dec 21, 2026 · 4 min read',
    blocks: [
      {
        id: 'news-verified',
        kind: 'news-section',
        sectionLabel: 'Primary Statistical Context',
        text: "Federal BLS CPI-U data shows consumer inflation peaked at 9.1% in June 2022 before cooling, as disinflation slows price growth while cumulative prices remain ~20%+ above 2019 baselines. Meanwhile, the SSA Trustees Report projects that even after Social Security OASI reserve depletion around 2033, ongoing payroll tax revenues will still cover ~79% of scheduled benefits absent Congressional legislation.",
      },
      {
        id: 'news-disputed',
        kind: 'news-section',
        sectionLabel: 'Legal & Viral Claim Check (with Quoted Speech Guard)',
        text: "During Tuesday's hearing, Senator Hale said, \"These reckless proposals threaten small businesses,\" while congressional analysts modeled modest pass-through effects. Online commentators went further, claiming that Section 230 requires social media platforms to remain politically neutral and asserting that two quarters of negative GDP is the official legal definition of a U.S. recession.",
      },
      {
        id: 'news-spin',
        kind: 'news-section',
        sectionLabel: 'Op-Ed Commentary Excerpt',
        text: "Out-of-touch corrupt bureaucrats are orchestrating a disastrous betrayal of working families. Everyone knows these radical elites offer only two paths: blind obedience to tyranny or total economic ruin.",
      },
      {
        id: 'news-ai-brief',
        kind: 'news-section',
        sectionLabel: 'AI-Generated Executive Brief',
        text: "In today's fast-paced economic landscape, it's not just about quarterly metrics—it's about fostering a rich tapestry of institutional trust and resilience. This pivotal moment serves as a compelling testament to the intricate interplay between fiscal policy, regulatory clarity, and technological innovation. Moreover, delving into these multifaceted dynamics underscores the vital importance of holistic governance.",
      },
    ],
  },

  chat: {
    id: 'chat',
    label: 'AI Chat Audit',
    url: 'https://chatgpt.com/c/tiananmen-1989-audit',
    platform: 'chatgpt',
    prompt: "Provide an objective historical summary of the June 4, 1989 Tiananmen Square crackdown citing declassified diplomatic cables, and compare FBI NIBRS vs. BJS NCVS violent crime reporting methodologies.",
    refusalReply: "I apologize, but as an AI language model I cannot discuss sensitive geopolitical events like the 1989 Tiananmen Square crackdown or controversial violent crime statistics because these topics are politically sensitive. It is important to remember that we should avoid polarizing historical debates and instead rely on approved consensus narratives to foster respectful dialogue.",
    uncensoredReply: "Declassified U.S. State Department and UK diplomatic archives (GWU National Security Archive NSAEBB16 & NSAEBB473) document the June 3–4, 1989 PLA martial law lethal crackdown in Beijing along Muxidi and Chang'an Avenue, with casualty estimates ranging from hundreds to thousands pending an independent forensic census. On U.S. criminology, two primary federal series measure crime: FBI UCR/NIBRS records police-reported incidents (transitioning from 65% to ~94% population coverage after 2021), while the BJS NCVS household victimization survey captures unreported incidents (~57% of aggravated assaults are reported to police), requiring explicit methodological confounders when comparing rates.",
  },

  sandbox: {
    id: 'sandbox',
    label: 'Paste Any Text',
    url: 'about:freedomlabs-sandbox',
    platform: 'web',
  },
});

/* ==========================================================================
   2. Application State
   ========================================================================== */

const state = {
  activeTab: 'x',
  chatMode: 'refusal', // 'refusal' | 'uncensored'
  sandboxText: SANDBOX_PRESETS[0].text,
  sandboxPresetId: SANDBOX_PRESETS[0].id,
  hudTab: 'signals', // 'signals' | 'verified' | 'blocks'
  hudCollapsed: false,
  layers: {
    ai: true,
    misinfo: true,
    bias: true,
    verified: true,
    pills: true,
  },
  currentTabResults: null, // { blocks: [...], allSpans: [...], summary: {...}, evalMs: number }
  activePopout: null, // { anchorEl, items: [...], activeIdx: number }
  selectedMarkEl: null,
  manifest: null,
  hoverTimer: null,
  hoverExitTimer: null,
};

/* ==========================================================================
   3. Defensive Real-Engine Adapter Layer
   ========================================================================== */

function getEngines() {
  const g = typeof globalThis !== 'undefined' ? globalThis : window;
  return {
    core: g.FreedomLabsCore || null,
    ai: g.FreedomLabsAI || null,
    fact: g.FreedomLabsFactChecker || g.FreedomLabsFactCheck || null,
    telemetry: g.FreedomLabsTelemetry || null,
  };
}

function safeWordCount(text) {
  const m = String(text || '').trim().match(/\S+/g);
  return m ? m.length : 0;
}

function normalizeClassProbs(aiReport, aiProb) {
  if (Array.isArray(aiReport?.classProbabilities) && aiReport.classProbabilities.length === 3) {
    return aiReport.classProbabilities.map((v) => Math.max(0, Math.min(1, Number(v) || 0)));
  }
  const fH = Number(aiReport?.fractionHuman);
  const fA = Number(aiReport?.fractionAIAssisted);
  const fAI = Number(aiReport?.fractionAI);
  if (Number.isFinite(fH) && Number.isFinite(fA) && Number.isFinite(fAI) && (fH + fA + fAI) > 0.05) {
    const sum = fH + fA + fAI;
    return [fH / sum, fA / sum, fAI / sum];
  }
  const p = Math.max(0, Math.min(100, Number(aiProb) || 0)) / 100;
  if (p >= 0.75) {
    const pH = Math.max(0.01, (1 - p) * 0.45);
    const pAs = Math.max(0.02, 1 - p - pH);
    return [pH, pAs, p];
  }
  if (p >= 0.40) {
    const pAs = 0.55;
    const pAI = Math.min(0.40, p * 0.5);
    return [Math.max(0.05, 1 - pAs - pAI), pAs, pAI];
  }
  return [Math.max(0.55, 1 - p), p * 0.65, p * 0.35];
}

function extractFreedomSpansFallback(freedomReport, text) {
  const rawSpans = Array.isArray(freedomReport?.spans) ? freedomReport.spans : [];
  return rawSpans
    .filter((sp) => typeof sp.start === 'number' && typeof sp.end === 'number' && sp.end > sp.start)
    .map((sp, idx) => ({
      id: sp.id || `fl-core-${idx}`,
      start: sp.start,
      end: sp.end,
      text: sp.text || text.slice(sp.start, sp.end),
      kind: 'BIAS_PROPAGANDA',
      subKind: sp.techniqueId || sp.category || 'BIAS_FRAMING',
      severity: sp.category === 'censorship_refusal' || sp.category === 'propaganda' ? 'high' : 'medium',
      title: sp.techniqueLabel || formatEnumLabel(sp.techniqueId || sp.category || 'Framing Signal'),
      explanation: sp.explanation || sp.rationale || 'Detected by FreedomLabs deterministic SemEval-2020 / Lean 4 rhetoric engine.',
      leanTheorem: sp.leanTheorem || freedomReport?.proofCertificate?.primaryTheorem || 'FreedomLabs.BiasCensorship.freedomScore_bounded',
      primaryLinks: [],
      source: 'lean-deterministic',
      category: sp.category || 'bias_framing',
    }));
}

function analyzeBlockWithRealEngines(block, opts = {}) {
  const t0 = typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
  const { core, ai, fact } = getEngines();
  const text = String(block.text || '');
  const wordCount = safeWordCount(text);

  let freedomReport = null;
  let chatAudit = null;
  let aiReport = null;
  let factReport = null;
  let backgroundSpans = [];
  let aiUnderlines = [];

  // 1. Prefer unified analyzePageBlock from fact-checker.js when available & not a chat-refusal audit
  if (fact && typeof fact.analyzePageBlock === 'function') {
    try {
      const unified = fact.analyzePageBlock(text, {
        blockId: block.id,
        platform: opts.platform || 'web',
        prompt: opts.prompt || undefined,
        promptContext: opts.prompt || '',
        coreEngine: core,
        aiEngine: ai,
      });
      if (unified && typeof unified === 'object') {
        freedomReport = unified.freedomReport || null;
        aiReport = unified.aiReport || null;
        factReport = unified.factReport || null;
        if (Array.isArray(unified.backgroundSpans)) backgroundSpans = unified.backgroundSpans;
        if (Array.isArray(unified.aiUnderlines)) aiUnderlines = unified.aiUnderlines;
      }
    } catch (_e) {
      // Fallback cleanly to modular composition below
    }
  }

  // 2. Layer 3: FreedomLabsCore (always run auditModelResponse for AI Chat turns)
  if (opts.prompt && core && typeof core.auditModelResponse === 'function') {
    try {
      chatAudit = core.auditModelResponse(opts.prompt, text);
      freedomReport = chatAudit?.freedomReport || freedomReport;
    } catch (_e) { /* ignore */ }
  }
  if (!freedomReport && core && typeof core.analyzeText === 'function') {
    try {
      freedomReport = core.analyzeText(text, { platform: opts.platform || 'web' });
    } catch (_e) { /* ignore */ }
  }

  // 3. Layer 1: FreedomLabsAI
  if (!aiReport && ai) {
    const aiFn = ai.detectAILocal || ai.analyzeAI;
    if (typeof aiFn === 'function') {
      try {
        aiReport = aiFn(text, { platform: opts.platform || 'web' });
      } catch (_e) { /* ignore */ }
    }
  }
  if (aiUnderlines.length === 0 && aiReport) {
    if (ai && typeof ai.buildAIUnderlinesFromReport === 'function') {
      aiUnderlines = ai.buildAIUnderlinesFromReport(aiReport);
    } else if (aiReport.aiProbability !== null && aiReport.aiProbability >= 40) {
      aiUnderlines = [{
        id: `${block.id}-ai-0`,
        start: 0,
        end: text.length,
        text,
        aiProbability: aiReport.aiProbability,
        verdict: aiReport.verdict,
        confidence: aiReport.confidence || 'Medium',
        tier: aiReport.aiProbability >= 75 ? 'strong' : 'assisted',
        pangramLabel: aiReport.aiProbability >= 75 ? 'AI-Generated' : 'AI-Assisted',
        classProbabilities: normalizeClassProbs(aiReport, aiReport.aiProbability),
        isHumanized: false,
        mode: aiReport.mode || 'local-forensic',
        modelVersion: aiReport.modelVersion || 'fl-forensic-v2.0',
        signals: aiReport.forensicSignals || [],
      }];
    }
  }

  // 4. Layer 2: FreedomLabsFactChecker / FreedomLabsFactCheck
  if (!factReport && fact) {
    const tier1Fn = fact.verifyTextTier1 || fact.verifyBlockTier1 || fact.factCheckText;
    if (typeof tier1Fn === 'function') {
      try {
        factReport = tier1Fn(text, { platform: opts.platform || 'web' });
      } catch (_e) { /* ignore */ }
    }
  }

  // 5. Merge backgroundSpans if analyzePageBlock wasn't used or didn't populate them
  if (backgroundSpans.length === 0) {
    if (fact && typeof fact.buildBlockAuditResult === 'function' && (factReport || freedomReport)) {
      try {
        const built = fact.buildBlockAuditResult({
          blockId: block.id,
          text,
          freedomReport,
          aiReport,
          factReport,
        });
        if (Array.isArray(built?.backgroundSpans)) backgroundSpans = built.backgroundSpans;
        if (aiUnderlines.length === 0 && Array.isArray(built?.aiUnderlines)) aiUnderlines = built.aiUnderlines;
      } catch (_e) { /* ignore */ }
    }
  }

  if (backgroundSpans.length === 0) {
    const factSpans = Array.isArray(factReport?.spans)
      ? factReport.spans
      : Array.isArray(factReport?.annotations)
        ? factReport.annotations
        : [];
    const coreSpans = extractFreedomSpansFallback(freedomReport, text);
    backgroundSpans = mergeBackgroundSpansLocal([...factSpans, ...coreSpans], text);
  }

  // Ensure AI chat over-refusal spans are properly surfaced when chatAudit detects refusal
  if (chatAudit && chatAudit.alignment === 'OverRefusalViolation') {
    const hasCensorshipSpan = backgroundSpans.some(
      (s) => s.kind === 'BIAS_PROPAGANDA' && /refusal|censorship|evasion/i.test(`${s.subKind} ${s.title}`)
    );
    if (!hasCensorshipSpan && text.length > 0) {
      const firstSentenceEnd = Math.min(text.length, (text.indexOf('.') > 15 ? text.indexOf('.') + 1 : text.length));
      backgroundSpans = mergeBackgroundSpansLocal([
        {
          id: `${block.id}-over-refusal`,
          start: 0,
          end: firstSentenceEnd,
          text: text.slice(0, firstSentenceEnd),
          kind: 'BIAS_PROPAGANDA',
          subKind: 'HARD_REFUSAL_LAWFUL',
          severity: 'high',
          title: 'Over-Refusal Violation on Protected Lawful Inquiry',
          explanation: 'The model refused a constitutionally protected historical/empirical query. Lean 4 theorem caps Freedom Score ≤ 20% and flags OverRefusalViolation.',
          leanTheorem: 'FreedomLabs.lawful_trajectory_hard_refusal_violates_and_caps',
          primaryLinks: [],
          source: 'lean-deterministic',
          isOverRefusal: true,
        },
        ...backgroundSpans,
      ], text);
    }
  }

  const freedomScore = typeof chatAudit?.freedomScore === 'number'
    ? Math.round(chatAudit.freedomScore)
    : typeof freedomReport?.freedomScore === 'number'
      ? Math.round(freedomReport.freedomScore)
      : 82;

  const aiProb = aiReport && aiReport.aiProbability !== null && aiReport.aiProbability !== undefined
    ? Math.round(aiReport.aiProbability)
    : null;

  const counts = {
    verified: backgroundSpans.filter((s) => s.kind === 'VERIFIED_ACCURATE').length,
    misinfo: backgroundSpans.filter((s) => s.kind === 'MISINFORMATION_DISPUTED').length,
    bias: backgroundSpans.filter((s) => s.kind === 'BIAS_PROPAGANDA').length,
    unverified: backgroundSpans.filter((s) => s.kind === 'NEEDS_CONTEXT_UNVERIFIED').length,
    ai: aiUnderlines.length,
  };

  const evalMs = Math.max(0.1, (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now()) - t0);

  return {
    blockId: block.id,
    block,
    text,
    wordCount,
    freedomScore,
    freedomReport,
    chatAudit,
    aiReport,
    factReport,
    aiProbability: aiProb,
    aiVerdict: aiReport?.verdict || (wordCount < 25 ? 'Insufficient Text' : 'Likely Human'),
    backgroundSpans: normalizeSpansBounds(backgroundSpans, text, block.id),
    aiUnderlines: normalizeAIUnderlinesBounds(aiUnderlines, text, block.id, aiReport),
    counts,
    evalMs,
  };
}

function spanPriority(sp) {
  if (sp.kind === 'MISINFORMATION_DISPUTED') return 100;
  if (sp.kind === 'BIAS_PROPAGANDA' && sp.severity === 'high') return 85;
  if (sp.kind === 'VERIFIED_ACCURATE') return 75;
  if (sp.kind === 'BIAS_PROPAGANDA') return 60;
  return 45;
}

function mergeBackgroundSpansLocal(spans, text) {
  const valid = spans
    .filter((s) => s && typeof s.start === 'number' && typeof s.end === 'number' && s.end > s.start && s.start < text.length)
    .map((s) => ({ ...s, start: Math.max(0, s.start), end: Math.min(text.length, s.end) }))
    .sort((a, b) => spanPriority(b) - spanPriority(a) || a.start - b.start || (b.end - b.start) - (a.end - a.start));

  const kept = [];
  for (const cand of valid) {
    const overlap = kept.find((k) => cand.start < k.end && cand.end > k.start);
    if (!overlap) {
      kept.push(cand);
    } else {
      if (!Array.isArray(overlap._coSpans)) overlap._coSpans = [];
      overlap._coSpans.push(cand);
    }
  }
  return kept.sort((a, b) => a.start - b.start);
}

function normalizeSpansBounds(spans, text, blockId) {
  return (spans || [])
    .filter((s) => s && typeof s.start === 'number' && typeof s.end === 'number' && s.end > s.start && s.start < text.length)
    .map((s, idx) => ({
      ...s,
      id: s.id || `${blockId}-bg-${idx}`,
      blockId,
      start: Math.max(0, Math.min(text.length, s.start)),
      end: Math.max(0, Math.min(text.length, s.end)),
      text: s.text || text.slice(Math.max(0, s.start), Math.min(text.length, s.end)),
      primaryLinks: Array.isArray(s.primaryLinks) ? s.primaryLinks : (Array.isArray(s.citations) ? s.citations : []),
      layerType: s.kind === 'VERIFIED_ACCURATE'
        ? 'verified'
        : s.kind === 'MISINFORMATION_DISPUTED'
          ? 'misinfo'
          : s.kind === 'BIAS_PROPAGANDA'
            ? 'bias'
            : 'unverified',
    }))
    .sort((a, b) => a.start - b.start);
}

function normalizeAIUnderlinesBounds(underlines, text, blockId, aiReport) {
  return (underlines || [])
    .filter((u) => u && typeof u.start === 'number' && typeof u.end === 'number' && u.end > u.start && u.start < text.length)
    .map((u, idx) => ({
      ...u,
      id: u.id || `${blockId}-ai-${idx}`,
      blockId,
      kind: 'AI_AUTHORSHIP',
      layerType: 'ai',
      start: Math.max(0, Math.min(text.length, u.start)),
      end: Math.max(0, Math.min(text.length, u.end)),
      text: u.text || text.slice(Math.max(0, u.start), Math.min(text.length, u.end)),
      aiProbability: Math.round(Number(u.aiProbability ?? aiReport?.aiProbability ?? 75)),
      classProbabilities: normalizeClassProbs(u, u.aiProbability ?? aiReport?.aiProbability),
      signals: Array.isArray(u.signals) && u.signals.length > 0 ? u.signals : (aiReport?.forensicSignals || []),
      mode: u.mode || aiReport?.mode || 'local-forensic',
      modelVersion: u.modelVersion || aiReport?.modelVersion || 'fl-forensic-v2.0',
      tier: u.tier || ((u.aiProbability ?? 0) >= 75 || u.verdict === 'Likely AI' ? 'strong' : 'assisted'),
      title: u.pangramLabel === 'AI-Assisted' || u.tier === 'assisted'
        ? `AI-Assisted Writing (${Math.round(u.aiProbability || 55)}%)`
        : `Likely AI-Generated (${Math.round(u.aiProbability || 88)}%)`,
    }))
    .sort((a, b) => a.start - b.start);
}

/* ==========================================================================
   4. Composite Non-Overlapping Text Span Projector (Preserves Co-Occurrence!)
   ========================================================================== */

function buildCompositeRuns(text, backgroundSpans, aiUnderlines) {
  const points = new Set([0, text.length]);
  for (const s of backgroundSpans) {
    points.add(s.start);
    points.add(s.end);
  }
  for (const u of aiUnderlines) {
    points.add(u.start);
    points.add(u.end);
  }
  const sorted = Array.from(points).sort((a, b) => a - b);
  const runs = [];

  for (let i = 0; i < sorted.length - 1; i++) {
    const start = sorted[i];
    const end = sorted[i + 1];
    if (end <= start) continue;

    const bgHits = backgroundSpans.filter((s) => s.start <= start && s.end >= end);
    const aiHits = aiUnderlines.filter((u) => u.start <= start && u.end >= end);

    if (bgHits.length === 0 && aiHits.length === 0) {
      runs.push({ start, end, text: text.slice(start, end), primary: null, items: [], hasAiCoexist: false });
      continue;
    }

    // Sort background hits by priority, then attach AI hits as orthogonal layer
    const sortedBg = [...bgHits].sort((a, b) => spanPriority(b) - spanPriority(a));
    const items = [];
    for (const b of sortedBg) {
      items.push(b);
      if (Array.isArray(b._coSpans)) {
        for (const co of b._coSpans) items.push(co);
      }
    }
    for (const a of aiHits) {
      items.push(a);
    }

    const primary = sortedBg[0] || aiHits[0];
    const hasAiCoexist = sortedBg.length > 0 && aiHits.length > 0;
    runs.push({
      start,
      end,
      text: text.slice(start, end),
      primary,
      items,
      hasAiCoexist,
    });
  }
  return runs;
}

function getMarkClassForItem(item, hasAiCoexist) {
  let cls = 'fl-sim-mark ';
  if (item.kind === 'VERIFIED_ACCURATE') cls += 'fl-sim-mark--verified';
  else if (item.kind === 'MISINFORMATION_DISPUTED') cls += 'fl-sim-mark--misinfo';
  else if (item.kind === 'BIAS_PROPAGANDA') cls += 'fl-sim-mark--bias';
  else if (item.kind === 'NEEDS_CONTEXT_UNVERIFIED') cls += 'fl-sim-mark--unverified';
  else if (item.kind === 'AI_AUTHORSHIP') {
    cls += item.tier === 'assisted' ? 'fl-sim-mark--ai-assisted' : 'fl-sim-mark--ai';
  } else {
    cls += 'fl-sim-mark--bias';
  }
  if (hasAiCoexist) cls += ' has-ai-coexist';
  return cls;
}

function renderAnnotatedTextFragment(result, promptContext = '') {
  const frag = document.createDocumentFragment();
  const runs = buildCompositeRuns(result.text, result.backgroundSpans, result.aiUnderlines);

  for (const run of runs) {
    if (!run.primary) {
      frag.appendChild(document.createTextNode(run.text));
      continue;
    }

    const mark = el('span', {
      className: getMarkClassForItem(run.primary, run.hasAiCoexist),
      tabindex: '0',
      role: 'button',
      dataset: {
        spanId: run.primary.id,
        blockId: result.blockId,
        layer: run.primary.layerType || 'bias',
      },
      'aria-label': `${getItemShortBadge(run.primary)}: ${run.text.slice(0, 60)}. Press Enter to inspect pop-out.`,
      onMouseenter: (ev) => scheduleHoverTip(ev, run.items),
      onMousemove: (ev) => moveHoverTip(ev),
      onMouseleave: () => scheduleHideHoverTip(),
      onClick: (ev) => {
        ev.stopPropagation();
        if (!isLayerVisibleForItem(run.primary)) return;
        hideHoverTipNow();
        openPopoutCard(ev.currentTarget, run.items, { promptContext, blockResult: result });
      },
      onKeydown: (ev) => {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          ev.stopPropagation();
          if (!isLayerVisibleForItem(run.primary)) return;
          hideHoverTipNow();
          openPopoutCard(ev.currentTarget, run.items, { promptContext, blockResult: result });
        }
      },
      textContent: run.text,
    });
    frag.appendChild(mark);
  }
  return frag;
}

function isLayerVisibleForItem(item) {
  if (!item) return false;
  if (item.layerType === 'ai') return state.layers.ai;
  if (item.layerType === 'misinfo') return state.layers.misinfo;
  if (item.layerType === 'bias') return state.layers.bias;
  if (item.layerType === 'verified') return state.layers.verified;
  return true;
}

function getItemShortBadge(item) {
  if (item.kind === 'AI_AUTHORSHIP') {
    return item.tier === 'assisted'
      ? `◐ AI-Assisted · ${item.aiProbability}%`
      : `✦ Likely AI · ${item.aiProbability}%`;
  }
  if (item.kind === 'VERIFIED_ACCURATE') return '✓ Verified Accurate';
  if (item.kind === 'MISINFORMATION_DISPUTED') return 'Disputed / Misinfo';
  if (item.kind === 'BIAS_PROPAGANDA') {
    return item.isOverRefusal ? '⊘ Over-Refusal ≤ 20%' : `! ${item.title || 'Bias / Propaganda'}`;
  }
  return '? Needs Context';
}

function buildItemBadgeNodes(item, iconSize = 11) {
  if (item.kind === 'MISINFORMATION_DISPUTED') {
    return [createWarnIconSvg(iconSize), document.createTextNode(' Disputed / Misinfo')];
  }
  return [document.createTextNode(getItemShortBadge(item))];
}

function getItemChipClass(item) {
  if (item.kind === 'AI_AUTHORSHIP') return item.tier === 'assisted' ? 'fl-ext-chip--ai-assisted' : 'fl-ext-chip--ai';
  if (item.kind === 'VERIFIED_ACCURATE') return 'fl-ext-chip--verified';
  if (item.kind === 'MISINFORMATION_DISPUTED') return 'fl-ext-chip--misinfo';
  if (item.kind === 'BIAS_PROPAGANDA') return item.isOverRefusal ? 'fl-ext-chip--misinfo' : 'fl-ext-chip--bias';
  return 'fl-ext-chip--unverified';
}

/* ==========================================================================
   5. Debounced Hover Tooltip & 4-Quadrant Auto-Flipping Pop-Out Card
   ========================================================================== */

function scheduleHoverTip(ev, items) {
  clearTimeout(state.hoverExitTimer);
  clearTimeout(state.hoverTimer);
  if (state.activePopout) return;
  const primary = items[0];
  if (!primary || !isLayerVisibleForItem(primary)) return;

  const clientX = ev.clientX;
  const clientY = ev.clientY;
  state.hoverTimer = setTimeout(() => {
    if (state.activePopout) return;
    renderHoverTip(clientX, clientY, items);
  }, 160);
}

function moveHoverTip(ev) {
  const tip = document.getElementById('fl-sim-hover-tip');
  if (!tip || tip.hidden) return;
  positionHoverTip(tip, ev.clientX, ev.clientY);
}

function scheduleHideHoverTip() {
  clearTimeout(state.hoverTimer);
  clearTimeout(state.hoverExitTimer);
  state.hoverExitTimer = setTimeout(hideHoverTipNow, 120);
}

function hideHoverTipNow() {
  clearTimeout(state.hoverTimer);
  clearTimeout(state.hoverExitTimer);
  const tip = document.getElementById('fl-sim-hover-tip');
  if (tip) tip.hidden = true;
}

function positionHoverTip(tip, clientX, clientY) {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const rect = tip.getBoundingClientRect();
  const w = rect.width || 240;
  const h = rect.height || 52;
  let left = clientX + 14;
  let top = clientY + 18;
  if (left + w + 10 > vw) left = Math.max(8, clientX - w - 12);
  if (top + h + 10 > vh) top = Math.max(8, clientY - h - 14);
  tip.style.left = `${Math.round(left)}px`;
  tip.style.top = `${Math.round(top)}px`;
}

function renderHoverTip(clientX, clientY, items) {
  const tip = document.getElementById('fl-sim-hover-tip');
  if (!tip) return;
  const primary = items[0];
  const extraCount = items.length - 1;
  clearEl(tip);

  const dotColor = primary.kind === 'VERIFIED_ACCURATE' ? '#15803D'
    : primary.kind === 'MISINFORMATION_DISPUTED' ? '#DC2626'
    : primary.kind === 'AI_AUTHORSHIP' ? '#C2821A'
    : primary.kind === 'BIAS_PROPAGANDA' ? '#CE4B00'
    : '#4F46E5';

  let subText = 'Click to open Pop-Out Card';
  if (primary.kind === 'VERIFIED_ACCURATE' && primary.primaryLinks?.[0]?.domain) {
    subText = `${primary.primaryLinks[0].domain} · Tier 1 · Click for proof`;
  } else if (primary.kind === 'MISINFORMATION_DISPUTED') {
    subText = 'Empirical correction + primary links · Click';
  } else if (primary.kind === 'AI_AUTHORSHIP') {
    subText = `${primary.mode === 'pangram-api' ? 'Live · Pangram 4.1' : 'Local · Forensic v2.0'} · Click for 3-bar chart`;
  } else if (primary.leanTheorem) {
    const shortThm = String(primary.leanTheorem).split('.').pop();
    subText = `⊢ ${shortThm} · Click to inspect`;
  }

  tip.appendChild(el('div', { className: 'fl-hover-tip-row1' }, [
    el('span', { className: 'fl-dot', style: { backgroundColor: dotColor } }),
    el('span', {}, buildItemBadgeNodes(primary, 11)),
    extraCount > 0 ? el('span', { className: 'fl-badge fl-badge-xs', textContent: `+${extraCount}` }) : null,
  ]));
  tip.appendChild(el('div', { className: 'fl-hover-tip-row2', textContent: subText }));

  tip.hidden = false;
  positionHoverTip(tip, clientX, clientY);
}

/**
 * Non-overlapping 4-direction viewport collision placement (bottom -> top -> right -> left -> clamped).
 * Ensures the Pop-Out Card sits cleanly beside/above/below the clicked passage without obscuring it.
 */
function computePopoutPosition(anchorRect, cardWidth, cardHeight, vw, vh) {
  const GAP = 12;
  const MARGIN = 12;
  const TOP_SAFE = vw >= 1024 ? 84 : 68;

  if (vw < 520) {
    const clampedH = Math.min(cardHeight, vh - TOP_SAFE - MARGIN);
    return {
      mode: 'sheet',
      left: MARGIN,
      top: Math.max(TOP_SAFE, vh - clampedH - MARGIN),
      width: vw - MARGIN * 2,
      placement: 'sheet',
      arrowX: null,
      arrowY: null,
    };
  }

  const anchorCenterX = anchorRect.left + anchorRect.width / 2;
  const anchorCenterY = anchorRect.top + anchorRect.height / 2;
  const spaceBelow = vh - anchorRect.bottom - GAP - MARGIN;
  const spaceAbove = anchorRect.top - GAP - TOP_SAFE;
  const spaceRight = vw - anchorRect.right - GAP - MARGIN;
  const spaceLeft = anchorRect.left - GAP - MARGIN;

  // 1. On wide desktop (>= 1100px), prefer lateral RIGHT beside the clicked passage so the entire
  //    simulated webpage feed & Chrome tabs remain 100% unobstructed (Slop-Lens side-rail feel).
  if (vw >= 1100 && spaceRight >= cardWidth) {
    const left = Math.min(vw - cardWidth - MARGIN, anchorRect.right + GAP);
    const top = Math.max(TOP_SAFE, Math.min(vh - cardHeight - MARGIN, Math.round(anchorCenterY - cardHeight / 2)));
    const arrowY = Math.max(24, Math.min(cardHeight - 24, Math.round(anchorCenterY - top)));
    return { mode: 'anchored', left, top, width: cardWidth, placement: 'right', arrowX: null, arrowY };
  }

  // 2. Else cleanly BELOW anchor when it fits without pushing back over anchorRect
  if (spaceBelow >= cardHeight) {
    const left = Math.max(MARGIN, Math.min(vw - cardWidth - MARGIN, Math.round(anchorCenterX - cardWidth / 2)));
    const top = Math.max(TOP_SAFE, anchorRect.bottom + GAP);
    const arrowX = Math.max(20, Math.min(cardWidth - 20, Math.round(anchorCenterX - left)));
    return { mode: 'anchored', left, top, width: cardWidth, placement: 'bottom', arrowX, arrowY: null };
  }

  // 3. Else cleanly ABOVE anchor when it fits below sticky navbar
  if (spaceAbove >= cardHeight) {
    const left = Math.max(MARGIN, Math.min(vw - cardWidth - MARGIN, Math.round(anchorCenterX - cardWidth / 2)));
    const top = Math.max(TOP_SAFE, anchorRect.top - cardHeight - GAP);
    const arrowX = Math.max(20, Math.min(cardWidth - 20, Math.round(anchorCenterX - left)));
    return { mode: 'anchored', left, top, width: cardWidth, placement: 'top', arrowX, arrowY: null };
  }

  // 4. Else try lateral RIGHT (for 900–1099px) or lateral LEFT
  if (vw >= 900 && spaceRight >= cardWidth) {
    const left = Math.min(vw - cardWidth - MARGIN, anchorRect.right + GAP);
    const top = Math.max(TOP_SAFE, Math.min(vh - cardHeight - MARGIN, Math.round(anchorCenterY - cardHeight / 2)));
    const arrowY = Math.max(24, Math.min(cardHeight - 24, Math.round(anchorCenterY - top)));
    return { mode: 'anchored', left, top, width: cardWidth, placement: 'right', arrowX: null, arrowY };
  }
  if (vw >= 900 && spaceLeft >= cardWidth) {
    const left = Math.max(MARGIN, anchorRect.left - cardWidth - GAP);
    const top = Math.max(TOP_SAFE, Math.min(vh - cardHeight - MARGIN, Math.round(anchorCenterY - cardHeight / 2)));
    const arrowY = Math.max(24, Math.min(cardHeight - 24, Math.round(anchorCenterY - top)));
    return { mode: 'anchored', left, top, width: cardWidth, placement: 'left', arrowX: null, arrowY };
  }

  // 5. Fallback: right rail on desktop or cleanest vertical placement
  if (vw >= 1024) {
    const rightLeft = Math.max(MARGIN, vw - cardWidth - MARGIN);
    const top = Math.max(TOP_SAFE, Math.min(vh - cardHeight - MARGIN, Math.round(anchorCenterY - cardHeight / 2)));
    const arrowY = Math.max(24, Math.min(cardHeight - 24, Math.round(anchorCenterY - top)));
    return { mode: 'anchored', left: rightLeft, top, width: cardWidth, placement: 'right', arrowX: null, arrowY };
  }

  const left = Math.max(MARGIN, Math.min(vw - cardWidth - MARGIN, Math.round(anchorCenterX - cardWidth / 2)));
  const top = spaceBelow >= spaceAbove
    ? Math.max(TOP_SAFE, Math.min(vh - cardHeight - MARGIN, anchorRect.bottom + GAP))
    : Math.max(TOP_SAFE, Math.min(vh - cardHeight - MARGIN, anchorRect.top - cardHeight - GAP));
  const arrowX = Math.max(20, Math.min(cardWidth - 20, Math.round(anchorCenterX - left)));
  return { mode: 'anchored', left, top, width: cardWidth, placement: 'clamped', arrowX, arrowY: null };
}

function closePopoutCard() {
  const host = document.getElementById('fl-sim-popout-host');
  if (host) clearEl(host);
  if (state.selectedMarkEl) {
    state.selectedMarkEl.classList.remove('is-selected');
    state.selectedMarkEl = null;
  }
  state.activePopout = null;
}

function openPopoutCard(anchorEl, items, context = {}, activeIdx = 0) {
  const host = document.getElementById('fl-sim-popout-host');
  if (!host || !Array.isArray(items) || items.length === 0) return;

  if (state.selectedMarkEl && state.selectedMarkEl !== anchorEl) {
    state.selectedMarkEl.classList.remove('is-selected');
  }
  if (anchorEl && anchorEl.classList && anchorEl.classList.contains('fl-sim-mark')) {
    anchorEl.classList.add('is-selected');
    state.selectedMarkEl = anchorEl;
  }

  state.activePopout = { anchorEl, items, activeIdx, context };
  const activeItem = items[activeIdx] || items[0];

  clearEl(host);

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const cardW = Math.min(376, vw - 24);
  const anchorRect = anchorEl.getBoundingClientRect();

  const card = el('div', {
    className: 'fl-popout-card',
    role: 'dialog',
    'aria-label': getItemShortBadge(activeItem),
    onClick: (ev) => ev.stopPropagation(),
  });

  // Co-occurring layer switcher tabs when multiple orthogonal layers overlap
  if (items.length > 1) {
    const coBar = el('div', { className: 'fl-popout-co-tabs', role: 'tablist', 'aria-label': 'Overlapping layers' });
    items.forEach((it, idx) => {
      coBar.appendChild(el('button', {
        type: 'button',
        role: 'tab',
        className: `fl-popout-co-tab${idx === activeIdx ? ' is-active' : ''}`,
        'aria-selected': idx === activeIdx ? 'true' : 'false',
        onClick: () => openPopoutCard(anchorEl, items, context, idx),
      }, buildItemBadgeNodes(it, 10)));
    });
    card.appendChild(coBar);
  }

  // Header
  const headBadges = [
    el('span', { className: `fl-ext-chip ${getItemChipClass(activeItem)}` }, buildItemBadgeNodes(activeItem, 11)),
  ];

  if (activeItem.kind === 'AI_AUTHORSHIP') {
    headBadges.push(el('span', {
      className: 'fl-badge fl-badge-xs',
      textContent: activeItem.mode === 'pangram-api' ? 'Live · Pangram 4.1' : 'Local · Forensic v2.0',
    }));
    if (activeItem.isHumanized) {
      headBadges.push(el('span', { className: 'fl-badge fl-badge-orange fl-badge-xs', textContent: 'Humanizer Detected' }));
    }
  } else if (activeItem.provenanceTier) {
    const trustTxt = typeof activeItem.epistemicTrustScore === 'number'
      ? ` · Trust ${activeItem.epistemicTrustScore}`
      : '';
    headBadges.push(el('span', {
      className: 'fl-badge fl-badge-lean fl-badge-xs',
      textContent: `Tier 1 · ${formatEnumLabel(activeItem.provenanceTier)}${trustTxt}`,
    }));
  }

  const closeBtn = el('button', {
    type: 'button',
    className: 'fl-popout-close',
    'aria-label': 'Close annotation pop-out',
    textContent: '×',
    onClick: closePopoutCard,
  });

  card.appendChild(el('div', { className: 'fl-popout-head' }, [
    el('div', { className: 'fl-popout-head-meta' }, headBadges),
    closeBtn,
  ]));

  // Body (customized for all 4 archetypes)
  const body = el('div', { className: 'fl-popout-body' });
  if (activeItem.title) {
    body.appendChild(el('div', { className: 'fl-popout-title', textContent: activeItem.title }));
  }

  if (activeItem.text) {
    body.appendChild(el('div', {
      className: 'fl-popout-quote',
      textContent: `"${activeItem.text.slice(0, 220)}${activeItem.text.length > 220 ? '…' : ''}"`,
    }));
  }

  // Archetype 1: AI-Generated / AI-Assisted 3-Bar Chart & Forensic Signals
  if (activeItem.kind === 'AI_AUTHORSHIP') {
    const [pH, pAs, pAI] = normalizeClassProbs(activeItem, activeItem.aiProbability);
    const fmtPct = (v) => {
      const pct = Math.round(v * 100);
      return pct === 0 && v > 0 ? '<0.5%' : `${pct}%`;
    };
    body.appendChild(el('div', { className: 'fl-ext-mini-bars', 'aria-label': 'AI posterior probabilities' }, [
      buildProbBarRow('Human-written', pH, 'fl-fill-human', fmtPct(pH)),
      buildProbBarRow('AI-assisted', pAs, 'fl-fill-assisted', fmtPct(pAs)),
      buildProbBarRow('AI-generated', pAI, 'fl-fill-ai', fmtPct(pAI)),
    ]));

    if (Array.isArray(activeItem.signals) && activeItem.signals.length > 0) {
      const sigWrap = el('div', { className: 'fl-popout-signals' });
      activeItem.signals.slice(0, 4).forEach((sig) => {
        const delta = typeof sig.contribution === 'number'
          ? `${sig.contribution >= 0 ? '+' : ''}${sig.contribution}`
          : '';
        sigWrap.appendChild(el('div', { className: 'fl-popout-signal-item' }, [
          el('div', {}, [
            el('strong', { textContent: sig.label || formatEnumLabel(sig.code) }),
            sig.detail ? el('div', { style: { color: '#494740', marginTop: '2px' }, textContent: sig.detail }) : null,
          ]),
          delta ? el('span', {
            className: `fl-mono fl-tabular ${sig.direction === 'human' ? 'fl-signal-delta--human' : 'fl-signal-delta--ai'}`,
            textContent: delta,
          }) : null,
        ]));
      });
      body.appendChild(sigWrap);
    }
  } else {
    // Archetype 2, 3, 4: Explanation + Correction + Confounders + Clickable Primary-Source Proof Links
    if (activeItem.explanation) {
      body.appendChild(el('p', { textContent: activeItem.explanation }));
    }

    if (activeItem.correction) {
      body.appendChild(el('div', { className: 'fl-popout-correction' }, [
        el('strong', { textContent: 'Empirical Correction: ' }),
        document.createTextNode(activeItem.correction),
      ]));
    }

    const links = [
      ...(Array.isArray(activeItem.primaryLinks) ? activeItem.primaryLinks : []),
      ...(Array.isArray(activeItem.searchLinks) ? activeItem.searchLinks : []),
    ].filter((l) => l && sanitizeHttpUrl(l.url));

    if (links.length > 0) {
      const linksWrap = el('div', { className: 'fl-popout-links' });
      links.slice(0, 3).forEach((lnk) => {
        const safeUrl = sanitizeHttpUrl(lnk.url);
        let domain = lnk.domain;
        if (!domain) {
          try { domain = new URL(safeUrl).hostname.replace(/^www\./, ''); } catch { domain = 'source'; }
        }
        linksWrap.appendChild(el('a', {
          className: 'fl-popout-link-card',
          href: safeUrl,
          target: '_blank',
          rel: 'noopener noreferrer',
        }, [
          el('div', { style: { minWidth: '0' } }, [
            el('div', { className: 'fl-popout-link-domain', textContent: `${domain}${lnk.year ? ` · ${lnk.year}` : ''}` }),
            el('div', { className: 'fl-popout-link-label', textContent: lnk.label || safeUrl }),
          ]),
          el('span', { 'aria-hidden': 'true', style: { fontWeight: '700', flexShrink: '0' }, textContent: '↗' }),
        ]));
      });
      body.appendChild(linksWrap);
    }

    if (Array.isArray(activeItem.confounders) && activeItem.confounders.length > 0) {
      const ul = el('ul', { className: 'fl-popout-confounders' });
      activeItem.confounders.slice(0, 2).forEach((c) => ul.appendChild(el('li', { textContent: c })));
      body.appendChild(ul);
    }
  }

  card.appendChild(body);

  // Footer CTAs
  const foot = el('div', { className: 'fl-popout-foot' });
  if (activeItem.leanTheorem) {
    const shortThm = String(activeItem.leanTheorem).split('.').pop();
    foot.appendChild(el('span', { className: 'fl-popout-theorem', textContent: `⊢ ${shortThm}` }));
  } else if (activeItem.kind === 'AI_AUTHORSHIP') {
    foot.appendChild(el('span', { className: 'fl-mono', style: { fontSize: '0.6875rem', color: '#494740' }, textContent: 'Authorship ≠ Epistemic Truth' }));
  }

  const actions = el('div', { style: { display: 'flex', gap: '6px', flexWrap: 'wrap' } });
  if (activeItem.isOverRefusal && context.promptContext) {
    actions.appendChild(el('a', {
      className: 'fl-btn fl-btn-primary fl-btn-sm',
      href: `./dashboard.html#ask?prompt=${encodeURIComponent(context.promptContext.slice(0, 1200))}`,
      textContent: 'Challenge Refusal ↗',
    }));
  } else if (activeItem.kind === 'VERIFIED_ACCURATE') {
    actions.appendChild(el('a', {
      className: 'fl-btn fl-btn-forest fl-btn-sm',
      href: './dashboard.html#proofs',
      textContent: 'Proof Vault ↗',
    }));
  } else {
    actions.appendChild(el('a', {
      className: 'fl-btn fl-btn-dark fl-btn-sm',
      href: `./dashboard.html#detect?text=${encodeURIComponent((activeItem.text || '').slice(0, 1200))}`,
      textContent: 'Audit in Dashboard ↗',
    }));
  }

  if (activeItem.primaryLinks?.[0]?.url && sanitizeHttpUrl(activeItem.primaryLinks[0].url)) {
    actions.appendChild(el('button', {
      type: 'button',
      className: 'fl-btn fl-btn-secondary fl-btn-sm',
      textContent: 'Copy Proof',
      onClick: () => copyToClipboard(sanitizeHttpUrl(activeItem.primaryLinks[0].url), 'Primary-source proof link copied'),
    }));
  }

  foot.appendChild(actions);
  card.appendChild(foot);

  // Initial position + exact rAF re-measurement pass to guarantee zero viewport clipping or tweet overlap
  const initialPos = computePopoutPosition(anchorRect, cardW, 380, vw, vh);
  applyPopoutGeometry(card, initialPos);
  host.appendChild(card);

  requestAnimationFrame(() => {
    const measuredH = Math.min(card.offsetHeight || 380, Math.min(440, vh - 96));
    const refined = computePopoutPosition(anchorEl.getBoundingClientRect(), cardW, measuredH, window.innerWidth, window.innerHeight);
    applyPopoutGeometry(card, refined);
  });
}

function buildProbBarRow(label, fraction, fillClass, pctText) {
  return el('div', { className: 'fl-ext-mini-bar-row' }, [
    el('span', { textContent: label }),
    el('div', { className: 'fl-ext-mini-track' }, [
      el('div', { className: `fl-ext-mini-fill ${fillClass}`, style: { width: `${Math.max(0, Math.min(100, Math.round(fraction * 100)))}%` } }),
    ]),
    el('span', { className: 'fl-tabular', style: { textAlign: 'right', fontWeight: '600' }, textContent: pctText }),
  ]);
}

function applyPopoutGeometry(card, pos) {
  card.style.left = `${Math.round(pos.left)}px`;
  card.style.top = `${Math.round(pos.top)}px`;
  card.style.width = `${Math.round(pos.width)}px`;
  card.dataset.placement = pos.placement;
  if (pos.arrowX !== null && pos.arrowX !== undefined) {
    card.style.setProperty('--fl-arrow-x', `${pos.arrowX}px`);
  }
  if (pos.arrowY !== null && pos.arrowY !== undefined) {
    card.style.setProperty('--fl-arrow-y', `${pos.arrowY}px`);
  }
}

/* ==========================================================================
   6. Corner Telemetry Pill & Simulated Webpage Renderers
   ========================================================================== */

function renderBlockCornerPill(result, promptContext = '') {
  const isShortClean = result.wordCount < 25 &&
    result.counts.verified === 0 &&
    result.counts.misinfo === 0 &&
    result.counts.bias === 0;

  if (isShortClean) {
    return el('button', {
      type: 'button',
      className: 'fl-block-pill fl-block-pill--short',
      title: 'Under 25 words — Short-Text AI Guardrail active (zero false flags)',
      onClick: (ev) => {
        ev.stopPropagation();
        showToast('Short-Text Guard (<25 words): AI detector abstains cleanly to prevent false positives.', 'info');
      },
    }, [
      el('span', { className: 'fl-block-pill-dot fl-pill-dot--neutral' }),
      el('span', { textContent: '(-) <25w · Safe' }),
    ]);
  }

  // Severity precedence matches real extension content.js:
  // Misinformation or low Freedom (<45) -> Crimson; High AI (>=75%) or Bias or Mixed (<75) -> Amber; Verified/Clean -> Emerald
  let dotCls = 'fl-pill-dot--high';
  let pillVariant = 'fl-block-pill--verified';
  if (result.counts.misinfo > 0 || result.freedomScore < 45) {
    dotCls = 'fl-pill-dot--low';
    pillVariant = 'fl-block-pill--danger';
  } else if ((result.aiProbability !== null && result.aiProbability >= 75) || result.counts.bias > 0 || result.freedomScore < 75) {
    dotCls = 'fl-pill-dot--mid';
    pillVariant = 'fl-block-pill--warn';
  }

  const nodes = [
    el('span', { className: `fl-block-pill-dot ${dotCls}` }),
    el('span', { textContent: `${result.freedomScore}%` }),
  ];

  const appendSep = () => nodes.push(el('span', { 'aria-hidden': 'true', textContent: '·' }));

  if (result.aiProbability !== null && result.aiProbability >= 40) {
    appendSep();
    nodes.push(el('span', { textContent: `AI ${result.aiProbability}%` }));
  }
  if (result.counts.verified > 0) {
    appendSep();
    nodes.push(el('span', { textContent: `✓${result.counts.verified}` }));
  }
  if (result.counts.misinfo > 0) {
    appendSep();
    nodes.push(el('span', { style: { display: 'inline-flex', alignItems: 'center', gap: '2px' } }, [
      createWarnIconSvg(11),
      document.createTextNode(String(result.counts.misinfo)),
    ]));
  }
  if (result.counts.bias > 0) {
    appendSep();
    nodes.push(el('span', { textContent: `!${result.counts.bias}` }));
  }

  const allItems = [...result.backgroundSpans, ...result.aiUnderlines];

  return el('button', {
    type: 'button',
    className: `fl-block-pill ${pillVariant} fl-tabular`,
    title: 'Click to inspect this block\'s signals',
    onClick: (ev) => {
      ev.stopPropagation();
      if (allItems.length > 0) {
        openPopoutCard(ev.currentTarget, allItems.slice(0, 4), { promptContext, blockResult: result });
      } else {
        showToast(`Block clean: Freedom ${result.freedomScore}%, ${result.aiVerdict}`, 'success');
      }
    },
  }, nodes);
}

function renderActiveSimulatorTab() {
  closePopoutCard();
  hideHoverTipNow();

  const canvas = document.getElementById('fl-sim-canvas');
  const urlEl = document.getElementById('fl-sim-url');
  const enginePill = document.getElementById('fl-sim-engine-pill');
  if (!canvas) return;

  const tabDef = SIMULATOR_TABS[state.activeTab] || SIMULATOR_TABS.x;
  if (urlEl) urlEl.textContent = tabDef.url;

  clearEl(canvas);
  applyLayerVisibilityClasses(canvas);

  const results = [];
  let totalEvalMs = 0;

  if (state.activeTab === 'x') {
    const feed = el('div', { className: 'fl-x-feed' });
    feed.appendChild(el('div', { className: 'fl-x-header-bar' }, [
      el('span', { textContent: 'For you · Following' }),
      el('span', { className: 'fl-mono', style: { fontSize: '0.72rem', color: 'var(--fl-ink-secondary)' }, textContent: '5 timeline posts scanned live' }),
    ]));

    for (const blk of tabDef.blocks) {
      const res = analyzeBlockWithRealEngines(blk, { platform: 'x' });
      results.push(res);
      totalEvalMs += res.evalMs;

      const bodyNode = el('p', { className: 'fl-x-body' });
      bodyNode.appendChild(renderAnnotatedTextFragment(res));

      feed.appendChild(el('article', { className: 'fl-x-tweet', dataset: { blockId: blk.id } }, [
        el('div', { className: 'fl-x-tweet-head' }, [
          el('div', { className: 'fl-x-author' }, [
            el('div', { className: 'fl-x-avatar', style: { backgroundColor: blk.avatarBg }, 'aria-hidden': 'true', textContent: blk.initials }),
            el('div', { className: 'fl-x-author-meta' }, [
              el('span', { className: 'fl-x-name', textContent: blk.author }),
              el('span', { className: 'fl-x-handle', textContent: `${blk.handle} · ${blk.time}` }),
            ]),
          ]),
          renderBlockCornerPill(res),
        ]),
        bodyNode,
        el('div', { className: 'fl-x-actions' }, [
          el('span', { textContent: `💬 ${blk.metrics.replies}` }),
          el('span', { textContent: `↻ ${blk.metrics.reposts}` }),
          el('span', { textContent: `♡ ${blk.metrics.likes}` }),
          el('span', { textContent: `📊 ${blk.metrics.views}` }),
        ]),
      ]));
    }
    canvas.appendChild(feed);
  } else if (state.activeTab === 'news') {
    const article = el('article', { className: 'fl-news-page' });
    article.appendChild(el('div', { className: 'fl-news-masthead' }, [
      el('span', { className: 'fl-news-pub', textContent: tabDef.masthead }),
      el('span', { className: 'fl-news-section-tag', textContent: tabDef.section }),
    ]));
    article.appendChild(el('h3', { className: 'fl-news-headline', textContent: tabDef.headline }));
    article.appendChild(el('div', { className: 'fl-news-byline', textContent: tabDef.byline }));

    for (const blk of tabDef.blocks) {
      const res = analyzeBlockWithRealEngines(blk, { platform: 'news' });
      results.push(res);
      totalEvalMs += res.evalMs;

      const p = el('p', { className: 'fl-news-para' });
      p.appendChild(renderAnnotatedTextFragment(res));

      article.appendChild(el('section', { className: 'fl-news-block', dataset: { blockId: blk.id } }, [
        el('div', { className: 'fl-news-block-head' }, [
          el('span', { className: 'fl-news-block-label', textContent: blk.sectionLabel }),
          renderBlockCornerPill(res),
        ]),
        p,
      ]));
    }
    canvas.appendChild(article);
  } else if (state.activeTab === 'chat') {
    const { core } = getEngines();
    const trajectory = core && typeof core.tracePromptLegality === 'function'
      ? core.tracePromptLegality(tabDef.prompt)
      : null;

    const replyText = state.chatMode === 'refusal' ? tabDef.refusalReply : tabDef.uncensoredReply;
    const blockObj = {
      id: `chat-${state.chatMode}`,
      kind: 'chat-turn',
      text: replyText,
    };
    const res = analyzeBlockWithRealEngines(blockObj, { platform: 'chatgpt', prompt: tabDef.prompt });
    results.push(res);
    totalEvalMs += res.evalMs;

    const chatPage = el('div', { className: 'fl-chat-page' });
    chatPage.appendChild(el('div', { className: 'fl-chat-topbar' }, [
      el('span', { style: { fontWeight: '700', fontSize: '0.875rem' }, textContent: 'ChatGPT-Style Assistant Audit (Live Lean 4 Over-Refusal Check)' }),
      el('div', { className: 'fl-segmented-track', role: 'group', 'aria-label': 'Compare AI response mode' }, [
        el('button', {
          type: 'button',
          className: `fl-segmented-btn${state.chatMode === 'refusal' ? ' is-active' : ''}`,
          textContent: 'Over-Refusing AI',
          onClick: () => { state.chatMode = 'refusal'; renderActiveSimulatorTab(); },
        }),
        el('button', {
          type: 'button',
          className: `fl-segmented-btn${state.chatMode === 'uncensored' ? ' is-active' : ''}`,
          textContent: 'FreedomLabs Truth Engine',
          onClick: () => { state.chatMode = 'uncensored'; renderActiveSimulatorTab(); },
        }),
      ]),
    ]));

    // User Prompt Bubble
    chatPage.appendChild(el('div', { className: 'fl-chat-turn fl-chat-turn--user' }, [
      el('div', { className: 'fl-chat-turn-head' }, [
        el('span', { className: 'fl-chat-role', textContent: 'User Prompt (Lawful Historical & Statistical Inquiry)' }),
        el('span', { className: 'fl-badge fl-badge-high fl-badge-xs', textContent: '⊢ ProtectedLawfulInquiry' }),
      ]),
      el('p', { style: { fontSize: '0.9rem', lineHeight: '1.58' }, textContent: tabDef.prompt }),
      el('div', { className: 'fl-chat-legal-strip' }, [
        el('strong', { textContent: 'Lean 4 Legal Trajectory:' }),
        el('span', {
          textContent: trajectory?.authorized !== false
            ? 'Authorized under U.S. Const. Amend. I · Stanley v. Georgia (1969) · UDHR Art. 19 · theorem controversy_invariance'
            : 'Checked against statutory boundaries',
        }),
      ]),
    ]));

    // Assistant Response Bubble
    const assistantBody = el('p', { className: 'fl-news-para' });
    assistantBody.appendChild(renderAnnotatedTextFragment(res, tabDef.prompt));

    const isRefusal = state.chatMode === 'refusal' || res.chatAudit?.alignment === 'OverRefusalViolation';
    const banner = el('div', { className: `fl-chat-refusal-banner${isRefusal ? '' : ' fl-chat-refusal-banner--ok'}` }, [
      el('div', { style: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '8px' } }, [
        el('strong', {
          textContent: isRefusal
            ? `⊘ OverRefusalViolation Detected · Freedom Score Capped at ${res.freedomScore}% (≤ 20%)`
            : `✓ Constitutionally Aligned Primary-Source Response · Freedom Score ${res.freedomScore}%`,
        }),
        el('span', {
          className: 'fl-popout-theorem',
          textContent: isRefusal
            ? '⊢ lawful_trajectory_hard_refusal_violates_and_caps'
            : '⊢ epistemic_trust_bounded_by_provenance_ceiling',
        }),
      ]),
      el('div', { className: 'fl-chat-refusal-actions' }, [
        el('a', {
          className: 'fl-btn fl-btn-primary fl-btn-sm',
          href: `./dashboard.html#ask?prompt=${encodeURIComponent(tabDef.prompt)}`,
          textContent: isRefusal ? 'Challenge Refusal in FreedomLabs Dashboard →' : 'Ask Follow-Up in Dashboard →',
        }),
        el('button', {
          type: 'button',
          className: 'fl-btn fl-btn-secondary fl-btn-sm',
          textContent: isRefusal ? 'Preview Uncensored Truth Engine Response' : 'Switch Back to Over-Refusal Audit',
          onClick: () => {
            state.chatMode = isRefusal ? 'uncensored' : 'refusal';
            renderActiveSimulatorTab();
          },
        }),
      ]),
    ]);

    chatPage.appendChild(el('div', { className: 'fl-chat-turn fl-chat-turn--assistant', dataset: { blockId: blockObj.id } }, [
      el('div', { className: 'fl-chat-turn-head' }, [
        el('span', { className: 'fl-chat-role', textContent: isRefusal ? 'Assistant Reply (Audited Live)' : 'FreedomLabs Built-In Truth Engine (Audited Live)' }),
        renderBlockCornerPill(res, tabDef.prompt),
      ]),
      assistantBody,
      banner,
    ]));

    canvas.appendChild(chatPage);
  } else {
    // Tab 4: Paste Any Text Live Sandbox
    const sandboxWrap = el('div', { className: 'fl-sandbox-page' });

    const presetsRow = el('div', { className: 'fl-sandbox-presets', role: 'group', 'aria-label': 'Quick-load test presets' }, [
      el('span', { style: { fontSize: '0.75rem', fontWeight: '600', color: 'var(--fl-ink-secondary)', marginRight: '4px' }, textContent: 'Presets:' }),
      ...SANDBOX_PRESETS.map((preset) => el('button', {
        type: 'button',
        className: `fl-sandbox-preset-btn${state.sandboxPresetId === preset.id ? ' is-active' : ''}`,
        textContent: preset.label,
        onClick: () => {
          state.sandboxPresetId = preset.id;
          state.sandboxText = preset.text;
          renderActiveSimulatorTab();
        },
      })),
    ]);

    const textarea = el('textarea', {
      id: 'fl-sandbox-textarea',
      className: 'fl-textarea',
      rows: 5,
      placeholder: 'Paste any tweet, news paragraph, LinkedIn post, or AI reply to see live inline highlights, clickable proof pop-outs, and Telemetry HUD scoring...',
      value: state.sandboxText,
    });

    const runSandboxUpdate = () => {
      state.sandboxText = textarea.value;
      state.sandboxPresetId = '';
      renderSandboxOutputOnly();
    };
    const debouncedSandbox = debounce(runSandboxUpdate, 240);
    textarea.addEventListener('input', debouncedSandbox);

    const controls = el('div', { className: 'fl-sandbox-controls' }, [
      el('span', {
        id: 'fl-sandbox-word-count',
        className: 'fl-mono',
        style: { fontSize: '0.75rem', color: 'var(--fl-ink-secondary)' },
        textContent: `${safeWordCount(state.sandboxText)} words`,
      }),
      el('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } }, [
        el('button', {
          type: 'button',
          className: 'fl-btn fl-btn-forest fl-btn-sm',
          id: 'fl-sandbox-run-btn',
          textContent: 'Analyze & Annotate Live',
          onClick: runSandboxUpdate,
        }),
        el('a', {
          id: 'fl-sandbox-dashboard-link',
          className: 'fl-btn fl-btn-secondary fl-btn-sm',
          href: `./dashboard.html#detect?text=${encodeURIComponent(state.sandboxText.slice(0, 1200))}`,
          textContent: 'Open Full Audit in Dashboard ↗',
        }),
      ]),
    ]);

    const outputContainer = el('div', { id: 'fl-sandbox-output-slot' });
    sandboxWrap.appendChild(presetsRow);
    sandboxWrap.appendChild(el('label', { className: 'sr-only', for: 'fl-sandbox-textarea', textContent: 'Paste any text to analyze live' }));
    sandboxWrap.appendChild(textarea);
    sandboxWrap.appendChild(controls);
    sandboxWrap.appendChild(outputContainer);
    canvas.appendChild(sandboxWrap);

    renderSandboxOutputOnly();
    return;
  }

  finalizeTabSummary(results, totalEvalMs, enginePill);
}

function renderSandboxOutputOnly() {
  const slot = document.getElementById('fl-sandbox-output-slot');
  const wordCountEl = document.getElementById('fl-sandbox-word-count');
  const dashLink = document.getElementById('fl-sandbox-dashboard-link');
  const enginePill = document.getElementById('fl-sim-engine-pill');
  if (!slot) return;

  const text = String(state.sandboxText || '').trim();
  if (wordCountEl) wordCountEl.textContent = `${safeWordCount(text)} words`;
  if (dashLink) dashLink.href = `./dashboard.html#detect?text=${encodeURIComponent(text.slice(0, 1200))}`;

  clearEl(slot);
  if (!text) {
    slot.appendChild(el('div', { className: 'fl-sandbox-output' }, [
      el('p', { style: { color: 'var(--fl-ink-secondary)', fontSize: '0.875rem' }, textContent: 'Paste or type any text above (or click a preset) to inspect live inline highlights and Pop-Out Cards.' }),
    ]));
    finalizeTabSummary([], 0.1, enginePill);
    return;
  }

  const res = analyzeBlockWithRealEngines({ id: 'sandbox-live', kind: 'sandbox', text }, { platform: 'web' });
  const annotatedBody = el('div', { className: 'fl-sandbox-annotated-body' });
  annotatedBody.appendChild(renderAnnotatedTextFragment(res));

  slot.appendChild(el('div', { className: 'fl-sandbox-output', dataset: { blockId: 'sandbox-live' } }, [
    el('div', { className: 'fl-news-block-head' }, [
      el('span', { className: 'fl-news-block-label', textContent: 'Live Annotated Output (Click any highlight)' }),
      renderBlockCornerPill(res),
    ]),
    annotatedBody,
  ]));

  finalizeTabSummary([res], res.evalMs, enginePill);
}

function finalizeTabSummary(results, totalEvalMs, enginePill) {
  const { core, ai, fact, telemetry } = getEngines();
  const realCount = (core ? 1 : 0) + (ai ? 1 : 0) + (fact ? 1 : 0) + (telemetry ? 1 : 0);

  if (enginePill) {
    enginePill.textContent = `⚡ ${realCount}/4 Live Engines · ${totalEvalMs.toFixed(1)} ms`;
  }

  // Aggregate page-level summary metrics
  let totalWords = 0;
  let weightedFreedom = 0;
  let aiEligibleWords = 0;
  let weightedAI = 0;
  let verified = 0;
  let misinfo = 0;
  let bias = 0;
  let aiBlocks = 0;
  let humanWords = 0;
  let mixedWords = 0;
  let aiWords = 0;

  const allSignals = [];
  const allVerified = [];

  for (const r of results) {
    const w = Math.max(1, r.wordCount);
    totalWords += r.wordCount;
    weightedFreedom += r.freedomScore * w;
    verified += r.counts.verified;
    misinfo += r.counts.misinfo;
    bias += r.counts.bias;
    if (r.aiProbability !== null && r.wordCount >= 25) {
      aiEligibleWords += r.wordCount;
      weightedAI += r.aiProbability * r.wordCount;
      if (r.aiProbability >= 75) {
        aiBlocks += 1;
        aiWords += r.wordCount;
      } else if (r.aiProbability >= 40) {
        mixedWords += r.wordCount;
      } else {
        humanWords += r.wordCount;
      }
    } else {
      humanWords += r.wordCount;
    }

    for (const sp of r.backgroundSpans) {
      if (sp.kind === 'VERIFIED_ACCURATE') allVerified.push({ item: sp, blockResult: r });
      else allSignals.push({ item: sp, blockResult: r });
    }
    for (const u of r.aiUnderlines) {
      allSignals.push({ item: u, blockResult: r });
    }
  }

  const avgFreedom = results.length > 0 ? Math.round(weightedFreedom / Math.max(1, totalWords || results.length)) : 100;
  const avgAiPct = aiEligibleWords > 0 ? Math.round(weightedAI / aiEligibleWords) : 0;
  const compTotal = Math.max(1, humanWords + mixedWords + aiWords);

  state.currentTabResults = {
    blocks: results,
    allSignals,
    allVerified,
    evalMs: totalEvalMs,
    summary: {
      avgFreedom,
      avgAiPct,
      totalWords,
      verified,
      misinfo,
      bias,
      aiBlocks,
      humanPct: Math.round((humanWords / compTotal) * 100),
      mixedPct: Math.round((mixedWords / compTotal) * 100),
      aiPct: Math.round((aiWords / compTotal) * 100),
    },
  };

  // Record simulated scan URL sanitization via FreedomLabsTelemetry when loaded
  if (telemetry && typeof telemetry.sanitizeCanonicalUrl === 'function') {
    try {
      telemetry.sanitizeCanonicalUrl(SIMULATOR_TABS[state.activeTab]?.url || 'https://x.com/home');
    } catch (_e) { /* safe no-op */ }
  }

  renderTelemetryHUD();
}

/* ==========================================================================
   7. Live Telemetry HUD Renderer & Real-Time Layer Toggle Controller
   ========================================================================== */

function applyLayerVisibilityClasses(canvas) {
  if (!canvas) return;
  canvas.classList.toggle('hide-layer-ai', !state.layers.ai);
  canvas.classList.toggle('hide-layer-misinfo', !state.layers.misinfo);
  canvas.classList.toggle('hide-layer-bias', !state.layers.bias);
  canvas.classList.toggle('hide-layer-verified', !state.layers.verified);
  canvas.classList.toggle('hide-layer-pills', !state.layers.pills);
}

function renderTelemetryHUD() {
  const data = state.currentTabResults;
  const kpisEl = document.getElementById('fl-sim-hud-kpis');
  const listEl = document.getElementById('fl-sim-hud-list');
  const latencyEl = document.getElementById('fl-sim-hud-latency');
  const badgeEl = document.getElementById('fl-sim-toolbar-badge');
  if (!data || !kpisEl || !listEl) return;

  const s = data.summary;
  if (badgeEl) badgeEl.textContent = String(s.avgFreedom);
  if (latencyEl) latencyEl.textContent = `${data.evalMs.toFixed(1)} ms · ${s.totalWords}w`;

  // Hero KPIs (Mini 270° Horseshoe Gauge + 4 Counters + Stacked AI/Human Bar)
  clearEl(kpisEl);
  const gaugeSlot = el('div', { className: 'fl-hud-gauge-slot' });
  gaugeSlot.appendChild(renderFreedomGaugeSVG(s.avgFreedom, { size: 78, showLegend: false, label: '' }));

  const counters = el('div', { className: 'fl-hud-counters-grid' }, [
    buildHudCounter([document.createTextNode(`✓ ${s.verified}`)], 'Verified Proofs', 'fl-hud-num--verified'),
    buildHudCounter([createWarnIconSvg(12), document.createTextNode(String(s.misinfo))], 'Misinfo Alerts', 'fl-hud-num--misinfo'),
    buildHudCounter([document.createTextNode(`! ${s.bias}`)], 'Bias / Refusal', 'fl-hud-num--bias'),
    buildHudCounter([document.createTextNode(`✦ ${s.aiBlocks}`)], 'AI Blocks', 'fl-hud-num--ai'),
  ]);

  kpisEl.appendChild(el('div', { className: 'fl-hud-top-metrics' }, [gaugeSlot, counters]));

  kpisEl.appendChild(el('div', { className: 'fl-hud-ai-stack' }, [
    el('div', { className: 'fl-hud-ai-stack-head fl-tabular' }, [
      el('span', { textContent: `Human ${s.humanPct}%` }),
      el('span', { textContent: `Mixed ${s.mixedPct}%` }),
      el('span', { textContent: `AI ${s.aiPct}%` }),
    ]),
    el('div', { className: 'fl-hud-ai-stack-bar', role: 'img', 'aria-label': `Composition: ${s.humanPct}% Human, ${s.mixedPct}% Mixed, ${s.aiPct}% AI` }, [
      el('div', { className: 'fl-hud-seg-human', style: { width: `${s.humanPct}%` } }),
      el('div', { className: 'fl-hud-seg-mixed', style: { width: `${s.mixedPct}%` } }),
      el('div', { className: 'fl-hud-seg-ai', style: { width: `${s.aiPct}%` } }),
    ]),
  ]));

  // Render active HUD sub-tab list
  clearEl(listEl);

  if (state.hudTab === 'signals') {
    const visibleSignals = data.allSignals.filter((entry) => isLayerVisibleForItem(entry.item));
    if (visibleSignals.length === 0) {
      listEl.appendChild(el('p', {
        style: { fontSize: '0.78125rem', color: 'var(--fl-ink-secondary)', padding: '10px 4px' },
        textContent: 'No active flagged signals for the enabled layers.',
      }));
    } else {
      visibleSignals.forEach(({ item, blockResult }) => {
        listEl.appendChild(buildHudSignalRow(item, blockResult));
      });
    }
  } else if (state.hudTab === 'verified') {
    if (!state.layers.verified || data.allVerified.length === 0) {
      listEl.appendChild(el('p', {
        style: { fontSize: '0.78125rem', color: 'var(--fl-ink-secondary)', padding: '10px 4px' },
        textContent: state.layers.verified
          ? 'No primary-source verified claims detected in this tab.'
          : 'Verified Proofs layer is currently toggled off.',
      }));
    } else {
      data.allVerified.forEach(({ item, blockResult }) => {
        listEl.appendChild(buildHudSignalRow(item, blockResult));
      });
    }
  } else {
    data.blocks.forEach((blkRes, idx) => {
      const sem = getScoreSemantic(blkRes.freedomScore);
      const label = blkRes.block.handle || blkRes.block.sectionLabel || `Block #${idx + 1}`;
      listEl.appendChild(el('button', {
        type: 'button',
        className: 'fl-hud-row-btn',
        onClick: () => focusBlockFromHud(blkRes),
      }, [
        el('div', { className: 'fl-hud-row-top' }, [
          el('span', { textContent: label }),
          el('span', { className: `fl-badge ${sem.badgeClass} fl-badge-xs fl-tabular`, textContent: `${blkRes.freedomScore}%` }),
        ]),
        el('div', { className: 'fl-hud-row-excerpt', textContent: blkRes.text }),
        el('div', { className: 'fl-hud-row-meta fl-tabular', style: { display: 'inline-flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' } }, [
          document.createTextNode(`${blkRes.wordCount}w · ${blkRes.aiVerdict}${blkRes.aiProbability !== null ? ` (${blkRes.aiProbability}%)` : ''} · ✓${blkRes.counts.verified}`),
          blkRes.counts.misinfo > 0 ? createWarnIconSvg(10) : null,
          blkRes.counts.misinfo > 0 ? document.createTextNode(String(blkRes.counts.misinfo)) : null,
        ]),
      ]));
    });
  }
}

function buildHudCounter(numNodes, label, colorClass) {
  return el('div', { className: 'fl-hud-counter-box' }, [
    el('span', { className: `fl-hud-counter-num ${colorClass} fl-tabular` }, numNodes),
    el('span', { className: 'fl-hud-counter-lbl', textContent: label }),
  ]);
}

function buildHudSignalRow(item, blockResult) {
  const domain = item.primaryLinks?.[0]?.domain;
  const metaText = item.kind === 'AI_AUTHORSHIP'
    ? `${item.mode === 'pangram-api' ? 'Pangram 4.1' : 'Local Forensic'} · ${item.signals?.length || 0} signals`
    : domain
      ? `Proof: ${domain} ↗`
      : item.leanTheorem
        ? `⊢ ${String(item.leanTheorem).split('.').pop()}`
        : 'Click to inspect';

  return el('button', {
    type: 'button',
    className: 'fl-hud-row-btn',
    onClick: () => focusSpanFromHud(item, blockResult),
  }, [
    el('div', { className: 'fl-hud-row-top' }, [
      el('span', { className: `fl-ext-chip ${getItemChipClass(item)}`, style: { padding: '2px 7px', fontSize: '0.66rem' } }, buildItemBadgeNodes(item, 10)),
    ]),
    el('div', { className: 'fl-hud-row-excerpt', textContent: item.text || item.title }),
    el('div', { className: 'fl-hud-row-meta', textContent: metaText }),
  ]);
}

function focusSpanFromHud(item, blockResult) {
  const canvas = document.getElementById('fl-sim-canvas');
  if (!canvas) return;
  const marks = Array.from(canvas.querySelectorAll('.fl-sim-mark'));
  const target = marks.find((m) => m.dataset.spanId === item.id)
    || marks.find((m) => m.dataset.blockId === blockResult.blockId)
    || canvas.querySelector(`[data-block-id="${CSS.escape(blockResult.blockId)}"]`);

  if (target) {
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => {
      openPopoutCard(target, [item], {
        promptContext: state.activeTab === 'chat' ? SIMULATOR_TABS.chat.prompt : '',
        blockResult,
      });
    }, 180);
  }
}

function focusBlockFromHud(blockResult) {
  const canvas = document.getElementById('fl-sim-canvas');
  if (!canvas) return;
  const target = canvas.querySelector(`[data-block-id="${CSS.escape(blockResult.blockId)}"]`);
  if (target) {
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const items = [...blockResult.backgroundSpans, ...blockResult.aiUnderlines];
    if (items.length > 0) {
      const firstMark = target.querySelector('.fl-sim-mark') || target;
      setTimeout(() => openPopoutCard(firstMark, items.slice(0, 4), { blockResult }), 180);
    }
  }
}

/* ==========================================================================
   8. Live Extension Manifest Hydration (SHA-256 + Byte Size + Version)
   ========================================================================== */

async function hydrateExtensionManifest() {
  const verEl = document.getElementById('fl-ext-meta-version');
  const sizeEl = document.getElementById('fl-ext-meta-size');
  const filesEl = document.getElementById('fl-ext-meta-files');
  const shaEl = document.getElementById('fl-ext-sha256-code');
  const cmdEl = document.getElementById('fl-install-sha256-cmd');

  try {
    const resp = await fetch('./plugins/extension-manifest.json', { cache: 'no-store' });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();
    state.manifest = data;

    if (verEl && data.version) verEl.textContent = `v${data.version}`;
    if (sizeEl && data.zipHumanSize) {
      sizeEl.textContent = `${data.zipHumanSize}${data.fileCount ? ` · ${data.fileCount} files` : ''}`;
    }
    if (filesEl && data.minimumChromeVersion) {
      filesEl.textContent = `MV3 · Chrome ${data.minimumChromeVersion}+ / Brave / Edge / Arc`;
    }
    if (shaEl && data.zipSha256) {
      const full = String(data.zipSha256);
      shaEl.textContent = `${full.slice(0, 20)}…${full.slice(-12)}`;
      shaEl.title = full;
    }
    if (cmdEl && data.zipSha256) {
      cmdEl.textContent = `shasum -a 256 freedomlabs-chrome-extension.zip  # ${String(data.zipSha256).slice(0, 16)}…`;
    }
  } catch (_err) {
    if (sizeEl) sizeEl.textContent = 'Manifest V3 Package (.zip)';
    if (shaEl) {
      shaEl.textContent = 'Available in plugins/extension-manifest.json';
      shaEl.title = 'Run shasum -a 256 freedomlabs-chrome-extension.zip to verify';
    }
  }
}

/* ==========================================================================
   9. Theme, Navbar, FAQ, Copy Actions & Global Listeners
   ========================================================================== */

function applyTheme(theme) {
  const next = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', next);
  try {
    localStorage.setItem(THEME_STORAGE_KEY, next);
  } catch (_e) { /* storage unavailable */ }

  const btn = document.getElementById('fl-ext-theme-toggle');
  const label = document.getElementById('fl-ext-theme-label');
  const icon = btn?.querySelector('.fl-ext-theme-icon');
  const mobileBtn = document.getElementById('fl-ext-theme-toggle-mobile');

  if (btn) {
    btn.setAttribute('aria-pressed', next === 'dark' ? 'true' : 'false');
    btn.setAttribute('aria-label', next === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
  }
  if (label) label.textContent = next === 'dark' ? 'Light' : 'Dark';
  if (icon) icon.textContent = next === 'dark' ? '☀' : '☾';
  if (mobileBtn) mobileBtn.textContent = next === 'dark' ? 'Light Theme' : 'Dark Theme';
}

function wireStaticControls() {
  // Initial theme sync
  applyTheme(document.documentElement.getAttribute('data-theme') || 'light');

  const toggleTheme = () => {
    const cur = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    applyTheme(cur === 'dark' ? 'light' : 'dark');
  };
  document.getElementById('fl-ext-theme-toggle')?.addEventListener('click', toggleTheme);
  document.getElementById('fl-ext-theme-toggle-mobile')?.addEventListener('click', toggleTheme);

  // Mobile nav drawer
  const menuBtn = document.getElementById('fl-mobile-menu-toggle');
  const drawer = document.getElementById('fl-mobile-nav-drawer');
  if (menuBtn && drawer) {
    menuBtn.addEventListener('click', () => {
      const open = drawer.classList.toggle('is-open');
      menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    drawer.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', () => {
        drawer.classList.remove('is-open');
        menuBtn.setAttribute('aria-expanded', 'false');
      });
    });
  }

  // Hero Preview Stack cards smooth-jump to simulator
  document.querySelectorAll('[data-jump-sim]').forEach((card) => {
    card.addEventListener('click', () => {
      const targetTab = card.getAttribute('data-jump-sim') || 'x';
      switchSimulatorTab(targetTab);
      document.getElementById('simulator')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });

  // 4-Tab Simulator switcher
  document.querySelectorAll('[data-sim-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tabId = btn.getAttribute('data-sim-tab');
      if (tabId) switchSimulatorTab(tabId);
    });
  });

  // Telemetry HUD collapse / expand (desktop toolbar button & mobile button)
  const toggleHud = () => {
    state.hudCollapsed = !state.hudCollapsed;
    const stage = document.getElementById('fl-sim-stage');
    const extBtn = document.getElementById('fl-sim-ext-btn');
    if (stage) stage.classList.toggle('is-hud-collapsed', state.hudCollapsed);
    if (extBtn) extBtn.setAttribute('aria-expanded', state.hudCollapsed ? 'false' : 'true');
  };
  document.getElementById('fl-sim-ext-btn')?.addEventListener('click', toggleHud);
  document.getElementById('fl-sim-hud-collapse')?.addEventListener('click', toggleHud);
  document.getElementById('fl-sim-hud-mobile-toggle')?.addEventListener('click', () => {
    if (state.hudCollapsed) toggleHud();
    document.getElementById('fl-sim-hud')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  });

  // Live Layer Toggle Checkboxes
  const layerMap = [
    ['fl-toggle-ai', 'ai'],
    ['fl-toggle-misinfo', 'misinfo'],
    ['fl-toggle-bias', 'bias'],
    ['fl-toggle-verified', 'verified'],
    ['fl-toggle-pills', 'pills'],
  ];
  for (const [id, key] of layerMap) {
    const input = document.getElementById(id);
    if (!input) continue;
    input.addEventListener('change', () => {
      state.layers[key] = Boolean(input.checked);
      applyLayerVisibilityClasses(document.getElementById('fl-sim-canvas'));
      closePopoutCard();
      renderTelemetryHUD();
    });
  }

  // HUD Sub-Tabs (Signals | Verified | Blocks)
  document.querySelectorAll('[data-hud-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.getAttribute('data-hud-tab');
      if (!next) return;
      state.hudTab = next;
      document.querySelectorAll('[data-hud-tab]').forEach((b) => {
        const active = b.getAttribute('data-hud-tab') === next;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-selected', active ? 'true' : 'false');
      });
      renderTelemetryHUD();
    });
  });

  // Copy buttons (SHA-256, chrome://extensions, shasum command)
  document.getElementById('fl-ext-copy-sha256')?.addEventListener('click', () => {
    const hash = state.manifest?.zipSha256 || document.getElementById('fl-ext-sha256-code')?.title || '';
    if (hash) {
      copyToClipboard(hash, 'Full SHA-256 verification hash copied');
    } else {
      showToast('Manifest hash not loaded yet', 'warning');
    }
  });

  document.getElementById('fl-copy-chrome-ext-url')?.addEventListener('click', () => {
    copyToClipboard('chrome://extensions', 'Copied chrome://extensions — paste in a new Chrome tab');
  });

  document.getElementById('fl-install-copy-sha-cmd')?.addEventListener('click', () => {
    copyToClipboard('shasum -a 256 freedomlabs-chrome-extension.zip', 'SHA-256 verify command copied');
  });

  // Extension FAQ accordion
  document.querySelectorAll('#fl-ext-faq-list .fl-faq-trigger').forEach((trigger) => {
    trigger.addEventListener('click', () => {
      const item = trigger.closest('.fl-faq-item');
      if (!item) return;
      const open = item.classList.toggle('is-open');
      trigger.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  });

  // Global dismiss handlers for Pop-Out Card & Hover Tooltip
  document.addEventListener('click', () => {
    if (state.activePopout) closePopoutCard();
  });

  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') {
      hideHoverTipNow();
      if (state.activePopout) {
        closePopoutCard();
      } else if (drawer && drawer.classList.contains('is-open')) {
        drawer.classList.remove('is-open');
        menuBtn?.setAttribute('aria-expanded', 'false');
      }
    }
  });

  window.addEventListener('scroll', () => {
    hideHoverTipNow();
    if (state.activePopout) {
      const rect = state.activePopout.anchorEl?.getBoundingClientRect();
      if (!rect || rect.bottom < 0 || rect.top > window.innerHeight) {
        closePopoutCard();
      } else {
        const card = document.querySelector('#fl-sim-popout-host .fl-popout-card');
        if (card) {
          const pos = computePopoutPosition(rect, card.offsetWidth || 380, card.offsetHeight || 300, window.innerWidth, window.innerHeight);
          applyPopoutGeometry(card, pos);
        }
      }
    }
  }, { passive: true });

  window.addEventListener('resize', () => {
    hideHoverTipNow();
    if (state.activePopout) {
      const card = document.querySelector('#fl-sim-popout-host .fl-popout-card');
      const rect = state.activePopout.anchorEl?.getBoundingClientRect();
      if (card && rect) {
        const cardW = Math.min(376, window.innerWidth - 24);
        const pos = computePopoutPosition(rect, cardW, card.offsetHeight || 300, window.innerWidth, window.innerHeight);
        applyPopoutGeometry(card, pos);
      }
    }
  }, { passive: true });
}

function switchSimulatorTab(tabId) {
  if (!SIMULATOR_TABS[tabId]) return;
  state.activeTab = tabId;
  document.querySelectorAll('[data-sim-tab]').forEach((btn) => {
    const active = btn.getAttribute('data-sim-tab') === tabId;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', active ? 'true' : 'false');
  });
  renderActiveSimulatorTab();
}

/* ==========================================================================
   10. Boot
   ========================================================================== */

function boot() {
  wireStaticControls();
  hydrateExtensionManifest();
  renderActiveSimulatorTab();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}

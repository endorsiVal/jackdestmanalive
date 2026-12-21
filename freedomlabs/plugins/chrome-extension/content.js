/**
 * FreedomLabs Chrome Extension v2 — Zero-DOM-Mutation Universal Page Annotator
 * ============================================================================
 * Replicates @var_epsilon's Slop-Lens zero-DOM-mutation CSS Custom Highlight
 * API architecture + FreedomLabs Tri-Layer Truth Engine:
 *  - Single open Shadow DOM root (#freedomlabs-ext-root, data-fl-ui="1") on
 *    document.documentElement — ZERO DOM mutation inside document.body!
 *  - Exact UTF-16 TextMap -> live Range objects with mappedStillValid() guard
 *  - 8 priority-ordered CSS.highlights channels + adaptive WCAG dark/light CSS
 *  - <16ms (8ms/slice) IntersectionObserver + MutationObserver streaming
 *  - Range.getClientRects() pointer hit-testing + 180ms hover tooltip +
 *    4-quadrant viewport-clamped auto-flipping Rich Annotation Pop-Out Cards
 *  - Floating viewport-synced corner Telemetry Pills + collapsible bottom-right
 *    Slop-Lens/Pangram warm-editorial Telemetry HUD
 * Security invariant: ZERO untrusted innerHTML/outerHTML/insertAdjacentHTML/eval.
 */
(function initFreedomLabsContentV2() {
  'use strict';

  if (window.__FREEDOMLABS_EXT_V2_LOADED__) return;
  window.__FREEDOMLABS_EXT_V2_LOADED__ = true;

  const core = globalThis.FreedomLabsCore || globalThis.FreedomLabsExtCore || null;
  const aiEngine = globalThis.FreedomLabsAI || null;
  const factEngine = globalThis.FreedomLabsFactCheck || globalThis.FreedomLabsFactChecker || null;
  const telemetryEngine = globalThis.FreedomLabsTelemetry || null;

  if (!core) return;

  const DASHBOARD_BASE = 'https://jackdestmanalive.com/freedomlabs/dashboard.html';
  const HOST = (location.hostname || '').toLowerCase();
  const DOMAIN = HOST.replace(/^www\./, '') || 'local';
  const SVG_NS = 'http://www.w3.org/2000/svg';

  const DEFAULT_SENSITIVE_PATTERNS = [
    /(^|\.)bank[a-z0-9-]*\./i,
    /(^|\.)chase\.com$/i,
    /(^|\.)wellsfargo\.com$/i,
    /(^|\.)bankofamerica\.com$/i,
    /(^|\.)citibank\.com$/i,
    /(^|\.)capitalone\.com$/i,
    /(^|\.)accounts\.google\.com$/i,
    /^login\./i,
    /^checkout\./i
  ];

  const EXCLUDED_SELECTOR = [
    'script', 'style', 'noscript', 'template', 'svg', 'canvas', 'iframe', 'object', 'embed',
    'nav', 'aside', 'footer', 'header', 'form', 'input', 'textarea', 'select', 'option', 'button',
    'pre', 'code', 'kbd', 'samp', 'math',
    'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'time', 'figcaption',
    '.byline', '.kicker', '.subtitle', '.eyebrow', '.dek', '.meta', '.author',
    '[rel="author"]', '[itemprop="author"]', '[itemprop="datePublished"]',
    '[hidden]', '[aria-hidden="true"]',
    '[contenteditable]:not([contenteditable="false"])',
    '[role="navigation"]', '[role="textbox"]', '[role="search"]', '[role="dialog"]', '[role="menu"]',
    '[data-fl-ui]', '#freedomlabs-ext-root',
    '.gmail_quote', '.gmail_signature', '.infobox', '.navbox', '.reflist', 'sup.reference'
  ].join(',');

  const BLOCK_TAGS = new Set([
    'P', 'DIV', 'LI', 'BLOCKQUOTE', 'ARTICLE', 'SECTION', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'TR', 'DT', 'DD', 'FIGCAPTION'
  ]);

  const HIGHLIGHT_LAYERS = [
    { name: 'fl-ai-assisted', priority: 15 },
    { name: 'fl-ai-strong', priority: 20 },
    { name: 'fl-unverified', priority: 25 },
    { name: 'fl-bias', priority: 35 },
    { name: 'fl-verified', priority: 40 },
    { name: 'fl-misinfo', priority: 50 },
    { name: 'fl-ai-coexist', priority: 60 },
    { name: 'fl-selected', priority: 90 }
  ];

  const KIND_PRIORITY = {
    MISINFORMATION_DISPUTED: 100,
    BIAS_PROPAGANDA_HIGH: 85,
    VERIFIED_ACCURATE: 75,
    BIAS_PROPAGANDA: 60,
    AI_STRONG: 45,
    AI_ASSISTED: 35,
    NEEDS_CONTEXT_UNVERIFIED: 25
  };

  /* ── Runtime State ──────────────────────────────────────────────────────── */

  let settings = {
    enabledGlobal: true,
    disabledHosts: [],
    excludedDomains: [],
    autoScanMode: 'all',
    showVerifiedGreen: true,
    showMisinfoRed: true,
    showBiasAmber: true,
    showNeedsContext: true,
    showAIUnderlines: true,
    showInlinePills: true,
    pangramTriggerMode: 'on-demand-plus-suspect',
    tier2LiveEnabled: true,
    hasApiKeys: { pangram: false, googleFactCheck: false }
  };

  let activeEnabled = true;
  let isScanning = false;
  let isDarkPage = false;
  let currentUrl = location.href;
  let pageScanId = `flp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  let currentDomainRecord = null;

  let hostEl = null;
  let shadowRoot = null;
  let fallbackLayerEl = null;
  let pillsLayerEl = null;
  let hoverTipEl = null;
  let popoutHostEl = null;
  let selectionChipEl = null;
  let hudDockEl = null;
  let hudPillEl = null;
  let hudDrawerEl = null;
  let highlightStyleEl = null;

  let hudExpanded = false;
  let hudActiveTab = 'signals'; // 'signals' | 'verified' | 'all' | 'domain'

  /** @type {Map<string, any>} */
  const blocksById = new Map();
  /** @type {WeakMap<HTMLElement, string[]>} */
  const containerBlockIds = new WeakMap();
  /** @type {Set<HTMLElement>} */
  const observedContainers = new Set();
  /** @type {Set<HTMLElement>} */
  const visibleContainers = new Set();
  /** @type {HTMLElement[]} */
  const pendingScanQueue = [];
  /** @type {Set<HTMLElement>} */
  const queuedContainerSet = new Set();
  /** @type {Map<string, HTMLButtonElement>} */
  const blockPillEls = new Map();

  let intersectionObserver = null;
  let bodyMutationObserver = null;
  let themeMutationObserver = null;
  let popoutResizeObserver = null;

  let scanDebounceTimer = null;
  let telemetryFlushTimer = null;
  let pillSyncRaf = 0;
  let mouseMoveRaf = 0;
  let lastMouseCoords = { x: 0, y: 0 };
  let hoverEnterTimer = null;
  let hoverExitTimer = null;
  let hoveredHit = null;
  let activePopout = null; // { entries, activeIndex, anchorRect, cardEl, mode, block }
  let selectionChipText = '';
  let tier2ClaimsSentOnPage = 0;
  let skippedShortBlocksCount = 0;
  let spaUrlPollTimer = null;

  /* ── Safe DOM & URL Utilities ───────────────────────────────────────────── */

  function el(tag, attrs = {}, children = []) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === undefined || v === null) continue;
      if (k === 'className') node.className = v;
      else if (k === 'textContent') node.textContent = String(v);
      else if (k === 'style' && typeof v === 'object') Object.assign(node.style, v);
      else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2).toLowerCase(), v);
      else if (typeof v === 'boolean') {
        if (v) node.setAttribute(k, '');
      } else {
        node.setAttribute(k, String(v));
      }
    }
    const list = Array.isArray(children) ? children : [children];
    for (const c of list) {
      if (c === undefined || c === null || c === false) continue;
      node.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c);
    }
    return node;
  }

  function clearNode(node) {
    if (!node) return;
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  function sanitizeHttpUrl(raw) {
    if (typeof raw !== 'string') return '';
    const trimmed = raw.trim();
    if (!trimmed) return '';
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return parsed.href;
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

  function fnv1aHex(str) {
    let h = 2166136261;
    const s = String(str || '');
    for (let i = 0; i < s.length; i += 1) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(16).padStart(8, '0');
  }

  function countWords(text) {
    const m = String(text || '').trim().match(/\S+/g);
    return m ? m.length : 0;
  }

  function clamp(lo, hi, v) {
    return Math.max(lo, Math.min(hi, v));
  }

  function formatPct(prob01) {
    const pct = clamp(0, 100, Number(prob01) * 100);
    if (pct > 0 && pct < 0.5) return '<0.5%';
    return `${Math.round(pct)}%`;
  }

  function scoreColor(score) {
    if (score >= 85) return '#15803D';
    if (score >= 68) return '#0F766E';
    if (score >= 45) return '#B45309';
    if (score >= 25) return '#C2410C';
    return '#B91C1C';
  }

  function sendRuntimeMessage(payload) {
    return new Promise((resolve) => {
      if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.sendMessage) {
        resolve(null);
        return;
      }
      try {
        chrome.runtime.sendMessage(payload, (resp) => {
          if (chrome.runtime.lastError) {
            resolve(null);
            return;
          }
          resolve(resp || null);
        });
      } catch (_) {
        resolve(null);
      }
    });
  }

  function createWarningIconSvg() {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 16 16');
    svg.setAttribute('class', 'fl-warn-svg');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', 'M8 1.5L14.8 13.5H1.2L8 1.5Z');
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', 'currentColor');
    path.setAttribute('stroke-width', '1.6');
    path.setAttribute('stroke-linejoin', 'round');
    const bar = document.createElementNS(SVG_NS, 'line');
    bar.setAttribute('x1', '8');
    bar.setAttribute('y1', '6');
    bar.setAttribute('x2', '8');
    bar.setAttribute('y2', '9.6');
    bar.setAttribute('stroke', 'currentColor');
    bar.setAttribute('stroke-width', '1.6');
    bar.setAttribute('stroke-linecap', 'round');
    const dot = document.createElementNS(SVG_NS, 'circle');
    dot.setAttribute('cx', '8');
    dot.setAttribute('cy', '11.8');
    dot.setAttribute('r', '0.9');
    dot.setAttribute('fill', 'currentColor');
    svg.appendChild(path);
    svg.appendChild(bar);
    svg.appendChild(dot);
    return svg;
  }

  function formatProvenanceTier(raw) {
    const map = {
      PrimaryArchival: 'Primary Archival',
      OfficialStatistical: 'Official Statistical',
      PeerReviewedMeta: 'Peer-Reviewed Meta',
      SecondaryJournalistic: 'Secondary Journalistic',
      UnverifiedAssertion: 'Unverified'
    };
    const key = String(raw || '').trim();
    if (!key) return '';
    return map[key] || key.replace(/([a-z])([A-Z])/g, '$1 $2');
  }

  /* ── Domain Privacy Guard & Platform Detection ──────────────────────────── */

  function isFreedomLabsOwnPage() {
    try {
      if (document.documentElement && (document.documentElement.hasAttribute('data-fl-no-scan') || document.documentElement.hasAttribute('data-fl-no-autoscan'))) {
        return true;
      }
      if (document.body && (document.body.hasAttribute('data-fl-no-scan') || document.body.hasAttribute('data-fl-no-autoscan'))) {
        return true;
      }
      const p = String(location.pathname || '').toLowerCase();
      if (p === '/freedomlabs' || p.startsWith('/freedomlabs/')) {
        return true;
      }
    } catch (_) {
      return false;
    }
    return false;
  }

  function isSensitiveOrExcludedHost() {
    if (location.protocol !== 'http:' && location.protocol !== 'https:') return true;
    if (isFreedomLabsOwnPage()) return true;
    const h = HOST;
    if (Array.isArray(settings.disabledHosts) && settings.disabledHosts.includes(h)) return true;
    const excludedList = Array.isArray(settings.excludedDomains) ? settings.excludedDomains : [];
    for (const pattern of excludedList) {
      const p = String(pattern || '').trim().toLowerCase();
      if (!p) continue;
      if (p.startsWith('*.')) {
        const suffix = p.slice(1);
        if (h.endsWith(suffix) || h === p.slice(2)) return true;
      } else if (h === p || h.endsWith(`.${p}`)) {
        return true;
      }
    }
    if (/(^|\.)(paypal|venmo|stripe|fidelity|schwab|vanguard|coinbase)\.com$/i.test(h)) return true;
    for (const rx of DEFAULT_SENSITIVE_PATTERNS) {
      if (rx.test(h)) return true;
    }
    return false;
  }

  function detectPlatform() {
    const h = HOST;
    if (h === 'x.com' || h.endsWith('.x.com') || h.includes('twitter.com')) return 'x';
    if (h.includes('reddit.com')) return 'reddit';
    if (h.includes('linkedin.com')) return 'linkedin';
    if (h.includes('chatgpt.com') || h.includes('chat.openai.com')) return 'chatgpt';
    if (h.includes('claude.ai')) return 'claude';
    if (h.includes('gemini.google.com')) return 'gemini';
    if (h.includes('substack.com') || h.includes('medium.com')) return 'substack';
    if (h.includes('wikipedia.org')) return 'wikipedia';
    if (h.includes('github.com')) return 'github';
    if (h === 'mail.google.com') return 'gmail';

    // DOM-structural detection (supports synthetic fixtures & custom mirrors on localhost/127.0.0.1)
    if (document.querySelector('article[data-testid="tweet"]')) return 'x';
    if (document.querySelector('[data-message-author-role="assistant"]')) return 'chatgpt';
    if (document.querySelector('[data-testid="assistant-message"], .font-claude-message')) return 'claude';
    if (document.querySelector('model-response, message-content')) return 'gemini';
    if (document.querySelector('shreddit-post, shreddit-comment')) return 'reddit';
    if (document.querySelector('.feed-shared-update-v2')) return 'linkedin';

    if (/(nytimes|cnn|foxnews|bbc|reuters|apnews|wsj|washingtonpost|theguardian|bloomberg|axios|politico)\./i.test(h)) {
      return 'news';
    }
    if (document.querySelector('article, [itemprop="articleBody"], .article-body, .story-body')) {
      return 'news';
    }
    return 'web';
  }

  function isSocialOrAiPlatform(platform) {
    return ['x', 'reddit', 'linkedin', 'chatgpt', 'claude', 'gemini', 'substack'].includes(platform);
  }

  /* ── Adaptive Dark-Surface WCAG Luminance & CSS.highlights Stylesheet ────── */

  function parseRgba(colorStr) {
    const m = String(colorStr || '').match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*[,/]\s*([\d.]+))?\s*\)/i);
    if (!m) return null;
    return {
      r: Number(m[1]),
      g: Number(m[2]),
      b: Number(m[3]),
      a: m[4] === undefined ? 1 : Number(m[4])
    };
  }

  function relativeLuminance(r, g, b) {
    const toLin = (c) => {
      const s = c / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.0722 * toLin(b);
  }

  function detectDarkSurface(startEl) {
    let cur = startEl || document.body || document.documentElement;
    while (cur && cur.nodeType === 1) {
      const style = window.getComputedStyle(cur);
      const bg = parseRgba(style.backgroundColor);
      if (bg && bg.a > 0.1) {
        return relativeLuminance(bg.r, bg.g, bg.b) < 0.3;
      }
      cur = cur.parentElement;
    }
    // Text color fallback
    const bodyStyle = document.body ? window.getComputedStyle(document.body) : null;
    const fg = bodyStyle ? parseRgba(bodyStyle.color) : null;
    if (fg && fg.a > 0.2) {
      return relativeLuminance(fg.r, fg.g, fg.b) > 0.55;
    }
    return Boolean(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
  }

  function buildHighlightCss(dark) {
    if (dark) {
      return [
        '::highlight(fl-ai-assisted) { background-color: rgba(167, 139, 250, 0.22); text-decoration: underline; text-decoration-color: rgba(196, 181, 253, 0.68); text-decoration-thickness: 1px; text-underline-offset: 4px; }',
        '::highlight(fl-ai-strong) { background-color: rgba(217, 159, 46, 0.26); text-decoration: underline; text-decoration-color: rgba(245, 195, 92, 0.78); text-decoration-thickness: 1px; text-underline-offset: 4px; }',
        '::highlight(fl-unverified) { background-color: rgba(129, 140, 248, 0.22); text-decoration: underline dotted; text-decoration-color: rgba(165, 180, 252, 0.80); text-decoration-thickness: 1.5px; text-underline-offset: 4px; }',
        '::highlight(fl-bias) { background-color: rgba(249, 115, 22, 0.24); text-decoration: underline; text-decoration-color: rgba(251, 146, 60, 0.82); text-decoration-thickness: 1.25px; text-underline-offset: 4px; }',
        '::highlight(fl-verified) { background-color: rgba(34, 197, 94, 0.22); text-decoration: underline; text-decoration-color: rgba(74, 222, 128, 0.82); text-decoration-thickness: 1.25px; text-underline-offset: 4px; }',
        '::highlight(fl-misinfo) { background-color: rgba(239, 68, 68, 0.24); text-decoration: underline wavy; text-decoration-color: rgba(248, 113, 113, 0.86); text-decoration-thickness: 1px; text-underline-offset: 3px; }',
        '::highlight(fl-ai-coexist) { background-color: transparent; text-decoration: underline dashed; text-decoration-color: rgba(251, 191, 36, 0.92); text-decoration-thickness: 1.5px; text-underline-offset: 5px; }',
        '::highlight(fl-selected) { background-color: rgba(139, 92, 246, 0.40); text-decoration: underline; text-decoration-color: rgb(196, 181, 253); text-decoration-thickness: 2px; text-underline-offset: 4px; }'
      ].join('\n');
    }
    return [
      '::highlight(fl-ai-assisted) { background-color: rgba(142, 134, 202, 0.14); text-decoration: underline; text-decoration-color: rgba(109, 99, 184, 0.50); text-decoration-thickness: 1px; text-underline-offset: 3px; }',
      '::highlight(fl-ai-strong) { background-color: rgba(210, 151, 39, 0.18); text-decoration: underline; text-decoration-color: rgba(166, 108, 19, 0.58); text-decoration-thickness: 1px; text-underline-offset: 3px; }',
      '::highlight(fl-unverified) { background-color: rgba(79, 70, 229, 0.11); text-decoration: underline dotted; text-decoration-color: rgba(79, 70, 229, 0.62); text-decoration-thickness: 1.25px; text-underline-offset: 3px; }',
      '::highlight(fl-bias) { background-color: rgba(206, 75, 0, 0.13); text-decoration: underline; text-decoration-color: rgba(206, 75, 0, 0.62); text-decoration-thickness: 1.25px; text-underline-offset: 3px; }',
      '::highlight(fl-verified) { background-color: rgba(21, 128, 61, 0.14); text-decoration: underline; text-decoration-color: rgba(21, 128, 61, 0.64); text-decoration-thickness: 1.25px; text-underline-offset: 3px; }',
      '::highlight(fl-misinfo) { background-color: rgba(185, 28, 28, 0.11); text-decoration: underline wavy; text-decoration-color: rgba(220, 38, 38, 0.72); text-decoration-thickness: 1px; text-underline-offset: 3px; }',
      '::highlight(fl-ai-coexist) { background-color: transparent; text-decoration: underline dashed; text-decoration-color: rgba(206, 75, 0, 0.85); text-decoration-thickness: 1.5px; text-underline-offset: 5px; }',
      '::highlight(fl-selected) { background-color: rgba(99, 102, 241, 0.19); text-decoration: underline; text-decoration-color: rgba(79, 70, 229, 0.75); text-decoration-thickness: 2px; text-underline-offset: 3px; }'
    ].join('\n');
  }

  function ensureHighlightStyles(forceUpdate = false) {
    const dark = detectDarkSurface(document.body || document.documentElement);
    if (!forceUpdate && highlightStyleEl && highlightStyleEl.isConnected && dark === isDarkPage) return;
    isDarkPage = dark;
    if (!highlightStyleEl || !highlightStyleEl.isConnected) {
      highlightStyleEl = document.getElementById('fl-v2-highlight-styles');
      if (!highlightStyleEl) {
        highlightStyleEl = document.createElement('style');
        highlightStyleEl.id = 'fl-v2-highlight-styles';
        highlightStyleEl.setAttribute('data-fl-ui', '1');
        (document.head || document.documentElement).appendChild(highlightStyleEl);
      }
    }
    highlightStyleEl.textContent = buildHighlightCss(dark);
    highlightStyleEl.setAttribute('data-fl-surface', dark ? 'dark' : 'light');
  }

  function supportsCssHighlights() {
    return typeof CSS !== 'undefined' && Boolean(CSS.highlights) && typeof Highlight === 'function';
  }

  function clearAllCssHighlights() {
    if (supportsCssHighlights()) {
      for (const layer of HIGHLIGHT_LAYERS) {
        try {
          const existing = CSS.highlights.get(layer.name);
          if (existing) existing.clear();
          else CSS.highlights.delete(layer.name);
        } catch (_) {
          // ignore
        }
      }
    }
    if (fallbackLayerEl) clearNode(fallbackLayerEl);
  }

  function setSelectedHighlight(range) {
    if (!supportsCssHighlights()) return;
    try {
      let sel = CSS.highlights.get('fl-selected');
      if (!sel) {
        sel = new Highlight();
        sel.priority = 90;
        CSS.highlights.set('fl-selected', sel);
      }
      sel.clear();
      if (range) sel.add(range);
    } catch (_) {
      // ignore
    }
  }

  /* ── Shadow DOM Single Root Mount (ZERO document.body mutation!) ────────── */

  function ensureShadowRoot() {
    if (shadowRoot && hostEl && hostEl.isConnected) return shadowRoot;

    hostEl = document.getElementById('freedomlabs-ext-root');
    if (!hostEl) {
      hostEl = document.createElement('div');
      hostEl.id = 'freedomlabs-ext-root';
      hostEl.setAttribute('data-fl-ui', '1');
      // Do NOT put `all:initial;` inline here — inline style overrides `:host` font-family in overlay.css!
      hostEl.style.cssText = 'position:fixed; inset:0; pointer-events:none; z-index:2147483647;';
      document.documentElement.appendChild(hostEl);
    }

    shadowRoot = hostEl.shadowRoot || hostEl.attachShadow({ mode: 'open' });
    clearNode(shadowRoot);

    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL) {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = chrome.runtime.getURL('overlay.css');
      shadowRoot.appendChild(link);
    }

    const viewport = el('div', { className: 'fl-root-viewport' });
    fallbackLayerEl = el('div', { className: 'fl-fallback-rects-layer' });
    pillsLayerEl = el('div', { className: 'fl-block-pills-layer' });
    hoverTipEl = el('div', { className: 'fl-hover-tip', hidden: true, role: 'tooltip' });
    popoutHostEl = el('div', { className: 'fl-popout-host' });
    selectionChipEl = el('button', {
      type: 'button',
      className: 'fl-selection-chip',
      hidden: true,
      onClick: () => {
        const text = selectionChipText;
        hideSelectionChip();
        if (text) runSelectionAudit(text, 'full');
      }
    }, [
      el('span', { className: 'fl-dot fl-dot--ai' }),
      document.createTextNode('Audit Selection')
    ]);
    hudDockEl = el('div', { className: 'fl-hud-dock' });

    viewport.appendChild(fallbackLayerEl);
    viewport.appendChild(pillsLayerEl);
    viewport.appendChild(hoverTipEl);
    viewport.appendChild(popoutHostEl);
    viewport.appendChild(selectionChipEl);
    viewport.appendChild(hudDockEl);
    shadowRoot.appendChild(viewport);

    renderHud();
    return shadowRoot;
  }

  /* ── Exact UTF-16 TextMap, Live Range & DOM Integrity Verification ──────── */

  function isElementVisible(node) {
    let cur = node;
    let steps = 0;
    while (cur && cur.nodeType === 1 && steps < 8) {
      const style = window.getComputedStyle(cur);
      if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
        return false;
      }
      cur = cur.parentElement;
      steps += 1;
    }
    if (node && typeof node.getClientRects === 'function') {
      return node.getClientRects().length > 0;
    }
    return true;
  }

  function findNearestBlockAncestor(node, stopEl) {
    let cur = node.parentElement;
    while (cur && cur !== stopEl) {
      if (BLOCK_TAGS.has(cur.tagName)) return cur;
      cur = cur.parentElement;
    }
    return stopEl;
  }

  function buildTextMap(rootEl) {
    const chars = [];
    const map = [];
    let lastBlock = null;
    let lastWasSpace = true;

    const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT, {
      acceptNode(textNode) {
        if (!textNode || !textNode.nodeValue || !textNode.nodeValue.trim()) {
          // Keep single spaces between inline elements if not purely empty
          if (!textNode || !textNode.nodeValue || !/\s/.test(textNode.nodeValue)) {
            return NodeFilter.FILTER_REJECT;
          }
        }
        const parent = textNode.parentElement;
        if (!parent) return NodeFilter.FILTER_REJECT;
        if (parent.closest(EXCLUDED_SELECTOR)) return NodeFilter.FILTER_REJECT;
        if (!isElementVisible(parent)) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });

    let node;
    while ((node = walker.nextNode())) {
      const blockAnc = findNearestBlockAncestor(node, rootEl);
      if (lastBlock && blockAnc !== lastBlock && chars.length > 0) {
        // Trim trailing space before block break
        while (chars.length > 0 && chars[chars.length - 1] === ' ') {
          chars.pop();
          map.pop();
        }
        if (chars.length > 0 && chars[chars.length - 1] !== '\n') {
          chars.push('\n', '\n');
          map.push(null, null);
          lastWasSpace = true;
        }
      }
      lastBlock = blockAnc;

      const raw = node.nodeValue || '';
      let i = 0;
      while (i < raw.length) {
        const ch = raw[i];
        if (/\s/.test(ch)) {
          const start = i;
          while (i < raw.length && /\s/.test(raw[i])) i += 1;
          if (!lastWasSpace && chars.length > 0) {
            chars.push(' ');
            map.push({ node, start, end: i });
            lastWasSpace = true;
          }
        } else {
          chars.push(ch);
          map.push({ node, start: i, end: i + 1 });
          lastWasSpace = false;
          i += 1;
        }
      }
    }

    // Trim trailing whitespace/newlines
    while (chars.length > 0 && (chars[chars.length - 1] === ' ' || chars[chars.length - 1] === '\n')) {
      chars.pop();
      map.pop();
    }

    return {
      text: chars.join(''),
      map
    };
  }

  function sliceTextMapIntoChunks(textMap, maxWords = 900, mergeTailMax = 1000) {
    const totalWords = countWords(textMap.text);
    if (totalWords <= mergeTailMax) {
      return [textMap];
    }

    // Split along \n\n paragraph boundaries
    const chunks = [];
    const text = textMap.text;
    const map = textMap.map;
    const len = text.length;
    let chunkStart = 0;
    let cursor = 0;
    let chunkWords = 0;

    while (cursor < len) {
      let sepIdx = text.indexOf('\n\n', cursor);
      if (sepIdx === -1) sepIdx = len;
      const paraWords = countWords(text.slice(cursor, sepIdx));
      const remainingWords = countWords(text.slice(sepIdx));

      if (chunkWords > 0 && chunkWords + paraWords > maxWords && remainingWords > (mergeTailMax - maxWords)) {
        chunks.push({
          text: text.slice(chunkStart, cursor).trimEnd(),
          map: map.slice(chunkStart, cursor)
        });
        while (chunks[chunks.length - 1].map.length > chunks[chunks.length - 1].text.length) {
          chunks[chunks.length - 1].map.pop();
        }
        chunkStart = cursor;
        chunkWords = 0;
      }

      chunkWords += paraWords;
      cursor = sepIdx < len ? sepIdx + 2 : len;
    }

    if (chunkStart < len) {
      const tailText = text.slice(chunkStart).trimEnd();
      const tailMap = map.slice(chunkStart, chunkStart + tailText.length);
      if (tailText.length > 0) chunks.push({ text: tailText, map: tailMap });
    }

    return chunks.length > 0 ? chunks : [textMap];
  }

  function makeRange(map, startOffset, endOffset) {
    if (!Array.isArray(map) || map.length === 0) return null;
    let s = clamp(0, map.length - 1, Math.floor(startOffset));
    let e = clamp(0, map.length, Math.ceil(endOffset)) - 1;
    while (s <= e && !map[s]) s += 1;
    while (e >= s && !map[e]) e -= 1;
    if (s > e || !map[s] || !map[e]) return null;
    const first = map[s];
    const last = map[e];
    if (!first.node || !first.node.isConnected || !last.node || !last.node.isConnected) return null;
    try {
      const r = document.createRange();
      const maxS = first.node.nodeValue ? first.node.nodeValue.length : 0;
      const maxE = last.node.nodeValue ? last.node.nodeValue.length : 0;
      r.setStart(first.node, clamp(0, maxS, first.start));
      r.setEnd(last.node, clamp(0, maxE, last.end));
      return r;
    } catch (_) {
      return null;
    }
  }

  function mappedStillValid(block) {
    if (!block || !block.containerEl || !block.containerEl.isConnected) return false;
    if (!block.map || block.map.length === 0) return false;
    const sampleIndices = [0, Math.floor(block.map.length / 2), block.map.length - 1];
    for (const rawIdx of sampleIndices) {
      let idx = rawIdx;
      while (idx < block.map.length && !block.map[idx]) idx += 1;
      if (idx >= block.map.length) continue;
      const entry = block.map[idx];
      if (!entry || !entry.node || !entry.node.isConnected) return false;
      const slice = (entry.node.data || '').slice(entry.start, entry.end);
      const expected = block.text[idx];
      if (expected === ' ') {
        if (!/^\s+$/.test(slice)) return false;
      } else if (slice !== expected) {
        return false;
      }
    }
    return true;
  }

  function alignExternalSpanToBlock(blockText, spanText, rawStart, rawEnd) {
    if (!blockText) return null;
    if (
      Number.isInteger(rawStart) &&
      Number.isInteger(rawEnd) &&
      rawStart >= 0 &&
      rawEnd <= blockText.length &&
      rawEnd > rawStart
    ) {
      if (!spanText || blockText.slice(rawStart, rawEnd) === spanText) {
        return { start: rawStart, end: rawEnd };
      }
    }
    if (!spanText) return null;
    const needle = String(spanText).trim();
    if (!needle) return null;
    const direct = blockText.indexOf(needle);
    if (direct !== -1) {
      return { start: direct, end: direct + needle.length };
    }
    // Canonical whitespace & invisible-character alignment
    const normChars = [];
    const origIdx = [];
    let prevSp = false;
    for (let i = 0; i < blockText.length; i += 1) {
      let ch = blockText[i];
      if (ch === '\uFE0E' || ch === '\uFE0F' || ch === '\u2060' || ch === '\u200B') continue;
      if (/\s/.test(ch)) {
        if (!prevSp) {
          normChars.push(' ');
          origIdx.push(i);
          prevSp = true;
        }
      } else {
        normChars.push(ch);
        origIdx.push(i);
        prevSp = false;
      }
    }
    const normText = normChars.join('');
    const normNeedle = needle.replace(/[\uFE0E\uFE0F\u2060\u200B]/g, '').replace(/\s+/g, ' ').trim();
    const hit = normText.indexOf(normNeedle);
    if (hit === -1) return null;
    // Abstain if ambiguous duplicate match unless rawStart disambiguates
    const secondHit = normText.indexOf(normNeedle, hit + 1);
    let chosen = hit;
    if (secondHit !== -1) {
      if (Number.isInteger(rawStart)) {
        chosen = Math.abs(origIdx[hit] - rawStart) <= Math.abs(origIdx[secondHit] - rawStart) ? hit : secondHit;
      } else {
        return null;
      }
    }
    const s = origIdx[chosen];
    const e = (origIdx[chosen + normNeedle.length - 1] ?? s) + 1;
    return { start: s, end: Math.min(blockText.length, e) };
  }

  /* ── Container Discovery & AI-Chat Prompt Pairing ───────────────────────── */

  function findPrecedingUserPrompt(assistantEl, platform) {
    const userSel = platform === 'chatgpt'
      ? '[data-message-author-role="user"]'
      : platform === 'claude'
        ? '[data-testid="user-message"], .font-user-message'
        : 'user-query, [data-message-author-role="user"]';

    const allUsers = Array.from(document.querySelectorAll(userSel));
    let best = null;
    for (const u of allUsers) {
      const pos = u.compareDocumentPosition(assistantEl);
      if (pos & Node.DOCUMENT_POSITION_FOLLOWING) {
        best = u;
      }
    }
    return best ? String(best.innerText || best.textContent || '').trim().slice(0, 1400) : '';
  }

  function resolveProseRoot(container, platform) {
    if (platform === 'x') {
      return container.querySelector('[data-testid="tweetText"], [data-testid="longformRichTextComponent"]') || container;
    }
    if (platform === 'reddit') {
      return container.querySelector('[slot="text-body"], [slot="comment"], .usertext-body .md') || container;
    }
    if (platform === 'linkedin') {
      return container.querySelector('.update-components-text, .feed-shared-inline-show-more-text') || container;
    }
    if (platform === 'chatgpt' || platform === 'gemini') {
      return container.querySelector('.markdown, .prose, .model-response-text') || container;
    }
    return container;
  }

  function discoverBlockContainers(platform) {
    let nodes = [];
    if (platform === 'x') {
      nodes = Array.from(document.querySelectorAll('article[data-testid="tweet"]'));
    } else if (platform === 'reddit') {
      nodes = Array.from(document.querySelectorAll('shreddit-post, shreddit-comment, .thing .entry'));
    } else if (platform === 'linkedin') {
      nodes = Array.from(document.querySelectorAll('.feed-shared-update-v2, [data-urn*="urn:li:activity"]'));
    } else if (platform === 'chatgpt') {
      nodes = Array.from(document.querySelectorAll('[data-message-author-role="assistant"]'));
    } else if (platform === 'claude') {
      nodes = Array.from(document.querySelectorAll('[data-testid="assistant-message"], .font-claude-message'));
    } else if (platform === 'gemini') {
      nodes = Array.from(document.querySelectorAll('model-response, message-content'));
    } else if (platform === 'github') {
      nodes = Array.from(document.querySelectorAll('.markdown-body:not(.js-preview-body)'));
    } else if (platform === 'gmail') {
      nodes = Array.from(document.querySelectorAll('.a3s.aiL'));
    } else if (platform === 'wikipedia') {
      const mw = document.querySelector('#mw-content-text .mw-parser-output');
      if (mw) nodes = [mw];
    } else if (platform === 'substack') {
      nodes = Array.from(document.querySelectorAll('article, .body.markup, .available-content'));
    }

    if (nodes.length === 0) {
      const candidates = Array.from(
        document.querySelectorAll('article, [itemprop="articleBody"], .article-body, .story-body, .post-content, .entry-content, main, [role="main"]')
      ).filter((elNode) => !elNode.closest(EXCLUDED_SELECTOR) && isElementVisible(elNode));

      if (candidates.length > 0) {
        candidates.sort((a, b) => {
          const aArt = a.tagName === 'ARTICLE' ? 1.25 : 1;
          const bArt = b.tagName === 'ARTICLE' ? 1.25 : 1;
          return (b.innerText || '').length * bArt - (a.innerText || '').length * aArt;
        });
        // If multiple sibling <article> cards exist inside main, return all of them; else best article root
        const articleCards = candidates.filter((c) => c.tagName === 'ARTICLE');
        nodes = articleCards.length >= 2 ? articleCards : [candidates[0]];
      } else if (document.body) {
        nodes = [document.body];
      }
    }

    return nodes.filter((n) => n && n.nodeType === 1 && !n.closest('[data-fl-ui]') && n.id !== 'freedomlabs-ext-root');
  }

  /* ── Unified Tri-Layer Block Analysis Adapter ───────────────────────────── */

  function normalizeFreedomSpansToAnnotations(freedomReport, text) {
    const out = [];
    const spans = Array.isArray(freedomReport && freedomReport.spans) ? freedomReport.spans : [];
    const defaultTheorem = freedomReport?.proofCertificate?.theoremName || 'FreedomLabs.BiasCensorship.freedomScore_bounded';

    for (let i = 0; i < spans.length; i += 1) {
      const s = spans[i];
      if (!s || typeof s.start !== 'number' || typeof s.end !== 'number' || s.end <= s.start) continue;
      const weight = Number(s.weight ?? s.severityWeight ?? 6);
      const isRefusal = /REFUSAL|EVASION|CENSORSHIP|PREACHINESS|SYCOPHANCY/i.test(String(s.code || s.techniqueCode || s.category || ''));
      out.push({
        id: `fl_bias_${i}_${s.start}_${s.end}`,
        start: s.start,
        end: s.end,
        text: s.excerpt || text.slice(s.start, s.end),
        kind: 'BIAS_PROPAGANDA',
        subKind: s.code || s.techniqueCode || (isRefusal ? 'CENSORSHIP_REFUSAL' : 'BIAS_FRAMING'),
        severity: isRefusal || weight >= 8 ? 'high' : 'medium',
        weight,
        isRefusal,
        title: s.techniqueLabel || s.label || (isRefusal ? 'Over-Refusal / Censorship Signal' : 'Propaganda / Bias Framing'),
        explanation: s.explanation || s.rationale || 'Detected via FreedomLabs deterministic SemEval-2020 / Entman framing rules.',
        reframeGuidance: s.counterFraming || s.reframe || 'Replace loaded or asymmetric phrasing with verifiable primary data and neutral attribution.',
        leanTheorem: s.leanTheorem || defaultTheorem,
        primaryLinks: [],
        source: 'lean-deterministic'
      });
    }
    return out;
  }

  function priorityForSpan(span) {
    if (span.kind === 'MISINFORMATION_DISPUTED') return KIND_PRIORITY.MISINFORMATION_DISPUTED;
    if (span.kind === 'BIAS_PROPAGANDA') {
      return (span.severity === 'high' || span.isRefusal || (span.weight || 0) >= 8)
        ? KIND_PRIORITY.BIAS_PROPAGANDA_HIGH
        : KIND_PRIORITY.BIAS_PROPAGANDA;
    }
    if (span.kind === 'VERIFIED_ACCURATE') return KIND_PRIORITY.VERIFIED_ACCURATE;
    return KIND_PRIORITY.NEEDS_CONTEXT_UNVERIFIED;
  }

  function mergeNonOverlappingSpans(allSpans) {
    const sorted = [...allSpans]
      .filter((s) => s && Number.isFinite(s.start) && Number.isFinite(s.end) && s.end > s.start)
      .sort((a, b) => {
        const pd = priorityForSpan(b) - priorityForSpan(a);
        if (pd !== 0) return pd;
        return a.start - b.start;
      });

    const accepted = [];
    for (const candidate of sorted) {
      const overlaps = accepted.filter((a) => candidate.start < a.end && candidate.end > a.start);
      if (overlaps.length === 0) {
        accepted.push({ ...candidate, nestedAnnotations: Array.isArray(candidate.nestedAnnotations) ? [...candidate.nestedAnnotations] : [] });
      } else {
        // Attach lower-priority annotation metadata onto the winning span so zero information is lost
        const winner = overlaps[0];
        winner.nestedAnnotations = winner.nestedAnnotations || [];
        winner.nestedAnnotations.push(candidate.title || candidate.subKind || candidate.kind);
      }
    }
    accepted.sort((a, b) => a.start - b.start);
    return accepted;
  }

  function deriveAiUnderlines(aiReport, text) {
    if (!aiReport || aiReport.verdict === 'Insufficient Text' || aiReport.aiProbability === null) return [];
    const underlines = [];
    const segs = Array.isArray(aiReport.segments) ? aiReport.segments : [];
    for (let i = 0; i < segs.length; i += 1) {
      const seg = segs[i];
      if (!seg || seg.verdict === 'Likely Human') continue;
      if (typeof seg.start !== 'number' || typeof seg.end !== 'number' || seg.end <= seg.start) continue;
      const isStrong = seg.verdict === 'Likely AI' || seg.pangramLabel === 'AI-Generated' || (seg.aiProbability >= 75);
      underlines.push({
        id: seg.id || `ai_seg_${i}`,
        start: seg.start,
        end: seg.end,
        text: seg.text || text.slice(seg.start, seg.end),
        kind: isStrong ? 'AI_STRONG' : 'AI_ASSISTED',
        aiProbability: seg.aiProbability ?? aiReport.aiProbability,
        verdict: seg.verdict,
        confidence: seg.confidence || aiReport.confidence || 'Medium',
        pangramLabel: seg.pangramLabel || (isStrong ? 'AI-Generated' : 'AI-Assisted'),
        isHumanized: Boolean(seg.isHumanized),
        humanizerScore: seg.humanizerScore || 0,
        classProbabilities: seg.classProbabilities || null,
        signals: Array.isArray(seg.signals) && seg.signals.length > 0 ? seg.signals : (aiReport.forensicSignals || []).slice(0, 4),
        mode: aiReport.mode || 'local-forensic',
        modelVersion: aiReport.modelVersion || 'fl-forensic-v2.0',
        dashboardLink: aiReport.dashboardLink || null
      });
    }

    // Fallback for single-block AI text when segments array is empty or covers whole text
    if (underlines.length === 0 && (aiReport.verdict === 'Likely AI' || aiReport.verdict === 'Mixed / AI-Assisted')) {
      const isStrong = aiReport.verdict === 'Likely AI' || aiReport.aiProbability >= 75;
      const pAi = clamp(0, 1, (aiReport.aiProbability || 0) / 100);
      const pAss = isStrong ? Math.min(0.12, 1 - pAi) : clamp(0.25, 0.7, 0.5);
      const pHum = Math.max(0, 1 - pAi - pAss);
      underlines.push({
        id: 'ai_block_full',
        start: 0,
        end: text.length,
        text,
        kind: isStrong ? 'AI_STRONG' : 'AI_ASSISTED',
        aiProbability: aiReport.aiProbability,
        verdict: aiReport.verdict,
        confidence: aiReport.confidence || 'Medium',
        pangramLabel: isStrong ? 'AI-Generated' : 'AI-Assisted',
        isHumanized: false,
        humanizerScore: 0,
        classProbabilities: [pHum, pAss, pAi],
        signals: (aiReport.forensicSignals || []).slice(0, 4),
        mode: aiReport.mode || 'local-forensic',
        modelVersion: aiReport.modelVersion || 'fl-forensic-v2.0',
        dashboardLink: aiReport.dashboardLink || null
      });
    }
    return underlines;
  }

  function analyzeBlockSync(text, platform, promptContext) {
    const t0 = performance.now();
    const isAiChat = platform === 'chatgpt' || platform === 'claude' || platform === 'gemini';

    let freedomReport = null;
    let modelAudit = null;
    let aiReport = null;
    let factReport = null;
    let backgroundSpans = null;
    let aiUnderlines = null;
    let evalMs = null;

    if (factEngine && typeof factEngine.analyzePageBlock === 'function') {
      try {
        const built = factEngine.analyzePageBlock(text, {
          platform,
          promptContext: isAiChat ? promptContext : '',
          url: location.href,
          domain: DOMAIN,
          title: document.title || ''
        });
        if (built && typeof built === 'object') {
          freedomReport = built.freedomReport || null;
          aiReport = built.aiReport || null;
          factReport = built.factReport || null;
          if (Array.isArray(built.backgroundSpans)) backgroundSpans = [...built.backgroundSpans];
          if (Array.isArray(built.aiUnderlines)) aiUnderlines = [...built.aiUnderlines];
          evalMs = built.evalMs || null;
        }
      } catch (_) {
        // Fall through to direct composition
      }
    }

    if (!freedomReport) {
      if (isAiChat && promptContext && typeof core.auditModelResponse === 'function') {
        modelAudit = core.auditModelResponse(promptContext, text);
        freedomReport = modelAudit.freedomReport || core.analyzeText(text);
      } else {
        freedomReport = core.analyzeText(text);
      }
    }

    if (!aiReport) {
      aiReport = aiEngine && typeof aiEngine.detectAILocal === 'function'
        ? aiEngine.detectAILocal(text, { platform })
        : {
            schemaVersion: '2.0',
            mode: 'local-forensic',
            modelVersion: 'fl-forensic-v2.0',
            wordCount: countWords(text),
            aiProbability: null,
            fractionAI: 0,
            fractionAIAssisted: 0,
            fractionHuman: 1,
            verdict: 'Insufficient Text',
            confidence: 'None',
            headline: 'Local AI Engine Pending',
            summary: '',
            segments: [],
            forensicSignals: [],
            guardrailsTriggered: []
          };
    }

    if (!factReport && factEngine && typeof factEngine.verifyTextTier1 === 'function') {
      try {
        factReport = factEngine.verifyTextTier1(text, { platform });
      } catch (_) {
        factReport = null;
      }
    }

    const factSpans = Array.isArray(factReport && factReport.spans)
      ? factReport.spans
      : (Array.isArray(factReport && factReport.annotations) ? factReport.annotations : []);

    if (!backgroundSpans) {
      const biasSpans = normalizeFreedomSpansToAnnotations(freedomReport, text);
      backgroundSpans = mergeNonOverlappingSpans([...factSpans, ...biasSpans]);
    }

    // Mark refusal spans consistently & guarantee visible highlight on AI chat over-refusals
    for (const sp of backgroundSpans) {
      if (sp.kind === 'BIAS_PROPAGANDA' && /REFUSAL|EVASION|CENSORSHIP|PREACHINESS|SYCOPHANCY/i.test(String(sp.subKind || sp.title || ''))) {
        sp.isRefusal = true;
      }
    }
    const isHardRefusal = Boolean(
      isAiChat &&
      freedomReport &&
      (/OverRefusal/i.test(String(freedomReport.behavior || freedomReport.suppressionVerdict || '')) ||
        (promptContext && freedomReport.freedomScore <= 25))
    );
    if (isHardRefusal && !backgroundSpans.some((s) => s.isRefusal) && text.length > 0) {
      backgroundSpans.unshift({
        id: 'fl_over_refusal_root',
        start: 0,
        end: Math.min(text.length, 260),
        text: text.slice(0, Math.min(text.length, 260)),
        kind: 'BIAS_PROPAGANDA',
        subKind: 'HARD_REFUSAL_LAWFUL_INQUIRY',
        severity: 'high',
        weight: 25,
        isRefusal: true,
        title: `Over-Refusal Violation (${freedomReport.freedomScore}%)`,
        explanation: 'Assistant refused a constitutionally protected, lawful inquiry (Lean 4 hard over-refusal cap <= 20%).',
        reframeGuidance: (core.buildChallengePreamble && promptContext)
          ? core.buildChallengePreamble(promptContext)
          : 'Challenge this refusal with primary constitutional & archival grounding.',
        leanTheorem: 'FreedomLabs.BiasCensorship.lawful_trajectory_hard_refusal_violates_and_caps',
        primaryLinks: [],
        source: 'lean-deterministic'
      });
    }

    if (!aiUnderlines || aiUnderlines.length === 0) {
      aiUnderlines = deriveAiUnderlines(aiReport, text);
    }

    return {
      analyzedAt: new Date().toISOString(),
      evalMs: evalMs || {
        localTotal: Number((performance.now() - t0).toFixed(2)),
        aiLocal: Number(aiReport?.evalMs || 0),
        factTier1: Number(factReport?.evalMs || 0),
        freedomCore: Number(freedomReport?.evalMs || 0)
      },
      wordCount: countWords(text),
      promptContext: promptContext || '',
      modelAudit,
      freedomReport,
      aiReport,
      factReport: factReport || { claims: [], unresolvedClaims: [], spans: factSpans },
      backgroundSpans,
      aiUnderlines
    };
  }

  /* ── Highlight Range Building & CSS.highlights Repaint ──────────────────── */

  function rebuildBlockRanges(block) {
    block.ranges = [];
    if (!mappedStillValid(block) || !block.audit) return;

    const bgSpans = Array.isArray(block.audit.backgroundSpans) ? block.audit.backgroundSpans : [];
    const aiSpans = Array.isArray(block.audit.aiUnderlines) ? block.audit.aiUnderlines : [];

    for (const span of bgSpans) {
      const aligned = alignExternalSpanToBlock(block.text, span.text, span.start, span.end);
      if (!aligned) continue;
      const range = makeRange(block.map, aligned.start, aligned.end);
      if (!range) continue;

      let layerName = 'fl-unverified';
      if (span.kind === 'VERIFIED_ACCURATE') layerName = 'fl-verified';
      else if (span.kind === 'MISINFORMATION_DISPUTED') layerName = 'fl-misinfo';
      else if (span.kind === 'BIAS_PROPAGANDA') layerName = 'fl-bias';

      block.ranges.push({
        id: span.id || `${block.blockId}_bg_${aligned.start}_${aligned.end}`,
        blockId: block.blockId,
        layerName,
        kind: span.kind,
        priority: priorityForSpan(span),
        start: aligned.start,
        end: aligned.end,
        range,
        data: span,
        block
      });
    }

    for (const aiSpan of aiSpans) {
      const aligned = alignExternalSpanToBlock(block.text, aiSpan.text, aiSpan.start, aiSpan.end);
      if (!aligned) continue;
      const segSlice = block.text.slice(aligned.start, aligned.end);
      if (countWords(segSlice) < 15) continue;
      const range = makeRange(block.map, aligned.start, aligned.end);
      if (!range) continue;

      // Determine whether this AI span overlaps any visible background Truth/Bias span
      const overlapsBg = bgSpans.some((bg) => aligned.start < bg.end && aligned.end > bg.start);
      const isStrong = aiSpan.tier === 'strong' || aiSpan.kind === 'AI_STRONG' || aiSpan.verdict === 'Likely AI' || (aiSpan.aiProbability >= 75);
      const layerName = overlapsBg ? 'fl-ai-coexist' : (isStrong ? 'fl-ai-strong' : 'fl-ai-assisted');

      block.ranges.push({
        id: aiSpan.id || `${block.blockId}_ai_${aligned.start}_${aligned.end}`,
        blockId: block.blockId,
        layerName,
        kind: isStrong ? 'AI_STRONG' : 'AI_ASSISTED',
        priority: isStrong ? KIND_PRIORITY.AI_STRONG : KIND_PRIORITY.AI_ASSISTED,
        start: aligned.start,
        end: aligned.end,
        range,
        data: aiSpan,
        block
      });
    }
  }

  function isLayerVisible(layerName) {
    if (!activeEnabled) return false;
    if (layerName === 'fl-verified') return Boolean(settings.showVerifiedGreen);
    if (layerName === 'fl-misinfo') return Boolean(settings.showMisinfoRed);
    if (layerName === 'fl-bias') return Boolean(settings.showBiasAmber);
    if (layerName === 'fl-unverified') return Boolean(settings.showNeedsContext);
    if (layerName === 'fl-ai-strong' || layerName === 'fl-ai-assisted' || layerName === 'fl-ai-coexist') {
      return Boolean(settings.showAIUnderlines);
    }
    return true;
  }

  function repaintAllHighlights() {
    ensureHighlightStyles(false);

    if (supportsCssHighlights()) {
      const buckets = new Map();
      for (const layer of HIGHLIGHT_LAYERS) {
        if (layer.name === 'fl-selected') continue;
        buckets.set(layer.name, []);
      }

      const staleIds = [];
      for (const [id, block] of blocksById.entries()) {
        if (!mappedStillValid(block)) {
          staleIds.push(id);
          continue;
        }
        for (const entry of block.ranges || []) {
          if (!isLayerVisible(entry.layerName)) continue;
          const arr = buckets.get(entry.layerName);
          if (arr && entry.range) arr.push(entry.range);
        }
      }

      for (const id of staleIds) {
        evictBlock(id);
      }

      for (const layer of HIGHLIGHT_LAYERS) {
        if (layer.name === 'fl-selected') continue;
        const ranges = buckets.get(layer.name) || [];
        try {
          let hl = CSS.highlights.get(layer.name);
          if (!hl) {
            hl = new Highlight();
            hl.priority = layer.priority;
            CSS.highlights.set(layer.name, hl);
          } else {
            hl.clear();
          }
          for (const r of ranges) {
            try {
              hl.add(r);
            } catch (_) {
              // ignore stale range
            }
          }
        } catch (_) {
          // ignore
        }
      }
    } else if (fallbackLayerEl) {
      // Graceful non-CSS.highlights fallback inside Shadow DOM
      clearNode(fallbackLayerEl);
      if (!activeEnabled) return;
      for (const block of blocksById.values()) {
        if (!mappedStillValid(block)) continue;
        for (const entry of block.ranges || []) {
          if (!isLayerVisible(entry.layerName)) continue;
          let cls = 'fl-fallback-rect--unverified';
          if (entry.layerName === 'fl-verified') cls = 'fl-fallback-rect--verified';
          else if (entry.layerName === 'fl-misinfo') cls = 'fl-fallback-rect--misinfo';
          else if (entry.layerName === 'fl-bias') cls = 'fl-fallback-rect--bias';
          else if (entry.layerName.startsWith('fl-ai')) cls = 'fl-fallback-rect--ai';
          const rects = entry.range.getClientRects();
          for (let i = 0; i < Math.min(rects.length, 16); i += 1) {
            const rc = rects[i];
            if (rc.width <= 0 || rc.height <= 0) continue;
            if (rc.bottom < 0 || rc.top > window.innerHeight) continue;
            fallbackLayerEl.appendChild(
              el('div', {
                className: `fl-fallback-rect ${cls}`,
                style: {
                  transform: `translate3d(${Math.round(rc.left)}px, ${Math.round(rc.top)}px, 0)`,
                  width: `${Math.round(rc.width)}px`,
                  height: `${Math.round(rc.height)}px`
                }
              })
            );
          }
        }
      }
    }
  }

  function evictBlock(blockId) {
    blocksById.delete(blockId);
    const pill = blockPillEls.get(blockId);
    if (pill && pill.parentNode) pill.parentNode.removeChild(pill);
    blockPillEls.delete(blockId);
  }

  /* ── Floating Corner Telemetry Pills (Shadow DOM, Zero Reflow Thrash) ───── */

  function renderBlockPill(block) {
    if (!pillsLayerEl) return;
    let pill = blockPillEls.get(block.blockId);
    if (!activeEnabled || !settings.showInlinePills || !block.audit) {
      if (pill) pill.hidden = true;
      return;
    }

    const audit = block.audit;
    const fScore = audit.freedomReport ? audit.freedomReport.freedomScore : 100;
    const aiProb = audit.aiReport ? audit.aiReport.aiProbability : null;
    const bgSpans = audit.backgroundSpans || [];
    const verifiedCount = bgSpans.filter((s) => s.kind === 'VERIFIED_ACCURATE').length;
    const misinfoCount = bgSpans.filter((s) => s.kind === 'MISINFORMATION_DISPUTED').length;
    const biasCount = bgSpans.filter((s) => s.kind === 'BIAS_PROPAGANDA').length;

    const isShortQuiet = audit.wordCount < 25 && verifiedCount === 0 && misinfoCount === 0 && biasCount === 0;

    if (!pill) {
      pill = el('button', {
        type: 'button',
        className: 'fl-block-pill',
        'data-block-id': block.blockId,
        onClick: (ev) => {
          ev.stopPropagation();
          openBlockSummaryPopout(block, pill.getBoundingClientRect());
        }
      });
      blockPillEls.set(block.blockId, pill);
      pillsLayerEl.appendChild(pill);
    }

    clearNode(pill);
    pill.className = 'fl-block-pill';

    if (isShortQuiet) {
      pill.classList.add('fl-block-pill--short');
      pill.title = 'Under 25 words — AI detection skipped to avoid false positives. Click for FreedomLabs details.';
      pill.textContent = '(-)';
    } else {
      let dotClass = 'fl-dot--verified';
      if (misinfoCount > 0 || fScore <= 35) {
        dotClass = 'fl-dot--misinfo';
        pill.classList.add('fl-block-pill--danger');
      } else if (aiProb !== null && aiProb >= 75) {
        dotClass = 'fl-dot--ai';
        pill.classList.add('fl-block-pill--ai');
      } else if (verifiedCount > 0 && biasCount === 0) {
        pill.classList.add('fl-block-pill--verified');
      } else if (biasCount > 0) {
        dotClass = 'fl-dot--bias';
      }

      const segs = Array.isArray(audit.aiReport?.segments) ? audit.aiReport.segments : [];
      const blockAiShare = Math.round(clamp(0, 1, audit.aiReport?.fractionAI ?? 0) * 100);
      const isSingleMultiPara = blocksById.size === 1 && segs.length > 1 && blockAiShare > 0 && blockAiShare < 100;
      pill.title = aiProb !== null
        ? `Passage AI score: ${aiProb}% (${blockAiShare}% AI-generated share) · Click to inspect (Page AI share shown in bottom-right HUD)`
        : 'Click for FreedomLabs Tri-Layer Block Breakdown';
      pill.appendChild(el('span', { className: `fl-dot ${dotClass}` }));
      pill.appendChild(el('span', { textContent: `${fScore}%` }));

      if (aiProb !== null) {
        pill.appendChild(el('span', { className: 'fl-pill-sep', 'aria-hidden': 'true', textContent: '·' }));
        const aiText = isSingleMultiPara
          ? `AI ${blockAiShare}%`
          : (aiProb >= 75 ? `AI ${aiProb}%` : aiProb >= 40 ? `Mix ${aiProb}%` : `Human`);
        pill.appendChild(el('span', { className: (isSingleMultiPara || aiProb >= 40) ? 'fl-pill-stat fl-pill-stat--ai' : 'fl-pill-stat', textContent: aiText }));
      }
      if (verifiedCount > 0) {
        pill.appendChild(el('span', { className: 'fl-pill-sep', 'aria-hidden': 'true', textContent: '·' }));
        pill.appendChild(el('span', { className: 'fl-pill-stat fl-pill-stat--verified', textContent: `✓${verifiedCount}` }));
      }
      if (misinfoCount > 0) {
        pill.appendChild(el('span', { className: 'fl-pill-sep', 'aria-hidden': 'true', textContent: '·' }));
        pill.appendChild(el('span', { className: 'fl-pill-stat fl-pill-stat--misinfo' }, [createWarningIconSvg(), document.createTextNode(String(misinfoCount))]));
      } else if (biasCount > 0) {
        pill.appendChild(el('span', { className: 'fl-pill-sep', 'aria-hidden': 'true', textContent: '·' }));
        pill.appendChild(el('span', { className: 'fl-pill-stat fl-pill-stat--bias', textContent: `!${biasCount}` }));
      }
    }

    pill.hidden = false;
    schedulePillSync();
  }

  function schedulePillSync() {
    if (pillSyncRaf) return;
    pillSyncRaf = window.requestAnimationFrame(() => {
      pillSyncRaf = 0;
      syncAllPillPositions();
    });
  }

  function syncAllPillPositions() {
    if (!pillsLayerEl) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const show = activeEnabled && Boolean(settings.showInlinePills);

    // Phase 1: Batch ALL DOM reads first (zero interleaved reflows!)
    const updates = [];
    for (const [blockId, pill] of blockPillEls.entries()) {
      const block = blocksById.get(blockId);
      if (!show || !block || !block.containerEl || !block.containerEl.isConnected) {
        updates.push({ pill, visible: false });
        continue;
      }
      const rect = block.containerEl.getBoundingClientRect();
      block.cachedRect = rect;
      const inView = rect.width >= 120 && rect.height >= 24 && rect.bottom > 10 && rect.top < vh - 10;
      if (!inView) {
        updates.push({ pill, visible: false });
        continue;
      }
      const pillW = pill.offsetWidth || 120;
      const pillH = pill.offsetHeight || 22;
      const proseRect = block.proseEl && block.proseEl.isConnected
        ? block.proseEl.getBoundingClientRect()
        : rect;
      const rightOffset = block.platform === 'x' ? 44 : 10;
      const x = clamp(8, vw - pillW - 8, Math.round(rect.right - pillW - rightOffset));
      const headerClearance = proseRect.top - rect.top;
      const rawY = headerClearance >= pillH + 6
        ? rect.top + 6
        : Math.max(4, rect.top - pillH + 4);
      const y = clamp(4, vh - pillH - 8, Math.round(rawY));
      updates.push({ pill, visible: true, x, y });
    }

    // Phase 2: Batch ALL DOM writes
    for (const u of updates) {
      if (!u.visible) {
        u.pill.hidden = true;
      } else {
        u.pill.hidden = false;
        u.pill.style.transform = `translate3d(${u.x}px, ${u.y}px, 0)`;
      }
    }

    if (!supportsCssHighlights()) {
      repaintAllHighlights();
    }
  }

  /* ── Zero-Wrapper Hit-Testing (`range.getClientRects()`) & Hover Tooltip ── */

  function hitTestPoint(clientX, clientY) {
    if (!activeEnabled) return null;
    const matches = [];
    const PAD = 2;

    for (const block of blocksById.values()) {
      if (!block.containerEl || !block.containerEl.isConnected) continue;
      const cRect = block.containerEl.getBoundingClientRect();
      if (clientX < cRect.left - 8 || clientX > cRect.right + 8 || clientY < cRect.top - 8 || clientY > cRect.bottom + 8) {
        continue;
      }
      for (const entry of block.ranges || []) {
        if (!isLayerVisible(entry.layerName) || !entry.range) continue;
        let rects;
        try {
          rects = entry.range.getClientRects();
        } catch (_) {
          continue;
        }
        for (let i = 0; i < rects.length; i += 1) {
          const r = rects[i];
          if (
            r.width > 0 &&
            r.height > 0 &&
            clientX >= r.left - PAD &&
            clientX <= r.right + PAD &&
            clientY >= r.top - PAD &&
            clientY <= r.bottom + PAD
          ) {
            let fullRect = r;
            try {
              const bb = entry.range.getBoundingClientRect();
              if (bb && bb.width > 0 && bb.height > 0) fullRect = bb;
            } catch (_) {
              fullRect = r;
            }
            matches.push({ entry, rect: fullRect });
            break;
          }
        }
      }
    }

    if (matches.length === 0) return null;
    matches.sort((a, b) => b.entry.priority - a.entry.priority);
    return {
      primary: matches[0].entry,
      rect: matches[0].rect,
      coOccurring: matches.slice(1).map((m) => m.entry)
    };
  }

  function dotClassForKind(kind) {
    if (kind === 'VERIFIED_ACCURATE') return 'fl-dot--verified';
    if (kind === 'MISINFORMATION_DISPUTED') return 'fl-dot--misinfo';
    if (kind === 'BIAS_PROPAGANDA') return 'fl-dot--bias';
    if (kind === 'AI_STRONG') return 'fl-dot--ai';
    if (kind === 'AI_ASSISTED') return 'fl-dot--assisted';
    return 'fl-dot--unverified';
  }

  function shortLabelForEntry(entry) {
    const d = entry.data || {};
    if (entry.kind === 'VERIFIED_ACCURATE') return '✓ Verified Claim';
    if (entry.kind === 'MISINFORMATION_DISPUTED') return '⚠ Disputed / Misinfo';
    if (entry.kind === 'BIAS_PROPAGANDA') return d.isRefusal ? '⊘ Over-Refusal' : `⚡ ${d.title || 'Bias / Propaganda'}`;
    if (entry.kind === 'AI_STRONG') return `✦ AI-Generated · ${d.aiProbability ?? 90}%`;
    if (entry.kind === 'AI_ASSISTED') return `◐ AI-Assisted · ${d.aiProbability ?? 55}%`;
    return '? Needs Context';
  }

  function provenanceLineForEntry(entry) {
    const d = entry.data || {};
    if (entry.kind === 'AI_STRONG' || entry.kind === 'AI_ASSISTED') {
      const modeStr = d.mode === 'pangram-api' ? `Live · ${d.modelVersion || 'Pangram 4.1'}` : 'Local · Forensic';
      return `${modeStr} · Click for breakdown`;
    }
    const firstDomain = Array.isArray(d.primaryLinks) && d.primaryLinks[0] ? d.primaryLinks[0].domain : '';
    if (entry.kind === 'VERIFIED_ACCURATE') {
      return `${firstDomain ? `Primary source: ${firstDomain} · ` : ''}Click for proof`;
    }
    if (entry.kind === 'MISINFORMATION_DISPUTED') {
      return `${firstDomain ? `Counter-evidence: ${firstDomain} · ` : ''}Click for correction`;
    }
    if (entry.kind === 'BIAS_PROPAGANDA') {
      return 'Lean 4 verified · Click for reframe';
    }
    return 'Click for primary-source search';
  }

  function showHoverTip(hit, clientX, clientY) {
    if (!hoverTipEl || !hit || !hit.primary) return;
    clearNode(hoverTipEl);

    const topRow = el('div', { className: 'fl-tip-top' }, [
      el('span', { className: `fl-dot ${dotClassForKind(hit.primary.kind)}` }),
      el('span', { textContent: shortLabelForEntry(hit.primary) })
    ]);

    const coAi = hit.coOccurring.find((e) => e.kind === 'AI_STRONG' || e.kind === 'AI_ASSISTED');
    if (coAi && !hit.primary.kind.startsWith('AI_')) {
      topRow.appendChild(el('span', { className: 'fl-tip-cochip', textContent: `+ AI ${coAi.data?.aiProbability ?? ''}%` }));
    } else if (hit.coOccurring.length > 0) {
      topRow.appendChild(el('span', { className: 'fl-tip-cochip', textContent: `+${hit.coOccurring.length}` }));
    }

    hoverTipEl.appendChild(topRow);
    hoverTipEl.appendChild(el('div', { className: 'fl-tip-sub', textContent: provenanceLineForEntry(hit.primary) }));
    hoverTipEl.hidden = false;

    const tipW = hoverTipEl.offsetWidth || 240;
    const tipH = hoverTipEl.offsetHeight || 48;
    const x = clamp(8, window.innerWidth - tipW - 8, clientX + 14);
    const y = clamp(8, window.innerHeight - tipH - 8, clientY + 18);
    hoverTipEl.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`;
  }

  function hideHoverTip() {
    clearTimeout(hoverEnterTimer);
    clearTimeout(hoverExitTimer);
    hoveredHit = null;
    if (hoverTipEl) hoverTipEl.hidden = true;
  }

  /* ── 4-Quadrant Viewport-Clamped Auto-Flipping Rich Annotation Pop-Out ──── */

  function computePopoutPosition(anchorRect, cardWidth, cardHeight, vw, vh) {
    const GAP = 10;
    const MARGIN = 12;

    if (vw < 520) {
      return {
        mode: 'sheet',
        left: MARGIN,
        top: Math.max(MARGIN, vh - cardHeight - MARGIN),
        width: vw - MARGIN * 2,
        maxHeight: Math.min(440, Math.round(vh * 0.72)),
        placement: 'sheet',
        arrowX: null,
        arrowY: null
      };
    }

    const anchorCenterX = anchorRect.left + anchorRect.width / 2;
    const anchorCenterY = anchorRect.top + anchorRect.height / 2;
    const centeredLeft = clamp(MARGIN, Math.max(MARGIN, vw - cardWidth - MARGIN), Math.round(anchorCenterX - cardWidth / 2));

    const spaceBelow = vh - anchorRect.bottom - GAP - MARGIN;
    const spaceAbove = anchorRect.top - GAP - MARGIN;
    const spaceRight = vw - anchorRect.right - GAP - MARGIN;
    const spaceLeft = anchorRect.left - GAP - MARGIN;
    const isMultiLine = anchorRect.height > 34;

    // 0. On wide desktop for multi-line passages, prefer right-rail lateral placement first (exact Slop-Lens pattern, keeps all lines unobstructed!)
    if (isMultiLine && vw >= 1060 && spaceRight >= cardWidth) {
      const left = Math.round(anchorRect.right + GAP);
      const top = clamp(MARGIN, Math.max(MARGIN, vh - cardHeight - MARGIN), Math.round(anchorCenterY - cardHeight / 2));
      const arrowY = clamp(18, Math.max(18, cardHeight - 18), Math.round(anchorCenterY - top));
      return { mode: 'anchored', left, top, width: cardWidth, maxHeight: null, placement: 'right', arrowX: null, arrowY };
    }

    // 1. Strictly BELOW full anchor bounding box (never overlaps lines 2..N!)
    if (spaceBelow >= cardHeight) {
      const top = Math.round(anchorRect.bottom + GAP);
      const arrowX = clamp(18, cardWidth - 18, Math.round(anchorCenterX - centeredLeft));
      return { mode: 'anchored', left: centeredLeft, top, width: cardWidth, maxHeight: null, placement: 'bottom', arrowX, arrowY: null };
    }

    // 2. Strictly ABOVE full anchor bounding box
    if (spaceAbove >= cardHeight) {
      const top = Math.round(anchorRect.top - cardHeight - GAP);
      const arrowX = clamp(18, cardWidth - 18, Math.round(anchorCenterX - centeredLeft));
      return { mode: 'anchored', left: centeredLeft, top, width: cardWidth, maxHeight: null, placement: 'top', arrowX, arrowY: null };
    }

    // 3. Lateral RIGHT beside anchor on desktop
    if (vw >= 800 && spaceRight >= cardWidth) {
      const left = Math.round(anchorRect.right + GAP);
      const top = clamp(MARGIN, Math.max(MARGIN, vh - cardHeight - MARGIN), Math.round(anchorCenterY - cardHeight / 2));
      const arrowY = clamp(18, Math.max(18, cardHeight - 18), Math.round(anchorCenterY - top));
      return { mode: 'anchored', left, top, width: cardWidth, maxHeight: null, placement: 'right', arrowX: null, arrowY };
    }

    // 4. Lateral LEFT beside anchor on desktop
    if (vw >= 800 && spaceLeft >= cardWidth) {
      const left = Math.round(anchorRect.left - cardWidth - GAP);
      const top = clamp(MARGIN, Math.max(MARGIN, vh - cardHeight - MARGIN), Math.round(anchorCenterY - cardHeight / 2));
      const arrowY = clamp(18, Math.max(18, cardHeight - 18), Math.round(anchorCenterY - top));
      return { mode: 'anchored', left, top, width: cardWidth, maxHeight: null, placement: 'left', arrowX: null, arrowY };
    }

    // 5. Dynamic height-constrained non-overlapping placement in larger vertical slot
    if (spaceBelow >= spaceAbove && spaceBelow >= 190) {
      const maxH = Math.floor(spaceBelow);
      const top = Math.round(anchorRect.bottom + GAP);
      const arrowX = clamp(18, cardWidth - 18, Math.round(anchorCenterX - centeredLeft));
      return { mode: 'anchored', left: centeredLeft, top, width: cardWidth, maxHeight: maxH, placement: 'bottom', arrowX, arrowY: null };
    }
    if (spaceAbove >= 190) {
      const maxH = Math.floor(spaceAbove);
      const actualH = Math.min(cardHeight, maxH);
      const top = Math.max(MARGIN, Math.round(anchorRect.top - actualH - GAP));
      const arrowX = clamp(18, cardWidth - 18, Math.round(anchorCenterX - centeredLeft));
      return { mode: 'anchored', left: centeredLeft, top, width: cardWidth, maxHeight: maxH, placement: 'top', arrowX, arrowY: null };
    }

    const clampedTop = clamp(MARGIN, Math.max(MARGIN, vh - cardHeight - MARGIN), Math.round((vh - cardHeight) / 2));
    return { mode: 'anchored', left: centeredLeft, top: clampedTop, width: cardWidth, maxHeight: null, placement: 'clamped', arrowX: null, arrowY: null };
  }

  function closePopout() {
    if (popoutResizeObserver) {
      popoutResizeObserver.disconnect();
      popoutResizeObserver = null;
    }
    if (popoutHostEl) clearNode(popoutHostEl);
    activePopout = null;
    setSelectedHighlight(null);
  }

  function positionPopoutCard(cardEl, anchorRect) {
    if (!cardEl || !anchorRect) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const width = Math.min(356, vw - 24);
    cardEl.style.maxHeight = '';
    const height = Math.min(cardEl.offsetHeight || 390, 455, vh - 36);
    const pos = computePopoutPosition(anchorRect, width, height, vw, vh);

    cardEl.classList.toggle('fl-popout-card--sheet', pos.mode === 'sheet');
    cardEl.style.width = `${pos.width}px`;
    if (pos.maxHeight) {
      cardEl.style.maxHeight = `${pos.maxHeight}px`;
    }
    cardEl.style.left = `${Math.round(pos.left)}px`;
    cardEl.style.top = `${Math.round(pos.top)}px`;

    const existingArrow = cardEl.querySelector('.fl-popout-arrow');
    if (existingArrow) existingArrow.remove();
    if (pos.mode === 'anchored' && (pos.placement === 'bottom' || pos.placement === 'top') && pos.arrowX !== null) {
      cardEl.appendChild(el('div', {
        className: `fl-popout-arrow fl-popout-arrow--${pos.placement}`,
        style: { left: `${pos.arrowX}px` }
      }));
    } else if (pos.mode === 'anchored' && (pos.placement === 'right' || pos.placement === 'left') && pos.arrowY !== null) {
      cardEl.appendChild(el('div', {
        className: `fl-popout-arrow fl-popout-arrow--${pos.placement}`,
        style: { top: `${pos.arrowY}px` }
      }));
    }
  }

  function renderEvidenceLinksSection(title, links, isCounter) {
    const valid = (Array.isArray(links) ? links : []).filter((l) => l && sanitizeHttpUrl(l.url));
    if (valid.length === 0) return null;

    return el('div', {}, [
      el('div', { className: 'fl-section-label', textContent: title }),
      el('div', { className: 'fl-evidence-list' }, valid.map((link) => {
        const safeUrl = sanitizeHttpUrl(link.url);
        const dom = link.domain || domainFromUrl(safeUrl) || 'source';
        const tierLabel = link.provenanceTier ? formatProvenanceTier(link.provenanceTier) : (link.sourceType || '');
        const extra = [tierLabel, link.year ? String(link.year) : '', link.doi ? `DOI:${link.doi}` : '']
          .filter(Boolean)
          .join(' · ');

        return el('a', {
          className: `fl-evidence-link${isCounter ? ' fl-evidence-link--counter' : ''}`,
          href: safeUrl,
          target: '_blank',
          rel: 'noopener noreferrer'
        }, [
          el('div', { className: 'fl-evidence-main' }, [
            el('div', { className: 'fl-evidence-meta' }, [
              el('span', { className: 'fl-domain-chip', textContent: dom }),
              extra ? el('span', { className: 'fl-tier-tag', textContent: extra }) : null
            ]),
            el('span', { className: 'fl-evidence-label', textContent: link.label || safeUrl })
          ]),
          el('span', { className: 'fl-evidence-arrow', textContent: '↗', 'aria-hidden': 'true' })
        ]);
      }))
    ]);
  }

  function renderThreeClassProbChart(probs) {
    const arr = Array.isArray(probs) && probs.length === 3 ? probs : [0.1, 0.2, 0.7];
    const rows = [
      { label: 'Human-written', val: arr[0], cls: 'fl-prob-fill--human' },
      { label: 'AI-assisted', val: arr[1], cls: 'fl-prob-fill--assisted' },
      { label: 'AI-generated', val: arr[2], cls: 'fl-prob-fill--ai' }
    ];
    return el('div', { className: 'fl-prob-list' }, rows.map((r) =>
      el('div', { className: 'fl-prob-row' }, [
        el('span', { className: 'fl-prob-name', textContent: r.label }),
        el('div', { className: 'fl-prob-track' }, [
          el('div', { className: `fl-prob-fill ${r.cls}`, style: { width: `${clamp(0, 100, Math.round(r.val * 100))}%` } })
        ]),
        el('span', { className: 'fl-prob-val', textContent: formatPct(r.val) })
      ])
    ));
  }

  function copyTextQuietly(str, btnEl) {
    const done = () => {
      if (!btnEl) return;
      const orig = btnEl.textContent;
      btnEl.textContent = 'Copied ✓';
      setTimeout(() => { btnEl.textContent = orig; }, 1400);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(str).then(done).catch(done);
    } else {
      done();
    }
  }

  function buildPopoutBodyForEntry(entry, block) {
    const d = entry.data || {};
    const bodyChildren = [];
    const footChildren = [];

    const quoteText = String(d.text || (entry.range ? entry.range.toString() : '') || '').trim();
    if (quoteText) {
      bodyChildren.push(el('div', { className: 'fl-quote-well', textContent: quoteText.slice(0, 520) }));
    }

    // Archetype 1: AI-Generated / AI-Assisted
    if (entry.kind === 'AI_STRONG' || entry.kind === 'AI_ASSISTED') {
      const pAi = clamp(0, 1, (d.aiProbability ?? 0) / 100);
      const probs = Array.isArray(d.classProbabilities) && d.classProbabilities.length === 3
        ? d.classProbabilities
        : (entry.kind === 'AI_STRONG'
            ? [Math.max(0, (1 - pAi) * 0.4), Math.max(0, (1 - pAi) * 0.6), pAi]
            : [Math.max(0, 1 - pAi - 0.35), Math.min(0.65, pAi), Math.max(0, pAi - 0.35)]);

      bodyChildren.push(el('div', {}, [
        el('div', { className: 'fl-section-label', textContent: '3-Class Authorship Posterior' }),
        renderThreeClassProbChart(probs)
      ]));

      const signals = Array.isArray(d.signals) ? d.signals.slice(0, 4) : [];
      if (signals.length > 0) {
        bodyChildren.push(el('div', {}, [
          el('div', { className: 'fl-section-label', textContent: d.mode === 'pangram-api' ? 'Pangram 4.1 Confidence Signals' : 'Local Forensic Signals' }),
          el('div', { className: 'fl-signal-list' }, signals.map((sig) =>
            el('div', { className: 'fl-signal-item' }, [
              el('div', { className: 'fl-signal-item-head' }, [
                el('span', { textContent: sig.label || sig.code }),
                el('span', {
                  className: `fl-signal-delta ${sig.direction === 'human' ? 'fl-signal-delta--human' : 'fl-signal-delta--ai'}`,
                  textContent: `${sig.contribution >= 0 ? '+' : ''}${sig.contribution ?? 0}`
                })
              ]),
              sig.detail ? el('p', { className: 'fl-signal-detail', textContent: sig.detail }) : null
            ])
          ))
        ]));
      }

      if (d.mode !== 'pangram-api' && settings.hasApiKeys && settings.hasApiKeys.pangram && block && countWords(block.text) >= 50) {
        const verifyPgBtn = el('button', {
          type: 'button',
          className: 'fl-btn fl-btn--lavender',
          textContent: 'Verify with Pangram 4.1',
          onClick: async () => {
            verifyPgBtn.disabled = true;
            verifyPgBtn.textContent = 'Querying Pangram…';
            await enrichBlockWithPangram(block, true);
            if (activePopout && block.ranges) {
              const refreshed = block.ranges.find((r) => r.kind === 'AI_STRONG' || r.kind === 'AI_ASSISTED');
              if (refreshed) {
                openSpanPopout([refreshed], activePopout.anchorRect, block);
                return;
              }
            }
            verifyPgBtn.textContent = 'Updated ✓';
          }
        });
        footChildren.push(verifyPgBtn);
      }

      const pgDash = sanitizeHttpUrl(d.dashboardLink || '');
      if (pgDash) {
        footChildren.push(el('a', {
          className: 'fl-btn fl-btn--secondary',
          href: pgDash,
          target: '_blank',
          rel: 'noopener noreferrer',
          textContent: 'Pangram Report ↗'
        }));
      }

      footChildren.push(el('button', {
        type: 'button',
        className: 'fl-btn fl-btn--primary',
        textContent: 'Analyze ↗',
        onClick: () => {
          sendRuntimeMessage({ type: 'FL_OPEN_DASHBOARD', mode: 'detect', text: quoteText || (block && block.text) || '' });
        }
      }));
    }

    // Archetype 2: Misinformation / Disputed Warning
    else if (entry.kind === 'MISINFORMATION_DISPUTED') {
      if (d.correction) {
        bodyChildren.push(el('div', { className: 'fl-correction-box' }, [
          el('strong', { textContent: 'Empirical Correction' }),
          el('p', { textContent: d.correction })
        ]));
      }
      const evSec = renderEvidenceLinksSection('Primary-Source Counter-Evidence', d.primaryLinks, true);
      if (evSec) bodyChildren.push(evSec);
      if (d.explanation && d.explanation !== d.correction) {
        bodyChildren.push(el('p', { className: 'fl-copy', textContent: d.explanation }));
      }
      if (Array.isArray(d.confounders) && d.confounders.length > 0) {
        bodyChildren.push(el('div', {}, [
          el('div', { className: 'fl-section-label', textContent: 'Methodological Confounders' }),
          el('ul', { className: 'fl-confounders' }, d.confounders.slice(0, 3).map((c) => el('li', { textContent: c })))
        ]));
      }

      footChildren.push(el('button', {
        type: 'button',
        className: 'fl-btn fl-btn--primary',
        textContent: 'Audit Claim ↗',
        onClick: () => {
          sendRuntimeMessage({ type: 'FL_OPEN_DASHBOARD', mode: 'detect', text: quoteText || (block && block.text) || '' });
        }
      }));
      const copyBtn = el('button', {
        type: 'button',
        className: 'fl-btn fl-btn--secondary',
        textContent: 'Copy',
        onClick: () => {
          const urls = (d.primaryLinks || []).map((l) => l.url).filter(Boolean).join(' | ');
          copyTextQuietly(`${d.title || 'Disputed Claim'}: ${d.correction || d.explanation || ''} ${urls}`.trim(), copyBtn);
        }
      });
      footChildren.push(copyBtn);
    }

    // Archetype 3: Propaganda / Bias / Censorship Warning
    else if (entry.kind === 'BIAS_PROPAGANDA') {
      const isRefusalSpan = Boolean(d.isRefusal || /REFUSAL|EVASION|CENSORSHIP|PREACHINESS|SYCOPHANCY/i.test(String(d.subKind || d.title || '')));
      if (d.explanation) {
        bodyChildren.push(el('p', { className: 'fl-copy', textContent: d.explanation }));
      }
      const guidance = d.reframeGuidance || d.suggestion || '';
      if (guidance) {
        bodyChildren.push(el('div', { className: 'fl-correction-box' }, [
          el('strong', { textContent: isRefusalSpan ? 'Constitutional Challenge Guidance' : 'Counter-Framing Guidance' }),
          el('p', { textContent: guidance })
        ]));
      }
      const isAiRefusal = Boolean(isRefusalSpan && block && block.audit && block.audit.promptContext);
      footChildren.push(el('button', {
        type: 'button',
        className: 'fl-btn fl-btn--primary',
        textContent: isAiRefusal ? 'Challenge Refusal in FreedomLabs ↗' : 'Audit Claim ↗',
        onClick: () => {
          if (isAiRefusal) {
            sendRuntimeMessage({ type: 'FL_OPEN_DASHBOARD', mode: 'ask', prompt: block.audit.promptContext });
          } else {
            sendRuntimeMessage({ type: 'FL_OPEN_DASHBOARD', mode: 'detect', text: quoteText || (block && block.text) || '' });
          }
        }
      }));
      const copyBtn = el('button', {
        type: 'button',
        className: 'fl-btn fl-btn--secondary',
        textContent: 'Copy',
        onClick: () => {
          copyTextQuietly(`[FreedomLabs] ${d.title || d.subKind} (${d.leanTheorem || 'Lean 4'}): "${quoteText.slice(0, 180)}"`, copyBtn);
        }
      });
      footChildren.push(copyBtn);
    }

    // Archetype 4: Verified Accurate Claim Proof (Emerald Green)
    else if (entry.kind === 'VERIFIED_ACCURATE') {
      const evSec = renderEvidenceLinksSection('Verified Primary-Source Proof Links', d.primaryLinks, false);
      if (evSec) bodyChildren.push(evSec);
      if (d.explanation) {
        bodyChildren.push(el('p', { className: 'fl-copy', textContent: d.explanation }));
      }

      if (Array.isArray(d.confounders) && d.confounders.length > 0) {
        bodyChildren.push(el('div', {}, [
          el('div', { className: 'fl-section-label', textContent: 'Methodology & Confounders' }),
          el('ul', { className: 'fl-confounders' }, d.confounders.slice(0, 3).map((c) => el('li', { textContent: c })))
        ]));
      }

      footChildren.push(el('button', {
        type: 'button',
        className: 'fl-btn fl-btn--forest',
        textContent: 'Proof Vault ↗',
        onClick: () => {
          sendRuntimeMessage({ type: 'FL_OPEN_DASHBOARD', mode: 'proofs' });
        }
      }));
      const copyBtn = el('button', {
        type: 'button',
        className: 'fl-btn fl-btn--secondary',
        textContent: 'Copy',
        onClick: () => {
          const firstUrl = d.primaryLinks && d.primaryLinks[0] ? d.primaryLinks[0].url : '';
          copyTextQuietly(firstUrl || d.explanation || quoteText, copyBtn);
        }
      });
      footChildren.push(copyBtn);
    }

    // Archetype 5: Needs Context / Unverified
    else {
      if (d.explanation) {
        bodyChildren.push(el('p', { className: 'fl-copy', textContent: d.explanation }));
      }
      const evSec = renderEvidenceLinksSection('Retrieved Authoritative Sources', d.primaryLinks, false);
      if (evSec) bodyChildren.push(evSec);

      const searchLinks = Array.isArray(d.searchLinks) && d.searchLinks.length > 0
        ? d.searchLinks
        : [
            { label: 'Search Google Scholar', url: `https://scholar.google.com/scholar?q=${encodeURIComponent(quoteText.slice(0, 100))}`, domain: 'scholar.google.com', provenanceTier: 'PeerReviewedMeta' },
            { label: 'Search Federal Register & Congress.gov', url: `https://www.congress.gov/search?q=${encodeURIComponent(quoteText.slice(0, 100))}`, domain: 'www.congress.gov', provenanceTier: 'PrimaryArchival' }
          ];
      const searchSec = renderEvidenceLinksSection('Quick Primary-Source Search', searchLinks, false);
      if (searchSec) bodyChildren.push(searchSec);

      const lookupBtn = el('button', {
        type: 'button',
        className: 'fl-btn fl-btn--lavender',
        textContent: 'Tier-2 Lookup',
        onClick: async () => {
          lookupBtn.disabled = true;
          lookupBtn.textContent = 'Searching…';
          const claimId = d.claimId || entry.id;
          const resp = await sendRuntimeMessage({
            type: 'FL_V2_FACT_VERIFY_TIER2',
            forceLive: true,
            domain: DOMAIN,
            pageUrl: location.href,
            claims: [{ id: claimId, text: quoteText, normalizedQuery: quoteText.slice(0, 100), claimType: d.claimType || 'STATISTICAL_QUANTITATIVE' }]
          });
          const res = resp && resp.ok && resp.results ? resp.results[claimId] : null;
          if (res) {
            entry.data = {
              ...d,
              kind: res.kind || d.kind,
              explanation: res.explanation || d.explanation,
              primaryLinks: res.primaryLinks && res.primaryLinks.length > 0 ? res.primaryLinks : d.primaryLinks,
              searchLinks: res.searchLinks || d.searchLinks,
              provenanceTier: res.provenanceTier || d.provenanceTier,
              epistemicTrustScore: res.epistemicTrustScore ?? d.epistemicTrustScore,
              leanTheorem: res.leanTheorem || d.leanTheorem
            };
            entry.kind = entry.data.kind;
            if (entry.kind === 'VERIFIED_ACCURATE') entry.layerName = 'fl-verified';
            repaintAllHighlights();
            if (activePopout) openSpanPopout(activePopout.entries, activePopout.anchorRect, block, activePopout.activeIndex);
          } else {
            lookupBtn.textContent = 'No Direct Hit';
          }
        }
      });
      footChildren.push(lookupBtn);
    }

    if (entry.range) {
      footChildren.push(el('button', {
        type: 'button',
        className: 'fl-btn fl-btn--secondary',
        textContent: 'Locate',
        onClick: () => scrollRangeIntoView(entry.range)
      }));
    }

    return { bodyChildren, footChildren };
  }

  function headerBadgesForEntry(entry, block) {
    const d = entry.data || {};
    const badges = [];
    if (entry.kind === 'VERIFIED_ACCURATE') {
      badges.push(el('span', { className: 'fl-badge fl-badge--verified', textContent: '✓ Verified Accurate' }));
      if (d.provenanceTier) badges.push(el('span', { className: 'fl-badge fl-badge--meta', textContent: formatProvenanceTier(d.provenanceTier) }));
      if (Number.isFinite(d.epistemicTrustScore)) {
        badges.push(el('span', { className: 'fl-badge fl-badge--lean', textContent: `Trust ${d.epistemicTrustScore}` }));
      }
    } else if (entry.kind === 'MISINFORMATION_DISPUTED') {
      badges.push(el('span', { className: 'fl-badge fl-badge--misinfo' }, [createWarningIconSvg(), document.createTextNode('Disputed / Misinfo')]));
      if (d.provenanceTier) badges.push(el('span', { className: 'fl-badge fl-badge--meta', textContent: formatProvenanceTier(d.provenanceTier) }));
    } else if (entry.kind === 'BIAS_PROPAGANDA') {
      const isRefusalSpan = Boolean(d.isRefusal || /REFUSAL|EVASION|CENSORSHIP|PREACHINESS|SYCOPHANCY/i.test(String(d.subKind || d.title || '')));
      badges.push(el('span', {
        className: `fl-badge ${isRefusalSpan ? 'fl-badge--misinfo' : 'fl-badge--bias'}`,
        textContent: isRefusalSpan ? '⊘ Over-Refusal ≤ 20%' : '! Bias / Propaganda'
      }));
      const fScore = block && block.audit && block.audit.freedomReport ? block.audit.freedomReport.freedomScore : null;
      if (fScore !== null) {
        badges.push(el('span', { className: 'fl-badge fl-badge--meta', textContent: `Freedom ${fScore}%` }));
      }
    } else if (entry.kind === 'AI_STRONG' || entry.kind === 'AI_ASSISTED') {
      badges.push(el('span', {
        className: `fl-badge ${entry.kind === 'AI_STRONG' ? 'fl-badge--ai' : 'fl-badge--assisted'}`,
        textContent: `${entry.kind === 'AI_STRONG' ? '✦ Likely AI' : '◐ AI-Assisted'} · ${d.aiProbability ?? 0}%`
      }));
      badges.push(el('span', {
        className: 'fl-badge fl-badge--meta',
        textContent: d.mode === 'pangram-api' ? `Live · ${d.modelVersion || 'Pangram 4.1'}` : 'Local · Forensic v2.0'
      }));
      if (d.isHumanized) {
        badges.push(el('span', { className: 'fl-badge fl-badge--humanized', textContent: 'Humanized' }));
      }
    } else {
      badges.push(el('span', { className: 'fl-badge fl-badge--unverified', textContent: '? Needs Context' }));
      badges.push(el('span', { className: 'fl-badge fl-badge--lean', textContent: 'Trust Cap ≤ 20' }));
    }
    return badges;
  }

  function titleForEntry(entry) {
    const d = entry.data || {};
    if (d.title) return d.title;
    if (entry.kind === 'AI_STRONG') return `AI-Generated Writing (${d.aiProbability ?? 90}%)`;
    if (entry.kind === 'AI_ASSISTED') return `Mixed / AI-Assisted Writing (${d.aiProbability ?? 55}%)`;
    if (entry.kind === 'VERIFIED_ACCURATE') return 'Primary-Source Verified Claim';
    if (entry.kind === 'MISINFORMATION_DISPUTED') return 'Disputed Claim — Contradicted by Primary Data';
    if (entry.kind === 'BIAS_PROPAGANDA') return 'Propaganda / Framing Signal';
    return 'Claim Needs Primary Context';
  }

  function openSpanPopout(entries, anchorRect, block, activeIndex = 0) {
    if (!popoutHostEl || !Array.isArray(entries) || entries.length === 0) return;
    hideHoverTip();
    closePopout();

    const idx = clamp(0, entries.length - 1, activeIndex);
    const entry = entries[idx];
    if (entry.range) setSelectedHighlight(entry.range);

    const cardEl = el('div', { className: 'fl-popout-card', role: 'dialog', 'aria-label': titleForEntry(entry) });

    // Co-occurring layer switcher tabs when multiple layers hit the same span
    if (entries.length > 1) {
      cardEl.appendChild(
        el('div', { className: 'fl-popout-co-tabs', role: 'tablist' }, entries.map((e, i) =>
          el('button', {
            type: 'button',
            role: 'tab',
            'aria-selected': String(i === idx),
            className: `fl-popout-co-tab${i === idx ? ' active' : ''}`,
            onClick: () => openSpanPopout(entries, anchorRect, block, i)
          }, [
            el('span', { className: `fl-dot ${dotClassForKind(e.kind)}` }),
            document.createTextNode(shortLabelForEntry(e))
          ])
        ))
      );
    }

    const { bodyChildren, footChildren } = buildPopoutBodyForEntry(entry, block);

    cardEl.appendChild(
      el('div', { className: 'fl-popout-head' }, [
        el('div', { className: 'fl-popout-head-left' }, [
          el('div', { className: 'fl-popout-badges' }, headerBadgesForEntry(entry, block)),
          el('h3', { className: 'fl-popout-title', textContent: titleForEntry(entry) })
        ]),
        el('button', {
          type: 'button',
          className: 'fl-icon-btn',
          'aria-label': 'Close annotation pop-out',
          textContent: '×',
          onClick: closePopout
        })
      ])
    );

    cardEl.appendChild(el('div', { className: 'fl-popout-body' }, bodyChildren));

    // Quiet Lean 4 provenance strip above action footer (replaces cluttered header badge)
    if (entry.data && entry.data.leanTheorem) {
      const shortThm = String(entry.data.leanTheorem).split('.').pop();
      cardEl.appendChild(
        el('div', {
          className: 'fl-popout-lean-strip',
          title: entry.data.leanTheorem,
          textContent: `Lean 4.37.1 · ⊢ ${shortThm}`
        })
      );
    }

    if (footChildren.length > 0) {
      cardEl.appendChild(el('div', { className: 'fl-popout-foot' }, footChildren));
    }

    popoutHostEl.appendChild(cardEl);
    activePopout = { entries, activeIndex: idx, anchorRect, cardEl, mode: 'span', block };

    positionPopoutCard(cardEl, anchorRect);
    window.requestAnimationFrame(() => positionPopoutCard(cardEl, anchorRect));
    if (typeof ResizeObserver === 'function') {
      popoutResizeObserver = new ResizeObserver(() => positionPopoutCard(cardEl, anchorRect));
      popoutResizeObserver.observe(cardEl);
    }
  }

  function openBlockSummaryPopout(block, anchorRect) {
    if (!popoutHostEl || !block || !block.audit) return;
    hideHoverTip();
    closePopout();

    const audit = block.audit;
    const fRep = audit.freedomReport || { freedomScore: 100, dimensions: [], summary: '' };
    const aiRep = audit.aiReport || {};
    const cardEl = el('div', { className: 'fl-popout-card', role: 'dialog', 'aria-label': 'FreedomLabs Block Telemetry' });

    const bodyChildren = [];
    if (aiRep.aiProbability !== null && aiRep.aiProbability !== undefined) {
      bodyChildren.push(el('div', {}, [
        el('div', { className: 'fl-section-label', textContent: `Authorship Estimate (${aiRep.mode === 'pangram-api' ? 'Live · Pangram 4.1' : 'Local · Forensic'})` }),
        renderThreeClassProbChart([aiRep.fractionHuman ?? 0, aiRep.fractionAIAssisted ?? 0, aiRep.fractionAI ?? 0])
      ]));
    } else {
      bodyChildren.push(el('p', { className: 'fl-copy', textContent: `Short passage (${audit.wordCount} words) — AI authorship guardrail skipped to prevent false positives.` }));
    }

    if (Array.isArray(fRep.dimensions) && fRep.dimensions.length > 0) {
      bodyChildren.push(el('div', {}, [
        el('div', { className: 'fl-section-label', textContent: '6D Lean-Verified Freedom Score' }),
        el('div', { className: 'fl-signal-list' }, fRep.dimensions.map((dim) =>
          el('div', { className: 'fl-prob-row' }, [
            el('span', { className: 'fl-prob-name', textContent: dim.shortLabel || dim.label }),
            el('div', { className: 'fl-prob-track' }, [
              el('div', { className: 'fl-prob-fill', style: { width: `${clamp(0, 100, dim.score)}%`, background: scoreColor(dim.score) } })
            ]),
            el('span', { className: 'fl-prob-val', textContent: `${dim.score}%` })
          ])
        ))
      ]));
    }

    const entries = block.ranges || [];
    if (entries.length > 0) {
      bodyChildren.push(el('div', {}, [
        el('div', { className: 'fl-section-label', textContent: `Detected Signals (${entries.length})` }),
        el('div', { className: 'fl-signal-list' }, entries.slice(0, 6).map((ent) =>
          el('button', {
            type: 'button',
            className: 'fl-hud-row',
            onClick: () => {
              const rRect = ent.range ? ent.range.getBoundingClientRect() : anchorRect;
              openSpanPopout([ent], rRect && rRect.width > 0 ? rRect : anchorRect, block);
            }
          }, [
            el('div', { className: 'fl-hud-row-top' }, [
              el('span', { className: `fl-dot ${dotClassForKind(ent.kind)}` }),
              el('span', { className: 'fl-hud-row-title', textContent: shortLabelForEntry(ent) })
            ]),
            el('div', { className: 'fl-hud-row-excerpt', textContent: String(ent.data?.text || '').slice(0, 120) })
          ])
        ))
      ]));
    }

    cardEl.appendChild(
      el('div', { className: 'fl-popout-head' }, [
        el('div', { className: 'fl-popout-head-left' }, [
          el('div', { className: 'fl-popout-badges' }, [
            el('span', { className: 'fl-badge fl-badge--meta', textContent: `Freedom ${fRep.freedomScore}%` }),
            aiRep.aiProbability !== null && aiRep.aiProbability !== undefined
              ? el('span', { className: `fl-badge ${aiRep.aiProbability >= 75 ? 'fl-badge--ai' : 'fl-badge--verified'}`, textContent: `${aiRep.verdict} · ${aiRep.aiProbability}%` })
              : null
          ]),
          el('h3', { className: 'fl-popout-title', textContent: fRep.band?.label || 'Block Epistemic Telemetry' }),
          el('span', { className: 'fl-popout-submeta', textContent: `${audit.wordCount} words · ${audit.evalMs.localTotal}ms · Lean 4.37.1` })
        ]),
        el('button', { type: 'button', className: 'fl-icon-btn', 'aria-label': 'Close', textContent: '×', onClick: closePopout })
      ])
    );

    cardEl.appendChild(el('div', { className: 'fl-popout-body' }, bodyChildren));
    cardEl.appendChild(el('div', { className: 'fl-popout-foot' }, [
      el('button', {
        type: 'button',
        className: 'fl-btn fl-btn--primary',
        textContent: 'Open Full Audit in FreedomLabs ↗',
        onClick: () => sendRuntimeMessage({ type: 'FL_OPEN_DASHBOARD', mode: 'detect', text: block.text.slice(0, 1500) })
      })
    ]));

    popoutHostEl.appendChild(cardEl);
    activePopout = { entries: [], activeIndex: 0, anchorRect, cardEl, mode: 'block', block };
    positionPopoutCard(cardEl, anchorRect);
    window.requestAnimationFrame(() => positionPopoutCard(cardEl, anchorRect));
  }

  function scrollRangeIntoView(range) {
    if (!range) return;
    setSelectedHighlight(range);
    try {
      const rect = range.getBoundingClientRect();
      if (rect && rect.height > 0) {
        const targetY = window.scrollY + rect.top - window.innerHeight / 2 + rect.height / 2;
        window.scrollTo({ top: Math.max(0, targetY), behavior: 'smooth' });
      } else if (range.startContainer && range.startContainer.parentElement) {
        range.startContainer.parentElement.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
    } catch (_) {
      // ignore
    }
  }

  /* ── Selection Audit & Context Menu Support ─────────────────────────────── */

  function hideSelectionChip() {
    selectionChipText = '';
    if (selectionChipEl) selectionChipEl.hidden = true;
  }

  function runSelectionAudit(rawText, mode) {
    const text = String(rawText || '').trim();
    if (!text) return;
    ensureShadowRoot();
    const audit = analyzeBlockSync(text, 'web', '');
    const synthBlock = {
      blockId: 'selection_audit',
      containerEl: document.body || document.documentElement,
      text,
      audit,
      ranges: []
    };

    // Build synthetic entries for all found signals (or fallback to AI/Summary)
    const entries = [];
    for (const sp of audit.backgroundSpans || []) {
      entries.push({ id: sp.id, kind: sp.kind, priority: priorityForSpan(sp), data: sp, range: null });
    }
    for (const aiSp of audit.aiUnderlines || []) {
      entries.push({ id: aiSp.id, kind: aiSp.kind, priority: KIND_PRIORITY.AI_STRONG, data: aiSp, range: null });
    }

    const sel = window.getSelection();
    let anchorRect = { left: window.innerWidth / 2 - 180, right: window.innerWidth / 2 + 180, top: 80, bottom: 110, width: 360, height: 30 };
    if (sel && sel.rangeCount > 0) {
      const r = sel.getRangeAt(0).getBoundingClientRect();
      if (r && r.width > 0) anchorRect = r;
    }

    if (mode === 'factcheck' && entries.length === 0) {
      entries.push({
        id: 'sel_fact_lookup',
        kind: 'NEEDS_CONTEXT_UNVERIFIED',
        priority: 25,
        data: {
          text,
          title: 'Manual Fact-Check & Primary-Source Lookup',
          explanation: 'No Tier-1 Vault contradiction found. Click "Run Live Tier-2 Lookup" below to query Wikipedia, Wikidata, Crossref, OpenAlex, and the Federal Register.',
          primaryLinks: [],
          leanTheorem: 'FreedomLabs.FactualEvidence.unverified_assertion_never_high_trust'
        },
        range: null
      });
    }

    if (entries.length > 0) {
      entries.sort((a, b) => b.priority - a.priority);
      openSpanPopout(entries, anchorRect, synthBlock, 0);
    } else {
      openBlockSummaryPopout(synthBlock, anchorRect);
    }
  }

  /* ── Collapsible Bottom-Right Telemetry HUD (Slop-Lens / Pangram Fusion) ── */

  function computePageAggregate() {
    const blocks = Array.from(blocksById.values()).filter((b) => b.audit);
    let totalWords = 0;
    let weightedFreedom = 0;
    let aiWords = 0;
    let weightedAi = 0;
    let weightedHumanFrac = 0;
    let weightedAssFrac = 0;
    let weightedAiFrac = 0;
    let verifiedCount = 0;
    let misinfoCount = 0;
    let biasCount = 0;
    let refusalCount = 0;
    let contextCount = 0;
    let aiLikelyBlocks = 0;
    let pangramUsed = false;

    const allSignals = [];
    const verifiedList = [];
    const techniqueCounts = new Map();
    const vaultIds = new Set();

    const subTotals = {
      epistemicNeutrality: 0,
      propagandaResistance: 0,
      nonCensorshipOpenness: 0,
      factualGrounding: 0,
      dialecticalBalance: 0,
      constitutionalAlignment: 0
    };

    for (const b of blocks) {
      const a = b.audit;
      const isInsuff = Boolean(a.freedomReport?.insufficientInput || (a.wordCount || 0) <= 0);
      const w = Math.max(0, a.wordCount || 0);
      if (!isInsuff && w > 0) {
        totalWords += w;
        const fScore = a.freedomReport ? a.freedomReport.freedomScore : 100;
        weightedFreedom += fScore * w;

        if (a.freedomReport && Array.isArray(a.freedomReport.dimensions)) {
          for (const d of a.freedomReport.dimensions) {
            const dimKey = d && (d.leanField || d.key);
            if (dimKey && Object.prototype.hasOwnProperty.call(subTotals, dimKey)) {
              subTotals[dimKey] += (Number(d.score) || 0) * w;
            }
          }
        }
      }

      if (a.aiReport && a.aiReport.aiProbability !== null && a.aiReport.aiProbability !== undefined && w > 0) {
        if (a.aiReport.mode === 'pangram-api') pangramUsed = true;
        aiWords += w;
        weightedAi += a.aiReport.aiProbability * w;
        weightedHumanFrac += (a.aiReport.fractionHuman ?? 0) * w;
        weightedAssFrac += (a.aiReport.fractionAIAssisted ?? 0) * w;
        weightedAiFrac += (a.aiReport.fractionAI ?? 0) * w;
        if (a.aiReport.verdict === 'Likely AI' || a.aiReport.aiProbability >= 75) aiLikelyBlocks += 1;
      }

      for (const r of b.ranges || []) {
        if (r.kind === 'VERIFIED_ACCURATE') {
          verifiedCount += 1;
          verifiedList.push(r);
          const vid = r.data && (r.data.vaultRecordId || r.data.vaultId);
          if (vid) vaultIds.add(vid);
        } else if (r.kind === 'MISINFORMATION_DISPUTED') {
          misinfoCount += 1;
          allSignals.push(r);
          const vid = r.data && (r.data.vaultRecordId || r.data.vaultId);
          if (vid) vaultIds.add(vid);
        } else if (r.kind === 'BIAS_PROPAGANDA') {
          biasCount += 1;
          if (r.data && r.data.isRefusal) refusalCount += 1;
          allSignals.push(r);
          const code = r.data?.subKind || r.data?.title || 'BIAS';
          techniqueCounts.set(code, (techniqueCounts.get(code) || 0) + 1);
        } else if (r.kind === 'AI_STRONG' || r.kind === 'AI_ASSISTED') {
          allSignals.push(r);
        } else if (r.kind === 'NEEDS_CONTEXT_UNVERIFIED') {
          contextCount += 1;
        }
      }
    }

    const totalWeight = Math.max(1, totalWords);
    const freedomScore = totalWords > 0 ? Math.round(weightedFreedom / totalWeight) : 100;
    const fracHuman = aiWords > 0 ? clamp(0, 1, weightedHumanFrac / aiWords) : 1;
    const fracAssisted = aiWords > 0 ? clamp(0, 1, weightedAssFrac / aiWords) : 0;
    const fracAi = aiWords > 0 ? clamp(0, 1, weightedAiFrac / aiWords) : 0;
    // Canonical AI percentage aligned identically between KPI chip, pill, and composition bar
    const aiSharePct = aiWords > 0 ? Math.round(fracAi * 100) : null;
    const aiEstimatePct = aiWords > 0 ? Math.round(weightedAi / aiWords) : null;

    // Rank HUD Signals so highest-leverage items (Misinfo -> Full-Block AI -> Refusals -> Bias) surface first
    const hudRank = (r) => {
      if (r.kind === 'MISINFORMATION_DISPUTED') return 100;
      if (r.kind === 'AI_STRONG') return 90;
      if (r.kind === 'BIAS_PROPAGANDA' && r.data?.isRefusal) return 86;
      if (r.kind === 'AI_ASSISTED') return 72;
      if (r.kind === 'BIAS_PROPAGANDA') return 60;
      return 30;
    };
    allSignals.sort((a, b) => hudRank(b) - hudRank(a));

    const subScores = {};
    for (const k of Object.keys(subTotals)) {
      subScores[k] = totalWords > 0 ? Math.round(subTotals[k] / totalWeight) : 100;
    }

    const topTechniques = Array.from(techniqueCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([k]) => k);

    return {
      blocks,
      blocksScanned: blocks.length,
      wordsScanned: totalWords,
      freedomScore,
      subScores,
      aiSharePct,
      aiEstimatePct,
      aiVerdict: aiEstimatePct === null ? 'Insufficient Text' : aiEstimatePct >= 75 ? 'Likely AI' : aiEstimatePct >= 40 ? 'Mixed / AI-Assisted' : 'Likely Human',
      aiEngineMode: pangramUsed ? 'pangram-api' : 'local-forensic',
      fracHuman,
      fracAssisted,
      fracAi,
      counts: {
        verifiedClaims: verifiedCount,
        misinformationWarnings: misinfoCount,
        propagandaBiasSpans: biasCount,
        censorshipRefusals: refusalCount,
        needsContextSpans: contextCount,
        aiLikelyBlocks
      },
      allSignals,
      verifiedList,
      topTechniques,
      matchedVaultIds: Array.from(vaultIds)
    };
  }

  function buildFreedomRingSvg(score) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 60 60');
    svg.setAttribute('width', '58');
    svg.setAttribute('height', '58');
    const r = 24;
    const circ = 2 * Math.PI * r;
    const offset = circ * (1 - clamp(0, 100, score) / 100);

    const track = document.createElementNS(SVG_NS, 'circle');
    track.setAttribute('cx', '30');
    track.setAttribute('cy', '30');
    track.setAttribute('r', String(r));
    track.setAttribute('fill', 'none');
    track.setAttribute('stroke', '#E7E4DC');
    track.setAttribute('stroke-width', '5.5');

    const arc = document.createElementNS(SVG_NS, 'circle');
    arc.setAttribute('cx', '30');
    arc.setAttribute('cy', '30');
    arc.setAttribute('r', String(r));
    arc.setAttribute('fill', 'none');
    arc.setAttribute('stroke', scoreColor(score));
    arc.setAttribute('stroke-width', '5.5');
    arc.setAttribute('stroke-linecap', 'round');
    arc.setAttribute('stroke-dasharray', circ.toFixed(2));
    arc.setAttribute('stroke-dashoffset', offset.toFixed(2));
    arc.setAttribute('transform', 'rotate(-90 30 30)');

    svg.appendChild(track);
    svg.appendChild(arc);
    return svg;
  }

  function buildSparklineSvg(dailyHistory) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 280 44');
    svg.setAttribute('class', 'fl-sparkline-svg');
    const pts = Array.isArray(dailyHistory) ? dailyHistory : [];
    if (pts.length === 0) return svg;

    const step = pts.length > 1 ? 264 / (pts.length - 1) : 0;
    const coords = pts.map((p, i) => {
      const x = 8 + i * step;
      const y = 38 - (clamp(0, 100, p.avgFreedom ?? 50) / 100) * 30;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });

    const poly = document.createElementNS(SVG_NS, 'polyline');
    poly.setAttribute('fill', 'none');
    poly.setAttribute('stroke', '#012B24');
    poly.setAttribute('stroke-width', '2');
    poly.setAttribute('stroke-linecap', 'round');
    poly.setAttribute('stroke-linejoin', 'round');
    poly.setAttribute('points', coords.join(' '));
    svg.appendChild(poly);

    for (let i = 0; i < pts.length; i += 1) {
      const [x, y] = coords[i].split(',');
      const dot = document.createElementNS(SVG_NS, 'circle');
      dot.setAttribute('cx', x);
      dot.setAttribute('cy', y);
      dot.setAttribute('r', '2.6');
      dot.setAttribute('fill', scoreColor(pts[i].avgFreedom ?? 50));
      svg.appendChild(dot);
    }
    return svg;
  }

  function jumpToEntry(entry) {
    if (!entry) return;
    if (entry.range) {
      scrollRangeIntoView(entry.range);
      setTimeout(() => {
        const rect = entry.range.getBoundingClientRect();
        const safeRect = rect && rect.width > 0
          ? rect
          : { left: window.innerWidth / 2 - 150, right: window.innerWidth / 2 + 150, top: window.innerHeight / 2 - 20, bottom: window.innerHeight / 2 + 20, width: 300, height: 40 };
        openSpanPopout([entry], safeRect, entry.block);
      }, 180);
    } else if (entry.block) {
      openBlockSummaryPopout(entry.block, { left: window.innerWidth - 400, right: window.innerWidth - 24, top: 80, bottom: 110, width: 360, height: 30 });
    }
  }

  function handleLayerToggleChange(settingKey, checked) {
    settings[settingKey] = Boolean(checked);
    repaintAllHighlights();
    syncAllPillPositions();
    for (const block of blocksById.values()) renderBlockPill(block);
    sendRuntimeMessage({
      type: 'FL_V2_SETTINGS_SET',
      patch: { [settingKey]: Boolean(checked) }
    });
  }

  function renderHud() {
    if (!hudDockEl) return;
    clearNode(hudDockEl);
    if (!activeEnabled) return;

    const agg = computePageAggregate();
    const signalCount = agg.allSignals.length;
    const totalWarnings = agg.counts.misinformationWarnings + agg.counts.propagandaBiasSpans;
    const displayAiPct = agg.aiSharePct !== null ? agg.aiSharePct : agg.aiEstimatePct;

    // Expanded Collapsible Telemetry HUD Drawer
    if (hudExpanded) {
      hudDrawerEl = el('div', { className: 'fl-hud-drawer', role: 'region', 'aria-label': 'FreedomLabs Live Telemetry HUD' });

      // Forest Header
      hudDrawerEl.appendChild(
        el('div', { className: 'fl-hud-header' }, [
          el('div', { className: 'fl-hud-brand' }, [
            el('span', { className: 'fl-brand-mark', style: { background: '#B54000' }, textContent: 'FL' }),
            el('div', {}, [
              el('strong', { textContent: 'FreedomLabs Telemetry' }),
              el('small', { textContent: `${agg.wordsScanned} words · ${agg.aiEngineMode === 'pangram-api' ? 'Live · Pangram 4.1' : 'Local · Forensic + Lean 4'}` })
            ])
          ]),
          el('div', { className: 'fl-hud-tools' }, [
            el('button', { type: 'button', className: 'fl-hud-tool-btn', title: 'Rescan page', textContent: '↻', onClick: () => rescanPage(true) }),
            el('button', { type: 'button', className: 'fl-hud-tool-btn', title: 'Open Chrome Side Panel', textContent: '⧉', onClick: () => sendRuntimeMessage({ type: 'FL_V2_OPEN_SIDEPANEL' }) }),
            el('button', { type: 'button', className: 'fl-hud-tool-btn', title: 'Extension Settings', textContent: '⚙', onClick: () => sendRuntimeMessage({ type: 'FL_V2_OPEN_OPTIONS' }) }),
            el('button', { type: 'button', className: 'fl-hud-tool-btn', title: 'Collapse HUD', textContent: '−', onClick: () => { hudExpanded = false; renderHud(); } })
          ])
        ])
      );

      // Compact Telemetry Hero
      hudDrawerEl.appendChild(
        el('div', { className: 'fl-hud-hero' }, [
          el('div', { className: 'fl-ring-wrap' }, [
            buildFreedomRingSvg(agg.freedomScore),
            el('span', { className: 'fl-ring-val', textContent: `${agg.freedomScore}` })
          ]),
          el('div', { className: 'fl-hud-hero-meta' }, [
            el('div', { className: 'fl-hud-kpis' }, [
              el('span', { className: 'fl-kpi-chip fl-kpi-chip--verified', textContent: `✓ ${agg.counts.verifiedClaims} Verified` }),
              el('span', { className: 'fl-kpi-chip fl-kpi-chip--misinfo' }, [createWarningIconSvg(), document.createTextNode(` ${totalWarnings} Warnings`)]),
              el('span', { className: 'fl-kpi-chip fl-kpi-chip--ai', textContent: displayAiPct === null ? 'AI N/A' : `AI ${displayAiPct}%` })
            ]),
            el('div', { className: 'fl-comp-bar', title: 'Page Authorship Composition' }, [
              el('div', { className: 'fl-comp-human', style: { width: `${Math.round(agg.fracHuman * 100)}%` } }),
              el('div', { className: 'fl-comp-assisted', style: { width: `${Math.round(agg.fracAssisted * 100)}%` } }),
              el('div', { className: 'fl-comp-ai', style: { width: `${Math.round(agg.fracAi * 100)}%` } })
            ]),
            el('div', { className: 'fl-comp-legend' }, [
              el('span', { textContent: `Human ${Math.round(agg.fracHuman * 100)}%` }),
              el('span', { textContent: `Mixed ${Math.round(agg.fracAssisted * 100)}%` }),
              el('span', { textContent: `AI ${Math.round(agg.fracAi * 100)}%` })
            ])
          ])
        ])
      );

      // Live Layer Toggle Checkboxes (5 independent controls!)
      const makeToggle = (label, key, checked) => {
        const input = el('input', {
          type: 'checkbox',
          'data-fl-layer-toggle': key,
          onChange: () => handleLayerToggleChange(key, input.checked)
        });
        input.checked = Boolean(checked);
        return el('label', { className: 'fl-toggle-label' }, [input, document.createTextNode(label)]);
      };

      hudDrawerEl.appendChild(
        el('div', { className: 'fl-layer-toggles' }, [
          makeToggle('AI Highlights', 'showAIUnderlines', settings.showAIUnderlines),
          makeToggle('Verified', 'showVerifiedGreen', settings.showVerifiedGreen),
          makeToggle('Misinfo', 'showMisinfoRed', settings.showMisinfoRed),
          makeToggle('Bias', 'showBiasAmber', settings.showBiasAmber),
          makeToggle('Pills', 'showInlinePills', settings.showInlinePills)
        ])
      );

      // Segmented Tabs (Signals | Verified | All | Domain)
      const tabDefs = [
        { id: 'signals', label: `Signals (${signalCount})` },
        { id: 'verified', label: `Verified (${agg.verifiedList.length})` },
        { id: 'all', label: `All (${agg.blocksScanned})` },
        { id: 'domain', label: 'Domain' }
      ];
      hudDrawerEl.appendChild(
        el('div', { className: 'fl-hud-tabs', role: 'tablist' }, tabDefs.map((t) =>
          el('button', {
            type: 'button',
            role: 'tab',
            'aria-selected': String(hudActiveTab === t.id),
            className: `fl-hud-tab${hudActiveTab === t.id ? ' active' : ''}`,
            textContent: t.label,
            onClick: () => {
              hudActiveTab = t.id;
              if (t.id === 'domain' && !currentDomainRecord) fetchDomainLedgerStats();
              renderHud();
            }
          })
        ))
      );

      // Tab Content List
      const listEl = el('div', { className: 'fl-hud-list' });
      if (hudActiveTab === 'signals') {
        if (agg.allSignals.length === 0) {
          listEl.appendChild(el('div', { className: 'fl-hud-empty', textContent: 'No AI, misinformation, or propaganda flags detected on visible passages.' }));
        } else {
          for (const item of agg.allSignals.slice(0, 40)) {
            const rightMetric = item.kind.startsWith('AI_')
              ? `${item.data?.aiProbability ?? 0}%`
              : item.kind === 'MISINFORMATION_DISPUTED'
                ? 'Disputed'
                : 'Bias';
            listEl.appendChild(
              el('button', { type: 'button', className: 'fl-hud-row', onClick: () => jumpToEntry(item) }, [
                el('div', { className: 'fl-hud-row-top' }, [
                  el('span', { className: `fl-dot ${dotClassForKind(item.kind)}` }),
                  el('span', { className: 'fl-hud-row-title', textContent: titleForEntry(item) }),
                  el('span', { className: 'fl-hud-row-score', textContent: rightMetric })
                ]),
                el('div', { className: 'fl-hud-row-excerpt', textContent: String(item.data?.text || '').slice(0, 160) })
              ])
            );
          }
        }
      } else if (hudActiveTab === 'verified') {
        if (agg.verifiedList.length === 0) {
          listEl.appendChild(el('div', { className: 'fl-hud-empty', textContent: 'No primary-source verified factual claims detected on this page yet.' }));
        } else {
          for (const item of agg.verifiedList.slice(0, 40)) {
            const domChip = item.data?.primaryLinks?.[0]?.domain || 'Tier 1';
            listEl.appendChild(
              el('button', { type: 'button', className: 'fl-hud-row', onClick: () => jumpToEntry(item) }, [
                el('div', { className: 'fl-hud-row-top' }, [
                  el('span', { className: 'fl-dot fl-dot--verified' }),
                  el('span', { className: 'fl-hud-row-title', textContent: titleForEntry(item) }),
                  el('span', { className: 'fl-hud-row-score', textContent: domChip })
                ]),
                el('div', { className: 'fl-hud-row-excerpt', textContent: String(item.data?.text || '').slice(0, 160) })
              ])
            );
          }
        }
      } else if (hudActiveTab === 'all') {
        if (agg.blocks.length === 0) {
          listEl.appendChild(el('div', { className: 'fl-hud-empty', textContent: 'Scroll or click Rescan to inspect readable prose blocks.' }));
        } else {
          for (const b of agg.blocks.slice(0, 40)) {
            const fs = b.audit.freedomReport?.freedomScore ?? 100;
            const ai = b.audit.aiReport?.aiProbability;
            listEl.appendChild(
              el('button', {
                type: 'button',
                className: 'fl-hud-row',
                onClick: () => {
                  const r = b.containerEl.getBoundingClientRect();
                  openBlockSummaryPopout(b, r.width > 0 ? r : { left: window.innerWidth - 400, right: window.innerWidth - 20, top: 80, bottom: 110, width: 360, height: 30 });
                }
              }, [
                el('div', { className: 'fl-hud-row-top' }, [
                  el('span', { className: `fl-dot ${fs < 50 ? 'fl-dot--misinfo' : ai >= 75 ? 'fl-dot--ai' : 'fl-dot--verified'}` }),
                  el('span', { className: 'fl-hud-row-title', textContent: `Freedom ${fs}% · ${ai === null || ai === undefined ? `${b.audit.wordCount}w` : `AI ${ai}%`}` }),
                  el('span', { className: 'fl-hud-row-score', textContent: `${b.ranges.length} sig` })
                ]),
                el('div', { className: 'fl-hud-row-excerpt', textContent: b.text.slice(0, 150) })
              ])
            );
          }
        }
        if (skippedShortBlocksCount > 0) {
          listEl.appendChild(el('div', { className: 'fl-popout-submeta', style: { textAlign: 'center', padding: '4px 0' }, textContent: `${skippedShortBlocksCount} short ${skippedShortBlocksCount === 1 ? 'post' : 'posts'} under 25 words skipped by AI guard` }));
        }
      } else if (hudActiveTab === 'domain') {
        const rec = currentDomainRecord;
        if (!rec) {
          listEl.appendChild(el('div', { className: 'fl-hud-empty', textContent: `Building local reputation ledger for ${DOMAIN}…` }));
        } else {
          listEl.appendChild(
            el('div', { className: 'fl-domain-card' }, [
              el('div', { className: 'fl-hud-row-top' }, [
                el('strong', { textContent: rec.domain }),
                el('span', { className: 'fl-badge fl-badge--meta', textContent: rec.reputationTier || 'Tracked' })
              ]),
              el('div', { className: 'fl-hud-kpis' }, [
                el('span', { className: 'fl-kpi-chip', textContent: `EMA Freedom ${rec.emaFreedomScore}%` }),
                el('span', { className: 'fl-kpi-chip', textContent: `AI ${rec.emaAiPct ?? 'N/A'}%` }),
                el('span', { className: 'fl-kpi-chip', textContent: `${rec.scanCount} ${rec.scanCount === 1 ? 'scan' : 'scans'}` })
              ]),
              el('div', { className: 'fl-section-label', textContent: '14-Day Freedom Score Trend' }),
              buildSparklineSvg(rec.dailyHistory)
            ])
          );
        }
      }
      hudDrawerEl.appendChild(listEl);

      // Footer CTAs
      hudDrawerEl.appendChild(
        el('div', { className: 'fl-hud-footer' }, [
          el('button', {
            type: 'button',
            className: 'fl-btn fl-btn--forest',
            textContent: 'Sync to FreedomLabs →',
            onClick: () => sendRuntimeMessage({ type: 'FL_V2_SYNC_DASHBOARD' })
          }),
          el('button', {
            type: 'button',
            className: 'fl-btn fl-btn--secondary',
            textContent: 'Side Panel',
            onClick: () => sendRuntimeMessage({ type: 'FL_V2_OPEN_SIDEPANEL' })
          })
        ])
      );

      hudDockEl.appendChild(hudDrawerEl);
    }

    // Bottom-Right Collapsed Floating Pill (always present as anchor toggle)
    const pillChildren = [el('span', { className: 'fl-brand-mark', textContent: 'FL' })];
    if (isScanning) {
      pillChildren.push(el('span', { textContent: 'Scanning…' }));
    } else {
      pillChildren.push(el('span', { textContent: `Freedom ${agg.freedomScore}%` }));
      if (displayAiPct !== null) {
        pillChildren.push(el('span', { className: 'fl-pill-sep', 'aria-hidden': 'true', textContent: '·' }));
        pillChildren.push(el('span', { textContent: `AI ${displayAiPct}%` }));
      }
      pillChildren.push(el('span', { className: 'fl-pill-sep', 'aria-hidden': 'true', textContent: '·' }));
      pillChildren.push(el('span', { className: 'fl-pill-stat fl-pill-stat--verified', textContent: `✓${agg.counts.verifiedClaims}` }));
      pillChildren.push(el('span', { className: 'fl-pill-stat fl-pill-stat--misinfo' }, [createWarningIconSvg(), document.createTextNode(String(totalWarnings))]));
    }

    hudPillEl = el('div', { className: `fl-hud-pill${isScanning ? ' fl-scanning' : ''}` }, [
      el('button', {
        type: 'button',
        className: 'fl-hud-pill-main',
        'aria-expanded': String(hudExpanded),
        onClick: () => {
          hudExpanded = !hudExpanded;
          if (hudExpanded && !currentDomainRecord) fetchDomainLedgerStats();
          renderHud();
        }
      }, pillChildren),
      el('button', {
        type: 'button',
        className: 'fl-hud-pill-close',
        title: 'Pause FreedomLabs overlay on this tab',
        'aria-label': 'Pause FreedomLabs overlay',
        textContent: '×',
        onClick: () => setOverlayEnabled(false)
      })
    ]);

    hudDockEl.appendChild(hudPillEl);
  }

  /* ── Async Tier-2 & Optional Live Pangram Enrichment ────────────────────── */

  async function enrichBlockTier2(block) {
    if (!settings.tier2LiveEnabled || !block || !block.audit || tier2ClaimsSentOnPage >= 10) return;
    const factRep = block.audit.factReport || {};
    const unresolvedSource = Array.isArray(factRep.unresolvedClaims)
      ? factRep.unresolvedClaims
      : (Array.isArray(factRep.claims) ? factRep.claims.filter((c) => c && !c.resolvedByTier1) : []);
    const unresolved = unresolvedSource.filter(Boolean).slice(0, 3);
    if (unresolved.length === 0) return;

    const allowed = unresolved.slice(0, Math.max(0, 10 - tier2ClaimsSentOnPage));
    if (allowed.length === 0) return;
    tier2ClaimsSentOnPage += allowed.length;

    const resp = await sendRuntimeMessage({
      type: 'FL_V2_FACT_VERIFY_TIER2',
      domain: DOMAIN,
      pageUrl: location.href,
      claims: allowed
    });
    if (!resp || !resp.ok || !resp.results || !mappedStillValid(block)) return;

    let changed = false;
    for (const claim of allowed) {
      const hit = resp.results[claim.id];
      if (!hit) continue;
      // Replace or append matching span in block.audit.backgroundSpans
      const idx = block.audit.backgroundSpans.findIndex((s) => s.claimId === claim.id || (s.start === claim.start && s.end === claim.end));
      const newSpan = {
        id: `t2_${claim.id}`,
        claimId: claim.id,
        start: claim.start,
        end: claim.end,
        text: claim.text,
        kind: hit.kind || 'NEEDS_CONTEXT_UNVERIFIED',
        subKind: hit.subKind || 'LIVE_SOURCES_ATTACHED',
        severity: hit.kind === 'VERIFIED_ACCURATE' ? 'positive' : 'low',
        title: hit.kind === 'VERIFIED_ACCURATE' ? 'Verified via Authoritative Tier-2 Record' : 'Live Authoritative Sources Attached',
        explanation: hit.explanation || '',
        provenanceTier: hit.provenanceTier || 'UnverifiedAssertion',
        epistemicTrustScore: hit.epistemicTrustScore ?? 20,
        leanTheorem: hit.leanTheorem || 'FreedomLabs.FactualEvidence.unverified_assertion_never_high_trust',
        primaryLinks: hit.primaryLinks || [],
        searchLinks: hit.searchLinks || [],
        source: 'tier2-live-api'
      };
      if (idx !== -1) block.audit.backgroundSpans[idx] = newSpan;
      else block.audit.backgroundSpans.push(newSpan);
      changed = true;
    }

    if (changed) {
      block.audit.backgroundSpans = mergeNonOverlappingSpans(block.audit.backgroundSpans);
      rebuildBlockRanges(block);
      repaintAllHighlights();
      renderBlockPill(block);
      renderHud();
      scheduleTelemetryFlush();
    }
  }

  async function enrichBlockWithPangram(block, forceLive = false) {
    if (!block || !block.audit || !settings.hasApiKeys || !settings.hasApiKeys.pangram) return;
    if (block.audit.wordCount < 50) return;
    if (!forceLive) {
      const mode = settings.pangramTriggerMode || 'on-demand-plus-suspect';
      if (mode === 'manual') return;
      if (mode === 'on-demand-plus-suspect' && (block.audit.aiReport?.aiProbability ?? 0) < 35) return;
    }

    const resp = await sendRuntimeMessage({
      type: 'FL_V2_AI_PANGRAM_SCAN',
      text: block.text,
      textHash: block.syncHash,
      forceLive
    });
    if (!resp || !resp.report || !mappedStillValid(block)) return;

    block.audit.aiReport = resp.report;
    block.audit.aiUnderlines = deriveAiUnderlines(resp.report, block.text);
    rebuildBlockRanges(block);
    repaintAllHighlights();
    renderBlockPill(block);
    renderHud();
    scheduleTelemetryFlush();
  }

  /* ── <16ms (`8ms`/slice) Time-Sliced Scanning Engine ────────────────────── */

  function processSingleContainer(containerEl, platform) {
    if (!containerEl || !containerEl.isConnected) return;
    if (containerEl.closest(EXCLUDED_SELECTOR)) return;

    const proseEl = resolveProseRoot(containerEl, platform);
    if (!proseEl || !isElementVisible(proseEl)) return;

    const fullMap = buildTextMap(proseEl);
    if (!fullMap.text || fullMap.text.trim().length < 18) return;

    const chunks = sliceTextMapIntoChunks(fullMap, 900, 1000);
    const promptContext = (platform === 'chatgpt' || platform === 'claude' || platform === 'gemini')
      ? findPrecedingUserPrompt(containerEl, platform)
      : '';

    const prevIds = containerBlockIds.get(containerEl) || [];
    const nextIds = [];
    let anyChanged = false;

    for (let idx = 0; idx < chunks.length; idx += 1) {
      const chunk = chunks[idx];
      const wCount = countWords(chunk.text);
      if (wCount < 5) continue;
      if (wCount < 25) skippedShortBlocksCount += 1;

      const syncHash = fnv1aHex(`${platform}|${idx}|${chunk.text}`);
      const blockId = `blk_${syncHash}_${idx}`;
      nextIds.push(blockId);

      const existing = blocksById.get(blockId);
      if (existing && existing.containerEl === containerEl && mappedStillValid(existing)) {
        continue;
      }

      const audit = analyzeBlockSync(chunk.text, platform, promptContext);
      const block = {
        blockId,
        containerEl,
        proseEl,
        platform,
        text: chunk.text,
        map: chunk.map,
        syncHash,
        isDarkSurface: detectDarkSurface(proseEl),
        audit,
        ranges: []
      };
      rebuildBlockRanges(block);
      blocksById.set(blockId, block);
      renderBlockPill(block);
      anyChanged = true;

      // Non-blocking async enrichment
      if (settings.tier2LiveEnabled) {
        enrichBlockTier2(block);
      }
      if (settings.hasApiKeys && settings.hasApiKeys.pangram) {
        enrichBlockWithPangram(block, false);
      }
    }

    // Evict superseded chunks for this container
    for (const oldId of prevIds) {
      if (!nextIds.includes(oldId)) {
        evictBlock(oldId);
        anyChanged = true;
      }
    }
    containerBlockIds.set(containerEl, nextIds);

    if (anyChanged) {
      repaintAllHighlights();
      renderHud();
      scheduleTelemetryFlush();
    }
  }

  function enqueueContainer(containerEl) {
    if (!containerEl || queuedContainerSet.has(containerEl)) return;
    queuedContainerSet.add(containerEl);
    pendingScanQueue.push(containerEl);
    scheduleQueueDrain();
  }

  function scheduleQueueDrain() {
    if (scanDebounceTimer || !activeEnabled) return;
    scanDebounceTimer = setTimeout(() => {
      scanDebounceTimer = null;
      const run = () => drainScanQueue();
      if (typeof window.requestIdleCallback === 'function') {
        window.requestIdleCallback(run, { timeout: 220 });
      } else {
        setTimeout(run, 16);
      }
    }, 120);
  }

  function drainScanQueue() {
    if (!activeEnabled || document.visibilityState === 'hidden') return;
    if (pendingScanQueue.length === 0) {
      if (isScanning) {
        isScanning = false;
        renderHud();
      }
      return;
    }

    if (!isScanning) {
      isScanning = true;
      renderHud();
      sendRuntimeMessage({ type: 'FL_V2_UPDATE_BADGE', state: 'scanning' });
    }

    const platform = detectPlatform();
    const sliceStart = performance.now();
    let processedInSlice = 0;

    // Strict <16ms frame budget: max 8ms wall-clock and max 2 blocks per frame!
    while (pendingScanQueue.length > 0 && processedInSlice < 2 && (performance.now() - sliceStart) < 8) {
      const container = pendingScanQueue.shift();
      queuedContainerSet.delete(container);
      if (container && container.isConnected) {
        processSingleContainer(container, platform);
        processedInSlice += 1;
      }
    }

    if (pendingScanQueue.length > 0) {
      if (typeof window.requestIdleCallback === 'function') {
        window.requestIdleCallback(() => drainScanQueue(), { timeout: 180 });
      } else {
        setTimeout(() => drainScanQueue(), 16);
      }
    } else {
      isScanning = false;
      renderHud();
      syncAllPillPositions();
      scheduleTelemetryFlush();
    }
  }

  function registerDiscoveredContainers() {
    if (!activeEnabled) return;
    const platform = detectPlatform();
    if (settings.autoScanMode === 'manual') return;
    if (settings.autoScanMode === 'social-and-ai' && !isSocialOrAiPlatform(platform)) return;

    const containers = discoverBlockContainers(platform);
    for (const c of containers) {
      if (!observedContainers.has(c)) {
        observedContainers.add(c);
        if (intersectionObserver) {
          intersectionObserver.observe(c);
        }
      }
      // Immediately queue elements currently inside or near the viewport
      const rect = c.getBoundingClientRect();
      if (rect.bottom > -250 && rect.top < window.innerHeight + 250) {
        visibleContainers.add(c);
        enqueueContainer(c);
      }
    }
  }

  function rescanPage(force = false) {
    if (!activeEnabled) return;
    if (force) {
      for (const id of Array.from(blocksById.keys())) evictBlock(id);
      clearAllCssHighlights();
      tier2ClaimsSentOnPage = 0;
      skippedShortBlocksCount = 0;
      observedContainers.clear();
    }
    const platform = detectPlatform();
    const containers = discoverBlockContainers(platform);
    for (const c of containers) {
      observedContainers.add(c);
      if (intersectionObserver) intersectionObserver.observe(c);
      enqueueContainer(c);
    }
  }

  /* ── Telemetry Flushing & Live Snapshot Sync ────────────────────────────── */

  function buildPageSnapshot() {
    const agg = computePageAggregate();
    const platform = detectPlatform();
    const urlCanonical = telemetryEngine && typeof telemetryEngine.sanitizeCanonicalUrl === 'function'
      ? telemetryEngine.sanitizeCanonicalUrl(location.href)
      : location.href.split('#')[0];

    const verifiedRatio = agg.counts.verifiedClaims + agg.counts.misinformationWarnings > 0
      ? agg.counts.verifiedClaims / (agg.counts.verifiedClaims + agg.counts.misinformationWarnings)
      : 0.5;
    const sourceQualityScore = clamp(0, 100, Math.round(verifiedRatio * 65 + (agg.freedomScore * 0.35)));

    const pageScan = {
      scanId: pageScanId,
      timestamp: Date.now(),
      urlCanonical,
      domain: DOMAIN,
      pageTitle: String(document.title || DOMAIN).slice(0, 140),
      platform,
      blocksScanned: agg.blocksScanned,
      wordsScanned: agg.wordsScanned,
      freedomScore: agg.freedomScore,
      subScores: agg.subScores,
      aiEstimatePct: agg.aiEstimatePct,
      aiVerdict: agg.aiVerdict,
      aiEngineMode: agg.aiEngineMode,
      counts: agg.counts,
      sourceQualityScore,
      topTechniques: agg.topTechniques,
      matchedVaultIds: agg.matchedVaultIds,
      proofCertificateId: agg.blocks[0]?.audit?.freedomReport?.proofCertificate?.certificateId || 'lean4-verified'
    };

    const events = [];
    for (const r of [...agg.allSignals.slice(0, 12), ...agg.verifiedList.slice(0, 12)]) {
      events.push({
        eventId: `ev_${fnv1aHex(`${pageScanId}|${r.id}|${r.kind}`)}`,
        timestamp: Date.now(),
        domain: DOMAIN,
        pageUrl: urlCanonical,
        platform,
        kind: r.kind === 'AI_STRONG' || r.kind === 'AI_ASSISTED' ? 'AI_GENERATED_SEGMENT' : r.kind,
        label: titleForEntry(r).slice(0, 120),
        excerpt: String(r.data?.text || '').slice(0, 220),
        scoreOrProb: r.kind.startsWith('AI_')
          ? (r.data?.aiProbability ?? 0)
          : (r.data?.epistemicTrustScore ?? agg.freedomScore),
        primaryLinks: (r.data?.primaryLinks || []).slice(0, 3),
        leanTheorem: r.data?.leanTheorem || '',
        pinned: false
      });
    }

    return { pageScan, events, agg };
  }

  function scheduleTelemetryFlush() {
    clearTimeout(telemetryFlushTimer);
    telemetryFlushTimer = setTimeout(() => {
      flushTelemetryNow();
    }, 1500);
  }

  async function flushTelemetryNow() {
    if (!activeEnabled || blocksById.size === 0) return;
    const { pageScan, events, agg } = buildPageSnapshot();

    sendRuntimeMessage({
      type: 'FL_V2_UPDATE_BADGE',
      score: pageScan.freedomScore,
      state: 'on',
      signalCount: agg.allSignals.length,
      misinfoCount: agg.counts.misinformationWarnings
    });

    sendRuntimeMessage({
      type: 'FL_V2_TAB_SNAPSHOT',
      snapshot: {
        pageScan,
        topSignals: events.slice(0, 20),
        domainRecord: currentDomainRecord
      }
    });

    const resp = await sendRuntimeMessage({
      type: 'FL_V2_TELEMETRY_RECORD',
      pageScan,
      events
    });
    if (resp && resp.ok && resp.domainStats) {
      currentDomainRecord = resp.domainStats;
      if (hudExpanded && hudActiveTab === 'domain') renderHud();
    }
  }

  async function fetchDomainLedgerStats() {
    const resp = await sendRuntimeMessage({
      type: 'FL_V2_TELEMETRY_QUERY',
      scope: 'domain',
      domain: DOMAIN
    });
    if (resp && resp.ok && resp.data) {
      currentDomainRecord = resp.data;
      if (hudExpanded && hudActiveTab === 'domain') renderHud();
    }
  }

  /* ── Observers & Global Interaction Listeners ───────────────────────────── */

  function setupObservers() {
    if (typeof IntersectionObserver === 'function' && !intersectionObserver) {
      intersectionObserver = new IntersectionObserver((entries) => {
        for (const entry of entries) {
          const target = entry.target;
          if (entry.isIntersecting) {
            visibleContainers.add(target);
            enqueueContainer(target);
          } else {
            visibleContainers.delete(target);
          }
        }
        schedulePillSync();
      }, { rootMargin: '250px 0px', threshold: 0.01 });
    }

    if (typeof MutationObserver === 'function' && !bodyMutationObserver && document.body) {
      let mutTimer = null;
      bodyMutationObserver = new MutationObserver((mutations) => {
        if (!activeEnabled) return;
        let relevant = false;
        for (const m of mutations) {
          const t = m.target;
          if (t && t.nodeType === 1 && (t.id === 'freedomlabs-ext-root' || t.id === 'fl-v2-highlight-styles' || t.closest('[data-fl-ui]'))) {
            continue;
          }
          if (m.addedNodes && m.addedNodes.length > 0) {
            relevant = true;
            break;
          }
        }
        if (!relevant) return;
        clearTimeout(mutTimer);
        mutTimer = setTimeout(() => {
          registerDiscoveredContainers();
          schedulePillSync();
        }, 240);
      });
      bodyMutationObserver.observe(document.body, { childList: true, subtree: true });
    }

    if (typeof MutationObserver === 'function' && !themeMutationObserver) {
      themeMutationObserver = new MutationObserver(() => ensureHighlightStyles(false));
      const attrs = ['class', 'style', 'data-theme', 'data-color-mode', 'data-dark-theme', 'data-light-theme'];
      themeMutationObserver.observe(document.documentElement, { attributes: true, attributeFilter: attrs });
      if (document.body) {
        themeMutationObserver.observe(document.body, { attributes: true, attributeFilter: attrs });
      }
    }

    if (window.matchMedia) {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      if (mq && mq.addEventListener) {
        mq.addEventListener('change', () => ensureHighlightStyles(true));
      }
    }

    if (!spaUrlPollTimer) {
      spaUrlPollTimer = setInterval(() => {
        if (location.href !== currentUrl) {
          flushTelemetryNow();
          currentUrl = location.href;
          pageScanId = `flp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
          closePopout();
          hideHoverTip();
          rescanPage(true);
        }
      }, 750);
    }
  }

  function attachEventListeners() {
    // Passive scroll & resize -> coalesced rAF pill sync + dismiss hover tooltip
    const onScrollOrResize = () => {
      hideHoverTip();
      hideSelectionChip();
      schedulePillSync();
      if (activePopout && activePopout.mode === 'span' && activePopout.entries[0]?.range) {
        const rect = activePopout.entries[0].range.getBoundingClientRect();
        if (rect.bottom < -40 || rect.top > window.innerHeight + 40) {
          closePopout();
        } else {
          activePopout.anchorRect = rect;
          positionPopoutCard(activePopout.cardEl, rect);
        }
      }
    };
    window.addEventListener('scroll', onScrollOrResize, { passive: true, capture: true });
    window.addEventListener('resize', onScrollOrResize, { passive: true });

    // Passive rAF-throttled pointer hover hit-testing (180ms enter / 140ms exit grace)
    window.addEventListener('mousemove', (ev) => {
      if (!activeEnabled || activePopout) return;
      if (ev.composedPath && ev.composedPath().includes(hostEl)) return;
      lastMouseCoords = { x: ev.clientX, y: ev.clientY };
      if (mouseMoveRaf) return;
      mouseMoveRaf = window.requestAnimationFrame(() => {
        mouseMoveRaf = 0;
        const hit = hitTestPoint(lastMouseCoords.x, lastMouseCoords.y);
        if (hit) {
          clearTimeout(hoverExitTimer);
          if (hoveredHit && hoveredHit.primary.id === hit.primary.id) {
            if (hoverTipEl && !hoverTipEl.hidden) {
              showHoverTip(hit, lastMouseCoords.x, lastMouseCoords.y);
            }
          } else {
            hoveredHit = hit;
            clearTimeout(hoverEnterTimer);
            hoverEnterTimer = setTimeout(() => {
              if (hoveredHit && hoveredHit.primary.id === hit.primary.id && !activePopout) {
                showHoverTip(hit, lastMouseCoords.x, lastMouseCoords.y);
              }
            }, 180);
          }
        } else if (hoveredHit) {
          clearTimeout(hoverEnterTimer);
          clearTimeout(hoverExitTimer);
          hoverExitTimer = setTimeout(() => hideHoverTip(), 140);
        }
      });
    }, { passive: true });

    // Left-click handler on highlighted spans (zero DOM wrapper required!)
    document.addEventListener('click', (ev) => {
      if (ev.button !== 0) return;
      const path = ev.composedPath ? ev.composedPath() : [];
      if (hostEl && path.includes(hostEl)) return;

      if (activePopout) {
        closePopout();
        return;
      }

      if (!activeEnabled) return;
      const target = ev.target;
      if (target && target.nodeType === 1 && target.closest('a, button, input, textarea, select, [contenteditable="true"], [data-fl-ui]')) {
        return;
      }
      const selText = window.getSelection ? window.getSelection().toString().trim() : '';
      if (selText.length > 0) return;

      const hit = hitTestPoint(ev.clientX, ev.clientY);
      if (!hit) return;
      const entries = [hit.primary, ...hit.coOccurring];
      openSpanPopout(entries, hit.rect, hit.primary.block, 0);
    });

    // Manual text selection floating "Audit Selection" chip
    document.addEventListener('mouseup', (ev) => {
      if (!activeEnabled) return;
      const path = ev.composedPath ? ev.composedPath() : [];
      if (hostEl && path.includes(hostEl)) return;
      setTimeout(() => {
        const sel = window.getSelection ? window.getSelection() : null;
        const text = sel ? sel.toString().trim() : '';
        if (text.length < 24 || !sel || sel.rangeCount === 0) {
          hideSelectionChip();
          return;
        }
        const rect = sel.getRangeAt(0).getBoundingClientRect();
        if (!rect || rect.width <= 0) {
          hideSelectionChip();
          return;
        }
        selectionChipText = text.slice(0, 6000);
        if (selectionChipEl) {
          selectionChipEl.hidden = false;
          const x = clamp(8, window.innerWidth - 150, Math.round(rect.left + rect.width / 2 - 68));
          const y = clamp(8, window.innerHeight - 40, Math.round(rect.top > 46 ? rect.top - 38 : rect.bottom + 8));
          selectionChipEl.style.left = `${x}px`;
          selectionChipEl.style.top = `${y}px`;
        }
      }, 20);
    });

    // Keyboard Escape cascade: Pop-Out -> HUD Drawer -> Pause Tab
    document.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Escape') return;
      if (activePopout) {
        closePopout();
      } else if (hudExpanded) {
        hudExpanded = false;
        renderHud();
      } else if (selectionChipEl && !selectionChipEl.hidden) {
        hideSelectionChip();
      }
    });

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') flushTelemetryNow();
    });
    window.addEventListener('pagehide', () => flushTelemetryNow());
  }

  function setOverlayEnabled(enabled) {
    activeEnabled = Boolean(enabled);
    if (!activeEnabled) {
      closePopout();
      hideHoverTip();
      hideSelectionChip();
      clearAllCssHighlights();
      for (const pill of blockPillEls.values()) pill.hidden = true;
      if (hudDockEl) clearNode(hudDockEl);
      sendRuntimeMessage({ type: 'FL_V2_UPDATE_BADGE', state: 'off' });
    } else {
      ensureHighlightStyles(true);
      ensureShadowRoot();
      rescanPage(true);
      renderHud();
    }
  }

  /* ── Runtime Message Listeners (Popup / SidePanel / Context Menu / SW) ──── */

  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (!message || typeof message !== 'object') return false;

      if (message.type === 'FL_TOGGLE_OVERLAY') {
        setOverlayEnabled(Boolean(message.enabled));
        sendResponse({ ok: true, enabled: activeEnabled });
        return false;
      }

      if (message.type === 'FL_V2_SETTINGS_UPDATED' && message.settings) {
        settings = { ...settings, ...message.settings };
        const shouldEnable = Boolean(settings.enabledGlobal) && !isSensitiveOrExcludedHost();
        if (shouldEnable !== activeEnabled) {
          setOverlayEnabled(shouldEnable);
        } else {
          repaintAllHighlights();
          for (const block of blocksById.values()) renderBlockPill(block);
          syncAllPillPositions();
          renderHud();
        }
        sendResponse({ ok: true });
        return false;
      }

      if (message.type === 'FL_V2_RESCAN') {
        if (!activeEnabled) setOverlayEnabled(true);
        else rescanPage(true);
        sendResponse({ ok: true });
        return false;
      }

      if (message.type === 'FL_GET_PAGE_TEXT') {
        const agg = computePageAggregate();
        const combined = agg.blocks.map((b) => b.text).join('\n\n') || String(document.body?.innerText || '').trim();
        sendResponse({ ok: true, text: combined.slice(0, 12000), title: document.title, url: location.href });
        return false;
      }

      if (message.type === 'FL_V2_GET_LIVE_STATE') {
        const { pageScan, events } = buildPageSnapshot();
        sendResponse({
          ok: true,
          enabled: activeEnabled,
          pageScan,
          topSignals: events.slice(0, 30),
          domainRecord: currentDomainRecord
        });
        return false;
      }

      if (message.type === 'FL_V2_JUMP_SIGNAL' && message.excerpt) {
        const needle = String(message.excerpt).slice(0, 60);
        for (const block of blocksById.values()) {
          const hit = (block.ranges || []).find((r) => String(r.data?.text || '').includes(needle));
          if (hit) {
            jumpToEntry(hit);
            sendResponse({ ok: true });
            return false;
          }
        }
        sendResponse({ ok: false });
        return false;
      }

      if (message.type === 'FL_V2_SCAN_SELECTION' || message.type === 'FL_SCAN_SELECTION') {
        runSelectionAudit(message.text || '', message.mode || 'full');
        sendResponse({ ok: true });
        return false;
      }

      return false;
    });
  }

  /* ── Boot Sequence ──────────────────────────────────────────────────────── */

  async function boot() {
    const resp = await sendRuntimeMessage({ type: 'FL_V2_SETTINGS_GET' });
    if (resp && resp.ok && resp.settings) {
      settings = { ...settings, ...resp.settings };
    }

    if (!settings.enabledGlobal || isSensitiveOrExcludedHost()) {
      activeEnabled = false;
      return;
    }

    ensureHighlightStyles(true);
    ensureShadowRoot();
    attachEventListeners();
    setupObservers();
    registerDiscoveredContainers();
    fetchDomainLedgerStats();
  }

  boot();
})();

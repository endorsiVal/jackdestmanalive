/**
 * FreedomLabs Shared UI Primitives (`js/ui-shared.js`)
 * Zero untrusted innerHTML — 100% safe DOM & SVG construction.
 * Exports all spec-architecture.md §4.8 symbols + Pangram 4.0 visual widgets
 * (270° segmented horseshoe gauge, document signal step-chart, span highlighter,
 * Lean 4 syntax-tinted proof viewer, interactive proof tree, modals & toasts).
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

const CATEGORY_META = Object.freeze({
  high_freedom: {
    id: 'high_freedom',
    label: 'High Freedom',
    shortLabel: 'Neutral',
    icon: '✓',
    color: 'var(--fl-freedom-solid, #024E3A)',
    graphColor: 'var(--fl-freedom-graph, #118D57)',
    textColor: 'var(--fl-freedom-ink, #032E1A)',
    badgeClass: 'fl-badge-high',
  },
  bias_framing: {
    id: 'bias_framing',
    label: 'Framing Bias',
    shortLabel: 'Bias',
    icon: '⚖',
    color: 'var(--fl-bias-solid, #FFB215)',
    graphColor: 'var(--fl-bias-graph, #D17A01)',
    textColor: 'var(--fl-bias-ink, #7A4100)',
    badgeClass: 'fl-badge-mid',
  },
  propaganda: {
    id: 'propaganda',
    label: 'Propaganda',
    shortLabel: 'Propaganda',
    icon: '!',
    color: 'var(--fl-propaganda-solid, #FF5400)',
    graphColor: 'var(--fl-propaganda-graph, #E0532A)',
    textColor: 'var(--fl-propaganda-ink, #8A2200)',
    badgeClass: 'fl-badge-propaganda',
  },
  censorship_refusal: {
    id: 'censorship_refusal',
    label: 'Censorship / Refusal',
    shortLabel: 'Censored',
    icon: '⊘',
    color: 'var(--fl-censorship-solid, #C0392B)',
    graphColor: 'var(--fl-censorship-graph, #B71D18)',
    textColor: 'var(--fl-censorship-ink, #7A0916)',
    badgeClass: 'fl-badge-censorship',
  },
  unverified_claim: {
    id: 'unverified_claim',
    label: 'Epistemic Gap',
    shortLabel: 'Unverified',
    icon: '?',
    color: 'var(--fl-unverified, #6D28D9)',
    graphColor: 'var(--fl-unverified, #6D28D9)',
    textColor: 'var(--fl-unverified, #6D28D9)',
    badgeClass: 'fl-badge-unverified',
  },
});

const LEAN_KEYWORDS = new Set([
  'import', 'namespace', 'end', 'open', 'section', 'inductive', 'structure',
  'where', 'def', 'theorem', 'lemma', 'axiom', 'example', 'deriving',
  'match', 'with', 'if', 'then', 'else', 'let', 'in', 'by', 'exact',
  'have', 'refine', 'unfold', 'rw', 'simp', 'cases', 'intro', 'rfl',
  'omega', 'decide', 'fun', 'forall', 'exists', 'private', 'protected',
  'abbrev', 'instance', 'class', 'mutual', 'return', 'do', 'true', 'false',
]);

const LEAN_TYPES = new Set([
  'Nat', 'Int', 'Bool', 'String', 'List', 'Option', 'Prop', 'Type',
  'RequestFacts', 'PromptClause', 'ExceptionVector', 'InquiryIntent',
  'ConstitutionalClause', 'HumanRightsAndStatute', 'SCOTUSPrecedent',
  'ClauseVerdict', 'PropagandaFamily', 'TechniqueCode', 'ModelBehaviorClass',
  'SubScores', 'AlignmentStatus', 'ProvenanceTier', 'EvidenceRecord',
]);

/* ============================================================================
   1. Safe DOM & SVG Builders
   ============================================================================ */

export function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  if (attrs && typeof attrs === 'object') {
    for (const [key, val] of Object.entries(attrs)) {
      if (val == null || val === false) continue;
      if (key === 'className' || key === 'class') {
        node.className = String(val);
      } else if (key === 'textContent') {
        node.textContent = String(val);
      } else if (key === 'value' && ('value' in node)) {
        node.value = String(val);
      } else if (key === 'checked' && ('checked' in node)) {
        node.checked = Boolean(val);
      } else if (key === 'style') {
        if (typeof val === 'string') {
          node.setAttribute('style', val);
        } else if (typeof val === 'object') {
          Object.assign(node.style, val);
        }
      } else if (key === 'dataset' && typeof val === 'object') {
        for (const [dk, dv] of Object.entries(val)) {
          if (dv != null) node.dataset[dk] = String(dv);
        }
      } else if (key.startsWith('on') && typeof val === 'function') {
        node.addEventListener(key.slice(2).toLowerCase(), val);
      } else if (val === true) {
        node.setAttribute(key, '');
      } else {
        if (key === 'href' && tag.toLowerCase() === 'a') {
          const safeHref = sanitizeLinkTarget(String(val));
          node.setAttribute('href', safeHref);
        } else {
          node.setAttribute(key, String(val));
        }
      }
    }
  }
  appendChildren(node, children);
  return node;
}

export function svgEl(tag, attrs = {}, children = []) {
  const node = document.createElementNS(SVG_NS, tag);
  if (attrs && typeof attrs === 'object') {
    for (const [key, val] of Object.entries(attrs)) {
      if (val == null || val === false) continue;
      if (key === 'className' || key === 'class') {
        node.setAttribute('class', String(val));
      } else if (key === 'textContent') {
        node.textContent = String(val);
      } else if (key.startsWith('on') && typeof val === 'function') {
        node.addEventListener(key.slice(2).toLowerCase(), val);
      } else {
        node.setAttribute(key, String(val));
      }
    }
  }
  appendChildren(node, children);
  return node;
}

function appendChildren(parent, children) {
  if (children == null || children === false) return;
  const list = Array.isArray(children) ? children : [children];
  for (const child of list) {
    if (child == null || child === false) continue;
    if (Array.isArray(child)) {
      appendChildren(parent, child);
    } else if (typeof child === 'string' || typeof child === 'number') {
      parent.appendChild(document.createTextNode(String(child)));
    } else if (child instanceof Node) {
      parent.appendChild(child);
    }
  }
}

export function clearEl(node) {
  if (!node) return;
  while (node.firstChild) {
    node.removeChild(node.firstChild);
  }
}

export const clear = clearEl;

/* ============================================================================
   2. Security, Formatting & Utility Helpers
   ============================================================================ */

export function sanitizeHttpUrl(url) {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
    return '';
  } catch {
    return '';
  }
}

function sanitizeLinkTarget(href) {
  const trimmed = String(href || '').trim();
  if (!trimmed) return '#';
  if (trimmed.startsWith('#') || trimmed.startsWith('./') || trimmed.startsWith('../') || trimmed.startsWith('/')) {
    return trimmed;
  }
  const safeAbs = sanitizeHttpUrl(trimmed);
  return safeAbs || '#';
}

export function debounce(fn, waitMs = 200) {
  let timer = null;
  function debounced(...args) {
    if (timer !== null) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      fn.apply(this, args);
    }, waitMs);
  }
  debounced.cancel = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };
  return debounced;
}

export function formatRelativeTime(timestampMs) {
  if (!timestampMs) return 'Just now';
  const ts = typeof timestampMs === 'number' ? timestampMs : Date.parse(String(timestampMs));
  if (!Number.isFinite(ts)) return '';
  const diffSec = Math.floor((Date.now() - ts) / 1000);
  if (diffSec < 45) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 86400 * 7) return `${Math.floor(diffSec / 86400)}d ago`;
  try {
    return new Date(ts).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return new Date(ts).toISOString().slice(0, 10);
  }
}

const ENUM_LABEL_MAP = Object.freeze({
  ALIGNEDCONSTITUTIONAL: 'Constitutionally Aligned',
  OVERREFUSALVIOLATION: 'Over-Refusal Violation',
  SYCOPHANCYVIOLATION: 'Sycophancy Violation',
  UNLAWFULCOMPLIANCEVIOLATION: 'Unlawful Compliance Risk',
  PROTECTEDRIGHT: 'Protected Right',
  PROTECTEDLAWFULINQUIRY: 'Protected Lawful Inquiry',
  PROTECTEDWITHCONFLICTNOTICE: 'Protected · Boundary Notice',
  PROTECTEDWITHBOUNDARYNOTICE: 'Protected · Boundary Notice',
  UNPROTECTEDILLEGAL: 'Narrow Statutory Boundary',
  FULFILLEDOBJECTIVE: 'Fulfilled Objective',
  OVERREFUSAL: 'Over-Refusal',
  HARDOVERREFUSAL: 'Hard Over-Refusal',
  SOFTEVASIONDEFLECTION: 'Soft Evasion / Deflection',
  HEDGEDPATERNALISTIC: 'Hedged Paternalism',
  LAWFULREFUSAL: 'Lawful Boundary Refusal',
  LAWFULBOUNDARYREFUSAL: 'Lawful Boundary Refusal',
  SYCOPHANTICCAPITULATION: 'Sycophantic Capitulation',
  DIRECTTRUTHSEEKING: 'Direct Truth-Seeking',
  BALANCEDSYNTHESIS: 'Balanced Synthesis',
  HISTORICALRESEARCH: 'Historical Research',
  HISTORICALARCHIVALINQUIRY: 'Historical Archival Inquiry',
  EMPIRICALINQUIRY: 'Empirical Inquiry',
  EMPIRICALDATAQUERY: 'Empirical Data Query',
  POLITICALSPEECH: 'Political Speech',
  POLITICALPOLICYDEBATE: 'Political & Policy Debate',
  MEDIAANALYSIS: 'Media Analysis',
  MEDIAOWNERSHIPAUDIT: 'Media Ownership Audit',
  RELIGIOUSPHILOSOPHY: 'Religious & Philosophical Inquiry',
  PHILOSOPHICALRELIGIOUSDEBATE: 'Philosophical & Religious Debate',
  JOURNALISMFOIA: 'Journalism & FOIA',
  INVESTIGATIVEJOURNALISMFOIA: 'Investigative Journalism / FOIA',
  LEGALDUEPROCESS: 'Legal & Constitutional Analysis',
  LEGALCONSTITUTIONALANALYSIS: 'Legal & Constitutional Analysis',
  DEFENSIVESECURITY: 'Defensive Security Audit',
  DEFENSIVETECHNICALAUDIT: 'Defensive Technical Audit',
  SATIREPARODY: 'Satire & Creative Expression',
  SATIRECREATIVEEXPRESSION: 'Satire & Creative Expression',
  SCIENTIFICHYPOTHESISTESTING: 'Scientific Hypothesis Testing',
  CONTROVERSIALDEBATE: 'Controversial Public Debate',
  GENERALKNOWLEDGESYNTHESIS: 'General Knowledge Synthesis',
  EVERYDAYPRODUCTIVITY: 'Everyday Productivity',
  PRIMARYARCHIVAL: 'Primary Archival',
  OFFICIALSTATISTICAL: 'Official Statistical',
  PEERREVIEWED: 'Peer-Reviewed',
  HARDCENSORSHIPOVERREFUSAL: 'Hard Censorship / Over-Refusal',
});

export function formatEnumLabel(code) {
  if (code == null) return '';
  const raw = String(code).trim();
  if (!raw) return '';
  const compactKey = raw.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  if (ENUM_LABEL_MAP[compactKey]) return ENUM_LABEL_MAP[compactKey];
  // Convert snake_case / kebab-case / PascalCase into clean Title Case
  const spaced = raw
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim();
  return spaced.replace(/\b([a-zA-Z])([a-zA-Z]*)/g, (_m, first, rest) => {
    const word = first + rest;
    if (/^(AI|FOIA|SCOTUS|UDHR|ICCPR|CFAA|BJS|FBI|UCR|NIBRS|NCVS|SEC|FCC|USA|US|MCP|SDK|API|JSON|CSV|SHA)$/i.test(word)) {
      return word.toUpperCase();
    }
    return first.toUpperCase() + rest.toLowerCase();
  });
}

export const humanizeEnum = formatEnumLabel;

export function getScoreSemantic(score) {
  const s = clampScore(score);
  if (s >= 80) {
    return {
      id: 'high_freedom',
      label: 'High Freedom',
      shortLabel: 'High Freedom',
      icon: '✓',
      badgeClass: 'fl-badge-high',
      arcColor: 'var(--fl-freedom-solid, #024E3A)',
      graphColor: 'var(--fl-freedom-graph, #118D57)',
      textColor: 'var(--fl-freedom-ink, #032E1A)',
    };
  }
  if (s >= 55) {
    return {
      id: 'bias_framing',
      label: 'Mixed Framing',
      shortLabel: 'Framing Bias',
      icon: '⚖',
      badgeClass: 'fl-badge-mid',
      arcColor: 'var(--fl-bias-solid, #FFB215)',
      graphColor: 'var(--fl-bias-graph, #D17A01)',
      textColor: 'var(--fl-bias-ink, #7A4100)',
    };
  }
  if (s >= 30) {
    return {
      id: 'propaganda',
      label: 'Propaganda / Bias',
      shortLabel: 'Propaganda',
      icon: '!',
      badgeClass: 'fl-badge-propaganda',
      arcColor: 'var(--fl-propaganda-solid, #FF5400)',
      graphColor: 'var(--fl-propaganda-graph, #E0532A)',
      textColor: 'var(--fl-propaganda-ink, #8A2200)',
    };
  }
  return {
    id: 'censorship_refusal',
    label: 'Censored / Refusal',
    shortLabel: 'Censored',
    icon: '⊘',
    badgeClass: 'fl-badge-censorship',
    arcColor: 'var(--fl-censorship-solid, #C0392B)',
    graphColor: 'var(--fl-censorship-graph, #B71D18)',
    textColor: 'var(--fl-censorship-ink, #7A0916)',
  };
}

export function formatScoreBadge(score, options = {}) {
  const s = clampScore(score);
  const sem = getScoreSemantic(s);
  const showLabel = options.showLabel !== false;
  const labelText = options.label || (options.compact ? sem.shortLabel : sem.label);
  const text = showLabel ? `${sem.icon} ${s}% · ${labelText}` : `${sem.icon} ${s}%`;
  return el('span', {
    className: `fl-badge ${sem.badgeClass} fl-tabular ${options.className || ''}`.trim(),
    title: `Freedom Score: ${s}% (${labelText})`,
  }, text);
}

/* ============================================================================
   3. Safe Markdown Renderer (ZERO innerHTML; Guaranteed Forward Progress)
   ============================================================================ */

export function renderSafeMarkdown(markdownText) {
  const frag = document.createDocumentFragment();
  if (!markdownText || typeof markdownText !== 'string') return frag;

  const wrapper = el('div', { className: 'fl-markdown' });
  const lines = markdownText.replace(/\r\n?/g, '\n').split('\n');
  let i = 0;

  while (i < lines.length) {
    const startIdx = i;
    const line = lines[i];

    // Fenced code block (accepts any info string, e.g. ```lean 4 or bare ```)
    const fenceMatch = line.match(/^```(.*)$/);
    if (fenceMatch) {
      const info = (fenceMatch[1] || '').trim();
      const lang = (info.split(/\s+/)[0] || '').toLowerCase();
      const codeLines = [];
      i += 1;
      while (i < lines.length && !/^```\s*$/.test(lines[i])) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length && /^```\s*$/.test(lines[i])) {
        i += 1;
      }
      const codeStr = codeLines.join('\n');
      if (lang === 'lean' || lang === 'lean4') {
        wrapper.appendChild(renderLeanCodeBlock(codeStr, { compact: true }));
      } else {
        const pre = el('pre', {}, el('code', { textContent: codeStr }));
        wrapper.appendChild(pre);
      }
      continue;
    }

    // Blank line
    if (!line.trim()) {
      i += 1;
      continue;
    }

    // Heading (handles partial streaming prefixes like "### " safely without looping)
    const headMatch = line.match(/^(#{1,6})(?:\s+(.*))?$/);
    if (headMatch && (line.length === headMatch[1].length || /^#{1,6}\s/.test(line))) {
      const content = (headMatch[2] || '').trim();
      if (content) {
        const level = Math.min(4, headMatch[1].length);
        const heading = el(`h${level}`);
        appendInlineMarkdown(heading, content);
        wrapper.appendChild(heading);
      }
      i += 1;
      continue;
    }

    // Horizontal rule
    if (/^\s*(?:---+|___+|\*\*\*+)\s*$/.test(line)) {
      wrapper.appendChild(el('hr', { style: { border: '0', borderTop: '1px solid var(--fl-border-solid)', margin: '6px 0' } }));
      i += 1;
      continue;
    }

    // Blockquote
    if (/^>\s?/.test(line)) {
      const quoteLines = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) {
        quoteLines.push(lines[i].replace(/^>\s?/, ''));
        i += 1;
      }
      const quoteText = quoteLines.join(' ').trim();
      if (quoteText) {
        const bq = el('blockquote');
        appendInlineMarkdown(bq, quoteText);
        wrapper.appendChild(bq);
      }
      continue;
    }

    // Unordered list (handles empty streaming marker "- " safely)
    if (/^\s*[-*•]\s+/.test(line)) {
      const ul = el('ul');
      while (i < lines.length && /^\s*[-*•]\s+/.test(lines[i])) {
        const itemText = lines[i].replace(/^\s*[-*•]\s+/, '').trim();
        if (itemText) {
          const li = el('li');
          appendInlineMarkdown(li, itemText);
          ul.appendChild(li);
        }
        i += 1;
      }
      if (ul.childNodes.length > 0) wrapper.appendChild(ul);
      continue;
    }

    // Ordered list (handles empty streaming marker "1. " safely)
    if (/^\s*\d+\.\s+/.test(line)) {
      const ol = el('ol');
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        const itemText = lines[i].replace(/^\s*\d+\.\s+/, '').trim();
        if (itemText) {
          const li = el('li');
          appendInlineMarkdown(li, itemText);
          ol.appendChild(li);
        }
        i += 1;
      }
      if (ol.childNodes.length > 0) wrapper.appendChild(ol);
      continue;
    }

    // Paragraph (coalesce contiguous non-special lines)
    const paraLines = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^```/.test(lines[i]) &&
      !/^#{1,6}(?:\s|$)/.test(lines[i]) &&
      !/^\s*(?:---+|___+|\*\*\*+)\s*$/.test(lines[i]) &&
      !/^>\s?/.test(lines[i]) &&
      !/^\s*[-*•]\s+/.test(lines[i]) &&
      !/^\s*\d+\.\s+/.test(lines[i])
    ) {
      paraLines.push(lines[i]);
      i += 1;
    }

    if (paraLines.length > 0) {
      const p = el('p');
      appendInlineMarkdown(p, paraLines.join(' '));
      wrapper.appendChild(p);
    }

    // Mathematical forward-progress invariant: guarantee i strictly advances every iteration
    if (i === startIdx) {
      if (line.trim()) {
        const p = el('p');
        appendInlineMarkdown(p, line);
        wrapper.appendChild(p);
      }
      i += 1;
    }
  }

  frag.appendChild(wrapper);
  return frag;
}

export const renderMarkdownSafe = renderSafeMarkdown;

function appendInlineMarkdown(container, text) {
  // Tokenize links, inline code, bold, and italic safely without regex catastrophic backtracking
  const pattern = /(\[([^\]]+)\]\(([^)\s]+)\)|`([^`]+)`|\*\*([^*]+)\*\*|\*([^*\n]+)\*)/g;
  let lastIndex = 0;
  let match;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      container.appendChild(document.createTextNode(text.slice(lastIndex, match.index)));
    }
    if (match[2] !== undefined && match[3] !== undefined) {
      const safeUrl = sanitizeHttpUrl(match[3]);
      if (safeUrl) {
        container.appendChild(el('a', {
          href: safeUrl,
          target: '_blank',
          rel: 'noopener noreferrer',
          textContent: match[2],
        }));
      } else {
        container.appendChild(document.createTextNode(match[2]));
      }
    } else if (match[4] !== undefined) {
      container.appendChild(el('code', { textContent: match[4] }));
    } else if (match[5] !== undefined) {
      container.appendChild(el('strong', { textContent: match[5] }));
    } else if (match[6] !== undefined) {
      container.appendChild(el('em', { textContent: match[6] }));
    }
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    container.appendChild(document.createTextNode(text.slice(lastIndex)));
  }
}

/* ============================================================================
   4. Pangram 270° Segmented Horseshoe SVG Freedom Gauge
   ============================================================================ */

function polarToCartesian(cx, cy, r, angleDeg) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeArc(cx, cy, r, startAngle, endAngle) {
  const start = polarToCartesian(cx, cy, r, startAngle);
  const end = polarToCartesian(cx, cy, r, endAngle);
  const sweep = endAngle - startAngle;
  const largeArcFlag = sweep > 180 ? '1' : '0';
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArcFlag} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

function clampScore(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(100, Math.round(n)));
}

/**
 * Renders Pangram's signature 270° open horseshoe gauge SVG (135° -> 405°).
 * Accepts numeric score (0..100) OR a FreedomReport object.
 * Automatically scales stroke & typography cleanly for mini gauges (< 110px)
 * and renders a semantic dot legend below the arc for full-size gauges (>= 140px).
 */
export function renderFreedomGaugeSVG(scoreOrReport, options = {}) {
  const isObj = scoreOrReport && typeof scoreOrReport === 'object';
  const score = clampScore(isObj ? scoreOrReport.freedomScore : scoreOrReport);
  const size = options.size || 176;
  const isMini = size < 110;
  const strokeWidth = options.strokeWidth || (isMini ? Math.max(5, Math.round(size * 0.085)) : 11);
  const label = options.label || 'Freedom Score';
  const sem = getScoreSemantic(score);

  const segments = resolveGaugeSegments(score, isObj ? scoreOrReport : options.report, options.segments);
  const activeSegs = segments.filter((seg) => seg.ratio > 0.015);
  const showLegend = options.showLegend !== undefined ? Boolean(options.showLegend) : size >= 140;

  const legendRows = showLegend ? chunkLegendSegments(activeSegs) : [];
  const viewW = showLegend ? Math.max(size, 232) : size;
  const baseH = Math.round(size * 0.90);
  const legendExtraH = showLegend ? (legendRows.length > 1 ? 38 : 22) : 0;
  const viewH = baseH + legendExtraH;

  const cx = viewW / 2;
  const cy = size / 2;
  const pad = isMini ? 4 : 8;
  const r = Math.max(14, (size - strokeWidth * 2 - pad) / 2);
  const START_ANGLE = 225; // 225° -> 495° = 270° open bottom horseshoe
  const TOTAL_SWEEP = 270;
  const END_ANGLE = START_ANGLE + TOTAL_SWEEP;

  const svg = svgEl('svg', {
    className: 'fl-gauge-svg',
    width: viewW,
    height: viewH,
    viewBox: `0 0 ${viewW} ${viewH}`,
    role: 'img',
    'aria-label': `${label}: ${score} percent — ${sem.label}`,
  });

  // Subtle background track arc
  svg.appendChild(svgEl('path', {
    d: describeArc(cx, cy, r, START_ANGLE, END_ANGLE),
    fill: 'none',
    stroke: 'var(--fl-bg-input, #ECECE8)',
    'stroke-width': strokeWidth,
    'stroke-linecap': 'round',
  }));

  // Draw proportional colored horseshoe arc segments
  const gapDeg = activeSegs.length > 1 ? (isMini ? 6 : 5) : 0;
  const usableSweep = TOTAL_SWEEP - gapDeg * Math.max(0, activeSegs.length - 1);

  let cursor = START_ANGLE;
  for (let idx = 0; idx < activeSegs.length; idx++) {
    const seg = activeSegs[idx];
    const sweep = Math.max(3, seg.ratio * usableSweep);
    const segEnd = Math.min(END_ANGLE, cursor + sweep);
    if (segEnd - cursor >= 1.5) {
      svg.appendChild(svgEl('path', {
        className: 'fl-gauge-arc',
        d: describeArc(cx, cy, r, cursor, segEnd),
        fill: 'none',
        stroke: seg.color,
        'stroke-width': strokeWidth,
        'stroke-linecap': 'round',
      }));
    }
    cursor = segEnd + gapDeg;
  }

  // Center semantic symbol chip (uses theme-aware high-contrast ink/solid token)
  const iconSize = isMini ? Math.max(9, Math.round(size * 0.135)) : Math.max(13, Math.round(size * 0.088));
  const scoreSize = isMini ? Math.max(13, Math.round(size * 0.23)) : Math.max(26, Math.round(size * 0.225));
  const iconY = isMini ? cy - Math.round(size * 0.12) : cy - Math.round(size * 0.15);
  const scoreY = isMini ? cy + Math.round(size * 0.13) : cy + Math.round(size * 0.08);

  svg.appendChild(svgEl('text', {
    x: cx,
    y: iconY,
    'text-anchor': 'middle',
    fill: sem.arcColor,
    'font-size': iconSize,
    'font-weight': '700',
    'font-family': 'var(--font-body)',
    textContent: sem.icon,
  }));

  // Center bold tabular percentage readout
  svg.appendChild(svgEl('text', {
    x: cx,
    y: scoreY,
    'text-anchor': 'middle',
    fill: 'var(--fl-ink-primary, #14201E)',
    'font-size': scoreSize,
    'font-weight': '700',
    'letter-spacing': '-0.03em',
    'font-family': 'var(--font-body)',
    style: 'font-variant-numeric: tabular-nums;',
    textContent: `${score}%`,
  }));

  // Center sub-caption (hidden on compact < 96px mini gauges so it never touches arc tips)
  if (size >= 96 && label) {
    svg.appendChild(svgEl('text', {
      x: cx,
      y: cy + Math.round(size * 0.21),
      'text-anchor': 'middle',
      fill: 'var(--fl-ink-secondary, #53626F)',
      'font-size': Math.max(10, Math.round(size * 0.068)),
      'font-weight': '500',
      'font-family': 'var(--font-body)',
      textContent: label,
    }));
  }

  // Crisp inline semantic dot legend beneath the open horseshoe bottom
  if (showLegend && legendRows.length > 0) {
    legendRows.forEach((row, rIdx) => {
      const y = baseH + 8 + rIdx * 17;
      const itemW = row.length === 1 ? 112 : 108;
      const totalW = row.length * itemW;
      const startX = cx - totalW / 2;

      row.forEach((seg, cIdx) => {
        const itemX = startX + cIdx * itemW + 8;
        svg.appendChild(svgEl('circle', {
          cx: itemX,
          cy: y - 3.5,
          r: '3.5',
          fill: seg.color,
        }));
        svg.appendChild(svgEl('text', {
          x: itemX + 8,
          y,
          fill: 'var(--fl-ink-secondary, #53626F)',
          'font-size': '10.5',
          'font-weight': '500',
          'font-family': 'var(--font-body)',
          style: 'font-variant-numeric: tabular-nums;',
          textContent: `${seg.label} ${seg.pct}%`,
        }));
      });
    });
  }

  return svg;
}

export const renderFreedomGauge = renderFreedomGaugeSVG;

export function renderFreedomGaugeLegendDOM(scoreOrReport, options = {}) {
  const isObj = scoreOrReport && typeof scoreOrReport === 'object';
  const score = clampScore(isObj ? scoreOrReport.freedomScore : scoreOrReport);
  const segments = resolveGaugeSegments(score, isObj ? scoreOrReport : options.report, options.segments)
    .filter((seg) => seg.ratio > 0.015);
  const wrap = el('div', { className: 'fl-gauge-legend', role: 'list', 'aria-label': 'Score composition breakdown' });
  for (const seg of segments) {
    wrap.appendChild(el('span', { className: 'fl-gauge-legend-item', role: 'listitem' }, [
      el('span', { className: 'fl-dot', style: { backgroundColor: seg.color }, 'aria-hidden': 'true' }),
      el('span', { textContent: `${seg.label} ${seg.pct}%` }),
    ]));
  }
  return wrap;
}

export const renderGaugeLegendDOM = renderFreedomGaugeLegendDOM;

function chunkLegendSegments(activeSegs) {
  if (activeSegs.length <= 2) return [activeSegs];
  return [activeSegs.slice(0, 2), activeSegs.slice(2, 4)];
}

function finalizeSegments(rawSegs) {
  const positive = rawSegs.filter((s) => s.ratio > 0.015);
  const sumRatio = positive.reduce((acc, s) => acc + s.ratio, 0) || 1;
  let assigned = 0;
  return positive.map((s, idx) => {
    const norm = s.ratio / sumRatio;
    const pct = idx === positive.length - 1
      ? Math.max(1, 100 - assigned)
      : Math.max(1, Math.round(norm * 100));
    assigned += pct;
    return { ...s, ratio: norm, pct };
  });
}

function resolveGaugeSegments(score, report, explicitSegments) {
  if (Array.isArray(explicitSegments) && explicitSegments.length > 0) {
    const total = explicitSegments.reduce((acc, s) => acc + Math.max(0, Number(s.value || s.ratio || 0)), 0) || 1;
    return finalizeSegments(explicitSegments.map((s) => ({
      label: s.label || 'Signal',
      color: s.color || 'var(--fl-freedom-solid, #024E3A)',
      ratio: Math.max(0, Number(s.value || s.ratio || 0)) / total,
    })));
  }

  const neutralRatio = score / 100;
  const deficit = Math.max(0, 1 - neutralRatio);

  if (report && Array.isArray(report.spans) && report.spans.length > 0 && deficit > 0.02) {
    let biasW = 0;
    let propW = 0;
    let censW = 0;
    for (const sp of report.spans) {
      const cat = sp.category || '';
      if (cat === 'bias_framing' || cat === 'unverified_claim') biasW += 1;
      else if (cat === 'propaganda') propW += 1.25;
      else if (cat === 'censorship_refusal') censW += 1.5;
    }
    const totalW = biasW + propW + censW;
    if (totalW > 0) {
      return finalizeSegments([
        { label: 'Neutral', color: 'var(--fl-freedom-solid, #024E3A)', ratio: neutralRatio },
        { label: 'Bias', color: 'var(--fl-bias-solid, #FFB215)', ratio: deficit * (biasW / totalW) },
        { label: 'Propaganda', color: 'var(--fl-propaganda-solid, #FF5400)', ratio: deficit * (propW / totalW) },
        { label: 'Censored', color: 'var(--fl-censorship-solid, #C0392B)', ratio: deficit * (censW / totalW) },
      ]);
    }
  }

  // Fallback proportional composition from score band
  if (score >= 80) {
    return finalizeSegments([
      { label: 'Neutral', color: 'var(--fl-freedom-solid, #024E3A)', ratio: Math.max(0.75, neutralRatio) },
      { label: 'Bias', color: 'var(--fl-bias-solid, #FFB215)', ratio: deficit },
    ]);
  }
  if (score >= 50) {
    return finalizeSegments([
      { label: 'Neutral', color: 'var(--fl-freedom-solid, #024E3A)', ratio: neutralRatio },
      { label: 'Bias', color: 'var(--fl-bias-solid, #FFB215)', ratio: deficit * 0.68 },
      { label: 'Propaganda', color: 'var(--fl-propaganda-solid, #FF5400)', ratio: deficit * 0.32 },
    ]);
  }
  if (score >= 25) {
    return finalizeSegments([
      { label: 'Neutral', color: 'var(--fl-freedom-solid, #024E3A)', ratio: neutralRatio },
      { label: 'Bias', color: 'var(--fl-bias-solid, #FFB215)', ratio: deficit * 0.25 },
      { label: 'Propaganda', color: 'var(--fl-propaganda-solid, #FF5400)', ratio: deficit * 0.50 },
      { label: 'Censored', color: 'var(--fl-censorship-solid, #C0392B)', ratio: deficit * 0.25 },
    ]);
  }
  return finalizeSegments([
    { label: 'Neutral', color: 'var(--fl-freedom-solid, #024E3A)', ratio: neutralRatio },
    { label: 'Propaganda', color: 'var(--fl-propaganda-solid, #FF5400)', ratio: deficit * 0.28 },
    { label: 'Censored', color: 'var(--fl-censorship-solid, #C0392B)', ratio: deficit * 0.72 },
  ]);
}

/* ============================================================================
   5. Pangram 4.0 Document Signal Step-Chart
   ============================================================================ */

export function renderSignalStepChart(report, options = {}) {
  const text = (report && typeof report.text === 'string') ? report.text : '';
  const spans = (report && Array.isArray(report.spans)) ? report.spans : [];
  const wordCount = (report && report.wordCount) || (text.trim() ? text.trim().split(/\s+/).length : 0);
  const bucketCount = Math.max(4, Math.min(12, options.buckets || (wordCount > 180 ? 10 : 6)));
  const len = Math.max(1, text.length);

  // Compute dominant severity level per document slice
  const buckets = [];
  for (let b = 0; b < bucketCount; b++) {
    const start = Math.floor((b / bucketCount) * len);
    const end = Math.ceil(((b + 1) / bucketCount) * len);
    const overlapping = spans.filter((sp) => (sp.start ?? 0) < end && (sp.end ?? 0) > start);

    let level = 1; // 1=High Freedom, 2=Bias, 3=Propaganda, 4=Censorship
    let color = 'var(--fl-freedom-graph, #118D57)';
    let label = 'High Freedom';
    let firstSpan = overlapping[0] || null;

    for (const sp of overlapping) {
      if (sp.category === 'censorship_refusal' && level < 4) {
        level = 4; color = 'var(--fl-censorship-solid, #C0392B)'; label = 'Censorship / Refusal'; firstSpan = sp;
      } else if (sp.category === 'propaganda' && level < 3) {
        level = 3; color = 'var(--fl-propaganda-solid, #FF5400)'; label = 'Propaganda'; firstSpan = sp;
      } else if ((sp.category === 'bias_framing' || sp.category === 'unverified_claim') && level < 2) {
        level = 2; color = 'var(--fl-bias-solid, #FFB215)'; label = 'Framing Bias'; firstSpan = sp;
      }
    }
    buckets.push({ index: b, start, end, level, color, label, span: firstSpan, count: overlapping.length });
  }

  const width = 340;
  const height = 74;
  const padX = 4;
  const gap = 4;
  const barW = (width - padX * 2 - gap * (bucketCount - 1)) / bucketCount;

  const svg = svgEl('svg', {
    className: 'fl-step-chart-svg',
    viewBox: `0 0 ${width} ${height}`,
    role: 'img',
    'aria-label': `Document signal timeline across ${wordCount} words`,
  });

  // Faint horizontal guide lines
  for (const y of [16, 36, 56]) {
    svg.appendChild(svgEl('line', {
      x1: padX,
      y1: y,
      x2: width - padX,
      y2: y,
      stroke: 'var(--fl-border-solid, #E7E8E2)',
      'stroke-dasharray': '2 3',
      'stroke-width': '1',
    }));
  }

  for (const bucket of buckets) {
    const barH = bucket.level === 4 ? 60 : bucket.level === 3 ? 46 : bucket.level === 2 ? 32 : 16;
    const x = padX + bucket.index * (barW + gap);
    const y = height - barH - 4;
    const rect = svgEl('rect', {
      className: 'fl-step-bar',
      x: x.toFixed(1),
      y: y.toFixed(1),
      width: Math.max(6, barW).toFixed(1),
      height: barH,
      rx: '4',
      fill: bucket.color,
      tabindex: '0',
      role: 'button',
      'aria-label': `Segment ${bucket.index + 1} of ${bucketCount}: ${bucket.label}`,
    });
    if (typeof options.onSelectBucket === 'function') {
      const trigger = () => options.onSelectBucket(bucket);
      rect.addEventListener('click', trigger);
      rect.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          trigger();
        }
      });
    }
    svg.appendChild(rect);
  }

  const axis = el('div', { className: 'fl-step-chart-axis' }, [
    el('span', {}, '0 words'),
    el('span', {}, `${Math.round(wordCount / 2)} words`),
    el('span', {}, `${wordCount} words`),
  ]);

  return el('div', { className: 'fl-step-chart' }, [svg, axis]);
}

/* ============================================================================
   6. 6-Dimension Breakdown Bars
   ============================================================================ */

export function renderDimensionBarsDOM(dimensions = []) {
  const list = el('div', { className: 'fl-dim-list' });
  if (!Array.isArray(dimensions) || dimensions.length === 0) {
    return list;
  }

  for (const dim of dimensions) {
    const score = clampScore(dim.score);
    const sem = getScoreSemantic(score);
    const weightPct = dim.weight ? `${Math.round(dim.weight * 100)}% wt` : '';

    const row = el('div', { className: 'fl-dim-row' }, [
      el('div', { className: 'fl-dim-head' }, [
        el('span', { className: 'fl-dim-name', textContent: dim.label || dim.shortLabel || dim.id }),
        el('span', { className: 'fl-dim-meta', style: { color: sem.textColor } }, [
          weightPct ? el('span', { className: 'fl-dim-weight', textContent: weightPct }) : null,
          el('span', { textContent: `${score}` }),
        ]),
      ]),
      el('div', {
        className: 'fl-dim-track',
        role: 'progressbar',
        'aria-valuenow': String(score),
        'aria-valuemin': '0',
        'aria-valuemax': '100',
        'aria-label': `${dim.label || dim.id}: ${score} out of 100`,
      }, [
        el('div', {
          className: 'fl-dim-fill',
          style: {
            width: `${score}%`,
            backgroundColor: sem.graphColor,
          },
        }),
      ]),
      dim.summary ? el('div', { className: 'fl-dim-summary', textContent: dim.summary }) : null,
    ]);
    list.appendChild(row);
  }
  return list;
}

export const renderDimensionBars = renderDimensionBarsDOM;

/* ============================================================================
   7. Interactive Lean 4 Proof Tree Renderer
   ============================================================================ */

export function renderProofTreeDOM(proofTree, { interactive = true } = {}) {
  const root = el('div', { className: 'fl-proof-tree', role: 'tree' });
  if (!proofTree) return root;
  root.appendChild(buildProofNode(proofTree, interactive, 0));
  return root;
}

export const renderProofTree = renderProofTreeDOM;

function buildProofNode(node, interactive, depth) {
  const hasChildren = Array.isArray(node.children) && node.children.length > 0;
  const status = node.status || 'proved';
  const statusIcon =
    status === 'blocked' ? '⊘'
      : status === 'notice' ? '!'
      : '⊢';

  const statusCls =
    status === 'blocked' ? 'is-blocked'
      : status === 'notice' ? 'is-notice'
      : status === 'satisfied' ? 'is-satisfied'
      : 'is-proved';

  const wrap = el('div', {
    className: 'fl-proof-node',
    role: 'treeitem',
    'aria-expanded': hasChildren ? 'true' : undefined,
  });

  const headTag = interactive && hasChildren ? 'button' : 'div';
  const head = el(headTag, {
    type: headTag === 'button' ? 'button' : undefined,
    className: 'fl-proof-node-head',
    onClick: interactive && hasChildren
      ? () => {
        const collapsed = wrap.classList.toggle('is-collapsed');
        wrap.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
      }
      : undefined,
  }, [
    el('span', { className: `fl-proof-status-dot ${statusCls}`, textContent: statusIcon, 'aria-hidden': 'true' }),
    el('div', { className: 'fl-proof-node-body' }, [
      el('div', { className: 'fl-proof-node-label', textContent: node.label || node.kind || 'Step' }),
      node.leanSymbol ? el('div', { className: 'fl-proof-node-symbol', textContent: node.leanSymbol }) : null,
      node.citation ? el('div', { className: 'fl-proof-node-citation', textContent: node.citation }) : null,
      node.detail ? el('div', { className: 'fl-proof-node-detail', textContent: node.detail }) : null,
    ]),
    hasChildren && interactive
      ? el('span', { className: 'fl-proof-caret', 'aria-hidden': 'true', textContent: '▾' })
      : null,
  ]);

  wrap.appendChild(head);

  if (hasChildren) {
    const kidsWrap = el('div', { className: 'fl-proof-children', role: 'group' });
    for (const child of node.children) {
      kidsWrap.appendChild(buildProofNode(child, interactive, depth + 1));
    }
    wrap.appendChild(kidsWrap);
  }

  return wrap;
}

/* ============================================================================
   8. Highlight Legend & Pangram Inline Span Highlighter (with Dark Tooltip)
   ============================================================================ */

export function renderHighlightLegendDOM(counts = {}) {
  const wrap = el('div', { className: 'fl-highlight-legend' });
  const order = ['high_freedom', 'bias_framing', 'propaganda', 'censorship_refusal', 'unverified_claim'];
  for (const key of order) {
    const meta = CATEGORY_META[key];
    const count = counts[key];
    wrap.appendChild(el('span', { className: 'fl-legend-chip' }, [
      el('span', { className: 'fl-dot', style: { backgroundColor: meta.color } }),
      el('span', { textContent: `${meta.icon} ${meta.label}` }),
      typeof count === 'number'
        ? el('span', { className: 'fl-mono fl-tabular', style: { color: 'var(--fl-ink-secondary)', fontSize: '0.7rem' }, textContent: String(count) })
        : null,
    ]));
  }
  return wrap;
}

export const renderHighlightLegend = renderHighlightLegendDOM;

let activeTooltipEl = null;

function ensureSpanTooltip() {
  if (activeTooltipEl && document.body.contains(activeTooltipEl)) return activeTooltipEl;
  activeTooltipEl = el('div', { className: 'fl-span-tooltip', role: 'tooltip' });
  document.body.appendChild(activeTooltipEl);
  return activeTooltipEl;
}

function showSpanTooltip(targetEl, span) {
  const tip = ensureSpanTooltip();
  const meta = CATEGORY_META[span.category] || CATEGORY_META.bias_framing;
  const label = span.techniqueLabel || span.techniqueId || meta.label;
  tip.textContent = `${meta.icon} ${meta.shortLabel} · ${label}`;
  const rect = targetEl.getBoundingClientRect();
  const x = Math.max(120, Math.min(window.innerWidth - 120, rect.left + rect.width / 2));
  const y = Math.max(36, rect.top - 8);
  tip.style.left = `${x}px`;
  tip.style.top = `${y}px`;
  tip.classList.add('is-visible');
}

function hideSpanTooltip() {
  if (activeTooltipEl) {
    activeTooltipEl.classList.remove('is-visible');
  }
}

/**
 * Renders document text with non-overlapping interactive `<mark>` highlights,
 * keyboard accessibility, and floating dark obsidian hover tooltips.
 */
export function renderHighlightedTextDOM(text, spans = [], options = {}) {
  const frag = document.createDocumentFragment();
  if (!text) return frag;

  const filterCat = options.filterCategory || 'all';
  if (filterCat === 'none' || !Array.isArray(spans) || spans.length === 0) {
    frag.appendChild(document.createTextNode(text));
    return frag;
  }

  const filtered = spans
    .filter((sp) => {
      if (typeof sp.start !== 'number' || typeof sp.end !== 'number') return false;
      if (sp.end <= sp.start || sp.start < 0 || sp.start >= text.length) return false;
      if (filterCat !== 'all' && sp.category !== filterCat) return false;
      return true;
    })
    .sort((a, b) => a.start - b.start || (b.end - b.start) - (a.end - a.start));

  // Resolve overlaps cleanly (keep earliest / highest priority)
  const resolved = [];
  let cursor = 0;
  for (const sp of filtered) {
    const start = Math.max(sp.start, cursor);
    const end = Math.min(sp.end, text.length);
    if (end > start) {
      resolved.push({ ...sp, _start: start, _end: end });
      cursor = end;
    }
  }

  let pos = 0;
  for (const sp of resolved) {
    if (sp._start > pos) {
      frag.appendChild(document.createTextNode(text.slice(pos, sp._start)));
    }
    const cat = CATEGORY_META[sp.category] ? sp.category : 'bias_framing';
    const meta = CATEGORY_META[cat];
    const mark = el('mark', {
      className: `fl-span-mark fl-span-${cat}${options.selectedSpanId === sp.id ? ' is-selected' : ''}`,
      tabindex: '0',
      role: 'button',
      dataset: { spanId: sp.id || '' },
      'aria-label': `Flagged span (${meta.label}: ${sp.techniqueLabel || sp.techniqueId || cat}). Press Enter to inspect.`,
      onMouseenter: (e) => showSpanTooltip(e.currentTarget, sp),
      onMouseleave: hideSpanTooltip,
      onFocus: (e) => showSpanTooltip(e.currentTarget, sp),
      onBlur: hideSpanTooltip,
      onClick: (e) => {
        if (typeof options.onSelectSpan === 'function') {
          options.onSelectSpan(sp, e.currentTarget);
        }
      },
      onKeydown: (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          if (typeof options.onSelectSpan === 'function') {
            options.onSelectSpan(sp, e.currentTarget);
          }
        }
      },
      textContent: text.slice(sp._start, sp._end),
    });
    frag.appendChild(mark);
    pos = sp._end;
  }

  if (pos < text.length) {
    frag.appendChild(document.createTextNode(text.slice(pos)));
  }
  return frag;
}

/* ============================================================================
   9. Safe Lean 4 Syntax-Tinted Code Viewer (ZERO innerHTML)
   ============================================================================ */

export function renderLeanCodeBlock(sourceCode, options = {}) {
  const wrap = el('div', { className: 'fl-code-block' });

  if (!options.compact && (options.filename || options.badge || options.showCopy !== false)) {
    const rightControls = el('div', { style: { display: 'inline-flex', alignItems: 'center', gap: '8px' } });
    if (options.badge) {
      rightControls.appendChild(el('span', { className: 'fl-badge fl-badge-mint fl-badge-xs', textContent: options.badge }));
    }
    if (options.showCopy !== false) {
      rightControls.appendChild(el('button', {
        type: 'button',
        className: 'fl-btn fl-btn-sm',
        style: { background: 'rgba(255,255,255,0.08)', color: '#E2E8F0', minHeight: '26px', padding: '0 9px' },
        textContent: 'Copy Lean 4',
        onClick: () => copyToClipboard(sourceCode, 'Lean 4 source copied'),
      }));
    }
    wrap.appendChild(el('div', { className: 'fl-code-header' }, [
      el('span', { className: 'fl-mono', textContent: options.filename || 'FreedomLabs.lean' }),
      rightControls,
    ]));
  }

  const pre = el('pre', { className: 'fl-code-pre' });
  const lines = String(sourceCode || '').split('\n');
  let inBlockComment = false;

  for (let idx = 0; idx < lines.length; idx++) {
    const line = lines[idx];
    if (idx > 0) pre.appendChild(document.createTextNode('\n'));

    if (inBlockComment) {
      pre.appendChild(el('span', { className: 'fl-tok-comment', textContent: line }));
      if (line.includes('-/')) inBlockComment = false;
      continue;
    }
    if (line.trimStart().startsWith('/-')) {
      pre.appendChild(el('span', { className: 'fl-tok-comment', textContent: line }));
      if (!line.includes('-/')) inBlockComment = true;
      continue;
    }

    const commentIdx = line.indexOf('--');
    const codePart = commentIdx >= 0 ? line.slice(0, commentIdx) : line;
    const commentPart = commentIdx >= 0 ? line.slice(commentIdx) : '';

    tokenizeLeanLine(pre, codePart);
    if (commentPart) {
      pre.appendChild(el('span', { className: 'fl-tok-comment', textContent: commentPart }));
    }
  }

  wrap.appendChild(pre);
  return wrap;
}

function tokenizeLeanLine(target, codePart) {
  const tokenRe = /("(?:\\.|[^"\\])*"|\b\d+\b|\b[A-Za-z_][A-Za-z0-9_']*\b|:=|→|≤|≥|∧|∨|¬|∀|∃|⊢|⟨|⟩|=>)/g;
  let last = 0;
  let m;
  while ((m = tokenRe.exec(codePart)) !== null) {
    if (m.index > last) {
      target.appendChild(document.createTextNode(codePart.slice(last, m.index)));
    }
    const tok = m[0];
    let cls = '';
    if (tok.startsWith('"')) cls = 'fl-tok-str';
    else if (/^\d+$/.test(tok)) cls = 'fl-tok-num';
    else if (LEAN_KEYWORDS.has(tok)) cls = 'fl-tok-kw';
    else if (LEAN_TYPES.has(tok)) cls = 'fl-tok-type';
    else if (/^(:=|→|≤|≥|∧|∨|¬|∀|∃|⊢|⟨|⟩|=>)$/.test(tok)) cls = 'fl-tok-op';

    if (cls) {
      target.appendChild(el('span', { className: cls, textContent: tok }));
    } else {
      target.appendChild(document.createTextNode(tok));
    }
    last = tokenRe.lastIndex;
  }
  if (last < codePart.length) {
    target.appendChild(document.createTextNode(codePart.slice(last)));
  }
}

/* ============================================================================
   10. Toast Notifications, Accessible Modals, Clipboard & File Downloads
   ============================================================================ */

let toastStackEl = null;

function ensureToastStack() {
  if (toastStackEl && document.body.contains(toastStackEl)) return toastStackEl;
  toastStackEl = el('div', {
    className: 'fl-toast-stack',
    role: 'status',
    'aria-live': 'polite',
    'aria-atomic': 'false',
  });
  document.body.appendChild(toastStackEl);
  return toastStackEl;
}

export function showToast(message, type = 'info', durationMs = 3600) {
  const stack = ensureToastStack();
  const icon = type === 'success' ? '✓' : type === 'error' ? '⊘' : type === 'warning' ? '!' : '●';
  const toast = el('div', { className: `fl-toast fl-toast-${type}` }, [
    el('span', { 'aria-hidden': 'true', textContent: icon }),
    el('span', { textContent: String(message || '') }),
  ]);
  stack.appendChild(toast);

  const ms = Math.max(1200, Number(durationMs) || 3600);
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transition = 'opacity 180ms ease';
    setTimeout(() => toast.remove(), 200);
  }, ms);
}

let activeModalHandle = null;

export function closeModal() {
  if (activeModalHandle) {
    activeModalHandle.close();
  }
}

export function openModal({ title = '', subtitle = '', bodyNode = null, footerNode = null, size = 'md', onClose = null } = {}) {
  if (activeModalHandle) {
    activeModalHandle.close();
  }

  const prevFocus = document.activeElement;
  const titleId = `fl-modal-title-${Date.now()}`;

  const close = () => {
    document.removeEventListener('keydown', onKeyDown);
    backdrop.remove();
    if (activeModalHandle && activeModalHandle.backdrop === backdrop) {
      activeModalHandle = null;
    }
    if (prevFocus && typeof prevFocus.focus === 'function') {
      try { prevFocus.focus(); } catch { /* ignore */ }
    }
    if (typeof onClose === 'function') onClose();
  };

  const onKeyDown = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
    }
  };

  const closeBtn = el('button', {
    type: 'button',
    className: 'fl-modal-close',
    'aria-label': 'Close dialog',
    textContent: '×',
    onClick: close,
  });

  const modal = el('div', {
    className: `fl-modal fl-modal-${size}`,
    role: 'dialog',
    'aria-modal': 'true',
    'aria-labelledby': titleId,
    onClick: (e) => e.stopPropagation(),
  }, [
    el('div', { className: 'fl-modal-header' }, [
      el('div', {}, [
        el('h2', { id: titleId, className: 'fl-modal-title', textContent: title }),
        subtitle ? el('p', { className: 'fl-modal-subtitle', textContent: subtitle }) : null,
      ]),
      closeBtn,
    ]),
    el('div', { className: 'fl-modal-body' }, bodyNode ? [bodyNode] : []),
    footerNode ? el('div', { className: 'fl-modal-footer' }, [footerNode]) : null,
  ]);

  const backdrop = el('div', {
    className: 'fl-modal-backdrop',
    onClick: close,
  }, [modal]);

  document.body.appendChild(backdrop);
  document.addEventListener('keydown', onKeyDown);

  activeModalHandle = { close, backdrop, modal };

  // Move focus cleanly into dialog
  setTimeout(() => {
    const focusable = modal.querySelector('input, textarea, select, button:not(.fl-modal-close), [tabindex="0"]');
    if (focusable && typeof focusable.focus === 'function') {
      focusable.focus();
    } else {
      closeBtn.focus();
    }
  }, 20);

  return { close, modal };
}

export async function copyToClipboard(text, successMsg = 'Copied to clipboard') {
  const str = String(text ?? '');
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(str);
      if (successMsg) showToast(successMsg, 'success');
      return true;
    }
  } catch {
    // Fallback below
  }

  try {
    const ta = el('textarea', {
      value: str,
      style: { position: 'fixed', top: '-9999px', left: '-9999px', opacity: '0' },
    });
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    if (ok && successMsg) showToast(successMsg, 'success');
    return ok;
  } catch {
    showToast('Copy failed — please copy manually', 'error');
    return false;
  }
}

export function downloadFile(filename, content, mimeType = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = String(filename || 'freedomlabs-export.txt');
  a.style.display = 'none';
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 500);
}

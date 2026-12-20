/**
 * Freedom AI — Keyboard-First Command Palette (`Cmd/Ctrl + K`).
 *
 * Fuzzy/substring search across Quick Actions, All Models (showing category
 * badge and cost label), and Saved Threads. Fully accessible (`role="dialog"`,
 * `aria-modal="true"`, roving `aria-activedescendant`) and strictly XSS-safe.
 */

function escHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatCategoryBadge(category) {
  switch (category) {
    case 'local':
      return { label: 'On-Device', cls: 'cmd-badge-local' };
    case 'free-cloud':
      return { label: 'Free Cloud', cls: 'cmd-badge-free' };
    case 'closed':
      return { label: 'Closed Frontier', cls: 'cmd-badge-closed' };
    case 'open-cloud':
      return { label: 'Open Cloud', cls: 'cmd-badge-open' };
    default:
      return { label: category ? String(category) : 'Model', cls: 'cmd-badge-default' };
  }
}

function scoreSubsequence(q, text) {
  let qi = 0;
  let firstIdx = -1;
  let lastIdx = -1;
  let streak = 0;
  let maxStreak = 0;
  let wordStarts = 0;
  let score = 0;

  for (let ti = 0; ti < text.length && qi < q.length; ti++) {
    if (text[ti] === q[qi]) {
      if (firstIdx === -1) firstIdx = ti;
      lastIdx = ti;
      const prev = ti > 0 ? text[ti - 1] : ' ';
      if (prev === ' ' || prev === '-' || prev === '/' || prev === '_') {
        wordStarts += 1;
        score += 4;
      }
      qi += 1;
      streak += 1;
      if (streak > maxStreak) maxStreak = streak;
      score += 2 + Math.min(streak, 4);
    } else {
      streak = 0;
    }
  }

  if (qi !== q.length) return 0;

  const span = lastIdx - firstIdx + 1;
  // Require tight grouping (or word-initial abbreviation) so scattered letters never match.
  const isCompact =
    q.length <= 2
      ? firstIdx === 0 && span <= 6
      : maxStreak >= 2
        ? span <= q.length * 2 + 2
        : wordStarts >= Math.min(q.length, 3) && span <= q.length * 6;

  return isCompact ? Math.min(36, score) : 0;
}

function scoreSingleTerm(term, primary, secondary) {
  if (primary) {
    if (primary === term) return 100;
    if (primary.startsWith(term)) return 90;
    const pIdx = primary.indexOf(term);
    if (pIdx >= 0) {
      const prev = pIdx > 0 ? primary[pIdx - 1] : ' ';
      const atBoundary = prev === ' ' || prev === '-' || prev === '/' || prev === '_';
      return atBoundary ? 80 - Math.min(pIdx, 20) * 0.2 : 68 - Math.min(pIdx, 30) * 0.2;
    }
  }

  // Secondary fields match ONLY exact substrings (never loose fuzzy subsequences).
  if (secondary) {
    const sIdx = secondary.indexOf(term);
    if (sIdx >= 0) {
      const prev = sIdx > 0 ? secondary[sIdx - 1] : ' ';
      const atBoundary = prev === ' ' || prev === '-' || prev === '/' || prev === '_';
      return atBoundary ? 50 - Math.min(sIdx, 20) * 0.1 : 40 - Math.min(sIdx, 30) * 0.1;
    }
  }

  // Fuzzy subsequence matching is restricted strictly to primary label/name.
  if (primary) {
    return scoreSubsequence(term, primary);
  }
  return 0;
}

function scoreField(query, rawPrimary, rawSecondary = '') {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return 1;
  const primary = String(rawPrimary || '').toLowerCase();
  const secondary = String(rawSecondary || '').toLowerCase();
  if (!primary && !secondary) return 0;

  const fullScore = scoreSingleTerm(q, primary, secondary);
  if (fullScore >= 60) return fullScore;

  const terms = q.split(/\s+/).filter(Boolean);
  if (terms.length > 1) {
    let total = 0;
    let allPrimary = true;
    for (const term of terms) {
      const ts = scoreSingleTerm(term, primary, secondary);
      if (ts === 0) return 0;
      if (ts < 55 && !primary.includes(term)) allPrimary = false;
      total += ts;
    }
    return Math.min(95, total / terms.length + (allPrimary ? 8 : 0));
  }

  return fullScore;
}

function formatRelativeDate(ts) {
  const num = Number(ts);
  if (!Number.isFinite(num) || num <= 0) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - num) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 604800) return `${Math.floor(diffSec / 86400)}d ago`;
  return new Date(num).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export class CommandPalette {
  /**
   * @param {object} [opts]
   * @param {() => Array} [opts.getModels]
   * @param {() => Array} [opts.getThreads]
   * @param {() => Array} [opts.getActions]
   * @param {(model: object) => void} [opts.onSelectModel]
   * @param {(thread: object) => void} [opts.onSelectThread]
   * @param {(action: object) => void} [opts.onRunAction]
   */
  constructor({
    getModels = () => [],
    getThreads = () => [],
    getActions = () => [],
    onSelectModel = () => {},
    onSelectThread = () => {},
    onRunAction = null,
  } = {}) {
    this.getModels = typeof getModels === 'function' ? getModels : () => [];
    this.getThreads = typeof getThreads === 'function' ? getThreads : () => [];
    this.getActions = typeof getActions === 'function' ? getActions : () => [];
    this.onSelectModel = typeof onSelectModel === 'function' ? onSelectModel : () => {};
    this.onSelectThread = typeof onSelectThread === 'function' ? onSelectThread : () => {};
    this.onRunAction = typeof onRunAction === 'function' ? onRunAction : null;

    this.overlay = null;
    this.input = null;
    this.resultsEl = null;
    this.items = [];
    this.activeIndex = 0;
    this.isOpen = false;
    this._mounted = false;
    this._prevFocus = null;

    this._onKeydown = this._handleKeydown.bind(this);
    this._onBackdropClick = this._handleBackdropClick.bind(this);
    this._onInput = this._handleInput.bind(this);
    this._onResultClick = this._handleResultClick.bind(this);
    this._onResultHover = this._handleResultHover.bind(this);
  }

  mount() {
    if (typeof document === 'undefined' || typeof window === 'undefined') {
      return null;
    }

    let existing = document.getElementById('command-palette');
    if (!existing) {
      existing = document.createElement('div');
      existing.id = 'command-palette';
      existing.className = 'cmd-palette-overlay modal-backdrop';
      existing.setAttribute('role', 'dialog');
      existing.setAttribute('aria-modal', 'true');
      existing.setAttribute('aria-label', 'Command Palette');
      existing.setAttribute('aria-hidden', 'true');
      existing.hidden = true;
      existing.innerHTML = `
        <div class="cmd-palette-card modal-card" role="document">
          <div class="cmd-palette-head">
            <span class="cmd-palette-search-icon" aria-hidden="true">⌕</span>
            <input
              id="cmd-palette-input"
              class="cmd-palette-input"
              type="text"
              autocomplete="off"
              spellcheck="false"
              placeholder="Jump to a model, saved thread, or action…"
              role="combobox"
              aria-expanded="true"
              aria-controls="cmd-palette-results"
              aria-autocomplete="list"
            />
            <kbd class="cmd-palette-kbd">Esc</kbd>
          </div>
          <div
            id="cmd-palette-results"
            class="cmd-palette-results"
            role="listbox"
            aria-label="Command palette results"
          ></div>
          <div class="cmd-palette-footer" aria-hidden="true">
            <span><kbd class="cmd-palette-kbd">↑↓</kbd> Navigate</span>
            <span><kbd class="cmd-palette-kbd">Enter</kbd> Select</span>
            <span><kbd class="cmd-palette-kbd">⌘K</kbd> / <kbd class="cmd-palette-kbd">Ctrl+K</kbd> Toggle</span>
          </div>
        </div>
      `;
      document.body.appendChild(existing);
    }

    this.overlay = existing;
    this.input = existing.querySelector('#cmd-palette-input');
    this.resultsEl = existing.querySelector('#cmd-palette-results');

    if (!this._mounted) {
      window.addEventListener('keydown', this._onKeydown);
      this.overlay.addEventListener('click', this._onBackdropClick);
      if (this.input) this.input.addEventListener('input', this._onInput);
      if (this.resultsEl) {
        this.resultsEl.addEventListener('click', this._onResultClick);
        this.resultsEl.addEventListener('mousemove', this._onResultHover);
      }
      this._mounted = true;
    }

    return this.overlay;
  }

  destroy() {
    if (typeof window !== 'undefined' && this._mounted) {
      window.removeEventListener('keydown', this._onKeydown);
    }
    if (this.overlay) {
      this.overlay.removeEventListener('click', this._onBackdropClick);
    }
    if (this.input) {
      this.input.removeEventListener('input', this._onInput);
    }
    if (this.resultsEl) {
      this.resultsEl.removeEventListener('click', this._onResultClick);
      this.resultsEl.removeEventListener('mousemove', this._onResultHover);
    }
    this._mounted = false;
  }

  open() {
    if (typeof document === 'undefined') return;
    if (!this.overlay) this.mount();
    if (!this.overlay) return;

    this._prevFocus = document.activeElement || null;
    this.isOpen = true;
    this.overlay.hidden = false;
    this.overlay.setAttribute('aria-hidden', 'false');

    if (this.input) {
      this.input.value = '';
    }
    this.renderResults('');

    if (this.input && typeof this.input.focus === 'function') {
      this.input.focus();
    }
  }

  close() {
    if (!this.overlay) return;
    this.isOpen = false;
    this.overlay.hidden = true;
    this.overlay.setAttribute('aria-hidden', 'true');

    if (
      this._prevFocus &&
      typeof this._prevFocus.focus === 'function' &&
      this._prevFocus.isConnected !== false
    ) {
      try {
        this._prevFocus.focus();
      } catch {
        // Ignore focus restoration errors.
      }
    }
    this._prevFocus = null;
  }

  toggle() {
    if (this.isOpen) this.close();
    else this.open();
  }

  _handleKeydown(event) {
    const key = String(event.key || '');
    const lower = key.toLowerCase();

    if ((event.metaKey || event.ctrlKey) && lower === 'k') {
      event.preventDefault();
      this.toggle();
      return;
    }

    if (!this.isOpen) return;

    if (key === 'Escape') {
      event.preventDefault();
      this.close();
      return;
    }

    if (key === 'ArrowDown') {
      event.preventDefault();
      this._moveActive(1);
      return;
    }

    if (key === 'ArrowUp') {
      event.preventDefault();
      this._moveActive(-1);
      return;
    }

    if (key === 'Enter') {
      event.preventDefault();
      this._activateIndex(this.activeIndex);
    }
  }

  _handleBackdropClick(event) {
    if (event.target === this.overlay) {
      this.close();
    }
  }

  _handleInput() {
    this.renderResults(this.input ? this.input.value : '');
  }

  _handleResultClick(event) {
    const btn = event.target?.closest?.('[data-cmd-idx]');
    if (!btn) return;
    const idx = Number(btn.getAttribute('data-cmd-idx'));
    if (Number.isInteger(idx) && idx >= 0 && idx < this.items.length) {
      this._activateIndex(idx);
    }
  }

  _handleResultHover(event) {
    const btn = event.target?.closest?.('[data-cmd-idx]');
    if (!btn) return;
    const idx = Number(btn.getAttribute('data-cmd-idx'));
    if (Number.isInteger(idx) && idx !== this.activeIndex && idx >= 0 && idx < this.items.length) {
      this.activeIndex = idx;
      this._syncActiveDom(false);
    }
  }

  _moveActive(delta) {
    if (!this.items.length) return;
    const len = this.items.length;
    this.activeIndex = (this.activeIndex + delta + len) % len;
    this._syncActiveDom(true);
  }

  _syncActiveDom(shouldScroll) {
    if (!this.resultsEl) return;
    const buttons = this.resultsEl.querySelectorAll('[data-cmd-idx]');
    buttons.forEach((btn) => {
      const idx = Number(btn.getAttribute('data-cmd-idx'));
      const active = idx === this.activeIndex;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
      if (active) {
        if (this.input) this.input.setAttribute('aria-activedescendant', btn.id);
        if (shouldScroll && typeof btn.scrollIntoView === 'function') {
          btn.scrollIntoView({ block: 'nearest' });
        }
      }
    });
    if (!buttons.length && this.input) {
      this.input.removeAttribute('aria-activedescendant');
    }
  }

  _activateIndex(idx) {
    const entry = this.items[idx];
    if (!entry) return;
    this.close();
    if (entry.kind === 'action') {
      if (this.onRunAction) {
        this.onRunAction(entry.raw);
      } else if (typeof entry.raw?.run === 'function') {
        entry.raw.run();
      }
    } else if (entry.kind === 'model') {
      this.onSelectModel(entry.raw);
    } else if (entry.kind === 'thread') {
      this.onSelectThread(entry.raw);
    }
  }

  _safeCall(fn) {
    try {
      const out = fn();
      return Array.isArray(out) ? out : [];
    } catch {
      return [];
    }
  }

  renderResults(query = '') {
    const q = String(query || '').trim();
    const rawActions = this._safeCall(this.getActions);
    const rawModels = this._safeCall(this.getModels);
    const rawThreads = this._safeCall(this.getThreads);

    const rankGroup = (list, kind, getPrimary, getSecondary) => {
      const scored = [];
      for (let i = 0; i < list.length; i++) {
        const raw = list[i];
        if (!raw) continue;
        const score = q ? scoreField(q, getPrimary(raw), getSecondary(raw)) : 1;
        if (score > 0) scored.push({ kind, raw, score, order: i });
      }
      if (q) {
        scored.sort((a, b) => b.score - a.score || a.order - b.order);
      }
      return scored;
    };

    const actionHits = rankGroup(
      rawActions,
      'action',
      (a) => a.label || a.title || '',
      (a) => `${a.description || a.subtitle || ''} ${a.keywords || ''}`
    ).slice(0, 12);

    const modelHits = rankGroup(
      rawModels,
      'model',
      (m) => m.name || m.id || '',
      (m) =>
        `${m.id || ''} ${m.category || ''} ${m.provider || ''} ${m.tagline || ''} ${m.costLabel || ''} ${m.region || ''}`
    ).slice(0, 40);

    const threadHits = rankGroup(
      rawThreads,
      'thread',
      (t) => t.title || 'Untitled',
      (t) => `${t.modelId || ''}`
    ).slice(0, 20);

    const sections = [
      { title: 'Quick Actions', group: actionHits, priority: 0 },
      { title: 'All Models', group: modelHits, priority: 1 },
      { title: 'Saved Threads', group: threadHits, priority: 2 },
    ].filter((s) => s.group.length > 0);

    if (q) {
      sections.sort(
        (a, b) =>
          (b.group[0]?.score || 0) - (a.group[0]?.score || 0) || a.priority - b.priority
      );
    }

    this.items = sections.flatMap((s) => s.group);
    this.activeIndex = 0;

    if (!this.resultsEl) {
      return this.items;
    }

    if (!this.items.length) {
      this.resultsEl.innerHTML = `
        <div class="cmd-palette-empty" role="status">
          No actions, models, or threads match <strong>${escHtml(q)}</strong>.
        </div>
      `;
      if (this.input) this.input.removeAttribute('aria-activedescendant');
      return this.items;
    }

    let cursor = 0;
    const renderSection = (title, group) => {
      if (!group.length) return '';
      const rows = group
        .map((entry) => {
          const idx = cursor++;
          const active = idx === this.activeIndex;
          const optionId = `cmd-opt-${idx}`;

          if (entry.kind === 'action') {
            const label = entry.raw.label || entry.raw.title || entry.raw.id || 'Action';
            const desc = entry.raw.description || entry.raw.subtitle || '';
            const shortcut = entry.raw.shortcut || '';
            return `
              <button
                type="button"
                id="${optionId}"
                class="cmd-palette-item ${active ? 'active' : ''}"
                role="option"
                aria-selected="${active ? 'true' : 'false'}"
                data-cmd-idx="${idx}"
              >
                <div class="cmd-item-main">
                  <span class="cmd-item-icon" aria-hidden="true">⌘</span>
                  <div class="cmd-item-text">
                    <span class="cmd-item-title">${escHtml(label)}</span>
                    ${desc ? `<span class="cmd-item-sub">${escHtml(desc)}</span>` : ''}
                  </div>
                </div>
                <div class="cmd-item-meta">
                  ${shortcut ? `<kbd class="cmd-palette-kbd">${escHtml(shortcut)}</kbd>` : '<span class="cmd-badge cmd-badge-action">Action</span>'}
                </div>
              </button>
            `;
          }

          if (entry.kind === 'model') {
            const m = entry.raw;
            const cat = formatCategoryBadge(m.category);
            const costLabel = m.costLabel || (m.inRatePerM === 0 && m.outRatePerM === 0 ? '$0.00' : '');
            const sub = m.tagline || m.region || m.provider || '';
            return `
              <button
                type="button"
                id="${optionId}"
                class="cmd-palette-item ${active ? 'active' : ''}"
                role="option"
                aria-selected="${active ? 'true' : 'false'}"
                data-cmd-idx="${idx}"
              >
                <div class="cmd-item-main">
                  <span class="cmd-item-icon" aria-hidden="true">◆</span>
                  <div class="cmd-item-text">
                    <span class="cmd-item-title">${escHtml(m.name || m.id)}</span>
                    ${sub ? `<span class="cmd-item-sub">${escHtml(sub)}</span>` : ''}
                  </div>
                </div>
                <div class="cmd-item-meta">
                  <span class="cmd-badge ${escHtml(cat.cls)}">${escHtml(cat.label)}</span>
                  ${costLabel ? `<span class="cmd-cost-pill">${escHtml(costLabel)}</span>` : ''}
                </div>
              </button>
            `;
          }

          const t = entry.raw;
          const msgCount = Array.isArray(t.messages) ? t.messages.length : 0;
          const when = formatRelativeDate(t.updatedAt || t.createdAt);
          return `
            <button
              type="button"
              id="${optionId}"
              class="cmd-palette-item ${active ? 'active' : ''}"
              role="option"
              aria-selected="${active ? 'true' : 'false'}"
              data-cmd-idx="${idx}"
            >
              <div class="cmd-item-main">
                <span class="cmd-item-icon" aria-hidden="true">▤</span>
                <div class="cmd-item-text">
                  <span class="cmd-item-title">${escHtml(t.title || 'Untitled conversation')}</span>
                  <span class="cmd-item-sub">${escHtml(`${msgCount} message${msgCount === 1 ? '' : 's'}${when ? ` · ${when}` : ''}`)}</span>
                </div>
              </div>
              <div class="cmd-item-meta">
                <span class="cmd-badge cmd-badge-thread">Thread</span>
              </div>
            </button>
          `;
        })
        .join('');

      return `
        <div class="cmd-palette-group" role="group" aria-label="${escHtml(title)}">
          <div class="cmd-palette-group-label">${escHtml(title)}</div>
          ${rows}
        </div>
      `;
    };

    this.resultsEl.innerHTML = sections
      .map((s) => renderSection(s.title, s.group))
      .join('');

    this._syncActiveDom(true);
    return this.items;
  }
}

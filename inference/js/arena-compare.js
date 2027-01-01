/**
 * Freedom AI — Side-by-Side Arena Compare & Local Win-Rate Leaderboard.
 *
 * Runs two selected models concurrently against the exact same prompt using
 * `Promise.allSettled` so one side failing (e.g., missing BYOK key or network
 * blip) never interrupts the other. Votes persist locally in `arena_stats_v1`.
 */

const STATS_KEY = 'arena_stats_v1';
const DEFAULT_MODEL_A = 'cloud-gpt-5';
const DEFAULT_MODEL_B = 'cloud-claude-sonnet-4';
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const VALID_CHOICES = new Set(['left', 'right', 'tie']);

function strictEscHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function nowMs() {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

function isSafeModelId(id) {
  return typeof id === 'string' && id.length > 0 && !FORBIDDEN_KEYS.has(id);
}

function isMissingKeyError(message) {
  return /api[\s_-]*key|missing[\s_-]*key|no[\s_-]*key|needs[\s_-]*key|connect[\s_-]*openrouter|unauthorized|\b401\b/i.test(
    String(message || '')
  );
}

function formatArenaCost(costMicros) {
  const micros = Number(costMicros);
  if (!Number.isFinite(micros) || micros <= 0) return 'Free ($0.00)';
  const usd = micros / 1_000_000;
  if (usd < 0.0001) return '<$0.0001';
  if (usd < 0.01) return `$${usd.toFixed(4)}`;
  return `$${usd.toFixed(3)}`;
}

function formatTtft(ttftMs) {
  const ms = Number(ttftMs);
  if (!Number.isFinite(ms) || ms < 0) return '—';
  if (ms >= 1000) return `${(ms / 1000).toFixed(2)}s`;
  return `${Math.round(ms)} ms`;
}

function formatTps(decodeTps) {
  const tps = Number(decodeTps);
  if (!Number.isFinite(tps) || tps <= 0) return '—';
  return `${tps.toFixed(1)} tok/s`;
}

function sanitizeVotes(raw) {
  const out = Object.create(null);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const key of Object.keys(raw)) {
    if (!isSafeModelId(key)) continue;
    const entry = raw[key];
    if (!entry || typeof entry !== 'object') continue;
    const wins = Math.max(0, Math.floor(Number(entry.wins) || 0));
    const losses = Math.max(0, Math.floor(Number(entry.losses) || 0));
    const ties = Math.max(0, Math.floor(Number(entry.ties) || 0));
    out[key] = { wins, losses, ties };
  }
  return out;
}

function toPlainVotes(votes) {
  const plain = {};
  for (const key of Object.keys(votes || {})) {
    if (!isSafeModelId(key)) continue;
    const v = votes[key];
    plain[key] = {
      wins: Math.max(0, Math.floor(Number(v?.wins) || 0)),
      losses: Math.max(0, Math.floor(Number(v?.losses) || 0)),
      ties: Math.max(0, Math.floor(Number(v?.ties) || 0)),
    };
  }
  return plain;
}

export class ArenaCompareManager {
  /**
   * @param {{ getKV?: Function, setKV?: Function } | null} store
   */
  constructor(store = null) {
    this.store = store || null;
    this.modelAId = DEFAULT_MODEL_A;
    this.modelBId = DEFAULT_MODEL_B;
    this.rounds = [];
    this.votes = Object.create(null);
    this.totalRounds = 0;
    this._roundSeq = 0;
    this._initialized = false;
  }

  /**
   * Loads persisted Arena stats (`arena_stats_v1`) from store if available.
   */
  async init() {
    this._initialized = true;
    if (!this.store || typeof this.store.getKV !== 'function') {
      return this.getStatsSnapshot();
    }
    try {
      const saved = await this.store.getKV(STATS_KEY, null);
      if (saved && typeof saved === 'object') {
        this.votes = sanitizeVotes(saved.votes);
        this.totalRounds = Math.max(0, Math.floor(Number(saved.totalRounds) || 0));
        if (isSafeModelId(saved.modelAId)) this.modelAId = saved.modelAId;
        if (isSafeModelId(saved.modelBId)) this.modelBId = saved.modelBId;
      }
    } catch {
      // Keep clean defaults when local storage is unavailable or corrupt.
    }
    return this.getStatsSnapshot();
  }

  getStatsSnapshot() {
    return {
      votes: toPlainVotes(this.votes),
      totalRounds: this.totalRounds,
      modelAId: this.modelAId,
      modelBId: this.modelBId,
    };
  }

  async _persist() {
    if (!this.store || typeof this.store.setKV !== 'function') return;
    try {
      await this.store.setKV(STATS_KEY, this.getStatsSnapshot());
    } catch {
      // Non-fatal persistence failure.
    }
  }

  async setModels(modelAId, modelBId) {
    if (isSafeModelId(modelAId)) this.modelAId = modelAId;
    if (isSafeModelId(modelBId)) this.modelBId = modelBId;
    await this._persist();
  }

  _ensureVoteBucket(modelId) {
    if (!isSafeModelId(modelId)) return null;
    if (!this.votes[modelId]) {
      this.votes[modelId] = { wins: 0, losses: 0, ties: 0 };
    }
    return this.votes[modelId];
  }

  _applyVoteDelta(modelAId, modelBId, choice, delta) {
    const a = this._ensureVoteBucket(modelAId);
    const b = this._ensureVoteBucket(modelBId);
    if (!a || !b) return;
    if (choice === 'left') {
      a.wins = Math.max(0, a.wins + delta);
      b.losses = Math.max(0, b.losses + delta);
    } else if (choice === 'right') {
      b.wins = Math.max(0, b.wins + delta);
      a.losses = Math.max(0, a.losses + delta);
    } else if (choice === 'tie') {
      a.ties = Math.max(0, a.ties + delta);
      b.ties = Math.max(0, b.ties + delta);
    }
  }

  /**
   * Executes both models concurrently with independent streaming updates.
   *
   * @param {object} opts
   * @param {string} opts.prompt
   * @param {object} opts.modelA
   * @param {object} opts.modelB
   * @param {(model: object, prompt: string, hooks: { onToken: Function, onMeta: Function }) => Promise<any>} opts.runSingleModel
   * @param {(round: object, manager: ArenaCompareManager) => void} [opts.onUpdate]
   */
  async runComparison({ prompt, modelA, modelB, runSingleModel, onUpdate }) {
    const cleanPrompt = String(prompt ?? '');
    if (modelA && isSafeModelId(modelA.id)) this.modelAId = modelA.id;
    if (modelB && isSafeModelId(modelB.id)) this.modelBId = modelB.id;

    this._roundSeq += 1;
    const makeSlot = (model) => ({
      modelId: model?.id || 'unknown',
      modelName: model?.name || model?.id || 'Model',
      text: '',
      ttftMs: null,
      decodeTps: null,
      costMicros: 0,
      status: 'streaming',
      error: null,
      needsKey: false,
    });

    const round = {
      id: `arena_${Date.now()}_${this._roundSeq}`,
      prompt: cleanPrompt,
      ts: Date.now(),
      a: makeSlot(modelA),
      b: makeSlot(modelB),
      vote: null,
    };

    this.rounds.push(round);
    this.totalRounds += 1;

    const emit = () => {
      if (typeof onUpdate === 'function') {
        onUpdate(round, this);
      }
    };

    emit();

    const executeSide = async (side, model) => {
      const slot = round[side];
      if (!model) {
        slot.status = 'error';
        slot.error = 'No model selected for this lane.';
        emit();
        return;
      }
      if (typeof runSingleModel !== 'function') {
        slot.status = 'error';
        slot.error = 'Comparison runner is not configured.';
        emit();
        return;
      }

      const startAt = nowMs();
      let gotFirstToken = false;

      const onToken = (chunk) => {
        if (chunk === null || chunk === undefined) return;
        const piece = String(chunk);
        if (!gotFirstToken && piece.length > 0) {
          gotFirstToken = true;
          if (slot.ttftMs === null) {
            slot.ttftMs = Math.max(0, Math.round(nowMs() - startAt));
          }
        }
        slot.text += piece;
        emit();
      };

      const onMeta = (meta) => {
        if (!meta || typeof meta !== 'object') return;
        if (Number.isFinite(Number(meta.ttftMs))) slot.ttftMs = Math.max(0, Number(meta.ttftMs));
        if (Number.isFinite(Number(meta.decodeTps))) slot.decodeTps = Math.max(0, Number(meta.decodeTps));
        if (Number.isFinite(Number(meta.costMicros))) slot.costMicros = Math.max(0, Number(meta.costMicros));
        if (typeof meta.fullText === 'string') slot.text = meta.fullText;
        else if (typeof meta.text === 'string' && !slot.text) slot.text = meta.text;
        if (meta.needsKey) slot.needsKey = true;
        if (meta.error) slot.error = String(meta.error);
        if (meta.status === 'streaming' || meta.status === 'done' || meta.status === 'error') {
          slot.status = meta.status;
        }
        emit();
      };

      try {
        const result = await runSingleModel(model, cleanPrompt, { onToken, onMeta, side });
        if (typeof result === 'string') {
          if (!slot.text) slot.text = result;
        } else if (result && typeof result === 'object') {
          if (typeof result.fullText === 'string') slot.text = result.fullText;
          else if (typeof result.text === 'string' && !slot.text) slot.text = result.text;
          if (Number.isFinite(Number(result.ttftMs))) slot.ttftMs = Math.max(0, Number(result.ttftMs));
          if (Number.isFinite(Number(result.decodeTps))) slot.decodeTps = Math.max(0, Number(result.decodeTps));
          if (Number.isFinite(Number(result.costMicros))) slot.costMicros = Math.max(0, Number(result.costMicros));
          if (result.needsKey) slot.needsKey = true;
          if (result.error) slot.error = String(result.error);
          if (result.status === 'error' || result.needsKey || result.error) {
            slot.status = 'error';
          }
        }

        if (slot.status === 'streaming') {
          slot.status = slot.needsKey || slot.error ? 'error' : 'done';
        }
        if (slot.needsKey && !slot.error) {
          slot.error = 'API key required. Switch to Free On-Device or Connect OpenRouter.';
        }
      } catch (err) {
        const errMsg = err && err.message ? String(err.message) : String(err || 'Generation failed.');
        slot.status = 'error';
        slot.error = errMsg;
        if (err?.needsKey || err?.code === 'NEEDS_KEY' || err?.code === 'MISSING_KEY' || isMissingKeyError(errMsg)) {
          slot.needsKey = true;
        }
      }

      emit();
    };

    await Promise.allSettled([executeSide('a', modelA), executeSide('b', modelB)]);
    await this._persist();
    emit();
    return round;
  }

  /**
   * Records or updates a vote (`'left' | 'right' | 'tie'`) without double-counting.
   */
  async recordVote(roundId, choice) {
    if (!VALID_CHOICES.has(choice)) return null;
    const round = this.rounds.find((r) => r.id === roundId);
    if (!round) return null;
    if (round.vote === choice) return round;

    if (round.vote && VALID_CHOICES.has(round.vote)) {
      this._applyVoteDelta(round.a.modelId, round.b.modelId, round.vote, -1);
    }

    round.vote = choice;
    this._applyVoteDelta(round.a.modelId, round.b.modelId, choice, 1);
    await this._persist();
    return round;
  }

  /**
   * Returns sorted leaderboard rows. Ties count as half a win in `winRatePct`.
   */
  getLeaderboard() {
    const rows = [];
    for (const modelId of Object.keys(this.votes)) {
      if (!isSafeModelId(modelId)) continue;
      const bucket = this.votes[modelId];
      const wins = Math.max(0, Math.floor(Number(bucket?.wins) || 0));
      const losses = Math.max(0, Math.floor(Number(bucket?.losses) || 0));
      const ties = Math.max(0, Math.floor(Number(bucket?.ties) || 0));
      const matches = wins + losses + ties;
      if (matches <= 0) continue;
      const winRatePct = Math.round(((wins + ties * 0.5) / matches) * 1000) / 10;
      rows.push({ modelId, wins, losses, ties, matches, winRatePct });
    }
    rows.sort((x, y) => {
      if (y.winRatePct !== x.winRatePct) return y.winRatePct - x.winRatePct;
      if (y.wins !== x.wins) return y.wins - x.wins;
      if (y.matches !== x.matches) return y.matches - x.matches;
      return x.modelId.localeCompare(y.modelId);
    });
    return rows;
  }

  /**
   * Renders escaped Heritage-styled HTML for side-by-side comparison rounds and leaderboard.
   */
  renderArenaHtml(escHtml, renderMarkdown) {
    // Always wrap attribute & text escaping so single/double quotes are escaped even if caller uses a minimal escaper.
    const esc = (v) => {
      const base = typeof escHtml === 'function' ? escHtml(v) : strictEscHtml(v);
      return String(base ?? '').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    };

    const renderBody = (text) => {
      if (typeof renderMarkdown === 'function') {
        return renderMarkdown(String(text || ''));
      }
      return esc(text || '').replace(/\n/g, '<br>');
    };

    const leaderboard = this.getLeaderboard();
    const leaderboardHtml = leaderboard.length
      ? `
        <section class="arena-leaderboard" aria-label="Local Arena Win-Rate Leaderboard">
          <div class="arena-leaderboard-head">
            <h3 class="arena-leaderboard-title">Local Win-Rate Leaderboard</h3>
            <span class="arena-leaderboard-meta">${esc(this.totalRounds)} round${this.totalRounds === 1 ? '' : 's'} · Saved privately on device</span>
          </div>
          <div class="arena-leaderboard-list">
            ${leaderboard
              .map(
                (row, idx) => `
                  <div class="arena-lb-row">
                    <span class="arena-lb-rank">#${idx + 1}</span>
                    <span class="arena-lb-model">${esc(row.modelId)}</span>
                    <span class="arena-lb-record">${row.wins}W–${row.losses}L–${row.ties}T</span>
                    <div class="arena-lb-bar-wrap" aria-hidden="true">
                      <div class="arena-lb-bar-fill" style="width:${Math.max(0, Math.min(100, row.winRatePct))}%"></div>
                    </div>
                    <span class="arena-lb-rate">${row.winRatePct.toFixed(1)}%</span>
                  </div>
                `
              )
              .join('')}
          </div>
        </section>
      `
      : `
        <section class="arena-leaderboard arena-leaderboard-empty" aria-label="Local Arena Win-Rate Leaderboard">
          <h3 class="arena-leaderboard-title">Local Win-Rate Leaderboard</h3>
          <p class="arena-leaderboard-hint">Vote on a comparison round below to build your personal, private model rankings.</p>
        </section>
      `;

    if (!this.rounds.length) {
      return `
        <div class="arena-shell">
          <div class="arena-empty-card">
            <span class="arena-eyebrow">Side-by-Side Comparison</span>
            <h2 class="arena-empty-title">Pit Two Models Against the Same Prompt</h2>
            <p class="arena-empty-desc">
              Both models stream at once so you can judge clarity, honesty, speed, and token cost directly.
              Vote left, tie, or right to keep your own local win-rate ledger.
            </p>
          </div>
          ${leaderboardHtml}
        </div>
      `;
    }

    const renderSide = (slot, side) => {
      const label = side === 'a' ? 'Lane A' : 'Lane B';
      const statusBadge =
        slot.status === 'streaming'
          ? '<span class="arena-status-pill is-streaming">Streaming…</span>'
          : slot.status === 'error'
            ? '<span class="arena-status-pill is-error">Unavailable</span>'
            : '<span class="arena-status-pill is-done">Done</span>';

      const keyGuidanceHtml = slot.needsKey
        ? `
          <div class="arena-key-notice" role="status">
            <p class="arena-key-text">
              <strong>Key needed for ${esc(slot.modelName)}.</strong>
              Switch to Free On-Device or Connect OpenRouter to compare live.
            </p>
            <div class="arena-key-actions">
              <button
                type="button"
                class="btn-primary btn-sm arena-connect-btn"
                data-arena-connect-key="true"
                data-arena-side="${side}"
                data-arena-model-id="${esc(slot.modelId)}"
              >Connect OpenRouter</button>
              <button
                type="button"
                class="btn-secondary btn-sm arena-local-btn"
                data-arena-switch-local="true"
                data-arena-side="${side}"
              >Use Free On-Device</button>
            </div>
          </div>
        `
        : '';

      const errorHtml =
        slot.error && !slot.needsKey
          ? `<div class="arena-error-box" role="alert">${esc(slot.error)}</div>`
          : '';

      const bodyHtml = slot.text
        ? `<div class="arena-output md-body">${renderBody(slot.text)}</div>`
        : slot.status === 'streaming'
          ? '<div class="arena-output arena-placeholder">Waiting for first token…</div>'
          : !slot.error && !slot.needsKey
            ? '<div class="arena-output arena-placeholder">No response text returned.</div>'
            : '';

      return `
        <article class="arena-side-card arena-side-${side} is-${esc(slot.status)}" data-arena-side="${side}">
          <header class="arena-side-head">
            <div class="arena-model-ident">
              <span class="arena-lane-tag">${label}</span>
              <span class="arena-model-pill">${esc(slot.modelName)}</span>
            </div>
            ${statusBadge}
          </header>
          <div class="arena-metrics" aria-label="Performance metrics">
            <span class="arena-metric-pill" title="Time to first token">TTFT <strong>${esc(formatTtft(slot.ttftMs))}</strong></span>
            <span class="arena-metric-pill" title="Generation throughput">Speed <strong>${esc(formatTps(slot.decodeTps))}</strong></span>
            <span class="arena-metric-pill arena-metric-cost" title="Estimated raw token cost">Cost <strong>${esc(formatArenaCost(slot.costMicros))}</strong></span>
          </div>
          <div class="arena-side-body">
            ${bodyHtml}
            ${keyGuidanceHtml}
            ${errorHtml}
          </div>
        </article>
      `;
    };

    const roundsHtml = this.rounds
      .slice()
      .reverse()
      .map((round) => {
        const vote = round.vote;
        const roundAttr = esc(round.id);
        return `
          <section class="arena-round-card" data-arena-round-id="${roundAttr}">
            <div class="arena-prompt-bar">
              <span class="arena-prompt-badge">Prompt</span>
              <div class="arena-prompt-text">${esc(round.prompt)}</div>
            </div>
            <div class="arena-columns">
              ${renderSide(round.a, 'a')}
              ${renderSide(round.b, 'b')}
            </div>
            <div class="arena-vote-bar" role="group" aria-label="Vote for best response">
              <button
                type="button"
                class="arena-vote-btn ${vote === 'left' ? 'active' : ''}"
                data-arena-vote-round="${roundAttr}"
                data-arena-vote-choice="left"
                aria-pressed="${vote === 'left' ? 'true' : 'false'}"
              >← Left Wins (${esc(round.a.modelName)})</button>
              <button
                type="button"
                class="arena-vote-btn arena-vote-tie ${vote === 'tie' ? 'active' : ''}"
                data-arena-vote-round="${roundAttr}"
                data-arena-vote-choice="tie"
                aria-pressed="${vote === 'tie' ? 'true' : 'false'}"
              >Tie</button>
              <button
                type="button"
                class="arena-vote-btn ${vote === 'right' ? 'active' : ''}"
                data-arena-vote-round="${roundAttr}"
                data-arena-vote-choice="right"
                aria-pressed="${vote === 'right' ? 'true' : 'false'}"
              >Right Wins (${esc(round.b.modelName)}) →</button>
            </div>
          </section>
        `;
      })
      .join('');

    return `
      <div class="arena-shell">
        ${leaderboardHtml}
        <div class="arena-rounds-list">
          ${roundsHtml}
        </div>
      </div>
    `;
  }
}

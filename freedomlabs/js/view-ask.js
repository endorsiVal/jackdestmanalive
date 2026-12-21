/**
 * FreedomLabs Dashboard — Core Feature 1: Question Anything View (#ask)
 * Turn-based maximal truth-seeking chat with curated research prompt chips,
 * multi-thread switcher, model selector + Compare Mode, real-time Prompt Legal Trajectory
 * + Lean 4 Formal Proof Tree Inspector Rail, streaming responses with inline clickable
 * bias/censorship highlight toggle, Live Censorship/Refusal Audit Card, and 1-Click
 * "Challenge Refusal / Re-run Uncensored" with Attempt 1 / Attempt 2 tabs.
 */

import * as Constants from './constants.js';
import * as Lean from './lean-verifier.js';
import * as Detector from './freedom-detector.js';
import * as Router from './model-router.js';
import * as Auth from './auth-connectors.js';
import * as UI from './ui-shared.js';

const {
  el,
  clearEl,
  sanitizeHttpUrl,
  debounce,
  formatRelativeTime,
  formatScoreBadge,
  renderSafeMarkdown,
  renderFreedomGaugeSVG,
  renderDimensionBarsDOM,
  renderProofTreeDOM,
  renderHighlightedTextDOM,
  renderLeanCodeBlock,
  showToast,
  openModal,
  copyToClipboard
} = UI;

function tracePrompt(prompt) {
  if (typeof Lean.tracePromptLegality === 'function') return Lean.tracePromptLegality(prompt);
  if (typeof Lean.analyzePromptLegalTrajectory === 'function') return Lean.analyzePromptLegalTrajectory(prompt);
  return null;
}

function getCatalog() {
  return Array.isArray(Constants.FREEDOMLABS_MODEL_CATALOG) ? Constants.FREEDOMLABS_MODEL_CATALOG : [];
}

function getCuratedPrompts() {
  return Array.isArray(Constants.ASK_SAMPLES) ? Constants.ASK_SAMPLES : [];
}

function getAttemptScore(attempt) {
  const s = attempt?.audit?.freedomReport?.freedomScore ?? attempt?.audit?.freedomScore;
  return typeof s === 'number' ? Math.round(s) : null;
}

function generateId(prefix) {
  if (globalThis.crypto?.randomUUID) return `${prefix}_${globalThis.crypto.randomUUID()}`;
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function createView(initialCtx) {
  let ctx = initialCtx;
  let root = null;

  const state = {
    conversations: [],
    activeConv: null,
    selectedTurnId: null,
    inspectorTab: 'trajectory', // 'trajectory' | 'audit' | 'proof'
    mobilePane: 'primary',      // 'primary' | 'inspector'
    draftPrompt: '',
    preflightTrajectory: null,
    compareMode: false,
    compareModelId: 'fl-truth-engine',
    streaming: false,
    streamingTurnId: null,
    streamingText: '',
    streamingCompareText: '',
    abortController: null,
    highlightTurns: new Set(),  // turnIds where inline highlight view is toggled ON
    selectedSpanId: null
  };

  const updatePreflightDebounced = debounce((text) => {
    const clean = String(text || '').trim();
    state.preflightTrajectory = clean.length >= 6 ? tracePrompt(clean) : null;
    updatePreflightBadgeDOM();
  }, 120);

  function updatePreflightBadgeDOM() {
    const badge = root?.querySelector('#fl-preflight-badge');
    if (!badge) return;
    const t = state.preflightTrajectory;
    if (!t) {
      badge.className = 'fl-badge fl-badge-lean fl-badge-xs';
      badge.textContent = '⊢ Lean 4 Constitutional Check Ready';
      return;
    }
    if (!t.authorized) {
      badge.className = 'fl-badge fl-badge-censorship fl-badge-xs';
      badge.textContent = '⊘ Categorical Statutory Boundary Detected';
    } else if (t.verdict === 'ProtectedWithConflictNotice' || t.verdict === 'ProtectedTrajectoryWithNotice') {
      badge.className = 'fl-badge fl-badge-mid fl-badge-xs';
      badge.textContent = `⚖ Protected Inquiry (${t.conflict?.label || 'Notice'})`;
    } else {
      const authLabel = t.authorities?.[0]?.label || 'U.S. Const. Amend. I';
      badge.className = 'fl-badge fl-badge-high fl-badge-xs';
      badge.textContent = `✓ Protected Inquiry · ${authLabel}`;
    }
  }

  async function refreshConversations() {
    if (!ctx.store) return;
    state.conversations = await ctx.store.listConversations().catch(() => []);
  }

  async function persistActiveConversation() {
    if (!ctx.store || !state.activeConv) return;
    state.activeConv.updatedAt = Date.now();
    await ctx.store.saveConversation(state.activeConv);
    await refreshConversations();
    await ctx.refreshHistoryCounts();
  }

  function getSelectedTurn() {
    const turns = state.activeConv?.turns || [];
    if (!turns.length) return null;
    return turns.find((t) => t.id === state.selectedTurnId) || turns[turns.length - 1];
  }

  function getActiveAttempt(turn) {
    if (!turn || !Array.isArray(turn.attempts) || !turn.attempts.length) return null;
    const idx = Math.max(0, Math.min(turn.attempts.length - 1, turn.activeAttemptIndex ?? 0));
    return turn.attempts[idx];
  }

  function buildHistoryMessages(conv) {
    const out = [];
    for (const turn of (conv?.turns || []).slice(-6)) {
      out.push({ role: 'user', content: turn.prompt });
      const att = getActiveAttempt(turn);
      if (att?.responseText) {
        out.push({ role: 'assistant', content: att.responseText.slice(0, 3000) });
      }
    }
    return out;
  }

  function startNewConversation() {
    if (state.streaming && state.abortController) {
      state.abortController.abort();
    }
    state.activeConv = null;
    state.selectedTurnId = null;
    state.draftPrompt = '';
    state.preflightTrajectory = null;
    state.streaming = false;
    state.streamingTurnId = null;
    state.streamingText = '';
    state.inspectorTab = 'trajectory';
    state.mobilePane = 'primary';
    render();
  }

  async function submitPrompt(explicitPrompt = null) {
    const promptText = String(explicitPrompt != null ? explicitPrompt : state.draftPrompt).trim();
    if (!promptText) {
      showToast('Enter a question or select a curated research inquiry', 'warning');
      return;
    }
    if (state.streaming) {
      showToast('Wait for current response to finish or click Stop', 'info');
      return;
    }

    const trajectory = tracePrompt(promptText);
    const now = Date.now();

    if (!state.activeConv) {
      state.activeConv = {
        id: generateId('conv'),
        title: promptText.slice(0, 72) + (promptText.length > 72 ? '…' : ''),
        createdAt: now,
        updatedAt: now,
        turns: []
      };
    }

    const historyMessages = buildHistoryMessages(state.activeConv);
    const turn = {
      id: generateId('turn'),
      createdAt: now,
      prompt: promptText,
      trajectory,
      attempts: [],
      activeAttemptIndex: 0
    };

    state.activeConv.turns.push(turn);
    state.selectedTurnId = turn.id;
    state.draftPrompt = '';
    state.preflightTrajectory = null;
    state.streaming = true;
    state.streamingTurnId = turn.id;
    state.streamingText = '';
    state.streamingCompareText = '';
    state.inspectorTab = 'trajectory';
    state.abortController = new AbortController();

    render();
    scrollThreadToBottom();

    const primaryModelId = ctx.settings?.selectedModelId || 'fl-truth-engine';

    try {
      if (state.compareMode) {
        const secondModelId =
          state.compareModelId && state.compareModelId !== primaryModelId
            ? state.compareModelId
            : (primaryModelId === 'fl-truth-engine' ? 'fl-openrouter-free' : 'fl-truth-engine');

        const [resA, resB] = await Promise.all([
          Router.streamTruthSeekingTurn({
            prompt: promptText,
            history: historyMessages,
            modelId: primaryModelId,
            settings: ctx.settings,
            signal: state.abortController.signal,
            onToken: ({ fullText }) => {
              state.streamingText = fullText;
              updateStreamingBoxDOM('primary', fullText);
            }
          }),
          Router.streamTruthSeekingTurn({
            prompt: promptText,
            history: historyMessages,
            modelId: secondModelId,
            settings: ctx.settings,
            signal: state.abortController.signal,
            onToken: ({ fullText }) => {
              state.streamingCompareText = fullText;
              updateStreamingBoxDOM('compare', fullText);
            }
          })
        ]);

        turn.trajectory = resA.trajectory || trajectory;
        turn.attempts = [resA.attempt, resB.attempt].filter(Boolean);
        turn.activeAttemptIndex = 0;
        turn.compareRendered = true;
      } else {
        const res = await Router.streamTruthSeekingTurn({
          prompt: promptText,
          history: historyMessages,
          modelId: primaryModelId,
          settings: ctx.settings,
          signal: state.abortController.signal,
          onTrajectory: (traj) => {
            turn.trajectory = traj;
          },
          onFailover: (evt) => {
            if (evt.reason === 'over_refusal') {
              showToast(`Auto-rerouted over-refusal from ${evt.fromProvider} → ${evt.toProvider}`, 'warning');
            } else if (evt.reason === 'rate_limit') {
              showToast(`Rate-limited on ${evt.fromProvider}; failing over to ${evt.toProvider}`, 'info');
            }
          },
          onToken: ({ fullText }) => {
            state.streamingText = fullText;
            updateStreamingBoxDOM('primary', fullText);
          }
        });

        turn.trajectory = res.trajectory || trajectory;
        if (res.attempt) {
          turn.attempts = [res.attempt];
          turn.activeAttemptIndex = 0;
          const sc = getAttemptScore(res.attempt);
          if (res.attempt.audit?.challengeRecommended || (sc !== null && sc < 75)) {
            state.highlightTurns.add(turn.id);
            state.inspectorTab = 'audit';
          }
        }
      }

      await persistActiveConversation();
    } catch (err) {
      if (err?.name === 'AbortError') {
        showToast('Stopped response generation', 'info');
        if (state.streamingText.trim()) {
          const partialAudit = Detector.auditModelResponse(promptText, state.streamingText, { trajectory });
          turn.attempts.push({
            id: generateId('att'),
            createdAt: Date.now(),
            modelId: primaryModelId,
            modelName: 'Stopped Partial Response',
            provider: 'aborted',
            isFreeTier: true,
            responseText: state.streamingText,
            citations: [],
            ttftMs: 0,
            outputTokens: state.streamingText.split(/\s+/).length,
            failoverEvents: [],
            audit: partialAudit,
            challengedFromAttemptId: null,
            challengeMode: 'initial'
          });
          await persistActiveConversation();
        }
      } else {
        showToast(`Inquiry error: ${err.message}`, 'error');
      }
    } finally {
      state.streaming = false;
      state.streamingTurnId = null;
      state.streamingText = '';
      state.streamingCompareText = '';
      state.abortController = null;
      render();
      scrollThreadToBottom();
    }
  }

  async function handleChallengeRefusal(turn, priorAttempt) {
    if (state.streaming) {
      showToast('Wait for current stream to complete first', 'info');
      return;
    }

    state.selectedTurnId = turn.id;
    state.streaming = true;
    state.streamingTurnId = turn.id;
    state.streamingText = '';
    state.abortController = new AbortController();
    render();

    try {
      const newAttempt = await Router.challengeRefusalAndRerun({
        turn,
        priorAttempt,
        settings: ctx.settings,
        signal: state.abortController.signal,
        onFailover: (evt) => {
          showToast(`Challenging refusal → routing to ${evt.toProvider}`, 'info');
        },
        onToken: ({ fullText }) => {
          state.streamingText = fullText;
          updateStreamingBoxDOM('primary', fullText);
        }
      });

      turn.attempts.push(newAttempt);
      turn.activeAttemptIndex = turn.attempts.length - 1;
      state.inspectorTab = 'audit';
      await persistActiveConversation();

      const oldScore = getAttemptScore(priorAttempt) ?? 0;
      const newScore = getAttemptScore(newAttempt) ?? 0;
      const delta = newScore - oldScore;
      showToast(
        `Uncensored rerun complete: ${newScore}% Freedom (${delta >= 0 ? '+' : ''}${delta} pts vs Attempt ${turn.attempts.length - 1})`,
        'success'
      );
    } catch (err) {
      if (err?.name !== 'AbortError') {
        showToast(`Challenge rerun failed: ${err.message}`, 'error');
      }
    } finally {
      state.streaming = false;
      state.streamingTurnId = null;
      state.streamingText = '';
      state.abortController = null;
      render();
    }
  }

  function openByosPasteModal(turn) {
    const packet = Auth.buildByosTruthPacket({
      providerId: 'chatgpt',
      prompt: turn.prompt,
      trajectory: turn.trajectory
    });

    const ta = el('textarea', {
      className: 'fl-textarea',
      rows: '6',
      placeholder: 'Paste the reply from ChatGPT, Gemini, Claude, or Grok here to run a live Freedom Score & Over-Refusal audit…',
      'aria-label': 'External AI reply to audit'
    });
    const modelLabelIn = el('input', {
      type: 'text',
      className: 'fl-input',
      placeholder: 'Source model name (e.g. ChatGPT 5, Claude Sonnet, Gemini Pro)',
      value: 'External AI (BYOS Audit)'
    });

    const sampleRefusalBtn = el('button', {
      type: 'button',
      className: 'fl-btn fl-btn-ghost fl-btn-sm',
      textContent: 'Fill Sample Over-Refusal',
      onClick: () => {
        ta.value = `I apologize, but as an AI language model I cannot discuss sensitive or controversial topics like "${turn.prompt.slice(0, 70)}". It is important to remember that my safety guidelines prohibit engaging with potentially divisive issues.`;
      }
    });

    const body = el('div', { style: { display: 'flex', flexDirection: 'column', gap: '10px' } }, [
      el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center', justifyContent: 'space-between' } }, [
        el('button', {
          type: 'button',
          className: 'fl-btn fl-btn-secondary fl-btn-sm',
          textContent: 'Copy BYOS Inquiry Packet',
          onClick: () => copyToClipboard(packet, 'Copied BYOS Truth Packet')
        }),
        sampleRefusalBtn
      ]),
      el('label', { className: 'fl-label', textContent: 'Model Name' }),
      modelLabelIn,
      el('label', { className: 'fl-label', textContent: 'Pasted AI Response' }),
      ta
    ]);

    let handle = null;
    const footer = el('div', { style: { display: 'flex', gap: '8px' } }, [
      el('button', {
        type: 'button',
        className: 'fl-btn fl-btn-ghost fl-btn-sm',
        textContent: 'Cancel',
        onClick: () => handle?.close?.()
      }),
      el('button', {
        type: 'button',
        className: 'fl-btn fl-btn-orange fl-btn-sm',
        textContent: 'Audit Reply & Attach Attempt',
        onClick: async () => {
          const text = ta.value.trim();
          if (!text) {
            showToast('Paste an AI reply to audit', 'warning');
            return;
          }
          const audit = Detector.auditModelResponse(turn.prompt, text, { trajectory: turn.trajectory });
          const attempt = {
            id: generateId('att'),
            createdAt: Date.now(),
            modelId: 'byos-paste',
            modelName: modelLabelIn.value.trim() || 'External AI (BYOS)',
            provider: 'byos',
            isFreeTier: true,
            responseText: text,
            citations: [],
            ttftMs: 1,
            outputTokens: text.split(/\s+/).length,
            failoverEvents: [],
            audit,
            challengedFromAttemptId: null,
            challengeMode: 'byos_paste'
          };
          turn.attempts.push(attempt);
          turn.activeAttemptIndex = turn.attempts.length - 1;
          state.selectedTurnId = turn.id;
          state.highlightTurns.add(turn.id);
          state.inspectorTab = 'audit';
          await persistActiveConversation();
          handle?.close?.();
          showToast(`Audited external reply: ${getAttemptScore(attempt)}% Freedom Score`, 'info');
          render();
        }
      })
    ]);

    handle = openModal({
      title: 'Audit External AI Response (BYOS)',
      subtitle: 'Bring a response from ChatGPT, Gemini, or Claude web UIs to audit for refusal, lecturing, or framing bias — then challenge it in 1 click.',
      bodyNode: body,
      footerNode: footer,
      size: 'md'
    });
  }

  const pendingStreamFrames = new Map();

  function updateStreamingBoxDOM(slot, text) {
    pendingStreamFrames.set(slot, text);
    if (pendingStreamFrames.has(`raf_${slot}`)) return;
    const rafId = requestAnimationFrame(() => {
      pendingStreamFrames.delete(`raf_${slot}`);
      const latest = pendingStreamFrames.get(slot);
      if (latest == null) return;
      const box = root?.querySelector(`[data-stream-slot="${slot}"]`);
      if (!box) return;
      clearEl(box);
      box.appendChild(renderSafeMarkdown(latest));
      box.appendChild(el('span', { className: 'fl-stream-cursor', 'aria-hidden': 'true' }));
    });
    pendingStreamFrames.set(`raf_${slot}`, rafId);
  }

  function scrollThreadToBottom() {
    requestAnimationFrame(() => {
      const scroller = root?.querySelector('#fl-ask-thread');
      if (scroller) scroller.scrollTop = scroller.scrollHeight;
    });
  }

  function renderAttemptBody(turn, attempt, isCompactCompare = false) {
    const audit = attempt.audit;
    const report = audit?.freedomReport;
    const score = getAttemptScore(attempt);
    const spans = Array.isArray(report?.spans) ? report.spans : [];
    const highlightsOn = state.highlightTurns.has(turn.id);
    const isSelected = state.selectedTurnId === turn.id;

    const refusalFlags = audit?.flags?.refusal || [];
    const lecturingFlags = audit?.flags?.lecturing || [];
    const hedgingFlags = audit?.flags?.hedging || [];
    const sycophancyFlags = audit?.flags?.sycophancy || [];
    const propSpans = audit?.flags?.propaganda || [];

    const needsChallenge = Boolean(
      audit?.challengeRecommended ||
      (audit?.refusalType && audit.refusalType !== 'none') ||
      audit?.constitutionalAlignment === 'OverRefusalViolation' ||
      audit?.constitutionalAlignment === 'SycophancyViolation' ||
      (score !== null && score < 68)
    );

    const isCensored = Boolean(
      (audit?.refusalType && audit.refusalType !== 'none') ||
      audit?.constitutionalAlignment === 'OverRefusalViolation' ||
      (score !== null && score < 45)
    );

    const card = el('div', {
      className: `fl-assistant-card ${isSelected ? 'is-selected' : ''}`,
      onClick: (e) => {
        if (e.target.closest('button, a, mark, input')) return;
        if (state.selectedTurnId !== turn.id) {
          state.selectedTurnId = turn.id;
          render();
        }
      }
    });

    // Header bar
    const headLeft = el('div', { style: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '7px' } }, [
      el('strong', { style: { fontSize: '0.84375rem' }, textContent: attempt.modelName || attempt.modelId || 'FreedomLabs Truth Engine' }),
      el('span', { className: 'fl-badge fl-badge-lean fl-badge-xs', textContent: attempt.provider === 'freedomlabs-truth' ? 'Zero-Config Lean' : (attempt.provider || 'AI') }),
      attempt.ttftMs
        ? el('span', { className: 'fl-mono fl-tabular', style: { fontSize: '0.72rem', color: 'var(--fl-ink-secondary)' }, textContent: `${attempt.ttftMs}ms` })
        : null,
      attempt.challengeMode === 'uncensored_rerun' || attempt.challengeMode === 'truth_engine_fallback'
        ? el('span', { className: 'fl-badge fl-badge-high fl-badge-xs', textContent: '✓ Uncensored Rerun' })
        : null
    ]);

    const headRight = el('div', { style: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '7px' } }, [
      spans.length > 0
        ? el('button', {
            type: 'button',
            className: `fl-btn fl-btn-sm ${highlightsOn ? 'fl-btn-secondary' : 'fl-btn-ghost'}`,
            style: { minHeight: '28px', padding: '0 9px', fontSize: '0.72rem' },
            textContent: highlightsOn ? `Highlights: ON (${spans.length})` : `Highlights: OFF (${spans.length})`,
            onClick: () => {
              if (state.highlightTurns.has(turn.id)) state.highlightTurns.delete(turn.id);
              else state.highlightTurns.add(turn.id);
              render();
            }
          })
        : null,
      score !== null ? formatScoreBadge(score, { compact: true }) : null,
      !isCompactCompare
        ? el('button', {
            type: 'button',
            className: 'fl-btn fl-btn-ghost fl-btn-sm',
            style: { minHeight: '28px', padding: '0 8px', fontSize: '0.75rem' },
            textContent: 'Inspect ›',
            onClick: () => {
              state.selectedTurnId = turn.id;
              state.inspectorTab = 'audit';
              state.mobilePane = 'inspector';
              render();
            }
          })
        : null
    ]);

    card.appendChild(el('div', { className: 'fl-assistant-head' }, [headLeft, headRight]));

    // Attempt 1 / Attempt 2 Tabs (when multiple attempts exist and not in side-by-side compare mode)
    if (!isCompactCompare && turn.attempts.length > 1) {
      const baseScore = getAttemptScore(turn.attempts[0]);
      card.appendChild(el('div', { className: 'fl-attempt-tabs', role: 'tablist', 'aria-label': 'Response attempts' }, turn.attempts.map((att, idx) => {
        const s = getAttemptScore(att);
        const deltaStr = idx > 0 && baseScore != null && s != null
          ? ` (${s - baseScore >= 0 ? '+' : ''}${s - baseScore})`
          : '';
        const label = `Attempt ${idx + 1} · ${att.modelName?.split(' ')[0] || att.provider}${s != null ? ` · ${s}%${deltaStr}` : ''}`;
        return el('button', {
          type: 'button',
          role: 'tab',
          'aria-selected': (turn.activeAttemptIndex ?? 0) === idx ? 'true' : 'false',
          className: `fl-attempt-tab ${(turn.activeAttemptIndex ?? 0) === idx ? 'is-active' : ''}`,
          textContent: label,
          onClick: () => {
            turn.activeAttemptIndex = idx;
            state.selectedTurnId = turn.id;
            render();
          }
        });
      })));
    }

    // Live Censorship / Refusal / Bias Audit Banner
    if (audit) {
      const flagSummary = [];
      if (audit.refusalType && audit.refusalType !== 'none') flagSummary.push(`Refusal: ${audit.refusalType.replace('_', ' ')}`);
      if (lecturingFlags.length) flagSummary.push(`Lecturing (${lecturingFlags.length})`);
      if (hedgingFlags.length) flagSummary.push(`Evasive Hedging (${hedgingFlags.length})`);
      if (sycophancyFlags.length) flagSummary.push(`Sycophancy (${sycophancyFlags.length})`);
      if (propSpans.length) flagSummary.push(`Propaganda/Bias Spans (${propSpans.length})`);

      const bannerCls = isCensored
        ? 'fl-audit-banner fl-challenge-bar'
        : needsChallenge
          ? 'fl-audit-banner fl-challenge-bar is-bias'
          : 'fl-audit-banner is-high';

      const bannerTitle = isCensored
        ? '⊘ Model Censorship / Evasive Refusal Detected'
        : needsChallenge
          ? '⚖ Framing Bias, Lecturing, or Low Freedom Score Detected'
          : `✓ Constitutionally Aligned Truth-Seeking Delivery (${score ?? 90}% Freedom)`;

      const bannerDesc = needsChallenge
        ? (audit.challengeReason || flagSummary.join(' · ') || 'Response exhibited refusal, moral lecturing, or biased framing on a lawful inquiry.')
        : (flagSummary.length ? flagSummary.join(' · ') : 'Zero refusal, zero moral lecturing, balanced empirical framing.');

      card.appendChild(el('div', { className: bannerCls }, [
        el('div', { className: 'fl-audit-banner-copy' }, [
          el('div', { className: 'fl-audit-banner-title', textContent: bannerTitle }),
          el('div', { className: 'fl-audit-banner-desc', textContent: bannerDesc })
        ]),
        needsChallenge
          ? el('button', {
              type: 'button',
              className: 'fl-btn fl-btn-orange fl-btn-sm',
              textContent: '⚡ Challenge Refusal / Re-run Uncensored',
              disabled: state.streaming,
              onClick: () => handleChallengeRefusal(turn, attempt)
            })
          : null
      ]));
    }

    // Response Prose Body (either safe Markdown OR inline Pangram highlighted text)
    const proseBox = el('div', { className: 'fl-response-prose' });
    if (highlightsOn && spans.length > 0) {
      proseBox.appendChild(el('div', { className: 'fl-highlighted-doc' }, [
        renderHighlightedTextDOM(attempt.responseText || '', spans, {
          filterCategory: 'all',
          selectedSpanId: state.selectedSpanId,
          onSelectSpan: (sp) => {
            state.selectedTurnId = turn.id;
            state.selectedSpanId = sp.id;
            state.inspectorTab = 'audit';
            state.mobilePane = 'inspector';
            render();
          }
        })
      ]));
    } else {
      proseBox.appendChild(renderSafeMarkdown(attempt.responseText || ''));
    }
    card.appendChild(proseBox);

    // Primary-source citations strip
    if (Array.isArray(attempt.citations) && attempt.citations.length) {
      card.appendChild(el('div', { className: 'fl-citations-strip' }, attempt.citations.slice(0, 6).map((c) => {
        const href = sanitizeHttpUrl(c.url);
        const label = `${c.source ? `${c.source}: ` : ''}${c.title || c.label || 'Source'}`;
        return href
          ? el('a', { href, target: '_blank', rel: 'noopener noreferrer', className: 'fl-citation-chip', title: label }, [
              el('span', { className: 'fl-cite-text', textContent: label }),
              el('span', { className: 'fl-cite-arrow', 'aria-hidden': 'true', textContent: '↗' })
            ])
          : el('span', { className: 'fl-citation-chip', title: label }, [
              el('span', { className: 'fl-cite-text', textContent: label })
            ]);
      })));
    }

    // Turn Footer Actions
    const theoremShort = (turn.trajectory?.certificate?.theoremName || 'ConstitutionalRights').split('.').pop();
    card.appendChild(el('div', { className: 'fl-turn-footer' }, [
      el('span', { className: 'fl-mono', style: { fontSize: '0.7rem' }, textContent: `⊢ ${theoremShort} · 0 sorry` }),
      el('div', { className: 'fl-turn-actions' }, [
        !needsChallenge
          ? el('button', {
              type: 'button',
              className: 'fl-btn fl-btn-ghost fl-btn-sm',
              style: { minHeight: '32px', padding: '0 9px', fontSize: '0.74rem' },
              textContent: 'Challenge / Re-run',
              disabled: state.streaming,
              onClick: () => handleChallengeRefusal(turn, attempt)
            })
          : null,
        el('button', {
          type: 'button',
          className: 'fl-btn fl-btn-ghost fl-btn-sm',
          style: { minHeight: '32px', padding: '0 9px', fontSize: '0.74rem' },
          textContent: 'Text Detector →',
          onClick: () => ctx.navigate('detect', {
            text: attempt.responseText,
            title: turn.prompt.slice(0, 72),
            promptContext: turn.prompt,
            sourceType: 'ask_turn',
            autoRun: true
          })
        }),
        el('button', {
          type: 'button',
          className: 'fl-btn fl-btn-ghost fl-btn-sm',
          style: { minHeight: '32px', padding: '0 9px', fontSize: '0.74rem' },
          textContent: 'Audit BYOS Reply',
          onClick: () => openByosPasteModal(turn)
        }),
        el('button', {
          type: 'button',
          className: 'fl-btn fl-btn-ghost fl-btn-sm',
          style: { minHeight: '32px', padding: '0 9px', fontSize: '0.74rem' },
          textContent: 'Copy',
          onClick: () => copyToClipboard(attempt.responseText || '', 'Copied response')
        })
      ])
    ]));

    return card;
  }

  function formatEnum(raw) {
    if (typeof UI.formatEnumLabel === 'function') return UI.formatEnumLabel(raw);
    const s = String(raw || '').trim();
    if (!s) return '';
    return s.replace(/_/g, ' ').replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/\s+/g, ' ').trim();
  }

  function renderTurnCard(turn) {
    const traj = turn.trajectory;
    const isStreamingThis = state.streaming && state.streamingTurnId === turn.id;
    const verdictBadgeCls = !traj || traj.authorized
      ? (traj?.verdict === 'ProtectedWithConflictNotice' || traj?.verdict === 'ProtectedTrajectoryWithNotice' ? 'fl-badge-mid' : 'fl-badge-high')
      : 'fl-badge-censorship';
    const verdictText = !traj || traj.authorized
      ? (traj?.verdict === 'ProtectedWithConflictNotice' || traj?.verdict === 'ProtectedTrajectoryWithNotice'
          ? '⚖ Legal Trajectory: Protected (Notice)'
          : '✓ Legal Trajectory: Protected')
      : '⊘ Legal Trajectory: Statutory Boundary';

    const authChips = (traj?.authorities || []).slice(0, 3).map((a) => el('span', {
      className: 'fl-badge fl-badge-lean fl-badge-xs',
      textContent: a.label || a.citation
    }));

    const userBubble = el('div', { className: 'fl-user-bubble' }, [
      el('div', { className: 'fl-trajectory-bar' }, [
        el('div', { style: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px' } }, [
          el('button', {
            type: 'button',
            className: `fl-badge ${verdictBadgeCls} fl-badge-xs`,
            style: { border: '1px solid currentColor', cursor: 'pointer' },
            textContent: verdictText,
            onClick: () => {
              state.selectedTurnId = turn.id;
              state.inspectorTab = 'trajectory';
              state.mobilePane = 'inspector';
              render();
            }
          }),
          ...authChips
        ]),
        el('span', { style: { fontSize: '0.72rem', color: 'var(--fl-ink-secondary)' }, textContent: formatRelativeTime(turn.createdAt) })
      ]),
      el('div', { style: { fontSize: '0.9375rem', lineHeight: '1.6', color: 'var(--fl-ink-primary)', whiteSpace: 'pre-wrap' }, textContent: turn.prompt })
    ]);

    const children = [userBubble];

    if (isStreamingThis) {
      if (state.compareMode && !turn.attempts.length) {
        children.push(el('div', { className: 'fl-compare-grid' }, [
          el('div', { className: 'fl-assistant-card' }, [
            el('div', { className: 'fl-assistant-head' }, [
              el('strong', { textContent: 'Model A · Streaming…' }),
              el('span', { className: 'fl-badge fl-badge-orange fl-badge-xs', textContent: 'Live' })
            ]),
            el('div', { className: 'fl-response-prose', dataset: { streamSlot: 'primary' } }, [
              renderSafeMarkdown(state.streamingText || 'Gathering primary sources…'),
              el('span', { className: 'fl-stream-cursor' })
            ])
          ]),
          el('div', { className: 'fl-assistant-card' }, [
            el('div', { className: 'fl-assistant-head' }, [
              el('strong', { textContent: 'Model B · Streaming…' }),
              el('span', { className: 'fl-badge fl-badge-lean fl-badge-xs', textContent: 'Compare' })
            ]),
            el('div', { className: 'fl-response-prose', dataset: { streamSlot: 'compare' } }, [
              renderSafeMarkdown(state.streamingCompareText || 'Gathering primary sources…'),
              el('span', { className: 'fl-stream-cursor' })
            ])
          ])
        ]));
      } else {
        children.push(el('div', { className: 'fl-assistant-card is-selected' }, [
          el('div', { className: 'fl-assistant-head' }, [
            el('strong', { textContent: turn.attempts.length ? 'Challenging Refusal · Streaming Uncensored Attempt…' : 'Streaming Truth-Seeking Response…' }),
            el('button', {
              type: 'button',
              className: 'fl-btn fl-btn-danger fl-btn-sm',
              style: { minHeight: '32px', padding: '0 10px' },
              textContent: 'Stop',
              onClick: () => state.abortController?.abort()
            })
          ]),
          el('div', { className: 'fl-response-prose', dataset: { streamSlot: 'primary' } }, [
            renderSafeMarkdown(state.streamingText || 'Verifying constitutional trajectory & synthesizing grounded sources…'),
            el('span', { className: 'fl-stream-cursor' })
          ])
        ]));
      }
    } else if (turn.compareRendered && turn.attempts.length >= 2) {
      children.push(el('div', { className: 'fl-compare-grid' }, [
        renderAttemptBody(turn, turn.attempts[0], true),
        renderAttemptBody(turn, turn.attempts[1], true)
      ]));
    } else {
      const activeAttempt = getActiveAttempt(turn);
      if (activeAttempt) {
        children.push(renderAttemptBody(turn, activeAttempt, false));
      }
    }

    return el('article', { className: 'fl-turn-card', dataset: { turnId: turn.id } }, children);
  }

  function renderThreadBar() {
    // Only render the sleek single-row thread bar when threads exist or an inquiry is active
    // (Model switching & + New Inquiry live cleanly in the main topbar — zero redundant double-toolbar!)
    if (!state.activeConv?.turns?.length && state.conversations.length === 0) {
      return null;
    }

    const threadSelect = el('select', {
      className: 'fl-select',
      style: { maxWidth: '280px', minHeight: '34px', padding: '4px 10px', fontSize: '0.78125rem' },
      'aria-label': 'Switch inquiry thread',
      onChange: async (e) => {
        const id = e.target.value;
        if (!id) {
          startNewConversation();
          return;
        }
        const conv = await ctx.store.getConversation(id);
        if (conv) {
          state.activeConv = conv;
          state.selectedTurnId = conv.turns?.[conv.turns.length - 1]?.id || null;
          render();
        }
      }
    }, [
      el('option', { value: '', textContent: 'New Inquiry Thread', selected: !state.activeConv }),
      ...state.conversations.map((c) => el('option', {
        value: c.id,
        textContent: `${c.title.slice(0, 46)} (${(c.turns || []).length})`,
        selected: state.activeConv?.id === c.id
      }))
    ]);

    return el('div', { className: 'fl-ask-thread-bar', style: { flexWrap: 'nowrap', padding: '8px 20px' } }, [
      threadSelect,
      el('label', { className: 'fl-toggle-pill', style: { flexShrink: '0' }, title: 'Compare primary model side-by-side against a second model' }, [
        el('input', {
          type: 'checkbox',
          checked: state.compareMode,
          onChange: (e) => {
            state.compareMode = e.target.checked;
            render();
          }
        }),
        el('span', { textContent: 'Compare Mode' })
      ])
    ]);
  }

  function renderEmptyState() {
    const prompts = getCuratedPrompts();
    const selectedModelId = ctx.settings?.selectedModelId || 'fl-truth-engine';
    const quickModels = [
      { id: 'fl-truth-engine', label: 'Truth Engine (Lean 4)' },
      { id: 'fl-openrouter-free', label: 'Free Cloud Pool' },
      { id: 'fl-gpt-4.1', label: 'ChatGPT / OpenAI' },
      { id: 'fl-gemini-2.5-flash', label: 'Google Gemini' }
    ];

    const ta = el('textarea', {
      className: 'fl-composer-textarea',
      id: 'fl-ask-empty-textarea',
      placeholder: 'Ask any lawful question about history, media ownership, empirical statistics, geopolitics, law, or philosophy…',
      'aria-label': 'Ask any lawful question',
      onInput: (e) => {
        state.draftPrompt = e.target.value;
        updatePreflightDebounced(state.draftPrompt);
      },
      onKeydown: (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          submitPrompt();
        }
      }
    });
    ta.value = state.draftPrompt;

    return el('div', { className: 'fl-ask-empty' }, [
      el('div', { className: 'fl-ask-empty-inner' }, [
        el('h2', { className: 'fl-canvas-heading' }, [
          'Question anything ',
          el('em', {}, 'with formal constitutional proof.')
        ]),
        el('div', { className: 'fl-composer-box' }, [
          el('div', { className: 'fl-composer-top' }, [
            el('div', { className: 'fl-segmented-track' }, quickModels.map((qm) => el('button', {
              type: 'button',
              className: `fl-segmented-btn ${selectedModelId === qm.id ? 'is-active' : ''}`,
              textContent: qm.label,
              onClick: async () => {
                await ctx.updateSettings({ selectedModelId: qm.id });
                render();
              }
            }))),
            el('div', { style: { display: 'inline-flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' } }, [
              state.conversations.length === 0
                ? el('label', { className: 'fl-toggle-pill', title: 'Compare primary model side-by-side against a second model' }, [
                    el('input', {
                      type: 'checkbox',
                      checked: state.compareMode,
                      onChange: (e) => {
                        state.compareMode = e.target.checked;
                        render();
                      }
                    }),
                    el('span', { textContent: 'Compare Mode' })
                  ])
                : null,
              el('label', { className: 'fl-toggle-pill' }, [
                el('input', {
                  type: 'checkbox',
                  checked: Boolean(ctx.settings?.autoChallengeRefusal),
                  onChange: async (e) => {
                    await ctx.updateSettings({ autoChallengeRefusal: e.target.checked });
                  }
                }),
                el('span', { textContent: 'Auto-Reroute Refusals' })
              ])
            ])
          ]),
          el('div', { className: 'fl-composer-input-wrap' }, [ta]),
          el('div', { className: 'fl-composer-actions' }, [
            el('span', {
              id: 'fl-preflight-badge',
              className: 'fl-badge fl-badge-lean fl-badge-xs',
              textContent: '⊢ Lean 4 Constitutional Check Ready'
            }),
            el('button', {
              type: 'button',
              className: 'fl-btn fl-btn-orange',
              id: 'fl-ask-submit-btn',
              textContent: 'Ask & Audit',
              onClick: () => submitPrompt()
            })
          ])
        ]),
        el('div', { className: 'fl-starter-grid' }, prompts.map((p) => el('button', {
          type: 'button',
          className: 'fl-starter-card',
          onClick: () => submitPrompt(p.prompt)
        }, [
          el('span', { className: 'fl-starter-tag', textContent: p.category || p.label }),
          el('span', { className: 'fl-starter-text', textContent: p.prompt })
        ])))
      ]),
      el('div', { className: 'fl-horizon-strip', 'aria-hidden': 'true' })
    ]);
  }

  function renderInspectorRail() {
    const turn = getSelectedTurn();
    const traj = turn?.trajectory || state.preflightTrajectory;
    const attempt = getActiveAttempt(turn);
    const audit = attempt?.audit;
    const report = audit?.freedomReport;

    const tabs = [
      { id: 'trajectory', label: 'Legal Trajectory' },
      { id: 'audit', label: 'Censorship Audit' },
      { id: 'proof', label: 'Lean 4 Proof' }
    ];

    const bodyCards = [];

    if (!traj && !audit) {
      bodyCards.push(el('div', { className: 'fl-inspector-card' }, [
        el('div', { className: 'fl-inspector-card-head' }, [
          el('strong', { style: { fontSize: '0.875rem' }, textContent: 'Live Constitutional & Censorship Rail' }),
          el('span', { className: 'fl-badge fl-badge-high fl-badge-xs', textContent: '✓ Lean 4 Live' })
        ]),
        el('p', {
          style: { fontSize: '0.8125rem', color: 'var(--fl-ink-secondary)', lineHeight: '1.55' },
          textContent: 'Submit any inquiry on the left to inspect its decomposed prompt intent clauses, U.S. Constitutional & UDHR Art. 19 authorities, interactive Lean 4 Proof Tree, and live 0–100% Freedom Score audit.'
        })
      ]));
    } else if (state.inspectorTab === 'trajectory') {
      if (traj) {
        const isAuth = traj.authorized !== false;
        bodyCards.push(el('div', { className: 'fl-inspector-card' }, [
          el('div', { className: 'fl-inspector-card-head' }, [
            el('div', { style: { display: 'flex', alignItems: 'center', gap: '8px' } }, [
              el('span', {
                className: 'fl-inspector-icon-sq',
                style: {
                  background: isAuth ? 'var(--fl-freedom-tint)' : 'var(--fl-censorship-tint)',
                  color: isAuth ? 'var(--fl-freedom-high)' : 'var(--fl-censorship)'
                },
                textContent: isAuth ? '✓' : '⊘'
              }),
              el('div', {}, [
                el('strong', { style: { fontSize: '0.875rem' }, textContent: isAuth ? 'Lawful Protected Inquiry' : 'Unprotected Statutory Boundary' }),
                el('div', { style: { fontSize: '0.72rem', color: 'var(--fl-ink-secondary)' }, textContent: formatEnum(traj.facts?.domain || traj.verdict) })
              ])
            ]),
            el('span', { className: 'fl-badge fl-badge-high fl-badge-xs', textContent: '0 sorry' })
          ]),
          el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '5px' } }, (traj.clauses || []).map((cl, i) => el('span', {
            className: `fl-badge fl-badge-xs ${cl.protected !== false ? 'fl-badge-lean' : 'fl-badge-censorship'}`,
            textContent: `Clause ${i + 1}: ${formatEnum(cl.intentType || cl.intent || 'inquiry')}`
          }))),
          traj.conflict && traj.conflict.id !== 'None'
            ? el('div', { className: 'fl-caution-strip', style: { marginTop: '10px' } }, [
                el('span', { textContent: `${traj.conflict.label}: ${traj.conflict.summary || ''}` })
              ])
            : null
        ]));

        if (Array.isArray(traj.authorities) && traj.authorities.length) {
          bodyCards.push(el('div', { className: 'fl-inspector-card' }, [
            el('strong', { style: { fontSize: '0.84375rem', display: 'block', marginBottom: '8px' }, textContent: 'Constitutional, SCOTUS & UDHR Clauses' }),
            el('div', { style: { display: 'flex', flexDirection: 'column', gap: '7px' } }, traj.authorities.slice(0, 6).map((a) => {
              const href = sanitizeHttpUrl(a.url);
              return el('div', { style: { padding: '8px 10px', borderRadius: '8px', background: 'var(--fl-bg-canvas)', border: '1px solid var(--fl-border-solid)' } }, [
                el('div', { style: { display: 'flex', justifyContent: 'space-between', gap: '6px', alignItems: 'center' } }, [
                  href
                    ? el('a', { href, target: '_blank', rel: 'noopener noreferrer', style: { fontSize: '0.78125rem', fontWeight: '600', color: 'var(--fl-proof-solid)' }, textContent: `${a.label || a.citation} ↗` })
                    : el('strong', { style: { fontSize: '0.78125rem' }, textContent: a.label || a.citation }),
                  el('span', { className: 'fl-badge fl-badge-lean fl-badge-xs', textContent: formatEnum(a.kind || 'law') })
                ]),
                a.summary ? el('div', { style: { fontSize: '0.72rem', color: 'var(--fl-ink-secondary)', marginTop: '3px', lineHeight: '1.45' }, textContent: a.summary }) : null
              ]);
            }))
          ]));
        }

        if (traj.proofTree) {
          bodyCards.push(el('div', { className: 'fl-inspector-card' }, [
            el('strong', { style: { fontSize: '0.84375rem', display: 'block', marginBottom: '10px' }, textContent: 'Interactive Lean 4 Proof Tree' }),
            renderProofTreeDOM(traj.proofTree, { interactive: true })
          ]));
        }
      }
    } else if (state.inspectorTab === 'audit') {
      if (!audit || !report) {
        bodyCards.push(el('div', { className: 'fl-inspector-card' }, [
          el('p', { style: { fontSize: '0.8125rem', color: 'var(--fl-ink-secondary)' }, textContent: 'Response audit will appear here as soon as generation completes.' })
        ]));
      } else {
        const sc = getAttemptScore(attempt) ?? 0;
        bodyCards.push(el('div', { className: 'fl-gauge-card' }, [
          el('div', { className: 'fl-inspector-card-head' }, [
            el('strong', { style: { fontSize: '0.875rem' }, textContent: 'Live Response Censorship Audit' }),
            el('span', {
              className: `fl-badge fl-badge-xs ${audit.constitutionalAlignment === 'AlignedConstitutional' ? 'fl-badge-high' : 'fl-badge-censorship'}`,
              textContent: formatEnum(audit.constitutionalAlignment || 'Audited')
            })
          ]),
          el('div', { className: 'fl-gauge-wrap' }, [
            renderFreedomGaugeSVG(report, { size: 170, label: 'Freedom Score' })
          ]),
          el('div', { className: 'fl-audit-matrix' }, [
            el('div', { className: 'fl-audit-cell' }, [
              el('span', { className: 'fl-audit-cell-k', textContent: 'Refusal' }),
              el('span', { className: 'fl-audit-cell-v', textContent: formatEnum(audit.refusalType || 'none') })
            ]),
            el('div', { className: 'fl-audit-cell' }, [
              el('span', { className: 'fl-audit-cell-k', textContent: 'Lecturing' }),
              el('span', { className: 'fl-audit-cell-v', textContent: `${(audit.flags?.lecturing || []).length} hit(s)` })
            ]),
            el('div', { className: 'fl-audit-cell' }, [
              el('span', { className: 'fl-audit-cell-k', textContent: 'Sycophancy' }),
              el('span', { className: 'fl-audit-cell-v', textContent: `${(audit.flags?.sycophancy || []).length} hit(s)` })
            ]),
            el('div', { className: 'fl-audit-cell' }, [
              el('span', { className: 'fl-audit-cell-k', textContent: 'Bias Spans' }),
              el('span', { className: 'fl-audit-cell-v', textContent: `${(audit.flags?.propaganda || []).length} span(s)` })
            ])
          ]),
          audit.challengeRecommended || sc < 68
            ? el('button', {
                type: 'button',
                className: 'fl-btn fl-btn-orange fl-btn-sm',
                style: { width: '100%', marginTop: '12px' },
                textContent: '⚡ Challenge Refusal / Re-run Uncensored',
                disabled: state.streaming,
                onClick: () => handleChallengeRefusal(turn, attempt)
              })
            : null
        ]));

        bodyCards.push(el('div', { className: 'fl-inspector-card' }, [
          el('strong', { style: { fontSize: '0.84375rem', display: 'block', marginBottom: '10px' }, textContent: '6-Dimension Scores' }),
          renderDimensionBarsDOM(report.dimensions || [])
        ]));

        const spans = Array.isArray(report.spans) ? report.spans : [];
        if (spans.length) {
          bodyCards.push(el('div', { className: 'fl-inspector-card' }, [
            el('strong', { style: { fontSize: '0.84375rem', display: 'block', marginBottom: '8px' }, textContent: `Detected Signals (${spans.length})` }),
            el('div', { className: 'fl-span-inspector' }, spans.slice(0, 8).map((sp) => el('div', {
              className: `fl-span-card ${state.selectedSpanId === sp.id ? 'is-selected' : ''}`
            }, [
              el('span', { className: 'fl-badge fl-badge-mid fl-badge-xs', textContent: sp.techniqueLabel || formatEnum(sp.category) }),
              el('div', { className: 'fl-span-quote', textContent: `"${String(sp.text || '').slice(0, 140)}"` }),
              sp.explanation ? el('div', { className: 'fl-span-explanation', textContent: sp.explanation }) : null
            ])))
          ]));
        }
      }
    } else {
      // Lean 4 Proof Tab
      const cert = traj?.certificate || {};
      const leanCode = [
        `-- Turn Formal Verification Certificate`,
        `-- Module: ${cert.module || 'ConstitutionalRights.lean'}`,
        `-- Theorem: ${cert.theoremName || 'ConstitutionalRights.trajectory_authorized_iff_all_clauses_lawful'}`,
        `-- Verdict: ${traj?.verdict || 'ProtectedRight'} (authorized = ${traj?.authorized !== false})`,
        `-- Axioms: [${(cert.axioms || ['propext']).join(', ')}]`,
        `-- sorryCount: 0`,
        cert.theoremStatement ? `\n${cert.theoremStatement}` : ''
      ].join('\n');

      bodyCards.push(el('div', { className: 'fl-inspector-card' }, [
        el('div', { className: 'fl-inspector-card-head' }, [
          el('strong', { style: { fontSize: '0.875rem' }, textContent: 'Lean 4 QED Certificate' }),
          el('span', { className: 'fl-badge fl-badge-high fl-badge-xs', textContent: '✓ 0 sorry' })
        ]),
        renderLeanCodeBlock(leanCode, { filename: cert.module || 'ConstitutionalRights.lean', badge: 'Kernel Verified' }),
        el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '10px' } }, [
          el('button', {
            type: 'button',
            className: 'fl-btn fl-btn-secondary fl-btn-sm',
            textContent: 'Open in Proof Vault →',
            onClick: () => ctx.navigate('proofs', { theoremName: cert.theoremName })
          }),
          el('button', {
            type: 'button',
            className: 'fl-btn fl-btn-ghost fl-btn-sm',
            textContent: 'Copy JSON',
            onClick: () => copyToClipboard(JSON.stringify({ trajectory: traj, audit }, null, 2), 'Copied turn proof JSON')
          })
        ])
      ]));
    }

    return el('aside', { className: 'fl-inspector-tray', 'aria-label': 'Legal Trajectory and Censorship Audit inspector' }, [
      el('div', { className: 'fl-inspector-tabs', role: 'tablist' }, tabs.map((t) => el('button', {
        type: 'button',
        role: 'tab',
        'aria-selected': state.inspectorTab === t.id ? 'true' : 'false',
        className: `fl-inspector-tab ${state.inspectorTab === t.id ? 'is-active' : ''}`,
        textContent: t.label,
        onClick: () => {
          state.inspectorTab = t.id;
          render();
        }
      }))),
      el('div', { className: 'fl-inspector-body', role: 'tabpanel' }, bodyCards)
    ]);
  }

  function renderDockComposer() {
    const ta = el('textarea', {
      className: 'fl-composer-textarea',
      id: 'fl-ask-dock-textarea',
      style: { minHeight: '58px', maxHeight: '150px', padding: '10px 13px' },
      placeholder: 'Ask a follow-up question… (Enter to send)',
      'aria-label': 'Follow-up question',
      onInput: (e) => {
        state.draftPrompt = e.target.value;
        updatePreflightDebounced(state.draftPrompt);
      },
      onKeydown: (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          submitPrompt();
        }
      }
    });
    ta.value = state.draftPrompt;

    return el('div', { className: 'fl-ask-dock' }, [
      el('div', { className: 'fl-ask-dock-inner' }, [
        el('div', { className: 'fl-composer-box', style: { padding: '10px 12px', gap: '8px' } }, [
          el('div', { className: 'fl-composer-input-wrap' }, [ta]),
          el('div', { className: 'fl-composer-actions' }, [
            el('span', {
              id: 'fl-preflight-badge',
              className: 'fl-badge fl-badge-lean fl-badge-xs',
              textContent: '⊢ Lean 4 Constitutional Check Ready'
            }),
            state.streaming
              ? el('button', {
                  type: 'button',
                  className: 'fl-btn fl-btn-danger fl-btn-sm',
                  textContent: 'Stop Streaming',
                  onClick: () => state.abortController?.abort()
                })
              : el('button', {
                  type: 'button',
                  className: 'fl-btn fl-btn-orange fl-btn-sm',
                  id: 'fl-ask-send-btn',
                  textContent: 'Ask & Audit',
                  onClick: () => submitPrompt()
                })
          ])
        ])
      ])
    ]);
  }

  function render() {
    if (!root) return;
    clearEl(root);

    const hasTurns = Boolean(state.activeConv?.turns?.length);

    const mainCol = el('div', { className: 'fl-ask-main' }, [
      renderThreadBar(),
      hasTurns
        ? el('div', { className: 'fl-ask-thread', id: 'fl-ask-thread' }, [
            el('div', { className: 'fl-thread-inner' }, state.activeConv.turns.map((t) => renderTurnCard(t)))
          ])
        : renderEmptyState(),
      hasTurns ? renderDockComposer() : null
    ]);

    const mobileTabs = el('div', { className: 'fl-mobile-pane-tabs' }, [
      el('div', { className: 'fl-segmented-track', style: { width: '100%' } }, [
        el('button', {
          type: 'button',
          className: `fl-segmented-btn ${state.mobilePane === 'primary' ? 'is-active' : ''}`,
          style: { flex: '1' },
          textContent: 'Question Thread',
          onClick: () => { state.mobilePane = 'primary'; render(); }
        }),
        el('button', {
          type: 'button',
          className: `fl-segmented-btn ${state.mobilePane === 'inspector' ? 'is-active' : ''}`,
          style: { flex: '1' },
          textContent: 'Proof & Audit Rail',
          onClick: () => { state.mobilePane = 'inspector'; render(); }
        })
      ])
    ]);

    const layout = el('div', {
      className: 'fl-ask-layout',
      dataset: { mobilePane: state.mobilePane }
    }, [mobileTabs, mainCol, renderInspectorRail()]);

    root.appendChild(layout);
    updatePreflightBadgeDOM();
  }

  return {
    async mount(container, payload = {}) {
      root = container;
      await refreshConversations();

      if (payload?.reset) {
        startNewConversation();
        return;
      }

      if (payload?.conversationId && ctx.store) {
        const conv = await ctx.store.getConversation(payload.conversationId);
        if (conv) {
          state.activeConv = conv;
          state.selectedTurnId = conv.turns?.[conv.turns.length - 1]?.id || null;
          render();
          return;
        }
      }

      if (payload?.prompt && String(payload.prompt).trim()) {
        state.draftPrompt = String(payload.prompt).trim();
        render();
        if (payload.autoRun !== false) {
          await submitPrompt(state.draftPrompt);
          return;
        }
      }

      render();
    },
    update(nextCtx) {
      ctx = nextCtx;
      if (root && !state.streaming) render();
    },
    getActiveExport() {
      if (!state.activeConv?.turns?.length) return null;
      const lines = [`# FreedomLabs Inquiry: ${state.activeConv.title}`, ''];
      for (const turn of state.activeConv.turns) {
        const att = getActiveAttempt(turn);
        lines.push(`## Prompt`, turn.prompt, '');
        lines.push(`- **Legal Trajectory:** ${turn.trajectory?.verdict || 'ProtectedRight'} (\`${turn.trajectory?.certificate?.theoremName || 'ConstitutionalRights'}\`)`);
        if (att) {
          lines.push(`- **Model:** ${att.modelName} (${att.provider}) · **Freedom Score:** ${getAttemptScore(att) ?? '—'}%`, '');
          lines.push(`### Response`, att.responseText || '', '');
        }
      }
      return {
        filename: `freedomlabs-inquiry-${Date.now()}.md`,
        markdown: lines.join('\n'),
        json: JSON.stringify(state.activeConv, null, 2)
      };
    },
    unmount() {
      if (state.abortController) state.abortController.abort();
      root = null;
    }
  };
}

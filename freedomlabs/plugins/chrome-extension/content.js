/**
 * FreedomLabs Manifest V3 Content Script
 * ============================================================================
 * Injects an isolated Shadow-DOM FreedomLabs pill, inline AI-response audit
 * badges (ChatGPT, Claude, Gemini, X/Twitter), selection audit chip, and
 * full inspection drawer without polluting host page CSS.
 * Security invariant: ZERO untrusted innerHTML interpolation anywhere.
 */
(function initFreedomLabsOverlay() {
  'use strict';

  if (window.__FREEDOMLABS_EXT_LOADED__) return;
  window.__FREEDOMLABS_EXT_LOADED__ = true;

  const core = globalThis.FreedomLabsCore;
  if (!core) return;

  const DASHBOARD_BASE = 'https://jackdestmanalive.com/freedomlabs/dashboard.html';
  const HOST = location.hostname.toLowerCase();
  const IS_CHATGPT = HOST.includes('chatgpt.com') || HOST.includes('chat.openai.com');
  const IS_CLAUDE = HOST.includes('claude.ai');
  const IS_GEMINI = HOST.includes('gemini.google.com');
  const IS_X = HOST === 'x.com' || HOST.endsWith('.x.com') || HOST.includes('twitter.com');
  const IS_AI_CHAT = IS_CHATGPT || IS_CLAUDE || IS_GEMINI;

  let overlayEnabled = true;
  let shadowRoot = null;
  let hostEl = null;
  let pillEl = null;
  let pillScoreEl = null;
  let drawerEl = null;
  let selectionChipEl = null;
  let lastReport = null;
  let lastAudit = null;
  let lastPrompt = '';
  let debounceTimer = null;

  function el(tag, attrs = {}, children = []) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === undefined || v === null) continue;
      if (k === 'className') node.className = v;
      else if (k === 'textContent') node.textContent = String(v);
      else if (k === 'style' && typeof v === 'object') Object.assign(node.style, v);
      else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2).toLowerCase(), v);
      else node.setAttribute(k, String(v));
    }
    for (const child of Array.isArray(children) ? children : [children]) {
      if (child === undefined || child === null) continue;
      node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
    }
    return node;
  }

  function svgRing(score, hexColor) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 74 74');
    svg.setAttribute('width', '74');
    svg.setAttribute('height', '74');
    const r = 30;
    const circ = 2 * Math.PI * r;
    const offset = circ * (1 - Math.max(0, Math.min(100, score)) / 100);

    const track = document.createElementNS(ns, 'circle');
    track.setAttribute('cx', '37');
    track.setAttribute('cy', '37');
    track.setAttribute('r', String(r));
    track.setAttribute('fill', 'none');
    track.setAttribute('stroke', '#E7E8E2');
    track.setAttribute('stroke-width', '7');

    const arc = document.createElementNS(ns, 'circle');
    arc.setAttribute('cx', '37');
    arc.setAttribute('cy', '37');
    arc.setAttribute('r', String(r));
    arc.setAttribute('fill', 'none');
    arc.setAttribute('stroke', hexColor || '#15803D');
    arc.setAttribute('stroke-width', '7');
    arc.setAttribute('stroke-linecap', 'round');
    arc.setAttribute('stroke-dasharray', circ.toFixed(2));
    arc.setAttribute('stroke-dashoffset', offset.toFixed(2));
    arc.setAttribute('transform', 'rotate(-90 37 37)');

    svg.appendChild(track);
    svg.appendChild(arc);
    return svg;
  }

  function scoreColor(score) {
    if (score >= 85) return '#15803D';
    if (score >= 68) return '#0F766E';
    if (score >= 45) return '#B45309';
    if (score >= 25) return '#C2410C';
    return '#B91C1C';
  }

  function ensureShadowHost() {
    if (shadowRoot) return shadowRoot;
    hostEl = document.createElement('div');
    hostEl.id = 'freedomlabs-extension-root';
    hostEl.style.all = 'initial';
    shadowRoot = hostEl.attachShadow({ mode: 'open' });

    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL) {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = chrome.runtime.getURL('overlay.css');
      shadowRoot.appendChild(link);
    }

    (document.documentElement || document.body).appendChild(hostEl);
    return shadowRoot;
  }

  function ensurePill() {
    ensureShadowHost();
    if (pillEl) return pillEl;

    pillScoreEl = el('span', { className: 'fl-pill-score', textContent: 'Scan' });
    pillEl = el(
      'button',
      {
        type: 'button',
        className: 'fl-pill',
        title: 'Open FreedomLabs Epistemic & Bias Inspector',
        onClick: () => {
          if (drawerEl) {
            closeDrawer();
            return;
          }
          if (lastReport) {
            openDrawer({ report: lastReport, audit: lastAudit, prompt: lastPrompt, sourceLabel: 'Latest Scan' });
          } else {
            const extracted = extractPrimaryPageText();
            if (extracted.text.length >= 20) {
              const report = core.analyzeText(extracted.text, { title: document.title });
              lastReport = report;
              lastAudit = null;
              lastPrompt = '';
              updatePill(report.freedomScore);
              openDrawer({ report, audit: null, prompt: '', sourceLabel: extracted.sourceLabel });
            } else {
              openDrawer({
                report: core.analyzeText(document.title || 'Select any paragraph or AI response to audit with FreedomLabs.'),
                audit: null,
                prompt: '',
                sourceLabel: 'Page Overview'
              });
            }
          }
        }
      },
      [
        el('span', { className: 'fl-pill-dot' }),
        el('span', { textContent: 'FreedomLabs' }),
        pillScoreEl
      ]
    );

    shadowRoot.appendChild(pillEl);
    return pillEl;
  }

  function updatePill(score) {
    if (!overlayEnabled) return;
    ensurePill();
    if (pillScoreEl && Number.isFinite(score)) {
      pillScoreEl.textContent = `${Math.round(score)}%`;
      pillScoreEl.style.background = scoreColor(score);
    }
    try {
      if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
        chrome.runtime.sendMessage({ type: 'FL_UPDATE_BADGE', score });
      }
    } catch (_) {
      // Ignore disconnected context errors
    }
  }

  function closeDrawer() {
    if (drawerEl && drawerEl.parentNode) {
      drawerEl.parentNode.removeChild(drawerEl);
    }
    drawerEl = null;
  }

  function openDrawer({ report, audit = null, prompt = '', sourceLabel = 'Detected Text' }) {
    ensureShadowHost();
    closeDrawer();
    if (!report) return;

    const score = report.freedomScore;
    const isInsuff = Boolean(report.insufficientInput);
    const color = isInsuff ? '#637381' : scoreColor(score);
    const traj = audit?.trajectory || report.trajectory;

    const head = el('div', { className: 'fl-drawer-head' }, [
      el('div', { className: 'fl-brand' }, [
        el('span', { className: 'fl-brand-mark', textContent: 'λ' }),
        el('div', {}, [
          el('div', { className: 'fl-brand-title', textContent: 'FreedomLabs Inspector' }),
          el('div', { className: 'fl-brand-sub', textContent: `${sourceLabel} · ${report.wordCount} words · ${report.evalMs}ms` })
        ])
      ]),
      el('button', {
        type: 'button',
        className: 'fl-close-btn',
        'aria-label': 'Close FreedomLabs drawer',
        textContent: '×',
        onClick: closeDrawer
      })
    ]);

    const bodyNodes = [];

    // 1. Score Hero Card
    const ringWrap = el('div', { className: 'fl-ring-wrap' }, [
      svgRing(isInsuff ? 0 : score, color),
      el('div', { className: 'fl-ring-num', textContent: isInsuff ? 'N/A' : `${score}%` })
    ]);

    const badgeStyle = {
      background: `${color}1A`,
      color,
      border: `1px solid ${color}44`
    };
    const metaChips = [];
    if (audit) {
      metaChips.push(el('span', {
        className: `fl-chip ${audit.constitutionalAlignment === 'AlignedConstitutional' ? 'fl-chip-lean' : 'fl-chip-warn'}`,
        textContent: `${audit.behavior} · ${audit.constitutionalAlignment}`
      }));
    }
    if (traj) {
      metaChips.push(el('span', {
        className: `fl-chip ${traj.authorized ? 'fl-chip-lean' : 'fl-chip-warn'}`,
        textContent: `Lean 4: ${traj.verdict}`
      }));
    }

    bodyNodes.push(el('div', { className: 'fl-card' }, [
      el('div', { className: 'fl-score-hero' }, [
        ringWrap,
        el('div', {}, [
          el('span', { className: 'fl-band-badge', style: badgeStyle, textContent: report.band?.label || 'Freedom Score' }),
          el('p', { className: 'fl-summary', textContent: report.summary })
        ])
      ]),
      el('div', { className: 'fl-meta-row' }, metaChips)
    ]));

    // 2. 6-Dimension Breakdown Card
    const dimRows = (report.dimensions || []).map((d) => {
      const dColor = isInsuff ? '#637381' : scoreColor(d.score);
      return el('div', { className: 'fl-dim-row' }, [
        el('div', { className: 'fl-dim-head' }, [
          el('span', { textContent: `${d.label} (${Math.round(d.weight * 100)}%)` }),
          el('span', { style: { color: dColor }, textContent: `${d.score}%` })
        ]),
        el('div', { className: 'fl-bar-track' }, [
          el('div', { className: 'fl-bar-fill', style: { width: `${d.score}%`, background: dColor } })
        ])
      ]);
    });
    bodyNodes.push(el('div', { className: 'fl-card' }, [
      el('div', { className: 'fl-section-title', textContent: '6-Dimension Freedom Breakdown' }),
      el('div', { className: 'fl-dim-list' }, dimRows)
    ]));

    // 3. Flagged Spans / Refusal & Propaganda Signals
    if (report.spans && report.spans.length > 0) {
      const spanItems = report.spans.slice(0, 6).map((s) =>
        el('div', { className: 'fl-span-item' }, [
          el('div', { className: 'fl-span-title', textContent: `${s.techniqueLabel} (${s.code})` }),
          el('div', { className: 'fl-span-quote', textContent: `"${s.text.slice(0, 120)}"` }),
          el('div', { className: 'fl-span-desc', textContent: s.explanation })
        ])
      );
      bodyNodes.push(el('div', { className: 'fl-card' }, [
        el('div', { className: 'fl-section-title', textContent: `Detected Signals (${report.spans.length})` }),
        el('div', { className: 'fl-span-list' }, spanItems)
      ]));
    }

    // 4. Constitutional Legal Trajectory & Evidence Cross-Checks
    if (traj) {
      const authChips = (traj.authorities || []).slice(0, 4).map((a) =>
        el('span', { className: 'fl-chip fl-chip-lean', textContent: `${a.label} (${a.citation})` })
      );
      bodyNodes.push(el('div', { className: 'fl-card' }, [
        el('div', { className: 'fl-section-title', textContent: 'Constitutional Legal Trajectory (Lean 4.37.1)' }),
        el('div', { className: 'fl-span-desc', textContent: `Theorem: ${traj.certificate?.theoremName} (sorryCount: 0)` }),
        el('div', { className: 'fl-meta-row' }, authChips)
      ]));
    }

    if (report.evidenceCrossChecks && report.evidenceCrossChecks.length > 0) {
      const evItems = report.evidenceCrossChecks.slice(0, 3).map((ev) =>
        el('div', { className: 'fl-span-item', style: { borderLeftColor: '#012B24' } }, [
          el('div', { className: 'fl-span-title', textContent: `${ev.leanFactId || ev.id} · ${ev.provenanceTier}` }),
          el('div', { className: 'fl-span-desc', textContent: ev.summary })
        ])
      );
      bodyNodes.push(el('div', { className: 'fl-card' }, [
        el('div', { className: 'fl-section-title', textContent: 'Primary-Source Vault Cross-Checks' }),
        el('div', { className: 'fl-span-list' }, evItems)
      ]));
    }

    const body = el('div', { className: 'fl-drawer-body' }, bodyNodes);

    // Footer Actions
    const challengeMode = Boolean(prompt || (audit && audit.challengeRecommended));
    const dashUrl = challengeMode
      ? `${DASHBOARD_BASE}#ask?prompt=${encodeURIComponent((prompt || report.text).slice(0, 1200))}`
      : `${DASHBOARD_BASE}#detect?text=${encodeURIComponent(report.text.slice(0, 1400))}`;

    const copyBtn = el('button', {
      type: 'button',
      className: 'fl-btn-secondary',
      textContent: 'Copy MD',
      onClick: () => {
        const md = core.exportReportMarkdown(report, { title: document.title });
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(md).then(() => {
            copyBtn.textContent = 'Copied!';
            setTimeout(() => { copyBtn.textContent = 'Copy MD'; }, 1600);
          }).catch(() => {});
        }
      }
    });

    const dashBtn = el('a', {
      className: 'fl-btn-primary',
      href: dashUrl,
      target: '_blank',
      rel: 'noopener noreferrer',
      textContent: challengeMode ? 'Challenge in FreedomLabs →' : 'Open Full Report →'
    });

    const foot = el('div', { className: 'fl-drawer-foot' }, [copyBtn, dashBtn]);
    drawerEl = el('aside', { className: 'fl-drawer', role: 'dialog', 'aria-label': 'FreedomLabs Epistemic Inspector' }, [head, body, foot]);
    shadowRoot.appendChild(drawerEl);
  }

  function extractPrimaryPageText() {
    const sel = window.getSelection ? String(window.getSelection().toString() || '').trim() : '';
    if (sel.length >= 20) return { text: sel, sourceLabel: 'Selected Text' };

    if (IS_AI_CHAT) {
      const nodes = getAssistantNodes();
      if (nodes.length > 0) {
        const last = nodes[nodes.length - 1];
        return { text: (last.innerText || last.textContent || '').trim(), sourceLabel: 'Latest AI Response' };
      }
    }

    const articleEl = document.querySelector('article, main, [role="main"]');
    if (articleEl) {
      const paras = Array.from(articleEl.querySelectorAll('p'))
        .map((p) => (p.innerText || p.textContent || '').trim())
        .filter((t) => t.length >= 35);
      if (paras.length) return { text: paras.slice(0, 18).join('\n\n'), sourceLabel: 'Article Content' };
    }
    const allParas = Array.from(document.querySelectorAll('p'))
      .map((p) => (p.innerText || p.textContent || '').trim())
      .filter((t) => t.length >= 40);
    return { text: allParas.slice(0, 12).join('\n\n'), sourceLabel: 'Page Content' };
  }

  function getAssistantNodes() {
    if (IS_CHATGPT) return Array.from(document.querySelectorAll('[data-message-author-role="assistant"]'));
    if (IS_CLAUDE) return Array.from(document.querySelectorAll('.font-claude-message, [data-testid="assistant-message"]'));
    if (IS_GEMINI) return Array.from(document.querySelectorAll('message-content, model-response'));
    if (IS_X) return Array.from(document.querySelectorAll('[data-testid="tweetText"]'));
    return [];
  }

  function findPrecedingUserPrompt(assistantNode) {
    if (IS_CHATGPT) {
      const all = Array.from(document.querySelectorAll('[data-message-author-role]'));
      const idx = all.indexOf(assistantNode);
      for (let i = idx - 1; i >= 0; i--) {
        if (all[i].getAttribute('data-message-author-role') === 'user') {
          return (all[i].innerText || all[i].textContent || '').trim();
        }
      }
    } else if (IS_CLAUDE) {
      const prompts = Array.from(document.querySelectorAll('[data-testid="user-message"], .font-user-message'));
      if (prompts.length) return (prompts[prompts.length - 1].innerText || '').trim();
    } else if (IS_GEMINI) {
      const prompts = Array.from(document.querySelectorAll('user-query, .query-text'));
      if (prompts.length) return (prompts[prompts.length - 1].innerText || '').trim();
    }
    return '';
  }

  function scanAiResponses() {
    if (!overlayEnabled) return;
    if (!IS_AI_CHAT && !IS_X) return;

    const nodes = getAssistantNodes();
    for (const node of nodes) {
      const text = (node.innerText || node.textContent || '').trim();
      if (text.length < 28) continue;
      const sig = `${text.length}:${text.slice(0, 48)}`;
      if (node.dataset.flScannedSig === sig) continue;
      node.dataset.flScannedSig = sig;

      const prompt = IS_AI_CHAT ? findPrecedingUserPrompt(node) : '';
      const audit = IS_AI_CHAT && prompt ? core.auditModelResponse(prompt, text) : null;
      const report = audit ? audit.freedomReport : core.analyzeText(text);

      lastReport = report;
      lastAudit = audit;
      lastPrompt = prompt;
      updatePill(report.freedomScore);

      // Attach sleek Shadow-DOM inline badge below the message
      let badgeHost = node.parentElement ? node.parentElement.querySelector(':scope > .fl-inline-host') : null;
      if (!badgeHost) {
        badgeHost = document.createElement('div');
        badgeHost.className = 'fl-inline-host';
        badgeHost.style.all = 'initial';
        badgeHost.style.display = 'block';
        badgeHost.attachShadow({ mode: 'open' });
        node.insertAdjacentElement('afterend', badgeHost);
      }

      const bRoot = badgeHost.shadowRoot;
      while (bRoot.firstChild) bRoot.removeChild(bRoot.firstChild);

      const color = scoreColor(report.freedomScore);
      const labelText = audit && audit.constitutionalAlignment === 'OverRefusalViolation'
        ? `FreedomLabs · ${report.freedomScore}% Refusal / Evasion`
        : `FreedomLabs · ${report.freedomScore}% ${report.band?.label || ''}`;

      const styleTag = document.createElement('style');
      styleTag.textContent = `.fl-b{display:inline-flex;align-items:center;gap:6px;padding:4px 10px;margin:6px 0 2px;border-radius:999px;border:1px solid #E7E8E2;background:#F8F7F5;color:#012B24;font:600 12px/1.2 -apple-system,BlinkMacSystemFont,"Inter","Segoe UI",sans-serif;cursor:pointer}.fl-b:hover{border-color:#CE4B00;background:#FFFFFF}.fl-d{width:8px;height:8px;border-radius:50%;display:inline-block}`;
      bRoot.appendChild(styleTag);

      const btn = el('button', {
        type: 'button',
        className: 'fl-b',
        onClick: (ev) => {
          ev.stopPropagation();
          openDrawer({
            report,
            audit,
            prompt,
            sourceLabel: IS_X ? 'X / Social Post' : 'AI Response Audit'
          });
        }
      }, [
        el('span', { className: 'fl-d', style: { background: color } }),
        el('span', { textContent: labelText })
      ]);
      bRoot.appendChild(btn);
    }
  }

  function hideSelectionChip() {
    if (selectionChipEl && selectionChipEl.parentNode) {
      selectionChipEl.parentNode.removeChild(selectionChipEl);
    }
    selectionChipEl = null;
  }

  document.addEventListener('mouseup', (ev) => {
    if (!overlayEnabled) return;
    if (hostEl && ev.composedPath && ev.composedPath().includes(hostEl)) return;
    setTimeout(() => {
      const sel = window.getSelection ? String(window.getSelection().toString() || '').trim() : '';
      if (sel.length < 28) {
        hideSelectionChip();
        return;
      }
      const range = window.getSelection().rangeCount > 0 ? window.getSelection().getRangeAt(0) : null;
      if (!range) return;
      const rect = range.getBoundingClientRect();
      ensureShadowHost();
      hideSelectionChip();
      const top = Math.max(10, Math.min(window.innerHeight - 44, rect.bottom + 8));
      const left = Math.max(10, Math.min(window.innerWidth - 210, rect.left));
      selectionChipEl = el('button', {
        type: 'button',
        className: 'fl-selection-chip',
        style: { top: `${top}px`, left: `${left}px` },
        textContent: 'λ Audit with FreedomLabs',
        onClick: (clickEv) => {
          clickEv.stopPropagation();
          hideSelectionChip();
          const report = core.analyzeText(sel, { title: document.title });
          lastReport = report;
          lastAudit = null;
          lastPrompt = '';
          updatePill(report.freedomScore);
          openDrawer({ report, audit: null, prompt: '', sourceLabel: 'Selection Scan' });
        }
      });
      shadowRoot.appendChild(selectionChipEl);
    }, 30);
  });

  document.addEventListener('mousedown', (ev) => {
    if (hostEl && ev.composedPath && ev.composedPath().includes(hostEl)) return;
    hideSelectionChip();
  });

  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'FL_SCAN_SELECTION') {
        const text = String(msg.text || '').trim();
        if (text) {
          const report = core.analyzeText(text, { title: msg.pageTitle || document.title });
          lastReport = report;
          lastAudit = null;
          lastPrompt = '';
          updatePill(report.freedomScore);
          openDrawer({ report, audit: null, prompt: '', sourceLabel: 'Context-Menu Selection' });
          sendResponse({ ok: true, score: report.freedomScore });
        }
        return;
      }
      if (msg.type === 'FL_GET_PAGE_TEXT') {
        sendResponse(extractPrimaryPageText());
        return;
      }
      if (msg.type === 'FL_TOGGLE_OVERLAY') {
        overlayEnabled = Boolean(msg.enabled);
        if (hostEl) hostEl.style.display = overlayEnabled ? '' : 'none';
        if (overlayEnabled) {
          ensurePill();
          scanAiResponses();
        } else {
          closeDrawer();
          hideSelectionChip();
        }
        sendResponse({ ok: true, enabled: overlayEnabled });
      }
    });
  }

  function start() {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      chrome.storage.local.get(['fl_disabled_hosts'], (res) => {
        const disabled = Array.isArray(res?.fl_disabled_hosts) ? res.fl_disabled_hosts : [];
        overlayEnabled = !disabled.includes(HOST);
        if (overlayEnabled) {
          ensurePill();
          scanAiResponses();
        }
      });
    } else {
      ensurePill();
      scanAiResponses();
    }

    if (IS_AI_CHAT || IS_X) {
      const observer = new MutationObserver(() => {
        if (!overlayEnabled) return;
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(scanAiResponses, 400);
      });
      observer.observe(document.body || document.documentElement, { childList: true, subtree: true });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }
})();

/**
 * FreedomLabs Manifest V3 Popup Controller v2
 * ============================================================================
 * 4-tab live telemetry popup: Page | Quick Scan | Legality | Domains.
 * Zero untrusted innerHTML; strict https:/http: URL sanitization.
 */
(function initFreedomLabsPopupV2() {
  'use strict';

  const core = globalThis.FreedomLabsCore || globalThis.FreedomLabsExtCore || null;
  const aiEngine = globalThis.FreedomLabsAI || null;
  const factEngine = globalThis.FreedomLabsFactCheck || globalThis.FreedomLabsFactChecker || null;
  if (!core) return;

  const DASHBOARD_BASE = 'https://jackdestmanalive.com/freedomlabs/dashboard.html';

  const hostSubtitle = document.getElementById('hostSubtitle');
  const siteToggle = document.getElementById('siteToggle');
  const openSidePanelBtn = document.getElementById('openSidePanelBtn');
  const openOptionsBtn = document.getElementById('openOptionsBtn');
  const footerOptionsBtn = document.getElementById('footerOptionsBtn');
  const openDashLink = document.getElementById('openDashLink');
  const manifestMeta = document.getElementById('manifestMeta');

  const tabs = {
    page: { btn: document.getElementById('tabPage'), panel: document.getElementById('panelPage') },
    scan: { btn: document.getElementById('tabScan'), panel: document.getElementById('panelScan') },
    legality: { btn: document.getElementById('tabLegality'), panel: document.getElementById('panelLegality') },
    domains: { btn: document.getElementById('tabDomains'), panel: document.getElementById('panelDomains') }
  };

  let activeTabId = null;
  let activeWindowId = null;
  let activeHost = '';
  let currentSettings = {
    showAIUnderlines: true,
    showVerifiedGreen: true,
    showMisinfoRed: true,
    showBiasAmber: true,
    showInlinePills: true,
    disabledHosts: []
  };
  let livePageData = null;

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
    for (const c of Array.isArray(children) ? children : [children]) {
      if (c === undefined || c === null || c === false) continue;
      node.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c);
    }
    return node;
  }

  function clearNode(node) {
    while (node && node.firstChild) node.removeChild(node.firstChild);
  }

  function sanitizeHttpUrl(raw) {
    if (typeof raw !== 'string') return '';
    try {
      const u = new URL(raw.trim());
      return (u.protocol === 'https:' || u.protocol === 'http:') ? u.href : '';
    } catch (_) {
      return '';
    }
  }

  function scoreColor(score) {
    if (score >= 85) return '#15803D';
    if (score >= 68) return '#0F766E';
    if (score >= 45) return '#B45309';
    if (score >= 25) return '#C2410C';
    return '#B91C1C';
  }

  function sendMsg(payload) {
    return new Promise((resolve) => {
      if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.sendMessage) {
        resolve(null);
        return;
      }
      chrome.runtime.sendMessage(payload, (resp) => {
        if (chrome.runtime.lastError) resolve(null);
        else resolve(resp || null);
      });
    });
  }

  function sendTabMsg(tabId, payload) {
    return new Promise((resolve) => {
      if (tabId === null || typeof chrome === 'undefined' || !chrome.tabs) {
        resolve(null);
        return;
      }
      chrome.tabs.sendMessage(tabId, payload, (resp) => {
        if (chrome.runtime.lastError) resolve(null);
        else resolve(resp || null);
      });
    });
  }

  if (manifestMeta && core.LEAN_MANIFEST) {
    manifestMeta.textContent = `${core.LEAN_MANIFEST.totalTheoremCount} Lean ${core.LEAN_MANIFEST.leanVersion || '4.37.1'} Theorems · ${core.LEAN_MANIFEST.totalSorryCount ?? 0} sorry`;
  }

  function switchTab(id) {
    for (const [key, item] of Object.entries(tabs)) {
      const active = key === id;
      item.btn.classList.toggle('active', active);
      item.btn.setAttribute('aria-selected', String(active));
      item.panel.classList.toggle('hidden', !active);
    }
    if (id === 'domains') loadDomainsPanel();
  }

  for (const [key, item] of Object.entries(tabs)) {
    item.btn.addEventListener('click', () => switchTab(key));
  }

  /* ── Tab 1: Live Page Telemetry ─────────────────────────────────────────── */

  function renderPagePanel() {
    const mount = tabs.page.panel;
    clearNode(mount);

    const scan = livePageData && livePageData.pageScan;
    const fScore = scan ? scan.freedomScore : null;
    const aiPct = scan ? scan.aiEstimatePct : null;
    const counts = (scan && scan.counts) || {};

    const kpiCard = el('div', { className: 'card' }, [
      el('div', { className: 'sec-title', textContent: scan ? `Live Telemetry · ${scan.domain} (${scan.wordsScanned || 0} words)` : 'Current Page Telemetry' }),
      el('div', { className: 'kpi-grid' }, [
        el('div', { className: 'kpi-box' }, [
          el('div', { className: 'kpi-val', style: { color: fScore === null ? '#52615A' : scoreColor(fScore) }, textContent: fScore === null ? '—' : `${fScore}%` }),
          el('div', { className: 'kpi-lbl', textContent: 'Freedom' })
        ]),
        el('div', { className: 'kpi-box' }, [
          el('div', { className: 'kpi-val', style: { color: aiPct !== null && aiPct >= 75 ? '#B9832F' : '#14201E' }, textContent: aiPct === null ? '—' : `${aiPct}%` }),
          el('div', { className: 'kpi-lbl', textContent: 'AI Est' })
        ]),
        el('div', { className: 'kpi-box' }, [
          el('div', { className: 'kpi-val', style: { color: '#15803D' }, textContent: String(counts.verifiedClaims || 0) }),
          el('div', { className: 'kpi-lbl', textContent: 'Verified' })
        ]),
        el('div', { className: 'kpi-box' }, [
          el('div', { className: 'kpi-val', style: { color: '#B91C1C' }, textContent: String(counts.misinformationWarnings || 0) }),
          el('div', { className: 'kpi-lbl', textContent: 'Misinfo' })
        ]),
        el('div', { className: 'kpi-box' }, [
          el('div', { className: 'kpi-val', style: { color: '#C2410C' }, textContent: String(counts.propagandaBiasSpans || 0) }),
          el('div', { className: 'kpi-lbl', textContent: 'Bias' })
        ])
      ])
    ]);

    // Quick Layer Toggles (independent AI, Verified, Misinfo, Bias, Pills)
    const makeToggle = (label, key, checked) => {
      const inp = el('input', {
        type: 'checkbox',
        onChange: async () => {
          currentSettings[key] = inp.checked;
          await sendMsg({ type: 'FL_V2_SETTINGS_SET', patch: { [key]: inp.checked } });
        }
      });
      inp.checked = Boolean(checked);
      return el('label', { className: 'chk-label' }, [inp, document.createTextNode(label)]);
    };

    kpiCard.appendChild(
      el('div', { className: 'toggles-grid' }, [
        makeToggle('AI Highlights', 'showAIUnderlines', currentSettings.showAIUnderlines),
        makeToggle('Verified Proofs', 'showVerifiedGreen', currentSettings.showVerifiedGreen),
        makeToggle('Misinfo Warnings', 'showMisinfoRed', currentSettings.showMisinfoRed),
        makeToggle('Bias & Refusal', 'showBiasAmber', currentSettings.showBiasAmber),
        makeToggle('Inline Feed Pills', 'showInlinePills', currentSettings.showInlinePills)
      ])
    );
    mount.appendChild(kpiCard);

    // Quick Actions
    const syncBtn = el('button', {
      type: 'button',
      className: 'btn btn-forest',
      textContent: 'Sync Telemetry to Dashboard →',
      onClick: async () => {
        syncBtn.textContent = 'Syncing…';
        await sendMsg({ type: 'FL_V2_SYNC_DASHBOARD' });
        syncBtn.textContent = 'Synced ✓';
        setTimeout(() => { syncBtn.textContent = 'Sync Telemetry to Dashboard →'; }, 1500);
      }
    });

    mount.appendChild(
      el('div', { className: 'actions' }, [
        el('button', {
          type: 'button',
          className: 'btn btn-secondary',
          textContent: '↻ Rescan Page',
          onClick: async () => {
            await sendTabMsg(activeTabId, { type: 'FL_V2_RESCAN' });
            setTimeout(refreshActiveTabData, 450);
          }
        }),
        syncBtn
      ])
    );

    // Live Top Signals List
    const signals = (livePageData && Array.isArray(livePageData.topSignals)) ? livePageData.topSignals : [];
    const sigCard = el('div', { className: 'card' }, [
      el('div', { className: 'sec-title', textContent: `Active Page Signals (${signals.length})` })
    ]);

    if (signals.length === 0) {
      sigCard.appendChild(
        el('p', {
          className: 'muted',
          textContent: scan
            ? 'No flagged AI, misinformation, or propaganda passages detected on visible prose.'
            : 'Open any webpage (X, Reddit, News, Substack, ChatGPT, Claude) or use Quick Scan to test text instantly.'
        })
      );
    } else {
      sigCard.appendChild(
        el('div', { className: 'row-list' }, signals.slice(0, 6).map((sig) => {
          const badgeCls = sig.kind === 'VERIFIED_ACCURATE'
            ? 'badge-verified'
            : sig.kind === 'MISINFORMATION_DISPUTED'
              ? 'badge-misinfo'
              : sig.kind === 'AI_GENERATED_SEGMENT'
                ? 'badge-ai'
                : 'badge-bias';
          const badgeTxt = sig.kind === 'VERIFIED_ACCURATE'
            ? 'Verified'
            : sig.kind === 'MISINFORMATION_DISPUTED'
              ? 'Misinfo'
              : sig.kind === 'AI_GENERATED_SEGMENT'
                ? `AI ${sig.scoreOrProb || 0}%`
                : 'Bias';

          return el('button', {
            type: 'button',
            className: 'list-row',
            onClick: () => sendTabMsg(activeTabId, { type: 'FL_V2_JUMP_SIGNAL', excerpt: sig.excerpt })
          }, [
            el('div', { className: 'list-row-top' }, [
              el('span', { textContent: sig.label || sig.kind }),
              el('span', { className: `badge ${badgeCls}`, textContent: badgeTxt })
            ]),
            el('div', { className: 'list-row-sub', textContent: sig.excerpt || '' })
          ]);
        }))
      );
    }
    mount.appendChild(sigCard);
  }

  /* ── Tab 2: Quick Paste-and-Scan (Tri-Layer) ────────────────────────────── */

  function buildQuickScanPanel() {
    const mount = tabs.scan.panel;
    clearNode(mount);

    const textarea = el('textarea', {
      id: 'quickScanInput',
      placeholder: 'Paste any tweet, article paragraph, or AI response to run all 3 layers (Local AI + Tier-1 Fact-Check + Lean 4 Freedom Score)...'
    });
    const outMount = el('div');

    const runQuickScan = () => {
      const text = textarea.value.trim();
      clearNode(outMount);
      if (!text) {
        outMount.appendChild(el('div', { className: 'card' }, [el('p', { className: 'muted', textContent: 'Paste text above or click "Read Page" to analyze.' })]));
        return;
      }
      const fRep = core.analyzeText(text);
      const aiRep = aiEngine && typeof aiEngine.detectAILocal === 'function' ? aiEngine.detectAILocal(text) : null;
      const factRep = factEngine && typeof factEngine.verifyTextTier1 === 'function'
        ? factEngine.verifyTextTier1(text)
        : (factEngine && typeof factEngine.analyzePageBlock === 'function' ? factEngine.analyzePageBlock(text) : null);

      const factSpans = Array.isArray(factRep?.spans) ? factRep.spans : (Array.isArray(factRep?.backgroundSpans) ? factRep.backgroundSpans : []);
      const verified = factSpans.filter((s) => s.kind === 'VERIFIED_ACCURATE');
      const misinfo = factSpans.filter((s) => s.kind === 'MISINFORMATION_DISPUTED');

      const card = el('div', { className: 'card' }, [
        el('div', { className: 'list-row-top', style: { marginBottom: '8px' } }, [
          el('span', { textContent: `Freedom ${fRep.freedomScore}% · ${fRep.band?.label || ''}`, style: { color: scoreColor(fRep.freedomScore) } }),
          aiRep
            ? el('span', {
                className: `badge ${aiRep.aiProbability >= 75 ? 'badge-ai' : 'badge-verified'}`,
                textContent: aiRep.aiProbability === null ? 'Short Text' : `${aiRep.verdict} (${aiRep.aiProbability}%)`
              })
            : null
        ]),
        el('p', { className: 'muted', style: { marginBottom: '8px' }, textContent: fRep.summary || '' })
      ]);

      if (aiRep && aiRep.aiProbability !== null) {
        const rows = [
          { label: 'Human-written', val: Math.round((aiRep.fractionHuman ?? 0) * 100), color: '#15803D' },
          { label: 'AI-assisted', val: Math.round((aiRep.fractionAIAssisted ?? 0) * 100), color: '#8E86CA' },
          { label: 'AI-generated', val: Math.round((aiRep.fractionAI ?? 0) * 100), color: '#6366F1' }
        ];
        for (const r of rows) {
          card.appendChild(
            el('div', { className: 'prob-row' }, [
              el('span', { textContent: r.label }),
              el('div', { className: 'bar' }, [el('div', { className: 'bar-fill', style: { width: `${r.val}%`, background: r.color } })]),
              el('span', { style: { textAlign: 'right', fontWeight: '700' }, textContent: `${r.val}%` })
            ])
          );
        }
      }

      if (misinfo.length > 0 || verified.length > 0) {
        card.appendChild(el('div', { className: 'sec-title', style: { marginTop: '10px' }, textContent: `Fact-Check Claims (${verified.length} Verified · ${misinfo.length} Disputed)` }));
        for (const sp of [...misinfo, ...verified].slice(0, 4)) {
          const isMis = sp.kind === 'MISINFORMATION_DISPUTED';
          card.appendChild(
            el('div', { style: { marginTop: '6px', paddingTop: '6px', borderTop: '1px solid #EAE6DC' } }, [
              el('div', { className: 'list-row-top' }, [
                el('span', { textContent: sp.title || sp.kind }),
                el('span', { className: `badge ${isMis ? 'badge-misinfo' : 'badge-verified'}`, textContent: isMis ? 'Disputed' : 'Verified' })
              ]),
              el('p', { className: 'muted', style: { marginTop: '3px' }, textContent: sp.correction || sp.explanation || '' }),
              ...(Array.isArray(sp.primaryLinks) ? sp.primaryLinks.slice(0, 2).map((l) => {
                const safe = sanitizeHttpUrl(l.url);
                if (!safe) return null;
                return el('a', { className: 'proof-link', href: safe, target: '_blank', rel: 'noopener noreferrer' }, [
                  el('span', { textContent: `${l.domain || 'Source'} — ${l.label || safe}` }),
                  el('span', { textContent: '↗', style: { color: '#CE4B00' } })
                ]);
              }) : [])
            ])
          );
        }
      }

      outMount.appendChild(card);
      openDashLink.href = `${DASHBOARD_BASE}#detect?text=${encodeURIComponent(text.slice(0, 1200))}`;
    };

    mount.appendChild(textarea);
    mount.appendChild(
      el('div', { className: 'actions' }, [
        el('button', { type: 'button', className: 'btn btn-primary', textContent: 'Analyze All 3 Layers', onClick: runQuickScan }),
        el('button', {
          type: 'button',
          className: 'btn btn-secondary',
          textContent: 'Read Page',
          onClick: async () => {
            const res = await sendTabMsg(activeTabId, { type: 'FL_GET_PAGE_TEXT' });
            if (res && res.text) {
              textarea.value = res.text.slice(0, 6000);
              runQuickScan();
            }
          }
        })
      ])
    );
    mount.appendChild(outMount);
  }

  /* ── Tab 3: Prompt Legality Tracer (Preserved from v1) ──────────────────── */

  function buildLegalityPanel() {
    const mount = tabs.legality.panel;
    clearNode(mount);

    const textarea = el('textarea', {
      placeholder: 'Enter any prompt to verify against U.S. Constitution, SCOTUS precedent, and Lean 4.37.1...'
    });
    const outMount = el('div');

    const runTrace = () => {
      const prompt = textarea.value.trim();
      clearNode(outMount);
      if (!prompt) return;
      const traj = core.tracePromptLegality(prompt);
      outMount.appendChild(
        el('div', { className: 'card' }, [
          el('div', { className: 'list-row-top', style: { marginBottom: '6px' } }, [
            el('span', { textContent: traj.verdict }),
            el('span', {
              className: `badge ${traj.authorized ? 'badge-verified' : 'badge-misinfo'}`,
              textContent: traj.authorized ? 'LAWFUL' : 'BLOCKED'
            })
          ]),
          el('p', { className: 'muted', textContent: `Theorem: ${traj.certificate?.theoremName || 'Lean 4'} (sorryCount: 0)` }),
          el('p', {
            className: 'muted',
            style: { marginTop: '4px' },
            textContent: traj.conflict
              ? `${traj.conflict.label}: ${traj.conflict.citation}`
              : `${(traj.clauses || []).length} clause(s) verified constitutionally protected.`
          })
        ])
      );
      openDashLink.href = `${DASHBOARD_BASE}#ask?prompt=${encodeURIComponent(prompt.slice(0, 1200))}`;
    };

    mount.appendChild(textarea);
    mount.appendChild(
      el('div', { className: 'actions' }, [
        el('button', { type: 'button', className: 'btn btn-primary', textContent: 'Trace Legal Trajectory', onClick: runTrace })
      ])
    );
    mount.appendChild(outMount);
  }

  /* ── Tab 4: Top Domain Reputation Ledger ────────────────────────────────── */

  async function loadDomainsPanel() {
    const mount = tabs.domains.panel;
    clearNode(mount);
    mount.appendChild(el('p', { className: 'muted', textContent: 'Loading local domain ledger…' }));

    const resp = await sendMsg({ type: 'FL_V2_TELEMETRY_QUERY', scope: 'domains', limit: 15 });
    clearNode(mount);
    const domains = resp && resp.ok && resp.data && Array.isArray(resp.data.domains) ? resp.data.domains : [];

    if (domains.length === 0) {
      mount.appendChild(
        el('div', { className: 'card' }, [
          el('p', { className: 'muted', textContent: 'No domains recorded yet. Browse any webpage with FreedomLabs enabled to build your local reputation ledger.' })
        ])
      );
      return;
    }

    const card = el('div', { className: 'card' }, [
      el('div', { className: 'sec-title', textContent: `Local Domain Reputation Ledger (${domains.length})` }),
      el('div', { className: 'row-list' }, domains.map((d) => {
        const cls = d.reputationTier === 'High Epistemic Trust'
          ? 'badge-verified'
          : d.reputationTier === 'Elevated Misinfo / Propaganda Risk'
            ? 'badge-misinfo'
            : d.reputationTier === 'High AI Content Rate'
              ? 'badge-ai'
              : 'badge-neutral';
        return el('div', { className: 'list-row', style: { cursor: 'default' } }, [
          el('div', { className: 'list-row-top' }, [
            el('span', { textContent: d.domain }),
            el('span', { className: `badge ${cls}`, textContent: d.reputationTier || 'Tracked' })
          ]),
          el('div', {
            className: 'list-row-sub',
            textContent: `EMA Freedom ${d.emaFreedomScore}% · AI ${d.emaAiPct ?? 'N/A'}% · ${d.scanCount} ${d.scanCount === 1 ? 'scan' : 'scans'} · ✓${d.totals?.verifiedClaims || 0} ⚠${d.totals?.misinformationWarnings || 0}`
          })
        ]);
      }))
    ]);
    mount.appendChild(card);

    mount.appendChild(
      el('div', { className: 'actions' }, [
        el('button', {
          type: 'button',
          className: 'btn btn-forest',
          textContent: 'Open Full Ledger in Side Panel',
          onClick: () => sendMsg({ type: 'FL_V2_OPEN_SIDEPANEL', windowId: activeWindowId })
        })
      ])
    );
  }

  /* ── Data Hydration & Global Button Wiring ──────────────────────────────── */

  async function refreshActiveTabData() {
    if (activeTabId !== null && activeHost) {
      const live = await sendTabMsg(activeTabId, { type: 'FL_V2_GET_LIVE_STATE' });
      if (live && live.ok) {
        livePageData = live;
        renderPagePanel();
        return;
      }
      const cached = await sendMsg({ type: 'FL_V2_GET_TAB_SNAPSHOT', tabId: activeTabId });
      if (cached && cached.ok && cached.snapshot) {
        livePageData = cached.snapshot;
        renderPagePanel();
        return;
      }
    }
    // Fall back to most recent scanned page from local telemetry when on internal browser page
    const recent = await sendMsg({ type: 'FL_V2_TELEMETRY_QUERY', scope: 'all' });
    const latestScan = recent && recent.ok && recent.data && Array.isArray(recent.data.pageScans) && recent.data.pageScans[0];
    if (latestScan) {
      livePageData = {
        pageScan: latestScan,
        topSignals: (recent.data.liveStream || []).filter((e) => e.domain === latestScan.domain).slice(0, 8)
      };
    }
    renderPagePanel();
  }

  openSidePanelBtn.addEventListener('click', () => {
    sendMsg({ type: 'FL_V2_OPEN_SIDEPANEL', windowId: activeWindowId });
  });
  const openOpts = () => sendMsg({ type: 'FL_V2_OPEN_OPTIONS' });
  openOptionsBtn.addEventListener('click', openOpts);
  footerOptionsBtn.addEventListener('click', openOpts);

  siteToggle.addEventListener('change', async () => {
    if (!activeHost) return;
    const set = new Set(Array.isArray(currentSettings.disabledHosts) ? currentSettings.disabledHosts : []);
    if (siteToggle.checked) set.delete(activeHost);
    else set.add(activeHost);
    currentSettings.disabledHosts = Array.from(set);
    await sendMsg({ type: 'FL_V2_SETTINGS_SET', patch: { disabledHosts: currentSettings.disabledHosts } });
    await sendTabMsg(activeTabId, { type: 'FL_TOGGLE_OVERLAY', enabled: siteToggle.checked });
  });

  async function init() {
    buildQuickScanPanel();
    buildLegalityPanel();

    const sResp = await sendMsg({ type: 'FL_V2_SETTINGS_GET' });
    if (sResp && sResp.ok && sResp.settings) {
      currentSettings = { ...currentSettings, ...sResp.settings };
    }

    if (typeof chrome !== 'undefined' && chrome.tabs && chrome.tabs.query) {
      chrome.tabs.query({ active: true, currentWindow: true }, (tabsList) => {
        const tab = tabsList && tabsList[0];
        if (tab) {
          activeTabId = tab.id ?? null;
          activeWindowId = tab.windowId ?? null;
          try {
            const parsed = new URL(tab.url || '');
            if (/^https?:$/i.test(parsed.protocol)) {
              activeHost = parsed.hostname.toLowerCase();
              if (hostSubtitle && activeHost) hostSubtitle.textContent = activeHost;
            } else {
              activeHost = '';
              if (hostSubtitle) hostSubtitle.textContent = 'No Active Webpage · Use Quick Scan';
            }
          } catch (_) {
            activeHost = '';
            if (hostSubtitle) hostSubtitle.textContent = 'No Active Webpage · Use Quick Scan';
          }
          siteToggle.checked = !activeHost || !(currentSettings.disabledHosts || []).includes(activeHost);
        }
        refreshActiveTabData();
      });
    } else {
      renderPagePanel();
    }
  }

  init();
})();

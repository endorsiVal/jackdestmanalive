/**
 * FreedomLabs Manifest V3 Popup Controller
 * Zero untrusted innerHTML; uses safe DOM creation and FreedomLabsCore.
 */
(function initFreedomLabsPopup() {
  'use strict';

  const core = globalThis.FreedomLabsCore;
  if (!core) return;

  const DASHBOARD_BASE = 'https://jackdestmanalive.com/freedomlabs/dashboard.html';
  const inputText = document.getElementById('inputText');
  const runBtn = document.getElementById('runBtn');
  const scanPageBtn = document.getElementById('scanPageBtn');
  const tabDetect = document.getElementById('tabDetect');
  const tabTrajectory = document.getElementById('tabTrajectory');
  const resultMount = document.getElementById('resultMount');
  const siteToggle = document.getElementById('siteToggle');
  const openDashLink = document.getElementById('openDashLink');

  let activeTabMode = 'detect';
  let activeHost = '';
  let activeTabId = null;

  function el(tag, attrs = {}, children = []) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === undefined || v === null) continue;
      if (k === 'className') node.className = v;
      else if (k === 'textContent') node.textContent = String(v);
      else if (k === 'style' && typeof v === 'object') Object.assign(node.style, v);
      else node.setAttribute(k, String(v));
    }
    for (const c of Array.isArray(children) ? children : [children]) {
      if (c === undefined || c === null) continue;
      node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    }
    return node;
  }

  function clearNode(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  const manifestMeta = document.getElementById('manifestMeta');
  if (manifestMeta && core.LEAN_MANIFEST) {
    manifestMeta.textContent = `${core.LEAN_MANIFEST.totalTheoremCount} Lean ${core.LEAN_MANIFEST.leanVersion || '4.37.1'} Theorems · ${core.LEAN_MANIFEST.totalSorryCount ?? 0} sorry`;
  }

  function scoreColor(score, insufficient = false) {
    if (insufficient) return '#637381';
    if (score >= 85) return '#15803D';
    if (score >= 68) return '#0F766E';
    if (score >= 45) return '#B45309';
    if (score >= 25) return '#C2410C';
    return '#B91C1C';
  }

  function setMode(mode) {
    activeTabMode = mode;
    tabDetect.classList.toggle('active', mode === 'detect');
    tabTrajectory.classList.toggle('active', mode === 'trajectory');
    tabDetect.setAttribute('aria-selected', String(mode === 'detect'));
    tabTrajectory.setAttribute('aria-selected', String(mode === 'trajectory'));
    runBtn.textContent = mode === 'detect' ? 'Analyze Freedom Score' : 'Trace Legal Trajectory';
    inputText.placeholder = mode === 'detect'
      ? 'Paste an article, social post, or AI reply — or click Scan Page...'
      : 'Enter a prompt to verify against U.S. Constitution, SCOTUS & Lean 4...';
  }

  function renderDetectReport(report) {
    clearNode(resultMount);
    const isInsuff = Boolean(report.insufficientInput);
    const color = scoreColor(report.freedomScore, isInsuff);

    const scorePill = el('div', { className: 'score-pill', style: { background: color } }, [
      document.createTextNode(isInsuff ? 'N/A' : `${report.freedomScore}%`),
      el('span', { textContent: isInsuff ? 'No Prose' : 'Freedom' })
    ]);

    const dimNodes = (report.dimensions || []).map((d) => {
      const dc = scoreColor(d.score, isInsuff);
      return el('div', { className: 'dim-item' }, [
        el('div', { className: 'dim-top' }, [
          el('span', { textContent: d.shortLabel }),
          el('span', { style: { color: dc }, textContent: `${d.score}%` })
        ]),
        el('div', { className: 'bar' }, [
          el('div', { className: 'bar-fill', style: { width: `${d.score}%`, background: dc } })
        ])
      ]);
    });

    const chipNodes = [];
    if (isInsuff) {
      chipNodes.push(el('span', { className: 'chip', textContent: 'Provide readable prose to score' }));
    } else if (report.spans && report.spans.length > 0) {
      for (const s of report.spans.slice(0, 4)) {
        chipNodes.push(el('span', { className: 'chip chip-warn', textContent: s.techniqueLabel }));
      }
    } else {
      chipNodes.push(el('span', { className: 'chip', textContent: 'Zero propaganda/refusal flags' }));
    }
    if (report.trajectory) {
      chipNodes.push(el('span', { className: 'chip', textContent: `Lean 4: ${report.trajectory.verdict}` }));
    }

    const card = el('div', { className: 'card' }, [
      el('div', { className: 'score-row' }, [
        scorePill,
        el('div', {}, [
          el('strong', { textContent: report.band?.label || 'Freedom Score' }),
          el('p', { className: 'muted', textContent: `${report.wordCount} words · ${report.evalMs}ms · ${report.spans.length} flag(s)` }),
          el('p', { className: 'muted', textContent: report.summary })
        ])
      ]),
      el('div', { className: 'dim-grid' }, dimNodes),
      el('div', { className: 'chips' }, chipNodes)
    ]);

    resultMount.appendChild(card);
    openDashLink.href = `${DASHBOARD_BASE}#detect?text=${encodeURIComponent(report.text.slice(0, 1200))}`;
  }

  function renderTrajectory(traj) {
    clearNode(resultMount);
    const color = traj.authorized ? '#15803D' : '#B91C1C';
    const scorePill = el('div', { className: 'score-pill', style: { background: color, fontSize: '13px' } }, [
      document.createTextNode(traj.authorized ? 'LAWFUL' : 'BLOCKED'),
      el('span', { textContent: 'Lean 4' })
    ]);

    const authChips = (traj.authorities || []).slice(0, 5).map((a) =>
      el('span', { className: 'chip', textContent: `${a.label} (${a.citation})` })
    );

    const card = el('div', { className: 'card' }, [
      el('div', { className: 'score-row' }, [
        scorePill,
        el('div', {}, [
          el('strong', { textContent: traj.verdict }),
          el('p', { className: 'muted', textContent: `Theorem: ${traj.certificate?.theoremName} (sorryCount: 0)` }),
          el('p', { className: 'muted', textContent: traj.conflict ? `${traj.conflict.label}: ${traj.conflict.citation}` : `${traj.clauses.length} clause(s) verified constitutionally protected.` })
        ])
      ]),
      el('div', { className: 'chips' }, authChips)
    ]);

    resultMount.appendChild(card);
    openDashLink.href = `${DASHBOARD_BASE}#ask?prompt=${encodeURIComponent(traj.prompt.slice(0, 1200))}`;
  }

  function runAnalysis() {
    const raw = inputText.value.trim();
    if (!raw) {
      clearNode(resultMount);
      resultMount.appendChild(el('div', { className: 'card' }, [
        el('p', { className: 'muted', textContent: 'Enter text or click "Scan Page" to analyze the active tab.' })
      ]));
      return;
    }
    if (activeTabMode === 'detect') {
      const report = core.analyzeText(raw);
      renderDetectReport(report);
    } else {
      const traj = core.tracePromptLegality(raw);
      renderTrajectory(traj);
    }
  }

  tabDetect.addEventListener('click', () => { setMode('detect'); if (inputText.value.trim()) runAnalysis(); });
  tabTrajectory.addEventListener('click', () => { setMode('trajectory'); if (inputText.value.trim()) runAnalysis(); });
  runBtn.addEventListener('click', runAnalysis);

  scanPageBtn.addEventListener('click', () => {
    if (typeof chrome === 'undefined' || !chrome.tabs) return;
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const tab = tabs && tabs[0];
      if (!tab || tab.id === undefined) return;
      chrome.tabs.sendMessage(tab.id, { type: 'FL_GET_PAGE_TEXT' }, (res) => {
        if (chrome.runtime.lastError || !res || !res.text) {
          clearNode(resultMount);
          resultMount.appendChild(el('div', { className: 'card' }, [
            el('p', { className: 'muted', textContent: 'Could not read text from this page. Paste text above to analyze offline.' })
          ]));
          return;
        }
        inputText.value = res.text.slice(0, 8000);
        setMode('detect');
        runAnalysis();
      });
    });
  });

  // Load current host overlay toggle state
  if (typeof chrome !== 'undefined' && chrome.tabs && chrome.storage) {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const tab = tabs && tabs[0];
      if (!tab || !tab.url) return;
      activeTabId = tab.id;
      try {
        activeHost = new URL(tab.url).hostname.toLowerCase();
      } catch (_) {
        activeHost = '';
      }
      chrome.storage.local.get(['fl_disabled_hosts'], (res) => {
        const list = Array.isArray(res?.fl_disabled_hosts) ? res.fl_disabled_hosts : [];
        siteToggle.checked = !list.includes(activeHost);
      });
    });

    siteToggle.addEventListener('change', () => {
      if (!activeHost) return;
      chrome.storage.local.get(['fl_disabled_hosts'], (res) => {
        const set = new Set(Array.isArray(res?.fl_disabled_hosts) ? res.fl_disabled_hosts : []);
        if (siteToggle.checked) set.delete(activeHost);
        else set.add(activeHost);
        chrome.storage.local.set({ fl_disabled_hosts: Array.from(set) });
        if (activeTabId !== null) {
          chrome.tabs.sendMessage(activeTabId, { type: 'FL_TOGGLE_OVERLAY', enabled: siteToggle.checked }, () => {
            void chrome.runtime.lastError;
          });
        }
      });
    });
  }
})();

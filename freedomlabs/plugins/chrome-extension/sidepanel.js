/**
 * FreedomLabs Chrome Extension v2 — Side Panel Controller
 * ============================================================================
 * Displays persistent live telemetry stream, searchable signal inspector with
 * clickable primary-source proof links, and Domain Reputation Ledger with
 * 14-day SVG sparklines. Zero untrusted innerHTML.
 */
(function initFreedomLabsSidePanel() {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const byId = (id) => document.getElementById(id);

  let activeTab = 'stream'; // 'stream' | 'ledger' | 'active'
  let streamFilter = 'ALL';
  let streamSearch = '';
  let domainSearch = '';
  let domainSort = 'recent';

  let currentTabId = null;
  let currentHost = '';
  let cachedSummary = null;
  let cachedStream = [];
  let cachedDomains = [];
  let activePageData = null;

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

  function buildSparklineSvg(dailyHistory) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 260 42');
    svg.setAttribute('class', 'spark-svg');
    const pts = Array.isArray(dailyHistory) ? dailyHistory : [];
    if (pts.length === 0) return svg;

    // Baseline grid line at 50%
    const guide = document.createElementNS(SVG_NS, 'line');
    guide.setAttribute('x1', '6');
    guide.setAttribute('x2', '254');
    guide.setAttribute('y1', '21');
    guide.setAttribute('y2', '21');
    guide.setAttribute('stroke', '#EAE6DC');
    guide.setAttribute('stroke-dasharray', '3 3');
    svg.appendChild(guide);

    const step = pts.length > 1 ? 248 / (pts.length - 1) : 0;
    const coords = pts.map((p, i) => {
      const x = 6 + i * step;
      const val = Math.max(0, Math.min(100, Number(p.avgFreedom ?? 50)));
      const y = 36 - (val / 100) * 30;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });

    if (coords.length > 1) {
      const poly = document.createElementNS(SVG_NS, 'polyline');
      poly.setAttribute('fill', 'none');
      poly.setAttribute('stroke', '#012B24');
      poly.setAttribute('stroke-width', '2');
      poly.setAttribute('stroke-linecap', 'round');
      poly.setAttribute('stroke-linejoin', 'round');
      poly.setAttribute('points', coords.join(' '));
      svg.appendChild(poly);
    }

    for (let i = 0; i < pts.length; i += 1) {
      const [x, y] = coords[i].split(',');
      const dot = document.createElementNS(SVG_NS, 'circle');
      dot.setAttribute('cx', x);
      dot.setAttribute('cy', y);
      dot.setAttribute('r', '2.8');
      dot.setAttribute('fill', scoreColor(Number(pts[i].avgFreedom ?? 50)));
      svg.appendChild(dot);
    }
    return svg;
  }

  function renderHeroBar() {
    const hero = byId('heroBar');
    clearNode(hero);
    const s = cachedSummary || { totalPagesScanned: 0, avgFreedomScore: 0, totalVerifiedClaims: 0, totalMisinfoWarnings: 0 };
    const kpis = [
      { val: String(s.totalPagesScanned || 0), lbl: 'Pages', color: '#012B24' },
      { val: `${s.avgFreedomScore || 0}%`, lbl: 'Avg Free', color: scoreColor(s.avgFreedomScore || 0) },
      { val: String(s.totalVerifiedClaims || 0), lbl: 'Verified', color: '#15803D' },
      { val: String(s.totalMisinfoWarnings || 0), lbl: 'Misinfo', color: '#B91C1C' }
    ];
    for (const k of kpis) {
      hero.appendChild(
        el('div', { className: 'hero-kpi' }, [
          el('strong', { style: { color: k.color }, textContent: k.val }),
          el('span', { textContent: k.lbl })
        ])
      );
    }
  }

  function renderControls() {
    const bar = byId('controlsBar');
    clearNode(bar);

    if (activeTab === 'stream') {
      bar.classList.remove('hidden');
      const input = el('input', {
        type: 'search',
        id: 'streamSearch',
        placeholder: 'Search signals, domains, or claims...',
        value: streamSearch,
        onInput: (e) => { streamSearch = e.target.value; renderList(); }
      });
      bar.appendChild(el('div', { className: 'search-row' }, [input]));

      const filters = [
        { id: 'ALL', label: 'All' },
        { id: 'MISINFORMATION_DISPUTED', label: 'Misinfo' },
        { id: 'VERIFIED_ACCURATE', label: 'Verified' },
        { id: 'BIAS_PROPAGANDA', label: 'Bias' },
        { id: 'AI_GENERATED_SEGMENT', label: 'AI Text' }
      ];
      bar.appendChild(
        el('div', { className: 'filter-chips' }, filters.map((f) =>
          el('button', {
            type: 'button',
            className: `f-chip${streamFilter === f.id ? ' active' : ''}`,
            textContent: f.label,
            onClick: () => { streamFilter = f.id; renderControls(); renderList(); }
          })
        ))
      );
    } else if (activeTab === 'ledger') {
      bar.classList.remove('hidden');
      const input = el('input', {
        type: 'search',
        id: 'domainSearch',
        placeholder: 'Filter tracked domains...',
        value: domainSearch,
        onInput: (e) => { domainSearch = e.target.value; renderList(); }
      });
      const sel = el('select', {
        onChange: (e) => { domainSort = e.target.value; renderList(); }
      }, [
        el('option', { value: 'recent', textContent: 'Recent' }),
        el('option', { value: 'lowest-freedom', textContent: 'Lowest Freedom' }),
        el('option', { value: 'highest-ai', textContent: 'Highest AI %' }),
        el('option', { value: 'most-misinfo', textContent: 'Most Misinfo' })
      ]);
      sel.value = domainSort;
      bar.appendChild(el('div', { className: 'search-row' }, [input, sel]));
    } else {
      bar.classList.add('hidden');
    }
  }

  function badgeMetaForKind(kind, scoreOrProb) {
    if (kind === 'VERIFIED_ACCURATE') return { cls: 'badge-verified', text: '✓ Verified' };
    if (kind === 'MISINFORMATION_DISPUTED') return { cls: 'badge-misinfo', text: '⚠ Misinfo' };
    if (kind === 'AI_GENERATED_SEGMENT') return { cls: 'badge-ai', text: `✦ AI ${scoreOrProb || 0}%` };
    if (kind === 'BIAS_PROPAGANDA') return { cls: 'badge-bias', text: '! Bias' };
    return { cls: 'badge-neutral', text: '? Context' };
  }

  function renderStreamItem(ev, allowJump) {
    const bm = badgeMetaForKind(ev.kind, ev.scoreOrProb);
    const links = (Array.isArray(ev.primaryLinks) ? ev.primaryLinks : [])
      .map((l) => ({ ...l, safeUrl: sanitizeHttpUrl(l.url) }))
      .filter((l) => l.safeUrl);

    const card = el('div', { className: 'item-card' }, [
      el('div', { className: 'item-head' }, [
        el('span', { className: 'item-title', textContent: ev.label || ev.kind }),
        el('span', { className: `badge ${bm.cls}`, textContent: bm.text })
      ]),
      ev.excerpt ? el('div', { className: 'excerpt', textContent: ev.excerpt }) : null,
      ...links.slice(0, 3).map((l) =>
        el('a', { className: 'proof-link', href: l.safeUrl, target: '_blank', rel: 'noopener noreferrer' }, [
          el('span', { textContent: `${l.domain || 'source'} · ${l.label || l.safeUrl}` }),
          el('span', { textContent: '↗', style: { color: '#B54000' } })
        ])
      ),
      el('div', { className: 'meta-row' }, [
        el('span', { textContent: `${ev.domain || 'web'} · ${ev.timestamp ? new Date(ev.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}` }),
        el('div', { className: 'mini-actions' }, [
          allowJump
            ? el('button', {
                type: 'button',
                className: 'mini-btn',
                textContent: 'Jump ↗',
                onClick: () => sendTabMsg(currentTabId, { type: 'FL_V2_JUMP_SIGNAL', excerpt: ev.excerpt })
              })
            : null,
          ev.eventId
            ? el('button', {
                type: 'button',
                className: 'mini-btn',
                textContent: ev.pinned ? 'Pinned ★' : 'Pin',
                onClick: async () => {
                  const res = await sendMsg({ type: 'FL_V2_TELEMETRY_PIN', eventId: ev.eventId, pinned: !ev.pinned });
                  if (res && res.ok) {
                    ev.pinned = res.pinned;
                    renderList();
                  }
                }
              })
            : null
        ])
      ])
    ]);
    return card;
  }

  function createWarnSvg() {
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

  function renderLedgerStatsSpan(scanCount, verified, misinfo) {
    return el('span', {}, [
      document.createTextNode(`${scanCount} ${scanCount === 1 ? 'scan' : 'scans'} · ✓${verified} `),
      el('span', { style: { color: '#B91C1C', display: 'inline-flex', alignItems: 'center', gap: '2px' } }, [
        createWarnSvg(),
        document.createTextNode(String(misinfo))
      ])
    ]);
  }

  function renderActiveCountsSpan(verified, misinfo) {
    return el('span', {}, [
      document.createTextNode(`✓${verified} · `),
      el('span', { style: { color: '#B91C1C', display: 'inline-flex', alignItems: 'center', gap: '2px' } }, [
        createWarnSvg(),
        document.createTextNode(String(misinfo))
      ])
    ]);
  }

  function renderList() {
    const mount = byId('listMount');
    clearNode(mount);

    if (activeTab === 'stream') {
      const q = streamSearch.trim().toLowerCase();
      const filtered = cachedStream.filter((ev) => {
        if (streamFilter !== 'ALL' && ev.kind !== streamFilter) return false;
        if (!q) return true;
        return `${ev.domain} ${ev.label} ${ev.excerpt}`.toLowerCase().includes(q);
      });
      if (filtered.length === 0) {
        mount.appendChild(el('div', { className: 'empty', textContent: 'No telemetry signals match your current filter.' }));
        return;
      }
      for (const ev of filtered.slice(0, 60)) {
        const isCurrentDomain = currentHost && ev.domain && currentHost.endsWith(ev.domain);
        mount.appendChild(renderStreamItem(ev, isCurrentDomain));
      }
    } else if (activeTab === 'ledger') {
      const q = domainSearch.trim().toLowerCase();
      let list = cachedDomains.filter((d) => !q || String(d.domain || '').toLowerCase().includes(q));
      if (domainSort === 'lowest-freedom') list.sort((a, b) => (a.emaFreedomScore ?? 100) - (b.emaFreedomScore ?? 100));
      else if (domainSort === 'highest-ai') list.sort((a, b) => (b.emaAiPct ?? -1) - (a.emaAiPct ?? -1));
      else if (domainSort === 'most-misinfo') list.sort((a, b) => (b.totals?.misinformationWarnings || 0) - (a.totals?.misinformationWarnings || 0));
      else list.sort((a, b) => (b.lastSeenAt || 0) - (a.lastSeenAt || 0));

      if (list.length === 0) {
        mount.appendChild(el('div', { className: 'empty', textContent: 'No domains tracked yet. Browse webpages to build your rolling 14-day Domain Reputation Ledger.' }));
        return;
      }

      for (const d of list.slice(0, 50)) {
        const cls = d.reputationTier === 'High Epistemic Trust'
          ? 'badge-verified'
          : d.reputationTier === 'Elevated Misinfo / Propaganda Risk'
            ? 'badge-misinfo'
            : d.reputationTier === 'High AI Content Rate'
              ? 'badge-ai'
              : 'badge-neutral';
        mount.appendChild(
          el('div', { className: 'item-card' }, [
            el('div', { className: 'item-head' }, [
              el('span', { className: 'item-title', textContent: d.domain }),
              el('span', { className: `badge ${cls}`, textContent: d.reputationTier || 'Tracked' })
            ]),
            el('div', { className: 'meta-row' }, [
              el('span', { textContent: `EMA Freedom ${d.emaFreedomScore}% · AI ${d.emaAiPct ?? 'N/A'}%` }),
              renderLedgerStatsSpan(d.scanCount, d.totals?.verifiedClaims || 0, d.totals?.misinformationWarnings || 0)
            ]),
            buildSparklineSvg(d.dailyHistory)
          ])
        );
      }
    } else {
      const scan = activePageData && activePageData.pageScan;
      const signals = (activePageData && Array.isArray(activePageData.topSignals)) ? activePageData.topSignals : [];
      if (!scan) {
        mount.appendChild(el('div', { className: 'empty', textContent: 'Switch to a standard webpage and click ↻ to inspect live page signals.' }));
        return;
      }
      mount.appendChild(
        el('div', { className: 'item-card' }, [
          el('div', { className: 'item-head' }, [
            el('span', { className: 'item-title', textContent: scan.pageTitle || scan.domain }),
            el('span', { className: 'badge badge-neutral', textContent: `Freedom ${scan.freedomScore}%` })
          ]),
          el('div', { className: 'meta-row' }, [
            el('span', { textContent: `${scan.wordsScanned || 0} words · AI ${scan.aiEstimatePct ?? 'N/A'}%` }),
            renderActiveCountsSpan(scan.counts?.verifiedClaims || 0, scan.counts?.misinformationWarnings || 0)
          ])
        ])
      );
      if (signals.length === 0) {
        mount.appendChild(el('div', { className: 'empty', textContent: 'No flagged signals on this page.' }));
      } else {
        for (const ev of signals) {
          mount.appendChild(renderStreamItem(ev, true));
        }
      }
    }
  }

  function setActiveTab(tab) {
    activeTab = tab;
    const map = { stream: 'tabStream', ledger: 'tabLedger', active: 'tabActive' };
    for (const [k, id] of Object.entries(map)) {
      const b = byId(id);
      const isAct = k === tab;
      b.classList.toggle('active', isAct);
      b.setAttribute('aria-selected', String(isAct));
    }
    renderControls();
    renderList();
  }

  function downloadFile(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function runExport(format, mime) {
    const resp = await sendMsg({ type: 'FL_V2_TELEMETRY_QUERY', scope: 'export', format });
    if (resp && resp.ok && typeof resp.content === 'string') {
      downloadFile(resp.filename || `freedomlabs.${format}`, resp.content, mime);
    }
  }

  async function loadAllData() {
    const [streamResp, domResp] = await Promise.all([
      sendMsg({ type: 'FL_V2_TELEMETRY_QUERY', scope: 'stream', limit: 100 }),
      sendMsg({ type: 'FL_V2_TELEMETRY_QUERY', scope: 'domains', limit: 100 })
    ]);

    if (streamResp && streamResp.ok && streamResp.data) {
      cachedStream = Array.isArray(streamResp.data.stream) ? streamResp.data.stream : [];
      cachedSummary = streamResp.data.summary || cachedSummary;
    }
    if (domResp && domResp.ok && domResp.data) {
      cachedDomains = Array.isArray(domResp.data.domains) ? domResp.data.domains : [];
      cachedSummary = domResp.data.summary || cachedSummary;
    }

    if (typeof chrome !== 'undefined' && chrome.tabs && chrome.tabs.query) {
      chrome.tabs.query({ active: true, currentWindow: true }, async (tabsList) => {
        const tab = tabsList && tabsList[0];
        if (tab) {
          currentTabId = tab.id ?? null;
          try {
            const parsed = new URL(tab.url || '');
            if (/^https?:$/i.test(parsed.protocol)) {
              currentHost = parsed.hostname.toLowerCase();
              byId('activeHostLabel').textContent = currentHost || 'All Scanned Sites · Local Ledger';
            } else {
              currentHost = '';
              byId('activeHostLabel').textContent = 'All Scanned Sites · Local Ledger';
            }
          } catch (_) {
            currentHost = '';
            byId('activeHostLabel').textContent = 'All Scanned Sites · Local Ledger';
          }
          const live = await sendTabMsg(currentTabId, { type: 'FL_V2_GET_LIVE_STATE' });
          if (live && live.ok) activePageData = live;
          else {
            const snap = await sendMsg({ type: 'FL_V2_GET_TAB_SNAPSHOT', tabId: currentTabId });
            if (snap && snap.ok) activePageData = snap.snapshot;
          }
        }
        renderHeroBar();
        renderControls();
        renderList();
      });
    } else {
      renderHeroBar();
      renderControls();
      renderList();
    }
  }

  byId('tabStream').addEventListener('click', () => setActiveTab('stream'));
  byId('tabLedger').addEventListener('click', () => setActiveTab('ledger'));
  byId('tabActive').addEventListener('click', () => setActiveTab('active'));
  byId('refreshBtn').addEventListener('click', async () => {
    if (currentTabId !== null) await sendTabMsg(currentTabId, { type: 'FL_V2_RESCAN' });
    setTimeout(loadAllData, 350);
  });
  byId('optionsBtn').addEventListener('click', () => sendMsg({ type: 'FL_V2_OPEN_OPTIONS' }));
  byId('syncDashBtn').addEventListener('click', () => sendMsg({ type: 'FL_V2_SYNC_DASHBOARD' }));
  byId('expJsonBtn').addEventListener('click', () => runExport('json', 'application/json'));
  byId('expCsvBtn').addEventListener('click', () => runExport('csv', 'text/csv'));
  byId('expMdBtn').addEventListener('click', () => runExport('markdown', 'text/markdown'));

  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && (changes.fl_v2_live_stream || changes.fl_v2_domain_ledger || changes.fl_v2_page_scans)) {
        loadAllData();
      }
    });
  }

  loadAllData();
})();

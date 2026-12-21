/**
 * FreedomLabs Chrome Extension v2 — Options Page Controller
 * ============================================================================
 * Manages fl_v2_settings, optional host permission requests, live Pangram 4.1
 * /balance + /models validation, domain allow/blocklist, and JSON/CSV/MD export.
 * Security invariant: ZERO untrusted innerHTML.
 */
(function initFreedomLabsOptions() {
  'use strict';

  const byId = (id) => document.getElementById(id);

  let state = {
    disabledHosts: [],
    excludedDomains: []
  };
  let clearConfirmArmed = false;

  function el(tag, attrs = {}, children = []) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === undefined || v === null) continue;
      if (k === 'className') node.className = v;
      else if (k === 'textContent') node.textContent = String(v);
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

  function requestOptionalOrigins(origins) {
    return new Promise((resolve) => {
      if (!origins || origins.length === 0 || typeof chrome === 'undefined' || !chrome.permissions || !chrome.permissions.request) {
        resolve(true);
        return;
      }
      try {
        chrome.permissions.request({ origins }, (granted) => {
          if (chrome.runtime && chrome.runtime.lastError) resolve(false);
          else resolve(Boolean(granted));
        });
      } catch (_) {
        resolve(false);
      }
    });
  }

  function setStatus(boxId, text, ok) {
    const box = byId(boxId);
    if (!box) return;
    box.textContent = text;
    box.className = `status-box ${ok ? 'status-ok' : 'status-err'}`;
  }

  function renderChips(containerId, listKey) {
    const mount = byId(containerId);
    if (!mount) return;
    clearNode(mount);
    const items = Array.isArray(state[listKey]) ? state[listKey] : [];
    for (const host of items) {
      mount.appendChild(
        el('span', { className: 'chip' }, [
          document.createTextNode(host),
          el('button', {
            type: 'button',
            'aria-label': `Remove ${host}`,
            textContent: '×',
            onClick: () => {
              state[listKey] = state[listKey].filter((h) => h !== host);
              renderChips(containerId, listKey);
            }
          })
        ])
      );
    }
  }

  function addHostFromInput(inputId, containerId, listKey) {
    const inp = byId(inputId);
    if (!inp) return;
    const raw = inp.value.trim().toLowerCase().replace(/^https?:\/\//, '').split('/')[0];
    if (!raw) return;
    if (!state[listKey].includes(raw)) {
      state[listKey].push(raw);
      renderChips(containerId, listKey);
    }
    inp.value = '';
  }

  function populateForm(s) {
    if (!s || typeof s !== 'object') return;
    byId('enabledGlobal').checked = s.enabledGlobal !== false;
    byId('autoScanMode').value = s.autoScanMode || 'all';
    byId('tier2LiveEnabled').checked = s.tier2LiveEnabled !== false;
    byId('showAIUnderlines').checked = s.showAIUnderlines !== false;
    byId('showVerifiedGreen').checked = s.showVerifiedGreen !== false;
    byId('showMisinfoRed').checked = s.showMisinfoRed !== false;
    byId('showBiasAmber').checked = s.showBiasAmber !== false;
    byId('showNeedsContext').checked = s.showNeedsContext !== false;
    byId('showInlinePills').checked = s.showInlinePills !== false;
    byId('recordIncognito').checked = Boolean(s.recordIncognito);

    state.excludedDomains = Array.isArray(s.excludedDomains) ? [...s.excludedDomains] : [];
    state.disabledHosts = Array.isArray(s.disabledHosts) ? [...s.disabledHosts] : [];
    renderChips('excludedChips', 'excludedDomains');
    renderChips('disabledChips', 'disabledHosts');

    const keys = s.apiKeys || {};
    byId('pangramKey').value = keys.pangram || '';
    byId('pangramTriggerMode').value = s.pangramTriggerMode || 'on-demand-plus-suspect';
    byId('pangramModel').value = s.pangramModel || 'pangram-4';
    byId('pangramDailyBudgetCents').value = String(s.pangramDailyBudgetCents ?? 100);
    byId('pangramDailyLimit').value = String(s.pangramDailyLimit ?? 50);
    byId('pangramBaseUrl').value = s.pangramBaseUrl || 'https://text.external-api.pangram.com';
    byId('pangramPublicDashboardLink').checked = Boolean(s.pangramPublicDashboardLink);

    byId('googleFactCheckKey').value = keys.googleFactCheck || '';
    byId('tier3ClaimReviewEnabled').checked = Boolean(s.tier3ClaimReviewEnabled);
    byId('tier3LlmProvider').value = s.tier3LlmProvider || 'openrouter';
    byId('tier3LlmEnabled').checked = Boolean(s.tier3LlmEnabled);
    byId('openrouterKey').value = keys.openrouter || '';
    byId('openaiKey').value = keys.openai || '';
    byId('geminiKey').value = keys.gemini || '';
    byId('tier3LlmModel').value = s.tier3LlmModel || '';

    const custom = s.customProvider || {};
    byId('customBaseUrl').value = custom.baseUrl || 'http://127.0.0.1:8080/v1';
    byId('customModel').value = custom.model || '';
  }

  function collectPatch() {
    return {
      enabledGlobal: byId('enabledGlobal').checked,
      autoScanMode: byId('autoScanMode').value,
      tier2LiveEnabled: byId('tier2LiveEnabled').checked,
      showAIUnderlines: byId('showAIUnderlines').checked,
      showVerifiedGreen: byId('showVerifiedGreen').checked,
      showMisinfoRed: byId('showMisinfoRed').checked,
      showBiasAmber: byId('showBiasAmber').checked,
      showNeedsContext: byId('showNeedsContext').checked,
      showInlinePills: byId('showInlinePills').checked,
      recordIncognito: byId('recordIncognito').checked,
      excludedDomains: [...state.excludedDomains],
      disabledHosts: [...state.disabledHosts],
      pangramTriggerMode: byId('pangramTriggerMode').value,
      pangramModel: byId('pangramModel').value,
      pangramDailyBudgetCents: Math.max(10, Number(byId('pangramDailyBudgetCents').value) || 100),
      pangramDailyLimit: Math.max(1, Number(byId('pangramDailyLimit').value) || 50),
      pangramBaseUrl: byId('pangramBaseUrl').value.trim() || 'https://text.external-api.pangram.com',
      pangramPublicDashboardLink: byId('pangramPublicDashboardLink').checked,
      tier3ClaimReviewEnabled: byId('tier3ClaimReviewEnabled').checked,
      tier3LlmProvider: byId('tier3LlmProvider').value,
      tier3LlmEnabled: byId('tier3LlmEnabled').checked,
      tier3LlmModel: byId('tier3LlmModel').value.trim(),
      apiKeys: {
        pangram: byId('pangramKey').value.trim(),
        googleFactCheck: byId('googleFactCheckKey').value.trim(),
        openrouter: byId('openrouterKey').value.trim(),
        openai: byId('openaiKey').value.trim(),
        gemini: byId('geminiKey').value.trim()
      },
      customProvider: {
        baseUrl: byId('customBaseUrl').value.trim() || 'http://127.0.0.1:8080/v1',
        model: byId('customModel').value.trim()
      }
    };
  }

  function collectNeededOrigins(patch) {
    const origins = new Set();
    if (patch.apiKeys.pangram) {
      const base = String(patch.pangramBaseUrl || '').toLowerCase();
      if (base.includes('text.api.pangram.com')) origins.add('https://text.api.pangram.com/*');
      else origins.add('https://text.external-api.pangram.com/*');
    }
    if (patch.apiKeys.googleFactCheck) origins.add('https://factchecktools.googleapis.com/*');
    if (patch.apiKeys.openrouter) origins.add('https://openrouter.ai/*');
    if (patch.apiKeys.openai) origins.add('https://api.openai.com/*');
    if (patch.apiKeys.gemini) origins.add('https://generativelanguage.googleapis.com/*');
    if (patch.tier3LlmProvider === 'custom' && patch.customProvider && patch.customProvider.baseUrl) {
      const cb = String(patch.customProvider.baseUrl).toLowerCase();
      if (cb.includes('127.0.0.1')) origins.add('http://127.0.0.1/*');
      else if (cb.includes('localhost')) origins.add('http://localhost/*');
    }
    return Array.from(origins);
  }

  function requestMissingOriginsNonBlocking(origins, onResult) {
    if (!origins || origins.length === 0 || typeof chrome === 'undefined' || !chrome.permissions) {
      return;
    }
    try {
      chrome.permissions.contains({ origins }, (alreadyGranted) => {
        if (chrome.runtime && chrome.runtime.lastError) return;
        if (alreadyGranted) {
          if (onResult) onResult(true);
          return;
        }
        try {
          chrome.permissions.request({ origins }, (granted) => {
            if (chrome.runtime && chrome.runtime.lastError) {
              if (onResult) onResult(false);
              return;
            }
            if (onResult) onResult(Boolean(granted));
          });
        } catch (_) {
          if (onResult) onResult(false);
        }
      });
    } catch (_) {
      if (onResult) onResult(false);
    }
  }

  async function refreshTelemetrySummary() {
    const kpiMount = byId('telemetryKpis');
    if (!kpiMount) return;
    const resp = await sendMsg({ type: 'FL_V2_TELEMETRY_QUERY', scope: 'summary' });
    const s = (resp && resp.ok && resp.data && resp.data.summary) || {
      totalPagesScanned: 0,
      totalDomains: 0,
      totalStreamItems: 0,
      avgFreedomScore: 0,
      storageBytes: 0
    };
    clearNode(kpiMount);
    const items = [
      { val: String(s.totalPagesScanned || 0), lbl: 'Pages Scanned' },
      { val: String(s.totalDomains || 0), lbl: 'Domains Tracked' },
      { val: String(s.totalStreamItems || 0), lbl: 'Logged Signals' },
      { val: `${s.avgFreedomScore || 0}%`, lbl: 'Avg Freedom' },
      { val: `${((s.storageBytes || 0) / 1024).toFixed(1)} KB`, lbl: 'Local Storage' }
    ];
    for (const it of items) {
      kpiMount.appendChild(
        el('div', { className: 'kpi-card' }, [
          el('strong', { textContent: it.val }),
          el('span', { textContent: it.lbl })
        ])
      );
    }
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

  async function exportTelemetry(format, mime) {
    const resp = await sendMsg({ type: 'FL_V2_TELEMETRY_QUERY', scope: 'export', format });
    if (resp && resp.ok && typeof resp.content === 'string') {
      downloadFile(resp.filename || `freedomlabs-telemetry.${format}`, resp.content, mime);
      setStatus('telemetryStatusBox', `Exported ${resp.filename} (${resp.content.length} bytes).`, true);
    } else {
      setStatus('telemetryStatusBox', 'Could not export telemetry.', false);
    }
  }

  /* ── Event Bindings ─────────────────────────────────────────────────────── */

  byId('addExcludedBtn').addEventListener('click', () => addHostFromInput('addExcludedInput', 'excludedChips', 'excludedDomains'));
  byId('addDisabledBtn').addEventListener('click', () => addHostFromInput('addDisabledInput', 'disabledChips', 'disabledHosts'));

  byId('togglePangramKeyBtn').addEventListener('click', () => {
    const inp = byId('pangramKey');
    const isPw = inp.type === 'password';
    inp.type = isPw ? 'text' : 'password';
    byId('togglePangramKeyBtn').textContent = isPw ? 'Hide' : 'Show';
  });

  byId('testPangramBtn').addEventListener('click', async () => {
    const key = byId('pangramKey').value.trim();
    const baseUrl = byId('pangramBaseUrl').value.trim() || 'https://text.external-api.pangram.com';
    if (!key) {
      setStatus('pangramStatusBox', 'Enter a Pangram API key first to test /balance and /models.', false);
      return;
    }
    const targetOrigin = baseUrl.toLowerCase().includes('text.api.pangram.com')
      ? 'https://text.api.pangram.com/*'
      : 'https://text.external-api.pangram.com/*';
    requestMissingOriginsNonBlocking([targetOrigin]);
    setStatus('pangramStatusBox', 'Querying Pangram /models, /balance, and /limits…', true);
    const resp = await sendMsg({ type: 'FL_V2_AI_PANGRAM_ACCOUNT', apiKey: key, baseUrl });
    if (resp && resp.ok) {
      const avail = resp.credits && resp.credits.available_balance_usd !== undefined
        ? `$${resp.credits.available_balance_usd} available`
        : 'balance endpoint OK';
      const modelsStr = Array.isArray(resp.models) ? resp.models.join(', ') : 'default';
      setStatus('pangramStatusBox', `Connected to Pangram 4.1! Balance: ${avail} · Entitled models: [${modelsStr}] · QPS limit: ${resp.qpsLimit || 2.5}/s.`, true);
    } else {
      setStatus('pangramStatusBox', (resp && resp.error) || 'Failed to verify Pangram API key.', false);
    }
  });

  byId('saveAllBtn').addEventListener('click', async () => {
    const patch = collectPatch();
    const origins = collectNeededOrigins(patch);
    // Fire optional permission request within user gesture tick without blocking storage save!
    if (origins.length > 0) {
      requestMissingOriginsNonBlocking(origins, (granted) => {
        if (!granted) {
          const statusText = byId('saveStatusText');
          if (statusText) {
            statusText.textContent = 'Settings saved locally (optional cloud host permission pending/declined — Local Forensic mode remains active).';
          }
        }
      });
    }
    const resp = await sendMsg({ type: 'FL_V2_SETTINGS_SET', patch, includeSecrets: true });
    const statusText = byId('saveStatusText');
    if (resp && resp.ok) {
      statusText.textContent = `Saved locally at ${new Date().toLocaleTimeString()} · Active tabs updated.`;
    } else {
      statusText.textContent = 'Save failed — verify extension storage permissions.';
    }
  });

  byId('syncDashboardBtn').addEventListener('click', async () => {
    const resp = await sendMsg({ type: 'FL_V2_SYNC_DASHBOARD' });
    if (resp && resp.ok) {
      setStatus('telemetryStatusBox', 'Synced local telemetry bundle to FreedomLabs Dashboard.', true);
    }
  });

  byId('exportJsonBtn').addEventListener('click', () => exportTelemetry('json', 'application/json'));
  byId('exportCsvBtn').addEventListener('click', () => exportTelemetry('csv', 'text/csv'));
  byId('exportMdBtn').addEventListener('click', () => exportTelemetry('markdown', 'text/markdown'));

  byId('clearTelemetryBtn').addEventListener('click', async () => {
    const btn = byId('clearTelemetryBtn');
    if (!clearConfirmArmed) {
      clearConfirmArmed = true;
      btn.textContent = 'Click Again to Confirm Clear';
      setTimeout(() => {
        clearConfirmArmed = false;
        btn.textContent = 'Clear Local Telemetry';
      }, 4000);
      return;
    }
    clearConfirmArmed = false;
    btn.textContent = 'Clear Local Telemetry';
    await sendMsg({ type: 'FL_V2_TELEMETRY_CLEAR' });
    await refreshTelemetrySummary();
    setStatus('telemetryStatusBox', 'All local page scans, domain ledger entries, and caches cleared.', true);
  });

  /* ── Init ───────────────────────────────────────────────────────────────── */

  async function init() {
    const resp = await sendMsg({ type: 'FL_V2_SETTINGS_GET', includeSecrets: true });
    if (resp && resp.ok && resp.settings) {
      populateForm(resp.settings);
    }
    await refreshTelemetrySummary();
  }

  init();
})();

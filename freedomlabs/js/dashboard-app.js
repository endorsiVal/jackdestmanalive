/**
 * FreedomLabs Dashboard Application Entrypoint (`js/dashboard-app.js`)
 * Orchestrates the Pangram 4.0 shell (collapsible sidebar, 56px utility topbar,
 * Quick Model Selector, Examples menu, Connect AI modal, Theme toggle, Export/Share),
 * OAuth PKCE callbacks, landing-page handoff, and view lifecycle routing.
 */

import * as Constants from './constants.js';
import * as StoreMod from './store.js';
import * as Auth from './auth-connectors.js';
import * as Router from './model-router.js';
import * as UI from './ui-shared.js';
import { openConnectModal } from './modal-connect.js';
import { createView as createAskView } from './view-ask.js';
import { createView as createDetectView } from './view-detect.js';
import { createView as createHistoryView } from './view-history.js';
import { createView as createProofsView } from './view-proofs.js';
import { createView as createPluginsView } from './view-plugins.js';

const { el, clearEl, showToast, copyToClipboard, downloadFile } = UI;

const HANDOFF_STORAGE_KEY = 'freedomlabs_handoff';
const SIDEBAR_COLLAPSED_KEY = 'freedomlabs_v1_sidebar_collapsed';
const VALID_VIEWS = new Set(['ask', 'detect', 'history', 'proofs', 'plugins']);

const VIEW_TITLES = {
  ask: 'Question Anything',
  detect: 'Text Detection',
  history: 'Scan History',
  proofs: 'Lean 4 Proof Vault',
  plugins: 'Plugins & API'
};

const VIEW_FACTORIES = {
  ask: createAskView,
  detect: createDetectView,
  history: createHistoryView,
  proofs: createProofsView,
  plugins: createPluginsView
};

function parseHashRoute(rawHash) {
  const cleaned = String(rawHash || '').replace(/^#\/?/, '');
  if (!cleaned) return { viewId: null, params: new URLSearchParams() };
  const qIdx = cleaned.indexOf('?');
  const viewPart = (qIdx >= 0 ? cleaned.slice(0, qIdx) : cleaned).toLowerCase().trim();
  const paramStr = qIdx >= 0 ? cleaned.slice(qIdx + 1) : '';
  return {
    viewId: VALID_VIEWS.has(viewPart) ? viewPart : null,
    params: new URLSearchParams(paramStr)
  };
}

function consumeLandingHandoff() {
  try {
    const raw = sessionStorage.getItem(HANDOFF_STORAGE_KEY);
    if (!raw) return null;
    sessionStorage.removeItem(HANDOFF_STORAGE_KEY);
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object') return null;
    if (data.createdAt && Date.now() - Number(data.createdAt) > 10 * 60 * 1000) return null;
    return data;
  } catch {
    return null;
  }
}

function getScoreDotColor(score) {
  if (typeof score !== 'number') return 'var(--fl-ink-disabled)';
  if (score >= 80) return 'var(--fl-freedom-graph)';
  if (score >= 50) return 'var(--fl-bias-solid)';
  if (score >= 20) return 'var(--fl-propaganda-solid)';
  return 'var(--fl-censorship-solid)';
}

function applyTheme(theme) {
  const next = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', next);
  try {
    localStorage.setItem('freedomlabs_v1_theme', next);
  } catch {
    // Ignore storage errors
  }
  const label = document.getElementById('fl-theme-label');
  const btn = document.getElementById('fl-theme-toggle');
  if (label) label.textContent = next === 'dark' ? 'Light' : 'Dark';
  if (btn) btn.setAttribute('aria-label', next === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
}

async function bootDashboard() {
  const store = new StoreMod.FreedomLabsStore();
  await store.init();

  let settings = await store.getSettings();
  let freedomAiInterop = await StoreMod.detectFreedomAICredentials().catch(() => ({
    detected: false,
    source: 'none',
    providers: [],
    apiKeys: {}
  }));
  let providerStatus = Router.getProviderConnectionStatus(settings);

  // Sync theme with saved preference or current DOM attribute
  const domTheme = document.documentElement.getAttribute('data-theme');
  applyTheme(settings.theme || domTheme || 'light');

  // 1. Handle OAuth PKCE / Implicit Callbacks on Boot (OpenRouter & Google Gemini)
  let restoredAuthIntent = null;
  try {
    const oauthRes = await Auth.handleOAuthCallback({
      searchStr: window.location.search,
      hashStr: window.location.hash,
      workerBaseUrl: settings.workerProxy?.baseUrl || '',
      callbackUrl: window.location.origin + window.location.pathname
    });

    if (oauthRes?.handled) {
      if (oauthRes.ok && oauthRes.provider === 'openrouter' && oauthRes.key) {
        const nextModel = settings.selectedModelId === 'fl-truth-engine' ? 'fl-openrouter-free' : settings.selectedModelId;
        settings = await store.saveSettings({
          selectedModelId: nextModel,
          apiKeys: { ...(settings.apiKeys || {}), openrouter: oauthRes.key }
        });
        providerStatus = Router.getProviderConnectionStatus(settings);
        showToast('Connected OpenRouter account via S256 PKCE', 'success');
        restoredAuthIntent = Auth.consumeAuthIntent();
      } else if (oauthRes.ok && (oauthRes.provider === 'gemini' || oauthRes.provider === 'google') && oauthRes.accessToken) {
        const expiresAt = Date.now() + Math.max(60, Number(oauthRes.expiresIn || 3600)) * 1000;
        settings = await store.saveSettings({
          selectedModelId: settings.selectedModelId === 'fl-truth-engine' ? 'fl-gemini-2.5-flash' : settings.selectedModelId,
          googleOAuth: {
            ...(settings.googleOAuth || {}),
            accessToken: oauthRes.accessToken,
            expiresAt
          }
        });
        providerStatus = Router.getProviderConnectionStatus(settings);
        showToast('Connected Google Gemini via OAuth 2.0', 'success');
        restoredAuthIntent = Auth.consumeAuthIntent();
      } else if (oauthRes.error) {
        showToast(`OAuth sign-in notice: ${oauthRes.error}`, 'warning');
      }
    }
  } catch (err) {
    showToast(`OAuth callback error: ${err.message}`, 'warning');
  }

  // DOM References
  const shellEl = document.getElementById('fl-app-shell');
  const sidebarEl = document.getElementById('fl-sidebar');
  const collapseBtn = document.getElementById('fl-sidebar-collapse');
  const mobileMenuBtn = document.getElementById('fl-mobile-menu-btn');
  const drawerBackdrop = document.getElementById('fl-drawer-backdrop');
  const topbarTitleEl = document.getElementById('fl-topbar-title');
  const topbarNewBtn = document.getElementById('fl-topbar-new-btn');
  const quickNewAskBtn = document.getElementById('fl-quick-new-ask');
  const viewportEl = document.getElementById('fl-main-viewport');
  const historyCountEl = document.getElementById('fl-history-count');
  const recentListEl = document.getElementById('fl-sidebar-recent');
  const sidebarModelNameEl = document.getElementById('fl-sidebar-model-name');
  const sidebarModelSubEl = document.getElementById('fl-sidebar-model-sub');
  const sidebarRouterCard = document.getElementById('fl-sidebar-router-card');
  const sidebarConnectBtn = document.getElementById('fl-sidebar-connect-btn');
  const themeToggleBtn = document.getElementById('fl-theme-toggle');
  const modelPillBtn = document.getElementById('fl-model-pill');
  const modelPopoverEl = document.getElementById('fl-model-popover');
  const topbarModelLabelEl = document.getElementById('fl-topbar-model-label');
  const examplesBtn = document.getElementById('fl-examples-btn');
  const examplesPopoverEl = document.getElementById('fl-examples-popover');
  const topbarConnectBtn = document.getElementById('fl-topbar-connect-btn');
  const topbarConnectLabelEl = document.getElementById('fl-topbar-connect-label');
  const topbarExportBtn = document.getElementById('fl-topbar-export-btn');
  const srAnnouncerEl = document.getElementById('fl-sr-announcer');

  let activeViewId = 'ask';
  let activeViewInstance = null;
  const viewCache = new Map();

  function announce(msg) {
    if (srAnnouncerEl) srAnnouncerEl.textContent = msg;
  }

  function closePopovers() {
    if (modelPopoverEl) modelPopoverEl.hidden = true;
    if (modelPillBtn) modelPillBtn.setAttribute('aria-expanded', 'false');
    if (examplesPopoverEl) examplesPopoverEl.hidden = true;
    if (examplesBtn) examplesBtn.setAttribute('aria-expanded', 'false');
  }

  function setMobileDrawer(open) {
    if (!shellEl) return;
    shellEl.classList.toggle('fl-mobile-drawer-open', open);
    if (mobileMenuBtn) mobileMenuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  function updateModelAndConnectUI() {
    providerStatus = Router.getProviderConnectionStatus(settings);
    const catalog = Constants.FREEDOMLABS_MODEL_CATALOG || [];
    const curModel = catalog.find((m) => m.id === settings.selectedModelId) || catalog[0] || {
      id: 'fl-truth-engine',
      name: 'FreedomLabs Truth Engine',
      shortName: 'Truth Engine (Lean 4)'
    };

    if (topbarModelLabelEl) topbarModelLabelEl.textContent = curModel.shortName || curModel.name;
    if (sidebarModelNameEl) sidebarModelNameEl.textContent = curModel.shortName || curModel.name;

    const cloudProviders = Array.isArray(providerStatus.cloudProviders)
      ? providerStatus.cloudProviders
      : (providerStatus.connectedProviders || []).filter((p) => p !== 'freedomlabs-truth');
    const connCount = cloudProviders.length;
    if (sidebarModelSubEl) {
      sidebarModelSubEl.textContent = connCount > 0
        ? `${connCount} Cloud Provider${connCount === 1 ? '' : 's'} Connected`
        : 'Truth Engine Ready · Lean 4 Live';
    }

    if (topbarConnectBtn && topbarConnectLabelEl) {
      topbarConnectBtn.classList.toggle('is-connected', connCount > 0);
      topbarConnectLabelEl.textContent = connCount > 0
        ? `${connCount} AI Connected`
        : 'Connect AI';
    }
  }

  function renderModelPopover() {
    if (!modelPopoverEl) return;
    clearEl(modelPopoverEl);
    const catalog = Constants.FREEDOMLABS_MODEL_CATALOG || [];
    const readyIds = new Set(providerStatus.readyModelIds || ['fl-truth-engine']);

    const groups = [
      { key: 'builtin', label: 'Built-in Zero-Config' },
      { key: 'free-pool', label: 'Free Anti-429 Cloud Pool' },
      { key: 'frontier', label: 'Frontier & Uncensored' },
      { key: 'bridge', label: 'Local / Custom Bridge' }
    ];

    for (const grp of groups) {
      const models = catalog.filter((m) => m.category === grp.key);
      if (!models.length) continue;
      modelPopoverEl.appendChild(el('div', { className: 'fl-popover-group-label', textContent: grp.label }));

      for (const m of models) {
        const isSel = settings.selectedModelId === m.id;
        const isReady = m.id === 'fl-truth-engine' || readyIds.has(m.id);
        modelPopoverEl.appendChild(el('button', {
          type: 'button',
          role: 'option',
          'aria-selected': isSel ? 'true' : 'false',
          className: `fl-popover-item ${isSel ? 'is-selected' : ''}`,
          onClick: async () => {
            closePopovers();
            await ctx.updateSettings({ selectedModelId: m.id });
            if (!isReady) {
              showToast(`${m.shortName || m.name} selected (will auto-fallback to Truth Engine until key is added)`, 'info');
            } else {
              showToast(`Switched active model to ${m.shortName || m.name}`, 'success');
            }
          }
        }, [
          el('div', { className: 'fl-popover-item-meta' }, [
            el('strong', { textContent: m.shortName || m.name }),
            el('span', { className: 'fl-popover-item-sub', textContent: m.vendor || m.provider })
          ]),
          el('span', {
            className: `fl-badge fl-badge-xs ${isReady ? 'fl-badge-high' : 'fl-badge-lean'}`,
            textContent: isReady ? 'Ready' : 'Add Key'
          })
        ]));
      }
    }

    modelPopoverEl.appendChild(el('div', { className: 'fl-popover-sep' }));
    modelPopoverEl.appendChild(el('button', {
      type: 'button',
      className: 'fl-popover-item',
      onClick: () => {
        closePopovers();
        ctx.openConnectModal();
      }
    }, [
      el('strong', { style: { color: 'var(--fl-orange-text)' }, textContent: '⚡ Connect AI Accounts & Keys…' })
    ]));
  }

  function renderExamplesPopover() {
    if (!examplesPopoverEl) return;
    clearEl(examplesPopoverEl);

    examplesPopoverEl.appendChild(el('div', { className: 'fl-popover-group-label', textContent: 'Question Anything Research Prompts' }));
    for (const item of (Constants.ASK_SAMPLES || []).slice(0, 4)) {
      examplesPopoverEl.appendChild(el('button', {
        type: 'button',
        role: 'menuitem',
        className: 'fl-popover-item',
        onClick: () => {
          closePopovers();
          ctx.navigate('ask', { prompt: item.prompt, autoRun: true });
        }
      }, [
        el('div', { className: 'fl-popover-item-meta' }, [
          el('strong', { textContent: item.label }),
          el('span', { className: 'fl-popover-item-sub', textContent: item.category })
        ])
      ]));
    }

    examplesPopoverEl.appendChild(el('div', { className: 'fl-popover-sep' }));
    examplesPopoverEl.appendChild(el('div', { className: 'fl-popover-group-label', textContent: 'Text Detection Presets' }));
    for (const s of (Constants.DETECT_SAMPLES || []).slice(0, 5)) {
      examplesPopoverEl.appendChild(el('button', {
        type: 'button',
        role: 'menuitem',
        className: 'fl-popover-item',
        onClick: () => {
          closePopovers();
          ctx.navigate('detect', { sampleId: s.id, autoRun: true });
        }
      }, [
        el('div', { className: 'fl-popover-item-meta' }, [
          el('strong', { textContent: s.title }),
          el('span', { className: 'fl-popover-item-sub', textContent: s.label })
        ])
      ]));
    }
  }

  async function refreshHistoryCounts() {
    const [scans, convs] = await Promise.all([
      store.listScans().catch(() => []),
      store.listConversations().catch(() => [])
    ]);
    const total = scans.length + convs.length;
    if (historyCountEl) historyCountEl.textContent = String(total);

    if (recentListEl) {
      clearEl(recentListEl);
      const merged = [
        ...convs.map((c) => {
          const lastTurn = c.turns?.[c.turns.length - 1];
          const att = lastTurn?.attempts?.[lastTurn.activeAttemptIndex ?? 0];
          const score = att?.audit?.freedomReport?.freedomScore ?? att?.audit?.freedomScore ?? null;
          return {
            id: c.id,
            kind: 'ask',
            title: c.title || 'Inquiry',
            ts: c.updatedAt || c.createdAt || 0,
            score
          };
        }),
        ...scans.map((s) => {
          const isInsuff = Boolean(s.report?.insufficientInput || s.bandId === 'insufficient_input');
          return {
            id: s.id,
            kind: 'detect',
            title: s.title || s.excerpt || 'Text Scan',
            ts: s.createdAt || 0,
            score: isInsuff ? null : (typeof s.freedomScore === 'number' ? s.freedomScore : (s.report?.freedomScore ?? null))
          };
        })
      ]
        .sort((a, b) => b.ts - a.ts)
        .slice(0, 5);

      for (const item of merged) {
        recentListEl.appendChild(el('button', {
          type: 'button',
          role: 'listitem',
          className: 'fl-recent-item',
          title: item.title,
          onClick: () => {
            setMobileDrawer(false);
            if (item.kind === 'ask') ctx.navigate('ask', { conversationId: item.id });
            else ctx.navigate('detect', { scanId: item.id });
          }
        }, [
          el('span', { className: 'fl-dot', style: { backgroundColor: getScoreDotColor(item.score) } }),
          el('span', { className: 'fl-recent-title', textContent: item.title }),
          item.score != null
            ? el('span', { className: 'fl-recent-score', textContent: `${Math.round(item.score)}%` })
            : null
        ]));
      }
    }
  }

  function updateActiveNavChrome(viewId) {
    document.querySelectorAll('.fl-nav-item[data-view]').forEach((link) => {
      const isMatch = link.dataset.view === viewId;
      link.classList.toggle('is-active', isMatch);
      if (isMatch) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
    if (topbarTitleEl) topbarTitleEl.textContent = VIEW_TITLES[viewId] || 'FreedomLabs';
    if (topbarNewBtn) {
      topbarNewBtn.title = viewId === 'detect' ? 'New Text Detection Scan' : 'New Inquiry';
      topbarNewBtn.setAttribute('aria-label', topbarNewBtn.title);
    }
  }

  async function mountView(viewId, payload = {}, { updateHash = true } = {}) {
    const safeId = VALID_VIEWS.has(viewId) ? viewId : 'ask';
    activeViewId = safeId;
    document.body.dataset.activeView = safeId;
    setMobileDrawer(false);
    closePopovers();
    updateActiveNavChrome(safeId);

    if (updateHash && window.location.hash !== `#${safeId}`) {
      try {
        history.replaceState(null, '', `${window.location.pathname}#${safeId}`);
      } catch {
        window.location.hash = `#${safeId}`;
      }
    }

    if (activeViewInstance && typeof activeViewInstance.unmount === 'function') {
      activeViewInstance.unmount();
    }

    let instance = viewCache.get(safeId);
    if (!instance) {
      instance = VIEW_FACTORIES[safeId](ctx);
      viewCache.set(safeId, instance);
    } else if (typeof instance.update === 'function') {
      instance.update(ctx);
    }

    activeViewInstance = instance;
    clearEl(viewportEl);
    await instance.mount(viewportEl, payload);
    announce(`Opened ${VIEW_TITLES[safeId]}`);
  }

  const ctx = {
    store,
    get settings() {
      return settings;
    },
    get providerStatus() {
      return providerStatus;
    },
    get freedomAiInterop() {
      return freedomAiInterop;
    },
    navigate(viewId, payload = {}) {
      mountView(viewId, payload, { updateHash: true });
    },
    openConnectModal(options = {}) {
      return openConnectModal(ctx, options);
    },
    async updateSettings(patch) {
      settings = await store.saveSettings(patch);
      providerStatus = Router.getProviderConnectionStatus(settings);
      if (patch && typeof patch.theme === 'string') {
        applyTheme(settings.theme);
      }
      updateModelAndConnectUI();
      if (activeViewInstance && typeof activeViewInstance.update === 'function') {
        activeViewInstance.update(ctx);
      }
      return settings;
    },
    refreshHistoryCounts
  };

  // Multi-tab sync
  store.onSync(async (msg) => {
    if (msg?.type === 'settings') {
      settings = await store.getSettings();
      applyTheme(settings.theme);
      updateModelAndConnectUI();
      if (activeViewInstance && typeof activeViewInstance.update === 'function') {
        activeViewInstance.update(ctx);
      }
    } else {
      await refreshHistoryCounts();
    }
  });

  // Restore desktop collapsed sidebar preference
  try {
    if (localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === '1' && sidebarEl && collapseBtn) {
      sidebarEl.classList.add('is-collapsed');
      collapseBtn.setAttribute('aria-expanded', 'false');
    }
  } catch {
    // Ignore
  }

  // Bind Sidebar Collapse Toggle
  collapseBtn?.addEventListener('click', () => {
    if (!sidebarEl) return;
    const collapsed = sidebarEl.classList.toggle('is-collapsed');
    collapseBtn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
    try {
      localStorage.setItem(SIDEBAR_COLLAPSED_KEY, collapsed ? '1' : '0');
    } catch {
      // Ignore
    }
  });

  // Mobile drawer open/close
  mobileMenuBtn?.addEventListener('click', () => {
    const isOpen = shellEl?.classList.contains('fl-mobile-drawer-open');
    setMobileDrawer(!isOpen);
  });
  drawerBackdrop?.addEventListener('click', () => setMobileDrawer(false));

  // Primary Nav Links
  document.querySelectorAll('.fl-nav-item[data-view]').forEach((link) => {
    link.addEventListener('click', (e) => {
      if (e.target.closest('#fl-quick-new-ask')) return;
      e.preventDefault();
      const targetView = link.dataset.view;
      mountView(targetView, {}, { updateHash: true });
    });
  });

  // Quick "+" New Inquiry on Question Anything nav row
  const triggerNewAsk = (e) => {
    e.preventDefault();
    e.stopPropagation();
    mountView('ask', { reset: true }, { updateHash: true });
  };
  quickNewAskBtn?.addEventListener('click', triggerNewAsk);
  quickNewAskBtn?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') triggerNewAsk(e);
  });

  // Topbar "+" New button
  topbarNewBtn?.addEventListener('click', () => {
    if (activeViewId === 'detect') {
      mountView('detect', { reset: true }, { updateHash: true });
    } else {
      mountView('ask', { reset: true }, { updateHash: true });
    }
  });

  // Sidebar & Topbar Connect AI triggers
  sidebarRouterCard?.addEventListener('click', () => ctx.openConnectModal());
  sidebarConnectBtn?.addEventListener('click', () => ctx.openConnectModal());
  topbarConnectBtn?.addEventListener('click', () => ctx.openConnectModal());

  // Theme Toggle
  themeToggleBtn?.addEventListener('click', async () => {
    const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    await ctx.updateSettings({ theme: next });
  });

  // Quick Model Selector Popover
  modelPillBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    const willOpen = modelPopoverEl.hidden;
    closePopovers();
    if (willOpen) {
      renderModelPopover();
      modelPopoverEl.hidden = false;
      modelPillBtn.setAttribute('aria-expanded', 'true');
    }
  });

  // Examples Popover
  examplesBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    const willOpen = examplesPopoverEl.hidden;
    closePopovers();
    if (willOpen) {
      renderExamplesPopover();
      examplesPopoverEl.hidden = false;
      examplesBtn.setAttribute('aria-expanded', 'true');
    }
  });

  // Export / Share Action
  topbarExportBtn?.addEventListener('click', () => {
    if (activeViewInstance && typeof activeViewInstance.getActiveExport === 'function') {
      const exp = activeViewInstance.getActiveExport();
      if (exp && exp.markdown) {
        downloadFile(exp.filename, exp.markdown, 'text/markdown;charset=utf-8');
        showToast('Exported Markdown audit report', 'success');
        return;
      }
    }
    copyToClipboard(window.location.href, 'Copied shareable dashboard link');
  });

  // Global outside-click & Escape close for popovers / mobile drawer
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.fl-popover-anchor')) closePopovers();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closePopovers();
      setMobileDrawer(false);
    }
  });

  // Hash navigation sync
  window.addEventListener('hashchange', () => {
    const parsed = parseHashRoute(window.location.hash);
    if (parsed.viewId && parsed.viewId !== activeViewId) {
      const payload = {};
      if (parsed.params.get('prompt')) {
        payload.prompt = parsed.params.get('prompt');
        payload.autoRun = true;
      }
      if (parsed.params.get('text')) {
        payload.text = parsed.params.get('text');
        payload.autoRun = true;
      }
      if (parsed.params.get('sample')) {
        payload.sampleId = parsed.params.get('sample');
        payload.autoRun = true;
      }
      mountView(parsed.viewId, payload, { updateHash: false });
    }
  });

  updateModelAndConnectUI();
  await refreshHistoryCounts();

  // 2. Resolve Initial Route & Seamless Landing Handoff
  const handoff = consumeLandingHandoff();
  const urlSearch = new URLSearchParams(window.location.search);
  const hashParsed = parseHashRoute(window.location.hash);

  let initialView = 'ask';
  let initialPayload = {};

  if (restoredAuthIntent && restoredAuthIntent.prompt) {
    initialView = VALID_VIEWS.has(restoredAuthIntent.view) ? restoredAuthIntent.view : 'ask';
    initialPayload = { prompt: restoredAuthIntent.prompt, autoRun: true };
  } else if (handoff && (handoff.mode === 'detect' || handoff.mode === 'ask')) {
    initialView = handoff.mode;
    if (handoff.mode === 'detect') {
      initialPayload = {
        text: handoff.text || handoff.q || '',
        title: handoff.title || '',
        promptContext: handoff.promptContext || '',
        sourceType: 'landing_handoff',
        autoRun: true
      };
    } else {
      initialPayload = {
        prompt: handoff.prompt || handoff.q || '',
        autoRun: true
      };
    }
    // Strip transient ?mode=&q= params cleanly once consumed
    try {
      history.replaceState(null, '', `${window.location.pathname}#${initialView}`);
    } catch {
      // Ignore
    }
  } else {
    const qMode = (urlSearch.get('mode') || urlSearch.get('view') || '').toLowerCase();
    const qText = urlSearch.get('q') || urlSearch.get('prompt') || urlSearch.get('text') || '';
    const qSample = urlSearch.get('sample') || hashParsed.params.get('sample') || '';
    const hPrompt = hashParsed.params.get('prompt') || '';
    const hText = hashParsed.params.get('text') || '';

    if (VALID_VIEWS.has(qMode)) initialView = qMode;
    else if (hashParsed.viewId) initialView = hashParsed.viewId;

    if (initialView === 'detect') {
      if (qSample) initialPayload = { sampleId: qSample, autoRun: true };
      else if (qText || hText) initialPayload = { text: qText || hText, autoRun: true };
    } else if (initialView === 'ask' && (qText || hPrompt)) {
      initialPayload = { prompt: qText || hPrompt, autoRun: true };
    }

    if (urlSearch.has('mode') || urlSearch.has('q') || urlSearch.has('prompt') || urlSearch.has('view')) {
      try {
        history.replaceState(null, '', `${window.location.pathname}#${initialView}`);
      } catch {
        // Ignore
      }
    }
  }

  await mountView(initialView, initialPayload, { updateHash: true });

  // Gentle notification if same-origin FreedomAI credentials can be 1-click imported
  const bootCloudProviders = Array.isArray(providerStatus.cloudProviders)
    ? providerStatus.cloudProviders
    : (providerStatus.connectedProviders || []).filter((p) => p !== 'freedomlabs-truth');
  const hasOwnKeys = bootCloudProviders.length > 0;
  if (freedomAiInterop?.detected && !hasOwnKeys && !settings.freedomAiInteropDismissed && !settings.freedomAiAutoSyncedAt) {
    showToast(`Detected ${freedomAiInterop.providers.length} saved FreedomAI provider key(s) — click Connect AI to 1-click import!`, 'info', 5200);
  }
}

bootDashboard().catch((err) => {
  const vp = document.getElementById('fl-main-viewport');
  if (vp) {
    clearEl(vp);
    vp.appendChild(el('div', { className: 'fl-empty-state', style: { margin: 'auto' } }, [
      el('h3', { textContent: 'Dashboard failed to initialize' }),
      el('p', { textContent: err?.message || 'Unexpected startup error' })
    ]));
  }
});

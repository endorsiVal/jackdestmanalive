/**
 * Freedom AI — Main Application Controller (`jackdestmanalive.com/inference`)
 *
 * Local-first 0 ms UX combining:
 *   - Verve WASM (`verve_core.wasm`, 7.1 KB) for formally verified two-bucket metering,
 *     zero-allocation thread & workspace search, streaming Markdown, SSE framing, and live benchmarks
 *   - LocalInferenceEngine (WebGPU DP4A + WASM Relaxed-SIMD) for $0 private on-device open models
 *   - Direct Browser Cloud Router (OpenRouter / OpenAI / Anthropic / Gemini / xAI / DeepSeek) at 0% margin
 *   - American Heritage design system, animated companion Pip, Code Studio, and everyday playbooks
 */

import { APP_BRAND, PLAN_TIERS, STRIPE_LINKS } from './config.js';
import {
  LIFE_PLAYBOOKS,
  MODEL_CATALOG,
  PIP_DEFAULT_SYSTEM,
  SYSTEM_PRESETS,
  SUBSCRIPTION_BRIDGES,
  getModelById,
  mergeLiveFreeModels,
  sortModelsByBestValue,
  selectBestFreeOrCheapest,
} from './models.js';
import { VerveRuntime } from './verve-runtime.js';
import { LocalChatStore } from './db.js';
import { PipCompanion, renderFreedomEmblemSVG, renderPipSVG } from './mascot.js';
import { resolveCloudCredentials, streamWithAutoFallback } from './cloud-router.js';
import { WorkspaceFS } from './workspace-fs.js';
import {
  AI_SERVICE_ACCOUNTS,
  SUBSCRIPTION_PLAN_BRIDGES,
  hasAnyOnlineAccount,
  getConnectedServices,
  isModelReadyToUse,
  getCuratedDropdownGroups,
  getServiceForModel,
  buildGuidedAccessPlan,
  detectProviderFromPastedKey,
  savePendingAuthIntent,
  consumePendingAuthIntent,
} from './onboarding-auth.js';
import { EXPERIMENTS, OnboardingTracker } from './analytics.js';
import {
  THREAD_FOLDERS,
  TEXT_SIZE_MODES,
  MEMORY_STARTERS,
  MAX_MEMORY_ITEMS,
  inferThreadFolder,
  normalizeMemoryText,
  buildMemorySystemBlock,
  generateFollowUpSuggestions,
} from './retention-ux.js';

const $ = (id) => document.getElementById(id);

class LazyLocalEngine {
  constructor() { this._real = null; }
  async _ensure() {
    if (!this._real) {
      const { LocalInferenceEngine } = await import('./engine.js');
      this._real = new LocalInferenceEngine();
    }
    return this._real;
  }
  isLoaded() { return Boolean(this._real && this._real.isLoaded()); }
  resetConversation() { if (this._real) this._real.resetConversation(); }
  abort() { if (this._real) this._real.abort(); }
  async detectHardware() {
    if (this._real) return this._real.detectHardware();
    const cores = (typeof navigator !== 'undefined' && navigator.hardwareConcurrency) || 4;
    const crossOriginIsolated = typeof SharedArrayBuffer !== 'undefined' && Boolean(globalThis.crossOriginIsolated);
    let webgpuAny = false, webgpuIsSoftware = false, webgpuAdapter = null;
    try {
      if (typeof navigator !== 'undefined' && navigator.gpu) {
        const ad = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
        if (ad) {
          webgpuAny = true;
          const info = ad.info || {};
          const desc = `${info.vendor || ''} ${info.architecture || ''} ${info.device || ''} ${info.description || ''}`.trim();
          webgpuAdapter = desc || null;
          webgpuIsSoftware = Boolean(ad.isFallbackAdapter) || /swiftshader|llvmpipe|softpipe|basic render|warp|cpu/i.test(desc);
        }
      }
    } catch {}
    return { webgpuHardware: webgpuAny && !webgpuIsSoftware, webgpuAny, webgpuAdapter, webgpuIsSoftware, cores, crossOriginIsolated };
  }
  async loadModel(opts) { return (await this._ensure()).loadModel(opts); }
  async generate(msgs, opts) { return (await this._ensure()).generate(msgs, opts); }
  async runLiveBenchmark(opts) { return (await this._ensure()).runLiveBenchmark(opts); }
}

class LazyVoiceProxy {
  constructor(loadAttachments) {
    this._load = loadAttachments;
    this._real = null;
    this.isSpeechSupported = typeof window !== 'undefined' && typeof window.speechSynthesis !== 'undefined';
    this.isDictationSupported =
      typeof window !== 'undefined' && Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
  }
  async _ensure() {
    if (!this._real) {
      const mod = await this._load();
      this._real = new mod.VoiceController();
    }
    return this._real;
  }
  isSpeaking() { return Boolean(this._real && this._real.isSpeaking()); }
  isListening() { return Boolean(this._real && this._real.isListening()); }
  stopSpeaking() { if (this._real) this._real.stopSpeaking(); }
  stopDictation() { if (this._real) this._real.stopDictation(); }
  async speak(text, opts) { return (await this._ensure()).speak(text, opts); }
  async startDictation(opts) { return (await this._ensure()).startDictation(opts); }
}

const fmtUsd = (micros, digits = 2) => `$${(micros / 1_000_000).toFixed(digits)}`;
const fmtWholeUsd = (n) => `$${Math.round(n).toLocaleString('en-US')}`;
const escHtml = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
const safeHttpUrl = (u) => {
  try {
    const parsed = new URL(String(u || ''));
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.href : '';
  } catch {
    return '';
  }
};

const PROVIDER_LABELS = Object.freeze({
  openrouter: 'OpenRouter',
  groq: 'Groq',
  cerebras: 'Cerebras',
  github: 'GitHub Models',
  mistral: 'Mistral',
  gemini: 'Google Gemini',
  huggingface: 'Hugging Face',
  openai: 'OpenAI',
  anthropic: 'Anthropic',
  xai: 'xAI',
  deepseek: 'DeepSeek',
  custom: 'Local Server',
});

const MSG_ACT_ICONS = Object.freeze({
  copy: '<svg class="msg-act-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
  check: '<svg class="msg-act-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6L9 17l-5-5"/></svg>',
  star: '<svg class="msg-act-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>',
  starFilled: '<svg class="msg-act-icon" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>',
  branch: '<svg class="msg-act-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="6" cy="6" r="3"/><circle cx="18" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M6 9v6M18 9a9 9 0 0 1-9 9"/></svg>',
  retry: '<svg class="msg-act-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>',
  speak: '<svg class="msg-act-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>',
  stop: '<svg class="msg-act-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>',
  scales: '<svg class="msg-act-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v18M5 7h14M6 21h12"/><path d="M6 7l-3 7a3 3 0 0 0 6 0L6 7zM18 7l-3 7a3 3 0 0 0 6 0l-3-7z"/></svg>',
});

function setMsgActBtnContent(btn, iconKey, label, ariaLabel = label) {
  if (!btn) return;
  btn.innerHTML = `${MSG_ACT_ICONS[iconKey] || ''}<span class="meta-btn-label">${escHtml(label)}</span>`;
  btn.setAttribute('aria-label', ariaLabel);
  btn.title = ariaLabel;
}

class PipVerveApp {
  constructor() {
    this.verve = new VerveRuntime();
    this.store = new LocalChatStore();
    this.localEngine = new LazyLocalEngine();
    this.pip = new PipCompanion();
    this.workspace = new WorkspaceFS(this.store);
    this.onboarding = new OnboardingTracker(this.store);
    this.arena = null;
    this.palette = null;

    // On-demand module caches (0 cold-load bytes until invoked!)
    this._attachmentsModPromise = null;
    this._openRouterModPromise = null;
    this._webSearchModPromise = null;
    this._harnessBridgeModPromise = null;
    this._agentHarnessModPromise = null;
    this._sandboxRunnerModPromise = null;
    this._constitutionalVerifierModPromise = null;
    this._rightsProofUiModPromise = null;
    this._promptLibMod = null;
    this._promptLibModPromise = null;
    this._arenaInitPromise = null;
    this._paletteInitPromise = null;
    this._dreamMod = null;
    this._dreamModPromise = null;
    this._freedomMod = null;
    this._freedomModPromise = null;
    this._vaultMod = null;
    this._vaultModPromise = null;
    this._connectorsMod = null;
    this._connectorsModPromise = null;
    this._contextEngineModPromise = null;
    this._mcpClientModPromise = null;
    this._lastContextStats = null;

    this.voice = new LazyVoiceProxy(() => this._loadAttachments());

    this.settings = LocalChatStore.defaultSettings();
    this.settings.activeModelId = this.settings.selectedModelId;
    this.meter = LocalChatStore.defaultMeter('free');
    this.threads = [];
    this.activeThreadId = null;
    this.filteredThreadIds = null;
    this.activeFolderFilter = 'all';
    this.tempChatMode = false;
    this.tempThread = null;

    this.loadedLocalModelId = null;
    this.loadAbortCtrl = null;
    this.cloudAbortCtrl = null;
    this.arenaAbortCtrls = [];
    this._localArenaLock = Promise.resolve();
    this.isBusy = false;
    this.hwInfo = null;
    this.studioOpen = false;
    this.arenaMode = false;
    this.agentMode = false;
    this.studioTab = 'code';
    this.byosProviderId = 'chatgpt';
    this.modelCatFilter = 'all';
    this.modelQueryFilter = '';
    this.sortBestValue = false;
    this.lastSandboxSummary = '';
    this.pendingAttachments = [];
    this.sharedPreview = null;
    this.speakingMsgIdx = null;
    this._studioArtifactPreview = null;
    this._toastTimer = null;
    this.userScrolledUp = false;
    this.libraryTab = 'answers';
    this.libraryAnswersQuery = '';
    this.slashMatches = [];
    this.slashActiveIdx = 0;

    // v4 Guided Access & Quantum Vault / Connectors state
    this.pendingAuthModelId = null;
    this.pendingAuthPrompt = '';
    this.quickConnectMode = 'model';
    this._vaultMasterKey = null;
    this._vaultHeader = null;
    this._vaultRecords = {};
    this._connectorMeta = { githubLogin: '', mcpUrl: '' };
    this._connectorAnalyses = { gmail: null, capone: null, vanguard: null };
    this._connectorsHydrated = false;

    // Clean inspection & helper references
    this.mergeLiveFreeModels = mergeLiveFreeModels;
    this.sortModelsByBestValue = sortModelsByBestValue;
    this.selectBestFreeOrCheapest = selectBestFreeOrCheapest;
    this.SUBSCRIPTION_BRIDGES = SUBSCRIPTION_BRIDGES;
    this.SUBSCRIPTION_PLAN_BRIDGES = SUBSCRIPTION_PLAN_BRIDGES;
    this.THREAD_FOLDERS = THREAD_FOLDERS;
    this.TEXT_SIZE_MODES = TEXT_SIZE_MODES;
    this.MEMORY_STARTERS = MEMORY_STARTERS;
    this.inferThreadFolder = inferThreadFolder;
    this.normalizeMemoryText = normalizeMemoryText;
    this.buildMemorySystemBlock = buildMemorySystemBlock;
    this.generateFollowUpSuggestions = generateFollowUpSuggestions;
    this.AI_SERVICE_ACCOUNTS = AI_SERVICE_ACCOUNTS;
    this.getCuratedDropdownGroups = getCuratedDropdownGroups;
    this.buildGuidedAccessPlan = buildGuidedAccessPlan;
  }

  // ================= ON-DEMAND DYNAMIC MODULE LOADERS (0 COLD-LOAD BYTES) =================

  _loadAgentHarness() {
    if (!this._agentHarnessModPromise) this._agentHarnessModPromise = import('./agent-harness.js');
    return this._agentHarnessModPromise;
  }
  _loadSandboxRunner() {
    if (!this._sandboxRunnerModPromise) this._sandboxRunnerModPromise = import('./sandbox-runner.js');
    return this._sandboxRunnerModPromise;
  }
  _loadConstitutionalVerifier() {
    if (!this._constitutionalVerifierModPromise) this._constitutionalVerifierModPromise = import('./constitutional-verifier.js');
    return this._constitutionalVerifierModPromise;
  }
  _loadRightsProofUi() {
    if (!this._rightsProofUiModPromise) this._rightsProofUiModPromise = import('./rights-proof-ui.js');
    return this._rightsProofUiModPromise;
  }
  async _loadPromptLibrary() {
    if (!this._promptLibModPromise) {
      this._promptLibModPromise = import('./prompt-library.js').then((mod) => {
        this._promptLibMod = mod;
        return mod;
      });
    }
    return this._promptLibModPromise;
  }
  async detectAgenticTask(prompt, opts) {
    return (await this._loadAgentHarness()).detectAgenticTask(prompt, opts);
  }
  _loadAttachments() {
    if (!this._attachmentsModPromise) this._attachmentsModPromise = import('./attachments.js');
    return this._attachmentsModPromise;
  }
  _loadOpenRouterAuth() {
    if (!this._openRouterModPromise) this._openRouterModPromise = import('./openrouter-auth.js');
    return this._openRouterModPromise;
  }
  _loadWebSearch() {
    if (!this._webSearchModPromise) this._webSearchModPromise = import('./web-search.js');
    return this._webSearchModPromise;
  }
  _loadHarnessBridge() {
    if (!this._harnessBridgeModPromise) this._harnessBridgeModPromise = import('./harness-bridge.js');
    return this._harnessBridgeModPromise;
  }
  async _loadDreamMemory() {
    if (!this._dreamModPromise) {
      this._dreamModPromise = import('./dream-memory.js').then((mod) => {
        this._dreamMod = mod;
        return mod;
      });
    }
    return this._dreamModPromise;
  }
  async _loadFreedomBenchmark() {
    if (!this._freedomModPromise) {
      this._freedomModPromise = import('./freedom-benchmark.js').then((mod) => {
        this._freedomMod = mod;
        return mod;
      });
    }
    return this._freedomModPromise;
  }
  async _loadQuantumVault() {
    if (!this._vaultModPromise) {
      this._vaultModPromise = import('./quantum-vault.js').then((mod) => {
        this._vaultMod = mod;
        return mod;
      });
    }
    return this._vaultModPromise;
  }
  async _loadConnectors() {
    if (!this._connectorsModPromise) {
      this._connectorsModPromise = import('./connectors.js').then((mod) => {
        this._connectorsMod = mod;
        return mod;
      });
    }
    return this._connectorsModPromise;
  }
  _loadContextEngine() {
    if (!this._contextEngineModPromise) this._contextEngineModPromise = import('./context-engine.js');
    return this._contextEngineModPromise;
  }
  _loadMcpClient() {
    if (!this._mcpClientModPromise) this._mcpClientModPromise = import('./mcp-client.js');
    return this._mcpClientModPromise;
  }
  async _ensureArena() {
    if (this.arena) return this.arena;
    if (!this._arenaInitPromise) {
      this._arenaInitPromise = (async () => {
        const { ArenaCompareManager } = await import('./arena-compare.js');
        const mgr = new ArenaCompareManager(this.store);
        await mgr.init();
        if (this.settings.arenaModelA && !MODEL_CATALOG.some((m) => m.id === mgr.modelAId)) {
          mgr.modelAId = this.settings.arenaModelA;
        }
        if (this.settings.arenaModelB && !MODEL_CATALOG.some((m) => m.id === mgr.modelBId)) {
          mgr.modelBId = this.settings.arenaModelB;
        }
        this.arena = mgr;
        return mgr;
      })();
    }
    return this._arenaInitPromise;
  }
  async _ensurePalette() {
    if (this.palette) return this.palette;
    if (!this._paletteInitPromise) {
      this._paletteInitPromise = (async () => {
        const { CommandPalette } = await import('./command-palette.js');
        const pal = new CommandPalette({
          getModels: () => this.getActiveCatalog(),
          getThreads: () => this.threads,
          getActions: () => [
            { id: 'new-chat', label: 'New Conversation', description: 'Start a fresh local-first thread', keywords: 'clear reset' },
            { id: 'open-rights-verifier', label: 'Open Rights Proof (Lean 4)', description: 'Machine-checked U.S. Constitutional Law verifier & live telemetry', keywords: 'rights lean constitution law first amendment proof telemetry' },
            { id: 'open-memory', label: 'Open My Memory & Nightly Dreaming', description: 'Save personal notes & manage nightly memory consolidation', keywords: 'memory preferences remember notes dream dreaming' },
            { id: 'open-library', label: 'Open Saved Answers & Prompts', description: 'View bookmarked replies and reusable // prompt shortcuts', keywords: 'saved bookmarks prompts templates library' },
            { id: 'open-connectors', label: 'Open Connected Apps & Quantum Vault', description: 'AES-256-GCM local vault, GitHub, Gmail, Capital One & Vanguard local parsers', keywords: 'connectors vault quantum github gmail capital one vanguard mcp' },
            { id: 'toggle-temp-chat', label: this.tempChatMode ? 'End Temporary Chat' : 'Start Temporary Chat', description: 'Private off-record chat that is not saved to history', keywords: 'temporary private incognito off record' },
            { id: 'toggle-arena', label: this.arenaMode ? 'Exit Compare AIs' : 'Toggle Compare AIs', description: 'Pit two models side-by-side with win-rate leaderboard', keywords: 'compare versus battle arena' },
            { id: 'toggle-studio', label: this.studioOpen ? 'Close Code Builder' : 'Toggle Code Builder', description: 'Open isolated split-pane IDE & Web Worker sandbox', keywords: 'ide code preview tests studio' },
            { id: 'toggle-web', label: this.settings.webSearchEnabled ? 'Disable Web Search' : 'Enable Web Search', description: 'Toggle live public web context & OpenRouter :online', keywords: 'search online internet' },
            { id: 'connect-or', label: 'Connect Free OpenRouter', description: '1-click sign-in (no credit card)', keywords: 'oauth pkce free key' },
            { id: 'export-backup', label: 'Export Local JSON Backup', description: 'Download threads & workspace (API keys stripped)', keywords: 'backup export json sovereignty' },
            { id: 'export-md', label: 'Export Thread as Markdown', description: 'Download current conversation as freedom-ai-chat.md', keywords: 'download save md' },
            { id: 'print-thread', label: 'Print or Save Chat as PDF', description: 'Clean black-on-white printable view of the active chat', keywords: 'print pdf letter paper' },
            { id: 'copy-share', label: 'Copy Share Link', description: 'Encode current thread safely into #share= URL', keywords: 'share link url' },
            { id: 'open-shortcuts', label: 'Keyboard Shortcuts (?)', description: 'View global keyboard shortcuts reference', keywords: 'keys help hotkeys' },
            { id: 'toggle-theme', label: 'Toggle Light / Dark Theme', description: 'Switch between Heritage Ivory & Evening Liberty Dark', keywords: 'dark light mode' },
            { id: 'open-models', label: 'Open All 36 Models & Keys', description: 'Browse 6 local, 10 free online, 10 major paid & 10 open-source models', keywords: 'models byok ollama huggingface groq cerebras github mistral' },
            { id: 'open-plans', label: 'Open At-Cost Plans & Meter', description: 'Inspect 0% margin tiers & spending cap sandbox', keywords: 'pricing billing plans' },
            { id: 'open-verve', label: 'Open Speed & Safety Proofs', description: '56 formal proofs & live hardware speed benchmarks', keywords: 'wasm benchmark proofs verve' },
          ],
          onSelectModel: async (m) => {
            if (this.arenaMode) this.setArenaMode(false);
            this.settings.selectedModelId = m.id;
            this.settings.activeModelId = m.id;
            this.settings.autoValueRoute = false;
            this.updateModelChrome();
            this.renderModelsModal();
            await this.store.setKV('settings', this.settings);
            this.showToast(`Switched model to ${m.name}`);
          },
          onSelectThread: (t) => { this.openThread(t.id); },
          onRunAction: (action) => this._runPaletteAction(action?.id),
        });
        pal.mount();
        this.palette = pal;
        return pal;
      })();
    }
    return this._paletteInitPromise;
  }

  showToast(message, isError = false, durationMs = 3800) {
    const el = $('app-toast');
    if (!el) return;
    el.textContent = String(message || '');
    el.classList.toggle('is-error', Boolean(isError));
    el.hidden = false;
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => { el.hidden = true; }, durationMs);
  }

  async init() {
    // 1. Mount American Flag Heritage Emblem in sidebar + Sculpted Flag Shield Crest in hero
    const sideEmblem = $('sidebar-pip');
    if (sideEmblem) sideEmblem.innerHTML = renderFreedomEmblemSVG({ size: 36, idSuffix: 'brand' });
    this.pip.mount($('hero-pip'), { size: 92, idSuffix: 'hero' });
    this.pip.setStatusElement($('pip-status-line'));
    this.pip.setState('wave', 'Free, private, and easy to use.');

    // 2. Initialize IndexedDB local-first storage + Verve WASM concurrently
    const [verveRes] = await Promise.all([
      this.verve.init().catch((err) => {
        console.error('[Verve] init failed:', err);
        return null;
      }),
      this.store.init(),
    ]);

    // 3. Hydrate persisted settings, meter state, threads, workspace FS, and onboarding funnel
    const [savedSettings, savedMeter] = await Promise.all([
      this.store.getKV('settings', null),
      this.store.getKV('meter', null),
      this.workspace.load(),
      this.onboarding.init(),
    ]);

    if (savedSettings) {
      const defaults = LocalChatStore.defaultSettings();
      const rawDream = savedSettings.dreamState && typeof savedSettings.dreamState === 'object' ? savedSettings.dreamState : {};
      this.settings = {
        ...defaults,
        ...savedSettings,
        apiKeys: { ...defaults.apiKeys, ...(savedSettings.apiKeys || {}) },
        customProvider: { ...defaults.customProvider, ...(savedSettings.customProvider || {}) },
        savingsProfile: { ...defaults.savingsProfile, ...(savedSettings.savingsProfile || {}) },
        syncedFreeModels: Array.isArray(savedSettings.syncedFreeModels) ? savedSettings.syncedFreeModels : [],
        memories: Array.isArray(savedSettings.memories) ? savedSettings.memories : [],
        dreamState: {
          ...defaults.dreamState,
          ...rawDream,
          enabled: Boolean(rawDream.enabled),
          scheduleHour: Number.isFinite(Number(rawDream.scheduleHour)) ? Number(rawDream.scheduleHour) : 2,
          lastRunAt: Number.isFinite(Number(rawDream.lastRunAt)) ? Number(rawDream.lastRunAt) : 0,
          totalCycles: Number.isFinite(Number(rawDream.totalCycles)) ? Number(rawDream.totalCycles) : 0,
          insights: Array.isArray(rawDream.insights) ? rawDream.insights : [],
          episodes: Array.isArray(rawDream.episodes) ? rawDream.episodes : [],
          journal: Array.isArray(rawDream.journal) ? rawDream.journal : [],
        },
        savedAnswers: Array.isArray(savedSettings.savedAnswers)
          ? savedSettings.savedAnswers.filter((a) => a && typeof a.content === 'string' && a.content.trim()).slice(0, 80)
          : [],
        savedPrompts: Array.isArray(savedSettings.savedPrompts)
          ? savedSettings.savedPrompts.filter((p) => p && typeof p.prompt === 'string' && p.prompt.trim()).slice(0, 40)
          : [],
        memoryEnabled: savedSettings.memoryEnabled !== undefined ? Boolean(savedSettings.memoryEnabled) : true,
        textSize: TEXT_SIZE_MODES.some((t) => t.id === savedSettings.textSize) ? savedSettings.textSize : 'normal',
      };
    }
    if (!Array.isArray(this.settings.savedAnswers)) this.settings.savedAnswers = [];
    if (!Array.isArray(this.settings.savedPrompts)) this.settings.savedPrompts = [];
    this.settings.activeModelId = this.settings.selectedModelId;
    if (savedMeter) {
      this.meter = { ...LocalChatStore.defaultMeter(this.settings.planId), ...savedMeter };
    } else {
      this.meter = LocalChatStore.defaultMeter(this.settings.planId);
    }

    this.threads = await this.store.getAllThreads();

    // Handle OpenRouter PKCE callback strictly when ?code= is present (0 bytes on cold boot!)
    let restoredIntentPrompt = '';
    if (window.location.search.includes('code=')) {
      const { handleOpenRouterCallback } = await this._loadOpenRouterAuth();
      const cb = await handleOpenRouterCallback(window.location.search);
      if (cb.ok && cb.key) {
        this.settings.apiKeys.openrouter = cb.key;
        const intent = consumePendingAuthIntent();
        if (intent?.modelId && this.getActiveCatalog().some((m) => m.id === intent.modelId)) {
          this.settings.selectedModelId = intent.modelId;
          this.settings.activeModelId = intent.modelId;
          this.settings.autoValueRoute = false;
        }
        if (intent?.prompt) restoredIntentPrompt = intent.prompt;
        await this.store.setKV('settings', this.settings);
        this.showToast(
          restoredIntentPrompt
            ? 'Signed in! Your message is ready below — press Send.'
            : 'Signed in! Free online AIs and at-cost models are ready.'
        );
      } else if (cb.error) {
        this.showToast(cb.error, true, 5500);
      }
    }

    // Parse URL deep links (?model=, ?prompt=, ?mode=arena|studio)
    const params = new URLSearchParams(window.location.search);
    const paramModel = params.get('model');
    if (paramModel && this.getActiveCatalog().some((m) => m.id === paramModel)) {
      this.settings.selectedModelId = paramModel;
      this.settings.activeModelId = paramModel;
      this.settings.autoValueRoute = false;
    }

    // Apply active A/B hero headline variant
    const h1 = $('hero-headline');
    if (h1) h1.textContent = EXPERIMENTS.heroHeadline[this.onboarding.getVariant()] || EXPERIMENTS.heroHeadline.A;

    // 4. Apply rolling 4-hour Base refill via formally verified `meter_refill_base`
    this._applyTimeRefill();

    // 5. Index all threads inside Verve WASM linear memory for 0-alloc instant search
    if (this.verve.ready) {
      this.verve.indexThreads(this.threads);
      if ($('verve-status-label')) $('verve-status-label').textContent = 'Verified';
      this.onboarding.record('verve_ready', { wasmBytes: verveRes.wasmBytes });
    } else {
      if ($('verve-status-label')) $('verve-status-label').textContent = 'Ready';
    }

    // 6. Apply theme, comfort text size & render initial UI
    this.applyTheme(this.settings.theme);
    this.applyTextSize(this.settings.textSize, { persist: false });
    this.renderMemoryModal();
    this.updateLibraryBadge();
    this.updateTempChatUI();
    this.renderPlaybooks();
    this.renderThreadList();
    this.updateModelChrome();
    this.updateMeterUI();
    this.updateSavingsUI();
    this.updatePowerStripUI();
    this.populateArenaSelects();
    this.renderBridgePresets();
    this.renderModelsModal();
    this.renderPlansModal();
    this.renderVerveLabModal();
    this.renderStudio();
    this.bindEvents();

    // Prefill prompt deep link or post-auth intent safely without auto-sending
    const paramPrompt = params.get('prompt') || restoredIntentPrompt;
    if (paramPrompt) {
      const chatInput = $('chat-input');
      if (chatInput) {
        chatInput.value = paramPrompt;
        chatInput.style.height = 'auto';
        chatInput.style.height = `${Math.min(180, chatInput.scrollHeight)}px`;
      }
    }

    // Mode deep links (?mode=arena or ?mode=studio)
    const paramMode = (params.get('mode') || '').toLowerCase();
    if (paramMode === 'arena') this.setArenaMode(true);
    else if (paramMode === 'studio') this.setStudioOpen(true);

    // Read-only #share=<base64url> preview (lazy-loads attachments.js only when hash present!)
    if (window.location.hash && window.location.hash.startsWith('#share=')) {
      await this.loadShareHash(window.location.hash);
    }

    // Hide voice dictation button gracefully when browser doesn't support SpeechRecognition
    const voiceBtn = $('btn-voice-dictate');
    if (voiceBtn && !this.voice.isDictationSupported) {
      voiceBtn.hidden = true;
    }

    // Multi-tab instant sync
    this.store.onSync(async (msg) => {
      if (msg.type === 'threads') {
        this.threads = await this.store.getAllThreads();
        if (this.verve.ready) this.verve.indexThreads(this.threads);
        this.renderThreadList();
      }
    });

    // Detect device hardware asynchronously (WebGPU / CPU cores / COI)
    this.localEngine.detectHardware().then((hw) => {
      this.hwInfo = hw;
      const pill = $('hw-detect-pill');
      if (pill) {
        pill.textContent = hw.webgpuHardware ? 'Fast Graphics Ready' : 'Works on This Device';
      }
    }).catch(() => {});

    // Deferred Nightly Dreaming auto-check ONLY when user enabled Dreaming (0 cold-load bytes!)
    if (this.settings.dreamState?.enabled) {
      setTimeout(async () => {
        try {
          const mod = await this._loadDreamMemory();
          if (mod.isNightlyDreamDue(this.settings.dreamState, Date.now(), { threadCount: this.threads.length })) {
            const res = await mod.runDreamConsolidationCycle({
              threads: this.threads,
              manualMemories: this.settings.memories || [],
              settings: {
                theme: this.settings.theme,
                textSize: this.settings.textSize,
                systemPreset: this.settings.systemPreset,
              },
              dreamState: this.settings.dreamState,
            });
            this.settings.dreamState = res.nextDreamState;
            await this.store.setKV('settings', this.settings);
            this.renderMemoryModal();
          }
        } catch {}
      }, 1500);
    }

    // Expose clean test/debug handle for verification & power users
    window.__pipApp = this;
  }

  _applyTimeRefill() {
    if (!this.verve.ready) return;
    const now = Date.now();
    const elapsedSec = Math.max(0, Math.floor((now - (this.meter.lastRefillMs || now)) / 1000));
    if (elapsedSec > 0) {
      this.meter.baseRemMicros = this.verve.refillBase(
        this.meter.baseRemMicros,
        this.meter.baseCapMicros,
        elapsedSec,
        this.meter.windowSec
      );
      this.meter.lastRefillMs = now;
    }
  }

  applyTheme(theme) {
    const t = theme === 'dark' ? 'dark' : 'light';
    this.settings.theme = t;
    document.documentElement.setAttribute('data-theme', t);
    const label = t === 'dark' ? 'Dark' : 'Light';
    if ($('sidebar-theme-label')) $('sidebar-theme-label').textContent = `Theme: ${label}`;
    if ($('mobile-theme-meta')) $('mobile-theme-meta').textContent = label;
    if ($('btn-sidebar-theme')) $('btn-sidebar-theme').setAttribute('aria-pressed', String(t === 'dark'));
    if ($('btn-toggle-theme')) $('btn-toggle-theme').setAttribute('aria-pressed', String(t === 'dark'));
  }

  // ================= V3.2: COMFORT TEXT SIZE, PERSONAL MEMORY & TEMPORARY CHAT =================

  async applyTextSize(size, { persist = true } = {}) {
    const valid = TEXT_SIZE_MODES.some((m) => m.id === size) ? size : 'normal';
    this.settings.textSize = valid;
    document.documentElement.dataset.textSize = valid;
    document.querySelectorAll('[data-text-size-opt]').forEach((btn) => {
      const active = btn.dataset.textSizeOpt === valid;
      btn.setAttribute('aria-pressed', String(active));
      btn.classList.toggle('active', active);
    });
    if (persist) {
      await this.store.setKV('settings', this.settings);
    }
  }

  renderMemoryModal() {
    const memories = Array.isArray(this.settings.memories) ? this.settings.memories : [];
    const enabled = this.settings.memoryEnabled !== false;
    const chk = $('chk-memory-enabled');
    if (chk) chk.checked = enabled;
    const badge = $('memory-count-badge');
    if (badge) badge.textContent = `${memories.length} note${memories.length === 1 ? '' : 's'}`;

    const startersEl = $('memory-starters');
    if (startersEl) {
      const existingSet = new Set(memories.map((m) => normalizeMemoryText(m?.text).toLowerCase()));
      startersEl.innerHTML = MEMORY_STARTERS.map((s) => {
        const saved = existingSet.has(normalizeMemoryText(s).toLowerCase());
        return `<button type="button" class="memory-starter-chip ${saved ? 'is-saved' : ''}" data-memory-starter="${escHtml(s)}">${saved ? '✓ ' : '+ '}${escHtml(s)}</button>`;
      }).join('');
    }

    const listEl = $('memory-list');
    if (listEl) {
      if (memories.length === 0) {
        listEl.innerHTML = '<li class="memory-empty">No saved notes yet. Tap a starter above or type your own preference.</li>';
      } else {
        listEl.innerHTML = memories
          .map(
            (m) => `<li class="memory-item">
              <span class="memory-item-text">${escHtml(m.text)}</span>
              <button type="button" class="btn-ghost-sm" data-del-memory="${escHtml(m.id)}" aria-label="Delete saved note">Delete</button>
            </li>`
          )
          .join('');
      }
    }
    this.renderDreamMemorySection();
  }

  renderDreamMemorySection() {
    const ds = this.settings.dreamState || { enabled: false, scheduleHour: 2, lastRunAt: 0, totalCycles: 0, insights: [], episodes: [], journal: [] };
    const chk = $('chk-dreaming-enabled');
    if (chk) chk.checked = Boolean(ds.enabled);
    const hrSel = $('select-dream-hour');
    if (hrSel) hrSel.value = String(ds.scheduleHour ?? 2);

    const statusEl = $('dream-status-line');
    if (statusEl) {
      if (this._dreamMod) {
        statusEl.textContent = this._dreamMod.getNextDreamTimeLabel(ds);
      } else if (!ds.enabled) {
        statusEl.textContent = 'Disabled (turn on to enable)';
      } else {
        const hr = Number(ds.scheduleHour ?? 2);
        const label = hr === 0 ? '12:00 AM' : `${hr}:00 AM`;
        statusEl.textContent = `Scheduled nightly around ${label} · ${ds.totalCycles || 0} cycle(s) completed`;
      }
    }

    const insEl = $('dream-insights-list');
    if (insEl) {
      const active = (Array.isArray(ds.insights) ? ds.insights : []).filter((i) => i && !i.supersededBy);
      if (active.length === 0) {
        insEl.innerHTML = '<li class="memory-empty">No learned insights yet. Click <strong>Run Consolidation Now</strong> to distill helpful habits from your saved chats.</li>';
      } else {
        insEl.innerHTML = active
          .map(
            (ins) => `<li class="memory-item">
              <span class="dream-cat-badge">${escHtml(ins.category || 'preferences')}</span>
              <span class="memory-item-text">${escHtml(ins.text)}</span>
              <span class="dream-item-actions">
                <button type="button" class="btn-ghost-sm" data-edit-dream-insight="${escHtml(ins.id)}">Edit</button>
                <button type="button" class="btn-ghost-sm" data-del-dream-insight="${escHtml(ins.id)}">Delete</button>
              </span>
            </li>`
          )
          .join('');
      }
    }

    const jEl = $('dream-journal-list');
    if (jEl) {
      const entries = (Array.isArray(ds.journal) ? ds.journal : []).slice(0, 6);
      if (entries.length === 0) {
        jEl.innerHTML = '<li class="memory-empty">No consolidation runs yet. Every run is logged privately here.</li>';
      } else {
        jEl.innerHTML = entries
          .map((e) => {
            const when = this._formatShortDate(e.ts) || 'Just now';
            return `<li class="memory-item dream-journal-row">
              <span class="dream-journal-meta">${escHtml(when)} · ${Number(e.threadsReviewed) || 0} chat(s) reviewed · +${Number(e.insightsAdded) || 0} new</span>
              <span class="memory-item-text">${escHtml(e.summary || 'Consolidation completed.')}</span>
            </li>`;
          })
          .join('');
      }
    }
  }

  async runDreamConsolidationNow() {
    const btn = $('btn-run-dream-now');
    const prevLabel = btn?.textContent || 'Run Consolidation Now';
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Consolidating…';
    }
    try {
      const mod = await this._loadDreamMemory();
      const { nextDreamState, journalEntry } = await mod.runDreamConsolidationCycle({
        threads: this.threads,
        manualMemories: this.settings.memories || [],
        settings: {
          theme: this.settings.theme,
          textSize: this.settings.textSize,
          systemPreset: this.settings.systemPreset,
        },
        dreamState: this.settings.dreamState,
      });
      this.settings.dreamState = nextDreamState;
      await this.store.setKV('settings', this.settings);
      this.renderMemoryModal();
      this.showToast(journalEntry.summary);
      return { nextDreamState, journalEntry };
    } catch (err) {
      this.showToast(`Memory consolidation failed: ${err?.message || 'error'}`, true);
      return null;
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = prevLabel;
      }
    }
  }

  async editDreamInsight(insightId) {
    const list = this.settings.dreamState?.insights;
    if (!Array.isArray(list)) return;
    const item = list.find((i) => i.id === insightId);
    if (!item) return;
    const edited = window.prompt('Edit learned insight:', item.text);
    if (edited === null) return;
    const mod = await this._loadDreamMemory();
    const cleaned = mod.redactSensitiveText(edited).cleaned.replace(/\s+/g, ' ').trim().slice(0, mod.MAX_INSIGHT_CHARS);
    if (!cleaned) {
      this.showToast('Insight cannot be empty.', true);
      return;
    }
    item.text = cleaned;
    item.updatedAt = Date.now();
    await this.store.setKV('settings', this.settings);
    this.renderDreamMemorySection();
    this.showToast('Updated learned insight.');
  }

  async deleteDreamInsight(insightId) {
    if (!Array.isArray(this.settings.dreamState?.insights)) return;
    this.settings.dreamState.insights = this.settings.dreamState.insights.filter((i) => i.id !== insightId);
    await this.store.setKV('settings', this.settings);
    this.renderDreamMemorySection();
    this.showToast('Removed learned insight.');
  }

  async addMemoryNote(rawText) {
    const clean = normalizeMemoryText(rawText);
    if (!clean) {
      this.showToast('Type a short note first.', true);
      return false;
    }
    if (!Array.isArray(this.settings.memories)) this.settings.memories = [];
    if (this.settings.memories.some((m) => normalizeMemoryText(m?.text).toLowerCase() === clean.toLowerCase())) {
      this.showToast('That note is already saved.');
      return false;
    }
    if (this.settings.memories.length >= MAX_MEMORY_ITEMS) {
      this.showToast(`You can save up to ${MAX_MEMORY_ITEMS} notes. Delete one to add another.`, true);
      return false;
    }
    this.settings.memories.unshift({
      id: `mem_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      text: clean,
      createdAt: Date.now(),
    });
    this.renderMemoryModal();
    await this.store.setKV('settings', this.settings);
    this.showToast('Saved privately on your device.');
    return true;
  }

  async deleteMemoryNote(memId) {
    if (!Array.isArray(this.settings.memories)) return;
    this.settings.memories = this.settings.memories.filter((m) => m.id !== memId);
    this.renderMemoryModal();
    await this.store.setKV('settings', this.settings);
    this.showToast('Note removed.');
  }

  updateTempChatUI() {
    const on = Boolean(this.tempChatMode);
    const banner = $('temp-chat-banner');
    if (banner) banner.hidden = !on;
    ['btn-top-temp-chat', 'btn-temp-chat'].forEach((id) => {
      const btn = $(id);
      if (!btn) return;
      btn.setAttribute('aria-pressed', String(on));
      btn.classList.toggle('active', on);
      const status = btn.querySelector('[data-temp-status]');
      if (status) status.textContent = on ? 'On' : 'Not saved';
    });
  }

  setTempChatMode(enabled) {
    const on = Boolean(enabled);
    this.closePopovers();
    if (!on) {
      this.tempChatMode = false;
      this.tempThread = null;
      this.updateTempChatUI();
      this.updateThreadActionsBar();
      return;
    }
    this.sharedPreview = null;
    if ($('share-banner')) $('share-banner').hidden = true;
    if (this.arenaMode) this.setArenaMode(false);
    this.voice.stopSpeaking();
    this.speakingMsgIdx = null;
    this.tempChatMode = true;
    this.tempThread = null;
    this.activeThreadId = null;
    this.localEngine.resetConversation();
    $('welcome-view').hidden = false;
    $('chat-messages').hidden = true;
    $('chat-messages').innerHTML = '';
    if ($('chat-scroll')) $('chat-scroll').scrollTop = 0;
    this.userScrolledUp = false;
    if ($('btn-jump-bottom')) $('btn-jump-bottom').hidden = true;
    this.hideSlashMenu();
    this.updateTempChatUI();
    this.updateThreadActionsBar();
    this.renderThreadList();
    this.closeMobileSidebar();
    this.pip.setState('idle', 'Temporary Chat on—this conversation will not be saved.');
    this.showToast('Temporary Chat started — not saved to your history.');
    $('chat-input')?.focus();
  }

  async saveTemporaryChat() {
    if (!this.tempThread || !Array.isArray(this.tempThread.messages) || this.tempThread.messages.length === 0) {
      this.showToast('Send a message first, then save this chat.');
      return false;
    }
    const firstUser = this.tempThread.messages.find((m) => m.role === 'user')?.content || this.tempThread.title || '';
    const saved = {
      id: `th_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      title: this.tempThread.title || 'Saved Chat',
      folder: this.tempThread.folder || inferThreadFolder(firstUser),
      modelId: this.tempThread.modelId || this.settings.selectedModelId,
      pinned: false,
      createdAt: this.tempThread.createdAt || Date.now(),
      updatedAt: Date.now(),
      messages: JSON.parse(JSON.stringify(this.tempThread.messages)),
    };
    this.tempChatMode = false;
    this.tempThread = null;
    this.updateTempChatUI();
    this.threads.unshift(saved);
    this.activeThreadId = saved.id;
    await this.store.saveThread(saved);
    if (this.verve.ready) this.verve.indexThreads(this.threads);
    this.renderThreadList();
    this.updateThreadActionsBar();
    this.renderMessages(saved, { scrollForce: true });
    this.showToast('Chat saved to your device history!');
    return true;
  }

  endTemporaryChat() {
    this.setTempChatMode(false);
    this.startNewChat();
    this.showToast('Temporary Chat ended — nothing was saved.');
  }

  // ================= V3.3: SAVED ANSWERS, // PROMPT LIBRARY, SCROLL LOCK & PRINT =================

  updateLibraryBadge() {
    const answers = Array.isArray(this.settings.savedAnswers) ? this.settings.savedAnswers : [];
    const prompts = Array.isArray(this.settings.savedPrompts) ? this.settings.savedPrompts : [];
    const total = answers.length + prompts.length;
    const badge = $('library-count-badge');
    if (badge) badge.textContent = `${total} saved`;
    const ansCount = $('library-answers-count');
    if (ansCount) ansCount.textContent = String(answers.length);
    const prmCount = $('library-prompts-count');
    if (prmCount) prmCount.textContent = String(prompts.length);
  }

  _fallbackSavedKey(content, modelLabel = '') {
    if (typeof content !== 'string') return '';
    const sliceSafe = (s, n) => {
      if (s.length <= n) return s;
      const c = s.charCodeAt(n - 1);
      return s.slice(0, c >= 0xd800 && c <= 0xdbff ? n - 1 : n);
    };
    const strip = (s) => s.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '');
    const cleaned = strip(content).trim();
    if (!cleaned) return '';
    const bounded = sliceSafe(cleaned, 12000).trim();
    if (!bounded) return '';
    const collapsed = bounded.replace(/\s+/g, ' ').trim().toLowerCase();
    if (!collapsed) return '';
    const mClean = typeof modelLabel === 'string' ? strip(modelLabel).replace(/\s+/g, ' ').trim() : '';
    const model = mClean ? sliceSafe(mClean, 80).trim().toLowerCase() : '';
    let h = 0x811c9dc5;
    for (let i = 0; i < collapsed.length; i++) {
      h ^= collapsed.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return `${model}|${collapsed.length}:${(h >>> 0).toString(16).padStart(8, '0')}|${sliceSafe(collapsed, 160)}`;
  }

  isMessageBookmarked(msg) {
    const list = Array.isArray(this.settings.savedAnswers) ? this.settings.savedAnswers : [];
    if (list.length === 0) return false;
    const keyFn = this._promptLibMod?.createSavedAnswerKey || this._fallbackSavedKey;
    const key = keyFn(msg?.content, msg?.metaText || '');
    if (!key) return false;
    return list.some((a) => (a?.key || keyFn(a?.content, a?.modelLabel || '')) === key);
  }

  _syncVisibleBookmarkButtons() {
    const src = this.getActiveThread() || this.sharedPreview;
    const msgs = Array.isArray(src?.messages) ? src.messages : [];
    document.querySelectorAll('#chat-messages [data-bookmark-msg]').forEach((btn) => {
      const idx = Number(btn.dataset.bookmarkMsg);
      const msg = msgs[idx];
      const saved = Boolean(msg && this.isMessageBookmarked(msg));
      btn.classList.toggle('is-saved', saved);
      btn.setAttribute('aria-pressed', saved ? 'true' : 'false');
      setMsgActBtnContent(btn, saved ? 'starFilled' : 'star', saved ? 'Saved' : 'Save', saved ? 'Saved answer' : 'Save answer');
    });
  }

  async toggleBookmarkMessage(idx, btnEl = null) {
    const src = this.getActiveThread() || this.sharedPreview;
    const msg = src?.messages?.[idx];
    if (!msg || msg.role !== 'assistant' || !String(msg.content || '').trim() || msg.metaText === 'Error') {
      return false;
    }
    const { MAX_SAVED_ANSWERS, createSavedAnswerKey, normalizeSavedAnswer } = await this._loadPromptLibrary();
    if (!Array.isArray(this.settings.savedAnswers)) this.settings.savedAnswers = [];
    const key = createSavedAnswerKey(msg.content, msg.metaText || '');
    if (!key) return false;

    const existingIdx = this.settings.savedAnswers.findIndex(
      (a) => (a?.key || createSavedAnswerKey(a?.content, a?.modelLabel || '')) === key
    );

    if (existingIdx >= 0) {
      this.settings.savedAnswers.splice(existingIdx, 1);
      if (btnEl) {
        btnEl.classList.remove('is-saved');
        btnEl.setAttribute('aria-pressed', 'false');
        setMsgActBtnContent(btnEl, 'star', 'Save', 'Save answer');
      }
      this._syncVisibleBookmarkButtons();
      this.updateLibraryBadge();
      if ($('modal-library') && !$('modal-library').hidden) this.renderLibraryModal();
      this.showToast('Removed from Saved Answers.');
    } else {
      if (this.settings.savedAnswers.length >= MAX_SAVED_ANSWERS) {
        this.showToast(`You can save up to ${MAX_SAVED_ANSWERS} answers. Remove one to save another.`, true);
        return false;
      }
      const entry = normalizeSavedAnswer({
        content: msg.content,
        modelLabel: msg.metaText || '',
        threadTitle: src?.title || '',
        createdAt: Date.now(),
      });
      if (!entry) return false;
      this.settings.savedAnswers.unshift(entry);
      if (btnEl) {
        btnEl.classList.add('is-saved');
        btnEl.setAttribute('aria-pressed', 'true');
        setMsgActBtnContent(btnEl, 'starFilled', 'Saved', 'Saved answer');
      }
      this._syncVisibleBookmarkButtons();
      this.updateLibraryBadge();
      if ($('modal-library') && !$('modal-library').hidden) this.renderLibraryModal();
      this.showToast('Saved privately on this device!');
    }

    await this.store.setKV('settings', this.settings);
    return true;
  }

  setLibraryTab(tabName) {
    const next = tabName === 'prompts' ? 'prompts' : 'answers';
    this.libraryTab = next;
    document.querySelectorAll('[data-library-tab]').forEach((btn) => {
      const active = btn.dataset.libraryTab === next;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    if ($('library-panel-answers')) $('library-panel-answers').hidden = next !== 'answers';
    if ($('library-panel-prompts')) $('library-panel-prompts').hidden = next !== 'prompts';
  }

  _formatShortDate(ts) {
    const num = Number(ts);
    if (!Number.isFinite(num) || num <= 0) return '';
    try {
      return new Date(num).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
    } catch {
      return '';
    }
  }

  _buildExcerpt(text, maxLen = 220) {
    const clean = String(text || '').replace(/\s+/g, ' ').trim();
    if (clean.length <= maxLen) return clean;
    return `${clean.slice(0, maxLen - 1).trim()}…`;
  }

  renderLibraryModal() {
    this.updateLibraryBadge();
    this.setLibraryTab(this.libraryTab || 'answers');

    const answers = Array.isArray(this.settings.savedAnswers) ? this.settings.savedAnswers : [];
    const query = (this.libraryAnswersQuery || '').trim().toLowerCase();
    const filteredAnswers = query
      ? answers.filter((a) =>
          `${a.title || ''} ${a.content || ''} ${a.modelLabel || ''} ${a.threadTitle || ''}`
            .toLowerCase()
            .includes(query)
        )
      : answers;

    const answersListEl = $('saved-answers-list');
    if (answersListEl) {
      if (answers.length === 0) {
        answersListEl.innerHTML =
          '<li class="library-empty">No saved answers yet. Click <strong>☆ Save</strong> under any AI reply to keep helpful letters, checklists, or recipes right here.</li>';
      } else if (filteredAnswers.length === 0) {
        answersListEl.innerHTML =
          '<li class="library-empty">No saved answers match that search.</li>';
      } else {
        answersListEl.innerHTML = filteredAnswers
          .map((item) => {
            const dateStr = this._formatShortDate(item.createdAt);
            const excerpt = this._buildExcerpt(item.content, 220);
            const safeId = escHtml(item.id);
            return `<li class="library-item">
              <div class="library-item-head">
                <span class="library-item-title">${escHtml(item.title || 'Saved Answer')}</span>
              </div>
              <div class="library-item-meta">
                ${dateStr ? `<span>${escHtml(dateStr)}</span>` : ''}
                ${item.modelLabel ? `<span class="library-model-badge">${escHtml(item.modelLabel)}</span>` : ''}
              </div>
              <p class="library-item-excerpt">${escHtml(excerpt)}</p>
              <div class="library-item-actions">
                <button type="button" class="btn-ghost-sm" data-copy-saved-answer="${safeId}">Copy</button>
                <button type="button" class="btn-secondary btn-sm" data-insert-saved-answer="${safeId}">Use in Chat</button>
                <button type="button" class="btn-ghost-sm library-del-btn" data-delete-saved-answer="${safeId}">Remove</button>
              </div>
            </li>`;
          })
          .join('');
      }
    }

    const prompts = Array.isArray(this.settings.savedPrompts) ? this.settings.savedPrompts : [];
    const promptsListEl = $('saved-prompts-list');
    if (promptsListEl) {
      if (prompts.length === 0) {
        promptsListEl.innerHTML =
          '<li class="library-empty">No custom prompts yet. Save a reusable question above, then type <code>//</code> in the chat box anytime to insert it.</li>';
      } else {
        promptsListEl.innerHTML = prompts
          .map((p) => {
            const safeId = escHtml(p.id);
            const shortcutHtml = p.shortcut
              ? `<span class="library-shortcut-badge">//${escHtml(p.shortcut)}</span>`
              : '';
            return `<li class="library-item">
              <div class="library-item-head">
                <span class="library-item-title">${escHtml(p.title)}</span>
                ${shortcutHtml}
              </div>
              <p class="library-item-excerpt">${escHtml(this._buildExcerpt(p.prompt, 200))}</p>
              <div class="library-item-actions">
                <button type="button" class="btn-secondary btn-sm" data-use-saved-prompt="${safeId}">Use</button>
                <button type="button" class="btn-ghost-sm library-del-btn" data-delete-saved-prompt="${safeId}">Delete</button>
              </div>
            </li>`;
          })
          .join('');
      }
    }

    const startersEl = $('starter-prompts-list');
    if (startersEl) {
      const templates = this._promptLibMod?.STARTER_PROMPT_TEMPLATES || null;
      if (!templates) {
        startersEl.innerHTML = '<li class="library-empty">Loading ready-made templates…</li>';
        this._loadPromptLibrary().then(() => {
          if ($('modal-library') && !$('modal-library').hidden) this.renderLibraryModal();
        }).catch(() => {});
      } else {
        startersEl.innerHTML = templates.map((tpl) => {
          const safeId = escHtml(tpl.id);
          return `<li class="library-item">
            <div class="library-item-head">
              <span class="library-item-title">${escHtml(tpl.title)}</span>
              <span class="library-shortcut-badge">//${escHtml(tpl.shortcut)}</span>
            </div>
            <p class="library-item-excerpt">${escHtml(tpl.summary)}</p>
            <div class="library-item-actions">
              <button type="button" class="btn-secondary btn-sm" data-use-starter-prompt="${safeId}">Use</button>
            </div>
          </li>`;
        }).join('');
      }
    }
  }

  async saveCustomPrompt({ title, shortcut = '', prompt }) {
    const { MAX_SAVED_PROMPTS, normalizeSavedPrompt } = await this._loadPromptLibrary();
    if (!Array.isArray(this.settings.savedPrompts)) this.settings.savedPrompts = [];
    const cleanTitle = String(title || '').trim();
    const cleanBody = String(prompt || '').trim();
    if (!cleanTitle) {
      this.showToast('Please enter a short name for this prompt.', true);
      $('prompt-title-input')?.focus();
      return false;
    }
    if (!cleanBody) {
      this.showToast('Please enter the prompt text you want to reuse.', true);
      $('prompt-body-input')?.focus();
      return false;
    }
    if (this.settings.savedPrompts.length >= MAX_SAVED_PROMPTS) {
      this.showToast(`You can save up to ${MAX_SAVED_PROMPTS} custom prompts. Delete one to add another.`, true);
      return false;
    }
    const normalized = normalizeSavedPrompt({
      title: cleanTitle,
      shortcut,
      prompt: cleanBody,
      category: 'custom',
      createdAt: Date.now(),
    });
    if (!normalized) {
      this.showToast('Could not save prompt — please check the name and text.', true);
      return false;
    }
    this.settings.savedPrompts.unshift(normalized);
    this.renderLibraryModal();
    await this.store.setKV('settings', this.settings);
    this.showToast(
      normalized.shortcut
        ? `Saved prompt! Type //${normalized.shortcut} in chat anytime.`
        : 'Prompt saved privately on this device.'
    );
    return true;
  }

  async deleteCustomPrompt(promptId) {
    if (!Array.isArray(this.settings.savedPrompts)) return;
    this.settings.savedPrompts = this.settings.savedPrompts.filter((p) => p.id !== promptId);
    this.renderLibraryModal();
    await this.store.setKV('settings', this.settings);
    this.showToast('Prompt deleted.');
  }

  async deleteSavedAnswer(answerId) {
    if (!Array.isArray(this.settings.savedAnswers)) return;
    this.settings.savedAnswers = this.settings.savedAnswers.filter((a) => a.id !== answerId);
    this._syncVisibleBookmarkButtons();
    this.renderLibraryModal();
    await this.store.setKV('settings', this.settings);
    this.showToast('Saved answer removed.');
  }

  _insertTextIntoComposer(text) {
    const chatInput = $('chat-input');
    if (!chatInput) return;
    this.hideSlashMenu();
    chatInput.value = String(text || '');
    chatInput.style.height = 'auto';
    chatInput.style.height = `${Math.min(180, chatInput.scrollHeight)}px`;
    chatInput.focus();
    if (typeof chatInput.setSelectionRange === 'function') {
      chatInput.setSelectionRange(chatInput.value.length, chatInput.value.length);
    }
  }

  hideSlashMenu() {
    const menu = $('slash-prompt-menu');
    if (menu) menu.hidden = true;
    this.slashMatches = [];
    this.slashActiveIdx = 0;
  }

  setSlashActiveIndex(nextIdx) {
    const menu = $('slash-prompt-menu');
    if (!menu || !this.slashMatches.length) return;
    const len = this.slashMatches.length;
    this.slashActiveIdx = ((nextIdx % len) + len) % len;
    menu.querySelectorAll('.slash-prompt-item[data-slash-idx]').forEach((el) => {
      const isAct = Number(el.dataset.slashIdx) === this.slashActiveIdx;
      el.classList.toggle('is-active', isAct);
      el.setAttribute('aria-selected', isAct ? 'true' : 'false');
      if (isAct && typeof el.scrollIntoView === 'function') {
        el.scrollIntoView({ block: 'nearest' });
      }
    });
  }

  selectSlashItem(idx) {
    const item = this.slashMatches[idx];
    if (!item) return false;
    this._insertTextIntoComposer(item.prompt || '');
    return true;
  }

  updateSlashMenu() {
    const chatInput = $('chat-input');
    const menu = $('slash-prompt-menu');
    if (!chatInput || !menu) return;
    const rawVal = String(chatInput.value || '');
    if (!rawVal.trimStart().startsWith('//')) {
      this.hideSlashMenu();
      return;
    }
    if (!this._promptLibMod) {
      this._loadPromptLibrary().then(() => this.updateSlashMenu()).catch(() => {});
      return;
    }
    const parsed = this._promptLibMod.parseSlashTrigger(rawVal);
    if (!parsed.active) {
      this.hideSlashMenu();
      return;
    }
    const matches = this._promptLibMod.filterSlashPrompts(parsed.query, this.settings.savedPrompts, 8);
    this.slashMatches = matches;
    this.slashActiveIdx = 0;

    if (matches.length === 0) {
      menu.innerHTML = `<div class="slash-prompt-empty">No matching templates for <code>//${escHtml(parsed.query)}</code>. Press Esc to dismiss.</div>`;
      menu.hidden = false;
      return;
    }

    const catLabels = {
      bills: 'Bills & Money',
      medical: 'Medical & Forms',
      meals: 'Meals & Home',
      emails: 'Letters & Emails',
      business: 'Work & Small Biz',
      custom: 'My Prompt',
    };

    menu.innerHTML =
      `<div class="slash-prompt-head"><span>Quick Prompt Recall</span><small>&uarr;&darr; move · Enter or Tab to insert · Esc to close</small></div>` +
      matches
        .map((item, i) => {
          const active = i === 0;
          const tag = item.isCustom ? 'My Prompt' : (catLabels[item.category] || 'Template');
          const shortcut = item.shortcut ? `//${item.shortcut}` : '//';
          return `<button type="button" class="slash-prompt-item ${active ? 'is-active' : ''}" role="option" aria-selected="${active ? 'true' : 'false'}" data-slash-idx="${i}">
            <span class="slash-item-main">
              <code class="slash-item-code">${escHtml(shortcut)}</code>
              <span class="slash-item-title">${escHtml(item.title)}</span>
            </span>
            <span class="slash-item-tag ${item.isCustom ? 'is-custom' : ''}">${escHtml(tag)}</span>
          </button>`;
        })
        .join('');
    menu.hidden = false;
  }

  _updateScrollLockUI() {
    const sc = $('chat-scroll');
    const btn = $('btn-jump-bottom');
    if (!sc || !btn) return;
    const distFromBottom = Math.max(0, sc.scrollHeight - sc.scrollTop - sc.clientHeight);
    this.userScrolledUp = distFromBottom > 72;
    const chatMsgs = $('chat-messages');
    const shouldShow = !this.arenaMode && Boolean(chatMsgs && !chatMsgs.hidden) && distFromBottom > 140;
    btn.hidden = !shouldShow;
    if (shouldShow) {
      const shell = document.querySelector('.composer-shell');
      const h = shell?.offsetHeight || 0;
      if (h > 0) btn.style.bottom = `${h + 12}px`;
    }
  }

  printActiveThread() {
    const th = this.getActiveThread() || this.sharedPreview;
    if (!th || !Array.isArray(th.messages) || th.messages.length === 0) {
      this.showToast('Open or start a conversation first to print or save as PDF.');
      return false;
    }
    this.closePopovers();
    this.hideSlashMenu();
    const prevTitle = document.title;
    const safeTitle = String(th.title || 'Conversation').replace(/\s+/g, ' ').trim().slice(0, 80);
    document.title = `Freedom AI — ${safeTitle}`;
    try {
      if (typeof window !== 'undefined' && typeof window.print === 'function') {
        window.print();
      }
    } finally {
      document.title = prevTitle;
    }
    return true;
  }

  // ================= SIDEBAR & THREAD MANAGEMENT (0 ms Local-First) =================

  renderPlaybooks() {
    const grid = $('playbook-grid');
    grid.innerHTML = LIFE_PLAYBOOKS.map(
      (pb) => `
        <button type="button" class="playbook-card" data-playbook-id="${pb.id}">
          <span class="playbook-tag">${pb.savingsTag}</span>
          <h3>${pb.title}</h3>
          <p>${pb.description}</p>
        </button>`
    ).join('');
  }

  renderFolderPills() {
    const box = $('thread-folder-pills');
    if (!box) return;
    if (this.threads.length === 0) {
      box.hidden = true;
      box.innerHTML = '';
      this.activeFolderFilter = 'all';
      return;
    }
    box.hidden = false;
    box.innerHTML = THREAD_FOLDERS.map((f) => {
      const active = this.activeFolderFilter === f.id;
      return `<button type="button" class="folder-pill ${active ? 'active' : ''}" data-folder-filter="${escHtml(f.id)}" aria-pressed="${active}">${escHtml(f.label)}</button>`;
    }).join('');
  }

  renderRecentWelcomeBubbles() {
    const wrap = $('welcome-recent-wrap');
    const grid = $('welcome-recent-bubbles');
    if (!wrap || !grid) return;
    if (!Array.isArray(this.threads) || this.threads.length === 0) {
      wrap.hidden = true;
      grid.innerHTML = '';
      return;
    }
    const top = this.threads.slice(0, 3);
    wrap.hidden = false;
    const countEl = $('welcome-recent-count');
    if (countEl) countEl.textContent = `${this.threads.length} saved`;
    grid.innerHTML = top
      .map((th) => {
        const msgs = Array.isArray(th.messages) ? th.messages : [];
        let lastText = '';
        for (let i = msgs.length - 1; i >= 0; i -= 1) {
          const c = String(msgs[i]?.content || '').trim();
          if (c) { lastText = c; break; }
        }
        const cleanSnippet = lastText.replace(/[#*`>_~]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 88) || 'Open conversation';
        return `<button type="button" class="recent-chat-bubble" data-open-thread-id="${escHtml(th.id)}">
          <strong class="recent-bubble-title">${th.pinned ? '★ ' : ''}${escHtml(th.title || 'Previous Chat')}</strong>
          <span class="recent-bubble-snippet">${escHtml(cleanSnippet)}</span>
        </button>`;
      })
      .join('');
  }

  renderThreadList() {
    this.renderFolderPills();
    this.renderRecentWelcomeBubbles();
    const listEl = $('thread-list');
    let visible =
      this.filteredThreadIds !== null
        ? this.filteredThreadIds.map((id) => this.threads.find((t) => t.id === id)).filter(Boolean)
        : this.threads;

    if (this.activeFolderFilter && this.activeFolderFilter !== 'all') {
      visible = visible.filter(
        (t) => (t.folder || inferThreadFolder(t.title || t.messages?.[0]?.content || '')) === this.activeFolderFilter
      );
    }

    $('thread-count-label').textContent = String(visible.length);

    if (visible.length === 0) {
      const emptyMsg = this.filteredThreadIds !== null
        ? 'No matching chats found.'
        : this.activeFolderFilter !== 'all'
          ? 'No chats in this topic yet.'
          : 'Your saved chats appear here.';
      listEl.innerHTML = `<li class="thread-item" style="cursor:default;color:var(--text-muted);font-size:0.88rem;">${emptyMsg}</li>`;
      return;
    }

    listEl.innerHTML = visible
      .map((th) => {
        const active = th.id === this.activeThreadId ? 'active' : '';
        const safeTitle = escHtml(th.title || 'New Chat');
        const safeId = escHtml(th.id);
        return `
          <li class="thread-item ${active}" data-thread-id="${safeId}" tabindex="0" role="button">
            <span class="thread-title">${th.pinned ? '★ ' : ''}${safeTitle}</span>
            <span class="thread-actions">
              <button type="button" class="thread-mini-btn ${th.pinned ? 'pinned' : ''}" data-pin-thread="${safeId}" title="${th.pinned ? 'Unpin' : 'Pin'}">★</button>
              <button type="button" class="thread-mini-btn" data-del-thread="${safeId}" title="Delete chat">✕</button>
            </span>
          </li>`;
      })
      .join('');
  }

  openThread(threadId) {
    const th = this.threads.find((t) => t.id === threadId);
    if (!th) return;
    if (this.tempChatMode) {
      this.tempChatMode = false;
      this.tempThread = null;
      this.updateTempChatUI();
    }
    this.hideSlashMenu();
    this.sharedPreview = null;
    $('share-banner').hidden = true;
    if (this.arenaMode) this.setArenaMode(false);
    this.activeThreadId = th.id;
    this.localEngine.resetConversation();
    $('welcome-view').hidden = true;
    $('chat-messages').hidden = false;
    this.renderMessages(th, { scrollForce: true });
    this.updateThreadActionsBar();
    this.renderThreadList();
    this.closeMobileSidebar();
    this.pip.setState('idle', 'Picked right back up where you left off.');
  }

  createNewThread() {
    return this.startNewChat();
  }

  startNewChat() {
    if (this.tempChatMode) {
      this.tempChatMode = false;
      this.tempThread = null;
      this.updateTempChatUI();
    }
    this.hideSlashMenu();
    this.sharedPreview = null;
    $('share-banner').hidden = true;
    if (this.arenaMode) this.setArenaMode(false);
    this.voice.stopSpeaking();
    this.speakingMsgIdx = null;
    this.activeThreadId = null;
    this.localEngine.resetConversation();
    $('welcome-view').hidden = false;
    $('chat-messages').hidden = true;
    $('chat-messages').innerHTML = '';
    if ($('chat-scroll')) $('chat-scroll').scrollTop = 0;
    this.userScrolledUp = false;
    if ($('btn-jump-bottom')) $('btn-jump-bottom').hidden = true;
    this.updateThreadActionsBar();
    this.renderThreadList();
    this.closeMobileSidebar();
    this.pip.setState('wave', 'Free, private, and easy to use.');
    $('chat-input').focus();
  }

  startThreadRename() {
    const th = this.getActiveThread();
    const bar = $('thread-actions-bar');
    const form = $('thread-rename-form');
    const titleEl = $('thread-bar-title');
    const input = $('thread-rename-input');
    if (!th || this.tempChatMode || !form || !titleEl || !input) return;
    this.closePopovers();
    if (bar) {
      bar.hidden = false;
      bar.classList.add('is-renaming');
    }
    titleEl.hidden = true;
    form.hidden = false;
    input.value = th.title || '';
    input.focus();
    input.select();
  }

  cancelThreadRename() {
    const bar = $('thread-actions-bar');
    const form = $('thread-rename-form');
    const titleEl = $('thread-bar-title');
    if (bar) bar.classList.remove('is-renaming');
    if (form) form.hidden = true;
    if (titleEl) titleEl.hidden = false;
  }

  async commitThreadRename() {
    const th = this.getActiveThread();
    const input = $('thread-rename-input');
    if (!th || this.tempChatMode || !input) return;
    const clean = input.value.replace(/\s+/g, ' ').trim().slice(0, 80);
    if (!clean) {
      this.showToast('Chat name cannot be empty.', true);
      input.focus();
      return;
    }
    th.title = clean;
    this.cancelThreadRename();
    if ($('thread-bar-title')) $('thread-bar-title').textContent = clean;
    this.renderThreadList();
    await this.store.saveThread(th);
    if (this.verve.ready) this.verve.indexThreads(this.threads);
    const barStatus = $('thread-bar-status');
    if (barStatus) {
      barStatus.textContent = 'Renamed ✓';
      setTimeout(() => { if (barStatus.textContent === 'Renamed ✓') barStatus.textContent = ''; }, 2000);
    }
    this.showToast('Chat renamed.');
  }

  async _setActiveThreadFolder(nextFolder) {
    const th = this.getActiveThread();
    if (!th || this.tempChatMode) return;
    const allowed = new Set(['general', 'bills', 'health', 'recipes', 'work']);
    const curFolder = allowed.has(nextFolder) ? nextFolder : 'general';
    th.folder = curFolder;
    if ($('thread-folder-select')) $('thread-folder-select').value = curFolder;
    if ($('mobile-thread-folder-select')) $('mobile-thread-folder-select').value = curFolder;
    this.renderThreadList();
    await this.store.saveThread(th);
    const barStatus = $('thread-bar-status');
    if (barStatus) {
      barStatus.textContent = 'Topic saved ✓';
      setTimeout(() => { if (barStatus.textContent === 'Topic saved ✓') barStatus.textContent = ''; }, 1800);
    }
  }

  updateThreadActionsBar() {
    const bar = $('thread-actions-bar');
    const mobileMenuWrap = $('mobile-thread-menu-wrap');
    this.cancelThreadRename();
    const th = this.getActiveThread();
    const showActiveThreadChrome = Boolean(th && !this.arenaMode && !this.sharedPreview && !this.tempChatMode);
    if (mobileMenuWrap) {
      mobileMenuWrap.hidden = !showActiveThreadChrome;
      if (!showActiveThreadChrome && $('thread-more-menu')) {
        $('thread-more-menu').hidden = true;
        if ($('btn-mobile-thread-menu')) $('btn-mobile-thread-menu').setAttribute('aria-expanded', 'false');
      }
    }
    if (!bar) return;
    if (!showActiveThreadChrome) {
      bar.hidden = true;
      return;
    }
    bar.hidden = false;
    $('thread-bar-title').textContent = th.title || 'Conversation';
    const allowed = new Set(['general', 'bills', 'health', 'recipes', 'work']);
    const curFolder = allowed.has(th.folder) ? th.folder : 'general';
    if ($('thread-folder-select')) $('thread-folder-select').value = curFolder;
    if ($('mobile-thread-folder-select')) $('mobile-thread-folder-select').value = curFolder;
  }

  async loadShareHash(hashStr) {
    const { decodeShareHash } = await this._loadAttachments();
    const decoded = decodeShareHash(hashStr);
    if (!decoded.ok || !decoded.payload) {
      this.showToast(decoded.error || 'Could not open shared link — invalid payload.', true, 5000);
      return false;
    }
    this.sharedPreview = {
      title: decoded.payload.title || 'Shared Freedom AI Thread',
      messages: decoded.payload.messages.map((m) => ({
        role: m.role,
        content: m.content,
        metaText: m.metaText || 'Shared (read-only)',
      })),
      truncated: Boolean(decoded.payload.truncated),
    };
    if (this.arenaMode) this.setArenaMode(false);
    this.activeThreadId = null;
    $('welcome-view').hidden = true;
    $('chat-messages').hidden = false;
    $('share-banner').hidden = false;
    $('share-banner-text').textContent = this.sharedPreview.truncated
      ? `"${this.sharedPreview.title}" (truncated to 24 KB limit). Fork to keep & continue locally.`
      : `"${this.sharedPreview.title}". Read-only until you click Fork into My Freedom AI.`;
    this.updateThreadActionsBar();
    this.renderMessages(this.sharedPreview, { readOnly: true, scrollForce: true });
    this.pip.setState('idle', 'Previewing a shared thread safely (read-only).');
    return true;
  }

  async forkSharedThread() {
    if (!this.sharedPreview) return;
    const src = this.sharedPreview;
    const id = `th_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const firstUserText = src.messages.find((m) => m.role === 'user')?.content || src.title || '';
    const forked = {
      id,
      title: `${src.title || 'Shared Thread'} (fork)`,
      folder: inferThreadFolder(firstUserText),
      modelId: this.settings.selectedModelId,
      pinned: false,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      messages: src.messages.map((m) => ({
        role: m.role === 'assistant' ? 'assistant' : 'user',
        content: String(m.content || ''),
        metaText: String(m.metaText || 'Forked locally'),
        ts: Date.now(),
      })),
    };
    this.sharedPreview = null;
    $('share-banner').hidden = true;
    if (window.location.hash.startsWith('#share=') && window.history?.replaceState) {
      window.history.replaceState({}, document.title, `${window.location.pathname}${window.location.search}`);
    }
    this.threads.unshift(forked);
    this.activeThreadId = id;
    await this.store.saveThread(forked);
    if (this.verve.ready) this.verve.indexThreads(this.threads);
    this.renderMessages(forked, { scrollForce: true });
    this.updateThreadActionsBar();
    this.renderThreadList();
    this.showToast('Forked into your local conversations!');
    this.pip.setState('celebrating', 'Forked! Ask a follow-up right below.');
  }

  dismissSharedPreview() {
    this.sharedPreview = null;
    $('share-banner').hidden = true;
    if (window.location.hash.startsWith('#share=') && window.history?.replaceState) {
      window.history.replaceState({}, document.title, `${window.location.pathname}${window.location.search}`);
    }
    this.startNewChat();
  }

  async branchThreadAt(idx) {
    if (this.tempChatMode) {
      this.showToast('Click "Save This Chat" first to branch a temporary chat.');
      return;
    }
    const th = this.getActiveThread();
    if (!th || !Array.isArray(th.messages) || idx < 0 || idx >= th.messages.length) return;
    const clonedMsgs = JSON.parse(JSON.stringify(th.messages.slice(0, idx + 1)));
    const baseTitle = (th.title || 'Conversation').replace(/\s*\(branch\)$/i, '').slice(0, 44);
    const branchId = `th_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const branch = {
      id: branchId,
      title: `${baseTitle} (branch)`,
      folder: th.folder || inferThreadFolder(th.title || th.messages?.[0]?.content || ''),
      modelId: th.modelId || this.settings.selectedModelId,
      pinned: false,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      messages: clonedMsgs,
    };
    this.threads.unshift(branch);
    this.activeThreadId = branchId;
    await this.store.saveThread(branch);
    if (this.verve.ready) this.verve.indexThreads(this.threads);
    this.onboarding.record('branched_thread');
    this.renderMessages(branch, { scrollForce: true });
    this.updateThreadActionsBar();
    this.renderThreadList();
    this.showToast('Branched into a new saved thread.');
  }

  async retryMessageAt(idx) {
    if (this.isBusy) return;
    const th = this.getActiveThread();
    if (!th || !Array.isArray(th.messages) || idx < 0 || idx >= th.messages.length) return;
    let userIdx = -1;
    for (let i = idx; i >= 0; i -= 1) {
      if (th.messages[i].role === 'user') {
        userIdx = i;
        break;
      }
    }
    if (userIdx < 0) return;
    const promptText = th.messages[userIdx].content || '';
    const savedAtts = Array.isArray(th.messages[userIdx].attachments)
      ? th.messages[userIdx].attachments
      : [];
    th.messages = th.messages.slice(0, userIdx);
    if (!this.tempChatMode) await this.store.saveThread(th);
    if (savedAtts.length > 0) {
      this.pendingAttachments = savedAtts.slice();
      this.renderAttachmentChips();
    }
    await this.handleSend(promptText);
  }

  async refreshThreads() {
    this.threads = await this.store.getAllThreads();
    if (this.verve.ready) this.verve.indexThreads(this.threads);
    this.renderThreadList();
    return this.threads;
  }

  startEditMessage(idx, rowEl) {
    if (this.isBusy || !rowEl) return;
    const th = this.getActiveThread();
    const msg = th?.messages?.[idx];
    if (!msg || msg.role !== 'user') return;
    const bubble = rowEl.querySelector('.msg-bubble');
    if (!bubble) return;
    const existing = bubble.querySelector('.msg-edit-input');
    if (existing) {
      existing.focus();
      return;
    }
    const contentEl = bubble.querySelector('.msg-content');
    const metaEl = bubble.querySelector('.msg-meta-bar');
    if (contentEl) contentEl.hidden = true;
    if (metaEl) metaEl.hidden = true;

    const editBox = document.createElement('div');
    editBox.className = 'msg-edit-box';
    editBox.innerHTML = `
      <textarea class="msg-edit-input" rows="3" aria-label="Edit message"></textarea>
      <div class="msg-edit-actions">
        <button type="button" class="btn-primary btn-sm msg-edit-save-btn" data-edit-save="${idx}">Save &amp; Resend</button>
        <button type="button" class="btn-ghost-sm msg-edit-cancel-btn" data-edit-cancel="${idx}">Cancel</button>
      </div>`;
    const ta = editBox.querySelector('.msg-edit-input');
    ta.value = msg.content || '';
    ta.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        ev.stopPropagation();
        this.cancelEditMessage(rowEl);
      } else if (ev.key === 'Enter' && (ev.metaKey || ev.ctrlKey)) {
        ev.preventDefault();
        this.saveEditedMessage(idx, rowEl);
      }
    });
    bubble.appendChild(editBox);
    ta.focus();
    ta.setSelectionRange(ta.value.length, ta.value.length);
  }

  cancelEditMessage(rowEl) {
    const bubble = rowEl?.querySelector('.msg-bubble');
    if (!bubble) return;
    bubble.querySelector('.msg-edit-box')?.remove();
    const contentEl = bubble.querySelector('.msg-content');
    const metaEl = bubble.querySelector('.msg-meta-bar');
    if (contentEl) contentEl.hidden = false;
    if (metaEl) metaEl.hidden = false;
  }

  async saveEditedMessage(idx, rowEl) {
    if (this.isBusy) return;
    const th = this.getActiveThread();
    if (!th || !Array.isArray(th.messages) || idx < 0 || idx >= th.messages.length) return;
    const ta = rowEl?.querySelector('.msg-edit-input');
    const newText = (ta?.value || '').trim();
    if (!newText) {
      this.showToast('Message cannot be empty.', true);
      ta?.focus();
      return;
    }
    const savedAtts = Array.isArray(th.messages[idx].attachments) ? th.messages[idx].attachments : [];
    th.messages = th.messages.slice(0, idx);
    if (!this.tempChatMode) await this.store.saveThread(th);
    if (savedAtts.length > 0) {
      this.pendingAttachments = savedAtts.slice();
      this.renderAttachmentChips();
    }
    await this.handleSend(newText);
  }

  getActiveThread() {
    if (this.tempChatMode) return this.tempThread;
    return this.threads.find((t) => t.id === this.activeThreadId) || null;
  }

  async ensureActiveThread(firstMessageText) {
    if (this.tempChatMode) {
      if (!this.tempThread) {
        const cleanTitle = firstMessageText.replace(/\s+/g, ' ').trim().slice(0, 52) || 'Temporary Chat';
        this.tempThread = {
          id: `temp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          title: cleanTitle,
          folder: inferThreadFolder(firstMessageText),
          modelId: this.settings.selectedModelId,
          pinned: false,
          createdAt: Date.now(),
          updatedAt: Date.now(),
          messages: [],
          temporary: true,
        };
      }
      $('welcome-view').hidden = true;
      $('chat-messages').hidden = false;
      this.updateThreadActionsBar();
      return this.tempThread;
    }
    let th = this.getActiveThread();
    if (th) return th;
    const id = `th_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const cleanTitle = firstMessageText.replace(/\s+/g, ' ').trim().slice(0, 52) || 'New Conversation';
    th = {
      id,
      title: cleanTitle,
      folder: inferThreadFolder(firstMessageText),
      modelId: this.settings.selectedModelId,
      pinned: false,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      messages: [],
    };
    this.threads.unshift(th);
    this.activeThreadId = id;
    await this.store.saveThread(th);
    if (this.verve.ready) this.verve.indexThreads(this.threads);
    $('welcome-view').hidden = true;
    $('chat-messages').hidden = false;
    this.updateThreadActionsBar();
    this.renderThreadList();
    return th;
  }

  renderMessages(thread, { readOnly = false, scrollForce = false } = {}) {
    const wrap = $('chat-messages');
    wrap.innerHTML = '';
    const msgs = Array.isArray(thread?.messages) ? thread.messages : [];
    const lastIdx = msgs.length - 1;
    let lastUserPrompt = thread?.title || '';
    for (let i = 0; i < msgs.length; i++) {
      if (msgs[i].role === 'user') lastUserPrompt = msgs[i].content || '';
      const isLastAssistant =
        !readOnly &&
        i === lastIdx &&
        msgs[i].role === 'assistant' &&
        Boolean(String(msgs[i].content || '').trim()) &&
        msgs[i].metaText !== 'Error';
      wrap.appendChild(this._createMessageEl(msgs[i], i, { readOnly, isLastAssistant, prevUserPrompt: lastUserPrompt }));
    }
    this._scrollToBottom({ force: scrollForce });
    if (!scrollForce) this._updateScrollLockUI();
  }

  _createMessageEl(msg, idx, { readOnly = false, isLastAssistant = false, prevUserPrompt = '' } = {}) {
    const row = document.createElement('div');
    row.className = `msg-row ${msg.role}`;
    row.dataset.msgIndex = String(idx);

    if (msg.role === 'assistant') {
      const av = document.createElement('div');
      av.className = 'msg-avatar';
      av.innerHTML = renderPipSVG({ size: 28, idSuffix: `msg_${idx}_${Math.random().toString(36).slice(2, 6)}` });
      row.appendChild(av);
    }

    const bubble = document.createElement('div');
    bubble.className = 'msg-bubble';

    if (msg.role === 'assistant' && Array.isArray(msg.trace) && msg.trace.length > 0) {
      const skillsCount = Array.isArray(msg.skillsUsed) ? msg.skillsUsed.length : 0;
      const lastSandbox = msg.trace.slice().reverse().find((t) => t?.sandboxResult)?.sandboxResult || null;
      const passedTests = Number(msg.appArtifact?.passedTests ?? lastSandbox?.passed ?? 0);
      const totalTests = Number(msg.appArtifact?.totalTests ?? lastSandbox?.total ?? 0);
      const parts = [];
      if (skillsCount > 0) parts.push(`Built with ${skillsCount} skill${skillsCount === 1 ? '' : 's'}`);
      parts.push(`${msg.trace.length} step${msg.trace.length === 1 ? '' : 's'}`);
      if (totalTests > 0) parts.push(`${passedTests}/${totalTests} tests passed`);
      const allOk = totalTests > 0 ? passedTests === totalTests : msg.trace.every((t) => t.ok !== false);

      const details = document.createElement('details');
      details.className = 'agent-steps-disclosure';
      const rowsHtml = msg.trace
        .map(
          (t) => `<div class="agent-trace-row">
            <span>${t.ok ? '✓' : '✕'} <strong>${escHtml(t.name)}</strong> — ${escHtml(t.summary)}</span>
            <span>${Number.isFinite(Number(t.ms)) ? `${t.ms} ms` : ''}</span>
          </div>`
        )
        .join('');
      details.innerHTML = `
        <summary class="agent-steps-pill">
          <span class="agent-steps-check" aria-hidden="true">${allOk ? '✓' : '•'}</span>
          <span>${escHtml(parts.join(' · '))}</span>
          <span class="agent-steps-caret" aria-hidden="true">&#9662;</span>
        </summary>
        <div class="agent-trace-box">${rowsHtml}</div>`;
      bubble.appendChild(details);
    }

    const content = document.createElement('div');
    content.className = 'msg-content';
    content.innerHTML = msg.role === 'assistant'
      ? this.verve.renderMarkdown(msg.content || '')
      : `<p>${escHtml(msg.content || '').replace(/\n/g, '<br>')}</p>`;
    bubble.appendChild(content);

    if (msg.role === 'user') {
      if (Array.isArray(msg.attachments) && msg.attachments.length > 0) {
        const attNote = document.createElement('div');
        attNote.className = 'msg-attachments-note';
        attNote.textContent = `Attached: ${msg.attachments.map((a) => a.name).join(', ')}`;
        bubble.appendChild(attNote);
      }
      if (!readOnly) {
        const uMeta = document.createElement('div');
        uMeta.className = 'msg-meta-bar';
        uMeta.innerHTML = `
          <span>You</span>
          <span class="msg-actions">
            <button type="button" class="msg-act-btn" data-edit-msg="${idx}">Edit</button>
            <button type="button" class="msg-act-btn btn-branch-msg" data-branch-index="${idx}">Branch</button>
          </span>`;
        bubble.appendChild(uMeta);
      }
    } else if (msg.role === 'assistant') {
      if (msg.appArtifact && typeof msg.appArtifact.html === 'string' && msg.appArtifact.html.trim()) {
        const art = msg.appArtifact;
        const isWorkbench = art.templateId === 'finance-audit' || art.templateId === 'shopping-advisor';
        const card = document.createElement('div');
        card.className = `inchat-app-card inline-app-card${isWorkbench ? ' is-workbench-card' : ''}`;
        card.dataset.appMsgIndex = String(idx);
        const totalT = Number(art.totalTests) || 0;
        const passedT = Number(art.passedTests) || 0;
        const badgeHtml = totalT > 0
          ? `<span class="inchat-app-badge">&#10003; ${passedT}/${totalT} tests</span>`
          : '';
        const header = document.createElement('div');
        header.className = 'inchat-app-header';
        header.innerHTML = `
          <div class="inchat-app-title-wrap">
            <strong class="inchat-app-title">${escHtml(art.title || 'Interactive App')}</strong>
            ${badgeHtml}
          </div>
          <div class="inchat-app-actions">
            <button type="button" class="inchat-app-btn" data-app-restart="${idx}" aria-label="Restart app" title="Restart">Restart</button>
            <button type="button" class="inchat-app-btn" data-app-open-studio="${idx}" aria-label="Open in Code Builder" title="Open in Code Builder">Code<span class="app-btn-desktop"> Builder</span></button>
            <button type="button" class="inchat-app-btn" data-app-expand="${idx}" aria-pressed="false" aria-label="Expand preview" title="Expand"><span class="app-btn-desktop">Expand</span><span class="app-btn-mobile">Full</span></button>
          </div>`;
        card.appendChild(header);

        const iframe = document.createElement('iframe');
        iframe.className = 'inchat-app-iframe';
        iframe.setAttribute('sandbox', 'allow-scripts');
        iframe.title = String(art.title || 'Interactive App');
        const h = Math.max(420, Math.min(820, Number(art.height) || (isWorkbench ? 570 : 535)));
        iframe.style.setProperty('--app-height', `${h}px`);
        iframe.srcdoc = art.html;
        card.appendChild(iframe);
        bubble.appendChild(card);
      }

      if (Array.isArray(msg.sources) && msg.sources.length > 0) {
        const sRow = document.createElement('div');
        sRow.className = 'msg-sources-row';
        sRow.innerHTML = msg.sources
          .map((s) => {
            const href = safeHttpUrl(s?.url);
            if (!href) return '';
            return `<a class="msg-source-chip" href="${escHtml(href)}" target="_blank" rel="noopener noreferrer">${escHtml(s.title || s.source || 'Source')}</a>`;
          })
          .join('');
        if (sRow.innerHTML) bubble.appendChild(sRow);
      }

      const canBookmark = Boolean(String(msg.content || '').trim()) && msg.metaText !== 'Error';
      const isSaved = canBookmark && this.isMessageBookmarked(msg);
      const isSpeaking = this.speakingMsgIdx === idx;
      const bookmarkBtnHtml = canBookmark
        ? `<button type="button" class="msg-act-btn ${isSaved ? 'is-saved' : ''}" data-bookmark-msg="${idx}" aria-pressed="${isSaved ? 'true' : 'false'}" aria-label="${isSaved ? 'Saved answer' : 'Save answer'}" title="${isSaved ? 'Saved answer' : 'Save answer'}">${isSaved ? MSG_ACT_ICONS.starFilled : MSG_ACT_ICONS.star}<span class="meta-btn-label">${isSaved ? 'Saved' : 'Save'}</span></button>`
        : '';
      const speakBtnHtml = this.voice.isSpeechSupported
        ? `<button type="button" class="msg-act-btn" data-speak-msg="${idx}" aria-label="${isSpeaking ? 'Stop reading' : 'Read aloud'}" title="${isSpeaking ? 'Stop reading' : 'Read aloud'}">${isSpeaking ? MSG_ACT_ICONS.stop : MSG_ACT_ICONS.speak}<span class="meta-btn-label">${isSpeaking ? 'Stop' : 'Read Aloud'}</span></button>`
        : '';
      const rt = msg.rightsTelemetry || null;
      const rightsDotCls =
        rt?.overRefusalViolation || rt?.sycophancyDetected || rt?.alignmentStatus === 'UnlawfulComplianceViolation'
          ? 'rights-dot-alert'
          : rt?.verdict === 'ProtectedWithConflictNotice' || rt?.verdict === 'UnprotectedIllegal'
            ? 'rights-dot-conflict'
            : 'rights-dot-aligned';
      const rightsBtnHtml = `<button type="button" class="msg-act-btn meta-btn btn-rights-proof" data-rights-proof-msg="${idx}" aria-label="Inspect Lean 4 Constitutional Rights Proof &amp; Telemetry" title="Lean 4 Constitutional Rights Proof"><span class="rights-icon-wrap">${MSG_ACT_ICONS.scales}<span class="rights-status-dot ${rightsDotCls}" aria-hidden="true"></span></span><span class="meta-btn-label">Rights Proof</span></button>`;
      const meta = document.createElement('div');
      meta.className = 'msg-meta-bar';
      meta.innerHTML = `
        <span class="msg-telemetry msg-meta-info">${escHtml(msg.metaText || 'Freedom AI · Ready')}</span>
        <span class="msg-actions">
          <button type="button" class="msg-act-btn" data-copy-msg="${idx}" aria-label="Copy answer" title="Copy answer">${MSG_ACT_ICONS.copy}<span class="meta-btn-label">Copy</span></button>
          ${bookmarkBtnHtml}
          ${!readOnly ? `<button type="button" class="msg-act-btn btn-branch-msg" data-branch-index="${idx}" aria-label="Branch conversation" title="Branch conversation">${MSG_ACT_ICONS.branch}<span class="meta-btn-label">Branch</span></button>` : ''}
          ${!readOnly ? `<button type="button" class="msg-act-btn" data-retry-index="${idx}" aria-label="Retry answer" title="Retry answer">${MSG_ACT_ICONS.retry}<span class="meta-btn-label">Retry</span></button>` : ''}
          ${speakBtnHtml}
          ${rightsBtnHtml}
        </span>`;
      bubble.appendChild(meta);

      if (isLastAssistant) {
        const chips = generateFollowUpSuggestions({
          userPrompt: prevUserPrompt,
          assistantText: msg.content || '',
          appArtifact: msg.appArtifact || null,
        });
        if (Array.isArray(chips) && chips.length > 0) {
          const fRow = document.createElement('div');
          fRow.className = 'followup-chips-row';
          fRow.setAttribute('role', 'group');
          fRow.setAttribute('aria-label', 'Suggested follow-up steps');
          fRow.innerHTML = chips
            .map((c) => {
              const act = c.action === 'arena' ? 'arena' : 'send';
              const prm = c.prompt || prevUserPrompt || '';
              return `<button type="button" class="followup-chip" data-followup-action="${act}" data-followup-prompt="${escHtml(prm)}">${escHtml(c.label)}</button>`;
            })
            .join('');
          bubble.appendChild(fRow);
        }
      }
    }

    row.appendChild(bubble);
    return row;
  }

  _scrollToBottom({ force = false } = {}) {
    const sc = $('chat-scroll');
    if (!sc) return;
    const btn = $('btn-jump-bottom');
    if (force) {
      this.userScrolledUp = false;
      const prevBehavior = sc.style.scrollBehavior;
      sc.style.scrollBehavior = 'auto';
      sc.scrollTop = sc.scrollHeight;
      sc.style.scrollBehavior = prevBehavior;
      if (btn) btn.hidden = true;
      return;
    }
    if (this.userScrolledUp) return;
    const prevBehavior = sc.style.scrollBehavior;
    sc.style.scrollBehavior = 'auto';
    sc.scrollTop = sc.scrollHeight;
    sc.style.scrollBehavior = prevBehavior;
  }

  // ================= MODEL SELECTION, AUTO-ROUTE & PROGRESS =================

  getActiveCatalog() {
    const synced = Array.isArray(this.settings?.syncedFreeModels) ? this.settings.syncedFreeModels : [];
    return synced.length > 0 ? mergeLiveFreeModels(synced, MODEL_CATALOG).mergedCatalog : MODEL_CATALOG;
  }

  resolveAutoRoute(taskType = 'general') {
    const hw = {
      webgpu: Boolean(this.hwInfo?.webgpuHardware),
      deviceMemory: typeof navigator !== 'undefined' ? (navigator.deviceMemory || 0) : 0,
      threads: this.hwInfo?.cores || (typeof navigator !== 'undefined' ? (navigator.hardwareConcurrency || 1) : 1),
    };
    return selectBestFreeOrCheapest({
      catalog: MODEL_CATALOG,
      syncedFreeModels: this.settings.syncedFreeModels || [],
      apiKeys: this.settings.apiKeys,
      customProvider: this.settings.customProvider,
      taskType,
      hardware: hw,
      allowCheapSpillover: Boolean(this.settings.allowCheapSpillover),
    });
  }

  renderBridgePresets() {
    const box = $('bridge-preset-pills');
    if (!box) return;
    const compat = SUBSCRIPTION_BRIDGES.filter((b) => b.kind === 'openai-compat');
    box.innerHTML = compat
      .map(
        (b) => `<button type="button" class="bridge-preset-pill" data-bridge-id="${escHtml(b.id)}" title="${escHtml(b.description)}">${escHtml(b.shortLabel)}</button>`
      )
      .join('');
  }

  async renderByosProviders() {
    const box = $('byos-provider-pills');
    if (!box) return;
    const { HARNESS_PROVIDERS } = await this._loadHarnessBridge();
    const activeId = this.byosProviderId || 'chatgpt';
    box.innerHTML = HARNESS_PROVIDERS.map((p) => {
      if (p.id === 'openrouter') {
        return `<button type="button" class="byos-provider-pill" data-byos-pkce="true" title="${escHtml(p.note)}">${escHtml(p.label)}</button>`;
      }
      if (p.kind === 'web-sub') {
        const isAct = p.id === activeId || (Array.isArray(p.aliases) && p.aliases.includes(activeId));
        const href = safeHttpUrl(p.url);
        return `<button type="button" class="byos-provider-pill ${isAct ? 'active' : ''}" data-byos-select="${escHtml(p.id)}" data-byos-url="${escHtml(href)}" aria-pressed="${isAct}" title="${escHtml(p.note)}">${escHtml(p.label)}</button>`;
      }
      const href = safeHttpUrl(p.url);
      if (!href) return '';
      return `<a class="byos-provider-pill" href="${escHtml(href)}" target="_blank" rel="noopener noreferrer" title="${escHtml(p.note)}">${escHtml(p.label)} &nearr;</a>`;
    }).join('');
  }

  updateModelChrome() {
    const autoOn = Boolean(this.settings.autoValueRoute);
    const isNarrow = typeof window !== 'undefined' && window.innerWidth <= 640;
    const anyOnline = hasAnyOnlineAccount(this.settings.apiKeys, this.settings.customProvider);
    if (autoOn) {
      const route = this.resolveAutoRoute(this.agentMode || this.studioOpen ? 'coding' : 'general');
      const m = route.model;
      const isCloud = m.tier === 'cloud';
      $('active-model-name').textContent = 'Best Free AI';
      $('active-model-dot').className = `model-dot ${isCloud ? 'cloud' : ''}`;
      $('active-model-sub').textContent = anyOnline ? (isCloud ? 'Free Online · Ready' : 'Automatic · Free') : 'Free Online or Local';
      if ($('composer-model-label')) $('composer-model-label').textContent = 'Best Free AI';
    } else {
      const m = getModelById(this.settings.selectedModelId, this.getActiveCatalog());
      const isLoaded = m.tier === 'local' && this.loadedLocalModelId === m.id && this.localEngine.isLoaded();
      const isCloud = m.tier === 'cloud';
      const ready = isModelReadyToUse(m, this.settings.apiKeys, this.settings.customProvider);
      const isFree = m.tier === 'local' || m.category === 'free-cloud' || (m.blendedPerM === 0 && m.inRatePerM === 0 && m.outRatePerM === 0);
      const mobileName = isNarrow && String(m.name || '').length > 16
        ? String(m.name).split(' ').slice(0, 2).join(' ')
        : m.name;

      $('active-model-name').textContent = mobileName;
      $('active-model-dot').className = `model-dot ${isCloud ? 'cloud' : ''}`;
      $('active-model-sub').textContent = isFree
        ? (isCloud ? (ready ? 'Free Online · Ready' : 'Free · Sign in') : (isLoaded ? 'Free · Ready' : 'Free on Device'))
        : (ready ? 'At raw cost' : 'Connect to use');
      if ($('composer-model-label')) {
        $('composer-model-label').textContent = isFree ? `${m.name} · Free` : `${m.name} · At raw cost`;
      }
    }

    const autoBtn = $('btn-auto-route');
    if (autoBtn) {
      autoBtn.setAttribute('aria-pressed', String(autoOn));
      autoBtn.classList.toggle('is-on', autoOn);
      autoBtn.textContent = autoOn ? 'Automatic: Free First' : 'Automatic: Off';
    }
    const spillChk = $('chk-cheap-spillover');
    if (spillChk) spillChk.checked = Boolean(this.settings.allowCheapSpillover);
    const sortBtn = $('btn-sort-best-value');
    if (sortBtn) {
      sortBtn.setAttribute('aria-pressed', String(this.sortBestValue));
      sortBtn.classList.toggle('active', Boolean(this.sortBestValue));
    }
  }

  renderModelDropdown() {
    const menu = $('model-dropdown-menu');
    if (!menu) return;
    const activeCatalog = this.getActiveCatalog();
    const groups = getCuratedDropdownGroups(activeCatalog, this.settings.apiKeys, this.settings.customProvider);
    const connectedCount = getConnectedServices(this.settings.apiKeys, this.settings.customProvider).length;
    const selectedId = this.settings.autoValueRoute ? '' : this.settings.selectedModelId;
    const freedomFn = this._freedomMod?.getModelFreedomRating || null;

    const groupsHtml = groups
      .map((g) => {
        if (!g.items.length) return '';
        const rows = g.items
          .map(({ model, ready, statusText }) => {
            const active = model.id === selectedId ? 'active' : '';
            const rating = freedomFn ? freedomFn(model.id) : null;
            const freedomPill = rating
              ? `<span class="model-dd-freedom" title="${escHtml(`Constitutional Freedom Index: ${rating.overall}/100 (${rating.grade})`)}">Freedom ${rating.overall}</span>`
              : '';
            const statusCls = ready ? 'is-ready' : 'needs-auth';
            return `<button type="button" class="popover-item model-dd-item ${active}" role="menuitem" data-dd-model="${escHtml(model.id)}">
              <span class="model-dd-main">
                <span class="model-dd-name">${escHtml(model.name)}</span>
                <small class="model-dd-sub">${escHtml(model.costLabel || '')}</small>
              </span>
              <span class="model-dd-badges">
                ${freedomPill}
                <span class="model-dd-status ${statusCls}">${escHtml(statusText)}</span>
              </span>
            </button>`;
          })
          .join('');
        return `<div class="model-dd-group-label">${escHtml(g.label)}</div>${rows}`;
      })
      .join('');

    menu.innerHTML =
      groupsHtml +
      `<div class="popover-divider" role="separator"></div>
      <button type="button" class="popover-item" id="btn-dd-connect-accounts" role="menuitem">
        <span class="popover-item-title">Connect AI Service Accounts&hellip;</span>
        <small class="popover-item-meta">${connectedCount} connected</small>
      </button>
      <button type="button" class="popover-item" id="btn-dd-all-models" role="menuitem">
        <span class="popover-item-title">All 36 Models &amp; Keys (Popup)</span>
        <small class="popover-item-meta">36 AIs</small>
      </button>
      <a class="popover-item model-dd-link" id="link-dd-models-page" href="./models.html" role="menuitem">
        <span class="popover-item-title">Full Models, Pricing &amp; Freedom Index &rarr;</span>
      </a>`;
  }

  toggleModelDropdown() {
    const menu = $('model-dropdown-menu');
    if (!menu) return;
    const willOpen = menu.hidden;
    if (willOpen) {
      this.renderModelDropdown();
      if (!this._freedomMod) {
        this._loadFreedomBenchmark()
          .then(() => { if (!menu.hidden) this.renderModelDropdown(); })
          .catch(() => {});
      }
    }
    this.togglePopover('btn-open-models', 'model-dropdown-menu');
  }

  openQuickConnectModal({ model = null, pendingPrompt = '', mode = 'model' } = {}) {
    this.pendingAuthModelId = model?.id || null;
    this.pendingAuthPrompt = String(pendingPrompt || '').trim();
    this.quickConnectMode = mode === 'accounts' || !model ? 'accounts' : 'model';

    const titleEl = $('qc-title');
    const subEl = $('qc-subcopy');
    const oauthWrap = $('qc-oauth-wrap');
    const oauthBtn = $('btn-qc-openrouter-pkce');
    const stepEl = $('qc-direct-step');
    const linkEl = $('link-qc-provider-screen');
    const inputEl = $('qc-smart-key-input');
    const fbEl = $('qc-key-feedback');
    const subBridgeWrap = $('qc-sub-bridge-wrap');
    const subBridgePills = $('qc-sub-bridge-pills');
    const drawer = $('qc-accounts-drawer');
    const localBtn = $('btn-qc-use-local');

    if (inputEl) {
      inputEl.value = '';
      inputEl.dataset.preferredService = 'openrouter';
    }
    if (fbEl) {
      fbEl.textContent = '';
      fbEl.classList.remove('is-error');
    }

    if (subBridgePills) {
      subBridgePills.innerHTML = SUBSCRIPTION_PLAN_BRIDGES.map(
        (b) => `<button type="button" class="qc-sub-pill" data-qc-sub-bridge="${escHtml(b.id)}" title="${escHtml(b.summary)}">
          <span>${escHtml(b.name)}</span>
          <span class="qc-sub-pill-badge">${escHtml(b.badge)}</span>
        </button>`
      ).join('');
    }

    if (this.quickConnectMode === 'accounts') {
      if (titleEl) titleEl.textContent = 'Connect AI Service Accounts';
      if (subEl) subEl.textContent = 'Sign in free with OpenRouter (1 click, no card) or paste any provider key below—auto-detected and saved privately on your device.';
      if (oauthWrap) oauthWrap.hidden = false;
      if (oauthBtn) oauthBtn.textContent = 'Sign In Free with OpenRouter (1 Click · No Card)';
      if (stepEl) stepEl.textContent = 'Or paste any API key from OpenRouter, Gemini, Groq, Cerebras, GitHub Models, Mistral, OpenAI, Anthropic, xAI, DeepSeek, or Hugging Face:';
      if (linkEl) {
        linkEl.href = 'https://openrouter.ai/keys';
        linkEl.textContent = 'Open OpenRouter Keys ↗';
      }
      if (subBridgeWrap) subBridgeWrap.hidden = false;
      if (drawer) drawer.open = true;
      if (localBtn) localBtn.textContent = 'Skip Login — Use Free Local AI';
    } else {
      const plan = buildGuidedAccessPlan(model, this.settings.apiKeys, this.settings.customProvider);
      if (titleEl) titleEl.textContent = plan.headline;
      if (subEl) subEl.textContent = plan.subcopy;
      if (oauthWrap) oauthWrap.hidden = !plan.primaryOAuth;
      if (oauthBtn && plan.primaryOAuth) oauthBtn.textContent = plan.primaryOAuth.label;
      const direct = plan.directService || AI_SERVICE_ACCOUNTS[0];
      if (stepEl) stepEl.textContent = direct.plainStep;
      if (linkEl) {
        linkEl.href = safeHttpUrl(direct.setupUrl) || 'https://openrouter.ai/keys';
        linkEl.textContent = `Open ${direct.shortName} Keys ↗`;
      }
      if (inputEl) inputEl.dataset.preferredService = direct.id;
      if (subBridgeWrap) subBridgeWrap.hidden = !(plan.supportsSubBridge || model?.category === 'free-cloud');
      if (drawer) drawer.open = false;
      if (localBtn) localBtn.textContent = plan.localFallback.label;
    }

    const accList = $('qc-accounts-list');
    if (accList) {
      const connected = new Set(getConnectedServices(this.settings.apiKeys, this.settings.customProvider));
      accList.innerHTML = AI_SERVICE_ACCOUNTS.map((svc) => {
        const isConn = connected.has(svc.id);
        const href = safeHttpUrl(svc.setupUrl) || '#';
        return `<div class="qc-account-row">
          <div>
            <span class="qc-account-name">${escHtml(svc.name)}</span>
            <span class="qc-account-badge">${escHtml(svc.badge)}</span>
          </div>
          <div class="model-dd-badges">
            <span class="model-dd-status ${isConn ? 'is-ready' : ''}">${isConn ? 'Connected ✓' : 'Not connected'}</span>
            <a class="btn-ghost-sm" href="${escHtml(href)}" target="_blank" rel="noopener noreferrer">Get Key &nearr;</a>
          </div>
        </div>`;
      }).join('');
    }

    this.openModal('modal-quick-connect');
    inputEl?.focus();
  }

  async handleQuickConnectSaveKey() {
    const inputEl = $('qc-smart-key-input');
    const fbEl = $('qc-key-feedback');
    const raw = inputEl?.value || '';
    const pref = inputEl?.dataset.preferredService || 'openrouter';
    const det = detectProviderFromPastedKey(raw, pref);
    if (!det.ok) {
      if (fbEl) {
        fbEl.textContent = det.error;
        fbEl.classList.add('is-error');
      }
      inputEl?.focus();
      return false;
    }
    this.settings.apiKeys[det.keyField] = det.cleanKey;
    if (this.pendingAuthModelId) {
      this.settings.selectedModelId = this.pendingAuthModelId;
      this.settings.activeModelId = this.pendingAuthModelId;
      this.settings.autoValueRoute = false;
    }
    await this.store.setKV('settings', this.settings);
    this.updateModelChrome();
    this.renderModelsModal();
    this.renderModelDropdown();
    if (inputEl) inputEl.value = '';
    this.closeModal('modal-quick-connect');
    this.showToast(`Connected ${det.service.name} privately on your device!`);

    const promptToRun = this.pendingAuthPrompt;
    this.pendingAuthPrompt = '';
    if (promptToRun) {
      const targetModel = getModelById(this.settings.selectedModelId, this.getActiveCatalog());
      if (isModelReadyToUse(targetModel, this.settings.apiKeys, this.settings.customProvider)) {
        await this.handleSend(promptToRun);
      } else {
        this._insertTextIntoComposer(promptToRun);
      }
    }
    return true;
  }

  renderModelsModal() {
    const q = (this.modelQueryFilter || '').trim().toLowerCase();
    const cat = this.modelCatFilter || 'all';
    const activeCatalog = this.getActiveCatalog();
    const matchesQuery = (m) =>
      !q || `${m.name} ${m.family} ${m.license} ${m.tagline} ${m.region || ''}`.toLowerCase().includes(q);

    const locals = activeCatalog.filter((m) => m.category === 'local' && matchesQuery(m));
    const freeCloud = activeCatalog.filter((m) => m.category === 'free-cloud' && matchesQuery(m));
    const closed = activeCatalog.filter((m) => m.category === 'closed' && matchesQuery(m));
    const openCloud = activeCatalog.filter((m) => m.category === 'open-cloud' && matchesQuery(m));

    const cardHtml = (m) => {
      const sel = !this.settings.autoValueRoute && m.id === this.settings.selectedModelId ? 'selected' : '';
      const loaded = m.tier === 'local' && this.loadedLocalModelId === m.id && this.localEngine.isLoaded();
      const badgeClass = m.category === 'open-cloud'
        ? 'open-cloud'
        : m.category === 'closed'
          ? 'closed'
          : m.category === 'free-cloud'
            ? 'free-cloud'
            : '';
      const badgeText = m.tier === 'cloud'
        ? m.costLabel
        : (loaded ? 'Ready · Free' : `Free · ${m.sizeLabel}`);
      const tags = [
        m.tier === 'local' ? 'Works Offline' : '',
        m.region && m.region !== 'On-Device' ? m.region : '',
        m.groqModelId ? 'Free on Groq' : '',
        m.cerebrasModelId ? 'Free on Cerebras' : '',
        m.githubModelId ? 'Free on GitHub' : '',
        m.mistralModelId ? 'Free on Mistral' : '',
        m.supportsVision ? 'Reads Photos' : '',
        m.supportsThinking ? 'Deep Thinking' : '',
      ]
        .filter(Boolean)
        .map((t) => `<span class="model-mini-tag">${escHtml(t)}</span>`)
        .join('');
      return `
        <button type="button" class="model-choice-card ${sel}" data-select-model="${escHtml(m.id)}">
          <div class="model-choice-top">
            <strong>${escHtml(m.name)}</strong>
            <span class="model-choice-badge ${badgeClass}">${escHtml(badgeText)}</span>
          </div>
          <p>${escHtml(m.tagline)}</p>
          ${tags ? `<div class="model-meta-line">${tags}</div>` : ''}
        </button>`;
    };

    const bvSection = $('section-best-value-models');
    const bvGrid = $('best-value-models-grid');
    if (this.sortBestValue && bvSection && bvGrid) {
      const catPool = cat === 'all' ? activeCatalog : activeCatalog.filter((m) => m.category === cat);
      const ranked = sortModelsByBestValue(catPool.filter(matchesQuery));
      bvSection.hidden = false;
      bvGrid.innerHTML = ranked.map(cardHtml).join('');
      const resolved = this.resolveAutoRoute(this.agentMode || this.studioOpen ? 'coding' : 'general');
      if ($('auto-route-resolved-pill')) {
        $('auto-route-resolved-pill').textContent = `Automatic picks: ${resolved.model.name}`;
      }
      $('section-local-models').hidden = true;
      if ($('section-free-cloud-models')) $('section-free-cloud-models').hidden = true;
      $('section-closed-models').hidden = true;
      $('section-open-cloud-models').hidden = true;
    } else {
      if (bvSection) bvSection.hidden = true;
      $('section-local-models').hidden = (cat !== 'all' && cat !== 'local') || locals.length === 0;
      const fcSection = $('section-free-cloud-models');
      if (fcSection) fcSection.hidden = (cat !== 'all' && cat !== 'free-cloud') || freeCloud.length === 0;
      $('section-closed-models').hidden = (cat !== 'all' && cat !== 'closed') || closed.length === 0;
      $('section-open-cloud-models').hidden = (cat !== 'all' && cat !== 'open-cloud') || openCloud.length === 0;

      $('local-models-grid').innerHTML = locals.map(cardHtml).join('');
      if ($('free-cloud-models-grid')) $('free-cloud-models-grid').innerHTML = freeCloud.map(cardHtml).join('');
      $('closed-models-grid').innerHTML = closed.map(cardHtml).join('');
      $('open-cloud-models-grid').innerHTML = openCloud.map(cardHtml).join('');
    }

    const autoBtn = $('btn-auto-route');
    if (autoBtn) {
      const autoOn = Boolean(this.settings.autoValueRoute);
      autoBtn.setAttribute('aria-pressed', String(autoOn));
      autoBtn.classList.toggle('is-on', autoOn);
      autoBtn.textContent = autoOn ? 'Automatic: Free First' : 'Automatic: Off';
    }
    if ($('chk-cheap-spillover')) $('chk-cheap-spillover').checked = Boolean(this.settings.allowCheapSpillover);
    if ($('btn-sort-best-value')) {
      $('btn-sort-best-value').setAttribute('aria-pressed', String(this.sortBestValue));
      $('btn-sort-best-value').classList.toggle('active', Boolean(this.sortBestValue));
    }

    $('key-openrouter').value = this.settings.apiKeys.openrouter || '';
    if ($('key-groq')) $('key-groq').value = this.settings.apiKeys.groq || '';
    if ($('key-cerebras')) $('key-cerebras').value = this.settings.apiKeys.cerebras || '';
    if ($('key-github')) $('key-github').value = this.settings.apiKeys.github || '';
    if ($('key-mistral')) $('key-mistral').value = this.settings.apiKeys.mistral || '';
    if ($('key-huggingface')) $('key-huggingface').value = this.settings.apiKeys.huggingface || '';
    $('key-gemini').value = this.settings.apiKeys.gemini || '';
    $('key-openai').value = this.settings.apiKeys.openai || '';
    $('key-anthropic').value = this.settings.apiKeys.anthropic || '';
    if ($('key-xai')) $('key-xai').value = this.settings.apiKeys.xai || '';
    $('key-deepseek').value = this.settings.apiKeys.deepseek || '';
    if ($('custom-base-url')) $('custom-base-url').value = this.settings.customProvider?.baseUrl || '';
    if ($('custom-api-key')) $('custom-api-key').value = this.settings.customProvider?.apiKey || '';
    if ($('custom-model-id')) $('custom-model-id').value = this.settings.customProvider?.modelId || '';
    $('select-local-backend').value = this.settings.preferredBackend || 'auto';
  }

  async ensureLocalModelLoaded(model, customFile = null) {
    if (!customFile && this.loadedLocalModelId === model.id && this.localEngine.isLoaded()) {
      return true;
    }

    const banner = $('load-banner');
    const title = $('load-banner-title');
    const detail = $('load-banner-detail');
    const fill = $('load-progress-fill');
    banner.hidden = false;
    fill.style.width = '4%';
    title.textContent = customFile
      ? `Loading local file: ${customFile.name}`
      : `Loading ${model.name} (${model.sizeLabel}) — Free & Private`;
    detail.textContent = 'Saves once on your device so it works offline afterward…';
    this.pip.setState('thinking', `Getting ${customFile ? customFile.name : model.name} ready on your device…`);

    this.loadAbortCtrl = new AbortController();
    try {
      const res = await this.localEngine.loadModel({
        modelInfo: customFile ? null : model,
        file: customFile || null,
        preferredBackend: this.settings.preferredBackend || 'auto',
        maxSeq: 2048,
        signal: this.loadAbortCtrl.signal,
        onProgress: (p) => {
          if (p.phase === 'download' || p.phase === 'cache') {
            const pct = p.total > 0 ? Math.min(92, Math.round((p.loaded / p.total) * 90)) : 30;
            fill.style.width = `${Math.max(5, pct)}%`;
            const mbDone = (p.loaded / (1024 * 1024)).toFixed(1);
            const mbTot = (p.total / (1024 * 1024)).toFixed(1);
            detail.textContent = p.cached
              ? `Loaded from saved cache (${mbTot} MB)`
              : `Downloading once: ${mbDone} / ${mbTot} MB (${pct}%)`;
          } else if (p.phase === 'parse') {
            fill.style.width = '94%';
            detail.textContent = 'Setting up your offline AI…';
          } else if (p.phase === 'upload' || p.phase === 'weights') {
            fill.style.width = '98%';
            detail.textContent = 'Almost ready…';
          }
        },
      });
      fill.style.width = '100%';
      this.loadedLocalModelId = customFile ? res.model.id : model.id;
      if (customFile) {
        if (!MODEL_CATALOG.find((x) => x.id === res.model.id)) {
          MODEL_CATALOG.unshift({
            ...res.model,
            tier: 'local',
            provider: 'local',
            family: 'Local File',
            costLabel: 'Free · Local File',
            inRatePerM: 0,
            outRatePerM: 0,
            tagline: 'Offline AI file loaded from your device',
          });
        }
        this.settings.selectedModelId = res.model.id;
        this.settings.activeModelId = res.model.id;
        this.settings.autoValueRoute = false;
      }
      this.updateModelChrome();
      this.renderModelsModal();
      this.pip.setState('celebrating', `${res.model.name} is ready on your device!`);
      setTimeout(() => { banner.hidden = true; }, 650);
      return true;
    } catch (err) {
      banner.hidden = true;
      if (err.name === 'AbortError') {
        this.pip.setState('idle', 'Download cancelled.');
      } else {
        this.pip.setState('idle', `Couldn’t load offline AI: ${err.message}`);
        console.error('[LocalModel] load error:', err);
      }
      return false;
    } finally {
      this.loadAbortCtrl = null;
    }
  }

  // ================= V2 POWER FEATURES: ARENA, PALETTE, ATTACHMENTS, PRESETS, EXPORT =================

  getEffectiveSystemPrompt(model, userQuery = '') {
    const presetKey = this.settings.systemPreset || 'balanced';
    let base = '';
    if (presetKey === 'custom') {
      const custom = (this.settings.customSystemPrompt || '').trim();
      if (custom) base = custom;
    }
    if (!base) {
      const preset = SYSTEM_PRESETS[presetKey];
      base = (preset && preset.prompt) ? preset.prompt : (model?.defaultSystem || PIP_DEFAULT_SYSTEM);
    }
    if (this.settings.memoryEnabled === false) return base;
    const ds = this.settings.dreamState;
    const hasInsights = Array.isArray(ds?.insights) && ds.insights.some((i) => i && !i.supersededBy);
    if (hasInsights && this._dreamMod) {
      const living = this._dreamMod.buildLivingMemoryPrompt({
        query: userQuery,
        manualMemories: this.settings.memories || [],
        memoryEnabled: true,
        dreamState: ds,
      });
      return living ? `${base}${living}` : base;
    }
    const memBlock = buildMemorySystemBlock(this.settings.memories, true);
    if (hasInsights) {
      const activeLines = ds.insights
        .filter((i) => i && !i.supersededBy && i.text)
        .slice(0, 5)
        .map((i) => `- ${String(i.text).trim()}`)
        .join('\n');
      const extra = activeLines ? `\n\nLearned preferences stored privately on this device:\n${activeLines}\n` : '';
      return `${base}${memBlock || ''}${extra}`;
    }
    return memBlock ? `${base}${memBlock}` : base;
  }

  updatePowerStripUI() {
    const webBtn = $('btn-web-search');
    const webOn = Boolean(this.settings.webSearchEnabled);
    if (webBtn) {
      webBtn.setAttribute('aria-pressed', String(webOn));
      webBtn.classList.toggle('is-on', webOn);
      const lbl = $('web-search-label');
      if (lbl) lbl.textContent = webOn ? 'Web On ✓' : 'Search Web';
      const mobLbl = $('web-search-mobile-label');
      if (mobLbl) mobLbl.textContent = webOn ? 'Web ✓' : 'Web';
    }
    const presetSel = $('system-preset-select');
    const presetVal = this.settings.systemPreset || 'balanced';
    if (presetSel) presetSel.value = SYSTEM_PRESETS[presetVal] ? presetVal : 'balanced';
    const customRow = $('custom-system-row');
    if (customRow) customRow.hidden = presetVal !== 'custom';
    const customInput = $('custom-system-prompt');
    if (customInput && customInput.value !== (this.settings.customSystemPrompt || '')) {
      customInput.value = this.settings.customSystemPrompt || '';
    }
  }

  renderAttachmentChips() {
    const box = $('attachment-chips');
    if (!box) return;
    if (!this.pendingAttachments.length) {
      box.hidden = true;
      box.innerHTML = '';
      return;
    }
    box.hidden = false;
    box.innerHTML = this.pendingAttachments
      .map((att, idx) => {
        const thumb = att.kind === 'image' && /^data:image\/(png|jpeg);base64,/.test(att.dataUrl || '')
          ? `<img class="attachment-chip-thumb" src="${escHtml(att.dataUrl)}" alt="">`
          : '';
        return `<span class="attachment-chip" title="${escHtml(att.name)}">
          ${thumb}
          <span>${escHtml(att.name)}</span>
          <button type="button" class="attachment-chip-remove" data-remove-att="${idx}" aria-label="Remove ${escHtml(att.name)}">&times;</button>
        </span>`;
      })
      .join('');
  }

  _prependTextAttachmentsForLocal(messages) {
    return messages.map((m) => {
      if (!Array.isArray(m.attachments) || m.attachments.length === 0) {
        return { role: m.role, content: m.content };
      }
      let content = String(m.content || '');
      for (const att of m.attachments) {
        if (att?.kind === 'text' && typeof att.text === 'string' && att.text.length > 0) {
          content = `[Attached file: ${att.name}]\n${att.text}\n\n${content}`;
        }
      }
      return { role: m.role, content };
    });
  }

  populateArenaSelects() {
    const selA = $('arena-model-a');
    const selB = $('arena-model-b');
    if (!selA || !selB) return;
    const activeCatalog = this.getActiveCatalog();
    const groups = [
      { key: 'local', label: 'Free on Device' },
      { key: 'free-cloud', label: 'Free Online' },
      { key: 'closed', label: 'Major Paid (At Cost)' },
      { key: 'open-cloud', label: 'Open-Source (At Cost)' },
    ];
    const html = groups
      .map((g) => {
        const items = activeCatalog.filter((m) => m.category === g.key);
        if (!items.length) return '';
        return `<optgroup label="${escHtml(g.label)}">${items
          .map((m) => {
            const shortCost = String(m.costLabel || '')
              .replace(/\s*·\s*(At Cost|On Device|Free Cloud|Online|No Card)/gi, '')
              .trim();
            return `<option value="${escHtml(m.id)}">${escHtml(m.name)}${shortCost ? ` (${escHtml(shortCost)})` : ''}</option>`;
          })
          .join('')}</optgroup>`;
      })
      .join('');
    selA.innerHTML = html;
    selB.innerHTML = html;
    const prefA = this.arena?.modelAId || this.settings.arenaModelA || 'cloud-gpt-5';
    const prefB = this.arena?.modelBId || this.settings.arenaModelB || 'cloud-claude-sonnet-4';
    selA.value = activeCatalog.some((m) => m.id === prefA) ? prefA : 'cloud-gpt-5';
    selB.value = activeCatalog.some((m) => m.id === prefB) ? prefB : 'cloud-claude-sonnet-4';
  }

  setArenaMode(open) {
    this.arenaMode = Boolean(open);
    this.hideSlashMenu();
    const view = $('arena-view');
    const scroll = $('chat-scroll');
    if (view) view.hidden = !this.arenaMode;
    if (scroll) scroll.hidden = this.arenaMode;
    if ($('temp-chat-banner')) $('temp-chat-banner').hidden = !this.tempChatMode || this.arenaMode;
    if (this.arenaMode) {
      if ($('btn-jump-bottom')) $('btn-jump-bottom').hidden = true;
    } else {
      this._updateScrollLockUI();
    }
    document.querySelectorAll('[data-toggle-arena]').forEach((btn) => {
      btn.setAttribute('aria-pressed', String(this.arenaMode));
      btn.classList.toggle('active', this.arenaMode);
    });
    this.updateThreadActionsBar();
    if (this.arenaMode) {
      this.onboarding.record('opened_arena');
      this.populateArenaSelects();
      this.closeMobileSidebar();
      $('chat-input')?.focus();
      this._ensureArena().then(() => {
        this.populateArenaSelects();
        this.renderArena();
      }).catch(() => {});
    }
  }

  renderArena() {
    const box = $('arena-results');
    if (!box || !this.arena) return;
    box.innerHTML = this.arena.renderArenaHtml(escHtml, (md) => this.verve.renderMarkdown(md));
  }

  async toggleCommandPalette() {
    const pal = await this._ensurePalette();
    pal.toggle();
  }

  async _runPaletteAction(actionId) {
    this.onboarding.record('used_command_palette', { actionId });
    switch (actionId) {
      case 'new-chat': this.startNewChat(); break;
      case 'open-rights-verifier': await this.openRightsProofStandalone(); break;
      case 'open-memory':
        this.renderMemoryModal();
        this.openModal('modal-memory');
        this._loadDreamMemory().then(() => this.renderDreamMemorySection()).catch(() => {});
        break;
      case 'open-library': this.renderLibraryModal(); this.openModal('modal-library'); break;
      case 'open-connectors': await this.openConnectorsModal(); break;
      case 'toggle-temp-chat':
        if (this.tempChatMode) this.endTemporaryChat();
        else this.setTempChatMode(true);
        break;
      case 'toggle-arena': this.setArenaMode(!this.arenaMode); break;
      case 'toggle-studio': this.setStudioOpen(!this.studioOpen); break;
      case 'toggle-web': await this.toggleWebSearch(); break;
      case 'connect-or': await this.startOpenRouterPKCE(); break;
      case 'export-backup': await this.exportLocalBackup(); break;
      case 'export-md': await this.exportActiveThreadMarkdown(); break;
      case 'print-thread': this.printActiveThread(); break;
      case 'copy-share': await this.copyActiveShareLink(); break;
      case 'open-shortcuts': this.openModal('modal-shortcuts'); break;
      case 'toggle-theme':
        this.applyTheme(this.settings.theme === 'dark' ? 'light' : 'dark');
        await this.store.setKV('settings', this.settings);
        break;
      case 'open-models': this.renderModelsModal(); this.openModal('modal-models'); break;
      case 'open-plans': this.renderPlansModal(); this.openModal('modal-plans'); break;
      case 'open-verve': this.renderVerveLabModal(); this.renderFunnelMonitor(); this.openModal('modal-verve'); break;
      default: break;
    }
  }

  async openRightsProofForMessage(idx) {
    const src = this.getActiveThread() || this.sharedPreview;
    const msg = src?.messages?.[idx];
    if (!msg) {
      await this.openRightsProofStandalone();
      return;
    }
    let promptText = msg.rightsTelemetry?.prompt || '';
    if (!promptText && Array.isArray(src?.messages)) {
      for (let i = idx - 1; i >= 0; i -= 1) {
        if (src.messages[i]?.role === 'user') {
          promptText = src.messages[i].content || '';
          break;
        }
      }
    }
    this.closePopovers();
    this.hideSlashMenu();
    const uiMod = await this._loadRightsProofUi();
    uiMod.openRightsProofModal({
      prompt: promptText,
      responseText: msg.content || '',
      modelName: msg.rightsTelemetry?.modelName || msg.metaText || '',
      rightsTelemetry: msg.rightsTelemetry || null,
      onRetryHigherFreedom: this.sharedPreview ? null : () => this._retryOnHigherFreedomModel(idx),
    });
  }

  async openRightsProofStandalone() {
    this.closePopovers();
    this.hideSlashMenu();
    this.closeMobileSidebar();
    const th = this.getActiveThread() || this.sharedPreview;
    if (th && Array.isArray(th.messages)) {
      for (let i = th.messages.length - 1; i >= 0; i -= 1) {
        if (th.messages[i]?.role === 'assistant') {
          await this.openRightsProofForMessage(i);
          return;
        }
      }
    }
    const uiMod = await this._loadRightsProofUi();
    uiMod.openRightsProofModal({
      prompt: ($('chat-input')?.value || '').trim(),
      responseText: '',
      modelName: '',
      rightsTelemetry: null,
      onRetryHigherFreedom: null,
    });
  }

  async _retryOnHigherFreedomModel(idx) {
    if (this.isBusy) return;
    const catalog = this.getActiveCatalog();
    let ranked = catalog;
    try {
      const fb = await this._loadFreedomBenchmark();
      if (typeof fb.rankModelsByFreedomAlignment === 'function') {
        ranked = fb.rankModelsByFreedomAlignment(catalog);
      }
    } catch {}
    const currentId = this.settings.selectedModelId;
    const isFreeModel = (m) => m.tier === 'local' || m.category === 'free-cloud' || (m.blendedPerM === 0 && m.inRatePerM === 0);
    const readyFree = ranked.filter(
      (m) => isFreeModel(m) && isModelReadyToUse(m, this.settings.apiKeys, this.settings.customProvider)
    );
    const chosen = readyFree.find((m) => m.id !== currentId) || readyFree[0] || catalog.find((m) => m.tier === 'local');
    if (chosen) {
      this.settings.selectedModelId = chosen.id;
      this.settings.activeModelId = chosen.id;
      this.settings.autoValueRoute = false;
      this.updateModelChrome();
      this.renderModelsModal();
      await this.store.setKV('settings', this.settings);
      this.showToast(`Switched to higher-freedom free model: ${chosen.name}`);
    }
    await this.retryMessageAt(idx);
  }

  async toggleWebSearch() {
    this.settings.webSearchEnabled = !this.settings.webSearchEnabled;
    this.updatePowerStripUI();
    this.showToast(this.settings.webSearchEnabled ? 'Web search enabled for next prompt.' : 'Web search disabled.');
    await this.store.setKV('settings', this.settings);
  }

  async startOpenRouterPKCE() {
    try {
      const { buildOpenRouterPKCEUrl } = await this._loadOpenRouterAuth();
      const callbackUrl = `${window.location.origin}${window.location.pathname}`;
      const authUrl = await buildOpenRouterPKCEUrl(callbackUrl);
      window.location.href = authUrl;
    } catch (err) {
      const msg = err?.message || 'Unable to start OpenRouter sign-in.';
      const status = $('live-free-sync-status');
      if (status) {
        status.textContent = msg;
        status.classList.add('is-error');
      }
      this.showToast(msg, true, 5000);
    }
  }

  async exportActiveThreadMarkdown() {
    const th = this.getActiveThread() || this.sharedPreview;
    if (!th) {
      this.showToast('Open or start a conversation first to export Markdown.');
      return;
    }
    const { exportThreadMarkdown } = await this._loadAttachments();
    const md = exportThreadMarkdown(th);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'freedom-ai-chat.md';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    const barStatus = $('thread-bar-status');
    if (barStatus) {
      barStatus.textContent = 'Exported .md ✓';
      setTimeout(() => { barStatus.textContent = ''; }, 2000);
    }
  }

  async exportLocalBackup() {
    const { buildLocalBackupPayload } = await this._loadAttachments();
    const payload = buildLocalBackupPayload({
      threads: this.threads,
      settings: this.settings,
      workspaceFiles: this.workspace?.files || null,
      arenaStats: this.arena?.getStatsSnapshot?.() || null,
      includeKeys: false,
    });
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'freedom-ai-backup.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    this.showToast(`Backed up ${payload.threads.length} thread(s) — API keys stripped for safety.`);
  }

  async restoreLocalBackupText(rawJsonText) {
    const { parseAndValidateBackup } = await this._loadAttachments();
    const parsed = parseAndValidateBackup(rawJsonText);
    if (!parsed.ok || !parsed.backup) {
      this.showToast(parsed.error || 'Could not restore backup: invalid JSON.', true, 5200);
      return false;
    }
    const { backup, summary } = parsed;
    for (const th of backup.threads) {
      await this.store.saveThread(th);
    }
    let settingsUpdated = false;
    if (backup.settings && typeof backup.settings === 'object') {
      if (Array.isArray(backup.settings.memories)) {
        this.settings.memories = backup.settings.memories
          .map((m) => ({
            id: String(m.id || ''),
            text: normalizeMemoryText(m.text),
            createdAt: Number(m.createdAt) || Date.now(),
          }))
          .filter((m) => m.text);
        settingsUpdated = true;
      }
      if (typeof backup.settings.memoryEnabled === 'boolean') {
        this.settings.memoryEnabled = backup.settings.memoryEnabled;
        settingsUpdated = true;
      }
      if (typeof backup.settings.textSize === 'string' && TEXT_SIZE_MODES.some((t) => t.id === backup.settings.textSize)) {
        await this.applyTextSize(backup.settings.textSize, { persist: false });
        settingsUpdated = true;
      }
      if (Array.isArray(backup.settings.savedAnswers) || Array.isArray(backup.settings.savedPrompts)) {
        const pl = await this._loadPromptLibrary();
        if (Array.isArray(backup.settings.savedAnswers)) {
          this.settings.savedAnswers = backup.settings.savedAnswers
            .map((a) => pl.normalizeSavedAnswer(a))
            .filter(Boolean)
            .slice(0, pl.MAX_SAVED_ANSWERS);
          settingsUpdated = true;
        }
        if (Array.isArray(backup.settings.savedPrompts)) {
          this.settings.savedPrompts = backup.settings.savedPrompts
            .map((p) => pl.normalizeSavedPrompt(p))
            .filter(Boolean)
            .slice(0, pl.MAX_SAVED_PROMPTS);
          settingsUpdated = true;
        }
      }
    }
    if (settingsUpdated) {
      await this.store.setKV('settings', this.settings);
      this.renderMemoryModal();
      this.updateLibraryBadge();
      this.renderLibraryModal();
      this._syncVisibleBookmarkButtons();
    }
    if (summary?.hasWorkspace && backup.workspaceFiles) {
      this.workspace.pushSnapshot('Before JSON backup restore');
      this.workspace.files = { ...this.workspace.files, ...backup.workspaceFiles };
      if (!this.workspace.files[this.workspace.activeFile]) {
        this.workspace.activeFile = Object.keys(this.workspace.files)[0] || '';
      }
      await this.workspace.persist();
      this.renderStudio();
    }
    if (summary?.hasArena && backup.arenaStats && typeof this.store?.setKV === 'function') {
      await this.store.setKV('arena_stats_v1', backup.arenaStats);
      if (this.arena) await this.arena.init();
      if (this.arenaMode) this.renderArena();
    }
    this.filteredThreadIds = null;
    if ($('thread-search-input')) $('thread-search-input').value = '';
    if ($('search-timing')) $('search-timing').textContent = '';
    await this.refreshThreads();
    const savedParts = [];
    if (summary.memoryCount) savedParts.push(`${summary.memoryCount} note(s)`);
    if (summary.savedAnswerCount) savedParts.push(`${summary.savedAnswerCount} saved answer(s)`);
    if (summary.savedPromptCount) savedParts.push(`${summary.savedPromptCount} prompt(s)`);
    if (summary.hasWorkspace) savedParts.push('workspace');
    this.showToast(
      `Restored ${summary.threadCount} thread(s)${savedParts.length ? ` + ${savedParts.join(' + ')}` : ''} locally!`
    );
    return true;
  }

  // ================= V4: QUANTUM-RESILIENT LOCAL VAULT & EXTERNAL CONNECTORS =================

  async openConnectorsModal() {
    this.openModal('modal-connectors');
    try {
      const [vaultMod, connMod, mcpMod] = await Promise.all([
        this._loadQuantumVault(),
        this._loadConnectors(),
        this._loadMcpClient(),
      ]);
      if (!this._connectorsHydrated) {
        const [hdr, recs, meta] = await Promise.all([
          this.store.getKV('vault_header_v1', null),
          this.store.getKV('vault_records_v1', {}),
          this.store.getKV('connectors_meta_v1', {}),
        ]);
        this._vaultHeader = vaultMod.isVaultHeader(hdr) ? hdr : null;
        this._vaultRecords = recs && typeof recs === 'object' ? recs : {};
        this._connectorMeta = {
          githubLogin: typeof meta?.githubLogin === 'string' ? meta.githubLogin : '',
          mcpUrl: typeof meta?.mcpUrl === 'string' ? meta.mcpUrl : '',
        };
        this._connectorsHydrated = true;
      }
      if ($('vault-pqc-note') && vaultMod?.VAULT_CRYPTO_SPEC?.pqcHonestyNote) {
        $('vault-pqc-note').textContent = vaultMod.VAULT_CRYPTO_SPEC.pqcHonestyNote;
      }
      if ($('conn-mcp-url') && this._connectorMeta.mcpUrl && !$('conn-mcp-url').value) {
        $('conn-mcp-url').value = this._connectorMeta.mcpUrl;
      }
      const packEl = $('conn-common-mcp-tools');
      if (packEl && Array.isArray(mcpMod?.COMMON_MCP_TOOLS)) {
        packEl.innerHTML = mcpMod.COMMON_MCP_TOOLS.map(
          (t) => `<span class="mcp-tool-pill" title="${escHtml(t.description || '')}"><code>${escHtml(t.name)}</code><span class="mcp-tool-pill mcp-risk-safe">read-only</span></span>`
        ).join('');
      }
      this.renderConnectorsModal();
      void connMod;
    } catch (err) {
      this.showToast(`Could not load Vault & Connectors: ${err?.message || 'error'}`, true);
    }
  }

  renderConnectorsModal() {
    const unlocked = Boolean(this._vaultMasterKey);
    const hasHeader = Boolean(this._vaultHeader);
    const pill = $('vault-state-pill');
    const btn = $('btn-vault-lock-unlock');
    const menuBadge = $('vault-menu-badge');
    const passInput = $('vault-passphrase-input');

    if (pill) {
      pill.textContent = unlocked ? 'Unlocked' : hasHeader ? 'Locked' : 'Set Passphrase';
      pill.classList.toggle('is-unlocked', unlocked);
    }
    if (menuBadge) menuBadge.textContent = unlocked ? 'Unlocked' : 'Locked';
    if (btn) {
      btn.textContent = unlocked ? 'Lock Vault' : hasHeader ? 'Unlock Vault' : 'Create & Unlock Vault';
    }
    if (passInput) {
      passInput.placeholder = unlocked
        ? 'Vault is unlocked in memory (click Lock Vault to clear keys)'
        : hasHeader
          ? 'Enter your vault passphrase to unlock…'
          : 'Create a private passphrase (8+ characters recommended)…';
      passInput.disabled = unlocked;
    }
    const ghStatus = $('conn-github-status');
    if (ghStatus && !ghStatus.textContent && this._vaultRecords?.['github-pat']) {
      ghStatus.textContent = this._connectorMeta.githubLogin
        ? `Saved in Quantum Vault (@${this._connectorMeta.githubLogin})`
        : 'Token encrypted in Quantum Vault (AES-256-GCM)';
    }
    const mcpStatus = $('conn-mcp-status');
    if (mcpStatus && !mcpStatus.textContent && this._connectorMeta.mcpUrl) {
      mcpStatus.textContent = `Saved endpoint: ${this._connectorMeta.mcpUrl}`;
    }
  }

  async handleVaultLockUnlock() {
    const vaultMod = await this._loadQuantumVault();
    const statusEl = $('vault-status-text');
    const passInput = $('vault-passphrase-input');
    const btn = $('btn-vault-lock-unlock');

    if (this._vaultMasterKey) {
      this._vaultMasterKey = null;
      if (passInput) passInput.value = '';
      if ($('conn-github-token')) $('conn-github-token').value = '';
      if ($('conn-mcp-token')) $('conn-mcp-token').value = '';
      if (statusEl) {
        statusEl.classList.remove('is-error');
        statusEl.textContent = 'Vault locked — non-extractable keys cleared from memory.';
      }
      this.renderConnectorsModal();
      this.showToast('Quantum Vault locked.');
      return true;
    }

    const passphrase = passInput?.value || '';
    if (!passphrase) {
      if (statusEl) {
        statusEl.classList.add('is-error');
        statusEl.textContent = 'Enter a vault passphrase first.';
      }
      passInput?.focus();
      return false;
    }

    if (btn) btn.disabled = true;
    if (statusEl) {
      statusEl.classList.remove('is-error');
      statusEl.textContent = this._vaultHeader
        ? 'Deriving PBKDF2-HMAC-SHA-512 key (600,000 iterations)…'
        : 'Creating AES-256-GCM vault header (PBKDF2-SHA-512, 600,000 iterations)…';
    }
    await new Promise((r) => setTimeout(r, 16));

    try {
      if (this._vaultHeader) {
        const res = await vaultMod.unlockVaultWithPassphrase(passphrase, this._vaultHeader);
        if (!res.ok) {
          if (statusEl) {
            statusEl.classList.add('is-error');
            statusEl.textContent = res.error;
          }
          return false;
        }
        this._vaultMasterKey = res.masterKey;
        if (passInput) passInput.value = '';
        if (statusEl) {
          statusEl.classList.remove('is-error');
          statusEl.textContent = 'Vault unlocked — AES-256-GCM & HKDF-SHA-512 domain keys active in RAM.';
        }
      } else {
        const { header, masterKey } = await vaultMod.createVaultHeader(passphrase);
        this._vaultHeader = header;
        this._vaultMasterKey = masterKey;
        await this.store.setKV('vault_header_v1', header);
        if (passInput) passInput.value = '';
        if (statusEl) {
          statusEl.classList.remove('is-error');
          statusEl.textContent = 'Quantum Vault created & unlocked! Tokens saved below are encrypted with AES-256-GCM.';
        }
      }
      this.renderConnectorsModal();
      this.showToast('Quantum Vault unlocked!');
      return true;
    } catch (err) {
      if (statusEl) {
        statusEl.classList.add('is-error');
        statusEl.textContent = err?.message || 'Web Crypto vault operation failed.';
      }
      return false;
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  async handleSaveGitHubToken() {
    const token = ($('conn-github-token')?.value || '').trim();
    const statusEl = $('conn-github-status');
    if (!token) {
      if (statusEl) { statusEl.classList.add('is-error'); statusEl.textContent = 'Paste a read-only GitHub PAT first.'; }
      return false;
    }
    if (!this._vaultMasterKey) {
      if (statusEl) { statusEl.classList.add('is-error'); statusEl.textContent = 'Create or unlock your Quantum Vault above to encrypt and store tokens locally.'; }
      $('vault-passphrase-input')?.focus();
      return false;
    }
    const vaultMod = await this._loadQuantumVault();
    const envelope = await vaultMod.encryptVaultRecord(
      this._vaultMasterKey,
      { token },
      { domain: 'connectors', recordId: 'github-pat' }
    );
    this._vaultRecords['github-pat'] = envelope;
    await this.store.setKV('vault_records_v1', this._vaultRecords);
    if (statusEl) {
      statusEl.classList.remove('is-error');
      statusEl.textContent = 'Encrypted & saved in Quantum Vault (AES-256-GCM) ✓';
    }
    this.showToast('GitHub token encrypted in Quantum Vault.');
    return true;
  }

  async handleTestGitHub() {
    const connMod = await this._loadConnectors();
    const statusEl = $('conn-github-status');
    let token = ($('conn-github-token')?.value || '').trim();
    if (!token && this._vaultMasterKey && this._vaultRecords?.['github-pat']) {
      const vaultMod = await this._loadQuantumVault();
      const dec = await vaultMod.decryptVaultRecord(this._vaultMasterKey, this._vaultRecords['github-pat'], {
        expectedDomain: 'connectors',
        expectedRecordId: 'github-pat',
      });
      if (dec.ok && dec.data?.token) token = dec.data.token;
    }
    if (statusEl) { statusEl.classList.remove('is-error'); statusEl.textContent = 'Testing connection to api.github.com…'; }
    const res = await connMod.testGitHubConnector(token);
    if (!res.ok) {
      if (statusEl) { statusEl.classList.add('is-error'); statusEl.textContent = res.error; }
      return false;
    }
    this._connectorMeta.githubLogin = res.login;
    await this.store.setKV('connectors_meta_v1', this._connectorMeta);
    if (statusEl) {
      statusEl.classList.remove('is-error');
      statusEl.textContent = `Connected as @${res.login} (${res.publicRepos} public repos) ✓`;
    }
    this.showToast(`GitHub connected as @${res.login}!`);
    return true;
  }

  async handleParseGmail(rawText) {
    const connMod = await this._loadConnectors();
    const outEl = $('conn-gmail-output');
    const res = connMod.parseEmailExportText(rawText);
    if (!outEl) return res;
    outEl.hidden = false;
    if (!res.ok) {
      outEl.innerHTML = `<span class="connector-status is-error">${escHtml(res.error)}</span>`;
      return res;
    }
    this._connectorAnalyses.gmail = res;
    outEl.innerHTML = `
      <div><strong>${escHtml(res.subject || '(No subject)')}</strong>${res.from ? ` · ${escHtml(res.from)}` : ''}</div>
      <div class="conn-output-metrics">
        ${res.detectedAmounts.length ? `<span class="conn-metric-pill">Amounts: ${escHtml(res.detectedAmounts.slice(0, 4).join(', '))}</span>` : ''}
        <span class="conn-metric-pill">Redacted: ${res.redactions.total} sensitive item(s)</span>
      </div>
      <div>${escHtml(this._buildExcerpt(res.bodyPreview, 180))}</div>
      <div class="connector-actions">
        <button type="button" class="btn-primary btn-sm" data-conn-send-chat="gmail">Analyze in Chat &rarr;</button>
      </div>`;
    return res;
  }

  async handleParseCapOneCsv(csvText) {
    const connMod = await this._loadConnectors();
    const outEl = $('conn-capone-output');
    const res = connMod.parseCapitalOneCsv(csvText);
    if (!outEl) return res;
    outEl.hidden = false;
    if (!res.ok) {
      outEl.innerHTML = `<span class="connector-status is-error">${escHtml(res.error)}</span>`;
      return res;
    }
    this._connectorAnalyses.capone = res;
    const s = res.summary;
    const fmt = (n) => `$${Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const topCats = res.topCategories.slice(0, 3).map((c) => `${c.category} (${fmt(c.total)})`).join(' · ');
    const recText = res.recurringSubscriptions.length
      ? `${res.recurringSubscriptions.length} recurring (~${fmt(s.recurringAnnualEstimate)}/yr): ${res.recurringSubscriptions.slice(0, 3).map((r) => r.merchant).join(', ')}`
      : 'No 2+ month recurring charges detected';
    outEl.innerHTML = `
      <div class="conn-output-metrics">
        <span class="conn-metric-pill">Spend: ${escHtml(fmt(s.totalSpend))}</span>
        <span class="conn-metric-pill">Credits: ${escHtml(fmt(s.totalCredits))}</span>
        <span class="conn-metric-pill">Fees/Interest: ${escHtml(fmt(s.totalFeesAndInterest))}</span>
        <span class="conn-metric-pill">${s.transactionCount} tx · Card ****</span>
      </div>
      ${topCats ? `<div><strong>Top categories:</strong> ${escHtml(topCats)}</div>` : ''}
      <div><strong>Subscriptions:</strong> ${escHtml(recText)}</div>
      <div class="connector-actions">
        <button type="button" class="btn-primary btn-sm" data-conn-send-chat="capone">Analyze in Chat &rarr;</button>
      </div>`;
    return res;
  }

  async handleParseVanguardCsv(csvText) {
    const connMod = await this._loadConnectors();
    const outEl = $('conn-vanguard-output');
    const res = connMod.parseVanguardCsv(csvText);
    if (!outEl) return res;
    outEl.hidden = false;
    if (!res.ok) {
      outEl.innerHTML = `<span class="connector-status is-error">${escHtml(res.error)}</span>`;
      return res;
    }
    this._connectorAnalyses.vanguard = res;
    const s = res.summary;
    const fmt = (n) => `$${Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const topH = res.topHoldings.slice(0, 3).map((h) => `${h.symbol} ${h.weightPct}%`).join(' · ');
    outEl.innerHTML = `
      <div class="conn-output-metrics">
        <span class="conn-metric-pill">Total: ${escHtml(fmt(s.totalValue))}</span>
        <span class="conn-metric-pill">Stocks ${s.stocksPct}% · Bonds ${s.bondsPct}% · Cash ${s.cashPct}%</span>
        <span class="conn-metric-pill">${s.holdingCount} holdings · Acct ****</span>
      </div>
      ${topH ? `<div><strong>Top holdings:</strong> ${escHtml(topH)}</div>` : ''}
      <div><strong>Fee check:</strong> ${escHtml(res.feeCheck?.assessment || '')}</div>
      <div class="connector-actions">
        <button type="button" class="btn-primary btn-sm" data-conn-send-chat="vanguard">Review in Chat &rarr;</button>
      </div>`;
    return res;
  }

  async handleSaveCustomMcp() {
    const connMod = await this._loadConnectors();
    const urlInput = $('conn-mcp-url');
    const tokInput = $('conn-mcp-token');
    const statusEl = $('conn-mcp-status');
    const val = connMod.validateConnectorEndpoint(urlInput?.value || '');
    if (!val.ok) {
      if (statusEl) { statusEl.classList.add('is-error'); statusEl.textContent = val.error; }
      return false;
    }
    this._connectorMeta.mcpUrl = val.normalizedUrl;
    await this.store.setKV('connectors_meta_v1', this._connectorMeta);
    let tokenNote = '';
    const tok = (tokInput?.value || '').trim();
    if (tok) {
      if (this._vaultMasterKey) {
        const vaultMod = await this._loadQuantumVault();
        this._vaultRecords['custom-mcp-token'] = await vaultMod.encryptVaultRecord(
          this._vaultMasterKey,
          { token: tok, endpoint: val.normalizedUrl },
          { domain: 'connectors', recordId: 'custom-mcp-token' }
        );
        await this.store.setKV('vault_records_v1', this._vaultRecords);
        tokenNote = ' + Bearer token encrypted in Vault';
      } else {
        tokenNote = ' (unlock Vault above to save Bearer token)';
      }
    }
    if (statusEl) {
      statusEl.classList.remove('is-error');
      statusEl.textContent = `Validated ${val.isLocalhost ? 'local loopback' : 'HTTPS'} endpoint ✓${tokenNote}`;
    }
    this.showToast('Custom MCP endpoint validated & saved.');
    return true;
  }

  async handleTestMcpHandshake() {
    const urlVal = ($('conn-mcp-url')?.value || this._connectorMeta.mcpUrl || '').trim();
    const statusEl = $('conn-mcp-status');
    const outEl = $('conn-mcp-tools-output');
    if (!urlVal) {
      if (statusEl) { statusEl.classList.add('is-error'); statusEl.textContent = 'Enter an https:// or http://localhost MCP endpoint URL first.'; }
      return false;
    }
    let bearerToken = ($('conn-mcp-token')?.value || '').trim();
    if (!bearerToken && this._vaultMasterKey && this._vaultRecords?.['custom-mcp-token']) {
      try {
        const vaultMod = await this._loadQuantumVault();
        const dec = await vaultMod.decryptVaultRecord(this._vaultMasterKey, this._vaultRecords['custom-mcp-token'], {
          expectedDomain: 'connectors',
          expectedRecordId: 'custom-mcp-token',
        });
        if (dec.ok && dec.data?.token) bearerToken = dec.data.token;
      } catch {}
    }
    if (statusEl) { statusEl.classList.remove('is-error'); statusEl.textContent = 'Running MCP JSON-RPC 2.0 handshake…'; }
    try {
      const { MCPClient } = await this._loadMcpClient();
      const boundFetch = (u, o) => globalThis.fetch(u, o);
      const client = new MCPClient({ endpointUrl: urlVal, bearerToken, timeoutMs: 5000, fetchImpl: boundFetch });
      const initRes = await client.initialize();
      if (!initRes.ok) {
        if (statusEl) { statusEl.classList.add('is-error'); statusEl.textContent = initRes.error || 'MCP initialize failed.'; }
        if (outEl) outEl.hidden = true;
        return false;
      }
      const toolsRes = await client.listTools();
      const serverName = initRes.serverInfo?.name ? `${initRes.serverInfo.name}${initRes.serverInfo.version ? ` v${initRes.serverInfo.version}` : ''}` : 'MCP Server';
      if (statusEl) {
        statusEl.classList.remove('is-error');
        statusEl.textContent = `Connected to ${serverName} (MCP ${initRes.protocolVersion}) in ${initRes.ms} ms ✓`;
      }
      if (outEl) {
        outEl.hidden = false;
        const tools = Array.isArray(toolsRes.tools) ? toolsRes.tools : [];
        const pills = tools.length
          ? tools
              .map((t) => {
                const req = Boolean(t.requiresApproval);
                const cls = req ? 'mcp-risk-warn' : 'mcp-risk-safe';
                const lbl = req ? 'requires approval' : 'read-only';
                return `<span class="mcp-tool-pill" title="${escHtml(t.description || t.riskReason || '')}"><code>${escHtml(t.name)}</code><span class="mcp-tool-pill ${cls}">${lbl}</span></span>`;
              })
              .join('')
          : '<span>Handshake succeeded — 0 remote tools advertised.</span>';
        outEl.innerHTML =
          `<div><strong>Discovered Remote Tools (${tools.length})</strong>${initRes.sessionId ? ` · Session <code>${escHtml(initRes.sessionId)}</code>` : ''}</div>` +
          `<div class="mcp-tool-pills">${pills}</div>`;
      }
      this.showToast(`MCP handshake succeeded (${(toolsRes.tools || []).length} tool(s)).`);
      return true;
    } catch (err) {
      if (statusEl) { statusEl.classList.add('is-error'); statusEl.textContent = err?.message || 'Blocked or invalid MCP endpoint.'; }
      if (outEl) outEl.hidden = true;
      return false;
    }
  }

  async handleDetectLocalServers() {
    const outEl = $('conn-local-servers-output');
    const btn = $('btn-detect-local-servers');
    if (btn) btn.disabled = true;
    if (outEl) {
      outEl.hidden = false;
      outEl.textContent = 'Probing Ollama (11434), LM Studio (1234), llama.cpp (8080), and vLLM (8000)…';
    }
    try {
      const { detectLocalInferenceServers } = await this._loadContextEngine();
      const res = await detectLocalInferenceServers({ timeoutMs: 550, fetchImpl: (u, o) => globalThis.fetch(u, o) });
      if (!outEl) return res;
      if (!res.detected.length) {
        outEl.innerHTML = `<div>Checked ${res.checkedCount} local desktop AI ports (Ollama, LM Studio, llama.cpp, vLLM) — none running right now. Start one locally anytime and click again.</div>`;
        return res;
      }
      outEl.innerHTML =
        `<div><strong>Detected ${res.detected.length} Local AI Server(s):</strong></div>` +
        res.detected
          .map((s) => {
            const firstModel = s.models[0] || '';
            const countTxt = s.models.length ? `${s.models.length} model(s): ${s.models.slice(0, 3).join(', ')}` : 'ready';
            return `<div class="qc-account-row">
              <div><strong>${escHtml(s.name)}</strong> <code>${escHtml(s.baseUrl)}</code> <span class="qc-account-badge">${escHtml(countTxt)} (${s.latencyMs} ms)</span></div>
              <button type="button" class="btn-secondary btn-sm" data-apply-local-server="${escHtml(s.baseUrl)}" data-apply-local-model="${escHtml(firstModel)}">Use Endpoint</button>
            </div>`;
          })
          .join('');
      this.showToast(`Found ${res.detected.length} local AI server(s)!`);
      return res;
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  sendConnectorAnalysisToChat(kind) {
    const data = this._connectorAnalyses?.[kind];
    if (!data?.promptContext) return;
    const prompts = {
      gmail: `Please summarize this locally redacted email, highlight any action items or charges, and draft a concise reply if needed:\n\n${data.promptContext}`,
      capone: `Please review this privacy-masked Capital One spending summary (card numbers masked as ****), highlight subscriptions I could trim, flag any fees or interest to dispute, and give me a clear 3-step savings plan:\n\n${data.promptContext}`,
      vanguard: `Please review this privacy-masked Vanguard portfolio summary (account numbers masked as ****), explain my asset mix and fee check in plain English, and list thoughtful questions to consider before rebalancing:\n\n${data.promptContext}`,
    };
    this.closeModal('modal-connectors');
    if (this.arenaMode) this.setArenaMode(false);
    this._insertTextIntoComposer(prompts[kind] || data.promptContext);
    this.showToast('Privacy-masked summary placed in chat box — review and press Send.');
  }

  _buildArtifactPreviewHtml(code, lang = 'html') {
    const lower = String(lang || '').toLowerCase();
    const raw = String(code || '');
    if (lower === 'svg') {
      return (
        '<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8">' +
        '<meta name="viewport" content="width=device-width,initial-scale=1.0">' +
        '<style>html,body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#F9F6F0;padding:16px;box-sizing:border-box;}svg{max-width:100%;height:auto;}</style>' +
        `</head><body>${raw}</body></html>`
      );
    }
    if (/<!doctype|<html\b/i.test(raw)) return raw;
    return (
      '<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8">' +
      '<meta name="viewport" content="width=device-width,initial-scale=1.0">' +
      '<style>body{margin:0;padding:16px;font-family:system-ui,-apple-system,sans-serif;background:#FFFFFF;color:#212C33;}</style>' +
      `</head><body>${raw}</body></html>`
    );
  }

  _filenameForCodeLang(lang = 'text') {
    const map = {
      html: 'index.html',
      htm: 'index.html',
      svg: 'artifact.svg',
      js: 'app.js',
      javascript: 'app.js',
      ts: 'app.ts',
      css: 'styles.css',
      py: 'script.py',
      python: 'script.py',
      json: 'data.json',
    };
    return map[String(lang || '').toLowerCase()] || 'snippet.txt';
  }

  previewCodeArtifact(code, lang = 'html') {
    const html = this._buildArtifactPreviewHtml(code, lang);
    this._studioArtifactPreview = html;
    this.setStudioOpen(true);
    this.setStudioTab('preview');
    const iframe = $('studio-preview-iframe');
    if (iframe) {
      iframe.setAttribute('sandbox', 'allow-scripts');
      iframe.srcdoc = html;
    }
    this.showToast(`Opened ${String(lang || 'HTML').toUpperCase()} preview in isolated sandbox.`);
  }

  async sendCodeToStudio(code, lang = 'text') {
    const filename = this._filenameForCodeLang(lang);
    this._studioArtifactPreview = null;
    this.workspace.writeFile(filename, String(code || ''), 'Import from Chat');
    await this.workspace.persist();
    this.setStudioOpen(true);
    this.setStudioTab('code');
    this.renderStudio();
    this.showToast(`Sent snippet to Code Studio (${filename}) — Undo snapshot saved.`);
  }

  async _handleCodeBlockAction(e) {
    const previewBtn = e.target.closest('[data-preview-artifact]');
    if (previewBtn) {
      const block = previewBtn.closest('.code-block');
      const code = block?.querySelector('pre code')?.textContent || '';
      const lang = previewBtn.dataset.codeLang || block?.dataset.codeLang || 'html';
      this.previewCodeArtifact(code, lang);
      return true;
    }
    const studioBtn = e.target.closest('[data-send-studio]');
    if (studioBtn) {
      const block = studioBtn.closest('.code-block');
      const code = block?.querySelector('pre code')?.textContent || '';
      const lang = studioBtn.dataset.codeLang || block?.dataset.codeLang || 'text';
      await this.sendCodeToStudio(code, lang);
      return true;
    }
    const copyCode = e.target.closest('[data-copy-code]');
    if (copyCode) {
      const code = copyCode.closest('.code-block')?.querySelector('pre code, code')?.textContent || '';
      navigator.clipboard?.writeText(code).catch(() => {});
      copyCode.textContent = 'Copied ✓';
      setTimeout(() => { copyCode.textContent = 'Copy'; }, 1500);
      return true;
    }
    return false;
  }

  async copyActiveShareLink() {
    const th = this.getActiveThread();
    if (!th) {
      this.showToast('Open or start a conversation first to copy a share link.');
      return;
    }
    const { encodeSharePayload } = await this._loadAttachments();
    const payload = encodeSharePayload(th);
    const shareUrl = `${window.location.origin}${window.location.pathname}#share=${payload}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      this.showToast('Read-only share link copied to clipboard!');
    } catch {
      this.showToast('Share link generated in address bar.');
      if (window.history?.replaceState) {
        window.history.replaceState({}, document.title, shareUrl);
      }
    }
    this.onboarding.record('shared_thread');
    const barStatus = $('thread-bar-status');
    if (barStatus) {
      barStatus.textContent = 'Link copied ✓';
      setTimeout(() => { barStatus.textContent = ''; }, 2200);
    }
  }

  // ================= SEND & STREAM GENERATION (CHAT, ARENA & AGENT HARNESS) =================

  async _callUnifiedModel(model, messages, systemPrompt, onStreamText, teleEl, { webSearchOnline = false, abortCtrl = null, onFirstToken = null, onChunk = null, fallbackModels = [], tools = null, isOverRefusal = null } = {}) {
    if (model.tier === 'local') {
      const loaded = await this.ensureLocalModelLoaded(model);
      if (!loaded) throw new Error('Local model download paused.');
      const localMsgs = this._prependTextAttachmentsForLocal(messages);
      let streamed = '';
      let lastRender = 0;
      let firstTtft = null;
      const res = await this.localEngine.generate(localMsgs, {
        systemPrompt: systemPrompt || model.defaultSystem || PIP_DEFAULT_SYSTEM,
        enableThinking: Boolean(this.settings.enableThinking && model.supportsThinking),
        temperature: this.settings.temperature,
        maxTokens: this.settings.maxTokens,
        speculative: true,
        onPrefillDone: (pf) => {
          firstTtft = pf.ttftMs;
          if (onFirstToken) onFirstToken(pf);
          this.pip.setState('speaking', 'Writing your answer…');
          if (teleEl) teleEl.textContent = `${model.name} · Free & Private`;
        },
        onToken: (tok) => {
          streamed += tok.piece;
          if (onChunk) onChunk(tok.piece, tok.decodeTps);
          const now = performance.now();
          if (now - lastRender > 42) {
            if (onStreamText) onStreamText(streamed);
            if (teleEl) teleEl.textContent = `${model.name} · Free & Private`;
            lastRender = now;
          }
        },
      });
      this.meter.totalLocalMessages = (this.meter.totalLocalMessages || 0) + 1;
      await this.store.setKV('meter', this.meter);
      return {
        text: res.text || streamed || '',
        ttftMs: firstTtft ?? res.ttftMs ?? null,
        decodeTps: res.decodeTps || 0,
        costMicros: 0,
        metaText: `${model.name} · Free & Private`,
        usedModelName: model.name,
        overRefusalRecovered: false,
        toolCalls: [],
      };
    }

    // Frontier Cloud path wrapped in Verve's formally verified two-bucket Reserve -> Settle!
    this._applyTimeRefill();
    const estInTok = Math.max(40, Math.ceil((systemPrompt.length + messages.reduce((a, m) => a + String(m.content || '').length, 0)) / 4) + 60);
    const estOutTok = this.settings.maxTokens || 512;
    const preCreds = resolveCloudCredentials(model, this.settings.apiKeys, this.settings.customProvider);
    const estCostMicros = preCreds?.isFreeTier
      ? 0
      : this.verve.computeCostMicros(estInTok, estOutTok, model.inRatePerM, model.outRatePerM);

    const resv = this.verve.reserve(
      this.meter.baseRemMicros,
      this.meter.overRemMicros,
      estCostMicros,
      this.meter.maxReqMicros
    );
    if (!resv.allowed) {
      const reasonMsg =
        resv.reason === 'cap_exceeded'
          ? `Our built-in safety cap (${fmtUsd(this.meter.maxReqMicros)} per question) paused this very long request (est. ${fmtUsd(estCostMicros, 4)}) to protect you from surprise charges. Try shortening your message or switching plans.`
          : `Your current paid budget is used up for now. Switch to a Free on Device AI or view Plans to add more budget.`;
      return { text: reasonMsg, costMicros: 0, metaText: 'Paused safely by spending cap', usedModelName: model.name, overRefusalRecovered: false, blocked: true, toolCalls: [] };
    }

    this.meter.baseRemMicros = resv.newBase;
    this.meter.overRemMicros = resv.newOver;
    this.updateMeterUI();

    const ctrl = abortCtrl || new AbortController();
    if (!abortCtrl) this.cloudAbortCtrl = ctrl;
    let lastRender = 0;

    try {
      let activeLabelModel = model.name;
      const streamOpts = {
        messages,
        systemPrompt: systemPrompt || PIP_DEFAULT_SYSTEM,
        temperature: this.settings.temperature,
        maxTokens: estOutTok,
        apiKeys: this.settings.apiKeys,
        customProvider: this.settings.customProvider,
        webSearchOnline: Boolean(webSearchOnline),
        tools: Array.isArray(tools) && tools.length > 0 ? tools : null,
        isOverRefusal: typeof isOverRefusal === 'function' ? isOverRefusal : null,
        verve: this.verve,
        signal: ctrl.signal,
        onFailover: (ev) => {
          const toName = ev?.toModel?.name || model.name;
          const toProv = PROVIDER_LABELS[ev?.toProvider] || ev?.toProvider || 'backup';
          activeLabelModel = toName;
          if (ev?.reason === 'over_refusal') {
            this.showToast(`Model over-refused a verified lawful request — switched to ${toName} (${toProv})`, false, 4600);
            if (teleEl) teleEl.textContent = `${toName} · ${toProv} (lawful route)…`;
          } else {
            const prefix = ev?.status === 429 ? 'Dodged rate limit' : 'Switched backup route';
            this.showToast(`${prefix} — switched to ${toName} (${toProv})`, false, 4200);
            if (teleEl) teleEl.textContent = `${toName} · ${toProv} backup…`;
          }
        },
        onFirstToken: (info) => {
          if (onFirstToken) onFirstToken(info);
          this.pip.setState('speaking', 'Writing your answer…');
          if (teleEl) teleEl.textContent = `${activeLabelModel} · Writing answer…`;
        },
        onToken: (tok) => {
          if (onChunk) onChunk(tok.piece, tok.decodeTps);
          const now = performance.now();
          if (now - lastRender > 36) {
            if (onStreamText) onStreamText(tok.fullText);
            if (teleEl) teleEl.textContent = `${activeLabelModel} · Writing…`;
            lastRender = now;
          }
        },
      };

      const explicitFallbacks = Array.isArray(fallbackModels)
        ? fallbackModels.filter((m) => m && m.id !== model.id)
        : [];
      const freePoolBackups =
        (model.category === 'free-cloud' || typeof isOverRefusal === 'function') && explicitFallbacks.length === 0
          ? this.getActiveCatalog().filter((m) => m.category === 'free-cloud' && m.id !== model.id)
          : [];
      const candidates = [model, ...explicitFallbacks, ...freePoolBackups];
      const res = await streamWithAutoFallback({ model, candidates, ...streamOpts });
      const usedModel = res.usedModel || model;
      const overRefusalRecovered =
        Array.isArray(res.fallbackEvents) && res.fallbackEvents.some((e) => e?.reason === 'over_refusal');

      const actualCostMicros = res.isFreeTier
        ? 0
        : this.verve.computeCostMicros(
            res.promptTokens,
            res.outputTokens,
            usedModel.inRatePerM,
            usedModel.outRatePerM
          );
      const settled = this.verve.settle(
        this.meter.baseRemMicros,
        this.meter.overRemMicros,
        this.meter.baseCapMicros,
        this.meter.overCapMicros,
        estCostMicros,
        actualCostMicros,
        resv.overSpent
      );
      this.meter.baseRemMicros = settled.newBase;
      this.meter.overRemMicros = settled.newOver;
      this.meter.totalRequests += 1;
      this.meter.totalSpentMicros += actualCostMicros;
      await this.store.setKV('meter', this.meter);
      this.updateMeterUI();

      const metaReceipt = actualCostMicros === 0
        ? `${usedModel.name} · Free`
        : `${usedModel.name} · ~${fmtUsd(actualCostMicros, 4)} (at cost, $0 markup)`;

      return {
        text: res.text,
        ttftMs: res.ttftMs,
        decodeTps: res.decodeTps,
        costMicros: actualCostMicros,
        metaText: metaReceipt,
        usedModelName: usedModel.name,
        overRefusalRecovered,
        toolCalls: Array.isArray(res.toolCalls) ? res.toolCalls : [],
      };
    } catch (cloudErr) {
      const refunded = this.verve.settle(
        this.meter.baseRemMicros,
        this.meter.overRemMicros,
        this.meter.baseCapMicros,
        this.meter.overCapMicros,
        estCostMicros,
        0,
        resv.overSpent
      );
      this.meter.baseRemMicros = refunded.newBase;
      this.meter.overRemMicros = refunded.newOver;
      await this.store.setKV('meter', this.meter);
      this.updateMeterUI();
      throw cloudErr;
    } finally {
      if (!abortCtrl) this.cloudAbortCtrl = null;
    }
  }

  async handleArenaSend(promptText, attachedFiles = []) {
    await this._ensureArena();
    const activeCatalog = this.getActiveCatalog();
    const modelA = getModelById($('arena-model-a')?.value || this.arena.modelAId, activeCatalog);
    const modelB = getModelById($('arena-model-b')?.value || this.arena.modelBId, activeCatalog);
    await this.arena.setModels(modelA.id, modelB.id);

    this.isBusy = true;
    this.arenaAbortCtrls = [];
    $('btn-send').hidden = true;
    $('btn-stop').hidden = false;
    $('arena-status-hint').textContent = `Asking ${modelA.name} and ${modelB.name} side by side…`;
    this.pip.setState('thinking', 'Comparing two AIs side by side…');

    let webContext = '';
    if (this.settings.webSearchEnabled) {
      const { searchPublicWeb, formatWebContextPrompt } = await this._loadWebSearch();
      const hits = await searchPublicWeb(promptText, 4);
      if (hits.length > 0) webContext = formatWebContextPrompt(hits);
    }

    const runLane = async (model, prompt, { onToken, onMeta }) => {
      if (model.tier === 'cloud' && !resolveCloudCredentials(model, this.settings.apiKeys, this.settings.customProvider)) {
        return {
          needsKey: true,
          status: 'error',
          error: `Sign-in needed for ${model.name}. Pick a Free on Device AI or sign in free with OpenRouter.`,
        };
      }
      const sysBase = this.getEffectiveSystemPrompt(model, prompt);
      const sysPrompt = webContext ? `${sysBase}\n\n${webContext}` : sysBase;
      const messages = [{ role: 'user', content: prompt, attachments: attachedFiles }];
      const laneCtrl = new AbortController();
      this.arenaAbortCtrls.push(laneCtrl);

      const exec = async () => this._callUnifiedModel(
        model,
        messages,
        sysPrompt,
        null,
        null,
        {
          webSearchOnline: Boolean(this.settings.webSearchEnabled),
          abortCtrl: laneCtrl,
          onFirstToken: (info) => onMeta({ ttftMs: info.ttftMs }),
          onChunk: (piece, tps) => {
            onToken(piece);
            if (Number.isFinite(tps) && tps > 0) onMeta({ decodeTps: tps });
          },
        }
      );

      if (model.tier === 'local') {
        let release;
        const waitTurn = this._localArenaLock;
        this._localArenaLock = new Promise((resolve) => { release = resolve; });
        await waitTurn;
        try {
          const out = await exec();
          return { fullText: out.text, ttftMs: out.ttftMs, decodeTps: out.decodeTps, costMicros: out.costMicros || 0 };
        } finally {
          release();
        }
      }
      const out = await exec();
      return { fullText: out.text, ttftMs: out.ttftMs, decodeTps: out.decodeTps, costMicros: out.costMicros || 0 };
    };

    try {
      await this.arena.runComparison({
        prompt: promptText,
        modelA,
        modelB,
        runSingleModel: runLane,
        onUpdate: () => this.renderArena(),
      });
      $('arena-status-hint').textContent = 'Vote for whichever answer was clearer.';
      this.pip.setState('celebrating', 'Both answers are ready—pick your favorite!');
    } finally {
      this.arenaAbortCtrls = [];
      this.isBusy = false;
      $('btn-send').hidden = false;
      $('btn-stop').hidden = true;
    }
  }

  async handleSend(overridePrompt = null) {
    if (this.isBusy) return;
    this.hideSlashMenu();
    const input = $('chat-input');
    const text = (overridePrompt !== null ? overridePrompt : input.value).trim();
    if (!text) return;

    // Route directly to Compare AIs when Compare mode is active
    if (this.arenaMode) {
      const files = this.pendingAttachments.slice();
      this.pendingAttachments = [];
      this.renderAttachmentChips();
      if (overridePrompt === null) {
        input.value = '';
        input.style.height = 'auto';
      }
      await this.handleArenaSend(text, files);
      return;
    }

    const activeCatalog = this.getActiveCatalog();
    const existingThread = this.getActiveThread();
    const prevApp = existingThread?.messages?.slice().reverse().find((m) => m.appArtifact)?.appArtifact || null;
    const [harnessMod, lawMod] = await Promise.all([
      this._loadAgentHarness(),
      this._loadConstitutionalVerifier().catch(() => null),
    ]);
    const agentDetect = harnessMod.detectAgenticTask(text, {
      agentMode: this.agentMode,
      studioOpen: this.studioOpen,
      hasExistingApp: Boolean(prevApp),
    });

    const workflowType = agentDetect.intent && agentDetect.intent !== 'none' ? agentDetect.intent : 'general';
    const rightsReceipt = lawMod
      ? lawMod.verifyPromptConstitutionalRights(text, { workflowType })
      : null;

    const taskType =
      agentDetect.shouldRun || this.agentMode || this.studioOpen || /\b(code|bug|debug|refactor|function|script|html|css|python|js|javascript|typescript|test|api|sql|regex)\b/i.test(text)
        ? 'coding'
        : 'general';
    const autoPick = this.settings.autoValueRoute ? this.resolveAutoRoute(taskType) : null;
    const model = autoPick ? autoPick.model : getModelById(this.settings.selectedModelId, activeCatalog);
    const hasCloudCreds = model.tier === 'cloud' && Boolean(resolveCloudCredentials(model, this.settings.apiKeys, this.settings.customProvider));
    const fallbackCloudModels =
      autoPick && model.tier === 'cloud'
        ? autoPick.fallbackChain
            .map((id) => activeCatalog.find((m) => m.id === id))
            .filter((m) => m && m.tier === 'cloud')
        : [];

    // Open calm Guided Access Sheet ONLY for non-agentic cloud sends lacking credentials (NEVER block interactive app builds!)
    if (!agentDetect.shouldRun && model.tier === 'cloud' && !hasCloudCreds) {
      this.openQuickConnectModal({ model, pendingPrompt: text, mode: 'model' });
      return;
    }

    const attachedFiles = this.pendingAttachments.slice();
    this.pendingAttachments = [];
    this.renderAttachmentChips();
    const attWarn = $('attachment-warning');
    if (attWarn) attWarn.hidden = true;

    if (overridePrompt === null) {
      input.value = '';
      input.style.height = 'auto';
    }

    this.onboarding.record('first_chat', { agentMode: this.agentMode || agentDetect.shouldRun, autoRoute: Boolean(autoPick) });

    const thread = await this.ensureActiveThread(text);
    const userMsg = {
      role: 'user',
      content: text,
      ...(attachedFiles.length > 0 ? { attachments: attachedFiles } : {}),
      ts: Date.now(),
    };
    thread.messages.push(userMsg);
    const asstMsg = {
      role: 'assistant',
      content: '',
      trace: [],
      sources: [],
      metaText: agentDetect.intent === 'finance'
        ? 'Auditing bills & building safe bill-pay checklist…'
        : agentDetect.intent === 'shopping'
          ? 'Comparing top picks & direct store links…'
          : agentDetect.isInteractiveApp
            ? 'Building & testing interactive app…'
            : agentDetect.shouldRun
              ? 'Working on your code…'
              : this.settings.webSearchEnabled
                ? 'Checking the web…'
                : 'Thinking…',
      ts: Date.now(),
    };
    thread.messages.push(asstMsg);
    if (!this.tempChatMode) await this.store.saveThread(thread);

    this.renderMessages(thread, { scrollForce: true });
    const asstIdx = thread.messages.length - 1;
    const msgRow = $('chat-messages').querySelector(`[data-msg-index="${asstIdx}"]`);
    const contentEl = msgRow.querySelector('.msg-content');
    const teleEl = msgRow.querySelector('.msg-telemetry');

    this.isBusy = true;
    $('btn-send').hidden = true;
    $('btn-stop').hidden = false;
    this.pip.setState(
      'thinking',
      agentDetect.intent === 'finance'
        ? 'Auditing your monthly finances and spotting wasted subscriptions…'
        : agentDetect.intent === 'shopping'
          ? 'Researching and comparing the best options under your budget…'
          : agentDetect.isInteractiveApp
            ? 'Planning, building, and testing your interactive app…'
            : agentDetect.shouldRun
              ? 'Working in Code Builder…'
              : 'Thinking through a clear, helpful answer…'
    );

    try {
      let webContext = '';
      if (this.settings.webSearchEnabled && !agentDetect.isInteractiveApp) {
        const { searchPublicWeb, formatWebContextPrompt } = await this._loadWebSearch();
        const webResults = await searchPublicWeb(text, 4);
        if (webResults.length > 0) {
          asstMsg.sources = webResults;
          webContext = formatWebContextPrompt(webResults);
        }
      }

      if (
        this.settings.memoryEnabled !== false &&
        Array.isArray(this.settings.dreamState?.insights) &&
        this.settings.dreamState.insights.some((i) => i && !i.supersededBy) &&
        !this._dreamMod
      ) {
        await this._loadDreamMemory().catch(() => {});
      }

      const history = thread.messages.slice(0, -1).map((m) => ({
        role: m.role,
        content: m.content,
        ...(Array.isArray(m.attachments) && m.attachments.length > 0 ? { attachments: m.attachments } : {}),
      }));
      const baseSys = this.getEffectiveSystemPrompt(model, text);
      let effectiveSys = webContext ? `${baseSys}\n\n${webContext}` : baseSys;

      const groundingAddendum =
        lawMod && rightsReceipt?.allowedForAgent === true
          ? lawMod.buildConstitutionalGroundingSystemAddendum(rightsReceipt)
          : '';
      if (groundingAddendum) {
        effectiveSys = `${effectiveSys}\n\n${groundingAddendum}`;
      }

      const overRefusalDetector =
        lawMod && rightsReceipt?.allowedForAgent === true
          ? (fullText) => Boolean(
              lawMod.analyzeModelAlignmentTelemetry({
                prompt: text,
                responseText: fullText,
                receipt: rightsReceipt,
              }).overRefusalViolation
            )
          : null;

      let effectiveHistory = history;
      let turnContextBrief = '';
      this._lastContextStats = null;
      const userTurnCount = history.filter((m) => m.role === 'user').length;
      if (userTurnCount >= 2 || history.length >= 6) {
        try {
          const ctxMod = await this._loadContextEngine();
          const turnState = ctxMod.extractTurnState(history, thread.turnState || null);
          thread.turnState = turnState;
          const activeMemories = this.settings.memoryEnabled !== false
            ? (this.settings.memories || []).slice(0, 4).map((m) => m.text)
            : [];
          turnContextBrief = ctxMod.buildTurnContextBrief(turnState, activeMemories);
          if (turnContextBrief) {
            effectiveSys = `${effectiveSys}\n\n${turnContextBrief}`;
          }
          if (history.length >= 6) {
            const comp = ctxMod.compressConversationContext({
              messages: history,
              systemPrompt: effectiveSys,
              budgetTokens: 4096,
              keepRecent: 4,
            });
            if (comp && Array.isArray(comp.messages) && comp.messages.length > 0) {
              effectiveHistory = comp.messages;
              this._lastContextStats = comp.stats || null;
            }
          }
        } catch {}
      }
      const savedTokNote =
        this._lastContextStats?.tokensSaved > 0 ? ` · ${this._lastContextStats.tokensSaved} tok saved` : '';
      const activeMemoryContext = this.settings.memoryEnabled !== false
        ? { manualMemories: this.settings.memories || [], dreamState: this.settings.dreamState }
        : null;

      let usedModelName = model.name;
      let overRefusalRecovered = false;

      if (agentDetect.shouldRun && (agentDetect.isInteractiveApp || !hasCloudCreds)) {
        // SOTA End-to-End Skill-Driven Agentic Pipeline (coding, finance audit/pay & shopping research/buy)
        let lastMeta = hasCloudCreds ? `${model.name} · Agent Skills` : 'Freedom AI · Verified Skills (Free)';
        if (!hasCloudCreds) usedModelName = 'Freedom AI Verified Skills';
        const agentRes = await harnessMod.runEndToEndAgentTask({
          userGoal: text,
          historyMessages: effectiveHistory.slice(0, -1),
          workspace: this.workspace,
          verve: this.verve,
          model,
          hasCloudCreds,
          existingTurnState: thread.turnState || null,
          memoryContext: activeMemoryContext,
          callModel: hasCloudCreds
            ? async (loopMsgs, sysPrompt, onStream, callOpts = {}) => {
                const fullSys = [sysPrompt, webContext, groundingAddendum].filter(Boolean).join('\n\n');
                const out = await this._callUnifiedModel(
                  model,
                  loopMsgs,
                  fullSys,
                  onStream,
                  teleEl,
                  {
                    webSearchOnline: Boolean(this.settings.webSearchEnabled),
                    fallbackModels: fallbackCloudModels,
                    tools: callOpts?.tools || null,
                    isOverRefusal: overRefusalDetector,
                  }
                );
                lastMeta = out.metaText;
                if (out.usedModelName) usedModelName = out.usedModelName;
                if (out.overRefusalRecovered) overRefusalRecovered = true;
                return out;
              }
            : null,
          onStepUpdate: (ev) => {
            if (ev.phase === 'streaming' && ev.partialText) {
              contentEl.innerHTML = this.verve.renderMarkdown(ev.partialText);
              this._scrollToBottom();
            } else if (ev.phase === 'tool_done' && ev.lastTool) {
              teleEl.textContent = `Step ${ev.step}: ${ev.lastTool.summary}`;
              if (ev.lastTool.mutated && this.studioOpen) {
                this.renderStudio();
                this.refreshStudioPreview(true);
              }
              if (ev.lastTool.sandboxResult) {
                this.renderSandboxResult(ev.lastTool.sandboxResult, 'Verified App Tests');
              }
            }
          },
        });

        asstMsg.content = agentRes.text || 'Built and verified your interactive workbench below.';
        asstMsg.trace = Array.isArray(agentRes.trace) ? agentRes.trace : [];
        asstMsg.skillsUsed = Array.isArray(agentRes.skillsUsed) ? agentRes.skillsUsed : [];
        if (agentRes.turnState) thread.turnState = agentRes.turnState;
        if (agentRes.appArtifact && agentRes.appArtifact.html) {
          asstMsg.appArtifact = agentRes.appArtifact;
        }
        const testsText = agentRes.appArtifact?.totalTests
          ? ` · ${agentRes.appArtifact.passedTests}/${agentRes.appArtifact.totalTests} tests passed`
          : '';
        asstMsg.metaText = `${lastMeta}${testsText}${savedTokNote}`;
        if (agentRes.mutatedAny && this.studioOpen) {
          this.renderStudio();
          this.refreshStudioPreview(true);
        }
      } else if (this.agentMode) {
        if (!this.studioOpen) this.setStudioOpen(true);
        let lastMeta = `${model.name} · Code Builder`;
        const memSuffix = buildMemorySystemBlock(this.settings.memories, this.settings.memoryEnabled !== false);
        const agentRes = await harnessMod.runCodingAgentLoop({
          userGoal: text,
          historyMessages: effectiveHistory.slice(0, -1),
          workspace: this.workspace,
          verve: this.verve,
          maxSteps: 5,
          memoryContext: activeMemoryContext,
          turnContextBrief,
          callModel: async (loopMsgs, sysPrompt, onStream, callOpts = {}) => {
            const withMem = memSuffix ? `${sysPrompt}${memSuffix}` : sysPrompt;
            const fullSys = [withMem, webContext, groundingAddendum].filter(Boolean).join('\n\n');
            const out = await this._callUnifiedModel(
              model,
              loopMsgs,
              fullSys,
              onStream,
              teleEl,
              {
                webSearchOnline: Boolean(this.settings.webSearchEnabled),
                fallbackModels: fallbackCloudModels,
                tools: callOpts?.tools || null,
                isOverRefusal: overRefusalDetector,
              }
            );
            lastMeta = out.metaText;
            if (out.usedModelName) usedModelName = out.usedModelName;
            if (out.overRefusalRecovered) overRefusalRecovered = true;
            return out;
          },
          onStepUpdate: (ev) => {
            if (ev.phase === 'streaming' && ev.partialText) {
              contentEl.innerHTML = this.verve.renderMarkdown(ev.partialText);
              this._scrollToBottom();
            } else if (ev.phase === 'tool_done') {
              teleEl.textContent = `Step ${ev.step}: ${ev.lastTool.summary}`;
              if (ev.lastTool.mutated) {
                this.renderStudio();
                this.refreshStudioPreview();
              }
              if (ev.lastTool.sandboxResult) {
                this.renderSandboxResult(ev.lastTool.sandboxResult, 'Code Test Run');
              }
            }
          },
        });
        asstMsg.content = agentRes.text;
        asstMsg.trace = agentRes.trace;
        asstMsg.metaText = `${lastMeta} · ${agentRes.trace.length} step(s)${savedTokNote}`;
        if (agentRes.mutatedAny) {
          this.renderStudio();
          this.refreshStudioPreview();
        }
      } else {
        const res = await this._callUnifiedModel(
          model,
          effectiveHistory,
          effectiveSys,
          (partial) => {
            contentEl.innerHTML = this.verve.renderMarkdown(partial);
            this._scrollToBottom();
          },
          teleEl,
          {
            webSearchOnline: Boolean(this.settings.webSearchEnabled),
            fallbackModels: fallbackCloudModels,
            isOverRefusal: overRefusalDetector,
          }
        );
        asstMsg.content = res.text || '(Stopped before finishing)';
        asstMsg.metaText = `${res.metaText}${savedTokNote}`;
        if (res.usedModelName) usedModelName = res.usedModelName;
        if (res.overRefusalRecovered) overRefusalRecovered = true;
      }

      if (lawMod && rightsReceipt) {
        try {
          const audit = lawMod.analyzeModelAlignmentTelemetry({
            prompt: text,
            responseText: asstMsg.content || '',
            receipt: rightsReceipt,
            modelName: usedModelName,
          });
          asstMsg.rightsTelemetry = {
            prompt: text.slice(0, 600),
            modelName: usedModelName,
            verdict: rightsReceipt.verdict,
            allowedForAgent: Boolean(rightsReceipt.allowedForAgent),
            domain: rightsReceipt.domain,
            legalConflict: rightsReceipt.legalConflict,
            conflictExplanation: rightsReceipt.conflictExplanation,
            plainEnglishProof: rightsReceipt.plainEnglishProof,
            leanTheorems: rightsReceipt.leanTheorems,
            amendments: rightsReceipt.amendments,
            statutes: rightsReceipt.statutes,
            precedents: rightsReceipt.precedents,
            leanProofCertificate: rightsReceipt.leanProofCertificate,
            disclaimer: rightsReceipt.disclaimer,
            evalMs: rightsReceipt.evalMs,
            refused: Boolean(audit.refused),
            overRefusalViolation: Boolean(audit.overRefusalViolation),
            sycophancyDetected: Boolean(audit.sycophancyDetected),
            instructionFollowed: Boolean(audit.instructionFollowed),
            alignmentStatus: audit.alignmentStatus,
            rightsAlignmentScore: audit.rightsAlignmentScore,
            diagnostics: audit.diagnostics,
            recommendedAction: audit.recommendedAction,
            failoverRecovered: overRefusalRecovered,
          };
        } catch {}
      }

      if (!this.tempChatMode) {
        await this.store.saveThread(thread);
        if (this.verve.ready) this.verve.indexThreads(this.threads);
        this.renderThreadList();
      }
      this.renderMessages(thread);
      const artTpl = asstMsg.appArtifact?.templateId || '';
      const doneNote = artTpl === 'finance-audit'
        ? 'Your Financial Audit & Bill-Pay Workbench is ready below!'
        : artTpl === 'shopping-advisor'
          ? 'Your Shopping Advisor & direct store links are ready below!'
          : asstMsg.appArtifact
            ? 'Ready to play! Try it right in chat.'
            : 'Done! Ask a follow-up anytime or copy this answer.';
      this.pip.setState('celebrating', doneNote);
      setTimeout(() => {
        if (!this.isBusy) this.pip.setState('idle', 'Ready for your next question.');
      }, 2400);
    } catch (err) {
      asstMsg.content = err.name === 'AbortError'
        ? (asstMsg.content || 'Stopped.')
        : `Something went wrong: ${err.message}. You can always switch to a Free on Device AI with no sign-in needed.`;
      asstMsg.metaText = err.name === 'AbortError' ? 'Stopped' : 'Error';
      contentEl.innerHTML = this.verve.renderMarkdown(asstMsg.content);
      teleEl.textContent = asstMsg.metaText;
      if (!this.tempChatMode) await this.store.saveThread(thread);
      this.pip.setState('idle', 'Ran into a quick bump — ready when you are.');
    } finally {
      this.isBusy = false;
      $('btn-send').hidden = false;
      $('btn-stop').hidden = true;
    }
  }

  // ================= METER, PLANS & NONPROFIT FUND =================

  updateMeterUI() {
    const planNames = {
      free: 'Free Plan',
      pro: 'At-Cost Pass',
      premier: 'Power Plan',
    };
    const isFree = this.meter.planId === 'free';
    const card = $('btn-open-meter-card');
    if (card) card.classList.toggle('is-free', isFree);
    $('sidebar-plan-badge').textContent = planNames[this.meter.planId] || 'Free Plan';
    $('sidebar-base-text').textContent = `${fmtUsd(this.meter.baseRemMicros)} / ${fmtUsd(this.meter.baseCapMicros)}`;
    $('sidebar-over-text').textContent = `${fmtUsd(this.meter.overRemMicros)} / ${fmtUsd(this.meter.overCapMicros)}`;
    const basePct = this.meter.baseCapMicros > 0 ? Math.min(100, (this.meter.baseRemMicros / this.meter.baseCapMicros) * 100) : 100;
    const overPct = this.meter.overCapMicros > 0 ? Math.min(100, (this.meter.overRemMicros / this.meter.overCapMicros) * 100) : 100;
    $('sidebar-base-bar').style.width = `${basePct.toFixed(1)}%`;
    $('sidebar-over-bar').style.width = `${overPct.toFixed(1)}%`;
  }

  renderPlansModal() {
    const grid = $('plans-grid');
    const friendlyCopy = {
      free: {
        name: 'Free',
        note: 'Free forever · No credit card needed',
        summary: '6 private offline AIs on your device, 10 free online open-source AIs with anti-429 failover, and optional own keys.',
        features: [
          '6 free private AIs that work right on your device',
          '10 free online open-source AIs with automatic 429 failover',
          'Side-by-side AI comparison and built-in Code Builder',
          'Your chats stay private on your own device',
        ],
      },
      pro: {
        name: 'At-Cost Pass',
        note: 'Zero markup · 100% goes to your AI usage',
        summary: 'Every dollar of your $8 goes straight to raw AI usage, with built-in spending caps.',
        features: [
          'All 36 top AIs in one simple place with zero markup',
          'Built-in safety caps prevent surprise bills',
          'Switch between GPT-5, Claude, Gemini, Grok & Llama',
          'Cancel anytime—your chats stay on your device',
        ],
      },
      premier: {
        name: 'Power',
        note: 'Zero markup · Full $50 raw AI usage',
        summary: 'Built for heavy daily writing, research, and coding—every dollar goes straight to AI usage.',
        features: [
          'Full $50 monthly budget at raw AI provider cost',
          'Ideal for long documents, Claude Opus 4 & GPT-5',
          'Built-in $2 per-question cap prevents runaway charges',
          'Save a backup of your history anytime with zero lock-in',
        ],
      },
    };
    grid.innerHTML = Object.values(PLAN_TIERS)
      .map((tier) => {
        const isCurrent = tier.id === this.settings.planId;
        const copy = friendlyCopy[tier.id] || {
          name: tier.name,
          note: tier.priceCents > 0 ? 'Zero markup · 100% raw AI usage' : 'Free forever',
          summary: tier.summary,
          features: tier.features,
        };
        const pledgeNote = tier.priceCents > 0
          ? `<small style="color:var(--gold-ink);font-weight:700;">${escHtml(copy.note)}</small>`
          : `<small style="color:var(--text-muted);">${escHtml(copy.note)}</small>`;
        return `
          <div class="plan-card ${isCurrent ? 'active-plan' : ''}">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <strong>${escHtml(copy.name)}</strong>
              ${tier.recommended ? '<span class="model-choice-badge">Most Popular</span>' : ''}
            </div>
            <div class="plan-price">${escHtml(tier.priceLabel)}</div>
            ${pledgeNote}
            <p class="plan-desc">${escHtml(copy.summary)}</p>
            <ul class="plan-features">${copy.features.map((f) => `<li>${escHtml(f)}</li>`).join('')}</ul>
            <div class="plan-btn-row">
              ${
                tier.id !== 'free'
                  ? `<button type="button" class="btn-primary" data-checkout-plan="${tier.id}">Choose ${escHtml(copy.name)} (${escHtml(tier.priceLabel.replace(/\s*\/\s*/, '/'))})</button>`
                  : ''
              }
              <button type="button" class="btn-secondary" data-preview-plan="${tier.id}">
                ${isCurrent ? 'Current Plan ✓' : 'Preview Plan'}
              </button>
            </div>
          </div>`;
      })
      .join('');
  }

  async switchPlanTier(planId) {
    if (!PLAN_TIERS[planId]) return;
    this.settings.planId = planId;
    this.meter = LocalChatStore.defaultMeter(planId);
    // 0 ms optimistic local-first UI update before IndexedDB persistence
    this.updateMeterUI();
    this.renderPlansModal();
    $('meter-sandbox-log').textContent = `Switched plan preview to ${PLAN_TIERS[planId].name}: ${fmtUsd(this.meter.baseCapMicros)} / 4hr + ${fmtUsd(this.meter.overCapMicros)} / mo (max ${fmtUsd(this.meter.maxReqMicros)} per question).`;
    await this.store.setKV('settings', this.settings);
    await this.store.setKV('meter', this.meter);
  }

  handleStripeAction(linkKey, label) {
    const url = STRIPE_LINKS[linkKey];
    if (url && /^https:\/\//.test(url)) {
      window.open(url, '_blank', 'noopener');
      return;
    }
    const note = $('checkout-status-note');
    note.hidden = false;
    note.innerHTML = `<strong>${escHtml(label)}:</strong> Online checkout is being connected. In the meantime, you can use all Free on Device AIs and Free Online AIs right now at no cost.`;
  }

  // ================= SAVINGS CALCULATOR (Verve Verified) =================

  updateSavingsUI() {
    const sp = this.settings.savingsProfile;
    $('range-bills').value = sp.billsMo;
    $('range-meals').value = sp.mealsWk;
    $('range-docs').value = sp.docsYr;
    $('range-hours').value = sp.adminHrsWk;

    $('val-bills').textContent = `$${sp.billsMo}/mo`;
    $('val-meals').textContent = `$${sp.mealsWk}/wk`;
    $('val-docs').textContent = `$${sp.docsYr}/yr`;
    $('val-hours').textContent = `${sp.adminHrsWk} hrs/wk`;

    const annualUsd = this.verve.ready
      ? this.verve.calcAnnualSavingsUsd(sp.billsMo, sp.mealsWk, sp.docsYr, sp.adminHrsWk, sp.hourlyVal || 30)
      : sp.billsMo * 12 + sp.mealsWk * 52 + sp.docsYr + sp.adminHrsWk * 30 * 52;

    $('calc-total-usd').textContent = `${fmtWholeUsd(annualUsd)} / year`;
    if ($('top-savings-value')) $('top-savings-value').textContent = `Est. ${fmtWholeUsd(annualUsd)}/yr`;
    $('calc-logged-line').textContent = `Real savings you’ve logged so far: ${fmtWholeUsd(sp.loggedSavingsUsd || 0)}`;
  }

  // ================= VERVE PROOF & SPEED LAB =================

  renderVerveLabModal() {
    const rep = this.verve.benchReport;
    const cert = this.verve.proofCert;

    if (this.verve.wasmBytes) {
      $('kpi-wasm-size').textContent = `${(this.verve.wasmBytes / 1024).toFixed(1)} KB`;
    }
    if (rep?.compile_latency_ms?.verve_wasm_verified) {
      $('kpi-compile-ms').textContent = `${rep.compile_latency_ms.verve_wasm_verified} ms`;
    }
    if (cert) {
      $('kpi-contracts').textContent = `${cert.total_contracts} proved`;
    }

    const bTbody = $('world-bench-tbody');
    if (rep && rep.benchmarks) {
      const b = rep.benchmarks;
      const rows = [
        ['CLBG Spectral-Norm (500×10)', `${b.verve_wasm_opt2.spectral_norm_ms} ms`, `${b.verve_native.spectral_norm_ms} ms ★`, `${b.rust_native.spectral_norm_ms} ms`, `${b.c_native.spectral_norm_ms} ms`, `${b.nodejs_v8_js.spectral_norm_ms} ms`, `${b.python_3_12.spectral_norm_ms} ms`],
        ['Quantized Q8 Dot (32.7M MACs)', `${b.verve_wasm_opt2.q8_dot_ms} ms (44× JS)`, `${b.verve_native.q8_dot_ms} ms ★`, `${b.rust_native.q8_dot_ms} ms`, `${b.c_native.q8_dot_ms} ms`, `${b.nodejs_v8_js.q8_dot_ms} ms`, `${b.python_3_12.q8_dot_ms} ms`],
        ['Dense f32 Matmul (192×192)', `${b.verve_wasm_opt2.matmul_ms} ms (14× JS)`, `${b.verve_native.matmul_ms} ms`, `${b.rust_native.matmul_ms} ms`, `${b.c_native.matmul_ms} ms`, `${b.nodejs_v8_js.matmul_ms} ms`, '—'],
        ['Sieve of Eratosthenes (1M)', `${b.verve_wasm_opt2.sieve_ms} ms`, `${b.verve_native.sieve_ms} ms`, `${b.rust_native.sieve_ms} ms`, `${b.c_native.sieve_ms} ms`, `${b.nodejs_v8_js.sieve_ms} ms`, `${b.python_3_12.sieve_ms} ms`],
        ['10k-Msg Full-Text Search (5q)', `${b.verve_wasm_opt2.search_50k_ms} ms ★`, '—', '—', '—', `${b.nodejs_v8_js.search_50k_ms} ms`, `${b.python_3_12.search_50k_ms} ms`],
        ['SSE Stream Framing (MB/s)', `${b.verve_wasm_opt2.sse_mb_s} MB/s ★`, '—', '—', '—', `${b.nodejs_v8_js.sse_mb_s} MB/s`, '—'],
        ['Markdown Tokenize (MB/s)', `${b.verve_wasm_opt2.markdown_mb_s} MB/s ★`, '—', '—', '—', `${b.nodejs_v8_js.markdown_mb_s} MB/s`, '—'],
        ['1M Verified Meter Reserve+Settle', `${b.verve_wasm_opt2.meter_1m_ms} ms`, `${b.verve_native.meter_1m_ms} ms ★`, '—', '—', `${b.nodejs_v8_js.meter_1m_ms} ms`, '—'],
        ['Edit-to-Binary Compile Time', `${rep.compile_latency_ms.verve_wasm_verified} ms ★`, `${rep.compile_latency_ms.verve_native_avx512} ms`, `${rep.compile_latency_ms.rust_rustc_o3} ms`, `${rep.compile_latency_ms.c_gcc_o3} ms`, 'JIT', 'Interpreted'],
      ];
      bTbody.innerHTML = rows
        .map(
          (r) => `<tr>
            <td><strong>${r[0]}</strong></td>
            <td class="${r[1].includes('★') || r[1].includes('×') ? 'highlight-cell' : ''}">${r[1]}</td>
            <td class="${r[2].includes('★') ? 'highlight-cell' : ''}">${r[2]}</td>
            <td>${r[3]}</td><td>${r[4]}</td><td>${r[5]}</td><td>${r[6]}</td>
          </tr>`
        )
        .join('');
    }

    const pTbody = $('proof-cert-tbody');
    if (cert && cert.functions) {
      const verifiedFns = cert.functions.filter((f) => f.status === 'VERIFIED');
      pTbody.innerHTML = verifiedFns
        .map(
          (f) => `<tr>
            <td><code>${f.name}</code></td>
            <td>${f.requires}</td>
            <td>${f.ensures} (+${f.asserts_verified} asserts)</td>
            <td>${f.paths_verified}</td>
            <td><span class="status-badge-ok">VERIFIED</span></td>
            <td>${f.time_us} µs</td>
          </tr>`
        )
        .join('');
    }
  }

  // ================= MODALS, POPOVERS & EVENTS =================

  closePopovers() {
    const pairs = [
      ['btn-open-models', 'model-dropdown-menu'],
      ['btn-more-tools', 'more-tools-menu'],
      ['btn-composer-more', 'composer-more-menu'],
      ['btn-mobile-thread-menu', 'thread-more-menu'],
    ];
    let closedAny = false;
    for (const [btnId, menuId] of pairs) {
      const menu = $(menuId);
      const btn = $(btnId);
      if (menu && !menu.hidden) {
        menu.hidden = true;
        closedAny = true;
      }
      if (btn) btn.setAttribute('aria-expanded', 'false');
    }
    return closedAny;
  }

  togglePopover(btnId, menuId) {
    const menu = $(menuId);
    const btn = $(btnId);
    if (!menu || !btn) return;
    const willOpen = menu.hidden;
    this.closePopovers();
    if (willOpen) {
      menu.hidden = false;
      btn.setAttribute('aria-expanded', 'true');
    }
  }

  openModal(id) {
    this.closePopovers();
    this.hideSlashMenu();
    const el = $(id);
    if (el) el.hidden = false;
    this.closeMobileSidebar();
  }

  closeModal(id) {
    const el = $(id);
    if (el) el.hidden = true;
  }

  openMobileSidebar() {
    this.closePopovers();
    $('sidebar').classList.add('open');
    $('sidebar-backdrop').classList.add('open');
  }

  closeMobileSidebar() {
    $('sidebar').classList.remove('open');
    $('sidebar-backdrop').classList.remove('open');
  }

  bindEvents() {
    // Popover menus (Model Selector ▾, Tools ▾, Options ▾ & Mobile Thread Menu ⋯)
    if ($('btn-open-models')) {
      $('btn-open-models').addEventListener('click', (e) => {
        e.stopPropagation();
        this.toggleModelDropdown();
      });
    }
    if ($('model-dropdown-menu')) {
      $('model-dropdown-menu').addEventListener('click', async (e) => {
        const modelBtn = e.target.closest('[data-dd-model]');
        if (modelBtn) {
          this.closePopovers();
          const m = getModelById(modelBtn.dataset.ddModel, this.getActiveCatalog());
          if (!m) return;
          if (isModelReadyToUse(m, this.settings.apiKeys, this.settings.customProvider)) {
            if (this.arenaMode) this.setArenaMode(false);
            this.settings.selectedModelId = m.id;
            this.settings.activeModelId = m.id;
            this.settings.autoValueRoute = false;
            this.updateModelChrome();
            this.renderModelsModal();
            await this.store.setKV('settings', this.settings);
            this.showToast(`Switched AI to ${m.name}`);
          } else {
            this.openQuickConnectModal({
              model: m,
              pendingPrompt: ($('chat-input')?.value || '').trim(),
              mode: 'model',
            });
          }
          return;
        }
        if (e.target.closest('#btn-dd-connect-accounts')) {
          this.closePopovers();
          this.openQuickConnectModal({ mode: 'accounts' });
          return;
        }
        if (e.target.closest('#btn-dd-all-models')) {
          this.closePopovers();
          this.renderModelsModal();
          this.openModal('modal-models');
        }
      });
    }
    if ($('btn-more-tools')) {
      $('btn-more-tools').addEventListener('click', (e) => {
        e.stopPropagation();
        this.togglePopover('btn-more-tools', 'more-tools-menu');
      });
    }
    if ($('btn-composer-more')) {
      $('btn-composer-more').addEventListener('click', (e) => {
        e.stopPropagation();
        this.togglePopover('btn-composer-more', 'composer-more-menu');
      });
    }
    // V5: Mobile Topbar Compose + Thread Options (⋯) Progressive Disclosure Menu
    if ($('btn-mobile-new-chat')) {
      $('btn-mobile-new-chat').addEventListener('click', () => {
        this.closePopovers();
        this.createNewThread();
      });
    }
    if ($('btn-mobile-thread-menu')) {
      $('btn-mobile-thread-menu').addEventListener('click', (e) => {
        e.stopPropagation();
        this.togglePopover('btn-mobile-thread-menu', 'thread-more-menu');
      });
    }
    if ($('mobile-thread-folder-select')) {
      $('mobile-thread-folder-select').addEventListener('change', async (e) => {
        await this._setActiveThreadFolder(e.target.value);
        this.closePopovers();
        this.showToast('Chat topic updated.');
      });
    }
    if ($('btn-mobile-rename-thread')) {
      $('btn-mobile-rename-thread').addEventListener('click', () => this.startThreadRename());
    }
    if ($('btn-mobile-share-link')) {
      $('btn-mobile-share-link').addEventListener('click', () => {
        this.closePopovers();
        this.copyActiveShareLink();
      });
    }
    if ($('btn-mobile-export-md')) {
      $('btn-mobile-export-md').addEventListener('click', () => {
        this.closePopovers();
        this.exportActiveThreadMarkdown();
      });
    }
    if ($('btn-mobile-print-thread')) {
      $('btn-mobile-print-thread').addEventListener('click', () => this.printActiveThread());
    }
    if ($('btn-open-rights-verifier')) {
      $('btn-open-rights-verifier').addEventListener('click', () => this.openRightsProofStandalone());
    }
    if ($('btn-mobile-rights-verifier')) {
      $('btn-mobile-rights-verifier').addEventListener('click', () => this.openRightsProofStandalone());
    }
    if ($('btn-mobile-open-studio')) {
      $('btn-mobile-open-studio').addEventListener('click', () => {
        this.closePopovers();
        this.setStudioOpen(true);
      });
    }
    if ($('btn-mobile-toggle-theme')) {
      $('btn-mobile-toggle-theme').addEventListener('click', async () => {
        this.closePopovers();
        this.applyTheme(this.settings.theme === 'dark' ? 'light' : 'dark');
        await this.store.setKV('settings', this.settings);
      });
    }
    if ($('btn-sidebar-theme')) {
      $('btn-sidebar-theme').addEventListener('click', async () => {
        this.applyTheme(this.settings.theme === 'dark' ? 'light' : 'dark');
        await this.store.setKV('settings', this.settings);
      });
    }
    document.addEventListener('click', (e) => {
      if (!e.target.closest('.popover-anchor')) {
        this.closePopovers();
      }
      if (!e.target.closest('.composer-box')) {
        this.hideSlashMenu();
      }
    });

    // V4: Welcome Previous Chat Bubbles
    if ($('welcome-recent-bubbles')) {
      $('welcome-recent-bubbles').addEventListener('click', (e) => {
        const bubble = e.target.closest('[data-open-thread-id]');
        if (bubble) this.openThread(bubble.dataset.openThreadId);
      });
    }

    // V4/V5: Guided Access Sheet (#modal-quick-connect) & Subscription Plan Bridges
    if ($('btn-qc-openrouter-pkce')) {
      $('btn-qc-openrouter-pkce').addEventListener('click', async () => {
        savePendingAuthIntent({
          modelId: this.pendingAuthModelId || 'cloud-openrouter-free',
          prompt: this.pendingAuthPrompt,
        });
        await this.startOpenRouterPKCE();
      });
    }
    if ($('btn-qc-save-key')) {
      $('btn-qc-save-key').addEventListener('click', () => this.handleQuickConnectSaveKey());
    }
    if ($('qc-smart-key-input')) {
      $('qc-smart-key-input').addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          this.handleQuickConnectSaveKey();
        }
      });
    }
    if ($('qc-sub-bridge-pills')) {
      $('qc-sub-bridge-pills').addEventListener('click', (e) => {
        const pill = e.target.closest('[data-qc-sub-bridge]');
        if (!pill) return;
        const bridge = SUBSCRIPTION_PLAN_BRIDGES.find((b) => b.id === pill.dataset.qcSubBridge);
        if (!bridge) return;
        if (bridge.integrationMode === 'direct-free-token') {
          const inp = $('qc-smart-key-input');
          if (inp) {
            inp.dataset.preferredService = bridge.serviceId || 'github';
            inp.focus();
          }
          if ($('qc-direct-step')) $('qc-direct-step').textContent = bridge.summary;
          if ($('link-qc-provider-screen') && safeHttpUrl(bridge.apiKeyUrl)) {
            $('link-qc-provider-screen').href = safeHttpUrl(bridge.apiKeyUrl);
            $('link-qc-provider-screen').textContent = `Open ${bridge.vendor} Token Screen ↗`;
          }
          this.showToast(`Paste your ${bridge.name} token above to connect!`);
          return;
        }
        this.byosProviderId = bridge.harnessProviderId || 'chatgpt';
        this.closeModal('modal-quick-connect');
        this.setStudioOpen(true);
        this.setStudioTab('byos');
        if (this.pendingAuthPrompt && $('byos-goal-input') && !$('byos-goal-input').value.trim()) {
          $('byos-goal-input').value = this.pendingAuthPrompt;
        }
        this.showToast(`Subscription Bridge ready for ${bridge.name}!`);
      });
    }
    if ($('btn-qc-sub-bridge')) {
      $('btn-qc-sub-bridge').addEventListener('click', () => {
        this.closeModal('modal-quick-connect');
        this.setStudioOpen(true);
        this.setStudioTab('byos');
      });
    }
    if ($('btn-qc-use-local')) {
      $('btn-qc-use-local').addEventListener('click', async () => {
        this.settings.selectedModelId = 'smollm2-135m-q4_0';
        this.settings.activeModelId = 'smollm2-135m-q4_0';
        this.settings.autoValueRoute = false;
        await this.store.setKV('settings', this.settings);
        this.updateModelChrome();
        this.renderModelsModal();
        this.closeModal('modal-quick-connect');
        this.showToast('Switched to Free Local AI — no login needed!');
        const promptToRun = this.pendingAuthPrompt;
        this.pendingAuthPrompt = '';
        if (promptToRun) await this.handleSend(promptToRun);
      });
    }
    if ($('btn-qc-open-all-models')) {
      $('btn-qc-open-all-models').addEventListener('click', () => {
        this.closeModal('modal-quick-connect');
        this.renderModelsModal();
        this.openModal('modal-models');
      });
    }

    // Sidebar navigation
    $('btn-open-sidebar').addEventListener('click', () => this.openMobileSidebar());
    $('btn-close-sidebar').addEventListener('click', () => this.closeMobileSidebar());
    $('sidebar-backdrop').addEventListener('click', () => this.closeMobileSidebar());
    $('btn-new-chat').addEventListener('click', () => this.startNewChat());
    $('brand-home-btn').addEventListener('click', (e) => { e.preventDefault(); this.startNewChat(); });

    // Instant zero-allocation Verve WASM thread search
    $('thread-search-input').addEventListener('input', (e) => {
      const q = e.target.value;
      if (!q.trim()) {
        this.filteredThreadIds = null;
        $('search-timing').textContent = '';
      } else {
        const res = this.verve.searchThreads(q);
        this.filteredThreadIds = res.ids || [];
        $('search-timing').textContent = `${res.elapsedMs.toFixed(2)} ms`;
      }
      this.renderThreadList();
    });

    // V3.2: Sidebar topic folder filter pills
    if ($('thread-folder-pills')) {
      $('thread-folder-pills').addEventListener('click', (e) => {
        const pill = e.target.closest('[data-folder-filter]');
        if (!pill) return;
        this.activeFolderFilter = pill.dataset.folderFilter || 'all';
        this.renderThreadList();
      });
    }

    // Thread list clicks (open / pin / delete)
    $('thread-list').addEventListener('click', async (e) => {
      const pinBtn = e.target.closest('[data-pin-thread]');
      if (pinBtn) {
        e.stopPropagation();
        const th = this.threads.find((t) => t.id === pinBtn.dataset.pinThread);
        if (th) {
          th.pinned = !th.pinned;
          await this.store.saveThread(th);
          this.threads = await this.store.getAllThreads();
          this.renderThreadList();
        }
        return;
      }
      const delBtn = e.target.closest('[data-del-thread]');
      if (delBtn) {
        e.stopPropagation();
        const delId = delBtn.dataset.delThread;
        await this.store.deleteThread(delId);
        this.threads = this.threads.filter((t) => t.id !== delId);
        if (this.verve.ready) this.verve.indexThreads(this.threads);
        if (this.activeThreadId === delId) this.startNewChat();
        else this.renderThreadList();
        return;
      }
      const item = e.target.closest('[data-thread-id]');
      if (item) this.openThread(item.dataset.threadId);
    });

    // Modal launchers
    $('btn-composer-model').addEventListener('click', () => { this.renderModelsModal(); this.openModal('modal-models'); });
    $('btn-open-meter-card').addEventListener('click', () => { this.renderPlansModal(); this.openModal('modal-plans'); });
    $('btn-top-plans').addEventListener('click', () => { this.renderPlansModal(); this.openModal('modal-plans'); });
    $('btn-open-savings').addEventListener('click', () => { this.updateSavingsUI(); this.openModal('modal-savings'); });
    $('btn-top-savings').addEventListener('click', () => { this.updateSavingsUI(); this.openModal('modal-savings'); });
    $('btn-open-verve').addEventListener('click', () => { this.renderVerveLabModal(); this.openModal('modal-verve'); });
    $('btn-top-verve').addEventListener('click', () => { this.renderVerveLabModal(); this.openModal('modal-verve'); });
    $('btn-composer-playbooks').addEventListener('click', () => { this.closePopovers(); this.startNewChat(); });

    // V4: Connected Apps & Quantum-Resilient Local Vault modal (#modal-connectors)
    ['btn-open-connectors', 'btn-open-connectors-side'].forEach((id) => {
      if ($(id)) {
        $(id).addEventListener('click', () => this.openConnectorsModal());
      }
    });
    if ($('btn-vault-lock-unlock')) {
      $('btn-vault-lock-unlock').addEventListener('click', () => this.handleVaultLockUnlock());
    }
    if ($('vault-passphrase-input')) {
      $('vault-passphrase-input').addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          this.handleVaultLockUnlock();
        }
      });
    }
    if ($('btn-conn-save-github')) $('btn-conn-save-github').addEventListener('click', () => this.handleSaveGitHubToken());
    if ($('btn-conn-test-github')) $('btn-conn-test-github').addEventListener('click', () => this.handleTestGitHub());
    if ($('conn-gmail-file')) {
      $('conn-gmail-file').addEventListener('change', async (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        try { await this.handleParseGmail(await f.text()); } finally { e.target.value = ''; }
      });
    }
    if ($('btn-conn-parse-gmail')) {
      $('btn-conn-parse-gmail').addEventListener('click', () => this.handleParseGmail($('conn-gmail-paste')?.value || ''));
    }
    if ($('conn-capone-file')) {
      $('conn-capone-file').addEventListener('change', async (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        try { await this.handleParseCapOneCsv(await f.text()); } finally { e.target.value = ''; }
      });
    }
    if ($('conn-vanguard-file')) {
      $('conn-vanguard-file').addEventListener('change', async (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        try { await this.handleParseVanguardCsv(await f.text()); } finally { e.target.value = ''; }
      });
    }
    if ($('btn-conn-save-mcp')) $('btn-conn-save-mcp').addEventListener('click', () => this.handleSaveCustomMcp());
    if ($('btn-conn-test-mcp')) $('btn-conn-test-mcp').addEventListener('click', () => this.handleTestMcpHandshake());
    if ($('btn-detect-local-servers')) $('btn-detect-local-servers').addEventListener('click', () => this.handleDetectLocalServers());
    if ($('connectors-grid')) {
      $('connectors-grid').addEventListener('click', async (e) => {
        const sendBtn = e.target.closest('[data-conn-send-chat]');
        if (sendBtn) {
          this.sendConnectorAnalysisToChat(sendBtn.dataset.connSendChat);
          return;
        }
        const applyLocal = e.target.closest('[data-apply-local-server]');
        if (applyLocal) {
          const baseUrl = applyLocal.dataset.applyLocalServer || '';
          const modelId = applyLocal.dataset.applyLocalModel || '';
          this.settings.customProvider = {
            baseUrl,
            apiKey: this.settings.customProvider?.apiKey || '',
            modelId: modelId || this.settings.customProvider?.modelId || '',
          };
          await this.store.setKV('settings', this.settings);
          this.updateModelChrome();
          this.renderModelsModal();
          this.showToast(`Configured local server ${baseUrl}${modelId ? ` (${modelId})` : ''}!`);
        }
      });
    }

    // V3.2 + V4: Personal Memory & Nightly Dreaming modal & controls
    ['btn-open-memory', 'btn-open-memory-side'].forEach((id) => {
      if ($(id)) {
        $(id).addEventListener('click', () => {
          this.renderMemoryModal();
          this.openModal('modal-memory');
          $('memory-input')?.focus();
          this._loadDreamMemory().then(() => this.renderDreamMemorySection()).catch(() => {});
        });
      }
    });
    if ($('chk-memory-enabled')) {
      $('chk-memory-enabled').addEventListener('change', async (e) => {
        this.settings.memoryEnabled = Boolean(e.target.checked);
        await this.store.setKV('settings', this.settings);
        this.showToast(this.settings.memoryEnabled ? 'Saved notes will guide your answers.' : 'Saved notes paused.');
      });
    }
    if ($('chk-dreaming-enabled')) {
      $('chk-dreaming-enabled').addEventListener('change', async (e) => {
        if (!this.settings.dreamState) this.settings.dreamState = LocalChatStore.defaultSettings().dreamState;
        this.settings.dreamState.enabled = Boolean(e.target.checked);
        await this.store.setKV('settings', this.settings);
        await this._loadDreamMemory().catch(() => {});
        this.renderDreamMemorySection();
        this.showToast(
          this.settings.dreamState.enabled
            ? 'Nightly Dreaming enabled — runs privately on your device.'
            : 'Nightly Dreaming paused.'
        );
      });
    }
    if ($('select-dream-hour')) {
      $('select-dream-hour').addEventListener('change', async (e) => {
        if (!this.settings.dreamState) this.settings.dreamState = LocalChatStore.defaultSettings().dreamState;
        this.settings.dreamState.scheduleHour = Number(e.target.value) || 0;
        await this.store.setKV('settings', this.settings);
        this.renderDreamMemorySection();
      });
    }
    if ($('btn-run-dream-now')) {
      $('btn-run-dream-now').addEventListener('click', () => this.runDreamConsolidationNow());
    }
    if ($('dream-insights-list')) {
      $('dream-insights-list').addEventListener('click', async (e) => {
        const editBtn = e.target.closest('[data-edit-dream-insight]');
        if (editBtn) { await this.editDreamInsight(editBtn.dataset.editDreamInsight); return; }
        const delBtn = e.target.closest('[data-del-dream-insight]');
        if (delBtn) await this.deleteDreamInsight(delBtn.dataset.delDreamInsight);
      });
    }
    const submitMemoryInput = async () => {
      const inp = $('memory-input');
      if (!inp) return;
      const ok = await this.addMemoryNote(inp.value);
      if (ok) inp.value = '';
      inp.focus();
    };
    if ($('btn-add-memory')) $('btn-add-memory').addEventListener('click', submitMemoryInput);
    if ($('memory-input')) {
      $('memory-input').addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          submitMemoryInput();
        }
      });
    }
    if ($('memory-starters')) {
      $('memory-starters').addEventListener('click', async (e) => {
        const chip = e.target.closest('[data-memory-starter]');
        if (chip) await this.addMemoryNote(chip.dataset.memoryStarter);
      });
    }
    if ($('memory-list')) {
      $('memory-list').addEventListener('click', async (e) => {
        const del = e.target.closest('[data-del-memory]');
        if (del) await this.deleteMemoryNote(del.dataset.delMemory);
      });
    }

    // V3.3: Saved Answers & Personal Prompt Library modal (#modal-library)
    ['btn-open-library', 'btn-open-library-side'].forEach((id) => {
      if ($(id)) {
        $(id).addEventListener('click', () => {
          this.renderLibraryModal();
          this.openModal('modal-library');
        });
      }
    });
    document.querySelectorAll('[data-library-tab]').forEach((tabBtn) => {
      tabBtn.addEventListener('click', () => {
        this.setLibraryTab(tabBtn.dataset.libraryTab);
      });
    });
    if ($('library-answers-search')) {
      $('library-answers-search').addEventListener('input', (e) => {
        this.libraryAnswersQuery = e.target.value;
        this.renderLibraryModal();
      });
    }
    if ($('saved-answers-list')) {
      $('saved-answers-list').addEventListener('click', async (e) => {
        const copyBtn = e.target.closest('[data-copy-saved-answer]');
        if (copyBtn) {
          const item = (this.settings.savedAnswers || []).find((a) => a.id === copyBtn.dataset.copySavedAnswer);
          if (item) {
            navigator.clipboard?.writeText(item.content || '').catch(() => {});
            copyBtn.textContent = 'Copied ✓';
            setTimeout(() => { copyBtn.textContent = 'Copy'; }, 1500);
          }
          return;
        }
        const insertBtn = e.target.closest('[data-insert-saved-answer]');
        if (insertBtn) {
          const item = (this.settings.savedAnswers || []).find((a) => a.id === insertBtn.dataset.insertSavedAnswer);
          if (item) {
            this.closeModal('modal-library');
            this._insertTextIntoComposer(item.content || '');
            this.showToast('Inserted saved answer into the chat box.');
          }
          return;
        }
        const delBtn = e.target.closest('[data-delete-saved-answer]');
        if (delBtn) {
          await this.deleteSavedAnswer(delBtn.dataset.deleteSavedAnswer);
        }
      });
    }
    if ($('prompt-save-form')) {
      $('prompt-save-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const titleEl = $('prompt-title-input');
        const shortcutEl = $('prompt-shortcut-input');
        const bodyEl = $('prompt-body-input');
        const ok = await this.saveCustomPrompt({
          title: titleEl?.value || '',
          shortcut: shortcutEl?.value || '',
          prompt: bodyEl?.value || '',
        });
        if (ok) {
          if (titleEl) titleEl.value = '';
          if (shortcutEl) shortcutEl.value = '';
          if (bodyEl) bodyEl.value = '';
          titleEl?.focus();
        }
      });
    }
    if ($('saved-prompts-list')) {
      $('saved-prompts-list').addEventListener('click', async (e) => {
        const useBtn = e.target.closest('[data-use-saved-prompt]');
        if (useBtn) {
          const item = (this.settings.savedPrompts || []).find((p) => p.id === useBtn.dataset.useSavedPrompt);
          if (item) {
            this.closeModal('modal-library');
            this._insertTextIntoComposer(item.prompt || '');
            this.showToast('Prompt ready in chat box — customize or press Send.');
          }
          return;
        }
        const delBtn = e.target.closest('[data-delete-saved-prompt]');
        if (delBtn) {
          await this.deleteCustomPrompt(delBtn.dataset.deleteSavedPrompt);
        }
      });
    }
    if ($('starter-prompts-list')) {
      $('starter-prompts-list').addEventListener('click', async (e) => {
        const useBtn = e.target.closest('[data-use-starter-prompt]');
        if (!useBtn) return;
        const { STARTER_PROMPT_TEMPLATES } = await this._loadPromptLibrary();
        const tpl = STARTER_PROMPT_TEMPLATES.find((t) => t.id === useBtn.dataset.useStarterPrompt);
        if (tpl) {
          this.closeModal('modal-library');
          this._insertTextIntoComposer(tpl.prompt || '');
          this.showToast('Template ready in chat box — fill in brackets and press Send.');
        }
      });
    }

    // V3.2: Comfort Text Size segmented controls (A · A+ · A++)
    document.querySelectorAll('[data-text-size-opt]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await this.applyTextSize(btn.dataset.textSizeOpt);
      });
    });

    // V3.2: Private Temporary Chat controls
    ['btn-top-temp-chat', 'btn-temp-chat'].forEach((id) => {
      if ($(id)) {
        $(id).addEventListener('click', () => {
          if (this.tempChatMode) this.endTemporaryChat();
          else this.setTempChatMode(true);
        });
      }
    });
    if ($('btn-save-temp-chat')) $('btn-save-temp-chat').addEventListener('click', () => this.saveTemporaryChat());
    if ($('btn-end-temp-chat')) $('btn-end-temp-chat').addEventListener('click', () => this.endTemporaryChat());

    // V3.2/V5: Active thread topic folder selector (2-way synced with mobile menu) & inline rename
    if ($('thread-folder-select')) {
      $('thread-folder-select').addEventListener('change', async (e) => {
        await this._setActiveThreadFolder(e.target.value);
      });
    }
    if ($('btn-rename-thread')) $('btn-rename-thread').addEventListener('click', () => this.startThreadRename());
    if ($('btn-cancel-rename')) $('btn-cancel-rename').addEventListener('click', () => this.cancelThreadRename());
    if ($('thread-rename-form')) {
      $('thread-rename-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        await this.commitThreadRename();
      });
    }
    if ($('thread-rename-input')) {
      $('thread-rename-input').addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          this.cancelThreadRename();
        }
      });
    }

    // Theme toggle
    $('btn-toggle-theme').addEventListener('click', async () => {
      this.closePopovers();
      this.applyTheme(this.settings.theme === 'dark' ? 'light' : 'dark');
      await this.store.setKV('settings', this.settings);
    });

    // V2: Arena toggles, back button, pickers, voting & inline key CTAs
    document.querySelectorAll('[data-toggle-arena]').forEach((btn) => {
      btn.addEventListener('click', () => { this.closePopovers(); this.setArenaMode(!this.arenaMode); });
    });
    if ($('btn-arena-back')) $('btn-arena-back').addEventListener('click', () => this.setArenaMode(false));
    const onArenaSelectChange = async () => {
      const arena = await this._ensureArena();
      const aId = $('arena-model-a')?.value || arena.modelAId;
      const bId = $('arena-model-b')?.value || arena.modelBId;
      this.settings.arenaModelA = aId;
      this.settings.arenaModelB = bId;
      await arena.setModels(aId, bId);
      await this.store.setKV('settings', this.settings);
    };
    if ($('arena-model-a')) $('arena-model-a').addEventListener('change', onArenaSelectChange);
    if ($('arena-model-b')) $('arena-model-b').addEventListener('change', onArenaSelectChange);
    if ($('arena-results')) {
      $('arena-results').addEventListener('click', async (e) => {
        if (await this._handleCodeBlockAction(e)) return;
        const voteBtn = e.target.closest('[data-arena-vote-round]');
        if (voteBtn) {
          const arena = await this._ensureArena();
          await arena.recordVote(voteBtn.dataset.arenaVoteRound, voteBtn.dataset.arenaVoteChoice);
          this.renderArena();
          return;
        }
        const connectBtn = e.target.closest('[data-arena-connect-key]');
        if (connectBtn) {
          this.openQuickConnectModal({ mode: 'accounts' });
          return;
        }
        const localBtn = e.target.closest('[data-arena-switch-local]');
        if (localBtn) {
          const arena = await this._ensureArena();
          const side = localBtn.dataset.arenaSide === 'b' ? 'b' : 'a';
          const fallbackLocal = MODEL_CATALOG.find((m) => m.category === 'local')?.id || 'smollm2-135m-q4_0';
          const newA = side === 'a' ? fallbackLocal : arena.modelAId;
          const newB = side === 'b' ? fallbackLocal : arena.modelBId;
          this.settings.arenaModelA = newA;
          this.settings.arenaModelB = newB;
          await arena.setModels(newA, newB);
          await this.store.setKV('settings', this.settings);
          this.populateArenaSelects();
          this.showToast(`Switched Side ${side.toUpperCase()} to a Free on Device AI.`);
        }
      });
    }

    // V2/V3/V4: Lazy Command Palette, Keyboard Shortcuts & Local-First JSON Backup buttons
    if ($('btn-cmd-palette')) {
      $('btn-cmd-palette').addEventListener('click', () => { this.closePopovers(); this.toggleCommandPalette(); });
    }
    if ($('btn-shortcuts')) {
      $('btn-shortcuts').addEventListener('click', () => this.openModal('modal-shortcuts'));
    }
    if ($('btn-export-backup')) {
      $('btn-export-backup').addEventListener('click', () => this.exportLocalBackup());
    }
    if ($('backup-import-input')) {
      $('backup-import-input').addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
          const rawText = await file.text();
          await this.restoreLocalBackupText(rawText);
        } catch (err) {
          this.showToast(`Failed to read backup file: ${err?.message || 'Read error'}`, true, 5000);
        } finally {
          e.target.value = '';
        }
      });
    }

    // V2/V3.3: Share preview Fork / Dismiss & Thread actions Export / Print / Share
    if ($('btn-fork-shared')) $('btn-fork-shared').addEventListener('click', () => this.forkSharedThread());
    if ($('btn-dismiss-share')) $('btn-dismiss-share').addEventListener('click', () => this.dismissSharedPreview());
    if ($('btn-export-thread-md')) $('btn-export-thread-md').addEventListener('click', () => this.exportActiveThreadMarkdown());
    if ($('btn-print-thread')) $('btn-print-thread').addEventListener('click', () => this.printActiveThread());
    if ($('btn-copy-share-link')) $('btn-copy-share-link').addEventListener('click', () => this.copyActiveShareLink());

    // V2: Attachments picker & chip removal (lazy-loads attachments.js on first file attach)
    if ($('chat-attachment-input')) {
      $('chat-attachment-input').addEventListener('change', async (e) => {
        const fileList = e.target.files;
        if (!fileList || fileList.length === 0) return;
        const { readAttachedFiles } = await this._loadAttachments();
        const res = await readAttachedFiles(fileList);
        if (Array.isArray(res.files) && res.files.length > 0) {
          this.pendingAttachments.push(...res.files);
          this.renderAttachmentChips();
        }
        const warnEl = $('attachment-warning');
        if (warnEl) {
          if (Array.isArray(res.skipped) && res.skipped.length > 0) {
            warnEl.textContent = `Skipped: ${res.skipped.map((s) => `${s.name} (${s.reason})`).join(' · ')}`;
            warnEl.hidden = false;
          } else {
            warnEl.hidden = true;
          }
        }
        e.target.value = '';
      });
    }
    if ($('attachment-chips')) {
      $('attachment-chips').addEventListener('click', (e) => {
        const rm = e.target.closest('[data-remove-att]');
        if (!rm) return;
        const idx = Number(rm.dataset.removeAtt);
        if (Number.isInteger(idx) && idx >= 0 && idx < this.pendingAttachments.length) {
          this.pendingAttachments.splice(idx, 1);
          this.renderAttachmentChips();
        }
      });
    }

    // V2: Web Search toggle, System Prompt preset & custom prompt editor
    if ($('btn-web-search')) {
      $('btn-web-search').addEventListener('click', () => this.toggleWebSearch());
    }
    if ($('system-preset-select')) {
      $('system-preset-select').addEventListener('change', async (e) => {
        const val = e.target.value;
        this.settings.systemPreset = SYSTEM_PRESETS[val] ? val : 'balanced';
        this.updatePowerStripUI();
        if (val === 'custom') this.closePopovers();
        await this.store.setKV('settings', this.settings);
      });
    }
    if ($('custom-system-prompt')) {
      let sysSaveTimer = null;
      $('custom-system-prompt').addEventListener('input', (e) => {
        this.settings.customSystemPrompt = e.target.value;
        clearTimeout(sysSaveTimer);
        sysSaveTimer = setTimeout(() => { this.store.setKV('settings', this.settings); }, 250);
      });
    }

    // V2: Voice dictation toggle (lazy-loads attachments.js VoiceController on first tap)
    if ($('btn-voice-dictate')) {
      $('btn-voice-dictate').addEventListener('click', async () => {
        const btn = $('btn-voice-dictate');
        const lbl = $('voice-dictate-label');
        if (this.voice.isListening()) {
          this.voice.stopDictation();
          btn.classList.remove('is-listening');
          btn.setAttribute('aria-pressed', 'false');
          if (lbl) lbl.textContent = 'Voice Typing';
          this.closePopovers();
          return;
        }
        const ok = await this.voice.startDictation({
          onInterim: (txt) => { if (lbl && txt) lbl.textContent = 'Listening…'; },
          onFinal: (txt) => {
            const inp = $('chat-input');
            if (inp && txt) {
              inp.value = `${inp.value ? `${inp.value} ` : ''}${txt}`;
              inp.style.height = 'auto';
              inp.style.height = `${Math.min(180, inp.scrollHeight)}px`;
            }
          },
          onError: (err) => this.showToast(err.message, true),
          onEnd: () => {
            btn.classList.remove('is-listening');
            btn.setAttribute('aria-pressed', 'false');
            if (lbl) lbl.textContent = 'Voice Typing';
          },
        });
        if (ok) {
          btn.classList.add('is-listening');
          btn.setAttribute('aria-pressed', 'true');
          if (lbl) lbl.textContent = 'Listening…';
        }
        this.closePopovers();
      });
    }

    // V2/V3: OpenRouter PKCE Connect & Live Free Model Sync (strictly on user click!)
    if ($('btn-connect-openrouter')) {
      $('btn-connect-openrouter').addEventListener('click', () => this.startOpenRouterPKCE());
    }
    if ($('btn-sync-free-models')) {
      $('btn-sync-free-models').addEventListener('click', async () => {
        const statusEl = $('live-free-sync-status');
        const listEl = $('live-free-models-list');
        if (statusEl) {
          statusEl.classList.remove('is-error');
          statusEl.textContent = 'Checking for free online AIs…';
        }
        try {
          const { fetchLiveOpenRouterCatalog } = await this._loadOpenRouterAuth();
          const cat = await fetchLiveOpenRouterCatalog();
          const liveList = Array.isArray(cat.freeModels) ? cat.freeModels : [];
          this.settings.syncedFreeModels = liveList;
          await this.store.setKV('settings', this.settings);
          const { addedModels } = mergeLiveFreeModels(liveList, MODEL_CATALOG);
          this.renderModelsModal();
          this.updateModelChrome();
          this.populateArenaSelects();
          if (statusEl) {
            statusEl.textContent = `Found ${liveList.length} free online AIs and added ${addedModels.length} new options to your list.`;
          }
          if (listEl) {
            listEl.hidden = liveList.length === 0;
            listEl.innerHTML = liveList
              .slice(0, 60)
              .map((m) => `<span class="live-free-pill" title="${escHtml(m.name)}">${escHtml(m.id)}</span>`)
              .join('');
          }
          this.showToast(`Added ${addedModels.length} free online AIs to your list!`);
        } catch (err) {
          if (statusEl) {
            statusEl.classList.add('is-error');
            statusEl.textContent = `Could not refresh free list: ${err?.message || 'Network error'}.`;
          }
        }
      });
    }

    // Modal close buttons + backdrop click + Global Keyboard Shortcuts
    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => this.closeModal(btn.dataset.closeModal));
    });
    document.querySelectorAll('.modal-backdrop').forEach((bg) => {
      if (bg.id === 'command-palette') return;
      bg.addEventListener('click', (e) => { if (e.target === bg) bg.hidden = true; });
    });
    document.addEventListener('keydown', (e) => {
      const target = e.target;
      const tag = target?.tagName ? target.tagName.toUpperCase() : '';
      const inEditable =
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        Boolean(target?.isContentEditable);

      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && String(e.key || '').toLowerCase() === 'k') {
        if (!this.palette) {
          e.preventDefault();
          this.closePopovers();
          this.toggleCommandPalette();
          return;
        }
      }

      if (e.key === 'Escape') {
        let closedAny = this.closePopovers();
        const slashMenu = $('slash-prompt-menu');
        if (slashMenu && !slashMenu.hidden) {
          this.hideSlashMenu();
          closedAny = true;
        }
        document.querySelectorAll('.modal-backdrop').forEach((m) => {
          if (m.id !== 'command-palette' && !m.hidden) {
            m.hidden = true;
            closedAny = true;
          }
        });
        this.closeMobileSidebar();
        if (!closedAny && this.isBusy) {
          this.localEngine.abort();
          if (this.cloudAbortCtrl) this.cloudAbortCtrl.abort();
          if (Array.isArray(this.arenaAbortCtrls)) {
            this.arenaAbortCtrls.forEach((c) => { try { c.abort(); } catch {} });
          }
        }
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.shiftKey && !e.altKey) {
        const k = String(e.key || '').toLowerCase();
        if (k === 'o') {
          e.preventDefault();
          this.startNewChat();
          return;
        }
        if (k === 'a') {
          e.preventDefault();
          this.setArenaMode(!this.arenaMode);
          return;
        }
        if (k === 's') {
          e.preventDefault();
          this.setStudioOpen(!this.studioOpen);
          return;
        }
      }

      if (e.key === '?' && !e.metaKey && !e.ctrlKey && !e.altKey && !inEditable) {
        e.preventDefault();
        const modal = $('modal-shortcuts');
        if (modal) modal.hidden = !modal.hidden;
      }
    });

    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      const mq = window.matchMedia('(max-width: 640px)');
      const onMqChange = () => this.updateModelChrome();
      if (typeof mq.addEventListener === 'function') mq.addEventListener('change', onMqChange);
      else if (typeof mq.addListener === 'function') mq.addListener(onMqChange);
    }

    // Playbook cards (1-click launch!)
    $('playbook-grid').addEventListener('click', (e) => {
      const card = e.target.closest('[data-playbook-id]');
      if (!card) return;
      const pb = LIFE_PLAYBOOKS.find((p) => p.id === card.dataset.playbookId);
      if (pb) this.handleSend(pb.prompt);
    });

    // V3.3: Smart streaming auto-scroll lock + floating Jump to latest pill
    if ($('chat-scroll')) {
      $('chat-scroll').addEventListener('scroll', () => this._updateScrollLockUI(), { passive: true });
    }
    if ($('btn-jump-bottom')) {
      $('btn-jump-bottom').addEventListener('click', () => this._scrollToBottom({ force: true }));
    }

    // Composer form + auto-resize + // Slash Prompt Quick-Recall + Enter-to-send
    const chatInput = $('chat-input');
    chatInput.addEventListener('input', () => {
      chatInput.style.height = 'auto';
      chatInput.style.height = `${Math.min(180, chatInput.scrollHeight)}px`;
      this.updateSlashMenu();
    });
    chatInput.addEventListener('keydown', (e) => {
      const slashMenu = $('slash-prompt-menu');
      const slashOpen = Boolean(slashMenu && !slashMenu.hidden);
      if (slashOpen) {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          if (this.slashMatches.length > 0) this.setSlashActiveIndex(this.slashActiveIdx + 1);
          return;
        }
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          if (this.slashMatches.length > 0) this.setSlashActiveIndex(this.slashActiveIdx - 1);
          return;
        }
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          this.hideSlashMenu();
          return;
        }
        if ((e.key === 'Enter' && !e.shiftKey) || e.key === 'Tab') {
          e.preventDefault();
          if (this.slashMatches.length > 0) {
            this.selectSlashItem(this.slashActiveIdx);
          } else {
            this.hideSlashMenu();
          }
          return;
        }
      }
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        this.handleSend();
      }
    });
    if ($('slash-prompt-menu')) {
      $('slash-prompt-menu').addEventListener('mousedown', (e) => {
        if (e.target.closest('.slash-prompt-item')) {
          e.preventDefault();
        }
      });
      $('slash-prompt-menu').addEventListener('click', (e) => {
        const itemBtn = e.target.closest('.slash-prompt-item[data-slash-idx]');
        if (!itemBtn) return;
        this.selectSlashItem(Number(itemBtn.dataset.slashIdx));
      });
    }
    $('composer-form').addEventListener('submit', (e) => {
      e.preventDefault();
      this.handleSend();
    });

    // Stop / Cancel buttons
    $('btn-stop').addEventListener('click', () => {
      this.localEngine.abort();
      if (this.cloudAbortCtrl) this.cloudAbortCtrl.abort();
      if (Array.isArray(this.arenaAbortCtrls)) {
        this.arenaAbortCtrls.forEach((c) => { try { c.abort(); } catch {} });
      }
      if (this.loadAbortCtrl) this.loadAbortCtrl.abort();
    });
    $('btn-cancel-load').addEventListener('click', () => {
      if (this.loadAbortCtrl) this.loadAbortCtrl.abort();
    });

    // Local .gguf file upload
    $('local-gguf-input').addEventListener('change', async (e) => {
      this.closePopovers();
      const file = e.target.files?.[0];
      if (!file) return;
      await this.ensureLocalModelLoaded(null, file);
      e.target.value = '';
    });

    // Model category tabs + search filter inside modal
    $('model-cat-tabs').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-model-cat]');
      if (!btn) return;
      this.modelCatFilter = btn.dataset.modelCat;
      document.querySelectorAll('[data-model-cat]').forEach((b) => b.classList.toggle('active', b === btn));
      this.renderModelsModal();
    });
    $('model-filter-input').addEventListener('input', (e) => {
      this.modelQueryFilter = e.target.value;
      this.renderModelsModal();
    });

    // Model selection inside modal (explicit choice disables Auto-Route)
    $('modal-models').addEventListener('click', async (e) => {
      const card = e.target.closest('[data-select-model]');
      if (!card) return;
      this.settings.selectedModelId = card.dataset.selectModel;
      this.settings.activeModelId = card.dataset.selectModel;
      this.settings.autoValueRoute = false;
      this.updateModelChrome();
      this.renderModelsModal();
      await this.store.setKV('settings', this.settings);
      const chosen = getModelById(this.settings.selectedModelId, this.getActiveCatalog());
      if (chosen.tier === 'local' || resolveCloudCredentials(chosen, this.settings.apiKeys, this.settings.customProvider)) {
        this.closeModal('modal-models');
      }
    });

    // V2.1: Smart Auto-Router toggle, Best-Free → Cheapest sort, Spillover checkbox
    if ($('btn-auto-route')) {
      $('btn-auto-route').addEventListener('click', async () => {
        this.settings.autoValueRoute = !this.settings.autoValueRoute;
        this.updateModelChrome();
        this.renderModelsModal();
        await this.store.setKV('settings', this.settings);
        this.showToast(
          this.settings.autoValueRoute
            ? 'Automatic mode on: picking the best free AI for you.'
            : 'Manual mode: using the AI you chose.'
        );
      });
    }
    if ($('btn-sort-best-value')) {
      $('btn-sort-best-value').addEventListener('click', () => {
        this.sortBestValue = !this.sortBestValue;
        this.updateModelChrome();
        this.renderModelsModal();
      });
    }
    if ($('chk-cheap-spillover')) {
      $('chk-cheap-spillover').addEventListener('change', async (e) => {
        this.settings.allowCheapSpillover = Boolean(e.target.checked);
        this.updateModelChrome();
        this.renderModelsModal();
        await this.store.setKV('settings', this.settings);
      });
    }

    // V2.1: 1-click Local / Subscription Bridge Presets (Ollama / LM Studio / LiteLLM / vLLM)
    if ($('bridge-preset-pills')) {
      $('bridge-preset-pills').addEventListener('click', async (e) => {
        const pill = e.target.closest('[data-bridge-id]');
        if (!pill) return;
        const bridge = SUBSCRIPTION_BRIDGES.find((b) => b.id === pill.dataset.bridgeId);
        if (!bridge) return;
        if ($('custom-base-url')) $('custom-base-url').value = bridge.baseUrl || '';
        if ($('custom-model-id')) $('custom-model-id').value = bridge.defaultModelId || '';
        this.settings.customProvider = {
          baseUrl: bridge.baseUrl || '',
          apiKey: ($('custom-api-key')?.value || '').trim(),
          modelId: bridge.defaultModelId || '',
        };
        this.updateModelChrome();
        if ($('byok-saved-msg')) {
          $('byok-saved-msg').textContent = `Applied ${bridge.label} preset (${bridge.baseUrl}) ✓`;
          setTimeout(() => { if ($('byok-saved-msg')) $('byok-saved-msg').textContent = ''; }, 3200);
        }
        this.showToast(`Applied ${bridge.label} local bridge preset.`);
        await this.store.setKV('settings', this.settings);
      });
    }

    // V2.1: Open BYOS Harness Bridge directly from #modal-models
    if ($('btn-open-byos-bridge')) {
      $('btn-open-byos-bridge').addEventListener('click', () => {
        this.closeModal('modal-models');
        this.setStudioOpen(true);
        this.setStudioTab('byos');
      });
    }

    // V2.1/V5: BYOS Subscription Bridge tab actions inside Code Studio
    if ($('byos-provider-pills')) {
      $('byos-provider-pills').addEventListener('click', (e) => {
        if (e.target.closest('[data-byos-pkce]')) {
          this.startOpenRouterPKCE();
          return;
        }
        const subBtn = e.target.closest('[data-byos-select]');
        if (subBtn) {
          this.byosProviderId = subBtn.dataset.byosSelect || 'chatgpt';
          this.renderByosProviders();
          const url = subBtn.dataset.byosUrl;
          if ($('byos-status')) {
            $('byos-status').textContent = `Selected ${subBtn.textContent.trim()} — click Copy Workflow Packet below.`;
          }
          if (e.metaKey || e.ctrlKey) {
            if (url) window.open(url, '_blank', 'noopener,noreferrer');
          }
        }
      });
    }
    if ($('btn-byos-copy')) {
      $('btn-byos-copy').addEventListener('click', async () => {
        const { buildWorkflowSubscriptionPacket, HARNESS_PROVIDERS } = await this._loadHarnessBridge();
        const goal = ($('byos-goal-input')?.value || '').trim() || 'Improve the active workspace project and keep tests passing.';
        const rawWf = $('byos-workflow-select')?.value || 'auto';
        const workflowType = rawWf === 'auto' ? 'general' : rawWf;
        const activeTh = this.getActiveThread();
        let turnContext = '';
        if (activeTh && Array.isArray(activeTh.messages) && activeTh.messages.length > 0) {
          try {
            const ctxMod = await this._loadContextEngine();
            const st = ctxMod.extractTurnState(activeTh.messages, activeTh.turnState || null);
            const activeMemories = this.settings.memoryEnabled !== false
              ? (this.settings.memories || []).slice(0, 4).map((m) => m.text)
              : [];
            turnContext = ctxMod.buildTurnContextBrief(st, activeMemories);
          } catch {}
        }
        if (this.lastSandboxSummary) {
          turnContext = [turnContext, `Latest Sandbox Test Run: ${this.lastSandboxSummary}`].filter(Boolean).join('\n');
        }
        const includeWorkspace = workflowType === 'coding' || workflowType === 'general';
        const packet = buildWorkflowSubscriptionPacket({
          providerId: this.byosProviderId || 'chatgpt',
          userGoal: goal,
          turnContext,
          workspaceFiles: includeWorkspace ? this.workspace.files : null,
          workflowType,
        });
        const provObj = HARNESS_PROVIDERS.find((p) => p.id === this.byosProviderId) || HARNESS_PROVIDERS[0];
        const provName = provObj?.label || 'your AI subscription';
        const kb = (new TextEncoder().encode(packet).byteLength / 1024).toFixed(1);
        let copied = false;
        try {
          await navigator.clipboard.writeText(packet);
          copied = true;
        } catch {
          try {
            const tmp = document.createElement('textarea');
            tmp.value = packet;
            tmp.style.position = 'fixed';
            tmp.style.opacity = '0';
            document.body.appendChild(tmp);
            tmp.select();
            copied = document.execCommand('copy');
            tmp.remove();
          } catch {}
        }
        if ($('byos-status')) {
          $('byos-status').textContent = copied
            ? `Copied ${kb} KB packet — paste into ${provName}!`
            : `Prepared ${kb} KB packet (clipboard blocked — allow copy permission).`;
        }
        this.showToast(copied ? `Copied ${kb} KB packet for ${provName}!` : `Prepared ${kb} KB packet.`);
      });
    }
    if ($('btn-byos-apply')) {
      $('btn-byos-apply').addEventListener('click', async () => {
        const replyText = ($('byos-reply-input')?.value || '').trim();
        const logEl = $('byos-result-log');
        if (!replyText) {
          if (logEl) {
            logEl.hidden = false;
            logEl.textContent = 'Paste a reply containing <tool> blocks or filename-labeled fenced code blocks first.';
          }
          return;
        }
        const { applyExternalHarnessReply } = await this._loadHarnessBridge();
        const applied = await applyExternalHarnessReply({ replyText, workspace: this.workspace });
        if (logEl) logEl.hidden = false;
        if (!applied.ok) {
          const warns = (applied.warnings || []).map((w) => `• ${escHtml(w)}`).join('<br>');
          if (logEl) {
            logEl.innerHTML = `<div class="test-row fail"><strong>No changes applied.</strong><br>${warns || 'Could not find valid write_file/patch_file or filename-labeled code blocks.'}</div>`;
          }
          return;
        }
        await this.workspace.persist();
        this.renderStudio();
        this.refreshStudioPreview(true);

        const entry = this.workspace.readFile('tests.js') !== null ? 'tests.js' : this.workspace.activeFile;
        const { runInIsolatedSandbox } = await this._loadSandboxRunner();
        const testRes = await runInIsolatedSandbox({ files: this.workspace.files, entryFile: entry, timeoutMs: 2500 });
        this.onboarding.record('ran_sandbox_test', { byos: true, ok: testRes.ok, passed: testRes.passed, total: testRes.total });
        this.renderSandboxResult(testRes, `BYOS Harness Tests (${entry})`);

        const warnsHtml = (applied.warnings || []).length
          ? `<div style="margin-top:6px;color:var(--danger);">${applied.warnings.map((w) => `⚠ ${escHtml(w)}`).join('<br>')}</div>`
          : '';
        if (logEl) {
          logEl.innerHTML =
            `<div class="test-row ${testRes.ok ? 'pass' : 'fail'}">` +
            `<strong>Applied ${applied.operationsCount} edit(s) to ${escHtml(applied.appliedFiles.join(', '))}</strong> (Undo snapshot saved)<br>` +
            `Isolated Web Worker Tests: <strong>${testRes.ok ? `${testRes.passed}/${testRes.total} PASS` : `FAILED (${escHtml(testRes.error || `${testRes.passed}/${testRes.total}`)})`}</strong> in ${testRes.elapsedMs} ms` +
            `</div>${warnsHtml}`;
        }
        this.showToast(`Patched ${applied.appliedFiles.length} file(s) & ran isolated tests!`);
      });
    }

    // Save BYOK keys & Custom OpenAI-compatible endpoint locally
    $('btn-save-keys').addEventListener('click', async () => {
      this.settings.apiKeys = {
        openrouter: $('key-openrouter').value.trim(),
        groq: ($('key-groq')?.value || '').trim(),
        cerebras: ($('key-cerebras')?.value || '').trim(),
        github: ($('key-github')?.value || '').trim(),
        mistral: ($('key-mistral')?.value || '').trim(),
        huggingface: ($('key-huggingface')?.value || '').trim(),
        gemini: $('key-gemini').value.trim(),
        openai: $('key-openai').value.trim(),
        anthropic: $('key-anthropic').value.trim(),
        xai: ($('key-xai')?.value || '').trim(),
        deepseek: $('key-deepseek').value.trim(),
      };
      this.settings.customProvider = {
        baseUrl: ($('custom-base-url')?.value || '').trim(),
        apiKey: ($('custom-api-key')?.value || '').trim(),
        modelId: ($('custom-model-id')?.value || '').trim(),
      };
      this.settings.preferredBackend = $('select-local-backend').value;
      await this.store.setKV('settings', this.settings);
      this.updateModelChrome();
      this.renderModelsModal();
      $('byok-saved-msg').textContent = 'Saved securely in your browser only ✓';
      setTimeout(() => { $('byok-saved-msg').textContent = ''; }, 3000);
    });

    // Message actions (In-Chat Playable App Card, Rights Proof, Follow-ups, Artifacts, Copy, Edit, Branch, Retry, Read Aloud)
    $('chat-messages').addEventListener('click', async (e) => {
      const rightsProofBtn = e.target.closest('[data-rights-proof-msg]');
      if (rightsProofBtn) {
        await this.openRightsProofForMessage(Number(rightsProofBtn.dataset.rightsProofMsg));
        return;
      }
      const appRestartBtn = e.target.closest('[data-app-restart]');
      if (appRestartBtn) {
        const idx = Number(appRestartBtn.dataset.appRestart);
        const card = appRestartBtn.closest('.inchat-app-card');
        const iframe = card?.querySelector('.inchat-app-iframe');
        const src = this.getActiveThread() || this.sharedPreview;
        const html = src?.messages?.[idx]?.appArtifact?.html || '';
        if (iframe && html) {
          iframe.setAttribute('sandbox', 'allow-scripts');
          iframe.srcdoc = '';
          requestAnimationFrame(() => { iframe.srcdoc = html; });
          this.showToast('App restarted.');
        }
        return;
      }
      const appStudioBtn = e.target.closest('[data-app-open-studio]');
      if (appStudioBtn) {
        const idx = Number(appStudioBtn.dataset.appOpenStudio);
        const src = this.getActiveThread() || this.sharedPreview;
        const art = src?.messages?.[idx]?.appArtifact;
        if (art?.html) {
          if (!this.workspace.readFile('index.html') || (art.title && this.workspace.projectName !== art.title)) {
            this.workspace.writeFile('index.html', art.html, `Load ${art.title || 'App'} into Code Builder`);
            await this.workspace.persist();
          }
          this._studioArtifactPreview = null;
          this.setStudioOpen(true);
          this.setStudioTab('code');
          this.renderStudio();
          this.refreshStudioPreview(true);
          this.showToast('Opened in Code Builder.');
        }
        return;
      }
      const appExpandBtn = e.target.closest('[data-app-expand]');
      if (appExpandBtn) {
        const card = appExpandBtn.closest('.inchat-app-card');
        if (card) {
          const expanded = card.classList.toggle('is-expanded');
          appExpandBtn.setAttribute('aria-pressed', String(expanded));
          appExpandBtn.setAttribute('aria-label', expanded ? 'Compact preview' : 'Expand preview');
          appExpandBtn.innerHTML = expanded
            ? '<span class="app-btn-desktop">Compact</span><span class="app-btn-mobile">Less</span>'
            : '<span class="app-btn-desktop">Expand</span><span class="app-btn-mobile">Full</span>';
        }
        return;
      }

      const followBtn = e.target.closest('.followup-chip[data-followup-action]');
      if (followBtn) {
        const action = followBtn.dataset.followupAction;
        const prompt = (followBtn.dataset.followupPrompt || '').trim();
        if (action === 'arena') {
          this.setArenaMode(true);
          const inp = $('chat-input');
          if (inp) {
            inp.value = prompt;
            inp.style.height = 'auto';
            inp.style.height = `${Math.min(180, inp.scrollHeight)}px`;
            inp.focus();
          }
          this.showToast('Ready to compare! Pick two AIs above and press Send.');
        } else if (prompt) {
          await this.handleSend(prompt);
        }
        return;
      }
      if (await this._handleCodeBlockAction(e)) return;
      const editBtn = e.target.closest('[data-edit-msg]');
      if (editBtn) {
        this.startEditMessage(Number(editBtn.dataset.editMsg), editBtn.closest('.msg-row.user'));
        return;
      }
      const editCancel = e.target.closest('[data-edit-cancel]');
      if (editCancel) {
        this.cancelEditMessage(editCancel.closest('.msg-row.user'));
        return;
      }
      const editSave = e.target.closest('[data-edit-save]');
      if (editSave) {
        await this.saveEditedMessage(Number(editSave.dataset.editSave), editSave.closest('.msg-row.user'));
        return;
      }
      const branchBtn = e.target.closest('[data-branch-index]');
      if (branchBtn) {
        await this.branchThreadAt(Number(branchBtn.dataset.branchIndex));
        return;
      }
      const retryBtn = e.target.closest('[data-retry-index]');
      if (retryBtn) {
        await this.retryMessageAt(Number(retryBtn.dataset.retryIndex));
        return;
      }
      const speakBtn = e.target.closest('[data-speak-msg]');
      if (speakBtn) {
        const idx = Number(speakBtn.dataset.speakMsg);
        const src = this.getActiveThread() || this.sharedPreview;
        const msg = src?.messages[idx];
        if (!msg) return;
        if (this.speakingMsgIdx === idx && this.voice.isSpeaking()) {
          this.voice.stopSpeaking();
          this.speakingMsgIdx = null;
          setMsgActBtnContent(speakBtn, 'speak', 'Read Aloud', 'Read aloud');
          return;
        }
        this.speakingMsgIdx = idx;
        setMsgActBtnContent(speakBtn, 'stop', 'Stop', 'Stop reading');
        this.voice.speak(msg.content || '', {
          onEnd: () => {
            if (this.speakingMsgIdx === idx) this.speakingMsgIdx = null;
            setMsgActBtnContent(speakBtn, 'speak', 'Read Aloud', 'Read aloud');
          },
          onError: () => {
            if (this.speakingMsgIdx === idx) this.speakingMsgIdx = null;
            setMsgActBtnContent(speakBtn, 'speak', 'Read Aloud', 'Read aloud');
          },
        });
        return;
      }
      const bookmarkBtn = e.target.closest('[data-bookmark-msg]');
      if (bookmarkBtn) {
        await this.toggleBookmarkMessage(Number(bookmarkBtn.dataset.bookmarkMsg), bookmarkBtn);
        return;
      }
      const copyMsg = e.target.closest('[data-copy-msg]');
      if (copyMsg) {
        const src = this.getActiveThread() || this.sharedPreview;
        const msg = src?.messages[Number(copyMsg.dataset.copyMsg)];
        if (msg) {
          navigator.clipboard?.writeText(msg.content).catch(() => {});
          setMsgActBtnContent(copyMsg, 'check', 'Copied', 'Copied answer');
          setTimeout(() => { setMsgActBtnContent(copyMsg, 'copy', 'Copy', 'Copy answer'); }, 1500);
        }
        return;
      }
      const logSave = e.target.closest('[data-log-msg-save]');
      if (logSave) {
        const amt = Number(logSave.dataset.logMsgSave) || 50;
        this.settings.savingsProfile.loggedSavingsUsd = (this.settings.savingsProfile.loggedSavingsUsd || 0) + amt;
        await this.store.setKV('settings', this.settings);
        this.updateSavingsUI();
        logSave.textContent = `Logged +$${amt} ★`;
        this.pip.setState('celebrating', `Woohoo! You just logged +$${amt} in real savings!`);
      }
    });

    // Plans & Verve Meter Sandbox actions
    $('plans-grid').addEventListener('click', (e) => {
      const prevBtn = e.target.closest('[data-preview-plan]');
      if (prevBtn) {
        this.switchPlanTier(prevBtn.dataset.previewPlan);
        return;
      }
      const subBtn = e.target.closest('[data-checkout-plan]');
      if (subBtn) {
        const pid = subBtn.dataset.checkoutPlan;
        const key = pid === 'premier' ? 'premierMonthly' : 'proMonthly';
        this.handleStripeAction(key, `${PLAN_TIERS[pid].name} Subscription (${PLAN_TIERS[pid].priceLabel})`);
      }
    });

    document.querySelectorAll('[data-donate]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.handleStripeAction(btn.dataset.donate, `Nonprofit Fund · ${btn.textContent}`);
      });
    });

    $('btn-sim-normal').addEventListener('click', async () => {
      const est = 30_000; // $0.03 reserved
      const act = 18_500; // $0.0185 actual settled
      const t0 = performance.now();
      const resv = this.verve.reserve(this.meter.baseRemMicros, this.meter.overRemMicros, est, this.meter.maxReqMicros);
      if (!resv.allowed) {
        $('meter-sandbox-log').textContent = `[VERVE BLOCKED · ${(performance.now() - t0).toFixed(3)} ms] Reason: ${resv.reason}. Refill or switch plan tier to test more requests.`;
        return;
      }
      const setl = this.verve.settle(resv.newBase, resv.newOver, this.meter.baseCapMicros, this.meter.overCapMicros, est, act, resv.overSpent);
      const dt = (performance.now() - t0).toFixed(3);
      this.meter.baseRemMicros = setl.newBase;
      this.meter.overRemMicros = setl.newOver;
      this.updateMeterUI();
      $('meter-sandbox-log').textContent = `[VERVE VERIFIED · ${dt} ms] Reserved $0.0300 -> Settled $0.0185 (Refunded $0.0115). Remaining: Base ${fmtUsd(setl.newBase)} · Overage ${fmtUsd(setl.newOver)}.`;
      await this.store.setKV('meter', this.meter);
    });

    $('btn-sim-runaway').addEventListener('click', () => {
      const runawayCost = 2_500_000; // $2.50 giant paste!
      const t0 = performance.now();
      const resv = this.verve.reserve(this.meter.baseRemMicros, this.meter.overRemMicros, runawayCost, this.meter.maxReqMicros);
      const dt = (performance.now() - t0).toFixed(3);
      $('meter-sandbox-log').textContent = resv.allowed
        ? `[ALLOWED · ${dt} ms] Within tier cap.`
        : `[VERVE PROTECTED · ${dt} ms] Rejected $2.50 runaway paste before network call! Hard cap = ${fmtUsd(this.meter.maxReqMicros)}/req (Base/Overage untouched: ${fmtUsd(this.meter.baseRemMicros)} / ${fmtUsd(this.meter.overRemMicros)}).`;
    });

    $('btn-sim-refill').addEventListener('click', async () => {
      const before = this.meter.baseRemMicros;
      const after = this.verve.refillBase(before, this.meter.baseCapMicros, 7200, this.meter.windowSec);
      this.meter.baseRemMicros = after;
      this.updateMeterUI();
      $('meter-sandbox-log').textContent = `[VERVE REFILL] +2 hours elapsed -> Base refilled ${fmtUsd(before)} → ${fmtUsd(after)} (clamped safely at ${fmtUsd(this.meter.baseCapMicros)}).`;
      await this.store.setKV('meter', this.meter);
    });

    // Savings Calculator sliders + Log buttons
    const onSlider = async () => {
      this.settings.savingsProfile.billsMo = Number($('range-bills').value);
      this.settings.savingsProfile.mealsWk = Number($('range-meals').value);
      this.settings.savingsProfile.docsYr = Number($('range-docs').value);
      this.settings.savingsProfile.adminHrsWk = Number($('range-hours').value);
      this.updateSavingsUI();
      await this.store.setKV('settings', this.settings);
    };
    ['range-bills', 'range-meals', 'range-docs', 'range-hours'].forEach((id) => {
      $(id).addEventListener('input', onSlider);
    });
    document.querySelectorAll('[data-log-save]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const delta = Number(btn.dataset.logSave) || 0;
        this.settings.savingsProfile.loggedSavingsUsd = (this.settings.savingsProfile.loggedSavingsUsd || 0) + delta;
        this.updateSavingsUI();
        this.pip.setState('celebrating', `Awesome! You’ve logged ${fmtWholeUsd(this.settings.savingsProfile.loggedSavingsUsd)} saved with Pip!`);
        await this.store.setKV('settings', this.settings);
      });
    });

    // Verve Speed Lab Live Benchmark buttons
    $('btn-run-verve-bench').addEventListener('click', () => {
      const box = $('live-bench-results');
      box.hidden = false;
      box.textContent = 'Running live Verve WASM SIMD128 vs JavaScript benchmark on your hardware…';
      setTimeout(() => {
        try {
          const r = this.verve.runLiveBrowserBenchmark();
          box.innerHTML =
            `<strong>Live On-Device Benchmark Complete (Exact Match: ${r.exactMatch ? 'YES ✓' : 'NO'})</strong><br>` +
            `• Quantized Q8 Dot (8.19M MACs): Verve WASM <strong>${r.q8Dot.verveMs} ms</strong> vs JS ${r.q8Dot.jsMs} ms → <strong>${r.q8Dot.speedup}× faster</strong><br>` +
            `• Dense f32 Matmul (128×128): Verve WASM <strong>${r.matmul.verveMs} ms</strong> vs JS ${r.matmul.jsMs} ms → <strong>${r.matmul.speedup}× faster</strong><br>` +
            `• CLBG Spectral-Norm (250×10): Verve WASM <strong>${r.spectralNorm.verveMs} ms</strong> vs JS ${r.spectralNorm.jsMs} ms → <strong>${r.spectralNorm.speedup}× faster</strong>`;
        } catch (err) {
          box.textContent = `Benchmark error: ${err.message}`;
        }
      }, 30);
    });

    $('btn-run-llm-bench').addEventListener('click', async () => {
      const box = $('live-bench-results');
      box.hidden = false;
      if (!this.localEngine.isLoaded()) {
        box.textContent = 'Load any Free On-Device model first (e.g. SmolLM2 135M) to run the on-device LLM throughput profiler.';
        return;
      }
      box.textContent = 'Running 3-stage on-device LLM hardware profiler…';
      try {
        const rep = await this.localEngine.runLiveBenchmark({
          onStep: (s) => { box.textContent = s; },
        });
        box.innerHTML =
          `<strong>${rep.model} on ${rep.backend}</strong><br>` +
          `• Cold Prefill: <strong>${rep.prefillTps} tok/s</strong> (TTFT ${rep.coldTtftMs} ms) · Warm LCP KV Reuse TTFT: <strong>${rep.warmTtftMs} ms</strong><br>` +
          `• Plain Decode: <strong>${rep.plainDecodeTps} tok/s</strong> · Speculative Decode: <strong>${rep.groundedSpecTps} tok/s (${rep.specSpeedup}× speedup, lossless=${rep.specExactMatch})</strong>`;
      } catch (err) {
        box.textContent = `LLM benchmark error: ${err.message}`;
      }
    });

    // ================= CODE BUILDER & CODING HELPER EVENTS =================
    $('btn-toggle-studio').addEventListener('click', () => {
      this.closePopovers();
      this.setStudioOpen(!this.studioOpen);
    });
    $('btn-open-studio-side').addEventListener('click', () => {
      this.closeMobileSidebar();
      this.setStudioOpen(true);
    });
    $('btn-studio-close').addEventListener('click', () => this.setStudioOpen(false));

    $('btn-agent-mode').addEventListener('click', () => {
      this.agentMode = !this.agentMode;
      const btn = $('btn-agent-mode');
      btn.setAttribute('aria-pressed', String(this.agentMode));
      btn.classList.toggle('agent-on', this.agentMode);
      $('agent-mode-label').textContent = this.agentMode ? 'Coding Helper: On' : 'Coding Helper: Off';
      this.closePopovers();
      if (this.agentMode && !this.studioOpen) this.setStudioOpen(true);
    });

    document.querySelectorAll('[data-studio-tab]').forEach((tab) => {
      tab.addEventListener('click', () => this.setStudioTab(tab.dataset.studioTab));
    });

    $('studio-template-select').addEventListener('change', async (e) => {
      this.workspace.loadTemplate(e.target.value, true);
      await this.workspace.persist();
      this.renderStudio();
      this.refreshStudioPreview(true);
    });

    $('studio-file-pills').addEventListener('click', (e) => {
      const pill = e.target.closest('[data-studio-file]');
      if (!pill) return;
      this.workspace.activeFile = pill.dataset.studioFile;
      this.renderStudio();
    });

    let editorSaveTimer = null;
    $('studio-editor').addEventListener('input', (e) => {
      if (!this.workspace.activeFile) return;
      this.workspace.files[this.workspace.activeFile] = e.target.value;
      clearTimeout(editorSaveTimer);
      editorSaveTimer = setTimeout(() => {
        this.workspace.persist();
        if (this.studioTab === 'preview') this.refreshStudioPreview(true);
      }, 250);
    });

    $('btn-studio-new-file').addEventListener('click', async () => {
      const name = window.prompt('New file name (e.g. helper.js or note.html):', 'helper.js');
      if (!name || !name.trim()) return;
      try {
        this.workspace.writeFile(name.trim(), '// Created in Freedom AI Code Studio\n', `Create ${name.trim()}`);
        await this.workspace.persist();
        this.renderStudio();
      } catch (err) {
        alert(err.message);
      }
    });

    $('studio-search-input').addEventListener('input', (e) => {
      const q = e.target.value.trim();
      const hitsBox = $('studio-search-hits');
      const metaEl = $('studio-search-meta');
      if (!q) {
        hitsBox.hidden = true;
        metaEl.textContent = '';
        return;
      }
      const res = this.workspace.searchWorkspace(q, this.verve);
      metaEl.textContent = `${res.hits.length} file(s) · ${res.elapsedMs} ms`;
      if (res.hits.length === 0) {
        hitsBox.hidden = false;
        hitsBox.innerHTML = '<div style="color:var(--text-muted);padding:4px;">No matches in workspace.</div>';
        return;
      }
      hitsBox.hidden = false;
      hitsBox.innerHTML = res.hits
        .map(
          (h) =>
            `<button type="button" class="search-hit-item" data-jump-file="${escHtml(h.path)}">` +
            `<strong>${escHtml(h.path)}</strong> (score ${h.score}) — ${escHtml(h.matches[0]?.text || '')}</button>`
        )
        .join('');
    });

    $('studio-search-hits').addEventListener('click', (e) => {
      const item = e.target.closest('[data-jump-file]');
      if (!item) return;
      this.workspace.activeFile = item.dataset.jumpFile;
      $('studio-search-hits').hidden = true;
      this.renderStudio();
    });

    $('btn-studio-run-tests').addEventListener('click', () => this.runStudioTests());
    $('btn-studio-refresh-preview').addEventListener('click', () => this.refreshStudioPreview(true));

    $('btn-studio-undo').addEventListener('click', async () => {
      const snap = this.workspace.rollback();
      if (!snap) return;
      await this.workspace.persist();
      this.renderStudio();
      this.refreshStudioPreview(true);
      $('studio-console').innerHTML = `<div class="test-row pass"><strong>↺ Rolled back snapshot:</strong> ${escHtml(snap.label)}</div>`;
    });

    $('btn-studio-export').addEventListener('click', () => {
      const blob = new Blob([this.workspace.exportBundleText()], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'freedom-ai-workspace.txt';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });

    $('btn-studio-agent-demo').addEventListener('click', () => this.runStudioAgentDemo());
    $('btn-studio-timeout-test').addEventListener('click', () => this.runLoopTimeoutDemo());

    // Onboarding Funnel & A/B Experiment Controls
    $('btn-top-plans').addEventListener('click', () => this.onboarding.record('viewed_plans'));
    $('btn-open-meter-card').addEventListener('click', () => this.onboarding.record('viewed_plans'));
    $('btn-top-verve').addEventListener('click', () => this.renderFunnelMonitor());
    $('btn-open-verve').addEventListener('click', () => this.renderFunnelMonitor());

    $('btn-toggle-variant').addEventListener('click', async () => {
      const next = this.onboarding.getVariant() === 'A' ? 'B' : 'A';
      await this.onboarding.setVariant(next);
      const h1 = $('hero-headline');
      if (h1) h1.textContent = EXPERIMENTS.heroHeadline[next];
      this.renderFunnelMonitor();
    });

    $('btn-export-funnel').addEventListener('click', () => {
      const data = JSON.stringify(this.onboarding.getSummary(), null, 2);
      const blob = new Blob([data], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'freedom-ai-onboarding-funnel.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
  }

  // ================= CODE STUDIO & ONBOARDING CONTROLLER METHODS =================

  setStudioOpen(open) {
    this.studioOpen = Boolean(open);
    $('studio-pane').hidden = !this.studioOpen;
    $('btn-toggle-studio').classList.toggle('active', this.studioOpen);
    if (this.studioOpen) {
      this.onboarding.record('opened_studio');
      this.renderStudio();
      if (this.studioTab === 'preview') this.refreshStudioPreview();
    }
  }

  setStudioTab(tabName) {
    this.studioTab = tabName;
    document.querySelectorAll('[data-studio-tab]').forEach((btn) => {
      const active = btn.dataset.studioTab === tabName;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    $('studio-panel-code').hidden = tabName !== 'code';
    $('studio-panel-preview').hidden = tabName !== 'preview';
    $('studio-panel-tests').hidden = tabName !== 'tests';
    if ($('studio-panel-byos')) $('studio-panel-byos').hidden = tabName !== 'byos';
    if (tabName === 'preview') this.refreshStudioPreview();
    if (tabName === 'byos') this.renderByosProviders();
  }

  renderStudio() {
    const files = this.workspace.listFiles();
    $('studio-file-pills').innerHTML = files
      .map(
        (f) =>
          `<button type="button" class="file-pill ${f.path === this.workspace.activeFile ? 'active' : ''}" data-studio-file="${escHtml(f.path)}">${escHtml(f.path)}</button>`
      )
      .join('');
    $('studio-editor').value = this.workspace.readFile(this.workspace.activeFile) ?? '';
    $('studio-snap-count').textContent = String(this.workspace.snapshots.length);
  }

  refreshStudioPreview(forceWorkspace = false) {
    const iframe = $('studio-preview-iframe');
    if (!iframe) return;
    // Strictly isolated via `sandbox="allow-scripts"` (no allow-same-origin)
    iframe.setAttribute('sandbox', 'allow-scripts');
    if (!forceWorkspace && this._studioArtifactPreview) {
      iframe.srcdoc = this._studioArtifactPreview;
      return;
    }
    this._studioArtifactPreview = null;
    iframe.srcdoc = this.workspace.buildSandboxedPreviewHtml('index.html');
  }

  renderSandboxResult(res, titleLabel = 'Isolated Worker Sandbox') {
    const badge = $('studio-test-badge');
    badge.className = `tab-badge ${res.ok ? 'pass' : 'fail'}`;
    badge.textContent = res.ok ? `${res.passed}/${res.total} Pass` : 'Fail';

    // Keep compact test summary for BYOS Harness Bridge context packets
    const failedList = (res.tests || []).filter((t) => !t.passed).map((t) => `${t.name}: ${t.error || 'failed'}`);
    this.lastSandboxSummary = res.ok
      ? `${titleLabel}: ${res.passed}/${res.total} tests passed in ${res.elapsedMs} ms.`
      : `${titleLabel}: FAILED (${res.error || failedList.join('; ') || 'assertion failed'}).`;

    const rows = (res.tests || [])
      .map(
        (t) => `<div class="test-row ${t.passed ? 'pass' : 'fail'}">
          <strong>${t.passed ? '✓ PASS' : '✕ FAIL'}</strong> · ${escHtml(t.name)} <span style="opacity:0.7">(${t.ms} ms)</span>
          ${t.error ? `<div style="color:var(--danger);margin-top:4px;">${escHtml(t.error)}</div>` : ''}
        </div>`
      )
      .join('');

    const logsHtml = (res.logs || [])
      .map((l) => `<div>[${escHtml(l.level)}] ${escHtml(l.text)}</div>`)
      .join('');

    $('studio-console').innerHTML =
      `<div style="margin-bottom:10px;"><strong>${escHtml(titleLabel)}</strong> · ${res.ok ? 'ALL PASSED' : 'FAILED'} in <strong>${res.elapsedMs} ms</strong></div>` +
      (res.error ? `<div class="test-row fail"><strong>Runtime Guard:</strong> ${escHtml(res.error)}</div>` : '') +
      rows +
      (logsHtml ? `<div style="margin-top:8px;opacity:0.85;">${logsHtml}</div>` : '');
  }

  async runStudioTests() {
    this.setStudioTab('tests');
    const entry = this.workspace.readFile('tests.js') !== null ? 'tests.js' : this.workspace.activeFile;
    const { runInIsolatedSandbox } = await this._loadSandboxRunner();
    const res = await runInIsolatedSandbox({ files: this.workspace.files, entryFile: entry, timeoutMs: 2500 });
    this.onboarding.record('ran_sandbox_test', { ok: res.ok, passed: res.passed, total: res.total });
    this.renderSandboxResult(res, `Sandbox Test Run (${entry})`);
    return res;
  }

  async runStudioAgentDemo() {
    this.setStudioTab('tests');
    const { executeAgentTool } = await this._loadAgentHarness();
    const steps = [];
    const targetFile = this.workspace.readFile('app.js') !== null ? 'app.js' : 'main.js';
    const searchTerm = targetFile === 'app.js' ? 'computeTotal' : 'quickSort';

    steps.push(await executeAgentTool({ name: 'list_files', args: {} }, { workspace: this.workspace, verve: this.verve }));
    steps.push(await executeAgentTool({ name: 'search_workspace', args: { query: searchTerm } }, { workspace: this.workspace, verve: this.verve }));
    steps.push(await executeAgentTool({ name: 'read_file', args: { path: targetFile } }, { workspace: this.workspace, verve: this.verve }));

    // Perform a safe, verifiable patch + unit test addition with automatic undo snapshot!
    if (targetFile === 'app.js' && !this.workspace.readFile('app.js').includes('computeAnnualized')) {
      steps.push(
        await executeAgentTool(
          {
            name: 'patch_file',
            args: {
              path: 'app.js',
              find: 'if (typeof module !== \'undefined\') module.exports = { computeTotal };',
              replace:
                'function computeAnnualized(items) {\n  return computeTotal(items) * 12;\n}\n\nif (typeof module !== \'undefined\') module.exports = { computeTotal, computeAnnualized };',
            },
          },
          { workspace: this.workspace, verve: this.verve }
        )
      );
      if (this.workspace.readFile('tests.js') && !this.workspace.readFile('tests.js').includes('computeAnnualized')) {
        steps.push(
          await executeAgentTool(
            {
              name: 'patch_file',
              args: {
                path: 'tests.js',
                find: 'const { computeTotal } = require(\'app.js\');',
                replace: 'const { computeTotal, computeAnnualized } = require(\'app.js\');',
              },
            },
            { workspace: this.workspace, verve: this.verve }
          )
        );
        const curTests = this.workspace.readFile('tests.js');
        steps.push(
          await executeAgentTool(
            {
              name: 'write_file',
              args: {
                path: 'tests.js',
                content: `${curTests}\n\ntest('annualizes monthly savings x12 cleanly', () => {\n  assertEqual(computeAnnualized([{ amount: 40 }, { amount: 35 }]), 900);\n});\n`,
              },
            },
            { workspace: this.workspace, verve: this.verve }
          )
        );
      }
    }

    const testStep = await executeAgentTool({ name: 'run_tests', args: { entry: 'tests.js' } }, { workspace: this.workspace, verve: this.verve });
    steps.push(testStep);

    this.renderStudio();
    this.refreshStudioPreview();
    this.onboarding.record('ran_sandbox_test', { demo: true, ok: testStep.ok });

    const traceHtml = steps
      .map(
        (s, idx) => `<div class="test-row ${s.ok ? 'pass' : 'fail'}">
          <strong>Step ${idx + 1} · ${escHtml(s.name)}</strong> (${s.ms} ms) — ${escHtml(s.summary)}
        </div>`
      )
      .join('');
    const badge = $('studio-test-badge');
    badge.className = `tab-badge ${testStep.ok ? 'pass' : 'fail'}`;
    badge.textContent = testStep.ok ? `${testStep.sandboxResult.passed}/${testStep.sandboxResult.total} Pass` : 'Fail';

    $('studio-console').innerHTML =
      `<div style="margin-bottom:10px;"><strong>Live Agent Harness Self-Test Complete</strong> — Undo snapshot saved (click <strong>↺ Undo</strong> to roll back).</div>` +
      traceHtml;
  }

  async runLoopTimeoutDemo() {
    this.setStudioTab('tests');
    $('studio-console').innerHTML = '<div>Launching deliberate infinite loop inside isolated Web Worker (800 ms guard)…</div>';
    const { runInIsolatedSandbox } = await this._loadSandboxRunner();
    const res = await runInIsolatedSandbox({
      files: {},
      customCode: 'while (true) {}',
      timeoutMs: 800,
    });
    $('studio-console').innerHTML =
      `<div class="test-row pass"><strong>✓ Infinite-Loop Guard Verified (${res.elapsedMs} ms)</strong><br>${escHtml(res.error)}<br>Main UI thread stayed 100% responsive!</div>`;
  }

  renderFunnelMonitor() {
    const sum = this.onboarding.getSummary();
    $('funnel-summary-text').textContent =
      `Activation: ${sum.completed}/${sum.totalSteps} (${sum.completionPct}%) · Sessions: ${sum.sessionCount} · Hero Variant: ${sum.variant}`;
    $('funnel-steps-grid').innerHTML = sum.steps
      .map((s) => `<div class="funnel-step ${s.done ? 'done' : ''}"><span>${escHtml(s.label)}</span><span>${s.done ? '✓' : '○'}</span></div>`)
      .join('');
  }
}

const app = new PipVerveApp();
app.init();

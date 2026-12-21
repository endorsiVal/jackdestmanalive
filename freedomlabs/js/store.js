/**
 * FreedomLabs — Isolated Local-First Persistence Layer & Non-Destructive FreedomAI Interop.
 *
 * Storage Architecture:
 * - Primary: IndexedDB `FreedomLabsDB_v1` with stores `kv`, `conversations`, `scans`.
 * - Fallback 1: Isolated `localStorage` keys prefixed `freedomlabs_v1_*`.
 * - Fallback 2: In-memory Map (for headless Node.js unit tests or restricted browser contexts).
 * - Multi-tab sync: `BroadcastChannel('freedomlabs_sync_v1')` (never posts to FreedomAI's channel).
 *
 * FreedomAI Interop (Same-Origin Read-Only):
 * - Safely inspects `PipVerveChatDB_v1` (`kv['settings']`) and `localStorage['pip_kv_settings']`
 *   WITHOUT ever creating, upgrading, or mutating FreedomAI's database or keys.
 */

export const FREEDOMLABS_DB_NAME = 'FreedomLabsDB_v1';

const DB_VERSION = 1;
const STORE_KV = 'kv';
const STORE_CONVERSATIONS = 'conversations';
const STORE_SCANS = 'scans';
const SYNC_CHANNEL_NAME = 'freedomlabs_sync_v1';

const LS_PREFIX = 'freedomlabs_v1_';
const LS_CONVERSATIONS_KEY = `${LS_PREFIX}conversations`;
const LS_SCANS_KEY = `${LS_PREFIX}scans`;

const FREEDOMAI_DB_NAME = 'PipVerveChatDB_v1';
const FREEDOMAI_LS_SETTINGS_KEY = 'pip_kv_settings';

const KNOWN_PROVIDER_KEY_IDS = Object.freeze([
  'openrouter',
  'openai',
  'gemini',
  'anthropic',
  'groq',
  'cerebras',
  'github',
  'mistral',
  'xai',
  'deepseek',
  'huggingface',
]);

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function sanitizeHttpUrlOrEmpty(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  try {
    const parsed = new URL(s);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href.replace(/\/+$/, '');
    }
  } catch {
    return '';
  }
  return '';
}

function generateId(prefix = 'fl') {
  if (globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function') {
    return `${prefix}_${globalThis.crypto.randomUUID()}`;
  }
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

function deepCloneSafe(value) {
  if (typeof structuredClone === 'function') {
    try {
      return structuredClone(value);
    } catch {
      // Fallback to JSON clone below if value holds non-cloneable references
    }
  }
  return JSON.parse(JSON.stringify(value));
}

function getSafeLocalStorage() {
  try {
    if (typeof globalThis.localStorage !== 'undefined' && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Returns the canonical FreedomLabs UserSettings object (schemaVersion: 1).
 */
export function createDefaultSettings() {
  return {
    schemaVersion: 1,
    theme: 'light',
    selectedModelId: 'fl-truth-engine',
    systemMode: 'truth-seeker',
    customSystemPrompt: '',
    autoAuditEnabled: true,
    autoChallengeRefusal: false,
    webGroundingEnabled: true,
    freedomAiInteropDismissed: false,
    freedomAiAutoSyncedAt: null,
    apiKeys: {
      openrouter: '',
      openai: '',
      gemini: '',
      anthropic: '',
      groq: '',
      cerebras: '',
      github: '',
      mistral: '',
      xai: '',
      deepseek: '',
      huggingface: '',
    },
    customProvider: {
      label: '',
      baseUrl: '',
      apiKey: '',
      modelId: '',
    },
    workerProxy: {
      baseUrl: '',
      subscriberToken: '',
    },
    googleOAuth: {
      clientId: '',
      accessToken: '',
      expiresAt: 0,
    },
    license: {
      tier: 'free',
      key: '',
      billingCycle: 'monthly',
    },
  };
}

function mergeSettings(baseSettings, patch) {
  const base = createDefaultSettings();
  const apply = (target, src) => {
    if (!src || typeof src !== 'object') return;
    for (const [k, v] of Object.entries(src)) {
      if (FORBIDDEN_KEYS.has(k) || v === undefined) continue;
      if (k === 'apiKeys' && v && typeof v === 'object') {
        for (const p of KNOWN_PROVIDER_KEY_IDS) {
          if (typeof v[p] === 'string') {
            target.apiKeys[p] = v[p].trim();
          }
        }
      } else if (k === 'customProvider' && v && typeof v === 'object') {
        target.customProvider = {
          label: typeof v.label === 'string' ? v.label.trim() : target.customProvider.label,
          baseUrl: typeof v.baseUrl === 'string' ? v.baseUrl.trim() : target.customProvider.baseUrl,
          apiKey: typeof v.apiKey === 'string' ? v.apiKey.trim() : target.customProvider.apiKey,
          modelId: typeof v.modelId === 'string' ? v.modelId.trim() : target.customProvider.modelId,
        };
      } else if (k === 'workerProxy' && v && typeof v === 'object') {
        target.workerProxy = {
          baseUrl: typeof v.baseUrl === 'string' ? v.baseUrl.trim() : target.workerProxy.baseUrl,
          subscriberToken:
            typeof v.subscriberToken === 'string'
              ? v.subscriberToken.trim()
              : target.workerProxy.subscriberToken,
        };
      } else if (k === 'googleOAuth' && v && typeof v === 'object') {
        target.googleOAuth = {
          clientId: typeof v.clientId === 'string' ? v.clientId.trim() : target.googleOAuth.clientId,
          accessToken:
            typeof v.accessToken === 'string'
              ? v.accessToken.trim()
              : target.googleOAuth.accessToken,
          expiresAt:
            Number.isFinite(Number(v.expiresAt)) && Number(v.expiresAt) >= 0
              ? Number(v.expiresAt)
              : target.googleOAuth.expiresAt,
        };
      } else if (k === 'license' && v && typeof v === 'object') {
        const validTiers = new Set(['free', 'pro', 'team', 'enterprise']);
        const validCycles = new Set(['monthly', 'annual']);
        target.license = {
          tier: validTiers.has(v.tier) ? v.tier : target.license.tier,
          key: typeof v.key === 'string' ? v.key.trim() : target.license.key,
          billingCycle: validCycles.has(v.billingCycle)
            ? v.billingCycle
            : target.license.billingCycle,
        };
      } else if (k in target) {
        target[k] = v;
      }
    }
  };

  apply(base, baseSettings);
  apply(base, patch);
  base.schemaVersion = 1;
  return base;
}

function extractSanitizedFreedomAiPayload(rawSettings) {
  const apiKeys = {};
  const providers = [];
  if (rawSettings && typeof rawSettings === 'object') {
    const srcKeys = rawSettings.apiKeys && typeof rawSettings.apiKeys === 'object' ? rawSettings.apiKeys : {};
    for (const providerId of KNOWN_PROVIDER_KEY_IDS) {
      const val = typeof srcKeys[providerId] === 'string' ? srcKeys[providerId].trim() : '';
      if (val) {
        apiKeys[providerId] = val;
        providers.push(providerId);
      }
    }
  }

  let customProvider = null;
  const rawCustom =
    rawSettings && rawSettings.customProvider && typeof rawSettings.customProvider === 'object'
      ? rawSettings.customProvider
      : null;
  if (rawCustom) {
    const cleanUrl = sanitizeHttpUrlOrEmpty(rawCustom.baseUrl);
    if (cleanUrl) {
      customProvider = {
        label: typeof rawCustom.label === 'string' ? rawCustom.label.trim() : 'FreedomAI Custom Endpoint',
        baseUrl: cleanUrl,
        apiKey: typeof rawCustom.apiKey === 'string' ? rawCustom.apiKey.trim() : '',
        modelId: typeof rawCustom.modelId === 'string' ? rawCustom.modelId.trim() : '',
      };
      providers.push('custom');
    }
  }

  const syncedFreeModels = Array.isArray(rawSettings?.syncedFreeModels)
    ? rawSettings.syncedFreeModels.slice(0, 64)
    : [];

  return { apiKeys, customProvider, providers, syncedFreeModels };
}

async function readFreedomAiFromIndexedDB() {
  if (typeof globalThis.indexedDB === 'undefined' || !globalThis.indexedDB) {
    return null;
  }

  const idb = globalThis.indexedDB;

  // Step 1: When indexedDB.databases() is supported (Chrome/Edge/Safari/modern Firefox),
  // verify PipVerveChatDB_v1 already exists so we NEVER create an empty DB.
  if (typeof idb.databases === 'function') {
    try {
      const dbs = await idb.databases();
      const exists = Array.isArray(dbs) && dbs.some((d) => d && d.name === FREEDOMAI_DB_NAME);
      if (!exists) return null;
    } catch {
      // Fall through to abort-on-upgrade probe below
    }
  }

  // Step 2: Open without version; if onupgradeneeded fires, the DB did not exist —
  // immediately abort the transaction so zero database is created!
  return new Promise((resolve) => {
    let abortedUpgrade = false;
    let settled = false;
    const finish = (val) => {
      if (!settled) {
        settled = true;
        resolve(val);
      }
    };

    try {
      const req = idb.open(FREEDOMAI_DB_NAME);
      req.onupgradeneeded = () => {
        abortedUpgrade = true;
        try {
          req.transaction?.abort();
        } catch {
          // Ignore abort errors
        }
      };
      req.onerror = () => finish(null);
      req.onblocked = () => finish(null);
      req.onsuccess = () => {
        const db = req.result;
        if (abortedUpgrade || !db) {
          try {
            db?.close();
          } catch {}
          finish(null);
          return;
        }
        try {
          if (!db.objectStoreNames.contains('kv')) {
            db.close();
            finish(null);
            return;
          }
          const tx = db.transaction('kv', 'readonly');
          const getReq = tx.objectStore('kv').get('settings');
          getReq.onsuccess = () => {
            const val = getReq.result ? getReq.result.value : null;
            try {
              db.close();
            } catch {}
            finish(val);
          };
          getReq.onerror = () => {
            try {
              db.close();
            } catch {}
            finish(null);
          };
          tx.onabort = () => {
            try {
              db.close();
            } catch {}
            finish(null);
          };
        } catch {
          try {
            db.close();
          } catch {}
          finish(null);
        }
      };
    } catch {
      finish(null);
    }
  });
}

function readFreedomAiFromLocalStorage() {
  const ls = getSafeLocalStorage();
  if (!ls) return null;
  try {
    const raw = ls.getItem(FREEDOMAI_LS_SETTINGS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * Strictly read-only probe for same-origin FreedomAI credentials (`PipVerveChatDB_v1`
 * `kv['settings']` and `localStorage['pip_kv_settings']`).
 * Never creates, upgrades, or mutates FreedomAI storage.
 */
export async function probeFreedomAiCredentials() {
  const lsSettings = readFreedomAiFromLocalStorage();
  const idbSettings = await readFreedomAiFromIndexedDB();

  const idbData = extractSanitizedFreedomAiPayload(idbSettings);
  const lsData = extractSanitizedFreedomAiPayload(lsSettings);

  const mergedKeys = { ...lsData.apiKeys, ...idbData.apiKeys };
  const mergedCustom = idbData.customProvider || lsData.customProvider || null;
  const mergedFreeModels =
    idbData.syncedFreeModels.length > 0 ? idbData.syncedFreeModels : lsData.syncedFreeModels;

  const providerSet = new Set(Object.keys(mergedKeys));
  if (mergedCustom) providerSet.add('custom');
  const providers = Array.from(providerSet);

  let source = 'none';
  if (idbData.providers.length > 0) {
    source = 'indexeddb';
  } else if (lsData.providers.length > 0) {
    source = 'localstorage';
  }

  return {
    detected: providers.length > 0,
    source,
    providers,
    keyCount: providers.length,
    apiKeys: mergedKeys,
    customProvider: mergedCustom,
    syncedFreeModels: mergedFreeModels,
  };
}

/** Spec/brief alias for `probeFreedomAiCredentials`. */
export const detectFreedomAICredentials = probeFreedomAiCredentials;

/**
 * Standalone helper to import read-only FreedomAI credentials into a FreedomLabsStore instance.
 */
export async function importFreedomAICredentials(store = null, options = {}) {
  if (store && typeof store.importFreedomAiKeys === 'function') {
    return store.importFreedomAiKeys(options);
  }
  const tmpStore = new FreedomLabsStore();
  await tmpStore.init();
  return tmpStore.importFreedomAiKeys(options);
}

/**
 * Isolated FreedomLabs Local-First Store (`FreedomLabsDB_v1`).
 */
export class FreedomLabsStore {
  constructor() {
    this.db = null;
    this.initialized = false;
    this.useFallback = false;
    this._memoryKv = new Map();
    this._memoryConversations = new Map();
    this._memoryScans = new Map();
    this._syncListeners = new Set();
    this.channel =
      typeof globalThis.BroadcastChannel !== 'undefined'
        ? new globalThis.BroadcastChannel(SYNC_CHANNEL_NAME)
        : null;

    if (this.channel) {
      if (typeof this.channel.unref === 'function') {
        this.channel.unref();
      }
      this.channel.onmessage = (event) => {
        for (const cb of this._syncListeners) {
          try {
            cb(event.data);
          } catch {
            // Isolate listener errors
          }
        }
      };
    }
  }

  close() {
    try {
      this.channel?.close?.();
    } catch {}
    try {
      this.db?.close?.();
    } catch {}
    this._syncListeners.clear();
  }

  async init() {
    if (this.initialized) return this;
    if (typeof globalThis.indexedDB === 'undefined' || !globalThis.indexedDB) {
      this.useFallback = true;
      this.initialized = true;
      return this;
    }

    try {
      this.db = await new Promise((resolve, reject) => {
        const req = globalThis.indexedDB.open(FREEDOMLABS_DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE_KV)) {
            db.createObjectStore(STORE_KV, { keyPath: 'key' });
          }
          if (!db.objectStoreNames.contains(STORE_CONVERSATIONS)) {
            const convStore = db.createObjectStore(STORE_CONVERSATIONS, { keyPath: 'id' });
            convStore.createIndex('updatedAt', 'updatedAt', { unique: false });
          }
          if (!db.objectStoreNames.contains(STORE_SCANS)) {
            const scanStore = db.createObjectStore(STORE_SCANS, { keyPath: 'id' });
            scanStore.createIndex('createdAt', 'createdAt', { unique: false });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
      });
      this.useFallback = false;
    } catch {
      this.db = null;
      this.useFallback = true;
    }

    this.initialized = true;
    return this;
  }

  async _ensureInit() {
    if (!this.initialized) {
      await this.init();
    }
  }

  notifySync(type, detail = null) {
    try {
      if (this.channel) {
        this.channel.postMessage({ type, detail, ts: Date.now() });
      }
    } catch {
      // BroadcastChannel may be closed
    }
  }

  onSync(callback) {
    if (typeof callback !== 'function') return () => {};
    this._syncListeners.add(callback);
    return () => {
      this._syncListeners.delete(callback);
    };
  }

  async _getKV(key, fallbackVal = null) {
    await this._ensureInit();
    if (this.useFallback || !this.db) {
      const ls = getSafeLocalStorage();
      if (ls) {
        try {
          const raw = ls.getItem(`${LS_PREFIX}kv_${key}`);
          if (raw !== null) return JSON.parse(raw);
        } catch {
          // Fall through to memory
        }
      }
      return this._memoryKv.has(key) ? deepCloneSafe(this._memoryKv.get(key)) : fallbackVal;
    }

    return new Promise((resolve) => {
      try {
        const tx = this.db.transaction(STORE_KV, 'readonly');
        const req = tx.objectStore(STORE_KV).get(key);
        req.onsuccess = () => resolve(req.result ? req.result.value : fallbackVal);
        req.onerror = () => resolve(fallbackVal);
      } catch {
        resolve(fallbackVal);
      }
    });
  }

  async _setKV(key, value) {
    await this._ensureInit();
    const cloned = deepCloneSafe(value);
    if (this.useFallback || !this.db) {
      this._memoryKv.set(key, cloned);
      const ls = getSafeLocalStorage();
      if (ls) {
        try {
          ls.setItem(`${LS_PREFIX}kv_${key}`, JSON.stringify(cloned));
        } catch {
          // Quota exceeded or disabled storage; memory retains copy
        }
      }
      this.notifySync(key);
      return;
    }

    await new Promise((resolve, reject) => {
      const tx = this.db.transaction(STORE_KV, 'readwrite');
      tx.objectStore(STORE_KV).put({ key, value: cloned });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('IndexedDB write failed'));
    });
    this.notifySync(key);
  }

  async getSettings() {
    const stored = await this._getKV('settings', null);
    return mergeSettings(createDefaultSettings(), stored);
  }

  async saveSettings(partialOrFull) {
    const current = await this.getSettings();
    const merged = mergeSettings(current, partialOrFull);
    await this._setKV('settings', merged);
    return merged;
  }

  async detectFreedomAICredentials() {
    return probeFreedomAiCredentials();
  }

  async importFreedomAiKeys({ overwriteExisting = false } = {}) {
    const probe = await probeFreedomAiCredentials();
    const current = await this.getSettings();

    if (!probe.detected) {
      return {
        importedCount: 0,
        providers: [],
        source: probe.source,
        settings: current,
      };
    }

    const nextApiKeys = { ...current.apiKeys };
    const importedProviders = [];

    for (const [providerId, keyVal] of Object.entries(probe.apiKeys)) {
      if (!keyVal) continue;
      if (overwriteExisting || !nextApiKeys[providerId]) {
        nextApiKeys[providerId] = keyVal;
        importedProviders.push(providerId);
      }
    }

    let nextCustom = { ...current.customProvider };
    if (probe.customProvider && (overwriteExisting || !current.customProvider.baseUrl)) {
      nextCustom = {
        label: probe.customProvider.label || 'FreedomAI Custom Endpoint',
        baseUrl: probe.customProvider.baseUrl,
        apiKey: probe.customProvider.apiKey || '',
        modelId: probe.customProvider.modelId || '',
      };
      importedProviders.push('custom');
    }

    const updated = await this.saveSettings({
      apiKeys: nextApiKeys,
      customProvider: nextCustom,
      freedomAiAutoSyncedAt: Date.now(),
    });

    return {
      importedCount: importedProviders.length,
      providers: importedProviders,
      source: probe.source,
      settings: updated,
    };
  }

  /** Alias matching coordinator brief naming. */
  async importFreedomAICredentials(options = {}) {
    return this.importFreedomAiKeys(options);
  }

  // ---- Conversations (`AskConversation`) ----

  _readFallbackList(lsKey, memMap) {
    const ls = getSafeLocalStorage();
    if (ls) {
      try {
        const raw = ls.getItem(lsKey);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) return parsed;
        }
      } catch {
        // Fallback to memory map
      }
    }
    return Array.from(memMap.values()).map((item) => deepCloneSafe(item));
  }

  _writeFallbackList(lsKey, memMap, list) {
    memMap.clear();
    for (const item of list) {
      if (item && item.id) memMap.set(item.id, deepCloneSafe(item));
    }
    const ls = getSafeLocalStorage();
    if (ls) {
      try {
        ls.setItem(lsKey, JSON.stringify(list));
      } catch {
        // Ignore storage quota errors
      }
    }
  }

  async listConversations() {
    await this._ensureInit();
    let list = [];
    if (this.useFallback || !this.db) {
      list = this._readFallbackList(LS_CONVERSATIONS_KEY, this._memoryConversations);
    } else {
      list = await new Promise((resolve) => {
        try {
          const tx = this.db.transaction(STORE_CONVERSATIONS, 'readonly');
          const req = tx.objectStore(STORE_CONVERSATIONS).getAll();
          req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
          req.onerror = () => resolve([]);
        } catch {
          resolve([]);
        }
      });
    }
    return list.sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0));
  }

  async getConversation(id) {
    if (!id) return null;
    await this._ensureInit();
    if (this.useFallback || !this.db) {
      const list = await this.listConversations();
      return list.find((c) => c.id === id) || null;
    }
    return new Promise((resolve) => {
      try {
        const tx = this.db.transaction(STORE_CONVERSATIONS, 'readonly');
        const req = tx.objectStore(STORE_CONVERSATIONS).get(id);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  async saveConversation(conv) {
    await this._ensureInit();
    const now = Date.now();
    const record = deepCloneSafe({
      id: conv?.id || generateId('conv'),
      title: String(conv?.title || 'New Inquiry').trim().slice(0, 140) || 'New Inquiry',
      createdAt: Number(conv?.createdAt) || now,
      updatedAt: now,
      turns: Array.isArray(conv?.turns) ? conv.turns : [],
    });

    if (this.useFallback || !this.db) {
      const list = await this.listConversations();
      const idx = list.findIndex((c) => c.id === record.id);
      if (idx >= 0) list[idx] = record;
      else list.unshift(record);
      this._writeFallbackList(LS_CONVERSATIONS_KEY, this._memoryConversations, list);
      this.notifySync('conversations', { id: record.id });
      return record;
    }

    await new Promise((resolve, reject) => {
      const tx = this.db.transaction(STORE_CONVERSATIONS, 'readwrite');
      tx.objectStore(STORE_CONVERSATIONS).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Failed to save conversation'));
    });
    this.notifySync('conversations', { id: record.id });
    return record;
  }

  async deleteConversation(id) {
    if (!id) return;
    await this._ensureInit();
    if (this.useFallback || !this.db) {
      const list = (await this.listConversations()).filter((c) => c.id !== id);
      this._writeFallbackList(LS_CONVERSATIONS_KEY, this._memoryConversations, list);
      this.notifySync('conversations', { deletedId: id });
      return;
    }

    await new Promise((resolve, reject) => {
      const tx = this.db.transaction(STORE_CONVERSATIONS, 'readwrite');
      tx.objectStore(STORE_CONVERSATIONS).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Failed to delete conversation'));
    });
    this.notifySync('conversations', { deletedId: id });
  }

  // ---- Scans (`ScanRecord`) ----

  async listScans() {
    await this._ensureInit();
    let list = [];
    if (this.useFallback || !this.db) {
      list = this._readFallbackList(LS_SCANS_KEY, this._memoryScans);
    } else {
      list = await new Promise((resolve) => {
        try {
          const tx = this.db.transaction(STORE_SCANS, 'readonly');
          const req = tx.objectStore(STORE_SCANS).getAll();
          req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
          req.onerror = () => resolve([]);
        } catch {
          resolve([]);
        }
      });
    }
    return list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  }

  async getScan(id) {
    if (!id) return null;
    await this._ensureInit();
    if (this.useFallback || !this.db) {
      const list = await this.listScans();
      return list.find((s) => s.id === id) || null;
    }
    return new Promise((resolve) => {
      try {
        const tx = this.db.transaction(STORE_SCANS, 'readonly');
        const req = tx.objectStore(STORE_SCANS).get(id);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  async saveScan(scan) {
    await this._ensureInit();
    const now = Date.now();
    const report = scan?.report || null;
    const rawText = String(scan?.excerpt || report?.text || '').trim();
    const record = deepCloneSafe({
      id: scan?.id || generateId('scan'),
      createdAt: Number(scan?.createdAt) || now,
      title: String(scan?.title || rawText.slice(0, 64) || 'Untitled Scan').trim().slice(0, 140),
      sourceType: scan?.sourceType || 'paste',
      excerpt: rawText.slice(0, 180),
      freedomScore:
        typeof scan?.freedomScore === 'number'
          ? scan.freedomScore
          : typeof report?.freedomScore === 'number'
            ? report.freedomScore
            : 0,
      bandId: scan?.bandId || report?.band?.id || 'mixed_framing',
      wordCount:
        typeof scan?.wordCount === 'number'
          ? scan.wordCount
          : typeof report?.wordCount === 'number'
            ? report.wordCount
            : 0,
      report,
      llmAugmentation: scan?.llmAugmentation || null,
    });

    if (this.useFallback || !this.db) {
      const list = await this.listScans();
      const idx = list.findIndex((s) => s.id === record.id);
      if (idx >= 0) list[idx] = record;
      else list.unshift(record);
      this._writeFallbackList(LS_SCANS_KEY, this._memoryScans, list);
      this.notifySync('scans', { id: record.id });
      return record;
    }

    await new Promise((resolve, reject) => {
      const tx = this.db.transaction(STORE_SCANS, 'readwrite');
      tx.objectStore(STORE_SCANS).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Failed to save scan'));
    });
    this.notifySync('scans', { id: record.id });
    return record;
  }

  async deleteScan(id) {
    if (!id) return;
    await this._ensureInit();
    if (this.useFallback || !this.db) {
      const list = (await this.listScans()).filter((s) => s.id !== id);
      this._writeFallbackList(LS_SCANS_KEY, this._memoryScans, list);
      this.notifySync('scans', { deletedId: id });
      return;
    }

    await new Promise((resolve, reject) => {
      const tx = this.db.transaction(STORE_SCANS, 'readwrite');
      tx.objectStore(STORE_SCANS).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Failed to delete scan'));
    });
    this.notifySync('scans', { deletedId: id });
  }

  async clearAllHistory() {
    await this._ensureInit();
    if (this.useFallback || !this.db) {
      this._writeFallbackList(LS_CONVERSATIONS_KEY, this._memoryConversations, []);
      this._writeFallbackList(LS_SCANS_KEY, this._memoryScans, []);
      this.notifySync('history_cleared');
      return;
    }

    await new Promise((resolve, reject) => {
      const tx = this.db.transaction([STORE_CONVERSATIONS, STORE_SCANS], 'readwrite');
      tx.objectStore(STORE_CONVERSATIONS).clear();
      tx.objectStore(STORE_SCANS).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Failed to clear history'));
    });
    this.notifySync('history_cleared');
  }

  async exportWorkspaceBackup({ includeKeys = false } = {}) {
    const [settings, conversations, scans] = await Promise.all([
      this.getSettings(),
      this.listConversations(),
      this.listScans(),
    ]);

    const exportedSettings = deepCloneSafe(settings);
    if (!includeKeys) {
      for (const k of Object.keys(exportedSettings.apiKeys)) {
        exportedSettings.apiKeys[k] = '';
      }
      exportedSettings.customProvider.apiKey = '';
      exportedSettings.workerProxy.subscriberToken = '';
      exportedSettings.googleOAuth.accessToken = '';
      exportedSettings.googleOAuth.expiresAt = 0;
    }

    return JSON.stringify(
      {
        product: 'FreedomLabs',
        schemaVersion: 1,
        exportedAt: new Date().toISOString(),
        includesSecretKeys: Boolean(includeKeys),
        settings: exportedSettings,
        conversations,
        scans,
      },
      null,
      2
    );
  }

  async importWorkspaceBackup(jsonStr) {
    const parsed = typeof jsonStr === 'string' ? JSON.parse(jsonStr) : jsonStr;
    if (!parsed || typeof parsed !== 'object') {
      throw new Error('Invalid FreedomLabs backup JSON.');
    }
    let importedConversations = 0;
    let importedScans = 0;
    if (Array.isArray(parsed.conversations)) {
      for (const c of parsed.conversations) {
        if (c && typeof c === 'object') {
          await this.saveConversation(c);
          importedConversations += 1;
        }
      }
    }
    if (Array.isArray(parsed.scans)) {
      for (const s of parsed.scans) {
        if (s && typeof s === 'object') {
          await this.saveScan(s);
          importedScans += 1;
        }
      }
    }
    return { conversations: importedConversations, scans: importedScans };
  }
}

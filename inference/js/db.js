/**
 * Local-First 0 ms Persistence Layer (IndexedDB + BroadcastChannel Multi-Tab Sync).
 * Inspired by T3 Chat's instant local-first UX: threads, messages, savings impact,
 * BYOK keys, and Verve-verified meter state load immediately offline with zero server lag.
 */

import { PLAN_TIERS } from './config.js';

const DB_NAME = 'PipVerveChatDB_v1';
const DB_VERSION = 1;
const STORE_THREADS = 'threads';
const STORE_KV = 'kv';

export class LocalChatStore {
  constructor() {
    this.db = null;
    this.useFallback = false;
    this.channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('pip_verve_sync') : null;
  }

  async init() {
    if (typeof indexedDB === 'undefined') {
      this.useFallback = true;
      return;
    }
    try {
      this.db = await new Promise((resolve, reject) => {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE_THREADS)) {
            const st = db.createObjectStore(STORE_THREADS, { keyPath: 'id' });
            st.createIndex('updatedAt', 'updatedAt', { unique: false });
          }
          if (!db.objectStoreNames.contains(STORE_KV)) {
            db.createObjectStore(STORE_KV, { keyPath: 'key' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    } catch {
      this.useFallback = true;
    }
  }

  notifySync(type) {
    try {
      if (this.channel) this.channel.postMessage({ type, ts: Date.now() });
    } catch {}
  }

  onSync(cb) {
    if (this.channel) {
      this.channel.onmessage = (e) => cb(e.data);
    }
  }

  async getAllThreads() {
    if (this.useFallback) {
      try {
        const raw = localStorage.getItem('pip_threads_v1');
        const list = raw ? JSON.parse(raw) : [];
        return list.sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.updatedAt - a.updatedAt);
      } catch {
        return [];
      }
    }
    return new Promise((resolve) => {
      const tx = this.db.transaction(STORE_THREADS, 'readonly');
      const req = tx.objectStore(STORE_THREADS).getAll();
      req.onsuccess = () => {
        const list = req.result || [];
        list.sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.updatedAt - a.updatedAt);
        resolve(list);
      };
      req.onerror = () => resolve([]);
    });
  }

  async saveThread(thread) {
    thread.updatedAt = Date.now();
    if (this.useFallback) {
      const list = await this.getAllThreads();
      const idx = list.findIndex((t) => t.id === thread.id);
      if (idx >= 0) list[idx] = thread;
      else list.unshift(thread);
      try { localStorage.setItem('pip_threads_v1', JSON.stringify(list)); } catch {}
      this.notifySync('threads');
      return thread;
    }
    await new Promise((resolve, reject) => {
      const tx = this.db.transaction(STORE_THREADS, 'readwrite');
      tx.objectStore(STORE_THREADS).put(thread);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    this.notifySync('threads');
    return thread;
  }

  async deleteThread(id) {
    if (this.useFallback) {
      const list = (await this.getAllThreads()).filter((t) => t.id !== id);
      try { localStorage.setItem('pip_threads_v1', JSON.stringify(list)); } catch {}
      this.notifySync('threads');
      return;
    }
    await new Promise((resolve, reject) => {
      const tx = this.db.transaction(STORE_THREADS, 'readwrite');
      tx.objectStore(STORE_THREADS).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    this.notifySync('threads');
  }

  async getKV(key, fallbackVal = null) {
    if (this.useFallback) {
      try {
        const raw = localStorage.getItem(`pip_kv_${key}`);
        return raw !== null ? JSON.parse(raw) : fallbackVal;
      } catch {
        return fallbackVal;
      }
    }
    return new Promise((resolve) => {
      const tx = this.db.transaction(STORE_KV, 'readonly');
      const req = tx.objectStore(STORE_KV).get(key);
      req.onsuccess = () => resolve(req.result ? req.result.value : fallbackVal);
      req.onerror = () => resolve(fallbackVal);
    });
  }

  async setKV(key, value) {
    if (this.useFallback) {
      try { localStorage.setItem(`pip_kv_${key}`, JSON.stringify(value)); } catch {}
      this.notifySync(key);
      return;
    }
    await new Promise((resolve, reject) => {
      const tx = this.db.transaction(STORE_KV, 'readwrite');
      tx.objectStore(STORE_KV).put({ key, value });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    this.notifySync(key);
  }

  static defaultSettings() {
    return {
      theme: 'light',
      textSize: 'normal',
      planId: 'free',
      selectedModelId: 'smollm2-135m-q4_0',
      preferredBackend: 'auto',
      temperature: 0.65,
      maxTokens: 512,
      enableThinking: false,
      systemPreset: 'balanced',
      customSystemPrompt: '',
      memoryEnabled: true,
      memories: [],
      dreamState: {
        enabled: false,
        scheduleHour: 2,
        lastRunAt: 0,
        totalCycles: 0,
        insights: [],
        episodes: [],
        journal: [],
      },
      savedAnswers: [],
      savedPrompts: [],
      webSearchEnabled: false,
      autoValueRoute: true,
      allowCheapSpillover: false,
      arenaMode: false,
      arenaModelA: 'cloud-gpt-5',
      arenaModelB: 'cloud-claude-sonnet-4',
      syncedFreeModels: [],
      apiKeys: {
        openrouter: '',
        groq: '',
        cerebras: '',
        github: '',
        mistral: '',
        openai: '',
        anthropic: '',
        gemini: '',
        xai: '',
        deepseek: '',
        huggingface: '',
      },
      customProvider: {
        baseUrl: '',
        apiKey: '',
        modelId: '',
      },
      savingsProfile: {
        billsMo: 85,
        mealsWk: 30,
        docsYr: 400,
        adminHrsWk: 3,
        hourlyVal: 30,
        loggedSavingsUsd: 0,
      },
    };
  }

  static defaultMeter(planId = 'free') {
    const spec = PLAN_TIERS[planId] || PLAN_TIERS.free;
    return {
      planId: spec.id,
      baseRemMicros: spec.baseCapMicros,
      overRemMicros: spec.overCapMicros,
      baseCapMicros: spec.baseCapMicros,
      overCapMicros: spec.overCapMicros,
      maxReqMicros: spec.maxReqMicros,
      windowSec: spec.windowSec,
      lastRefillMs: Date.now(),
      totalRequests: 0,
      totalSpentMicros: 0,
      totalLocalMessages: 0,
    };
  }
}

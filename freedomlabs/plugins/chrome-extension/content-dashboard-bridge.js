/**
 * FreedomLabs v2 — Same-Origin Dashboard Telemetry Sync Bridge
 * ============================================================================
 * Runs exclusively on https://jackdestmanalive.com/freedomlabs/* and local dev
 * origins (http://localhost/*, http://127.0.0.1/*).
 * Relays sanitized FreedomLabsTelemetryBundleV2 payloads from background.js
 * into dashboard-app.js via strict same-origin postMessage, localStorage, and
 * BroadcastChannel('freedomlabs_sync_v1').
 * Security invariants: ZERO untrusted innerHTML, strict same-origin target,
 * prototype-pollution stripping, API keys excluded by default.
 */
(function initFreedomLabsDashboardBridge() {
  'use strict';

  if (window.__FREEDOMLABS_DASHBOARD_BRIDGE_LOADED__) return;
  window.__FREEDOMLABS_DASHBOARD_BRIDGE_LOADED__ = true;

  const STORAGE_KEY = 'freedomlabs_v1_ext_telemetry';
  const SYNC_CHANNEL = 'freedomlabs_sync_v1';
  const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
  const SECRET_KEYS = new Set(['apiKeys', 'providerKeys', 'customProvider', 'pangramApiKey', 'googleFactCheckKey']);

  function isAllowedLocation() {
    try {
      const u = new URL(window.location.href);
      const host = u.hostname.toLowerCase();
      const pathLower = u.pathname.toLowerCase();
      const isFreedomLabsPath = pathLower === '/freedomlabs' || pathLower.startsWith('/freedomlabs/');
      if (!isFreedomLabsPath) return false;
      if (host === 'localhost' || host === '127.0.0.1') {
        return u.protocol === 'http:' || u.protocol === 'https:';
      }
      if (host === 'jackdestmanalive.com' || host === 'www.jackdestmanalive.com') {
        return u.protocol === 'https:';
      }
      return false;
    } catch (_) {
      return false;
    }
  }

  if (!isAllowedLocation()) return;

  function sanitizeHttpUrl(raw) {
    if (typeof raw !== 'string') return '';
    const trimmed = raw.trim();
    if (!trimmed) return '';
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.href;
      }
    } catch (_) {
      return '';
    }
    return '';
  }

  function cleanValue(val, depth) {
    if (depth > 8 || val === null || val === undefined) return null;
    if (typeof val === 'string') return val.slice(0, 2000);
    if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
    if (typeof val === 'boolean') return val;
    if (Array.isArray(val)) {
      return val.slice(0, 500).map((item) => cleanValue(item, depth + 1));
    }
    if (typeof val === 'object') {
      const out = Object.create(null);
      for (const [k, v] of Object.entries(val)) {
        if (FORBIDDEN_KEYS.has(k) || SECRET_KEYS.has(k)) continue;
        if ((k === 'url' || k === 'urlCanonical' || k === 'pageUrl') && typeof v === 'string') {
          out[k] = sanitizeHttpUrl(v);
        } else {
          out[k] = cleanValue(v, depth + 1);
        }
      }
      return out;
    }
    return null;
  }

  function sanitizeBundle(rawBundle) {
    if (!rawBundle || typeof rawBundle !== 'object') return null;
    const cleaned = cleanValue(rawBundle, 0);
    if (!cleaned || typeof cleaned !== 'object') return null;

    const pageScans = Array.isArray(cleaned.pageScans) ? cleaned.pageScans.slice(0, 250) : [];
    const liveStream = Array.isArray(cleaned.liveStream) ? cleaned.liveStream.slice(0, 300) : [];
    const rawDomains = cleaned.domainLedger || cleaned.domains;
    let domains = {};
    if (rawDomains && typeof rawDomains === 'object' && !Array.isArray(rawDomains)) {
      const entries = Object.entries(rawDomains).slice(0, 500);
      domains = Object.fromEntries(entries);
    } else if (Array.isArray(rawDomains)) {
      domains = Object.fromEntries(
        rawDomains
          .slice(0, 500)
          .filter((d) => d && typeof d.domain === 'string')
          .map((d) => [d.domain, d])
      );
    }

    return {
      schemaVersion: '2.0',
      exportedAt: typeof cleaned.exportedAt === 'string' ? cleaned.exportedAt : new Date().toISOString(),
      extensionVersion: typeof cleaned.extensionVersion === 'string' ? cleaned.extensionVersion : '2.0.0',
      summary: cleaned.summary && typeof cleaned.summary === 'object' ? cleaned.summary : {},
      pageScans,
      domains,
      domainLedger: domains,
      liveStream,
      dailyCounters: cleaned.dailyCounters && typeof cleaned.dailyCounters === 'object' ? cleaned.dailyCounters : {}
    };
  }

  function deliverToDashboard(rawBundle) {
    const bundle = sanitizeBundle(rawBundle);
    if (!bundle) return false;

    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(bundle));
    } catch (_) {
      // Ignore quota errors in restricted storage environments
    }

    try {
      window.postMessage(
        {
          type: 'FREEDOMLABS_EXT_TELEMETRY_SYNC',
          schemaVersion: '2.0',
          source: 'freedomlabs-chrome-extension-v2',
          bundle
        },
        window.location.origin
      );
    } catch (_) {
      return false;
    }

    try {
      if (typeof BroadcastChannel === 'function') {
        const ch = new BroadcastChannel(SYNC_CHANNEL);
        ch.postMessage({
          type: 'FREEDOMLABS_EXT_TELEMETRY_SYNC',
          schemaVersion: '2.0',
          exportedAt: bundle.exportedAt,
          pageCount: bundle.pageScans.length,
          domainCount: Object.keys(bundle.domains).length
        });
        ch.close();
      }
    } catch (_) {
      // BroadcastChannel optional
    }

    return true;
  }

  function pullPendingSync(explicit) {
    if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.sendMessage) return;
    chrome.runtime.sendMessage(
      { type: 'FL_V2_PULL_PENDING_SYNC', explicit: Boolean(explicit) },
      (resp) => {
        if (chrome.runtime.lastError || !resp || !resp.ok || !resp.bundle) return;
        deliverToDashboard(resp.bundle);
      }
    );
  }

  // Receive push deliveries from background.js
  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (!message || typeof message !== 'object') return;
      if (message.type === 'FL_V2_DELIVER_TELEMETRY' && message.bundle) {
        const ok = deliverToDashboard(message.bundle);
        sendResponse({ ok });
        return;
      }
      if (message.type === 'FL_V2_BRIDGE_PING') {
        sendResponse({ ok: true, origin: window.location.origin });
      }
    });
  }

  // Allow dashboard page (strict same-origin) to request a live telemetry pull
  window.addEventListener('message', (event) => {
    if (event.origin !== window.location.origin || event.source !== window) return;
    const data = event.data;
    if (!data || typeof data !== 'object') return;
    if (data.type === 'FREEDOMLABS_EXT_REQUEST_SYNC' || data.type === 'FREEDOMLABS_DASHBOARD_READY') {
      pullPendingSync(data.type === 'FREEDOMLABS_EXT_REQUEST_SYNC');
    }
  });

  // Auto-pull if opened via #plugins?extSync=1 or #history?extSync=1
  const href = String(window.location.href || '');
  const hasSyncFlag = href.includes('extSync=1');
  if (hasSyncFlag) {
    // Pull shortly after DOM idle so dashboard-app.js has attached its message listener
    setTimeout(() => pullPendingSync(true), 220);
    setTimeout(() => pullPendingSync(false), 1100);
  } else {
    setTimeout(() => pullPendingSync(false), 400);
  }
})();

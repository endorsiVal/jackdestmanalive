/**
 * FreedomLabs Manifest V3 Background Service Worker
 * Handles right-click context menu ("Scan Selection with FreedomLabs"),
 * action badge updates, and dashboard deep-link launches.
 */

'use strict';

const CONTEXT_MENU_ID = 'freedomlabs-scan-selection';
const DASHBOARD_BASE = 'https://jackdestmanalive.com/freedomlabs/dashboard.html';

function registerContextMenu() {
  if (!chrome.contextMenus) return;
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: CONTEXT_MENU_ID,
      title: 'Scan Selection with FreedomLabs',
      contexts: ['selection']
    });
  });
}

chrome.runtime.onInstalled.addListener(() => {
  registerContextMenu();
  if (chrome.action && chrome.action.setBadgeBackgroundColor) {
    chrome.action.setBadgeBackgroundColor({ color: '#012B24' });
  }
});

chrome.runtime.onStartup.addListener(() => {
  registerContextMenu();
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== CONTEXT_MENU_ID) return;
  const selectedText = String(info.selectionText || '').trim();
  if (!selectedText) return;

  if (tab && tab.id !== undefined) {
    chrome.tabs.sendMessage(
      tab.id,
      { type: 'FL_SCAN_SELECTION', text: selectedText, pageUrl: tab.url || '', pageTitle: tab.title || '' },
      () => {
        if (chrome.runtime.lastError) {
          // Fallback on restricted pages (chrome://, PDF viewer, etc.): open FreedomLabs Dashboard
          const url = `${DASHBOARD_BASE}#detect?text=${encodeURIComponent(selectedText.slice(0, 1500))}`;
          chrome.tabs.create({ url });
        }
      }
    );
  }
});

function badgeColorForScore(score) {
  if (score >= 85) return '#15803D';
  if (score >= 68) return '#0F766E';
  if (score >= 45) return '#B45309';
  if (score >= 25) return '#C2410C';
  return '#B91C1C';
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || typeof message !== 'object') return;

  if (message.type === 'FL_UPDATE_BADGE') {
    const score = Number(message.score);
    const tabId = sender?.tab?.id;
    if (Number.isFinite(score) && chrome.action) {
      const clamped = Math.max(0, Math.min(100, Math.round(score)));
      chrome.action.setBadgeText({ text: String(clamped), tabId });
      chrome.action.setBadgeBackgroundColor({ color: badgeColorForScore(clamped), tabId });
    }
    sendResponse({ ok: true });
    return;
  }

  if (message.type === 'FL_OPEN_DASHBOARD') {
    const hash = message.mode === 'ask'
      ? `#ask?prompt=${encodeURIComponent(String(message.prompt || '').slice(0, 1400))}`
      : `#detect?text=${encodeURIComponent(String(message.text || '').slice(0, 1500))}`;
    chrome.tabs.create({ url: `${DASHBOARD_BASE}${hash}` });
    sendResponse({ ok: true });
  }
});

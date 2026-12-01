/* global chrome */
'use strict';

const DYNAMIC_SCRIPT_ID = 'moglog-dynamic-site-tracker';
const MAX_PENDING_EVENTS = 100;
const MAX_HISTORY_EVENTS = 40;
const DEDUPE_WINDOW_MS = 24 * 60 * 60 * 1000;

const MOGLOG_WEB_ORIGINS = ['https://moglog-web.vercel.app/*'];
const tabDetections = new Map();

chrome.tabs.onRemoved.addListener((tabId) => {
  tabDetections.delete(tabId);
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.url) {
    tabDetections.delete(tabId);
  }
});

function sanitizeString(v, maxLen) {
  if (typeof v !== 'string') return '';
  return v.replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

function normalizeKey(title) {
  return sanitizeString(title, 200)
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9\u00C0-\u024F\u3040-\u30FF\uAC00-\uD7AF\u4E00-\u9FFF]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function getStorage(keys) {
  return new Promise((resolve) => chrome.storage.local.get(keys, resolve));
}

async function setStorage(obj) {
  return new Promise((resolve) => chrome.storage.local.set(obj, resolve));
}

async function updateBadge() {
  const { pendingEvents = [] } = await getStorage(['pendingEvents']);
  const count = Array.isArray(pendingEvents) ? pendingEvents.length : 0;
  try {
    await chrome.action.setBadgeText({ text: count > 0 ? String(Math.min(99, count)) : '' });
    await chrome.action.setBadgeBackgroundColor({ color: '#f0a04b' });
  } catch {
    // ignore
  }
}

/**
 * Registers content scripts STRICTLY for user-approved streaming origins.
 */
async function syncDynamicContentScripts() {
  const { approvedOrigins = [] } = await getStorage(['approvedOrigins']);
  const validOrigins = [];

  for (const origin of approvedOrigins) {
    if (typeof origin !== 'string' || !/^https?:\/\/[^/]+\/\*$/.test(origin)) continue;
    const hasPerm = await chrome.permissions.contains({ origins: [origin] });
    if (hasPerm) {
      validOrigins.push(origin);
    }
  }

  try {
    const existing = await chrome.scripting.getRegisteredContentScripts({
      ids: [DYNAMIC_SCRIPT_ID]
    });
    if (existing.length > 0) {
      await chrome.scripting.unregisterContentScripts({ ids: [DYNAMIC_SCRIPT_ID] });
    }
  } catch {
    // ignore if not registered yet
  }

  if (validOrigins.length > 0) {
    await chrome.scripting.registerContentScripts([
      {
        id: DYNAMIC_SCRIPT_ID,
        matches: validOrigins,
        js: ['lib/parser.js', 'content/tracker.js'],
        runAt: 'document_idle',
        allFrames: true,
        persistAcrossSessions: true
      }
    ]);
  }
}

async function notifyOpenMoglogTabs() {
  try {
    const tabs = await chrome.tabs.query({ url: MOGLOG_WEB_ORIGINS });
    for (const tab of tabs) {
      if (typeof tab.id === 'number') {
        chrome.tabs.sendMessage(tab.id, { type: 'MOGLOG_NOTIFY_WEB_SYNC' }).catch(() => {});
      }
    }
  } catch {
    // ignore
  }
}

async function recordWatchEvent(raw) {
  if (!raw || typeof raw !== 'object') return { ok: false, error: 'Invalid payload' };

  const title = sanitizeString(raw.title, 200);
  if (title.length < 2) return { ok: false, error: 'Title too short' };

  const season = Math.min(99, Math.max(1, Math.floor(Number(raw.season) || 1)));
  const episode = Math.min(9999, Math.max(1, Math.floor(Number(raw.episode) || 1)));
  const progressPct = Math.min(100, Math.max(0, Math.floor(Number(raw.progressPct) || 100)));
  // Store hostname ONLY — never store URLs or query parameters
  const sourceDomain = sanitizeString(raw.sourceDomain || '', 120)
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .split('/')[0];

  const now = Date.now();
  const dedupeKey = `${normalizeKey(title)}|s${season}|e${episode}`;

  const { pendingEvents = [], recentHistory = [], dedupeMap = {} } = await getStorage([
    'pendingEvents',
    'recentHistory',
    'dedupeMap'
  ]);

  if (!raw.manual && dedupeMap[dedupeKey] && now - dedupeMap[dedupeKey] < DEDUPE_WINDOW_MS) {
    return { ok: true, deduped: true };
  }

  const event = {
    id: `evt_${now}_${Math.random().toString(36).slice(2, 8)}`,
    title,
    season,
    episode,
    progressPct,
    sourceDomain,
    watchedAt: now
  };

  // Prune stale dedupe entries
  const nextDedupe = {};
  for (const [k, ts] of Object.entries(dedupeMap)) {
    if (typeof ts === 'number' && now - ts < DEDUPE_WINDOW_MS) {
      nextDedupe[k] = ts;
    }
  }
  nextDedupe[dedupeKey] = now;

  const nextPending = [
    ...pendingEvents.filter(
      (e) => !(normalizeKey(e.title) === normalizeKey(title) && e.season === season && e.episode === episode)
    ),
    event
  ].slice(-MAX_PENDING_EVENTS);

  const nextHistory = [
    { ...event, synced: false },
    ...recentHistory.filter((h) => h.id !== event.id)
  ].slice(0, MAX_HISTORY_EVENTS);

  await setStorage({
    pendingEvents: nextPending,
    recentHistory: nextHistory,
    dedupeMap: nextDedupe
  });

  await updateBadge();
  await notifyOpenMoglogTabs();
  return { ok: true, event };
}

chrome.runtime.onInstalled.addListener(() => {
  syncDynamicContentScripts().catch(() => {});
  updateBadge().catch(() => {});
});

chrome.runtime.onStartup.addListener(() => {
  syncDynamicContentScripts().catch(() => {});
  updateBadge().catch(() => {});
});

// Automatically activate tracking the instant the user clicks "Allow" in Chrome's permission prompt
// (Chrome closes the popup when showing the prompt, so background.js must complete the enable flow.)
chrome.permissions.onAdded.addListener(async (permissions) => {
  const newOrigins = Array.isArray(permissions && permissions.origins)
    ? permissions.origins.filter(
        (o) =>
          typeof o === 'string' &&
          /^https?:\/\/[^/]+\/\*$/.test(o) &&
          !MOGLOG_WEB_ORIGINS.includes(o)
      )
    : [];
  if (newOrigins.length === 0) return;

  const { approvedOrigins = [] } = await getStorage(['approvedOrigins']);
  const next = Array.from(new Set([...approvedOrigins, ...newOrigins]));
  await setStorage({ approvedOrigins: next });
  await syncDynamicContentScripts();

  // Immediately inject tracker into any already-open tabs on the newly approved origin(s)
  for (const originPattern of newOrigins) {
    try {
      const tabs = await chrome.tabs.query({ url: originPattern });
      for (const tab of tabs) {
        if (typeof tab.id === 'number') {
          chrome.scripting
            .executeScript({
              target: { tabId: tab.id, allFrames: true },
              files: ['lib/parser.js', 'content/tracker.js']
            })
            .catch(() => {});
        }
      }
    } catch {
      // ignore
    }
  }
});

chrome.permissions.onRemoved.addListener(async (permissions) => {
  const removed = new Set(Array.isArray(permissions && permissions.origins) ? permissions.origins : []);
  if (removed.size === 0) return;
  const { approvedOrigins = [] } = await getStorage(['approvedOrigins']);
  const next = approvedOrigins.filter((o) => !removed.has(o));
  if (next.length !== approvedOrigins.length) {
    await setStorage({ approvedOrigins: next });
    await syncDynamicContentScripts();
  }
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || typeof msg !== 'object') return false;

  if (msg.type === 'MOGLOG_REPORT_TAB_DETECTION' && sender && sender.tab && typeof sender.tab.id === 'number') {
    tabDetections.set(sender.tab.id, {
      detected: msg.payload && msg.payload.detected ? msg.payload.detected : null,
      video: msg.payload && msg.payload.video ? msg.payload.video : null,
      hostname: msg.payload && msg.payload.hostname ? msg.payload.hostname : '',
      updatedAt: Date.now()
    });
    sendResponse({ ok: true });
    return false;
  }

  if (msg.type === 'MOGLOG_GET_TAB_STATE' && typeof msg.tabId === 'number') {
    const entry = tabDetections.get(msg.tabId) || null;
    sendResponse({ state: entry });
    return false;
  }

  if (msg.type === 'MOGLOG_SYNC_SCRIPTS') {
    syncDynamicContentScripts()
      .then(() => sendResponse({ ok: true }))
      .catch((err) => sendResponse({ ok: false, error: String(err) }));
    return true;
  }

  if (msg.type === 'MOGLOG_RECORD_WATCH') {
    recordWatchEvent(msg.payload)
      .then((res) => sendResponse(res))
      .catch((err) => sendResponse({ ok: false, error: String(err) }));
    return true;
  }

  if (msg.type === 'MOGLOG_GET_PENDING_EVENTS') {
    getStorage(['pendingEvents', 'autoAddNewShows']).then(
      ({ pendingEvents = [], autoAddNewShows = true }) => {
        sendResponse({
          events: Array.isArray(pendingEvents) ? pendingEvents : [],
          autoAddNewShows: autoAddNewShows !== false
        });
      }
    );
    return true;
  }

  if (msg.type === 'MOGLOG_ACK_EVENTS' && Array.isArray(msg.eventIds)) {
    const ackSet = new Set(msg.eventIds);
    getStorage(['pendingEvents', 'recentHistory']).then(
      async ({ pendingEvents = [], recentHistory = [] }) => {
        const remaining = pendingEvents.filter((e) => !ackSet.has(e.id));
        const updatedHistory = recentHistory.map((h) =>
          ackSet.has(h.id) ? { ...h, synced: true } : h
        );
        await setStorage({
          pendingEvents: remaining,
          recentHistory: updatedHistory
        });
        await updateBadge();
        sendResponse({ ok: true, remaining: remaining.length });
      }
    );
    return true;
  }

  if (msg.type === 'MOGLOG_FORCE_SYNC_WEB') {
    notifyOpenMoglogTabs()
      .then(() => sendResponse({ ok: true }))
      .catch(() => sendResponse({ ok: false }));
    return true;
  }

  return false;
});

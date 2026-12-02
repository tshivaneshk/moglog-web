/* global chrome, importScripts, MoglogParser, MoglogEngine */
'use strict';

importScripts('lib/parser.js', 'lib/engine.js');

const DYNAMIC_SCRIPT_ID = 'moglog-dynamic-site-tracker';
const TRACKER_FILES = ['lib/parser.js', 'content/tracker.js'];
const MOGLOG_WEB_ORIGIN = 'https://moglog-web.vercel.app';
const MOGLOG_WEB_PATTERNS = [`${MOGLOG_WEB_ORIGIN}/*`];

const MAX_PENDING_EVENTS = 100;
const MAX_HISTORY_EVENTS = 40;
const DEDUPE_WINDOW_MS = 24 * 60 * 60 * 1000;
const PENDING_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const SESSION_TTL_MS = 6 * 60 * 60 * 1000;

const DEFAULTS = {
  autoAddNewShows: true,
  autoLogEnabled: true,
  logMode: MoglogEngine.DEFAULT_MODE,
  trackingPaused: false
};

/* ---------- storage helpers ------------------------------------------------------------------ */

const getLocal = (keys) => chrome.storage.local.get(keys);
const setLocal = (obj) => chrome.storage.local.set(obj);

async function getSettings() {
  const stored = await getLocal(Object.keys(DEFAULTS));
  const out = { ...DEFAULTS };
  for (const k of Object.keys(DEFAULTS)) {
    if (typeof stored[k] === typeof DEFAULTS[k]) out[k] = stored[k];
  }
  if (!MoglogEngine.MODES.includes(out.logMode)) out.logMode = DEFAULTS.logMode;
  return out;
}

async function getTabSessions() {
  const { tabSessions = {} } = await chrome.storage.session.get('tabSessions');
  return tabSessions && typeof tabSessions === 'object' ? tabSessions : {};
}
const setTabSessions = (tabSessions) => chrome.storage.session.set({ tabSessions });

/**
 * Every read-modify-write of extension state goes through this queue. Content scripts in several
 * frames report concurrently; without serialisation two reports can read the same snapshot and one
 * overwrites the other (lost events, duplicate events, wrong badge count).
 */
let chain = Promise.resolve();
function locked(fn) {
  const run = chain.then(fn, fn);
  chain = run.catch(() => {});
  return run;
}

/* ---------- sanitising ----------------------------------------------------------------------- */

function clampInt(v, min, max, fallback) {
  const n = Math.floor(Number(v));
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function cleanHost(v) {
  return MoglogParser.sanitizeText(typeof v === 'string' ? v : '', 120)
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .split('/')[0];
}

function sanitizeDetected(d) {
  if (!d || typeof d !== 'object') return null;
  const title = MoglogParser.sanitizeText(d.title, 200);
  if (title.length < 2) return null;
  return {
    title,
    normalizedTitle: MoglogParser.normalizeTitleKey(title),
    season: clampInt(d.season, 1, 99, 1),
    episode: clampInt(d.episode, 1, 9999, 1),
    confidence: Math.min(1, Math.max(0, Number(d.confidence) || 0)),
    sourceDomain: cleanHost(d.sourceDomain)
  };
}

function sanitizeVideo(v) {
  if (!v || typeof v !== 'object') return null;
  const duration = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 0;
  return {
    duration,
    progressPct: clampInt(v.progressPct, 0, 100, 0),
    paused: Boolean(v.paused),
    shortClip: Boolean(v.shortClip) || (duration > 0 && duration < 60)
  };
}

/* ---------- badge ---------------------------------------------------------------------------- */

async function updateBadge() {
  const { pendingEvents = [], trackingPaused = false } = await getLocal(['pendingEvents', 'trackingPaused']);
  const count = Array.isArray(pendingEvents) ? pendingEvents.length : 0;
  try {
    await chrome.action.setBadgeBackgroundColor({ color: trackingPaused ? '#8a8378' : '#c9731a' });
    await chrome.action.setBadgeText({ text: trackingPaused ? 'II' : count > 0 ? String(Math.min(99, count)) : '' });
    await chrome.action.setTitle({
      title: trackingPaused
        ? 'Moglog Companion (tracking paused)'
        : count > 0
          ? `Moglog Companion (${count} waiting to sync)`
          : 'Moglog Companion'
    });
  } catch {
    // ignore
  }
}

/* ---------- content script registration ------------------------------------------------------ */

async function syncDynamicContentScripts() {
  const { approvedOrigins = [] } = await getLocal(['approvedOrigins']);
  const valid = [];
  for (const origin of approvedOrigins) {
    if (typeof origin !== 'string' || !/^https?:\/\/[^/]+\/\*$/.test(origin)) continue;
    if (await chrome.permissions.contains({ origins: [origin] })) valid.push(origin);
  }
  // Heal storage if a permission was revoked from chrome://extensions
  if (valid.length !== approvedOrigins.length) await setLocal({ approvedOrigins: valid });

  try {
    const existing = await chrome.scripting.getRegisteredContentScripts({ ids: [DYNAMIC_SCRIPT_ID] });
    if (existing.length > 0) await chrome.scripting.unregisterContentScripts({ ids: [DYNAMIC_SCRIPT_ID] });
  } catch {
    // not registered yet
  }
  if (valid.length > 0) {
    await chrome.scripting.registerContentScripts([
      {
        id: DYNAMIC_SCRIPT_ID,
        matches: valid,
        js: TRACKER_FILES,
        runAt: 'document_idle',
        allFrames: true,
        persistAcrossSessions: true
      }
    ]);
  }
  return valid;
}

async function injectIntoOpenTabs(patterns) {
  for (const pattern of patterns) {
    try {
      const tabs = await chrome.tabs.query({ url: pattern });
      for (const tab of tabs) {
        if (typeof tab.id !== 'number') continue;
        chrome.scripting
          .executeScript({ target: { tabId: tab.id, allFrames: true }, files: TRACKER_FILES })
          .catch(() => {});
      }
    } catch {
      // ignore
    }
  }
}

async function notifyOpenMoglogTabs() {
  try {
    const tabs = await chrome.tabs.query({ url: MOGLOG_WEB_PATTERNS });
    for (const tab of tabs) {
      if (typeof tab.id === 'number') {
        chrome.tabs.sendMessage(tab.id, { type: 'MOGLOG_NOTIFY_WEB_SYNC' }).catch(() => {});
      }
    }
  } catch {
    // ignore
  }
}

/* ---------- recording (call only from inside locked()) --------------------------------------- */

async function recordInternal(raw, { manual = false } = {}) {
  const title = MoglogParser.sanitizeText(raw && raw.title, 200);
  if (title.length < 2) return { ok: false, error: 'Title too short' };

  const season = clampInt(raw.season, 1, 99, 1);
  const episode = clampInt(raw.episode, 1, 9999, 1);
  const progressPct = clampInt(raw.progressPct, 0, 100, 100);
  const sourceDomain = cleanHost(raw.sourceDomain);

  const now = Date.now();
  const norm = MoglogParser.normalizeTitleKey(title);
  const dedupeKey = `${norm}|s${season}|e${episode}`;

  const { pendingEvents = [], recentHistory = [], dedupeMap = {} } = await getLocal([
    'pendingEvents',
    'recentHistory',
    'dedupeMap'
  ]);

  if (!manual && dedupeMap[dedupeKey] && now - dedupeMap[dedupeKey] < DEDUPE_WINDOW_MS) {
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

  const nextDedupe = {};
  for (const [k, ts] of Object.entries(dedupeMap)) {
    if (typeof ts === 'number' && now - ts < DEDUPE_WINDOW_MS) nextDedupe[k] = ts;
  }
  nextDedupe[dedupeKey] = now;

  const nextPending = [
    ...pendingEvents.filter(
      (e) =>
        now - (e.watchedAt || 0) < PENDING_TTL_MS &&
        !(MoglogParser.normalizeTitleKey(e.title) === norm && e.season === season && e.episode === episode)
    ),
    event
  ].slice(-MAX_PENDING_EVENTS);

  const nextHistory = [{ ...event, synced: false }, ...recentHistory].slice(0, MAX_HISTORY_EVENTS);

  await setLocal({ pendingEvents: nextPending, recentHistory: nextHistory, dedupeMap: nextDedupe });
  await updateBadge();
  notifyOpenMoglogTabs();
  return { ok: true, event };
}

/* ---------- live reports from content scripts ------------------------------------------------ */

function handleReport(tabId, frameId, payload) {
  return locked(async () => {
    const now = Date.now();
    const [settings, sessions] = await Promise.all([getSettings(), getTabSessions()]);

    const report = {
      frameId,
      isTop: frameId === 0,
      detected: sanitizeDetected(payload && payload.detected),
      video: sanitizeVideo(payload && payload.video),
      playerContext: Boolean(payload && payload.playerContext),
      visible: Boolean(payload && payload.visible)
    };

    let next = MoglogEngine.applyReport(sessions[tabId] || null, report, now);

    if (next && !next.logged && settings.autoLogEnabled && !settings.trackingPaused) {
      const verdict = MoglogEngine.evaluate(next, settings.logMode);
      if (verdict.log) {
        const res = await recordInternal(
          {
            title: next.title,
            season: next.season,
            episode: next.episode,
            progressPct: next.hasVideo ? next.maxPct : 100,
            sourceDomain: next.sourceDomain
          },
          { manual: false }
        );
        if (res.ok) {
          next = { ...next, logged: true, loggedAt: now };
        }
      }
    }

    const tabKey = String(tabId);
    if (next) sessions[tabKey] = next;
    else delete sessions[tabKey];
    for (const [k, s] of Object.entries(sessions)) {
      if (!s || now - (s.lastSeenAt || 0) > SESSION_TTL_MS) delete sessions[k];
    }
    await setTabSessions(sessions);
    return { ok: true };
  });
}

async function getTabState(tabId) {
  const [settings, sessions] = await Promise.all([getSettings(), getTabSessions()]);
  const s = sessions[String(tabId)] || null;
  if (!s) return { state: null, settings };
  const { lastAt, ...publicSession } = s; // eslint-disable-line no-unused-vars
  return {
    state: { ...publicSession, watchedSec: Math.round(MoglogEngine.watchedSeconds(s)) },
    verdict: MoglogEngine.evaluate(s, settings.logMode),
    settings
  };
}

/* ---------- lifecycle ------------------------------------------------------------------------ */

chrome.tabs.onRemoved.addListener((tabId) => {
  locked(async () => {
    const sessions = await getTabSessions();
    if (sessions[String(tabId)]) {
      delete sessions[String(tabId)];
      await setTabSessions(sessions);
    }
  }).catch(() => {});
});

chrome.runtime.onInstalled.addListener((details) => {
  syncDynamicContentScripts()
    .then((valid) => (details.reason === 'update' || details.reason === 'install' ? injectIntoOpenTabs(valid) : null))
    .catch(() => {});
  updateBadge().catch(() => {});
});

chrome.runtime.onStartup.addListener(() => {
  syncDynamicContentScripts().catch(() => {});
  updateBadge().catch(() => {});
});

// Chrome closes the popup when it shows the permission prompt, so the background worker must finish
// the enable flow the moment the user clicks "Allow".
chrome.permissions.onAdded.addListener((permissions) => {
  const added = (permissions && Array.isArray(permissions.origins) ? permissions.origins : []).filter(
    (o) => typeof o === 'string' && /^https?:\/\/[^/]+\/\*$/.test(o) && !MOGLOG_WEB_PATTERNS.includes(o)
  );
  if (added.length === 0) return;
  locked(async () => {
    const { approvedOrigins = [] } = await getLocal(['approvedOrigins']);
    await setLocal({ approvedOrigins: Array.from(new Set([...approvedOrigins, ...added])) });
    await syncDynamicContentScripts();
    await injectIntoOpenTabs(added);
  }).catch(() => {});
});

chrome.permissions.onRemoved.addListener((permissions) => {
  const removed = new Set(permissions && Array.isArray(permissions.origins) ? permissions.origins : []);
  if (removed.size === 0) return;
  locked(async () => {
    const { approvedOrigins = [] } = await getLocal(['approvedOrigins']);
    const next = approvedOrigins.filter((o) => !removed.has(o));
    if (next.length !== approvedOrigins.length) await setLocal({ approvedOrigins: next });
    await syncDynamicContentScripts();
  }).catch(() => {});
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.trackingPaused) updateBadge().catch(() => {});
});

/* ---------- messaging ------------------------------------------------------------------------ */

const fromExtensionPage = (sender) => sender && sender.id === chrome.runtime.id && !sender.tab;
const fromMoglogWeb = (sender) =>
  Boolean(sender && sender.tab && (sender.origin === MOGLOG_WEB_ORIGIN || (sender.url || '').startsWith(`${MOGLOG_WEB_ORIGIN}/`)));
const fromContentScript = (sender) => Boolean(sender && sender.tab && typeof sender.tab.id === 'number');

const HANDLERS = {
  // sensor -> worker
  MOGLOG_REPORT: {
    allow: fromContentScript,
    run: (msg, sender) => handleReport(sender.tab.id, sender.frameId || 0, msg.payload)
  },

  // popup
  MOGLOG_GET_TAB_STATE: {
    allow: fromExtensionPage,
    run: (msg) => (typeof msg.tabId === 'number' ? getTabState(msg.tabId) : { state: null })
  },
  MOGLOG_SYNC_SCRIPTS: {
    allow: fromExtensionPage,
    run: () => locked(() => syncDynamicContentScripts()).then(() => ({ ok: true }))
  },
  MOGLOG_RECORD_WATCH: {
    allow: fromExtensionPage,
    run: (msg) => locked(() => recordInternal(msg.payload, { manual: true }))
  },
  MOGLOG_REMOVE_EVENT: {
    allow: fromExtensionPage,
    run: (msg) =>
      locked(async () => {
        const id = String(msg.id || '');
        const { pendingEvents = [], recentHistory = [] } = await getLocal(['pendingEvents', 'recentHistory']);
        const target = recentHistory.find((h) => h.id === id);
        if (target && target.synced) return { ok: false, error: 'Already synced to Moglog' };
        await setLocal({
          pendingEvents: pendingEvents.filter((e) => e.id !== id),
          recentHistory: recentHistory.filter((h) => h.id !== id)
        });
        await updateBadge();
        return { ok: true };
      })
  },
  MOGLOG_CLEAR_HISTORY: {
    allow: fromExtensionPage,
    run: () =>
      locked(async () => {
        const { pendingEvents = [] } = await getLocal(['pendingEvents']);
        const pendingIds = new Set(pendingEvents.map((e) => e.id));
        const { recentHistory = [] } = await getLocal(['recentHistory']);
        await setLocal({ recentHistory: recentHistory.filter((h) => pendingIds.has(h.id)) });
        return { ok: true };
      })
  },
  MOGLOG_RESET_ALL: {
    allow: fromExtensionPage,
    run: () =>
      locked(async () => {
        const { approvedOrigins = [] } = await getLocal(['approvedOrigins']);
        await chrome.storage.local.clear();
        await chrome.storage.session.clear();
        if (approvedOrigins.length) await chrome.permissions.remove({ origins: approvedOrigins }).catch(() => {});
        await syncDynamicContentScripts();
        await updateBadge();
        return { ok: true };
      })
  },
  MOGLOG_APPROVE_ORIGIN: {
    allow: fromExtensionPage,
    run: (msg) =>
      locked(async () => {
        const pattern = String(msg.pattern || '');
        if (!/^https?:\/\/[^/]+\/\*$/.test(pattern) || MOGLOG_WEB_PATTERNS.includes(pattern)) {
          return { ok: false, error: 'Invalid site' };
        }
        if (!(await chrome.permissions.contains({ origins: [pattern] }))) {
          return { ok: false, error: 'Permission not granted' };
        }
        const { approvedOrigins = [] } = await getLocal(['approvedOrigins']);
        await setLocal({ approvedOrigins: Array.from(new Set([...approvedOrigins, pattern])) });
        await syncDynamicContentScripts();
        await injectIntoOpenTabs([pattern]);
        return { ok: true };
      })
  },
  MOGLOG_REVOKE_ORIGIN: {
    allow: fromExtensionPage,
    run: (msg) =>
      locked(async () => {
        const pattern = String(msg.pattern || '');
        const { approvedOrigins = [] } = await getLocal(['approvedOrigins']);
        await setLocal({ approvedOrigins: approvedOrigins.filter((o) => o !== pattern) });
        await chrome.permissions.remove({ origins: [pattern] }).catch(() => {});
        await syncDynamicContentScripts();
        return { ok: true };
      })
  },
  MOGLOG_FORCE_SYNC_WEB: {
    allow: fromExtensionPage,
    run: () => notifyOpenMoglogTabs().then(() => ({ ok: true }))
  },

  // Moglog Web bridge
  MOGLOG_GET_PENDING_EVENTS: {
    allow: fromMoglogWeb,
    run: async () => {
      const [{ pendingEvents = [] }, settings] = await Promise.all([getLocal(['pendingEvents']), getSettings()]);
      return { events: Array.isArray(pendingEvents) ? pendingEvents : [], autoAddNewShows: settings.autoAddNewShows };
    }
  },
  MOGLOG_ACK_EVENTS: {
    allow: fromMoglogWeb,
    run: (msg) =>
      locked(async () => {
        const ack = new Set((Array.isArray(msg.eventIds) ? msg.eventIds : []).filter((i) => typeof i === 'string'));
        const { pendingEvents = [], recentHistory = [] } = await getLocal(['pendingEvents', 'recentHistory']);
        const remaining = pendingEvents.filter((e) => !ack.has(e.id));
        const update = {
          pendingEvents: remaining,
          recentHistory: recentHistory.map((h) => (ack.has(h.id) ? { ...h, synced: true } : h))
        };
        if (remaining.length !== pendingEvents.length) update.lastSyncAt = Date.now();
        await setLocal(update);
        await updateBadge();
        return { ok: true, remaining: remaining.length };
      })
  },
  MOGLOG_WEB_SEEN: {
    allow: fromMoglogWeb,
    run: () => setLocal({ lastWebSeenAt: Date.now() }).then(() => ({ ok: true }))
  }
};

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  const handler = msg && typeof msg === 'object' ? HANDLERS[msg.type] : null;
  if (!handler) return false;
  if (!handler.allow(sender)) {
    sendResponse({ ok: false, error: 'Not allowed' });
    return false;
  }
  Promise.resolve()
    .then(() => handler.run(msg, sender))
    .then((res) => sendResponse(res))
    .catch((err) => sendResponse({ ok: false, error: String((err && err.message) || err) }));
  return true;
});

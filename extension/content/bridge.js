/* global chrome */
/* Runs only on Moglog Web. Hands queued watch events to the page over an origin-checked postMessage channel
 * and relays the page's acknowledgements back to the extension. */
(function () {
  'use strict';

  const PROTOCOL = 'moglog-ext-v1';
  const PUSH_DEBOUNCE_MS = 400;
  let pushTimer = null;

  function alive() {
    try {
      return Boolean(chrome.runtime && chrome.runtime.id);
    } catch {
      return false;
    }
  }

  function send(msg, cb) {
    if (!alive()) return;
    try {
      chrome.runtime.sendMessage(msg, (resp) => {
        void chrome.runtime.lastError;
        if (cb) cb(resp);
      });
    } catch {
      // extension reloaded: this script is orphaned until the page reloads
    }
  }

  function pushNow() {
    send({ type: 'MOGLOG_GET_PENDING_EVENTS' }, (resp) => {
      if (!resp || !Array.isArray(resp.events) || resp.events.length === 0) return;
      window.postMessage(
        {
          type: 'MOGLOG_EXT_SYNC_EVENTS',
          protocol: PROTOCOL,
          events: resp.events,
          autoAddNewShows: resp.autoAddNewShows !== false
        },
        window.location.origin
      );
    });
  }

  // focus + visibilitychange + web-ready often fire together: coalesce into a single push.
  function pushPendingToWeb() {
    if (pushTimer) return;
    pushTimer = window.setTimeout(() => {
      pushTimer = null;
      pushNow();
    }, PUSH_DEBOUNCE_MS);
  }

  function hello() {
    let version = 'unknown';
    try {
      version = chrome.runtime.getManifest().version;
    } catch {
      // ignore
    }
    window.postMessage({ type: 'MOGLOG_EXT_HELLO', protocol: PROTOCOL, version }, window.location.origin);
    send({ type: 'MOGLOG_WEB_SEEN' });
  }

  hello();
  pushPendingToWeb();
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      send({ type: 'MOGLOG_WEB_SEEN' });
      pushPendingToWeb();
    }
  });
  window.addEventListener('focus', pushPendingToWeb);

  window.addEventListener('message', (event) => {
    if (event.source !== window || event.origin !== window.location.origin) return;
    const data = event.data;
    if (!data || typeof data !== 'object' || data.protocol !== PROTOCOL) return;

    if (data.type === 'MOGLOG_WEB_READY') {
      hello();
      pushPendingToWeb();
      return;
    }

    if (data.type === 'MOGLOG_EXT_ACK' && Array.isArray(data.eventIds)) {
      const eventIds = data.eventIds
        .filter((id) => typeof id === 'string' && id.length > 0 && id.length <= 80)
        .slice(0, 100);
      if (eventIds.length > 0) send({ type: 'MOGLOG_ACK_EVENTS', eventIds });
    }
  });

  try {
    chrome.runtime.onMessage.addListener((msg) => {
      if (msg && msg.type === 'MOGLOG_NOTIFY_WEB_SYNC') pushPendingToWeb();
    });
  } catch {
    // ignore
  }
})();

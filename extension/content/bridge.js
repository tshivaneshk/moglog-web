/* global chrome */
(function () {
  'use strict';

  const PROTOCOL = 'moglog-ext-v1';

  function pushPendingToWeb() {
    try {
      chrome.runtime.sendMessage({ type: 'MOGLOG_GET_PENDING_EVENTS' }, (resp) => {
        if (chrome.runtime.lastError || !resp || !Array.isArray(resp.events)) return;
        if (resp.events.length === 0) return;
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
    } catch {
      // ignore if extension context invalidated
    }
  }

  // Announce companion presence to Moglog Web
  window.postMessage(
    {
      type: 'MOGLOG_EXT_HELLO',
      protocol: PROTOCOL,
      version: '1.2.0'
    },
    window.location.origin
  );

  // Push any queued watch events on load & whenever user switches back to Moglog Web
  pushPendingToWeb();
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) pushPendingToWeb();
  });
  window.addEventListener('focus', pushPendingToWeb);

  // Receive strict origin-verified messages from Moglog Web
  window.addEventListener('message', (event) => {
    if (event.source !== window) return;
    if (event.origin !== window.location.origin) return;
    const data = event.data;
    if (!data || typeof data !== 'object' || data.protocol !== PROTOCOL) return;

    if (data.type === 'MOGLOG_WEB_READY') {
      pushPendingToWeb();
      return;
    }

    if (data.type === 'MOGLOG_EXT_ACK' && Array.isArray(data.eventIds)) {
      const cleanIds = data.eventIds
        .filter((id) => typeof id === 'string' && id.length > 0 && id.length <= 80)
        .slice(0, 100);
      if (cleanIds.length > 0) {
        try {
          chrome.runtime.sendMessage({
            type: 'MOGLOG_ACK_EVENTS',
            eventIds: cleanIds
          });
        } catch {
          // ignore
        }
      }
    }
  });

  // Push immediately when background worker records a new episode
  try {
    chrome.runtime.onMessage.addListener((msg) => {
      if (msg && msg.type === 'MOGLOG_NOTIFY_WEB_SYNC') {
        pushPendingToWeb();
      }
    });
  } catch {
    // ignore
  }
})();

/* global MoglogParser, chrome */
(function () {
  'use strict';

  if (window.__MOGLOG_TRACKER_INSTALLED__) return;
  window.__MOGLOG_TRACKER_INSTALLED__ = true;

  const POLL_INTERVAL_MS = 2000;
  const EPISODE_HINT_RE =
    /(?:^|\b)(?:S\d{1,2}\s*[•·:\-]?\s*E(?:p\.?)?\s*\d{1,4}|Episode\s*#?\s*\d{1,4}|Ep\.?\s*#?\s*\d{1,4})\b/i;

  let lastAutoLoggedKey = '';
  let cachedAutoLog = true;

  function loadPrefs() {
    try {
      chrome.storage.local.get(['autoLogEnabled'], (res) => {
        if (typeof res.autoLogEnabled === 'boolean') cachedAutoLog = res.autoLogEnabled;
      });
    } catch {
      // ignore
    }
  }

  loadPrefs();

  try {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local') return;
      if (changes.autoLogEnabled) cachedAutoLog = Boolean(changes.autoLogEnabled.newValue);
    });
  } catch {
    // ignore
  }

  function queryFirstText(selectors) {
    for (const sel of selectors) {
      try {
        const el = document.querySelector(sel);
        const text = el && el.textContent ? el.textContent.replace(/\s+/g, ' ').trim() : '';
        if (text && text.length >= 1 && text.length <= 240) return text;
      } catch {
        // ignore
      }
    }
    return '';
  }

  function getActiveVideoElement() {
    const videos = Array.from(document.querySelectorAll('video'));
    if (videos.length === 0) return null;

    let best = null;
    let bestScore = -1;
    for (const v of videos) {
      const rect = v.getBoundingClientRect();
      const area = rect.width * rect.height;
      const dur = Number.isFinite(v.duration) ? v.duration : 0;
      const playingBonus = !v.paused && !v.ended ? 1_000_000 : 0;
      const score = playingBonus + area + (dur > 60 ? 50_000 : 0);
      if (score > bestScore) {
        bestScore = score;
        best = v;
      }
    }
    return best;
  }

  function getActiveVideoMetrics(videoEl) {
    const best = videoEl || getActiveVideoElement();
    if (!best) return null;
    const duration = Number.isFinite(best.duration) && best.duration > 0 ? best.duration : 0;
    const currentTime =
      Number.isFinite(best.currentTime) && best.currentTime >= 0 ? best.currentTime : 0;
    const progressPct = duration > 0 ? Math.min(100, Math.round((currentTime / duration) * 100)) : 0;
    return {
      duration,
      currentTime,
      progressPct,
      paused: Boolean(best.paused)
    };
  }

  function getReadableText(el) {
    if (!el) return '';
    // Collect descendant text nodes separated by spaces so adjacent <span> badges don't glue together
    const parts = [];
    try {
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      let node;
      let count = 0;
      while ((node = walker.nextNode()) && count < 40) {
        count++;
        const v = (node.nodeValue || '').replace(/\s+/g, ' ').trim();
        if (v) parts.push(v);
      }
    } catch {
      return (el.textContent || '').replace(/\s+/g, ' ').trim();
    }
    return parts.join(' ').replace(/\s+/g, ' ').trim();
  }

  /**
   * Scans the player container and document text nodes for episode strings such as
   * "S1 • E17 A Korean Odyssey – Episode 17", including sibling <span> overlays.
   */
  function scanPlayerOverlayText(videoEl) {
    const roots = [];
    if (videoEl) {
      let cur = videoEl.parentElement;
      for (let depth = 0; depth < 10 && cur && cur !== document.body; depth++) {
        roots.push(cur);
        cur = cur.parentElement;
      }
    }
    if (document.body) roots.push(document.body);

    const checkedAncestors = new Set();
    let bestMatch = '';

    for (const root of roots) {
      let walker;
      try {
        walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      } catch {
        continue;
      }

      let textNode;
      let visited = 0;
      while ((textNode = walker.nextNode()) && visited < 4000) {
        visited++;
        const rawVal = (textNode.nodeValue || '').replace(/\s+/g, ' ').trim();
        if (rawVal.length < 3 || rawVal.length > 180) continue;
        if (!EPISODE_HINT_RE.test(rawVal)) continue;

        // Walk up 0..3 parent elements to capture sibling badges + show title
        let ancestor = textNode.parentElement;
        for (let up = 0; up < 4 && ancestor && ancestor !== document.body; up++) {
          if (!checkedAncestors.has(ancestor)) {
            checkedAncestors.add(ancestor);
            if (ancestor.childElementCount <= 12) {
              const txt = getReadableText(ancestor);
              if (txt.length >= 6 && txt.length <= 200) {
                if (typeof MoglogParser !== 'undefined' && MoglogParser.parseCandidateString(txt)) {
                  if (!bestMatch || txt.length > bestMatch.length) {
                    bestMatch = txt;
                    if (/S\d{1,2}\s*[•·:\-]?\s*E\d{1,4}/i.test(txt)) {
                      return bestMatch;
                    }
                  }
                }
              }
            }
          }
          ancestor = ancestor.parentElement;
        }
      }
      if (bestMatch) return bestMatch;
    }

    return bestMatch;
  }

  function collectExternalIframeOrigins() {
    const origins = new Set();
    const myHost = window.location.hostname.toLowerCase();
    try {
      const frames = document.querySelectorAll('iframe[src]');
      for (const f of frames) {
        const src = f.getAttribute('src') || '';
        if (!/^https?:\/\//i.test(src)) continue;
        try {
          const u = new URL(src);
          const host = u.hostname.toLowerCase();
          if (
            host &&
            host !== myHost &&
            !/google|doubleclick|googlesyndication|facebook|twitter|ads|analytics|disqus/i.test(host)
          ) {
            origins.add(`https://${host}/*`);
          }
        } catch {
          // ignore malformed iframe src
        }
      }
    } catch {
      // ignore
    }
    return Array.from(origins).slice(0, 5);
  }

  function collectSignals(videoEl) {
    const ms = navigator.mediaSession && navigator.mediaSession.metadata;
    const ogMeta = document.querySelector('meta[property="og:title"]');

    const domTitle = queryFirstText([
      '[data-uia="video-title"] h4',
      '.video-title h4',
      '.atvwebplayersdk-title-text',
      '.title-field',
      '[data-testid="video-title"]',
      '[data-t="show-title-link"]',
      '.vkp-title',
      'main h1',
      'article h1',
      '.film-name',
      '.anime-title',
      '.show-title',
      'h1'
    ]);

    const domSubtitle = queryFirstText([
      '[data-uia="video-title"] span',
      '.video-title span',
      '.atvwebplayersdk-subtitle-text',
      '.subtitle-field',
      '[data-t="episode-title"]',
      '.ep-item.active',
      '.ssl-item.active',
      '.episode-item.active',
      '[class*="episode"][class*="active"]'
    ]);

    const activeEpisodeText = queryFirstText([
      '.ep-item.active [class*="num"]',
      '.ep-item.active',
      '.episode.active',
      '[aria-current="true"][class*="ep"]'
    ]);

    const playerOverlayText = scanPlayerOverlayText(videoEl);

    return {
      hostname: window.location.hostname,
      url: window.location.href,
      documentTitle: document.title || '',
      ogTitle: ogMeta ? ogMeta.getAttribute('content') || '' : '',
      mediaSessionTitle: ms && ms.title ? String(ms.title) : '',
      mediaSessionAlbum: ms && ms.album ? String(ms.album) : '',
      domTitle,
      domSubtitle,
      activeEpisodeText,
      playerOverlayText
    };
  }

  function inspectCurrentPage() {
    if (typeof MoglogParser === 'undefined') return null;
    const videoEl = getActiveVideoElement();
    const signals = collectSignals(videoEl);
    const detected = MoglogParser.detectEpisodeFromSignals(signals);
    const video = getActiveVideoMetrics(videoEl);
    return {
      detected,
      video,
      hostname: window.location.hostname,
      iframeOrigins: window === window.top ? collectExternalIframeOrigins() : []
    };
  }

  function sendPlaybackEvent(detected, video, manual) {
    if (!detected) return;
    try {
      chrome.runtime.sendMessage({
        type: 'MOGLOG_RECORD_WATCH',
        payload: {
          title: detected.title,
          season: detected.season,
          episode: detected.episode,
          progressPct: video ? video.progressPct : 100,
          sourceDomain: detected.sourceDomain || window.location.hostname,
          manual: Boolean(manual)
        }
      });
    } catch {
      // ignore
    }
  }

  function tick() {
    const state = inspectCurrentPage();
    if (!state || !state.detected) return;

    const { detected, video } = state;

    // Report live detection to background worker so popup always sees iframe detections
    try {
      chrome.runtime.sendMessage({
        type: 'MOGLOG_REPORT_TAB_DETECTION',
        payload: { detected, video, hostname: window.location.hostname }
      });
    } catch {
      // ignore
    }

    if (!cachedAutoLog) return;

    // Require either a video element on the page (ignoring short <60s ads if duration is known)
    // or a high-confidence player overlay match so browsing homepages never false-logs.
    if (video && video.duration > 0 && video.duration < 60) return;
    if (!video && detected.confidence < 0.94) return;

    const dedupeKey = `${detected.normalizedTitle}|s${detected.season}|e${detected.episode}`;
    if (dedupeKey === lastAutoLoggedKey) return;
    lastAutoLoggedKey = dedupeKey;

    // Instant auto-sync as soon as the episode is detected!
    sendPlaybackEvent(detected, video, false);
  }

  // Run shortly after load and poll every 2s for instant episode transitions
  window.setTimeout(tick, 1200);
  window.setInterval(tick, POLL_INTERVAL_MS);

  try {
    chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
      if (!msg || typeof msg !== 'object') return false;
      if (msg.type === 'MOGLOG_INSPECT_TAB') {
        const res = inspectCurrentPage();
        // Only respond if this frame actually detected a show or is the top frame
        if (res && (res.detected || window === window.top)) {
          sendResponse(res);
          return true;
        }
        return false;
      }
      if (msg.type === 'MOGLOG_MANUAL_LOG') {
        const state = inspectCurrentPage();
        if (state && state.detected) {
          sendPlaybackEvent(state.detected, state.video, true);
          sendResponse({ ok: true, detected: state.detected });
          return true;
        }
        if (window === window.top) {
          sendResponse({ ok: false, error: 'No episode detected on this tab.' });
          return true;
        }
      }
      return false;
    });
  } catch {
    // ignore
  }
})();

/* global MoglogParser, chrome */
/* Moglog tracker (sensor). Runs only on sites the user approved. It reads the on-page title/episode text
 * and <video> state and reports them to the background worker, which decides when to log. */
(function () {
  'use strict';

  if (window.__MOGLOG_TRACKER_INSTALLED__) return;
  window.__MOGLOG_TRACKER_INSTALLED__ = true;

  const VISIBLE_POLL_MS = 3000;
  const HIDDEN_POLL_MS = 5000;
  const EPISODE_HINT_RE =
    /(?:^|\b)(?:S\d{1,2}\s*[•·:\-]?\s*E(?:p\.?)?\s*\d{1,4}|Episode\s*#?\s*\d{1,4}|Ep\.?\s*#?\s*\d{1,4})\b/i;
  // Exact hostname-label matches only (the old substring test blocked hosts like "downloads" or "heads")
  const NOISE_IFRAME_HOST_RE =
    /(^|\.)(google|googletagmanager|googlesyndication|doubleclick|googleadservices|facebook|twitter|x|disqus|cloudflareinsights|hotjar|clarity|adnxs|taboola|outbrain|popads|propellerads|histats|recaptcha|gstatic|youtube-nocookie)\.[a-z.]+$/i;

  let timer = null;
  let lastDetected = null;

  function alive() {
    try {
      return Boolean(chrome.runtime && chrome.runtime.id);
    } catch {
      return false;
    }
  }

  // After an extension reload/update the old content script is orphaned. Stop quietly instead of
  // throwing "Extension context invalidated" every few seconds forever.
  function shutdown() {
    if (timer) window.clearInterval(timer);
    timer = null;
    window.__MOGLOG_TRACKER_INSTALLED__ = false;
  }

  function queryFirstText(selectors) {
    for (const sel of selectors) {
      try {
        const el = document.querySelector(sel);
        const text = el && el.textContent ? el.textContent.replace(/\s+/g, ' ').trim() : '';
        if (text && text.length <= 240) return text;
      } catch {
        // invalid selector on this engine
      }
    }
    return '';
  }

  function getActiveVideoElement() {
    const videos = Array.from(document.querySelectorAll('video'));
    let best = null;
    let bestScore = -1;
    for (const v of videos) {
      const rect = v.getBoundingClientRect();
      const dur = Number.isFinite(v.duration) ? v.duration : 0;
      const score = (!v.paused && !v.ended ? 1_000_000 : 0) + rect.width * rect.height + (dur > 60 ? 50_000 : 0);
      if (score > bestScore) {
        bestScore = score;
        best = v;
      }
    }
    return best;
  }

  function getVideoMetrics(videoEl) {
    if (!videoEl) return null;
    const duration = Number.isFinite(videoEl.duration) && videoEl.duration > 0 ? videoEl.duration : 0;
    const currentTime = Number.isFinite(videoEl.currentTime) && videoEl.currentTime >= 0 ? videoEl.currentTime : 0;
    return {
      duration,
      currentTime,
      progressPct: duration > 0 ? Math.min(100, Math.round((currentTime / duration) * 100)) : 0,
      paused: Boolean(videoEl.paused || videoEl.ended),
      shortClip: duration > 0 && duration < 60 // pre-roll ads, previews
    };
  }

  function getReadableText(el) {
    if (!el) return '';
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

  function isElementVisible(el) {
    if (!el || el.nodeType !== 1) return false;
    try {
      const style = window.getComputedStyle(el);
      if (!style || style.display === 'none' || style.visibility === 'hidden') return false;
      const rect = el.getBoundingClientRect();
      return rect.width > 0 || rect.height > 0;
    } catch {
      return true;
    }
  }

  /** Find the player container: a few ancestors above <video>, never the whole body. */
  function findPlayerRoot(videoEl) {
    if (!videoEl) return null;
    let cur = videoEl.parentElement;
    let root = cur;
    for (let depth = 0; depth < 6 && cur && cur !== document.body; depth++) {
      root = cur;
      cur = cur.parentElement;
    }
    return root;
  }

  /**
   * Looks for overlay strings like "S1 • E18 A Korean Odyssey – Episode 18". The player container is scanned
   * first (one walk instead of the old 11 overlapping walks); the whole body is a bounded fallback.
   */
  function scanPlayerOverlayText(videoEl) {
    const playerRoot = findPlayerRoot(videoEl);
    const roots = [];
    if (playerRoot) roots.push({ el: playerRoot, inPlayer: true, cap: 2500 });
    if (document.body) roots.push({ el: document.body, inPlayer: false, cap: 1500 });

    const checked = new Set();
    let bestMatch = '';
    let bestScore = 0;

    for (const { el: root, inPlayer, cap } of roots) {
      let walker;
      try {
        walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      } catch {
        continue;
      }
      let textNode;
      let visited = 0;
      while ((textNode = walker.nextNode()) && visited < cap) {
        visited++;
        const rawVal = (textNode.nodeValue || '').replace(/\s+/g, ' ').trim();
        if (rawVal.length < 3 || rawVal.length > 180 || !EPISODE_HINT_RE.test(rawVal)) continue;

        const parentEl = textNode.parentElement;
        if (parentEl && !isElementVisible(parentEl)) continue;
        if (parentEl && parentEl.closest('nav, [class*="breadcrumb"], [aria-label*="breadcrumb"]')) continue;

        let ancestor = parentEl;
        for (let up = 0; up < 4 && ancestor && ancestor !== document.body; up++) {
          if (!checked.has(ancestor)) {
            checked.add(ancestor);
            if (ancestor.childElementCount <= 12) {
              const txt = getReadableText(ancestor);
              if (txt.length >= 6 && txt.length <= 200) {
                const parsed = typeof MoglogParser !== 'undefined' ? MoglogParser.parseCandidateString(txt) : null;
                if (parsed) {
                  const hasSEBadge = /S\d{1,2}\s*[•·:\-]?\s*E\d{1,4}/i.test(txt);
                  const score = (inPlayer ? 100 : 0) + (hasSEBadge ? 50 : 0) + Math.min(30, parsed.title.length);
                  if (score > bestScore) {
                    bestScore = score;
                    bestMatch = txt;
                    if (inPlayer && hasSEBadge) return bestMatch;
                  }
                }
              }
            }
          }
          ancestor = ancestor.parentElement;
        }
      }
      if (bestMatch && inPlayer) return bestMatch;
    }
    return bestMatch;
  }

  function collectExternalIframeOrigins() {
    const origins = new Set();
    const myHost = window.location.hostname.toLowerCase();
    try {
      for (const f of document.querySelectorAll('iframe[src]')) {
        const src = f.getAttribute('src') || '';
        if (!/^https?:\/\//i.test(src)) continue;
        try {
          const host = new URL(src).hostname.toLowerCase();
          if (!host || host === myHost || NOISE_IFRAME_HOST_RE.test(host)) continue;
          const reg = MoglogParser.registrableDomain(host);
          origins.add(reg ? `https://*.${reg}/*` : `https://${host}/*`);
        } catch {
          // malformed src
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
    return {
      hostname: window.location.hostname,
      url: window.location.href, // parsed locally for hints; never stored or sent anywhere
      documentTitle: document.title || '',
      ogTitle: ogMeta ? ogMeta.getAttribute('content') || '' : '',
      mediaSessionTitle: ms && ms.title ? String(ms.title) : '',
      mediaSessionAlbum: ms && ms.album ? String(ms.album) : '',
      domTitle: queryFirstText([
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
      ]),
      domSubtitle: queryFirstText([
        '[data-uia="video-title"] span',
        '.video-title span',
        '.atvwebplayersdk-subtitle-text',
        '.subtitle-field',
        '[data-t="episode-title"]',
        '.ep-item.active',
        '.ssl-item.active',
        '.episode-item.active',
        '[class*="episode"][class*="active"]'
      ]),
      activeEpisodeText: queryFirstText([
        '.ep-item.active [class*="num"]',
        '.ep-item.active',
        '.episode.active',
        '[aria-current="true"][class*="ep"]'
      ]),
      playerOverlayText: scanPlayerOverlayText(videoEl)
    };
  }

  function hasEmbeddedPlayerIframe() {
    try {
      for (const f of document.querySelectorAll('iframe')) {
        const r = f.getBoundingClientRect();
        if (r.width >= 280 && r.height >= 160) return true;
      }
    } catch {
      // ignore
    }
    return false;
  }

  function isWatchPageUrl() {
    try {
      return /\/(?:watch|episode|play|video|tv|stream)\b|[?&](?:ep|episode|e)=\d+/i.test(window.location.href || '');
    } catch {
      return false;
    }
  }

  function inspectCurrentPage({ light = false } = {}) {
    if (typeof MoglogParser === 'undefined') return null;
    const videoEl = getActiveVideoElement();
    const video = getVideoMetrics(videoEl);
    // Hidden tab: don't re-walk the DOM, just refresh playback numbers for the last known episode.
    const detected =
      light && lastDetected ? lastDetected : MoglogParser.detectEpisodeFromSignals(collectSignals(videoEl));
    return {
      detected,
      video,
      hostname: window.location.hostname,
      playerContext: Boolean(video) || hasEmbeddedPlayerIframe() || isWatchPageUrl(),
      iframeOrigins: window === window.top ? collectExternalIframeOrigins() : []
    };
  }

  function report(state) {
    try {
      chrome.runtime.sendMessage(
        {
          type: 'MOGLOG_REPORT',
          payload: {
            detected: state.detected,
            video: state.video,
            playerContext: state.playerContext,
            visible: !document.hidden,
            hostname: state.hostname
          }
        },
        () => void chrome.runtime.lastError // swallow "receiving end does not exist" during SW wake-up
      );
    } catch {
      shutdown();
    }
  }

  function tick() {
    if (!alive()) return shutdown();
    const state = inspectCurrentPage({ light: document.hidden });
    if (!state) return;
    lastDetected = state.detected;
    report(state);
  }

  function schedule() {
    if (timer) window.clearInterval(timer);
    timer = window.setInterval(tick, document.hidden ? HIDDEN_POLL_MS : VISIBLE_POLL_MS);
  }

  document.addEventListener('visibilitychange', () => {
    if (!alive()) return shutdown();
    schedule();
    if (!document.hidden) tick();
  });

  window.setTimeout(tick, 1200);
  schedule();

  // The popup asks for a fresh look when it opens (also used to find a player iframe to approve).
  try {
    chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
      if (!msg || msg.type !== 'MOGLOG_INSPECT_TAB') return false;
      const res = inspectCurrentPage();
      if (res && (res.detected || window === window.top)) {
        sendResponse(res);
        return true;
      }
      return false;
    });
  } catch {
    // ignore
  }
})();

/* global MoglogParser, chrome */
(function () {
  'use strict';

  if (window.__MOGLOG_TRACKER_INSTALLED__) return;
  window.__MOGLOG_TRACKER_INSTALLED__ = true;

  const MIN_AUTO_DURATION_SEC = 180; // Skip ads/trailers under 3 minutes for auto-logging
  const POLL_INTERVAL_MS = 4000;

  let lastAutoLoggedKey = '';
  let cachedThresholdPct = 80;
  let cachedAutoLog = true;

  function loadPrefs() {
    try {
      chrome.storage.local.get(['autoLogEnabled', 'watchThresholdPct'], (res) => {
        if (typeof res.autoLogEnabled === 'boolean') cachedAutoLog = res.autoLogEnabled;
        if (typeof res.watchThresholdPct === 'number') {
          cachedThresholdPct = Math.min(95, Math.max(50, res.watchThresholdPct));
        }
      });
    } catch {
      // ignore if extension context invalidated
    }
  }

  loadPrefs();

  try {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local') return;
      if (changes.autoLogEnabled) cachedAutoLog = Boolean(changes.autoLogEnabled.newValue);
      if (changes.watchThresholdPct) {
        const v = Number(changes.watchThresholdPct.newValue);
        if (Number.isFinite(v)) cachedThresholdPct = Math.min(95, Math.max(50, v));
      }
    });
  } catch {
    // ignore
  }

  function queryFirstText(selectors) {
    for (const sel of selectors) {
      try {
        const el = document.querySelector(sel);
        const text = el && el.textContent ? el.textContent.trim() : '';
        if (text && text.length >= 1 && text.length <= 240) return text;
      } catch {
        // ignore invalid selector
      }
    }
    return '';
  }

  function getActiveVideoMetrics() {
    const videos = Array.from(document.querySelectorAll('video'));
    if (videos.length === 0) return null;

    // Pick the largest visible video with valid duration, or the currently playing one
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
    if (!best) return null;

    const duration = Number.isFinite(best.duration) && best.duration > 0 ? best.duration : 0;
    const currentTime = Number.isFinite(best.currentTime) && best.currentTime >= 0 ? best.currentTime : 0;
    const progressPct = duration > 0 ? Math.min(100, Math.round((currentTime / duration) * 100)) : 0;
    return {
      duration,
      currentTime,
      progressPct,
      paused: Boolean(best.paused)
    };
  }

  function collectSignals() {
    const ms = navigator.mediaSession && navigator.mediaSession.metadata;
    const ogMeta = document.querySelector('meta[property="og:title"]');

    const domTitle = queryFirstText([
      // Netflix
      '[data-uia="video-title"] h4',
      '.video-title h4',
      // Prime Video
      '.atvwebplayersdk-title-text',
      // Disney+ / Hotstar
      '.title-field',
      '[data-testid="video-title"]',
      // Crunchyroll
      '[data-t="show-title-link"]',
      // Viki
      '.vkp-title',
      // Generic / NetMirror / AnimeIO / Drama sites
      'main h1',
      'article h1',
      '.film-name',
      '.anime-title',
      '.show-title',
      'h1'
    ]);

    const domSubtitle = queryFirstText([
      // Netflix
      '[data-uia="video-title"] span',
      '.video-title span',
      // Prime Video
      '.atvwebplayersdk-subtitle-text',
      // Disney+ / Hotstar
      '.subtitle-field',
      // Crunchyroll
      '[data-t="episode-title"]',
      // Generic episode indicator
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

    return {
      hostname: window.location.hostname,
      url: window.location.href,
      documentTitle: document.title || '',
      ogTitle: ogMeta ? ogMeta.getAttribute('content') || '' : '',
      mediaSessionTitle: ms && ms.title ? String(ms.title) : '',
      mediaSessionAlbum: ms && ms.album ? String(ms.album) : '',
      domTitle,
      domSubtitle,
      activeEpisodeText
    };
  }

  function inspectCurrentPage() {
    if (typeof MoglogParser === 'undefined') return null;
    const signals = collectSignals();
    const detected = MoglogParser.detectEpisodeFromSignals(signals);
    const video = getActiveVideoMetrics();
    return {
      detected,
      video,
      hostname: window.location.hostname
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
      // ignore if extension reloaded
    }
  }

  function tick() {
    if (document.hidden) return;
    const state = inspectCurrentPage();
    if (!state || !state.detected || !state.video) return;

    const { detected, video } = state;
    if (!cachedAutoLog) return;
    if (video.duration < MIN_AUTO_DURATION_SEC) return;
    if (video.progressPct < cachedThresholdPct) return;

    const dedupeKey = `${detected.normalizedTitle}|s${detected.season}|e${detected.episode}`;
    if (dedupeKey === lastAutoLoggedKey) return;
    lastAutoLoggedKey = dedupeKey;

    sendPlaybackEvent(detected, video, false);
  }

  window.setInterval(tick, POLL_INTERVAL_MS);

  // Respond to popup inspection & manual "Log Episode" requests
  try {
    chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
      if (!msg || typeof msg !== 'object') return false;
      if (msg.type === 'MOGLOG_INSPECT_TAB') {
        sendResponse(inspectCurrentPage());
        return true;
      }
      if (msg.type === 'MOGLOG_MANUAL_LOG') {
        const state = inspectCurrentPage();
        if (state && state.detected) {
          sendPlaybackEvent(state.detected, state.video, true);
          sendResponse({ ok: true, detected: state.detected });
        } else {
          sendResponse({ ok: false, error: 'No episode detected on this tab.' });
        }
        return true;
      }
      return false;
    });
  } catch {
    // ignore
  }
})();

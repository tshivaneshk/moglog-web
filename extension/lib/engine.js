/* Moglog watch-session engine: pure logic, no chrome.* calls, fully unit-testable.
 *
 * Content scripts are "sensors": they report what they see (title, S/E, video state) every few seconds.
 * The background worker feeds each report into applyReport() and asks evaluate() whether the episode
 * has been watched "enough" to be logged, according to the user's chosen mode.
 */
(function (root) {
  'use strict';

  const MODES = ['instant', 'engaged', 'finished'];
  const DEFAULT_MODE = 'engaged';

  const T = {
    engagedPlayedSec: 120, // actually playing for 2 minutes ...
    engagedQuickPct: 25, // ... or 25% in (and at least 20s) for short episodes
    engagedMinSec: 20,
    finishedPct: 85,
    dwellEngagedSec: 150, // no <video> visible (cross-origin player): time on a watch page
    dwellFinishedSec: 900,
    maxGapMs: 6000, // never credit more than one poll interval per report
    staleMissCount: 6 // consecutive "nothing detected" reports before a session is dropped
  };

  function keyOf(d) {
    return `${d.normalizedTitle}|s${d.season}|e${d.episode}`;
  }

  function newSession(detected, frameId, now) {
    return {
      key: keyOf(detected),
      title: detected.title,
      normalizedTitle: detected.normalizedTitle,
      season: detected.season,
      episode: detected.episode,
      confidence: detected.confidence || 0,
      sourceDomain: detected.sourceDomain || '',
      ownerFrame: frameId,
      startedAt: now,
      lastSeenAt: now,
      playedMs: 0,
      dwellMs: 0,
      maxPct: 0,
      durationSec: 0,
      hasVideo: false,
      playing: false,
      videoFrame: null,
      playerContext: false,
      logged: false,
      loggedAt: 0,
      misses: 0,
      lastAt: {}
    };
  }

  /**
   * report: { frameId, isTop, detected|null, video|null, playerContext, visible }
   * Returns the next session (or null). Does not mutate the input.
   */
  function applyReport(prev, report, now) {
    let s = prev ? { ...prev, lastAt: { ...prev.lastAt } } : null;
    const { frameId, isTop, detected, video } = report;

    if (!detected) {
      if (s && (frameId === s.ownerFrame || isTop)) {
        s.misses += 1;
        s.playing = false;
        if (s.misses >= T.staleMissCount) return null;
      }
      return s;
    }

    const key = keyOf(detected);
    if (!s) {
      s = newSession(detected, frameId, now);
    } else if (s.key !== key) {
      // A different episode: only the top frame or the frame that owns the session may switch it.
      if (isTop || frameId === s.ownerFrame) s = newSession(detected, frameId, now);
      else return s;
    } else if (isTop && s.ownerFrame !== frameId) {
      s.ownerFrame = frameId;
    }

    s.misses = 0;
    s.lastSeenAt = now;
    s.confidence = Math.max(s.confidence, detected.confidence || 0);
    if (report.playerContext) s.playerContext = true;

    const prevAt = s.lastAt[frameId];
    s.lastAt[frameId] = now;
    const gap = prevAt ? Math.min(Math.max(0, now - prevAt), T.maxGapMs) : 0;

    if (video && !video.shortClip) {
      s.hasVideo = true;
      s.playerContext = true;
      // Several frames can hold a <video> (player + ad/preview frames). Only one frame earns watch time:
      // the first one, until it has been silent for 10s.
      const ownerQuiet = s.videoFrame === null || now - (s.lastAt[s.videoFrame] || 0) > 10000 || s.videoFrame === frameId;
      if (ownerQuiet || s.videoFrame === frameId) {
        const switched = s.videoFrame !== frameId;
        s.videoFrame = frameId;
        s.playing = !video.paused;
        if (!video.paused && !switched) s.playedMs += gap;
        s.maxPct = Math.max(s.maxPct, Math.min(100, Math.floor(video.progressPct || 0)));
        if (video.duration > 0) s.durationSec = video.duration;
      }
    } else if (!video && s.playerContext && report.visible && isTop && !s.hasVideo) {
      s.dwellMs += gap;
    }
    return s;
  }

  function watchedSeconds(s) {
    return s.hasVideo ? s.playedMs / 1000 : s.dwellMs / 1000;
  }

  /** { log: boolean, fraction: 0..1, remainingSec: number|null, label: string } */
  function evaluate(s, mode) {
    const m = MODES.includes(mode) ? mode : DEFAULT_MODE;
    if (!s) return { log: false, fraction: 0, remainingSec: null, label: '' };
    if (s.logged) return { log: false, fraction: 1, remainingSec: 0, label: 'Logged' };

    if (m === 'instant') {
      const ok = s.hasVideo || s.playerContext || s.confidence >= 0.9;
      return { log: ok, fraction: ok ? 1 : 0, remainingSec: 0, label: 'Logging immediately' };
    }

    const secs = watchedSeconds(s);
    if (m === 'finished') {
      if (s.hasVideo) {
        const fraction = Math.min(1, s.maxPct / T.finishedPct);
        return { log: s.maxPct >= T.finishedPct, fraction, remainingSec: null, label: `Logs at ${T.finishedPct}%` };
      }
      const fraction = Math.min(1, secs / T.dwellFinishedSec);
      return {
        log: secs >= T.dwellFinishedSec,
        fraction,
        remainingSec: Math.max(0, Math.ceil(T.dwellFinishedSec - secs)),
        label: 'Logs near the end'
      };
    }

    // engaged
    if (s.hasVideo) {
      const byTime = secs >= T.engagedPlayedSec;
      const byPct = s.maxPct >= T.engagedQuickPct && secs >= T.engagedMinSec;
      const fraction = Math.min(1, Math.max(secs / T.engagedPlayedSec, byPct ? 1 : 0));
      return {
        log: byTime || byPct,
        fraction,
        remainingSec: Math.max(0, Math.ceil(T.engagedPlayedSec - secs)),
        label: 'Logs after about 2 min of playback'
      };
    }
    const fraction = Math.min(1, secs / T.dwellEngagedSec);
    return {
      log: secs >= T.dwellEngagedSec,
      fraction,
      remainingSec: Math.max(0, Math.ceil(T.dwellEngagedSec - secs)),
      label: 'Logs after a few minutes on the page'
    };
  }

  const api = { MODES, DEFAULT_MODE, THRESHOLDS: T, keyOf, newSession, applyReport, evaluate, watchedSeconds };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.MoglogEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

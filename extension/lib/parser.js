/* eslint-disable no-undef */
(function (root) {
  'use strict';

  const SITE_SUFFIX_PATTERNS = [
    /\s*[-|–—·•]\s*(netflix|prime video|amazon prime video|disney\+?|hotstar|jiohotstar|crunchyroll|rakuten viki|viki|hulu|max|apple tv\+?|youtube|netmirror|netfree\d*|animeio|hianime|aniwatch|zoro|9anime|aniwave|gogoanime|dramacool|kissasian|myasiantv|watchasian|bilibili|iqiyi|wetv|plex|stremio)\b.*$/i,
    /\s*\|\s*watch\s+online.*$/i,
    /\s*[-|–—]\s*watch\s+.*online.*$/i,
    /\s*(english\s+sub(?:bed)?|eng\s+sub|subbed|dubbed|full\s+episode|hd\s+free|free\s+online|online\s+free).*$/i
  ];

  const LEADING_NOISE_PATTERNS = [
    /^watch\s+/i,
    /^streaming\s+/i,
    /^play\s+/i,
    /^\(\d+\)\s*/, // e.g. "(1) YouTube notification count"
    /^(?:home|anime|series|tv\s*series|dramas?|movies?)\s*[/>»›|·•]+\s*/i, // Breadcrumb with separator
    /^(?:Home|HOME|home)\s+(?=[A-Z\u00C0-\u024F\u3040-\u30FF\uAC00-\uD7AF\u4E00-\u9FFF].*(?::|\s+[A-Z]))/ // Breadcrumb "Home Naruto: Shippuden"
  ];

  function sanitizeText(raw, maxLen) {
    if (typeof raw !== 'string') return '';
    return raw
      .replace(/[\u0000-\u001F\u007F]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, maxLen || 200);
  }

  function stripNoiseFromTitle(raw) {
    let s = sanitizeText(raw, 260);
    if (!s) return '';
    for (const re of LEADING_NOISE_PATTERNS) {
      s = s.replace(re, '');
    }
    for (const re of SITE_SUFFIX_PATTERNS) {
      s = s.replace(re, '');
    }
    // Remove trailing separators or empty parens
    s = s.replace(/\s*\(\s*(?:tv|series|kdrama|k-drama|anime|sub|dub|eng\s*sub|\d{4})\s*\)\s*$/i, '');
    s = s.replace(/[\s\-–—:|·•]+$/g, '').trim();
    return sanitizeText(s, 200);
  }

  function normalizeTitleKey(title) {
    return sanitizeText(title, 200)
      .toLowerCase()
      .replace(/['’`]/g, '')
      .replace(/[^a-z0-9\u00C0-\u024F\u3040-\u30FF\uAC00-\uD7AF\u4E00-\u9FFF]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function parseSeasonNumberFromText(text) {
    if (!text) return null;
    // "S02", "S2", "Season 2", "2nd Season", "3rd Season", "Part 2"
    const m1 = text.match(/\b(?:season|s)\s*0?(\d{1,2})\b/i);
    if (m1) return clampInt(parseInt(m1[1], 10), 1, 99);
    const m2 = text.match(/\b(\d{1,2})(?:st|nd|rd|th)\s+season\b/i);
    if (m2) return clampInt(parseInt(m2[1], 10), 1, 99);
    return null;
  }

  function clampInt(n, min, max) {
    if (!Number.isFinite(n)) return min;
    return Math.min(max, Math.max(min, Math.floor(n)));
  }

  const INVALID_TITLES = new Set([
    'episode',
    'episodes',
    'season',
    'seasons',
    'player',
    'video',
    'watch',
    'stream',
    'streaming',
    'home',
    'next',
    'previous',
    'prev',
    'play',
    'pause',
    'sub',
    'dub',
    'hd',
    'sd',
    'cc',
    'audio',
    'subtitle',
    'subtitles',
    'netmirror',
    'netflix'
  ]);

  function isValidShowTitle(title) {
    if (typeof title !== 'string') return false;
    const t = title.trim();
    if (t.length < 2) return false;
    // Reject purely numeric / age-rating / badge strings like "18", "18+", "+18", "01", "S1 E18"
    const letters = t.match(/[A-Za-z\u00C0-\u024F\u3040-\u30FF\uAC00-\uD7AF\u4E00-\u9FFF]/g);
    if (!letters || letters.length < 2) return false;
    if (/^(?:s\d{1,2}\s*[•·:\-]?\s*)?e(?:p(?:isode)?)?\.?\s*\d{1,4}$/i.test(t)) return false;
    if (INVALID_TITLES.has(t.toLowerCase())) return false;
    return true;
  }

  /**
   * Attempts to extract { title, season, episode } from a candidate string.
   * Supports S01E05, S1 · E5, Season 2 Episode 12, Episode 14, Ep. 7, #12, and URL slugs.
   */
  function parseCandidateString(raw) {
    const cleaned = stripNoiseFromTitle(raw);
    if (!cleaned) return null;

    // Pattern 0: Leading badge format, e.g.
    //   "S1 • E17 A Korean Odyssey – Episode 17"
    //   "S1 • E1 When Life Gives You Tangerines – Spring in a Heartbeat"
    //   "S1 • E17A Korean Odyssey –Episode 17"
    let m = cleaned.match(
      /^(?:S(\d{1,2})\s*[:.\-·•]?\s*E(?:p(?:isode)?)?\.?\s*(\d{1,4}))(?:[\s\-–—:|·•]+|(?=[A-Za-z\u00C0-\u024F\u3040-\u30FF\uAC00-\uD7AF\u4E00-\u9FFF]))(.+)$/i
    );
    if (m) {
      const season = clampInt(parseInt(m[1], 10), 1, 99);
      const episode = clampInt(parseInt(m[2], 10), 1, 9999);
      // Strip trailing "– Episode 17" OR " – <Episode Title>" after en-dash / em-dash / spaced hyphen
      let rest = m[3].replace(/(?:[\s\-–—:|·•]+)(?:Episode|Ep\.?)\s*#?\s*\d{1,4}\b.*$/i, '');
      rest = rest.replace(/\s+[–—]\s+.+$/, '').replace(/\s+-\s+.+$/, '');
      const title = stripNoiseFromTitle(rest);
      if (isValidShowTitle(title)) {
        return { title, season, episode, confidence: 0.98 };
      }
    }

    // Pattern 1: "Show Name S02E05" / "Show Name S2 E5" / "Show Name S02 · E05" / "Show Name 2x05"
    m = cleaned.match(
      /^(.+?)(?:[\s\-–—:|·•]+)?(?:S(\d{1,2})\s*[:.\-·•]?\s*E(?:p(?:isode)?)?\.?\s*(\d{1,4})|(\d{1,2})x(\d{1,4}))(?:\b.*)?$/i
    );
    if (m) {
      const title = stripNoiseFromTitle(m[1]);
      const season = clampInt(parseInt(m[2] || m[4], 10), 1, 99);
      const episode = clampInt(parseInt(m[3] || m[5], 10), 1, 9999);
      if (isValidShowTitle(title)) {
        return { title, season, episode, confidence: 0.96 };
      }
    }

    // Pattern 2: "Show Name Season 2 Episode 12" / "Show Name 2nd Season - Episode 17"
    m = cleaned.match(
      /^(.+?)(?:[\s\-–—:|·•]+)(?:Season\s*(\d{1,2})|(\d{1,2})(?:st|nd|rd|th)\s+Season)(?:[\s\-–—:|·•,]+)(?:Episode|Ep\.?)\s*(\d{1,4})(?:\b.*)?$/i
    );
    if (m) {
      const title = stripNoiseFromTitle(m[1]);
      const season = clampInt(parseInt(m[2] || m[3], 10), 1, 99);
      const episode = clampInt(parseInt(m[4], 10), 1, 9999);
      if (isValidShowTitle(title)) {
        return { title, season, episode, confidence: 0.95 };
      }
    }

    // Pattern 3: "Show Name Episode 14" / "Show Name - Ep. 14" / "Show Name Ep 5"
    m = cleaned.match(
      /^(.+?)(?:[\s\-–—:|·•]+)(?:Episode|Ep\.?)\s*#?\s*(\d{1,4})(?:\b.*)?$/i
    );
    if (m) {
      let rawTitle = stripNoiseFromTitle(m[1]);
      const embeddedSeason = parseSeasonNumberFromText(rawTitle);
      if (embeddedSeason) {
        rawTitle = rawTitle
          .replace(/(?:[\s\-–—:]+)?(?:Season\s*\d{1,2}|\d{1,2}(?:st|nd|rd|th)\s+Season)\s*$/i, '')
          .trim();
      }
      const episode = clampInt(parseInt(m[2], 10), 1, 9999);
      const finalTitle = stripNoiseFromTitle(rawTitle);
      if (isValidShowTitle(finalTitle)) {
        return {
          title: finalTitle,
          season: embeddedSeason || 1,
          episode,
          confidence: 0.9
        };
      }
    }

    // Pattern 4: "Show Name - 12" (common on anime players when title ends with bare episode number)
    m = cleaned.match(/^(.+?)\s+[-–—]\s+(\d{1,3})$/);
    if (m) {
      const num = parseInt(m[2], 10);
      // Avoid confusing years like 2024 or 1999 with episode numbers
      if (num >= 1 && num <= 500) {
        let rawTitle = stripNoiseFromTitle(m[1]);
        const embeddedSeason = parseSeasonNumberFromText(rawTitle);
        if (embeddedSeason) {
          rawTitle = rawTitle
            .replace(/(?:[\s\-–—:]+)?(?:Season\s*\d{1,2}|\d{1,2}(?:st|nd|rd|th)\s+Season)\s*$/i, '')
            .trim();
        }
        const finalTitle = stripNoiseFromTitle(rawTitle);
        if (isValidShowTitle(finalTitle)) {
          return {
            title: finalTitle,
            season: embeddedSeason || 1,
            episode: num,
            confidence: 0.72
          };
        }
      }
    }

    return null;
  }

  /**
   * Parses episode/season hints from a URL path or query string (never stored, only parsed locally).
   */
  function parseFromUrl(urlString) {
    if (typeof urlString !== 'string' || !urlString) return null;
    try {
      const u = new URL(urlString);
      const path = decodeURIComponent(u.pathname || '');
      const epParam =
        u.searchParams.get('ep') ||
        u.searchParams.get('episode') ||
        u.searchParams.get('e');
      const seasonParam =
        u.searchParams.get('season') || u.searchParams.get('s');

      // Check slug like /watch/solo-leveling-season-2-episode-8 or /solo-leveling-episode-12
      const slug = path
        .replace(/^\/(?:watch|video|videos|tv|series|drama|anime|play|episode)\//i, '')
        .replace(/\/+$/, '')
        .replace(/[-_]+/g, ' ')
        .trim();

      const fromSlug = parseCandidateString(slug);
      if (fromSlug) {
        return {
          title: fromSlug.title,
          season: seasonParam ? clampInt(parseInt(seasonParam, 10), 1, 99) : fromSlug.season,
          episode: epParam ? clampInt(parseInt(epParam, 10), 1, 9999) : fromSlug.episode,
          confidence: 0.8
        };
      }

      if (epParam && /^\d{1,4}$/.test(epParam)) {
        const epNum = clampInt(parseInt(epParam, 10), 1, 9999);
        const seasonNum =
          seasonParam && /^\d{1,2}$/.test(seasonParam)
            ? clampInt(parseInt(seasonParam, 10), 1, 99)
            : parseSeasonNumberFromText(slug) || 1;
        const cleanSlug = slug
          .replace(/(?:\s+)?(?:season\s*\d{1,2}|\d{1,2}(?:st|nd|rd|th)\s+season)/i, '')
          .replace(/\b\d{4,}\b/g, '') // drop numeric IDs at end of slug
          .trim();
        if (cleanSlug.length >= 2) {
          return {
            title: stripNoiseFromTitle(cleanSlug),
            season: seasonNum,
            episode: epNum,
            confidence: 0.78
          };
        }
      }
      return null;
    } catch {
      return null;
    }
  }

  /**
   * Main detection entry point combining signals from a streaming page:
   * { hostname, url, documentTitle, ogTitle, mediaSessionTitle, mediaSessionAlbum, domTitle, domSubtitle, activeEpisodeText }
   */
  function detectEpisodeFromSignals(signals) {
    if (!signals || typeof signals !== 'object') return null;

    const hostname = sanitizeText(signals.hostname || '', 120).toLowerCase();

    // 0. Live video player overlay takes highest priority (prevents stale background DOM cards from winning)
    if (signals.playerOverlayText) {
      const overlayParsed = parseCandidateString(signals.playerOverlayText);
      if (overlayParsed) {
        return {
          title: overlayParsed.title,
          normalizedTitle: normalizeTitleKey(overlayParsed.title),
          season: overlayParsed.season,
          episode: overlayParsed.episode,
          sourceDomain: hostname,
          confidence: overlayParsed.confidence
        };
      }
    }

    // 1. Combine structured title + subtitle pairs (Netflix, Prime, Disney+, Hotstar, Crunchyroll)
    const structuredPairs = [
      [signals.mediaSessionAlbum, signals.mediaSessionTitle],
      [signals.domTitle, signals.domSubtitle],
      [signals.domTitle, signals.activeEpisodeText],
      [signals.ogTitle, signals.activeEpisodeText]
    ];

    for (const [primary, secondary] of structuredPairs) {
      const p = stripNoiseFromTitle(primary || '');
      const s = sanitizeText(secondary || '', 200);
      if (p && s && isValidShowTitle(p)) {
        // Check if secondary itself contains S/E info
        const combined = parseCandidateString(`${p} ${s}`);
        if (combined) {
          return {
            title: combined.title,
            normalizedTitle: normalizeTitleKey(combined.title),
            season: combined.season,
            episode: combined.episode,
            sourceDomain: hostname,
            confidence: Math.min(0.99, combined.confidence + 0.02)
          };
        }
        // Check if secondary is just an episode number like "Episode 7" or "Ep 7" or "7"
        const epOnly = s.match(/^(?:(?:s(?:eason)?\s*0?(\d{1,2})\s*[:.\-·•]?\s*)?(?:e(?:p(?:isode)?)?\.?\s*)?(\d{1,4}))(?:\b.*)?$/i);
        if (epOnly) {
          const embeddedSeason = parseSeasonNumberFromText(p);
          const cleanTitle = stripNoiseFromTitle(
            p
              .replace(/(?:[\s\-–—:]+)?(?:Season\s*\d{1,2}|\d{1,2}(?:st|nd|rd|th)\s+Season)\s*$/i, '')
              .trim()
          );
          if (isValidShowTitle(cleanTitle || p)) {
            const season = epOnly[1]
              ? clampInt(parseInt(epOnly[1], 10), 1, 99)
              : embeddedSeason || 1;
            const episode = clampInt(parseInt(epOnly[2], 10), 1, 9999);
            return {
              title: cleanTitle || p,
              normalizedTitle: normalizeTitleKey(cleanTitle || p),
              season,
              episode,
              sourceDomain: hostname,
              confidence: 0.94
            };
          }
        }
      }
    }

    // 2. Single-string candidates in priority order
    const singleCandidates = [
      signals.mediaSessionTitle,
      signals.domTitle,
      signals.ogTitle,
      signals.documentTitle
    ];

    for (const cand of singleCandidates) {
      const parsed = parseCandidateString(cand || '');
      if (parsed) {
        return {
          title: parsed.title,
          normalizedTitle: normalizeTitleKey(parsed.title),
          season: parsed.season,
          episode: parsed.episode,
          sourceDomain: hostname,
          confidence: parsed.confidence
        };
      }
    }

    // 3. Fallback: URL path / query parameter (e.g. animeio.to/watch/solo-leveling-season-2?ep=8)
    const fromUrl = parseFromUrl(signals.url || '');
    if (fromUrl) {
      // Prefer cleaner DOM/OG title if available and non-generic
      const betterTitle = stripNoiseFromTitle(
        signals.domTitle || signals.ogTitle || signals.mediaSessionTitle || ''
      );
      const finalTitle =
        betterTitle &&
        betterTitle.length >= 2 &&
        betterTitle.length <= 100 &&
        !/^(home|watch|player|video|stream)/i.test(betterTitle)
          ? betterTitle.replace(
              /(?:[\s\-–—:]+)?(?:Season\s*\d{1,2}|\d{1,2}(?:st|nd|rd|th)\s+Season)\s*$/i,
              ''
            ).trim()
          : fromUrl.title;
      return {
        title: stripNoiseFromTitle(finalTitle || fromUrl.title),
        normalizedTitle: normalizeTitleKey(finalTitle || fromUrl.title),
        season: fromUrl.season,
        episode: fromUrl.episode,
        sourceDomain: hostname,
        confidence: fromUrl.confidence
      };
    }

    return null;
  }

  /**
   * Converts a user-entered domain or URL into a safe Chrome MV3 origin pattern (`https://example.com/*`).
   * Rejects non-http(s) protocols, localhost/private IPs unless explicit localhost, and invalid hosts.
   */
  function normalizeUserSiteOrigin(input) {
    if (typeof input !== 'string') return null;
    let trimmed = input.trim();
    if (!trimmed) return null;
    if (!/^https?:\/\//i.test(trimmed)) {
      trimmed = `https://${trimmed}`;
    }
    try {
      const u = new URL(trimmed);
      if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
      const host = u.hostname.toLowerCase();
      if (!host || (!host.includes('.') && host !== 'localhost')) return null;
      if (u.protocol === 'http:' && host !== 'localhost' && host !== '127.0.0.1') {
        // Upgrade plain HTTP domains to HTTPS by default for safety
        return {
          originPattern: `https://${host}/*`,
          hostname: host,
          displayOrigin: `https://${host}`
        };
      }
      const portPart = u.port ? `:${u.port}` : '';
      return {
        originPattern: `${u.protocol}//${host}${portPart}/*`,
        hostname: host,
        displayOrigin: `${u.protocol}//${host}${portPart}`
      };
    } catch {
      return null;
    }
  }


  // ---- Site scope helpers (registrable-domain wildcard approvals) -------------------------------
  const TWO_PART_SUFFIXES = new Set([
    'co.uk', 'org.uk', 'ac.uk', 'gov.uk', 'com.au', 'net.au', 'org.au', 'co.nz', 'co.in', 'net.in',
    'org.in', 'co.jp', 'or.jp', 'ne.jp', 'co.kr', 'or.kr', 'com.br', 'com.mx', 'com.tr', 'com.sg',
    'com.hk', 'com.tw', 'com.ph', 'co.id', 'co.za', 'com.ar', 'com.co', 'com.pk', 'com.bd', 'com.my'
  ]);

  function isIpHost(host) {
    return /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host) || host.includes(':');
  }

  /** "www.netflix.com" -> "netflix.com", "a.b.example.co.uk" -> "example.co.uk"; null for bare suffixes. */
  function registrableDomain(host) {
    if (typeof host !== 'string') return null;
    const h = host.toLowerCase().replace(/\.$/, '');
    const parts = h.split('.');
    if (parts.length < 2) return null;
    const last2 = parts.slice(-2).join('.');
    if (TWO_PART_SUFFIXES.has(last2)) return parts.length >= 3 ? parts.slice(-3).join('.') : null;
    return last2;
  }

  /** Does an approved match pattern (exact or `*.` wildcard) cover this hostname? */
  function patternCoversHost(pattern, host) {
    if (typeof pattern !== 'string' || typeof host !== 'string') return false;
    const m = pattern.match(/^https?:\/\/([^/]+)\/\*$/);
    if (!m) return false;
    const patHost = m[1].replace(/:\d+$/, '').toLowerCase();
    const h = host.toLowerCase();
    if (patHost.startsWith('*.')) {
      const base = patHost.slice(2);
      return h === base || h.endsWith('.' + base);
    }
    return patHost === h;
  }

  /** Find the approved pattern (if any) that covers a hostname. */
  function findCoveringPattern(patterns, host) {
    return (Array.isArray(patterns) ? patterns : []).find((p) => patternCoversHost(p, host)) || null;
  }

  /**
   * Same as normalizeUserSiteOrigin but approves the whole site (apex + all subdomains) so that
   * www./m./player. variants and mirror redirects keep working. IPs/localhost stay exact.
   */
  function normalizeUserSiteScope(input) {
    const base = normalizeUserSiteOrigin(input);
    if (!base) return null;
    if (base.hostname === 'localhost' || isIpHost(base.hostname)) return base;
    const reg = registrableDomain(base.hostname);
    if (!reg) return null;
    return { originPattern: `https://*.${reg}/*`, hostname: reg, displayOrigin: `https://${reg}`, wildcard: true };
  }

  function formatPatternLabel(pattern) {
    return String(pattern || '').replace(/^https?:\/\//, '').replace(/\/\*$/, '').replace(/^\*\./, '');
  }

  const api = {
    sanitizeText,
    stripNoiseFromTitle,
    normalizeTitleKey,
    parseCandidateString,
    parseFromUrl,
    detectEpisodeFromSignals,
    normalizeUserSiteOrigin,
    normalizeUserSiteScope,
    registrableDomain,
    patternCoversHost,
    findCoveringPattern,
    formatPatternLabel
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.MoglogParser = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);

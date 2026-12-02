import type { Drama, DramaStatus } from '../types/models';

const PROTOCOL = 'moglog-ext-v1';

export interface ExtensionWatchEvent {
  id: string;
  title: string;
  season: number;
  episode: number;
  progressPct: number;
  sourceDomain: string;
  watchedAt: number;
}

function normalizeTitle(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9\u00C0-\u024F\u3040-\u30FF\uAC00-\uD7AF\u4E00-\u9FFF]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function sanitizeExtensionEvents(raw: unknown): ExtensionWatchEvent[] {
  if (!Array.isArray(raw)) return [];
  const out: ExtensionWatchEvent[] = [];
  const seen = new Set<string>();

  for (const item of raw.slice(0, 50)) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const id = typeof rec.id === 'string' ? rec.id.trim().slice(0, 80) : '';
    const title = typeof rec.title === 'string' ? rec.title.replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, 200) : '';
    const letterCount = (title.match(/[A-Za-z\u00C0-\u024F\u3040-\u30FF\uAC00-\uD7AF\u4E00-\u9FFF]/g) || []).length;
    if (!id || title.length < 2 || letterCount < 2 || seen.has(id)) continue;
    seen.add(id);

    const season = Math.min(99, Math.max(1, Math.floor(Number(rec.season) || 1)));
    const episode = Math.min(9999, Math.max(1, Math.floor(Number(rec.episode) || 1)));
    const progressPct = Math.min(100, Math.max(0, Math.floor(Number(rec.progressPct) || 100)));
    const sourceDomain =
      typeof rec.sourceDomain === 'string'
        ? rec.sourceDomain.trim().toLowerCase().replace(/[^a-z0-9.-]/g, '').slice(0, 120)
        : '';
    const watchedAt = Number.isFinite(Number(rec.watchedAt)) ? Number(rec.watchedAt) : Date.now();

    out.push({ id, title, season, episode, progressPct, sourceDomain, watchedAt });
  }

  return out;
}

export function matchDramaForExtensionEvent(
  dramas: Drama[],
  event: ExtensionWatchEvent
): Drama | null {
  const target = normalizeTitle(event.title);
  if (!target) return null;

  const active = dramas.filter((d) => !d.isDeleted);

  // 1. Exact normalized title match
  for (const d of active) {
    if (normalizeTitle(d.title) === target) return d;
  }

  // 2. Safe containment match (only when both sides are >= 5 chars to prevent false hits)
  if (target.length >= 5) {
    for (const d of active) {
      const dt = normalizeTitle(d.title);
      if (dt.length >= 5 && (dt.includes(target) || target.includes(dt))) {
        return d;
      }
    }
  }

  return null;
}

export function applyExtensionEventToDrama(
  drama: Drama,
  event: ExtensionWatchEvent
): Drama | null {
  const nextEp =
    drama.totalEpisodes > 0
      ? Math.min(drama.totalEpisodes, Math.max(drama.episodesWatched, event.episode))
      : Math.max(drama.episodesWatched, event.episode);
  const nextSeason = Math.max(drama.currentSeason || 1, event.season);

  // Skip no-op updates if episode & season did not advance
  if (nextEp === drama.episodesWatched && nextSeason === (drama.currentSeason || 1)) {
    return null;
  }

  const nextStatus: DramaStatus =
    drama.totalEpisodes > 0 && nextEp >= drama.totalEpisodes
      ? 'Done'
      : drama.status === 'Planned'
        ? 'Watching'
        : drama.status;

  const now = Date.now();
  return {
    ...drama,
    status: nextStatus,
    episodesWatched: nextEp,
    currentEpisode: nextEp,
    currentSeason: nextSeason,
    updatedAt: now,
    completedAt: nextStatus === 'Done' ? drama.completedAt || now : drama.completedAt
  };
}

function hashTitleToLocalId(title: string): number {
  const norm = normalizeTitle(title);
  let h = 2166136261;
  for (let i = 0; i < norm.length; i++) {
    h ^= norm.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return -100000 - ((h >>> 0) % 900000000);
}

export function pickBestTmdbMatch(candidates: Drama[], targetTitle: string): Drama | null {
  const target = normalizeTitle(targetTitle);
  if (!target || candidates.length === 0) return null;

  // 1. Exact normalized title match
  for (const c of candidates) {
    if (normalizeTitle(c.title) === target) return c;
  }

  // 2. Containment match (when both sides are >= 4 chars)
  if (target.length >= 4) {
    for (const c of candidates) {
      const ct = normalizeTitle(c.title);
      if (ct.length >= 4 && (ct.includes(target) || target.includes(ct))) {
        return c;
      }
    }
  }

  // 3. Token overlap (>= 60% of query words present in candidate title)
  const targetTokens = target.split(' ').filter((w) => w.length >= 2);
  if (targetTokens.length > 0) {
    let best: Drama | null = null;
    let bestScore = 0;
    for (const c of candidates.slice(0, 8)) {
      const candTokens = new Set(normalizeTitle(c.title).split(' ').filter((w) => w.length >= 2));
      if (candTokens.size === 0) continue;
      let hits = 0;
      for (const t of targetTokens) {
        if (candTokens.has(t)) hits++;
      }
      const score = hits / targetTokens.length;
      if (score >= 0.6 && score > bestScore) {
        bestScore = score;
        best = c;
      }
    }
    if (best) return best;
  }

  return null;
}

export function buildAutoAddedDrama(
  resolved: Drama | null,
  event: ExtensionWatchEvent
): Drama {
  const now = Date.now();
  const totalEpisodes = resolved?.totalEpisodes || 0;
  const ep =
    totalEpisodes > 0 ? Math.min(totalEpisodes, Math.max(1, event.episode)) : Math.max(1, event.episode);
  const season = Math.max(1, event.season || 1);
  const status: DramaStatus = totalEpisodes > 0 && ep >= totalEpisodes ? 'Done' : 'Watching';

  if (resolved) {
    return {
      ...resolved,
      status,
      episodesWatched: ep,
      currentEpisode: ep,
      currentSeason: season,
      isDeleted: false,
      deletedAt: 0,
      addedAt: now,
      updatedAt: now,
      completedAt: status === 'Done' ? now : 0
    };
  }

  return {
    id: hashTitleToLocalId(event.title),
    title: event.title,
    overview: '',
    rating: 0,
    posterPath: '',
    status,
    episodesWatched: ep,
    totalEpisodes: 0,
    isDeleted: false,
    addedAt: now,
    updatedAt: now,
    completedAt: 0,
    myRating: 0,
    notes: '',
    tags: '',
    genres: '',
    releaseYear: 0,
    totalSeasons: season,
    currentSeason: season,
    currentEpisode: ep,
    nextEpisodeAirDate: null,
    nextEpisodeNumber: 0,
    nextSeasonNumber: 0,
    deletedAt: 0
  };
}

export interface ExtensionSyncOptions {
  autoAddNewShows: boolean;
}

export function subscribeToExtensionBridge(handlers: {
  onEvents: (
    events: ExtensionWatchEvent[],
    options: ExtensionSyncOptions
  ) => Promise<string[]> | string[];
  onHello?: (version: string) => void;
}): () => void {
  let queue: Promise<void> = Promise.resolve();
  // Dedupe resent event IDs if the bridge retries before an ACK completes
  const ackedIds = new Set<string>();

  const onMessage = (event: MessageEvent) => {
    if (event.source !== window) return;
    if (event.origin !== window.location.origin) return;
    const data = event.data;
    if (!data || typeof data !== 'object' || data.protocol !== PROTOCOL) return;

    if (data.type === 'MOGLOG_EXT_HELLO') {
      const version = typeof data.version === 'string' ? data.version.slice(0, 32) : '2.0.0';
      handlers.onHello?.(version);
      return;
    }

    if (data.type === 'MOGLOG_EXT_SYNC_EVENTS') {
      const sanitized = sanitizeExtensionEvents(data.events);
      if (sanitized.length === 0) return;
      const autoAddNewShows = data.autoAddNewShows !== false;

      queue = queue
        .then(async () => {
          const fresh = sanitized.filter((e) => !ackedIds.has(e.id));
          const alreadyAcked = sanitized.filter((e) => ackedIds.has(e.id)).map((e) => e.id);
          const newlyAcked =
            fresh.length > 0 ? await handlers.onEvents(fresh, { autoAddNewShows }) : [];
          for (const id of newlyAcked) ackedIds.add(id);
          // Bound memory to last 300 IDs
          if (ackedIds.size > 300) {
            const oldest = ackedIds.values().next().value;
            if (oldest) ackedIds.delete(oldest);
          }
          const ackIds = Array.from(new Set([...alreadyAcked, ...newlyAcked]));
          if (ackIds.length > 0) {
            window.postMessage(
              {
                type: 'MOGLOG_EXT_ACK',
                protocol: PROTOCOL,
                eventIds: ackIds
              },
              window.location.origin
            );
          }
        })
        .catch(() => {
          // Keep bridge queue healthy if a lookup fails
        });
    }
  };

  window.addEventListener('message', onMessage);

  // Notify the extension content bridge that Moglog Web is hydrated and ready
  window.postMessage(
    {
      type: 'MOGLOG_WEB_READY',
      protocol: PROTOCOL
    },
    window.location.origin
  );

  return () => {
    window.removeEventListener('message', onMessage);
  };
}

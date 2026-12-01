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
    if (!id || title.length < 2 || seen.has(id)) continue;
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

export function subscribeToExtensionBridge(handlers: {
  onEvents: (events: ExtensionWatchEvent[]) => string[];
}): () => void {
  const onMessage = (event: MessageEvent) => {
    if (event.source !== window) return;
    if (event.origin !== window.location.origin) return;
    const data = event.data;
    if (!data || typeof data !== 'object' || data.protocol !== PROTOCOL) return;

    if (data.type === 'MOGLOG_EXT_SYNC_EVENTS') {
      const sanitized = sanitizeExtensionEvents(data.events);
      if (sanitized.length === 0) return;
      const ackIds = handlers.onEvents(sanitized);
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

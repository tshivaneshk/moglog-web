import { Drama, DramaExtraDetails } from '../types/models';
import { getTmdbCredential } from './storage';

const BASE_URL = 'https://api.themoviedb.org/3';
export const TMDB_IMAGE_BASE = 'https://image.tmdb.org/t/p/';
export const IMAGE_BASE_URL = 'https://image.tmdb.org/t/p/w342';
export const LOGO_BASE_URL = 'https://image.tmdb.org/t/p/w154';

/**
 * Returns optimal TMDB image URL for target size:
 * 'w185' - Ultra-fast compact thumbnails (~20KB)
 * 'w342' - High-performance crisp grid posters (~45KB, 5x faster than w500)
 * 'w500' - High-res hero/detail cards
 * 'w780' - Backdrops
 */
export function getOptimizedPosterUrl(
  path: string | null | undefined,
  size: 'w185' | 'w342' | 'w500' | 'w780' = 'w342'
): string {
  if (!path || typeof path !== 'string' || path.trim() === '') return '';
  const trimmed = path.trim();
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    if (trimmed.includes('/t/p/')) {
      return trimmed.replace(/\/t\/p\/(w[0-9]+|original)\//, `/t/p/${size}/`);
    }
    return trimmed;
  }
  const clean = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return `${TMDB_IMAGE_BASE}${size}${clean}`;
}

const GENRE_MAP: Record<number, string> = {
  10759: 'Action & Adventure',
  28: 'Action',
  12: 'Adventure',
  16: 'Animation',
  35: 'Comedy',
  80: 'Crime',
  99: 'Documentary',
  18: 'Drama',
  10751: 'Family',
  14: 'Fantasy',
  36: 'History',
  27: 'Horror',
  10762: 'Kids',
  10402: 'Music',
  9648: 'Mystery',
  10763: 'News',
  10764: 'Reality',
  10749: 'Romance',
  10765: 'Sci-Fi & Fantasy',
  878: 'Science Fiction',
  10766: 'Soap',
  10767: 'Talk',
  53: 'Thriller',
  10768: 'War & Politics',
  10752: 'War',
  37: 'Western'
};

interface TmdbRawShow {
  id: number;
  name?: string;
  original_name?: string;
  overview?: string;
  vote_average?: number;
  poster_path?: string | null;
  first_air_date?: string;
  genre_ids?: number[];
  genres?: { id: number; name: string }[];
  number_of_episodes?: number;
  number_of_seasons?: number;
  next_episode_to_air?: {
    air_date?: string;
    episode_number?: number;
    season_number?: number;
  } | null;
}

const detailsCache = new Map<number, { timestamp: number; data: DramaExtraDetails }>();
const searchCache = new Map<string, { timestamp: number; data: Drama[] }>();
const showSummaryCache = new Map<number, { timestamp: number; data: Drama }>();
const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const DISCOVER_CACHE_KEY = 'moglog_discover_feed_cache_v1';
const DISCOVER_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const SEARCH_CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour

export function clearTmdbMetadataCache(): void {
  detailsCache.clear();
  searchCache.clear();
  showSummaryCache.clear();
  try {
    localStorage.removeItem(DISCOVER_CACHE_KEY);
  } catch {}
}

async function tmdbFetch<T>(endpoint: string, params: Record<string, string> = {}): Promise<T> {
  const cred = getTmdbCredential();
  if (!cred) {
    throw new Error('TMDB API key not configured');
  }

  const url = new URL(`${BASE_URL}${endpoint}`);
  url.searchParams.set('language', 'en-US');
  for (const [k, v] of Object.entries(params)) {
    url.searchParams.set(k, v);
  }

  const headers: Record<string, string> = {
    Accept: 'application/json'
  };

  if (cred.startsWith('eyJ')) {
    headers.Authorization = `Bearer ${cred}`;
  } else {
    url.searchParams.set('api_key', cred);
  }

  const response = await fetch(url.toString(), { headers });
  if (!response.ok) {
    throw new Error(`TMDB API Error (${response.status})`);
  }
  return (await response.json()) as T;
}

function mapRawToDrama(raw: TmdbRawShow): Drama {
  const year = raw.first_air_date ? parseInt(raw.first_air_date.slice(0, 4), 10) || 0 : 0;
  const genreNames = raw.genres
    ? raw.genres.map((g) => g.name)
    : (raw.genre_ids || []).map((id) => GENRE_MAP[id]).filter(Boolean);

  return {
    id: raw.id,
    title: raw.name || raw.original_name || 'Untitled',
    overview: raw.overview || '',
    rating: Number(raw.vote_average) || 0,
    posterPath: raw.poster_path ? `${IMAGE_BASE_URL}${raw.poster_path}` : '',
    status: 'Planned',
    episodesWatched: 0,
    totalEpisodes: raw.number_of_episodes || 0,
    isDeleted: false,
    addedAt: Date.now(),
    updatedAt: Date.now(),
    completedAt: 0,
    myRating: 0,
    notes: '',
    tags: '',
    genres: genreNames.join(', '),
    releaseYear: year,
    totalSeasons: raw.number_of_seasons || 0,
    currentSeason: 1,
    currentEpisode: 0,
    nextEpisodeAirDate: raw.next_episode_to_air?.air_date || null,
    nextEpisodeNumber: raw.next_episode_to_air?.episode_number || 0,
    nextSeasonNumber: raw.next_episode_to_air?.season_number || 0,
    deletedAt: 0
  };
}

export async function searchTmdbShows(query: string): Promise<Drama[]> {
  const clean = query.trim().toLowerCase();
  if (!clean) return [];
  const now = Date.now();
  const cached = searchCache.get(clean);
  if (cached && now - cached.timestamp < SEARCH_CACHE_TTL_MS) {
    return cached.data;
  }
  const data = await tmdbFetch<{ results?: TmdbRawShow[] }>('/search/tv', {
    query: query.trim()
  });
  const mapped = (data.results || []).map(mapRawToDrama);
  searchCache.set(clean, { timestamp: now, data: mapped });
  mapped.forEach((d) => showSummaryCache.set(d.id, { timestamp: now, data: d }));
  return mapped;
}

export async function fetchDiscoverFeed(forceRefresh = false): Promise<{
  trending: Drama[];
  popular: Drama[];
  airingToday: Drama[];
  onTheAir: Drama[];
}> {
  const now = Date.now();
  if (!forceRefresh) {
    try {
      const rawCached = localStorage.getItem(DISCOVER_CACHE_KEY);
      if (rawCached) {
        const parsed = JSON.parse(rawCached) as {
          timestamp: number;
          feed: {
            trending: Drama[];
            popular: Drama[];
            airingToday: Drama[];
            onTheAir: Drama[];
          };
        };
        if (
          parsed &&
          parsed.feed &&
          parsed.feed.trending?.length > 0 &&
          now - parsed.timestamp < DISCOVER_CACHE_TTL_MS
        ) {
          [
            ...parsed.feed.trending,
            ...parsed.feed.popular,
            ...parsed.feed.airingToday,
            ...parsed.feed.onTheAir
          ].forEach((d) => showSummaryCache.set(d.id, { timestamp: parsed.timestamp, data: d }));
          return parsed.feed;
        }
      }
    } catch {}
  }

  const [trendingRes, popularRes, airingRes, onAirRes] = await Promise.all([
    tmdbFetch<{ results?: TmdbRawShow[] }>('/trending/tv/week'),
    tmdbFetch<{ results?: TmdbRawShow[] }>('/tv/popular'),
    tmdbFetch<{ results?: TmdbRawShow[] }>('/tv/airing_today'),
    tmdbFetch<{ results?: TmdbRawShow[] }>('/tv/on_the_air')
  ]);

  const feed = {
    trending: (trendingRes.results || []).map(mapRawToDrama),
    popular: (popularRes.results || []).map(mapRawToDrama),
    airingToday: (airingRes.results || []).map(mapRawToDrama),
    onTheAir: (onAirRes.results || []).map(mapRawToDrama)
  };

  [...feed.trending, ...feed.popular, ...feed.airingToday, ...feed.onTheAir].forEach((d) =>
    showSummaryCache.set(d.id, { timestamp: now, data: d })
  );

  try {
    localStorage.setItem(DISCOVER_CACHE_KEY, JSON.stringify({ timestamp: now, feed }));
  } catch {}

  return feed;
}

export async function fetchDramaById(id: number): Promise<Drama | null> {
  const cached = showSummaryCache.get(id);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    return cached.data;
  }
  try {
    const raw = await tmdbFetch<TmdbRawShow>(`/tv/${id}`);
    const mapped = mapRawToDrama(raw);
    showSummaryCache.set(id, { timestamp: Date.now(), data: mapped });
    return mapped;
  } catch {
    return null;
  }
}

export async function fetchDramaExtraDetails(id: number): Promise<DramaExtraDetails | null> {
  const cached = detailsCache.get(id);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    return cached.data;
  }

  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const raw = await tmdbFetch<any>(`/tv/${id}`, {
      append_to_response: 'credits,videos,watch/providers,recommendations,reviews'
    });

    const videos: Array<{ site?: string; type?: string; key?: string }> =
      raw.videos?.results || [];
    const trailer =
      videos.find((v) => v.site === 'YouTube' && v.type === 'Trailer') ||
      videos.find((v) => v.site === 'YouTube');

    const cast = ((raw.credits?.cast as Array<Record<string, unknown>>) || [])
      .slice(0, 14)
      .map((c) => ({
        name: String(c.name || ''),
        character: String(c.character || ''),
        profilePath: c.profile_path ? getOptimizedPosterUrl(c.profile_path as string, 'w185') : null
      }));

    const genres = ((raw.genres as Array<{ name: string }>) || []).map((g) => g.name);
    const releaseYear = raw.first_air_date
      ? parseInt(String(raw.first_air_date).slice(0, 4), 10) || 0
      : 0;

    const seasons = ((raw.seasons as Array<Record<string, unknown>>) || [])
      .filter((s) => Number(s.season_number) > 0)
      .map((s) => ({
        seasonNumber: Number(s.season_number),
        name: String(s.name || `Season ${s.season_number}`),
        episodeCount: Number(s.episode_count || 0)
      }));

    // Regional Watch Providers (match user locale country or fallback)
    const providerResults = raw['watch/providers']?.results || {};
    const localeParts = (navigator.language || 'en-US').split('-');
    const userCountry = (localeParts[1] || 'US').toUpperCase();
    
    let matchedRegion = userCountry;
    let isRegionFallback = false;
    let regionBlock = providerResults[userCountry];

    if (!regionBlock) {
      if (providerResults.IN) {
        matchedRegion = 'IN';
        regionBlock = providerResults.IN;
        isRegionFallback = userCountry !== 'IN';
      } else if (providerResults.US) {
        matchedRegion = 'US';
        regionBlock = providerResults.US;
        isRegionFallback = userCountry !== 'US';
      } else if (providerResults.GB) {
        matchedRegion = 'GB';
        regionBlock = providerResults.GB;
        isRegionFallback = userCountry !== 'GB';
      } else {
        const firstKey = Object.keys(providerResults)[0];
        if (firstKey) {
          matchedRegion = firstKey;
          regionBlock = providerResults[firstKey];
          isRegionFallback = userCountry !== firstKey;
        }
      }
    }

    const taggedProviders: Array<{ item: Record<string, unknown>; availability: string }> = [];
    if (regionBlock) {
      (regionBlock.flatrate || []).forEach((p: Record<string, unknown>) => taggedProviders.push({ item: p, availability: 'Stream' }));
      (regionBlock.free || []).forEach((p: Record<string, unknown>) => taggedProviders.push({ item: p, availability: 'Free' }));
      (regionBlock.ads || []).forEach((p: Record<string, unknown>) => taggedProviders.push({ item: p, availability: 'Free with Ads' }));
      (regionBlock.rent || []).forEach((p: Record<string, unknown>) => taggedProviders.push({ item: p, availability: 'Rent' }));
      (regionBlock.buy || []).forEach((p: Record<string, unknown>) => taggedProviders.push({ item: p, availability: 'Buy' }));
    }

    const seenProv = new Set<number>();
    const watchProviders = taggedProviders
      .filter(({ item }) => {
        const pid = Number(item.provider_id);
        if (!pid || seenProv.has(pid)) return false;
        seenProv.add(pid);
        return true;
      })
      .slice(0, 10)
      .map(({ item, availability }) => ({
        id: Number(item.provider_id),
        name: String(item.provider_name || ''),
        logoUrl: item.logo_path ? `${LOGO_BASE_URL}${item.logo_path}` : null,
        link: typeof regionBlock?.link === 'string' ? regionBlock.link : null,
        availabilityType: availability,
        regionCode: matchedRegion,
        isRegionFallback
      }));

    const recommendations = ((raw.recommendations?.results as TmdbRawShow[]) || [])
      .slice(0, 12)
      .map(mapRawToDrama);

    // Reviews from TMDB community
    const rawReviews: Array<Record<string, unknown>> = raw.reviews?.results || [];
    const reviews = rawReviews.slice(0, 10).map((r) => {
      const authorDetails = r.author_details as Record<string, unknown> | undefined;
      let avatar = typeof authorDetails?.avatar_path === 'string' ? authorDetails.avatar_path : null;
      if (avatar && avatar.startsWith('/')) {
        avatar = `${IMAGE_BASE_URL}${avatar}`;
      }
      return {
        id: String(r.id || Math.random()),
        author: String(r.author || 'Viewer'),
        avatarUrl: avatar,
        rating: typeof authorDetails?.rating === 'number' ? authorDetails.rating : null,
        content: String(r.content || ''),
        createdAt: typeof r.created_at === 'string' ? r.created_at.slice(0, 10) : '',
        url: typeof r.url === 'string' ? r.url : ''
      };
    });

    const epRuntimes = Array.isArray(raw.episode_run_time)
      ? raw.episode_run_time.map((r: unknown) => Number(r)).filter((n: number) => Number.isFinite(n) && n > 0)
      : [];
    const avgRuntime =
      epRuntimes.length > 0
        ? Math.round(epRuntimes.reduce((sum: number, n: number) => sum + n, 0) / epRuntimes.length)
        : 0;
    const episodeRuntime =
      avgRuntime ||
      Number(raw.last_episode_to_air?.runtime) ||
      Number(raw.next_episode_to_air?.runtime) ||
      45;

    const details: DramaExtraDetails = {
      trailerKey: trailer?.key || null,
      cast,
      genres,
      releaseYear,
      totalSeasons: Number(raw.number_of_seasons) || 0,
      totalEpisodes: Number(raw.number_of_episodes) || 0,
      episodeRuntime,
      seasons,
      watchProviders,
      recommendations,
      reviews,
      nextEpisodeAirDate: raw.next_episode_to_air?.air_date || null,
      nextEpisodeNumber: Number(raw.next_episode_to_air?.episode_number) || 0,
      nextSeasonNumber: Number(raw.next_episode_to_air?.season_number) || 0
    };

    detailsCache.set(id, { timestamp: Date.now(), data: details });
    return details;
  } catch {
    return null;
  }
}

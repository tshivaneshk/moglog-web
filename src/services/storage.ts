import { get, set } from 'idb-keyval';
import { AppSettings, Drama, Shortcut } from '../types/models';
import { isValidTmdbCredential } from './cryptoEnvelope';

const DRAMAS_KEY = 'moglog_dramas_v2';
const SETTINGS_KEY = 'moglog_settings_v2';
const SHORTCUTS_KEY = 'moglog_shortcuts_v2';
const TMDB_CRED_KEY = 'moglog_tmdb_credential_v2';
const BACKUP_PASS_KEY = 'moglog_backup_passphrase_v2';

export const DEFAULT_SETTINGS: AppSettings = {
  isFirstLaunch: true,
  layoutMode: 'GRID',
  themeMode: 'DARK',
  dynamicPosterTint: true,
  dynamicPosterAccentEnabled: true,
  gridColumns: 3,
  syncFrequency: 'On Every Change',
  lastSyncedAt: 0,
  encryptedCloudBackupEnabled: false,
  episodeRemindersEnabled: false,
  recentSearches: [],
  customProfileImageBase64: '',
  customDisplayName: '',
  watchCircleSharingEnabled: true,
  hiddenFromCircleDramaIds: [],
  topFourFavoriteIds: [],
  customCollections: ['Comfort Shows', 'Weekend Binge', 'Must Watch']
};

export async function loadDramasFromStorage(): Promise<Drama[]> {
  try {
    const stored = await get<Drama[]>(DRAMAS_KEY);
    if (!Array.isArray(stored)) return [];
    // Purge items in Recycle Bin older than 30 days automatically
    const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
    const cleaned = stored.filter(
      (d) => !(d.isDeleted && d.deletedAt > 0 && d.deletedAt < thirtyDaysAgo)
    );
    if (cleaned.length !== stored.length) {
      await set(DRAMAS_KEY, cleaned);
    }
    return cleaned;
  } catch {
    return [];
  }
}

export async function saveDramasToStorage(dramas: Drama[]): Promise<void> {
  await set(DRAMAS_KEY, dramas);
}

export async function loadSettingsFromStorage(): Promise<AppSettings> {
  try {
    const stored = await get<Partial<AppSettings>>(SETTINGS_KEY);
    if (!stored) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...stored };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export async function saveSettingsToStorage(settings: AppSettings): Promise<void> {
  await set(SETTINGS_KEY, settings);
}

export async function loadShortcutsFromStorage(): Promise<Record<number, Shortcut>> {
  try {
    const stored = await get<Record<number, Shortcut>>(SHORTCUTS_KEY);
    return stored || {};
  } catch {
    return {};
  }
}

export async function saveShortcutsToStorage(shortcuts: Record<number, Shortcut>): Promise<void> {
  await set(SHORTCUTS_KEY, shortcuts);
}

export function getTmdbCredential(): string {
  try {
    const raw = localStorage.getItem(TMDB_CRED_KEY) || '';
    return isValidTmdbCredential(raw) ? raw.trim() : '';
  } catch {
    return '';
  }
}

export function setTmdbCredential(key: string): void {
  try {
    const trimmed = key.trim();
    if (!trimmed) {
      localStorage.removeItem(TMDB_CRED_KEY);
    } else if (isValidTmdbCredential(trimmed)) {
      localStorage.setItem(TMDB_CRED_KEY, trimmed);
    }
  } catch {
    // ignore storage quota errors
  }
}

export function getBackupPassphrase(): string {
  try {
    return localStorage.getItem(BACKUP_PASS_KEY) || '';
  } catch {
    return '';
  }
}

export function setBackupPassphrase(passphrase: string): void {
  try {
    const trimmed = passphrase.trim();
    if (!trimmed) {
      localStorage.removeItem(BACKUP_PASS_KEY);
    } else {
      localStorage.setItem(BACKUP_PASS_KEY, trimmed);
    }
  } catch {
    // ignore
  }
}

export function sanitizeImportedDramas(rawList: unknown): Drama[] {
  if (!Array.isArray(rawList)) return [];
  const validStatuses = new Set(['Watching', 'Planned', 'Done']);
  const seen = new Set<number>();
  const sanitized: Drama[] = [];

  for (const item of rawList) {
    if (!item || typeof item !== 'object') continue;
    const d = item as Record<string, unknown>;
    const id = Number(d.id);
    const title = typeof d.title === 'string' ? d.title.trim() : '';
    if (!Number.isFinite(id) || id <= 0 || !title || seen.has(id)) continue;
    seen.add(id);

    const status = typeof d.status === 'string' && validStatuses.has(d.status)
      ? (d.status as 'Watching' | 'Planned' | 'Done')
      : 'Planned';

    sanitized.push({
      id,
      title: title.slice(0, 300),
      overview: typeof d.overview === 'string' ? d.overview.slice(0, 4000) : '',
      rating: Math.min(10, Math.max(0, Number(d.rating) || 0)),
      posterPath: typeof d.posterPath === 'string' ? d.posterPath.slice(0, 500) : '',
      status,
      episodesWatched: Math.max(0, Math.floor(Number(d.episodesWatched) || 0)),
      totalEpisodes: Math.max(0, Math.floor(Number(d.totalEpisodes) || 0)),
      isDeleted: Boolean(d.isDeleted ?? d.deleted ?? false),
      addedAt: Math.max(0, Number(d.addedAt) || Date.now()),
      updatedAt: Math.max(0, Number(d.updatedAt) || Date.now()),
      completedAt: Math.max(0, Number(d.completedAt) || 0),
      myRating: Math.min(10, Math.max(0, Number(d.myRating) || 0)),
      notes: typeof d.notes === 'string' ? d.notes.slice(0, 5000) : '',
      tags: typeof d.tags === 'string' ? d.tags.slice(0, 1000) : '',
      genres: typeof d.genres === 'string' ? d.genres.slice(0, 500) : '',
      releaseYear: Math.max(0, Math.floor(Number(d.releaseYear) || 0)),
      totalSeasons: Math.max(0, Math.floor(Number(d.totalSeasons) || 0)),
      currentSeason: Math.max(1, Math.floor(Number(d.currentSeason) || 1)),
      currentEpisode: Math.max(0, Math.floor(Number(d.currentEpisode) || 0)),
      nextEpisodeAirDate: typeof d.nextEpisodeAirDate === 'string' ? d.nextEpisodeAirDate : null,
      nextEpisodeNumber: Math.max(0, Math.floor(Number(d.nextEpisodeNumber) || 0)),
      nextSeasonNumber: Math.max(0, Math.floor(Number(d.nextSeasonNumber) || 0)),
      deletedAt: Math.max(0, Number(d.deletedAt) || 0)
    });
  }

  return sanitized;
}

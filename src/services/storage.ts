import { del, get, set } from 'idb-keyval';
import { AppSettings, Drama, Shortcut } from '../types/models';
import { isValidTmdbCredential } from './cryptoEnvelope';
import {
  destroyVault,
  getVaultStatus,
  isCryptoAvailable,
  isSealedEnvelope,
  openJson,
  openString,
  sealJson,
  sealString
} from './vault';

const DRAMAS_KEY = 'moglog_dramas_v2';
const SETTINGS_KEY = 'moglog_settings_v2';
const SHORTCUTS_KEY = 'moglog_shortcuts_v2';

// Legacy plaintext localStorage keys (migrated once into sealed IDB, then deleted)
const LEGACY_TMDB_LS_KEY = 'moglog_tmdb_credential_v2';
const LEGACY_BACKUP_PASS_LS_KEY = 'moglog_backup_passphrase_v2';

// Sealed IndexedDB secret keys + AAD bindings
const SECRET_TMDB_IDB = 'moglog_secret_tmdb_v1';
const SECRET_PASS_IDB = 'moglog_secret_pass_v1';
const AAD_TMDB = 'moglog-secret:v1:tmdb';
const AAD_PASS = 'moglog-secret:v1:backup-pass';
const AAD_DRAMAS = 'moglog-store:v1:dramas';
const AAD_SETTINGS = 'moglog-store:v1:settings';
const AAD_SHORTCUTS = 'moglog-store:v1:shortcuts';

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

// In-memory synchronous secret caches filled by `await initSecrets()` before hydration
let tmdbSecretCache = '';
let backupPassphraseCache = '';
let secretsSealedFlag = false;

// Guard against overwriting encrypted stores if decryption ever fails
const storeReadFailed = new Set<string>();

export function hasStoreReadFailed(): boolean {
  return storeReadFailed.size > 0;
}

export function areSecretsSealed(): boolean {
  return secretsSealedFlag;
}

async function persistSecretToIdb(idbKey: string, aad: string, value: string): Promise<void> {
  try {
    if (!value) {
      await del(idbKey);
      return;
    }
    if (isCryptoAvailable()) {
      const env = await sealString(value, aad);
      await set(idbKey, env);
      secretsSealedFlag = true;
    }
  } catch {
    // ignore transient IDB error
  }
}

/**
 * Populates the synchronous in-memory secret cache from sealed IndexedDB entries,
 * performing a one-time migration from legacy plaintext `localStorage` if present.
 */
export async function initSecrets(): Promise<void> {
  let legacyTmdb = '';
  let legacyPass = '';
  try {
    legacyTmdb = (localStorage.getItem(LEGACY_TMDB_LS_KEY) || '').trim();
    legacyPass = (localStorage.getItem(LEGACY_BACKUP_PASS_LS_KEY) || '').trim();
  } catch {
    // ignore
  }

  let loadedTmdb = '';
  let loadedPass = '';

  if (isCryptoAvailable()) {
    try {
      const rawTmdb = await get<unknown>(SECRET_TMDB_IDB);
      if (isSealedEnvelope(rawTmdb)) {
        const opened = (await openString(rawTmdb, AAD_TMDB)).trim();
        if (isValidTmdbCredential(opened)) loadedTmdb = opened;
      }
    } catch {
      // ignore undecryptable stale secret
    }

    try {
      const rawPass = await get<unknown>(SECRET_PASS_IDB);
      if (isSealedEnvelope(rawPass)) {
        loadedPass = (await openString(rawPass, AAD_PASS)).trim();
      }
    } catch {
      // ignore
    }
    secretsSealedFlag = getVaultStatus().deviceKeyReady || getVaultStatus().mode === 'passcode';
  }

  // One-time migration from legacy plaintext localStorage
  if (!loadedTmdb && legacyTmdb && isValidTmdbCredential(legacyTmdb)) {
    loadedTmdb = legacyTmdb;
    await persistSecretToIdb(SECRET_TMDB_IDB, AAD_TMDB, loadedTmdb);
  }
  if (!loadedPass && legacyPass) {
    loadedPass = legacyPass;
    await persistSecretToIdb(SECRET_PASS_IDB, AAD_PASS, loadedPass);
  }

  if (isCryptoAvailable()) {
    try {
      localStorage.removeItem(LEGACY_TMDB_LS_KEY);
      localStorage.removeItem(LEGACY_BACKUP_PASS_LS_KEY);
    } catch {
      // ignore
    }
  }

  tmdbSecretCache = loadedTmdb;
  backupPassphraseCache = loadedPass;
}

async function readStore<T>(key: string, aad: string): Promise<T | undefined> {
  const raw = await get<unknown>(key);
  if (raw === undefined || raw === null) {
    storeReadFailed.delete(key);
    return undefined;
  }
  if (isSealedEnvelope(raw)) {
    try {
      const opened = await openJson<T>(raw, aad);
      storeReadFailed.delete(key);
      return opened;
    } catch (err) {
      storeReadFailed.add(key);
      throw err;
    }
  }
  storeReadFailed.delete(key);
  return raw as T;
}

async function writeStore<T>(key: string, value: T, aad: string): Promise<void> {
  if (storeReadFailed.has(key)) {
    // NEVER overwrite an encrypted store that failed to decrypt
    return;
  }
  const status = getVaultStatus();
  if (status.mode === 'passcode') {
    if (status.locked) return;
    const sealed = await sealJson(value, aad);
    await set(key, sealed);
  } else {
    await set(key, value);
  }
}

export async function loadDramasFromStorage(): Promise<Drama[]> {
  try {
    const stored = await readStore<Drama[]>(DRAMAS_KEY, AAD_DRAMAS);
    if (!Array.isArray(stored)) return [];
    const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
    const cleaned = stored.filter(
      (d) => !(d.isDeleted && d.deletedAt > 0 && d.deletedAt < thirtyDaysAgo)
    );
    if (cleaned.length !== stored.length) {
      await writeStore(DRAMAS_KEY, cleaned, AAD_DRAMAS);
    }
    return cleaned;
  } catch {
    return [];
  }
}

export async function saveDramasToStorage(dramas: Drama[]): Promise<void> {
  await writeStore(DRAMAS_KEY, dramas, AAD_DRAMAS);
}

export async function loadSettingsFromStorage(): Promise<AppSettings> {
  try {
    const stored = await readStore<Partial<AppSettings>>(SETTINGS_KEY, AAD_SETTINGS);
    if (!stored) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...stored };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export async function saveSettingsToStorage(settings: AppSettings): Promise<void> {
  await writeStore(SETTINGS_KEY, settings, AAD_SETTINGS);
}

export async function loadShortcutsFromStorage(): Promise<Record<number, Shortcut>> {
  try {
    const stored = await readStore<Record<number, Shortcut>>(SHORTCUTS_KEY, AAD_SHORTCUTS);
    return stored || {};
  } catch {
    return {};
  }
}

export async function saveShortcutsToStorage(shortcuts: Record<number, Shortcut>): Promise<void> {
  await writeStore(SHORTCUTS_KEY, shortcuts, AAD_SHORTCUTS);
}

export function getTmdbCredential(): string {
  return isValidTmdbCredential(tmdbSecretCache) ? tmdbSecretCache : '';
}

export function setTmdbCredential(key: string): void {
  const trimmed = key.trim();
  if (!trimmed) {
    tmdbSecretCache = '';
    void persistSecretToIdb(SECRET_TMDB_IDB, AAD_TMDB, '');
  } else if (isValidTmdbCredential(trimmed)) {
    tmdbSecretCache = trimmed;
    void persistSecretToIdb(SECRET_TMDB_IDB, AAD_TMDB, trimmed);
  }
  try {
    localStorage.removeItem(LEGACY_TMDB_LS_KEY);
  } catch {
    // ignore
  }
}

export function getBackupPassphrase(): string {
  return backupPassphraseCache;
}

export function setBackupPassphrase(passphrase: string): void {
  const trimmed = passphrase.trim();
  backupPassphraseCache = trimmed;
  void persistSecretToIdb(SECRET_PASS_IDB, AAD_PASS, trimmed);
  try {
    localStorage.removeItem(LEGACY_BACKUP_PASS_LS_KEY);
  } catch {
    // ignore
  }
}

function clearWatchCircleLocalCaches(): void {
  try {
    const toRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith('moglog_circle_cache_')) {
        toRemove.push(k);
      }
    }
    toRemove.forEach((k) => localStorage.removeItem(k));
  } catch {
    // ignore
  }
}

/**
 * Re-encrypts (or unseals back to device mode) all local stores and secrets after a vault mode
 * or key change, and purges plaintext Watch Circle caches from localStorage.
 */
export async function rekeyAll(payload: {
  dramas: Drama[];
  settings: AppSettings;
  shortcuts: Record<number, Shortcut>;
}): Promise<void> {
  storeReadFailed.clear();
  await Promise.all([
    writeStore(DRAMAS_KEY, payload.dramas, AAD_DRAMAS),
    writeStore(SETTINGS_KEY, payload.settings, AAD_SETTINGS),
    writeStore(SHORTCUTS_KEY, payload.shortcuts, AAD_SHORTCUTS),
    persistSecretToIdb(SECRET_TMDB_IDB, AAD_TMDB, tmdbSecretCache),
    persistSecretToIdb(SECRET_PASS_IDB, AAD_PASS, backupPassphraseCache)
  ]);
  clearWatchCircleLocalCaches();
}

/**
 * Complete local wipe for "Forgot passcode -> Erase this device".
 * Leaves Firebase / Google Cloud backups untouched.
 */
export async function wipeLocalData(): Promise<void> {
  storeReadFailed.clear();
  tmdbSecretCache = '';
  backupPassphraseCache = '';
  secretsSealedFlag = false;

  await Promise.all([
    del(DRAMAS_KEY),
    del(SETTINGS_KEY),
    del(SHORTCUTS_KEY),
    del(SECRET_TMDB_IDB),
    del(SECRET_PASS_IDB),
    destroyVault()
  ]);

  try {
    const keysToClear: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith('moglog_')) {
        keysToClear.push(k);
      }
    }
    keysToClear.forEach((k) => localStorage.removeItem(k));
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

    const status =
      typeof d.status === 'string' && validStatuses.has(d.status)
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

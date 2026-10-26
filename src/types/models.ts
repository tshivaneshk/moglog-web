export type DramaStatus = 'Planned' | 'Watching' | 'Done';

export interface Drama {
  id: number;
  title: string;
  overview: string;
  rating: number;
  posterPath: string;
  status: DramaStatus;
  episodesWatched: number;
  totalEpisodes: number;
  isDeleted: boolean;
  addedAt: number;
  updatedAt: number;
  completedAt: number;
  myRating: number;
  notes: string;
  tags: string;
  genres: string; // Comma-separated genre names
  releaseYear: number;
  totalSeasons: number;
  currentSeason: number;
  currentEpisode: number;
  nextEpisodeAirDate?: string | null;
  nextEpisodeNumber?: number;
  nextSeasonNumber?: number;
  deletedAt: number;
}

export interface CastMember {
  name: string;
  character: string;
  profilePath: string | null;
}

export interface SeasonInfo {
  seasonNumber: number;
  name: string;
  episodeCount: number;
}

export interface StreamingProvider {
  id: number;
  name: string;
  logoUrl: string | null;
  link: string | null;
}

export interface ReviewItem {
  id: string;
  author: string;
  avatarUrl: string | null;
  rating: number | null;
  content: string;
  createdAt: string;
  url: string;
}

export interface DramaExtraDetails {
  trailerKey: string | null;
  cast: CastMember[];
  genres: string[];
  releaseYear: number;
  totalSeasons: number;
  totalEpisodes: number;
  seasons: SeasonInfo[];
  watchProviders: StreamingProvider[];
  recommendations: Drama[];
  reviews: ReviewItem[];
  nextEpisodeAirDate: string | null;
  nextEpisodeNumber: number;
  nextSeasonNumber: number;
}

export interface Shortcut {
  dramaId: number;
  name: string;
  webUrl: string;
}

export type ThemeMode = 'SYSTEM' | 'DARK' | 'LIGHT';
export type LibraryLayoutMode = 'GRID' | 'LIST';
export type SyncFrequency = 'Manual Only' | 'On App Launch' | 'On Every Change';

export interface AppSettings {
  isFirstLaunch: boolean;
  layoutMode: LibraryLayoutMode;
  themeMode: ThemeMode;
  dynamicPosterTint: boolean;
  gridColumns: number;
  syncFrequency: SyncFrequency;
  lastSyncedAt: number;
  encryptedCloudBackupEnabled: boolean;
  episodeRemindersEnabled: boolean;
  recentSearches: string[];
  customProfileImageBase64: string;
  customDisplayName: string;
}

export type LibrarySortOption =
  | 'RECENTLY_ADDED'
  | 'RECENTLY_UPDATED'
  | 'RECENTLY_COMPLETED'
  | 'TMDB_RATING'
  | 'MY_RATING'
  | 'TITLE_AZ'
  | 'YEAR';

export interface LibraryFilterState {
  sortOption: LibrarySortOption;
  selectedGenres: string[];
  minRating: number;
  onlyWithNotes: boolean;
}

export const DEFAULT_FILTER_STATE: LibraryFilterState = {
  sortOption: 'RECENTLY_ADDED',
  selectedGenres: [],
  minRating: 0,
  onlyWithNotes: false
};

export function isDefaultFilterState(state: LibraryFilterState): boolean {
  return (
    state.sortOption === 'RECENTLY_ADDED' &&
    state.selectedGenres.length === 0 &&
    state.minRating === 0 &&
    !state.onlyWithNotes
  );
}

export function getGenreList(drama: Drama): string[] {
  if (!drama.genres || !drama.genres.trim()) return [];
  return drama.genres
    .split(',')
    .map((g) => g.trim())
    .filter(Boolean);
}

export function getTagList(drama: Drama): string[] {
  if (!drama.tags || !drama.tags.trim()) return [];
  return drama.tags
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);
}

export function getProgressFraction(drama: Drama): number {
  if (drama.totalEpisodes <= 0) return 0;
  return Math.min(1, Math.max(0, drama.episodesWatched / drama.totalEpisodes));
}

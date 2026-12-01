export type DramaStatus = 'Planned' | 'Watching' | 'Done';

export interface ShowComment {
  id: string;
  dramaId: number;
  uid: string;
  author: string;
  avatarUrl?: string;
  content: string;
  rating: number;
  createdAt: number;
  updatedAt: number;
}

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
  availabilityType?: string;
  regionCode?: string;
  isRegionFallback?: boolean;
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
  episodeRuntime?: number;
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
  dynamicPosterAccentEnabled?: boolean;
  gridColumns: number;
  syncFrequency: SyncFrequency;
  lastSyncedAt: number;
  encryptedCloudBackupEnabled: boolean;
  episodeRemindersEnabled: boolean;
  recentSearches: string[];
  customProfileImageBase64: string;
  customDisplayName: string;
  customInviteCode?: string;
  watchCircleSharingEnabled?: boolean;
  hiddenFromCircleDramaIds?: number[];
  topFourFavoriteIds?: number[];
  customCollections?: string[];
}

export interface SharedShowItem {
  id: number;
  title: string;
  posterPath: string;
  status: string;
  episodesWatched: number;
  totalEpisodes: number;
  rating: number;
  myRating: number;
  genres: string;
  updatedAt: number;
}

export interface FriendProfile {
  uid: string;
  inviteCode: string;
  displayName: string;
  photoUrl: string;
  photoBase64: string;
  sharingEnabled: boolean;
  currentlyWatching: SharedShowItem[];
  recentlyCompleted: SharedShowItem[];
  recentlyPlanned: SharedShowItem[];
  plannedShows?: SharedShowItem[];
  topFourFavorites?: SharedShowItem[];
  totalWatched: number;
  totalEpisodes: number;
  topGenres: string[];
  updatedAt: number;
}

export interface CircleNudge {
  id: string;
  fromUid: string;
  fromName: string;
  fromPhotoUrl: string;
  fromPhotoBase64: string;
  dramaId: number;
  dramaTitle: string;
  emoji: string;
  message: string;
  timestamp: number;
}

export interface CoWatchPair {
  dramaId: number;
  title: string;
  posterPath: string;
  friendUid: string;
  friendName: string;
  friendEpisodes: number;
  myEpisodes: number;
  totalEpisodes: number;
  episodeDelta: number; // positive = I am ahead
}

export interface TasteBlendResult {
  compatibilityPercent: number;
  badgeTitle: string;
  sharedShows: SharedShowItem[];
  sharedGenres: string[];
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
  onlyWithNotes?: boolean;
  onlyPartiallyDone?: boolean;
}

export const DEFAULT_FILTER_STATE: LibraryFilterState = {
  sortOption: 'RECENTLY_ADDED',
  selectedGenres: [],
  minRating: 0,
  onlyPartiallyDone: false
};

export function isDefaultFilterState(state: LibraryFilterState): boolean {
  return (
    state.sortOption === 'RECENTLY_ADDED' &&
    state.selectedGenres.length === 0 &&
    state.minRating === 0 &&
    !state.onlyPartiallyDone
  );
}

export function isDramaPartiallyDone(drama: Drama): boolean {
  if (drama.isDeleted || drama.status === 'Done') return false;
  if ((drama.totalSeasons || 1) <= 1) return false;
  if ((drama.currentSeason || 1) > 1) return true;
  if (drama.totalEpisodes > 0 && drama.totalSeasons > 0) {
    const avgPerSeason = Math.floor(drama.totalEpisodes / drama.totalSeasons);
    return avgPerSeason > 0 && (drama.episodesWatched || 0) >= avgPerSeason;
  }
  return false;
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

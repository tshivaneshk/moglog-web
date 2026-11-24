import React, { useEffect, useState } from 'react';
import { PosterImage } from './PosterImage';
import {
  triggerStepUpHaptic,
  triggerShowCompletionCelebration
} from '../services/celebration';
import {
  Drama,
  DramaStatus,
  getGenreList,
  getProgressFraction,
  isDefaultFilterState,
  isDramaPartiallyDone,
  LibraryFilterState,
  LibraryLayoutMode,
  LibrarySortOption
} from '../types/models';
import {
  Filter,
  Grid,
  List,
  Plus,
  Search,
  Sparkles,
  Star,
  Trash2,
  X,
  Share2,
  CheckSquare
} from 'lucide-react';

const PRESET_GENRES = [
  'Action & Adventure',
  'Animation',
  'Comedy',
  'Crime',
  'Documentary',
  'Drama',
  'Family',
  'Fantasy',
  'History',
  'Horror',
  'Kids',
  'Mystery',
  'Reality',
  'Romance',
  'Sci-Fi & Fantasy',
  'Thriller',
  'War & Politics',
  'Western'
];

interface LibraryViewProps {
  dramas: Drama[];
  layoutMode: LibraryLayoutMode;
  gridColumns: number;
  selectedStatus: string;
  onSelectedStatusChange: (status: string) => void;
  searchQuery: string;
  onSearchQueryChange: (q: string) => void;
  filterState: LibraryFilterState;
  onFilterStateChange: (state: LibraryFilterState) => void;
  selectedShelf?: string | null;
  onSelectedShelfChange?: (shelf: string | null) => void;
  onToggleLayoutMode: (mode: LibraryLayoutMode) => void;
  onOpenDrama: (id: number) => void;
  onNavigateToDiscover: () => void;
  onUpdateDrama: (drama: Drama) => void;
  onMoveToRecycleBin: (drama: Drama) => void;
  onShowToast: (message: string, undoAction?: () => void) => void;
  customCollections?: string[];
  topFourFavoriteIds?: number[];
  onAddCustomCollection?: (name: string) => void;
  onDeleteCustomCollection?: (name: string) => void;
  onRenameCustomCollection?: (oldName: string, newName: string) => void;
  requestedShelf?: { name: string | null; nonce: number } | null;
}

export const LibraryView: React.FC<LibraryViewProps> = ({
  dramas,
  layoutMode,
  gridColumns,
  selectedStatus,
  onSelectedStatusChange,
  searchQuery,
  onSearchQueryChange,
  filterState,
  onFilterStateChange,
  selectedShelf: propSelectedShelf,
  onSelectedShelfChange,
  onToggleLayoutMode,
  onOpenDrama,
  onNavigateToDiscover,
  onUpdateDrama,
  onMoveToRecycleBin,
  onShowToast,
  customCollections = ['Comfort Shows', 'Weekend Binge', 'Must Watch'],
  topFourFavoriteIds = [],
  onAddCustomCollection,
  onDeleteCustomCollection,
  onRenameCustomCollection,
  requestedShelf
}) => {
  const [showFilterModal, setShowFilterModal] = useState(false);
  const [contextDrama, setContextDrama] = useState<Drama | null>(null);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [internalShelf, setInternalShelf] = useState<string | null>(null);

  const selectedShelf = propSelectedShelf !== undefined ? propSelectedShelf : internalShelf;
  const setSelectedShelf = (next: string | null) => {
    if (onSelectedShelfChange) {
      onSelectedShelfChange(next);
    } else {
      setInternalShelf(next);
    }
  };
  
  // Sidebar / command palette driven shelf selection
  useEffect(() => {
    if (requestedShelf) {
      setSelectedShelf(requestedShelf.name);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestedShelf?.nonce]);

  const statusTabs = ['All', 'Watching', 'Planned', 'Done'];
  const activeDramas = dramas.filter((d) => !d.isDeleted);
  const watchingContinueList = activeDramas
    .filter((d) => d.status === 'Watching')
    .sort((a, b) => b.updatedAt - a.updatedAt);

  const availableGenres = Array.from(
    new Set([...PRESET_GENRES, ...activeDramas.flatMap((d) => getGenreList(d))])
  ).sort();

  const allCustomCollections = React.useMemo(() => {
    const fromTags = activeDramas.flatMap((d) =>
      (d.tags || '').split(',').map((t) => t.trim()).filter(Boolean)
    );
    const combined = [...(customCollections || ['Comfort Shows', 'Weekend Binge', 'Must Watch']), ...fromTags];
    return Array.from(new Set(combined)).filter(Boolean);
  }, [activeDramas, customCollections]);

  const displayedDramas = React.useMemo(() => {
    let list =
      selectedStatus === 'All'
        ? activeDramas
        : activeDramas.filter((d) => d.status === selectedStatus);

    if (selectedShelf) {
      if (selectedShelf === '__TOP_FOUR__') {
        const topFourSet = new Set(topFourFavoriteIds || []);
        list = list.filter((d) => topFourSet.has(d.id));
      } else {
        const shelfLow = selectedShelf.toLowerCase();
        list = list.filter((d) =>
          (d.tags || '')
            .split(',')
            .map((t) => t.trim().toLowerCase())
            .includes(shelfLow)
        );
      }
    }

    if (filterState.onlyPartiallyDone) {
      list = list.filter(isDramaPartiallyDone);
    }

    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter(
        (d) =>
          d.title.toLowerCase().includes(q) ||
          d.notes.toLowerCase().includes(q) ||
          d.tags.toLowerCase().includes(q)
      );
    }

    if (filterState.minRating > 0) {
      list = list.filter((d) => {
        const eff = d.myRating > 0 ? d.myRating : d.rating;
        return eff >= filterState.minRating;
      });
    }

    if (filterState.selectedGenres.length > 0) {
      const selectedLow = filterState.selectedGenres.map((g) => g.trim().toLowerCase());
      list = list.filter((d) => {
        const dramaGenresLow = getGenreList(d).map((g) => g.trim().toLowerCase());
        return selectedLow.some((target) => dramaGenresLow.includes(target));
      });
    }

    const sorted = [...list];
    switch (filterState.sortOption) {
      case 'RECENTLY_ADDED':
        sorted.sort((a, b) => b.addedAt - a.addedAt);
        break;
      case 'RECENTLY_UPDATED':
        sorted.sort((a, b) => b.updatedAt - a.updatedAt);
        break;
      case 'RECENTLY_COMPLETED':
        sorted.sort((a, b) => b.completedAt - a.completedAt);
        break;
      case 'TMDB_RATING':
        sorted.sort((a, b) => b.rating - a.rating);
        break;
      case 'MY_RATING':
        sorted.sort(
          (a, b) =>
            (b.myRating > 0 ? b.myRating : b.rating) -
            (a.myRating > 0 ? a.myRating : a.rating)
        );
        break;
      case 'TITLE_AZ':
        sorted.sort((a, b) => a.title.localeCompare(b.title));
        break;
      case 'YEAR':
        sorted.sort((a, b) => b.releaseYear - a.releaseYear);
        break;
    }
    return sorted;
  }, [activeDramas, selectedStatus, searchQuery, filterState, selectedShelf, topFourFavoriteIds]);

  const incrementEpisode = (drama: Drama, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const prev = { ...drama };
    const nextEp = drama.episodesWatched + 1;
    const cappedEp =
      drama.totalEpisodes > 0 ? Math.min(nextEp, drama.totalEpisodes) : nextEp;
    const justCompleted =
      drama.totalEpisodes > 0 &&
      drama.episodesWatched < drama.totalEpisodes &&
      cappedEp >= drama.totalEpisodes;

    if (justCompleted) {
      triggerShowCompletionCelebration();
    } else {
      triggerStepUpHaptic();
    }

    const newStatus: DramaStatus =
      drama.totalEpisodes > 0 && cappedEp >= drama.totalEpisodes
        ? 'Done'
        : drama.status === 'Planned'
          ? 'Watching'
          : drama.status;

    onUpdateDrama({
      ...drama,
      episodesWatched: cappedEp,
      currentEpisode: cappedEp,
      status: newStatus
    });

    onShowToast(
      justCompleted
        ? `Completed "${drama.title}"! All ${drama.totalEpisodes} episodes watched.`
        : `${drama.title} · Episode ${cappedEp}`,
      () => onUpdateDrama(prev)
    );
  };

  const hasCustomFilters = !isDefaultFilterState(filterState);

  return (
    <div className="ios-page library-view">
      <header className="ios-header">
        <div className="ios-header-content">
          <div className="ios-header-top">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {selectionMode ? (
              <button
                className="ios-press"
                style={{ color: 'var(--accent)', fontWeight: 600 }}
                onClick={() => {
                  setSelectionMode(false);
                  setSelectedIds([]);
                }}
              >
                Cancel ({selectedIds.length})
              </button>
            ) : (
              <span />
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {selectionMode && selectedIds.length > 0 ? (
              <>
                {(['Watching', 'Planned', 'Done'] as DramaStatus[]).map((st) => (
                  <button
                    key={st}
                    className="ios-press"
                    style={{
                      fontSize: 12,
                      fontWeight: 600,
                      padding: '6px 10px',
                      borderRadius: 999,
                      background: 'var(--bg-tertiary)',
                      color: 'var(--accent)'
                    }}
                    onClick={() => {
                      selectedIds.forEach((id) => {
                        const target = activeDramas.find((d) => d.id === id);
                        if (target) onUpdateDrama({ ...target, status: st });
                      });
                      setSelectionMode(false);
                      setSelectedIds([]);
                      onShowToast(`Marked ${selectedIds.length} shows as ${st}`);
                    }}
                  >
                    {st}
                  </button>
                ))}
                <button
                  className="ios-circle-btn ios-press"
                  style={{ color: 'var(--destructive)' }}
                  onClick={() => {
                    selectedIds.forEach((id) => {
                      const target = activeDramas.find((d) => d.id === id);
                      if (target) onMoveToRecycleBin(target);
                    });
                    setSelectionMode(false);
                    setSelectedIds([]);
                    onShowToast('Moved selected shows to Recycle Bin');
                  }}
                >
                  <Trash2 size={17} />
                </button>
              </>
            ) : (
              <>
                <button
                  className="ios-circle-btn ios-press"
                  title="Toggle Grid / List"
                  onClick={() =>
                    onToggleLayoutMode(layoutMode === 'GRID' ? 'LIST' : 'GRID')
                  }
                >
                  {layoutMode === 'GRID' ? <List size={18} /> : <Grid size={18} />}
                </button>

                <button
                  className="ios-circle-btn ios-press"
                  title="Sort & Filter"
                  style={{
                    color: hasCustomFilters ? 'var(--accent)' : 'var(--label-primary)'
                  }}
                  onClick={() => setShowFilterModal(true)}
                >
                  <Filter size={17} />
                  {hasCustomFilters && (
                    <span
                      style={{
                        position: 'absolute',
                        top: 2,
                        right: 2,
                        width: 8,
                        height: 8,
                        borderRadius: '50%',
                        background: 'var(--accent)'
                      }}
                    />
                  )}
                </button>

                <button
                  className="ios-circle-btn accent ios-press"
                  title="Discover & Add Shows"
                  onClick={onNavigateToDiscover}
                >
                  <Plus size={19} />
                </button>

                {activeDramas.filter((d) => d.status === 'Planned').length >= 2 && (
                  <button
                    className="ios-circle-btn ios-press"
                    title="Surprise Me (Pick a Random Planned Show)"
                    style={{ color: 'var(--accent)' }}
                    onClick={() => {
                      const planned = activeDramas.filter((d) => d.status === 'Planned');
                      const pick = planned[Math.floor(Math.random() * planned.length)];
                      if (pick) onOpenDrama(pick.id);
                    }}
                  >
                    <Sparkles size={17} />
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        <h1 className="ios-large-title">Library</h1>

        <div className="library-controls-wrapper" style={{ marginTop: 6 }}>
          <div className="ios-search-row" style={{ marginBottom: 8 }}>
            <div className="ios-search-box">
              <Search size={16} color="var(--label-secondary)" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchQueryChange(e.target.value)}
                placeholder="Search library, notes, tags…"
              />
              {searchQuery && (
                <button className="ios-press" onClick={() => onSearchQueryChange('')}>
                  <X size={15} color="var(--label-secondary)" />
                </button>
              )}
            </div>
          </div>

          <div
            className="ios-segmented"
            style={{ gridTemplateColumns: `repeat(${statusTabs.length}, 1fr)` }}
          >
            {statusTabs.map((tab) => {
              const count =
                tab === 'All'
                  ? activeDramas.length
                  : activeDramas.filter((d) => d.status === tab).length;
              const isSelected = selectedStatus === tab;
              return (
                <button
                  key={tab}
                  className={`ios-segment-btn ios-press ${isSelected ? 'active' : ''}`}
                  onClick={() => onSelectedStatusChange(tab)}
                >
                  {isSelected && count > 0 ? `${tab} (${count})` : tab}
                </button>
              );
            })}
          </div>

          {/* Active Shelf Indicator */}
          {selectedShelf !== null && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4 }}>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '4px 10px 4px 12px',
                  borderRadius: 999,
                  background: 'var(--accent-subtle)',
                  border: '1px solid var(--accent)',
                  color: 'var(--accent)',
                  fontSize: 12,
                  fontWeight: 600
                }}
              >
                <span>Shelf: {selectedShelf === '__TOP_FOUR__' ? 'Top 4 Favorites' : selectedShelf}</span>
                <button
                  type="button"
                  onClick={() => setSelectedShelf(null)}
                  title="Clear shelf filter"
                  style={{
                    border: 'none',
                    background: 'transparent',
                    color: 'var(--accent)',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    padding: 0
                  }}
                >
                  <X size={13} />
                </button>
              </span>
            </div>
          )}
        </div>
        </div>
      </header>

      <main className="screen-body catalog-container">
        {/* Continue Watching Rail */}
        {selectedStatus === 'All' &&
          !searchQuery.trim() &&
          watchingContinueList.length > 0 && (
            <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between'
                }}
              >
                <h2 style={{ fontSize: 18, fontWeight: 700 }}>Continue Watching</h2>
                <span style={{ fontSize: 12, color: 'var(--label-secondary)' }}>
                  {watchingContinueList.length} active
                </span>
              </div>

              <div className="horizontal-rail">
                {watchingContinueList.map((drama) => {
                  const pct = Math.round(getProgressFraction(drama) * 100);
                  return (
                    <div
                      key={`cw_${drama.id}`}
                      className="ios-card ios-press"
                      onClick={() => onOpenDrama(drama.id)}
                      style={{
                        minWidth: 255,
                        maxWidth: 280,
                        padding: 12,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 12,
                        flexShrink: 0
                      }}
                    >
                      <div
                        style={{
                          position: 'relative',
                          width: 52,
                          height: 74,
                          borderRadius: 8,
                          overflow: 'hidden',
                          background: 'var(--bg-tertiary)',
                          flexShrink: 0
                        }}
                      >
                        <PosterImage
                          path={drama.posterPath}
                          alt={drama.title}
                          size="w185"
                          priority={true}
                          showFallbackTitle={false}
                        />
                      </div>

                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div
                          style={{
                            fontSize: 14,
                            fontWeight: 600,
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis'
                          }}
                        >
                          {drama.title}
                        </div>
                        <div
                          style={{
                            fontSize: 12,
                            color: 'var(--label-secondary)',
                            marginTop: 2
                          }}
                        >
                          S{drama.currentSeason || 1} · Ep {drama.episodesWatched}
                          {drama.totalEpisodes > 0 ? `/${drama.totalEpisodes}` : ''}
                        </div>
                        <div
                          style={{
                            height: 5,
                            borderRadius: 999,
                            background: 'var(--bg-tertiary)',
                            marginTop: 8,
                            overflow: 'hidden'
                          }}
                        >
                          <div
                            style={{
                              width: `${Math.max(6, pct)}%`,
                              height: '100%',
                              background: 'var(--status-watching)'
                            }}
                          />
                        </div>
                      </div>

                      <button
                        className="ios-press"
                        onClick={(e) => incrementEpisode(drama, e)}
                        style={{
                          background: 'var(--accent-subtle)',
                          color: 'var(--accent)',
                          fontWeight: 700,
                          fontSize: 12,
                          padding: '8px 10px',
                          borderRadius: 999,
                          flexShrink: 0
                        }}
                      >
                        +1 Ep
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

        {displayedDramas.length === 0 ? (
          <div
            style={{
              textAlign: 'center',
              padding: '56px 24px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 12
            }}
          >
            <div
              style={{
                width: 64,
                height: 64,
                borderRadius: 18,
                background: 'var(--accent-subtle)',
                color: 'var(--accent)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
            >
              <Search size={30} />
            </div>
            <h3 style={{ fontSize: 19, fontWeight: 700 }}>
              {activeDramas.length === 0 ? 'Your Library is Empty' : 'No Matching Shows'}
            </h3>
            <p style={{ fontSize: 14, color: 'var(--label-secondary)', maxWidth: 320 }}>
              {activeDramas.length === 0
                ? 'Search TMDB or browse Trending & Popular shows in Discover to start your watchlist.'
                : 'Try adjusting your search query, status tab, or active genre/rating filters.'}
            </p>
            {activeDramas.length === 0 ? (
              <button
                className="ios-press"
                onClick={onNavigateToDiscover}
                style={{
                  marginTop: 8,
                  padding: '10px 22px',
                  borderRadius: 999,
                  background: 'var(--accent)',
                  color: 'var(--on-accent)',
                  fontWeight: 600,
                  fontSize: 14
                }}
              >
                Explore Shows
              </button>
            ) : (
              (hasCustomFilters || searchQuery || selectedShelf) && (
                <button
                  className="ios-press"
                  onClick={() => {
                    onSearchQueryChange('');
                    onFilterStateChange({
                      sortOption: 'RECENTLY_ADDED',
                      selectedGenres: [],
                      minRating: 0,
                      onlyPartiallyDone: false
                    });
                    onSelectedStatusChange('All');
                    onSelectedShelfChange?.(null);
                  }}
                  style={{
                    marginTop: 8,
                    padding: '10px 22px',
                    borderRadius: 999,
                    background: 'var(--accent)',
                    color: 'var(--on-accent)',
                    fontWeight: 600,
                    fontSize: 14
                  }}
                >
                  Clear All Filters
                </button>
              )
            )}
          </div>
        ) : layoutMode === 'GRID' ? (
          <div className={`poster-grid cols-${gridColumns || 3}`}>
            {displayedDramas.map((drama, index) => {
              const score = drama.myRating > 0 ? drama.myRating : drama.rating;
              const isSelected = selectedIds.includes(drama.id);
              const pct = Math.round(getProgressFraction(drama) * 100);
              return (
                <div
                  key={drama.id}
                  className="poster-card ios-press"
                  onClick={() => {
                    if (selectionMode) {
                      setSelectedIds((prev) =>
                        prev.includes(drama.id)
                          ? prev.filter((i) => i !== drama.id)
                          : [...prev, drama.id]
                      );
                    } else {
                      onOpenDrama(drama.id);
                    }
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setContextDrama(drama);
                  }}
                >
                  <div
                    className="poster-frame"
                    style={{
                      outline: isSelected ? '3px solid var(--accent)' : 'none'
                    }}
                  >
                    <PosterImage
                      path={drama.posterPath}
                      alt={drama.title}
                      size="w342"
                      priority={index < 12}
                    />
                    <span className="poster-badge">{drama.status}</span>
                    {score > 0 && (
                      <span className="poster-rating-badge">
                        <Star size={10} fill="currentColor" />
                        {score.toFixed(1)}
                      </span>
                    )}
                    {drama.episodesWatched > 0 && (
                      <div className="poster-progress-bar">
                        <div
                          className="poster-progress-fill"
                          style={{ width: `${Math.max(8, pct)}%` }}
                        />
                      </div>
                    )}
                  </div>
                  <div
                    style={{
                      fontSize: 13,
                      fontWeight: 600,
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis'
                    }}
                  >
                    {drama.title}
                  </div>
                  <div
                    style={{
                      fontSize: 11,
                      color: 'var(--label-secondary)',
                      display: 'flex',
                      justifyContent: 'space-between'
                    }}
                  >
                    <span>
                      Ep {drama.episodesWatched}
                      {drama.totalEpisodes > 0 ? `/${drama.totalEpisodes}` : ''}
                    </span>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setContextDrama(drama);
                      }}
                      style={{ color: 'var(--label-secondary)', fontWeight: 700 }}
                    >
                      •••
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="ios-grouped-card">
            {displayedDramas.map((drama, index) => {
              const score = drama.myRating > 0 ? drama.myRating : drama.rating;
              return (
                <div
                  key={drama.id}
                  className="ios-grouped-row ios-press"
                  onClick={() => onOpenDrama(drama.id)}
                >
                  <div
                    style={{
                      position: 'relative',
                      width: 46,
                      height: 66,
                      borderRadius: 8,
                      overflow: 'hidden',
                      background: 'var(--bg-tertiary)',
                      flexShrink: 0
                    }}
                  >
                    <PosterImage
                      path={drama.posterPath}
                      alt={drama.title}
                      size="w185"
                      priority={index < 10}
                      showFallbackTitle={false}
                    />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: 15,
                        fontWeight: 600,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis'
                      }}
                    >
                      {drama.title}
                    </div>
                    <div
                      style={{
                        fontSize: 12,
                        color: 'var(--label-secondary)',
                        marginTop: 2
                      }}
                    >
                      {drama.status} · S{drama.currentSeason || 1} Ep{' '}
                      {drama.episodesWatched}
                      {drama.totalEpisodes > 0 ? `/${drama.totalEpisodes}` : ''}
                    </div>
                    {drama.notes && (
                      <div
                        style={{
                          fontSize: 11,
                          color: 'var(--accent)',
                          marginTop: 3,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis'
                        }}
                      >
                        “{drama.notes}”
                      </div>
                    )}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    {score > 0 && (
                      <span
                        style={{
                          fontSize: 13,
                          fontWeight: 700,
                          color: 'var(--star-gold)',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 3
                        }}
                      >
                        <Star size={13} fill="currentColor" />
                        {score.toFixed(1)}
                      </span>
                    )}
                    <button
                      className="ios-press"
                      onClick={(e) => incrementEpisode(drama, e)}
                      style={{
                        padding: '6px 10px',
                        borderRadius: 999,
                        background: 'var(--accent-subtle)',
                        color: 'var(--accent)',
                        fontSize: 12,
                        fontWeight: 700
                      }}
                    >
                      +1
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* Context Menu Sheet */}
      {contextDrama && (
        <div className="ios-modal-backdrop" onClick={() => setContextDrama(null)}>
          <div className="ios-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="ios-sheet-handle" />
            <h3 style={{ fontSize: 17, fontWeight: 700, marginBottom: 4 }}>
              {contextDrama.title}
            </h3>
            <p style={{ fontSize: 12, color: 'var(--label-secondary)', marginBottom: 14 }}>
              {contextDrama.status} · Episode {contextDrama.episodesWatched}
              {contextDrama.totalEpisodes > 0 ? `/${contextDrama.totalEpisodes}` : ''}
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <button
                className="ios-btn-primary ios-press"
                onClick={() => {
                  incrementEpisode(contextDrama);
                  setContextDrama(null);
                }}
              >
                +1 Episode Watched
              </button>

              <div style={{ display: 'flex', gap: 8 }}>
                {(['Watching', 'Planned', 'Done'] as DramaStatus[]).map((st) => (
                  <button
                    key={st}
                    className="ios-btn-secondary ios-press"
                    style={{
                      flex: 1,
                      background:
                        contextDrama.status === st
                          ? 'var(--accent-subtle)'
                          : 'var(--bg-tertiary)'
                    }}
                    onClick={() => {
                      onUpdateDrama({ ...contextDrama, status: st });
                      setContextDrama(null);
                      onShowToast(`Marked "${contextDrama.title}" as ${st}`);
                    }}
                  >
                    {st}
                  </button>
                ))}
              </div>

              <button
                className="ios-btn-secondary ios-press"
                onClick={() => {
                  setSelectionMode(true);
                  setSelectedIds([contextDrama.id]);
                  setContextDrama(null);
                }}
              >
                <CheckSquare size={16} /> Select Multiple Shows
              </button>

              <button
                className="ios-btn-secondary ios-press"
                onClick={() => {
                  const url = `https://www.themoviedb.org/tv/${contextDrama.id}`;
                  if (navigator.share) {
                    navigator.share({
                      title: contextDrama.title,
                      text: `Watching "${contextDrama.title}" on Moglog`,
                      url
                    });
                  } else {
                    navigator.clipboard.writeText(`${contextDrama.title} - ${url}`);
                    onShowToast('Link copied to clipboard');
                  }
                  setContextDrama(null);
                }}
              >
                <Share2 size={16} /> Share Show
              </button>

              <button
                className="ios-btn-secondary ios-press"
                style={{ color: 'var(--destructive)' }}
                onClick={() => {
                  const target = contextDrama;
                  onMoveToRecycleBin(target);
                  setContextDrama(null);
                  onShowToast(`Moved "${target.title}" to Recycle Bin`);
                }}
              >
                <Trash2 size={16} /> Move to Recycle Bin
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Sort & Filter Modal */}
      {showFilterModal && (
        <div className="ios-modal-backdrop" onClick={() => setShowFilterModal(false)}>
          <div className="ios-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="ios-sheet-handle" />
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 14
              }}
            >
              <h3 style={{ fontSize: 18, fontWeight: 700 }}>Sort & Filter</h3>
              <button
                className="ios-press"
                style={{ color: 'var(--accent)', fontSize: 14, fontWeight: 600 }}
                onClick={() => {
                  onFilterStateChange({
                    sortOption: 'RECENTLY_ADDED',
                    selectedGenres: [],
                    minRating: 0,
                    onlyWithNotes: false
                  });
                }}
              >
                Reset
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div>
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    color: 'var(--label-secondary)',
                    marginBottom: 8,
                    textTransform: 'uppercase'
                  }}
                >
                  Sort By
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {(
                    [
                      ['RECENTLY_ADDED', 'Recently Added'],
                      ['RECENTLY_UPDATED', 'Recently Updated'],
                      ['RECENTLY_COMPLETED', 'Recently Completed'],
                      ['MY_RATING', 'My Rating'],
                      ['TMDB_RATING', 'TMDB Rating'],
                      ['TITLE_AZ', 'Title (A–Z)'],
                      ['YEAR', 'Release Year']
                    ] as [LibrarySortOption, string][]
                  ).map(([opt, label]) => {
                    const active = filterState.sortOption === opt;
                    return (
                      <button
                        key={opt}
                        className="ios-press"
                        onClick={() =>
                          onFilterStateChange({ ...filterState, sortOption: opt })
                        }
                        style={{
                          padding: '7px 12px',
                          borderRadius: 999,
                          fontSize: 13,
                          fontWeight: active ? 600 : 500,
                          background: active ? 'var(--accent)' : 'var(--bg-tertiary)',
                          color: active ? 'var(--on-accent)' : 'var(--label-primary)'
                        }}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Season Progress Filter */}
              <div>
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    color: 'var(--label-secondary)',
                    marginBottom: 8,
                    textTransform: 'uppercase'
                  }}
                >
                  Season Progress
                </div>
                <button
                  type="button"
                  className="ios-press"
                  onClick={() =>
                    onFilterStateChange({
                      ...filterState,
                      onlyPartiallyDone: !filterState.onlyPartiallyDone
                    })
                  }
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    width: '100%',
                    padding: '12px 14px',
                    borderRadius: 12,
                    background: filterState.onlyPartiallyDone ? 'var(--accent-subtle)' : 'var(--bg-tertiary)',
                    border: `1px solid ${filterState.onlyPartiallyDone ? 'var(--accent)' : 'transparent'}`,
                    cursor: 'pointer'
                  }}
                >
                  <div style={{ textAlign: 'left' }}>
                    <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--label-primary)' }}>
                      Partially Done Series
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--label-secondary)', marginTop: 2 }}>
                      Completed 1+ seasons, more remaining
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={!!filterState.onlyPartiallyDone}
                    readOnly
                    style={{ accentColor: 'var(--accent)', pointerEvents: 'none' }}
                  />
                </button>
              </div>

              <div>
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    color: 'var(--label-secondary)',
                    marginBottom: 8,
                    textTransform: 'uppercase'
                  }}
                >
                  Minimum Rating: {filterState.minRating > 0 ? `${filterState.minRating}+ ★` : 'Any'}
                </div>
                <input
                  type="range"
                  min={0}
                  max={9}
                  step={1}
                  value={filterState.minRating}
                  onChange={(e) =>
                    onFilterStateChange({
                      ...filterState,
                      minRating: Number(e.target.value)
                    })
                  }
                  style={{ width: '100%', accentColor: 'var(--accent)' }}
                />
              </div>

              {availableGenres.length > 0 && (
                <div>
                  <div
                    style={{
                      fontSize: 12,
                      fontWeight: 600,
                      color: 'var(--label-secondary)',
                      marginBottom: 8,
                      textTransform: 'uppercase'
                    }}
                  >
                    Genres
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    {availableGenres.map((genre) => {
                      const active = filterState.selectedGenres.includes(genre);
                      return (
                        <button
                          key={genre}
                          className="ios-press"
                          onClick={() => {
                            const next = active
                              ? filterState.selectedGenres.filter((g) => g !== genre)
                              : [...filterState.selectedGenres, genre];
                            onFilterStateChange({
                              ...filterState,
                              selectedGenres: next
                            });
                          }}
                          style={{
                            padding: '6px 12px',
                            borderRadius: 999,
                            fontSize: 12,
                            fontWeight: active ? 600 : 500,
                            background: active ? 'var(--accent)' : 'var(--bg-tertiary)',
                            color: active ? 'var(--on-accent)' : 'var(--label-primary)'
                          }}
                        >
                          {genre}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <button
                className="ios-btn-primary ios-press"
                onClick={() => setShowFilterModal(false)}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      </div>
  );
};

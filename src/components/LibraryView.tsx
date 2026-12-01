import React, { useEffect, useMemo, useRef, useState } from 'react';
import { PosterImage } from './PosterImage';
import { NowScreening } from './NowScreening';
import { ReelScene } from './ReelScene';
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
  formatCompactEp,
  formatTimecode,
  tiltHandlers,
  useDialogFocusTrap
} from '../services/motion';
import {
  CheckSquare,
  Compass,
  Filter,
  Grid,
  List,
  MoreHorizontal,
  Plus,
  Search,
  Share2,
  Shuffle,
  Star,
  Trash2,
  X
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
  onOpenDrama: (id: number, posterEl?: HTMLElement | null) => void;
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
  topFourFavoriteIds = [],
  requestedShelf
}) => {
  const [showFilterModal, setShowFilterModal] = useState(false);
  const [contextDrama, setContextDrama] = useState<Drama | null>(null);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [internalShelf, setInternalShelf] = useState<string | null>(null);

  const contextSheetRef = useRef<HTMLDivElement | null>(null);
  const filterSheetRef = useRef<HTMLDivElement | null>(null);

  useDialogFocusTrap(Boolean(contextDrama), contextSheetRef, () => setContextDrama(null));
  useDialogFocusTrap(showFilterModal, filterSheetRef, () => setShowFilterModal(false));

  const selectedShelf = propSelectedShelf !== undefined ? propSelectedShelf : internalShelf;
  const setSelectedShelf = (next: string | null) => {
    if (onSelectedShelfChange) {
      onSelectedShelfChange(next);
    } else {
      setInternalShelf(next);
    }
  };

  useEffect(() => {
    if (requestedShelf) {
      setSelectedShelf(requestedShelf.name);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestedShelf?.nonce]);

  const statusTabs = ['All', 'Watching', 'Planned', 'Done'];
  const activeDramas = useMemo(() => dramas.filter((d) => !d.isDeleted), [dramas]);
  const watchingContinueList = useMemo(
    () =>
      activeDramas
        .filter((d) => d.status === 'Watching')
        .sort((a, b) => b.updatedAt - a.updatedAt),
    [activeDramas]
  );

  const availableGenres = useMemo(
    () =>
      Array.from(
        new Set([...PRESET_GENRES, ...activeDramas.flatMap((d) => getGenreList(d))])
      ).sort(),
    [activeDramas]
  );

  const displayedDramas = useMemo(() => {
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
        ? `Completed "${drama.title}" — all ${drama.totalEpisodes} episodes watched`
        : `${drama.title} · Episode ${cappedEp}`,
      () => onUpdateDrama(prev)
    );
  };

  const hasCustomFilters = !isDefaultFilterState(filterState);
  const showHero =
    selectedStatus === 'All' &&
    !searchQuery.trim() &&
    !selectedShelf &&
    watchingContinueList.length > 0;
  const alsoInProgress = showHero ? watchingContinueList.slice(1) : [];

  const handleCardActivate = (drama: Drama, cardEl: HTMLElement | null) => {
    if (selectionMode) {
      setSelectedIds((prev) =>
        prev.includes(drama.id) ? prev.filter((i) => i !== drama.id) : [...prev, drama.id]
      );
      return;
    }
    const frameEl = cardEl?.querySelector<HTMLElement>('.poster-frame') || cardEl;
    onOpenDrama(drama.id, frameEl);
  };

  return (
    <div className="ios-page library-view">
      <header className="ios-header">
        <div className="ios-header-content">
          <div className="ios-header-top">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              {selectionMode ? (
                <button
                  type="button"
                  className="ios-press"
                  style={{
                    color: 'var(--accent)',
                    fontWeight: 600,
                    minHeight: 40,
                    padding: '0 8px'
                  }}
                  onClick={() => {
                    setSelectionMode(false);
                    setSelectedIds([]);
                  }}
                >
                  Cancel ({selectedIds.length})
                </button>
              ) : (
                <div className="header-eyebrow">
                  {activeDramas.length} {activeDramas.length === 1 ? 'TITLE' : 'TITLES'} ·{' '}
                  {watchingContinueList.length} IN PROGRESS
                </div>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              {selectionMode && selectedIds.length > 0 ? (
                <>
                  {(['Watching', 'Planned', 'Done'] as DramaStatus[]).map((st) => (
                    <button
                      key={st}
                      type="button"
                      className="ios-press"
                      style={{
                        fontSize: 12,
                        fontWeight: 600,
                        minHeight: 40,
                        padding: '0 12px',
                        borderRadius: 999,
                        background: 'var(--bg-tertiary)',
                        border: '1px solid var(--separator-strong)',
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
                    type="button"
                    className="ios-circle-btn ios-press"
                    aria-label="Move selected shows to Recycle Bin"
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
                    <Trash2 size={17} aria-hidden="true" />
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    className="ios-circle-btn ios-press"
                    title={layoutMode === 'GRID' ? 'Switch to list view' : 'Switch to grid view'}
                    aria-label={
                      layoutMode === 'GRID' ? 'Switch to list view' : 'Switch to grid view'
                    }
                    onClick={() =>
                      onToggleLayoutMode(layoutMode === 'GRID' ? 'LIST' : 'GRID')
                    }
                  >
                    {layoutMode === 'GRID' ? (
                      <List size={18} aria-hidden="true" />
                    ) : (
                      <Grid size={18} aria-hidden="true" />
                    )}
                  </button>

                  <button
                    type="button"
                    className="ios-circle-btn ios-press"
                    title="Sort & Filter"
                    aria-label="Sort and filter library"
                    style={{
                      color: hasCustomFilters ? 'var(--accent)' : 'var(--label-primary)'
                    }}
                    onClick={() => setShowFilterModal(true)}
                  >
                    <Filter size={17} aria-hidden="true" />
                    {hasCustomFilters && (
                      <span
                        aria-hidden="true"
                        style={{
                          position: 'absolute',
                          top: 4,
                          right: 4,
                          width: 7,
                          height: 7,
                          borderRadius: '50%',
                          background: 'var(--accent)'
                        }}
                      />
                    )}
                  </button>

                  {activeDramas.filter((d) => d.status === 'Planned').length >= 2 && (
                    <button
                      type="button"
                      className="ios-circle-btn ios-press"
                      title="Pick a random planned show"
                      aria-label="Pick a random planned show"
                      style={{ color: 'var(--accent)' }}
                      onClick={() => {
                        const planned = activeDramas.filter((d) => d.status === 'Planned');
                        const pick = planned[Math.floor(Math.random() * planned.length)];
                        if (pick) onOpenDrama(pick.id);
                      }}
                    >
                      <Shuffle size={16} aria-hidden="true" />
                    </button>
                  )}

                  <button
                    type="button"
                    className="ios-circle-btn accent ios-press"
                    title="Discover & Add Shows"
                    aria-label="Discover and add shows"
                    onClick={onNavigateToDiscover}
                  >
                    <Plus size={19} aria-hidden="true" />
                  </button>
                </>
              )}
            </div>
          </div>

          <h1 className="ios-large-title">Library</h1>

          <div className="library-controls-wrapper">
            <div className="ios-search-row">
              <div className="ios-search-box">
                <Search size={16} color="var(--label-tertiary)" aria-hidden="true" />
                <input
                  type="search"
                  aria-label="Search library, notes, tags"
                  value={searchQuery}
                  onChange={(e) => onSearchQueryChange(e.target.value)}
                  placeholder="Search library, notes, tags…"
                />
                {searchQuery && (
                  <button
                    type="button"
                    className="ios-press"
                    aria-label="Clear search query"
                    onClick={() => onSearchQueryChange('')}
                    style={{
                      minWidth: 32,
                      minHeight: 32,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}
                  >
                    <X size={15} color="var(--label-secondary)" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>

            <div
              className="ios-segmented"
              role="group"
              aria-label="Filter by watch status"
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
                    type="button"
                    aria-pressed={isSelected}
                    className={`ios-segment-btn ios-press ${isSelected ? 'active' : ''}`}
                    onClick={() => onSelectedStatusChange(tab)}
                  >
                    {isSelected && count > 0 ? `${tab} · ${count}` : tab}
                  </button>
                );
              })}
            </div>

            {selectedShelf !== null && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 2 }}>
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '5px 10px 5px 12px',
                    borderRadius: 999,
                    background: 'var(--accent-subtle)',
                    border: '1px solid var(--accent)',
                    color: 'var(--accent)',
                    fontFamily: 'var(--font-mono)',
                    fontSize: 11.5,
                    fontWeight: 500
                  }}
                >
                  <span>
                    SHELF · {selectedShelf === '__TOP_FOUR__' ? 'Top 4 Favourites' : selectedShelf}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedShelf(null)}
                    aria-label="Clear shelf filter"
                    style={{
                      color: 'var(--accent)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      width: 22,
                      height: 22
                    }}
                  >
                    <X size={13} aria-hidden="true" />
                  </button>
                </span>
              </div>
            )}
          </div>
        </div>
      </header>

      <div className="screen-body catalog-container">
        {/* Now Screening Hero */}
        {showHero && watchingContinueList[0] && (
          <NowScreening
            drama={watchingContinueList[0]}
            onIncrementEpisode={incrementEpisode}
            onOpenDetails={(id, posterEl) => onOpenDrama(id, posterEl)}
          />
        )}

        {/* Also In Progress Rail */}
        {alsoInProgress.length > 0 && (
          <section
            style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
            aria-label="Also in progress"
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between'
              }}
            >
              <span className="header-eyebrow" style={{ margin: 0 }}>
                ALSO IN PROGRESS · {alsoInProgress.length}
              </span>
            </div>

            <div className="horizontal-rail">
              {alsoInProgress.map((drama) => {
                const pct = Math.round(getProgressFraction(drama) * 100);
                const maxVal =
                  drama.totalEpisodes > 0
                    ? drama.totalEpisodes
                    : Math.max(1, drama.episodesWatched || 1);
                return (
                  <div key={`cw_${drama.id}`} className="in-progress-card">
                    <div
                      role="button"
                      tabIndex={0}
                      aria-label={`Open ${drama.title}, ${formatTimecode(
                        drama.currentSeason || 1,
                        drama.episodesWatched,
                        drama.totalEpisodes
                      )}`}
                      className="ios-press"
                      onClick={(e) => {
                        const frame = e.currentTarget.querySelector<HTMLElement>('.poster-frame');
                        onOpenDrama(drama.id, frame);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          const frame = e.currentTarget.querySelector<HTMLElement>('.poster-frame');
                          onOpenDrama(drama.id, frame);
                        }
                      }}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 12,
                        flex: 1,
                        minWidth: 0
                      }}
                    >
                      <div
                        className="poster-frame"
                        style={{
                          width: 48,
                          height: 72,
                          aspectRatio: 'auto',
                          borderRadius: 7,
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
                            textOverflow: 'ellipsis',
                            color: 'var(--label-primary)'
                          }}
                        >
                          {drama.title}
                        </div>
                        <div
                          style={{
                            fontFamily: 'var(--font-mono)',
                            fontSize: 11,
                            color: 'var(--label-secondary)',
                            marginTop: 3
                          }}
                        >
                          {formatTimecode(
                            drama.currentSeason || 1,
                            drama.episodesWatched,
                            drama.totalEpisodes
                          )}
                        </div>
                        <div
                          className="ticks"
                          role="progressbar"
                          aria-label={`${drama.title} progress`}
                          aria-valuenow={drama.episodesWatched}
                          aria-valuemin={0}
                          aria-valuemax={maxVal}
                          style={{ marginTop: 8 }}
                        >
                          <i style={{ width: `${drama.episodesWatched > 0 ? Math.max(6, pct) : 0}%` }} />
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      className="mono-plus-btn ios-press"
                      aria-label={`Mark next episode watched for ${drama.title}`}
                      onClick={(e) => incrementEpisode(drama, e)}
                    >
                      +1
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {displayedDramas.length === 0 ? (
          activeDramas.length === 0 ? (
            <div className="empty-stage">
              <div className="empty-stage-reel" aria-hidden="true">
                <ReelScene />
              </div>
              <div className="header-eyebrow" style={{ marginBottom: 10 }}>
                ARCHIVE · 00 TITLES
              </div>
              <h2 className="empty-stage-title">
                The projector is warm. The library is empty.
              </h2>
              <p className="empty-stage-copy">
                Search the live catalogue or browse what is screening this week to add your first
                series.
              </p>
              <button
                type="button"
                className="ios-btn-primary ios-press"
                onClick={onNavigateToDiscover}
                style={{ width: 'auto', minWidth: 168, marginTop: 22 }}
              >
                <Compass size={16} aria-hidden="true" />
                <span>Explore</span>
              </button>
            </div>
          ) : (
            <div
              style={{
                padding: '64px 20px',
                textAlign: 'center',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 10
              }}
            >
              <div className="header-eyebrow">NO MATCHING TITLES</div>
              <h2
                style={{
                  fontFamily: 'var(--font-display)',
                  fontSize: 'clamp(28px, 4vw, 40px)',
                  lineHeight: 1.08,
                  color: 'var(--label-primary)'
                }}
              >
                Nothing matches this selection.
              </h2>
              <p
                style={{
                  fontSize: 14,
                  color: 'var(--label-secondary)',
                  maxWidth: '38ch'
                }}
              >
                Adjust your search query, status tab, or active shelf and genre filters.
              </p>
              {(hasCustomFilters || searchQuery || selectedShelf || selectedStatus !== 'All') && (
                <button
                  type="button"
                  className="ios-btn-secondary ios-press"
                  onClick={() => {
                    onSearchQueryChange('');
                    onFilterStateChange({
                      sortOption: 'RECENTLY_ADDED',
                      selectedGenres: [],
                      minRating: 0,
                      onlyPartiallyDone: false
                    });
                    onSelectedStatusChange('All');
                    setSelectedShelf(null);
                  }}
                  style={{ width: 'auto', minWidth: 160, marginTop: 12 }}
                >
                  Clear filters
                </button>
              )}
            </div>
          )
        ) : layoutMode === 'GRID' ? (
          <div className={`poster-grid cols-${gridColumns || 3}`}>
            {displayedDramas.map((drama, index) => {
              const score = drama.myRating > 0 ? drama.myRating : drama.rating;
              const isSelected = selectedIds.includes(drama.id);
              const pct = Math.round(getProgressFraction(drama) * 100);
              const maxVal =
                drama.totalEpisodes > 0
                  ? drama.totalEpisodes
                  : Math.max(1, drama.episodesWatched || 1);
              const staggerStyle =
                index < 14
                  ? ({ '--stagger-idx': index } as React.CSSProperties)
                  : undefined;

              return (
                <div
                  key={drama.id}
                  className={`poster-card ${index < 14 ? 'stagger-in' : ''}`}
                  style={staggerStyle}
                  {...tiltHandlers}
                >
                  <div
                    role="button"
                    tabIndex={0}
                    aria-label={`${drama.title}, ${drama.status}, ${formatCompactEp(
                      drama.episodesWatched,
                      drama.totalEpisodes
                    )}`}
                    className="ios-press"
                    onClick={(e) => handleCardActivate(drama, e.currentTarget)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleCardActivate(drama, e.currentTarget);
                      }
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      setContextDrama(drama);
                    }}
                    style={{ display: 'flex', flexDirection: 'column', gap: 7 }}
                  >
                    <div
                      className="poster-frame"
                      style={{
                        outline: isSelected ? '2px solid var(--accent)' : undefined,
                        outlineOffset: isSelected ? 2 : undefined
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
                          <Star size={9} fill="currentColor" aria-hidden="true" />
                          <span>{score.toFixed(1)}</span>
                        </span>
                      )}
                      {drama.episodesWatched > 0 && (
                        <div
                          className="poster-progress-bar"
                          role="progressbar"
                          aria-label={`${drama.title} progress`}
                          aria-valuenow={drama.episodesWatched}
                          aria-valuemin={0}
                          aria-valuemax={maxVal}
                        >
                          <div
                            className="poster-progress-fill"
                            style={{ width: `${Math.max(8, pct)}%` }}
                          />
                        </div>
                      )}
                    </div>

                    <div className="poster-title">{drama.title}</div>
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 6,
                      marginTop: -2
                    }}
                  >
                    <span className="poster-meta">
                      {formatCompactEp(drama.episodesWatched, drama.totalEpisodes)}
                    </span>
                    <button
                      type="button"
                      className="ios-press"
                      aria-label={`More actions for ${drama.title}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setContextDrama(drama);
                      }}
                      style={{
                        color: 'var(--label-tertiary)',
                        minWidth: 28,
                        minHeight: 28,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        borderRadius: 6
                      }}
                    >
                      <MoreHorizontal size={15} aria-hidden="true" />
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
              const pct = Math.round(getProgressFraction(drama) * 100);
              const maxVal =
                drama.totalEpisodes > 0
                  ? drama.totalEpisodes
                  : Math.max(1, drama.episodesWatched || 1);

              return (
                <div key={drama.id} className="ios-grouped-row">
                  <div
                    role="button"
                    tabIndex={0}
                    aria-label={`Open ${drama.title}, ${drama.status}, ${formatTimecode(
                      drama.currentSeason || 1,
                      drama.episodesWatched,
                      drama.totalEpisodes
                    )}`}
                    className="ios-press"
                    onClick={(e) => {
                      const frame = e.currentTarget.querySelector<HTMLElement>('.poster-frame');
                      onOpenDrama(drama.id, frame);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        const frame = e.currentTarget.querySelector<HTMLElement>('.poster-frame');
                        onOpenDrama(drama.id, frame);
                      }
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 14,
                      flex: 1,
                      minWidth: 0
                    }}
                  >
                    <div
                      className="poster-frame"
                      style={{
                        width: 46,
                        height: 68,
                        aspectRatio: 'auto',
                        borderRadius: 7,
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
                          fontFamily: 'var(--font-mono)',
                          fontSize: 11.5,
                          color: 'var(--label-secondary)',
                          marginTop: 3
                        }}
                      >
                        {drama.status.toUpperCase()} ·{' '}
                        {formatTimecode(
                          drama.currentSeason || 1,
                          drama.episodesWatched,
                          drama.totalEpisodes
                        )}
                      </div>
                      {drama.episodesWatched > 0 && (
                        <div
                          className="ticks"
                          role="progressbar"
                          aria-label={`${drama.title} progress`}
                          aria-valuenow={drama.episodesWatched}
                          aria-valuemin={0}
                          aria-valuemax={maxVal}
                          style={{ marginTop: 7, maxWidth: 220 }}
                        >
                          <i style={{ width: `${Math.max(5, pct)}%` }} />
                        </div>
                      )}
                      {drama.notes && (
                        <div
                          style={{
                            fontSize: 12,
                            color: 'var(--label-tertiary)',
                            marginTop: 4,
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis'
                          }}
                        >
                          &ldquo;{drama.notes}&rdquo;
                        </div>
                      )}
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
                    {score > 0 && (
                      <span
                        style={{
                          fontFamily: 'var(--font-mono)',
                          fontSize: 12,
                          fontWeight: 600,
                          color: 'var(--star-gold)',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 3
                        }}
                      >
                        <Star size={12} fill="currentColor" aria-hidden="true" />
                        <span>{score.toFixed(1)}</span>
                      </span>
                    )}
                    <button
                      type="button"
                      className="mono-plus-btn ios-press"
                      aria-label={`Mark next episode watched for ${drama.title}`}
                      onClick={(e) => incrementEpisode(drama, e)}
                    >
                      +1
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Context Menu Sheet */}
      {contextDrama && (
        <div className="ios-modal-backdrop" onClick={() => setContextDrama(null)}>
          <div
            ref={contextSheetRef}
            className="ios-sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="library-context-sheet-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="ios-sheet-handle" aria-hidden="true" />
            <h3 id="library-context-sheet-title" style={{ marginBottom: 4 }}>
              {contextDrama.title}
            </h3>
            <p
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: 12,
                color: 'var(--label-secondary)',
                marginBottom: 16
              }}
            >
              {contextDrama.status.toUpperCase()} ·{' '}
              {formatTimecode(
                contextDrama.currentSeason || 1,
                contextDrama.episodesWatched,
                contextDrama.totalEpisodes
              )}
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <button
                type="button"
                className="ios-btn-primary ios-press"
                onClick={() => {
                  incrementEpisode(contextDrama);
                  setContextDrama(null);
                }}
              >
                Watched next episode
              </button>

              <div style={{ display: 'flex', gap: 8 }}>
                {(['Watching', 'Planned', 'Done'] as DramaStatus[]).map((st) => (
                  <button
                    key={st}
                    type="button"
                    className="ios-btn-secondary ios-press"
                    style={{
                      flex: 1,
                      background:
                        contextDrama.status === st
                          ? 'var(--accent-subtle)'
                          : 'var(--bg-tertiary)',
                      borderColor:
                        contextDrama.status === st ? 'var(--accent)' : 'var(--separator-strong)',
                      color:
                        contextDrama.status === st ? 'var(--accent)' : 'var(--label-primary)'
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
                type="button"
                className="ios-btn-secondary ios-press"
                onClick={() => {
                  setSelectionMode(true);
                  setSelectedIds([contextDrama.id]);
                  setContextDrama(null);
                }}
              >
                <CheckSquare size={16} aria-hidden="true" />
                <span>Select multiple shows</span>
              </button>

              <button
                type="button"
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
                <Share2 size={16} aria-hidden="true" />
                <span>Share TMDB link</span>
              </button>

              <button
                type="button"
                className="ios-btn-secondary ios-press"
                style={{ color: 'var(--destructive)' }}
                onClick={() => {
                  const target = contextDrama;
                  onMoveToRecycleBin(target);
                  setContextDrama(null);
                  onShowToast(`Moved "${target.title}" to Recycle Bin`);
                }}
              >
                <Trash2 size={16} aria-hidden="true" />
                <span>Move to Recycle Bin</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Sort & Filter Sheet */}
      {showFilterModal && (
        <div className="ios-modal-backdrop" onClick={() => setShowFilterModal(false)}>
          <div
            ref={filterSheetRef}
            className="ios-sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="library-filter-sheet-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="ios-sheet-handle" aria-hidden="true" />
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 16
              }}
            >
              <h3 id="library-filter-sheet-title">Sort &amp; Filter</h3>
              <button
                type="button"
                className="ios-press"
                style={{
                  color: 'var(--accent)',
                  fontFamily: 'var(--font-mono)',
                  fontSize: 12,
                  fontWeight: 600,
                  minHeight: 36,
                  padding: '0 8px'
                }}
                onClick={() => {
                  onFilterStateChange({
                    sortOption: 'RECENTLY_ADDED',
                    selectedGenres: [],
                    minRating: 0,
                    onlyPartiallyDone: false
                  });
                }}
              >
                RESET
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              <div>
                <div className="ios-section-header" style={{ paddingLeft: 0 }}>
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
                        type="button"
                        aria-pressed={active}
                        className="ios-press"
                        onClick={() =>
                          onFilterStateChange({ ...filterState, sortOption: opt })
                        }
                        style={{
                          minHeight: 36,
                          padding: '6px 13px',
                          borderRadius: 999,
                          fontSize: 13,
                          fontWeight: active ? 600 : 500,
                          background: active ? 'var(--accent)' : 'var(--bg-tertiary)',
                          border: `1px solid ${active ? 'var(--accent)' : 'var(--separator)'}`,
                          color: active ? 'var(--on-accent)' : 'var(--label-primary)'
                        }}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="ios-section-header" style={{ paddingLeft: 0 }}>
                  Season Progress
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={Boolean(filterState.onlyPartiallyDone)}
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
                    borderRadius: 14,
                    background: filterState.onlyPartiallyDone
                      ? 'var(--accent-subtle)'
                      : 'var(--bg-tertiary)',
                    border: `1px solid ${
                      filterState.onlyPartiallyDone ? 'var(--accent)' : 'var(--separator)'
                    }`,
                    gap: 12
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
                  <span
                    className={`ios-switch ${filterState.onlyPartiallyDone ? 'on' : ''}`}
                    aria-hidden="true"
                  >
                    <span className="ios-switch-thumb" />
                  </span>
                </button>
              </div>

              <div>
                <label
                  htmlFor="library-min-rating-range"
                  className="ios-section-header"
                  style={{ paddingLeft: 0, display: 'block' }}
                >
                  Minimum Rating:{' '}
                  {filterState.minRating > 0 ? `${filterState.minRating}.0+ / 10` : 'Any'}
                </label>
                <input
                  id="library-min-rating-range"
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
                  <div className="ios-section-header" style={{ paddingLeft: 0 }}>
                    Genres
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    {availableGenres.map((genre) => {
                      const active = filterState.selectedGenres.includes(genre);
                      return (
                        <button
                          key={genre}
                          type="button"
                          aria-pressed={active}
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
                            minHeight: 34,
                            padding: '5px 12px',
                            borderRadius: 999,
                            fontSize: 12.5,
                            fontWeight: active ? 600 : 500,
                            background: active ? 'var(--accent)' : 'var(--bg-tertiary)',
                            border: `1px solid ${active ? 'var(--accent)' : 'var(--separator)'}`,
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
                type="button"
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

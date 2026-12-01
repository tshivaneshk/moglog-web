import React, { useMemo, useState } from 'react';
import { Drama, FriendProfile } from '../types/models';
import { PosterImage } from './PosterImage';
import { ScrollableRail } from './ScrollableRail';
import { tiltHandlers } from '../services/motion';
import { Check, ChevronRight, Plus, RefreshCw, Search, Star, Users, X } from 'lucide-react';

interface DiscoverViewProps {
  hasApiKey: boolean;
  query: string;
  onQueryChange: (q: string) => void;
  searchResults: Drama[];
  isSearching: boolean;
  recentSearches: string[];
  onClearRecentSearches: () => void;
  rails: {
    isLoading: boolean;
    trending: Drama[];
    popular: Drama[];
    airingToday: Drama[];
    onTheAir: Drama[];
    error: string | null;
  };
  onRefreshRails: () => void;
  savedDramaIds: Set<number>;
  isSignedIn?: boolean;
  circleFriends?: FriendProfile[];
  unreadNudgesCount?: number;
  onOpenWatchCircle?: () => void;
  onOpenDrama: (drama: Drama, posterEl?: HTMLElement | null) => void;
  onQuickAddPlanned: (drama: Drama) => void;
  onNavigateToSettings: () => void;
}

const DISCOVER_GENRES = [
  'Drama',
  'Sci-Fi & Fantasy',
  'Action & Adventure',
  'Comedy',
  'Crime',
  'Mystery',
  'Animation',
  'Romance'
];

export const DiscoverView: React.FC<DiscoverViewProps> = ({
  hasApiKey,
  query,
  onQueryChange,
  searchResults,
  isSearching,
  recentSearches,
  onClearRecentSearches,
  rails,
  onRefreshRails,
  savedDramaIds,
  isSignedIn = false,
  circleFriends = [],
  unreadNudgesCount = 0,
  onOpenWatchCircle,
  onOpenDrama,
  onQuickAddPlanned,
  onNavigateToSettings
}) => {
  const [selectedGenre, setSelectedGenre] = useState<string | null>(null);

  const filterByGenre = (list: Drama[]) => {
    if (!selectedGenre) return list;
    const low = selectedGenre.toLowerCase();
    return list.filter((d) => (d.genres || '').toLowerCase().includes(low));
  };

  const filteredTrending = useMemo(
    () => filterByGenre(rails.trending),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rails.trending, selectedGenre]
  );
  const filteredPopular = useMemo(
    () => filterByGenre(rails.popular),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rails.popular, selectedGenre]
  );
  const filteredAiringToday = useMemo(
    () => filterByGenre(rails.airingToday),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rails.airingToday, selectedGenre]
  );
  const filteredOnTheAir = useMemo(
    () => filterByGenre(rails.onTheAir),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rails.onTheAir, selectedGenre]
  );

  const spotlightShow = useMemo(() => {
    return (
      filteredTrending.find((d) => Boolean(d.posterPath)) ||
      filteredPopular.find((d) => Boolean(d.posterPath)) ||
      null
    );
  }, [filteredTrending, filteredPopular]);

  const activeWatchItem = useMemo(() => {
    for (const f of circleFriends) {
      const first = f.currentlyWatching?.[0];
      if (first) return { friend: f, show: first };
    }
    return null;
  }, [circleFriends]);

  const renderPosterCard = (drama: Drama, index: number, isRailCard: boolean) => {
    const isSaved = savedDramaIds.has(drama.id);
    const staggerStyle =
      !isRailCard && index < 14
        ? ({ '--stagger-idx': index } as React.CSSProperties)
        : undefined;

    return (
      <div
        key={drama.id}
        className={`poster-card ${!isRailCard && index < 14 ? 'stagger-in' : ''}`}
        style={
          isRailCard
            ? { width: 144, flexShrink: 0, position: 'relative' }
            : { ...staggerStyle, position: 'relative' }
        }
        {...tiltHandlers}
      >
        <div
          role="button"
          tabIndex={0}
          aria-label={`${drama.title}${drama.releaseYear > 0 ? ` (${drama.releaseYear})` : ''}${
            drama.rating > 0 ? `, rated ${drama.rating.toFixed(1)}` : ''
          }`}
          className="ios-press"
          onClick={(e) => {
            const frame = e.currentTarget.querySelector<HTMLElement>('.poster-frame');
            onOpenDrama(drama, frame);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              const frame = e.currentTarget.querySelector<HTMLElement>('.poster-frame');
              onOpenDrama(drama, frame);
            }
          }}
          style={{ display: 'flex', flexDirection: 'column', gap: 7 }}
        >
          <div className="poster-frame">
            <PosterImage
              path={drama.posterPath}
              alt={drama.title}
              size="w342"
              priority={index < 8}
            />
            {drama.rating > 0 && (
              <span className="poster-rating-badge">
                <Star size={9} fill="currentColor" aria-hidden="true" />
                <span>{drama.rating.toFixed(1)}</span>
              </span>
            )}
          </div>

          <div className="poster-title">{drama.title}</div>
          {drama.releaseYear > 0 && (
            <div className="poster-meta" style={{ marginTop: -4 }}>
              {drama.releaseYear}
            </div>
          )}
        </div>

        <button
          type="button"
          className="ios-press"
          aria-label={isSaved ? `${drama.title} is in library` : `Add ${drama.title} to Planned`}
          onClick={(e) => {
            e.stopPropagation();
            if (!isSaved) onQuickAddPlanned(drama);
          }}
          style={{
            position: 'absolute',
            top: 7,
            left: 7,
            zIndex: 5,
            width: 32,
            height: 32,
            borderRadius: '50%',
            background: isSaved ? 'var(--accent)' : 'rgba(11, 10, 9, 0.82)',
            border: '1px solid rgba(244, 238, 228, 0.18)',
            color: isSaved ? 'var(--on-accent)' : '#f4eee4',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}
          title={isSaved ? 'In Library' : 'Quick Add to Planned'}
        >
          {isSaved ? (
            <Check size={14} aria-hidden="true" />
          ) : (
            <Plus size={15} aria-hidden="true" />
          )}
        </button>
      </div>
    );
  };

  const renderSkeletonRail = (label: string) => (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }} aria-hidden="true">
      <div className="header-eyebrow">{label}</div>
      <div className="horizontal-rail">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div key={idx} className="poster-card" style={{ width: 144, flexShrink: 0 }}>
            <div className="poster-frame">
              <div className="poster-shimmer" />
            </div>
          </div>
        ))}
      </div>
    </section>
  );

  return (
    <div className="ios-page discover-view">
      <header className="ios-header">
        <div className="ios-header-content">
          <div className="ios-header-top">
            <div className="header-eyebrow">
              {query.trim()
                ? isSearching
                  ? 'CATALOGUE · SEARCHING'
                  : `CATALOGUE · ${searchResults.length} RESULTS`
                : 'CATALOGUE · TMDB ARCHIVE'}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              {hasApiKey && (
                <button
                  type="button"
                  className="ios-circle-btn ios-press"
                  title="Refresh catalogue rails"
                  aria-label="Refresh catalogue rails"
                  onClick={onRefreshRails}
                >
                  <RefreshCw
                    size={16}
                    className={rails.isLoading ? 'spin' : ''}
                    aria-hidden="true"
                  />
                </button>
              )}
              {onOpenWatchCircle && (
                <button
                  type="button"
                  className="ios-circle-btn ios-press"
                  title="Watch Circle & Blend"
                  aria-label="Open Watch Circle"
                  onClick={onOpenWatchCircle}
                  style={{
                    background: unreadNudgesCount > 0 ? 'var(--accent-subtle)' : undefined,
                    color: unreadNudgesCount > 0 ? 'var(--accent)' : undefined
                  }}
                >
                  <Users size={17} aria-hidden="true" />
                  {unreadNudgesCount > 0 && (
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
              )}
            </div>
          </div>

          <h1 className="ios-large-title">Discover</h1>

          <div className="library-controls-wrapper">
            <div className="ios-search-row">
              <div className="ios-search-box">
                <Search size={16} color="var(--label-tertiary)" aria-hidden="true" />
                <input
                  type="search"
                  aria-label="Search TV series on TMDB"
                  value={query}
                  onChange={(e) => onQueryChange(e.target.value)}
                  placeholder="Search series, K-dramas, anime on TMDB…"
                />
                {query && (
                  <button
                    type="button"
                    className="ios-press"
                    aria-label="Clear search query"
                    onClick={() => onQueryChange('')}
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
          </div>
        </div>
      </header>

      <div className="screen-body catalog-container">
        {!hasApiKey ? (
          <div className="empty-stage">
            <div className="header-eyebrow" style={{ marginBottom: 10 }}>
              CREDENTIAL REQUIRED
            </div>
            <h2 className="empty-stage-title">Connect your personal TMDB key.</h2>
            <p className="empty-stage-copy">
              Add a TMDB API Key or v4 Read Access Token in Settings to unlock live search,
              curated screening rails, trailers, and cast credits.
            </p>
            <button
              type="button"
              className="ios-btn-primary ios-press"
              onClick={onNavigateToSettings}
              style={{ width: 'auto', minWidth: 210, marginTop: 22 }}
            >
              Configure TMDB Key in Settings
            </button>
          </div>
        ) : query.trim() ? (
          <section style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="header-eyebrow">
              {isSearching ? 'SEARCHING TMDB…' : `MATCHES · ${searchResults.length}`}
            </div>
            {isSearching && searchResults.length === 0 ? (
              <div className="poster-grid cols-3" aria-hidden="true">
                {Array.from({ length: 6 }).map((_, idx) => (
                  <div key={idx} className="poster-card">
                    <div className="poster-frame">
                      <div className="poster-shimmer" />
                    </div>
                  </div>
                ))}
              </div>
            ) : searchResults.length === 0 ? (
              <div style={{ padding: '48px 18px', textAlign: 'center' }}>
                <h2
                  style={{
                    fontFamily: 'var(--font-display)',
                    fontSize: 'clamp(26px, 4vw, 38px)',
                    color: 'var(--label-primary)'
                  }}
                >
                  No series found for &ldquo;{query.trim()}&rdquo;.
                </h2>
                <p style={{ fontSize: 14, color: 'var(--label-secondary)', marginTop: 8 }}>
                  Check spelling or try the original release title.
                </p>
              </div>
            ) : (
              <div className="poster-grid cols-3">
                {searchResults.map((drama, index) => renderPosterCard(drama, index, false))}
              </div>
            )}
          </section>
        ) : (
          <>
            {/* Watch Circle & Blend Live Banner */}
            {onOpenWatchCircle && (
              <button
                type="button"
                className="ios-card ios-press"
                onClick={onOpenWatchCircle}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 14,
                  padding: '14px 16px',
                  width: '100%',
                  textAlign: 'left'
                }}
              >
                <div className="ios-row-icon" aria-hidden="true">
                  <Users size={18} />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: 15, fontWeight: 600 }}>Watch Circle &amp; Blend</span>
                    {unreadNudgesCount > 0 && (
                      <span
                        style={{
                          padding: '1px 7px',
                          borderRadius: 999,
                          background: 'var(--accent)',
                          color: 'var(--on-accent)',
                          fontFamily: 'var(--font-mono)',
                          fontSize: 10.5,
                          fontWeight: 700
                        }}
                      >
                        {unreadNudgesCount} NEW
                      </span>
                    )}
                  </div>
                  <div
                    style={{
                      fontSize: 12.5,
                      color: 'var(--label-secondary)',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      marginTop: 2
                    }}
                  >
                    {!isSignedIn
                      ? 'Sign in with Google to compare shows and Taste Blend % with friends'
                      : activeWatchItem
                        ? `${activeWatchItem.friend.displayName} is watching ${activeWatchItem.show.title} (EP ${activeWatchItem.show.episodesWatched}${
                            activeWatchItem.show.totalEpisodes > 0
                              ? ` / ${activeWatchItem.show.totalEpisodes}`
                              : ''
                          })`
                        : circleFriends.length > 0
                          ? `${circleFriends.length} friend${
                              circleFriends.length > 1 ? 's' : ''
                            } connected · Open Taste Blend`
                          : 'Share your Circle Code to compare watchlists'}
                  </div>
                </div>
                <ChevronRight size={18} color="var(--label-tertiary)" aria-hidden="true" />
              </button>
            )}

            {recentSearches.length > 0 && (
              <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between'
                  }}
                >
                  <span className="header-eyebrow" style={{ margin: 0 }}>
                    RECENT QUERIES
                  </span>
                  <button
                    type="button"
                    className="ios-press"
                    onClick={onClearRecentSearches}
                    style={{
                      fontFamily: 'var(--font-mono)',
                      fontSize: 11.5,
                      color: 'var(--accent)',
                      fontWeight: 600,
                      minHeight: 32,
                      padding: '0 6px'
                    }}
                  >
                    CLEAR
                  </button>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {recentSearches.map((term) => (
                    <button
                      key={term}
                      type="button"
                      className="ios-press"
                      onClick={() => onQueryChange(term)}
                      style={{
                        minHeight: 36,
                        padding: '6px 13px',
                        borderRadius: 999,
                        background: 'var(--bg-secondary)',
                        border: '1px solid var(--separator)',
                        fontSize: 13
                      }}
                    >
                      {term}
                    </button>
                  ))}
                </div>
              </section>
            )}

            {/* Genre Filter Chip Strip */}
            {(rails.trending.length > 0 || rails.popular.length > 0) && (
              <div
                className="horizontal-rail"
                role="group"
                aria-label="Filter rails by genre"
                style={{ display: 'flex', gap: 8, paddingBottom: 2 }}
              >
                <button
                  type="button"
                  aria-pressed={selectedGenre === null}
                  className="ios-press"
                  onClick={() => setSelectedGenre(null)}
                  style={{
                    minHeight: 36,
                    padding: '6px 14px',
                    borderRadius: 999,
                    background: selectedGenre === null ? 'var(--accent)' : 'var(--bg-secondary)',
                    border: `1px solid ${
                      selectedGenre === null ? 'var(--accent)' : 'var(--separator)'
                    }`,
                    color: selectedGenre === null ? 'var(--on-accent)' : 'var(--label-primary)',
                    fontSize: 12.5,
                    fontWeight: 600,
                    whiteSpace: 'nowrap',
                    flexShrink: 0
                  }}
                >
                  All Genres
                </button>
                {DISCOVER_GENRES.map((genre) => {
                  const active = selectedGenre === genre;
                  return (
                    <button
                      key={genre}
                      type="button"
                      aria-pressed={active}
                      className="ios-press"
                      onClick={() => setSelectedGenre(active ? null : genre)}
                      style={{
                        minHeight: 36,
                        padding: '6px 14px',
                        borderRadius: 999,
                        background: active ? 'var(--accent)' : 'var(--bg-secondary)',
                        border: `1px solid ${active ? 'var(--accent)' : 'var(--separator)'}`,
                        color: active ? 'var(--on-accent)' : 'var(--label-secondary)',
                        fontSize: 12.5,
                        fontWeight: active ? 600 : 500,
                        whiteSpace: 'nowrap',
                        flexShrink: 0
                      }}
                    >
                      {genre}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Featured #1 Trending Spotlight Card */}
            {spotlightShow && !selectedGenre && (
              <div
                className="ios-card"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 18,
                  padding: 18,
                  flexWrap: 'wrap'
                }}
              >
                <div
                  role="button"
                  tabIndex={0}
                  aria-label={`Open ${spotlightShow.title}`}
                  className="poster-card ios-press"
                  onClick={(e) => {
                    const frame = e.currentTarget.querySelector<HTMLElement>('.poster-frame');
                    onOpenDrama(spotlightShow, frame);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      const frame = e.currentTarget.querySelector<HTMLElement>('.poster-frame');
                      onOpenDrama(spotlightShow, frame);
                    }
                  }}
                  style={{ width: 104, flexShrink: 0 }}
                  {...tiltHandlers}
                >
                  <div className="poster-frame">
                    <PosterImage
                      path={spotlightShow.posterPath}
                      alt={spotlightShow.title}
                      size="w342"
                      priority={true}
                    />
                  </div>
                </div>

                <div
                  style={{
                    flex: 1,
                    minWidth: 200,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <span
                      style={{
                        padding: '3px 8px',
                        borderRadius: 6,
                        background: 'var(--accent-subtle)',
                        border: '1px solid var(--separator-strong)',
                        color: 'var(--accent)',
                        fontFamily: 'var(--font-mono)',
                        fontSize: 10.5,
                        fontWeight: 600,
                        letterSpacing: '0.08em'
                      }}
                    >
                      01 · FEATURED THIS WEEK
                    </span>
                    {spotlightShow.rating > 0 && (
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 3,
                          fontFamily: 'var(--font-mono)',
                          fontSize: 12,
                          fontWeight: 600,
                          color: 'var(--star-gold)'
                        }}
                      >
                        <Star size={11} fill="currentColor" aria-hidden="true" />
                        <span>{spotlightShow.rating.toFixed(1)}</span>
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    className="ios-press"
                    onClick={() => onOpenDrama(spotlightShow)}
                    style={{
                      textAlign: 'left',
                      fontFamily: 'var(--font-display)',
                      fontSize: 'clamp(26px, 3.6vw, 38px)',
                      lineHeight: 1.04,
                      color: 'var(--label-primary)'
                    }}
                  >
                    {spotlightShow.title}
                  </button>

                  {(spotlightShow.releaseYear > 0 || spotlightShow.genres) && (
                    <div
                      style={{
                        fontFamily: 'var(--font-mono)',
                        fontSize: 11.5,
                        color: 'var(--label-tertiary)'
                      }}
                    >
                      {[spotlightShow.releaseYear || '', spotlightShow.genres]
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                  )}

                  {spotlightShow.overview && (
                    <p
                      style={{
                        fontSize: 13.5,
                        color: 'var(--label-secondary)',
                        lineHeight: 1.5,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        display: '-webkit-box',
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: 'vertical',
                        maxWidth: '62ch'
                      }}
                    >
                      {spotlightShow.overview}
                    </p>
                  )}

                  <div style={{ display: 'flex', gap: 10, marginTop: 6, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="ios-press"
                      onClick={() => {
                        if (!savedDramaIds.has(spotlightShow.id)) {
                          onQuickAddPlanned(spotlightShow);
                        } else {
                          onOpenDrama(spotlightShow);
                        }
                      }}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        minHeight: 40,
                        padding: '8px 16px',
                        borderRadius: 'var(--radius-btn)',
                        background: savedDramaIds.has(spotlightShow.id)
                          ? 'var(--bg-tertiary)'
                          : 'var(--accent)',
                        border: `1px solid ${
                          savedDramaIds.has(spotlightShow.id)
                            ? 'var(--separator-strong)'
                            : 'var(--accent)'
                        }`,
                        color: savedDramaIds.has(spotlightShow.id)
                          ? 'var(--accent)'
                          : 'var(--on-accent)',
                        fontSize: 13,
                        fontWeight: 600
                      }}
                    >
                      {savedDramaIds.has(spotlightShow.id) ? (
                        <>
                          <Check size={15} aria-hidden="true" />
                          <span>In Library</span>
                        </>
                      ) : (
                        <>
                          <Plus size={15} aria-hidden="true" />
                          <span>Add to Watchlist</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {rails.error && (
              <div className="ios-card" style={{ color: 'var(--destructive)', fontSize: 14 }}>
                {rails.error}
              </div>
            )}

            {rails.isLoading &&
            rails.trending.length === 0 &&
            rails.popular.length === 0 ? (
              <>
                {renderSkeletonRail('TRENDING THIS WEEK')}
                {renderSkeletonRail('POPULAR ON TV')}
              </>
            ) : (
              (
                [
                  ['Trending This Week', filteredTrending],
                  ['Popular on TV', filteredPopular],
                  ['Airing Today', filteredAiringToday],
                  ['Currently On The Air', filteredOnTheAir]
                ] as [string, Drama[]][]
              ).map(([title, list]) =>
                list.length > 0 ? (
                  <section
                    key={title}
                    style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
                  >
                    <h2
                      style={{
                        fontFamily: 'var(--font-display)',
                        fontSize: 28,
                        lineHeight: 1.1,
                        color: 'var(--label-primary)'
                      }}
                    >
                      {title}
                    </h2>
                    <ScrollableRail scrollStep={460}>
                      {list.map((d, i) => renderPosterCard(d, i, true))}
                    </ScrollableRail>
                  </section>
                ) : null
              )
            )}
          </>
        )}
      </div>
    </div>
  );
};

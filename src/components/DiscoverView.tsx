import React, { useMemo, useState } from 'react';
import { Drama, FriendProfile } from '../types/models';
import { PosterImage } from './PosterImage';
import { ScrollableRail } from './ScrollableRail';
import { Check, ChevronRight, KeyRound, Plus, Search, Star, Users, X } from 'lucide-react';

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
  onOpenDrama: (drama: Drama) => void;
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

  const filteredTrending = useMemo(() => filterByGenre(rails.trending), [rails.trending, selectedGenre]);
  const filteredPopular = useMemo(() => filterByGenre(rails.popular), [rails.popular, selectedGenre]);
  const filteredAiringToday = useMemo(() => filterByGenre(rails.airingToday), [rails.airingToday, selectedGenre]);
  const filteredOnTheAir = useMemo(() => filterByGenre(rails.onTheAir), [rails.onTheAir, selectedGenre]);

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
  const renderShowCard = (drama: Drama, index = 0) => {
    const isSaved = savedDramaIds.has(drama.id);
    return (
      <div
        key={drama.id}
        className="poster-card ios-press"
        onClick={() => onOpenDrama(drama)}
        style={{ width: 132, flexShrink: 0 }}
      >
        <div className="poster-frame">
          <PosterImage
            path={drama.posterPath}
            alt={drama.title}
            size="w342"
            priority={index < 6}
          />

          {drama.rating > 0 && (
            <span className="poster-rating-badge">
              <Star size={10} fill="currentColor" />
              {drama.rating.toFixed(1)}
            </span>
          )}

          <button
            className="ios-press"
            onClick={(e) => {
              e.stopPropagation();
              if (!isSaved) onQuickAddPlanned(drama);
            }}
            style={{
              position: 'absolute',
              bottom: 7,
              right: 7,
              width: 28,
              height: 28,
              borderRadius: '50%',
              background: isSaved ? 'var(--accent)' : 'rgba(0,0,0,0.75)',
              color: isSaved ? 'var(--on-accent)' : '#FFFFFF',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              backdropFilter: 'blur(6px)'
            }}
            title={isSaved ? 'In Library' : 'Quick Add to Planned'}
          >
            {isSaved ? <Check size={15} /> : <Plus size={16} />}
          </button>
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
        {drama.releaseYear > 0 && (
          <div style={{ fontSize: 11, color: 'var(--label-secondary)' }}>
            {drama.releaseYear}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="ios-page discover-view">
      <header className="ios-header">
        <div className="ios-header-content">
          <div className="ios-header-top">
            <span />
            {onOpenWatchCircle && (
              <button
                className="ios-circle-btn ios-press"
                title="Watch Circle & Blend"
                onClick={onOpenWatchCircle}
                style={{
                  position: 'relative',
                  background: unreadNudgesCount > 0 ? 'var(--accent-subtle)' : undefined,
                  color: unreadNudgesCount > 0 ? 'var(--accent)' : undefined
                }}
              >
                <Users size={17} />
                {unreadNudgesCount > 0 && (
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
            )}
          </div>
          <h1 className="ios-large-title">Discover</h1>

          <div className="library-controls-wrapper" style={{ marginTop: 4 }}>
            <div className="ios-search-row">
              <div className="ios-search-box">
                <Search size={16} color="var(--label-secondary)" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => onQueryChange(e.target.value)}
                  placeholder="Search TV series, K-dramas, anime on TMDB…"
                />
                {query && (
                  <button className="ios-press" onClick={() => onQueryChange('')}>
                    <X size={15} color="var(--label-secondary)" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </header>

      <main className="screen-body catalog-container">
        {!hasApiKey ? (
          <div
            className="ios-card"
            style={{
              textAlign: 'center',
              padding: '44px 24px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 14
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
              <KeyRound size={30} />
            </div>
            <h2 style={{ fontSize: 20, fontWeight: 700 }}>TMDB API Key Required</h2>
            <p style={{ fontSize: 14, color: 'var(--label-secondary)', maxWidth: 360 }}>
              Add your personal TMDB API Key or v4 Read Access Token in Settings to unlock
              live TV search, Trending & Popular rails, trailers, and cast metadata.
            </p>
            <button
              className="ios-press"
              onClick={onNavigateToSettings}
              style={{
                marginTop: 4,
                padding: '11px 24px',
                borderRadius: 999,
                background: 'var(--accent)',
                color: 'var(--on-accent)',
                fontWeight: 600,
                fontSize: 14
              }}
            >
              Configure TMDB Key in Settings
            </button>
          </div>
        ) : query.trim() ? (
          <section style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <h2 style={{ fontSize: 17, fontWeight: 700 }}>
              {isSearching ? 'Searching TMDB…' : `Results (${searchResults.length})`}
            </h2>
            <div className="poster-grid cols-3">
              {searchResults.map((drama, index) => {
                const isSaved = savedDramaIds.has(drama.id);
                return (
                  <div
                    key={drama.id}
                    className="poster-card ios-press"
                    onClick={() => onOpenDrama(drama)}
                  >
                    <div className="poster-frame">
                      <PosterImage
                        path={drama.posterPath}
                        alt={drama.title}
                        size="w342"
                        priority={index < 9}
                      />
                      {drama.rating > 0 && (
                        <span className="poster-rating-badge">
                          <Star size={10} fill="currentColor" />
                          {drama.rating.toFixed(1)}
                        </span>
                      )}
                      <button
                        className="ios-press"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (!isSaved) onQuickAddPlanned(drama);
                        }}
                        style={{
                          position: 'absolute',
                          bottom: 7,
                          right: 7,
                          width: 28,
                          height: 28,
                          borderRadius: '50%',
                          background: isSaved ? 'var(--accent)' : 'rgba(0,0,0,0.75)',
                          color: isSaved ? 'var(--on-accent)' : '#FFFFFF',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center'
                        }}
                      >
                        {isSaved ? <Check size={15} /> : <Plus size={16} />}
                      </button>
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
                  </div>
                );
              })}
            </div>
          </section>
        ) : (
          <>
            {/* Watch Circle & Blend Live Banner */}
            {onOpenWatchCircle && (
              <div
                className="ios-card ios-press"
                onClick={onOpenWatchCircle}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 14,
                  padding: '14px 16px',
                  borderRadius: 18,
                  cursor: 'pointer'
                }}
              >
                <div
                  style={{
                    width: 42,
                    height: 42,
                    borderRadius: '50%',
                    background: 'var(--accent-subtle)',
                    color: 'var(--accent)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0
                  }}
                >
                  <Users size={20} />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: 15, fontWeight: 700 }}>Watch Circle & Blend</span>
                    {unreadNudgesCount > 0 && (
                      <span
                        style={{
                          padding: '1px 7px',
                          borderRadius: 999,
                          background: 'var(--accent)',
                          color: 'var(--on-accent)',
                          fontSize: 11,
                          fontWeight: 700
                        }}
                      >
                        {unreadNudgesCount} new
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
                      ? 'Sign in with Google to compare shows & Taste Blend % with friends'
                      : activeWatchItem
                        ? `${activeWatchItem.friend.displayName} is watching ${activeWatchItem.show.title} (Ep ${activeWatchItem.show.episodesWatched}${activeWatchItem.show.totalEpisodes > 0 ? `/${activeWatchItem.show.totalEpisodes}` : ''})`
                        : circleFriends.length > 0
                          ? `${circleFriends.length} friend${circleFriends.length > 1 ? 's' : ''} connected · Click to view Taste Blend`
                          : 'Share your Circle Code to race episodes & blend watchlists'}
                  </div>
                </div>
                <ChevronRight size={18} color="var(--label-secondary)" />
              </div>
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
                  <span
                    style={{
                      fontSize: 12,
                      fontWeight: 600,
                      textTransform: 'uppercase',
                      color: 'var(--label-secondary)'
                    }}
                  >
                    Recent Searches
                  </span>
                  <button
                    className="ios-press"
                    onClick={onClearRecentSearches}
                    style={{ fontSize: 12, color: 'var(--accent)', fontWeight: 600 }}
                  >
                    Clear
                  </button>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {recentSearches.map((term) => (
                    <button
                      key={term}
                      className="ios-press"
                      onClick={() => onQueryChange(term)}
                      style={{
                        padding: '6px 12px',
                        borderRadius: 999,
                        background: 'var(--bg-secondary)',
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
                style={{ display: 'flex', gap: 8, paddingBottom: 2 }}
              >
                <button
                  type="button"
                  className="ios-press"
                  onClick={() => setSelectedGenre(null)}
                  style={{
                    padding: '7px 14px',
                    borderRadius: 999,
                    background: selectedGenre === null ? 'var(--accent)' : 'var(--bg-secondary)',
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
                      className="ios-press"
                      onClick={() => setSelectedGenre(active ? null : genre)}
                      style={{
                        padding: '7px 14px',
                        borderRadius: 999,
                        background: active ? 'var(--accent)' : 'var(--bg-secondary)',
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

            {/* Featured #1 Trending Spotlight Hero Card */}
            {spotlightShow && !selectedGenre && (
              <div
                className="ios-card ios-press"
                onClick={() => onOpenDrama(spotlightShow)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 18,
                  padding: 16,
                  borderRadius: 20,
                  background: 'linear-gradient(135deg, var(--bg-secondary), var(--bg-tertiary))',
                  border: '1px solid var(--separator)',
                  cursor: 'pointer'
                }}
              >
                <div
                  style={{
                    position: 'relative',
                    width: 96,
                    aspectRatio: '0.68',
                    borderRadius: 12,
                    overflow: 'hidden',
                    background: 'var(--bg-tertiary)',
                    flexShrink: 0
                  }}
                >
                  <PosterImage
                    path={spotlightShow.posterPath}
                    alt={spotlightShow.title}
                    size="w342"
                    priority={true}
                  />
                </div>
                <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span
                      style={{
                        padding: '2px 8px',
                        borderRadius: 6,
                        background: 'var(--accent-subtle)',
                        color: 'var(--accent)',
                        fontSize: 10.5,
                        fontWeight: 800,
                        letterSpacing: '0.04em'
                      }}
                    >
                      #1 TRENDING NOW
                    </span>
                    {spotlightShow.rating > 0 && (
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 3,
                          fontSize: 12.5,
                          fontWeight: 700,
                          color: 'var(--star-gold)'
                        }}
                      >
                        <Star size={12} fill="currentColor" />
                        {spotlightShow.rating.toFixed(1)}
                      </span>
                    )}
                  </div>
                  <h2
                    style={{
                      fontSize: 20,
                      fontWeight: 800,
                      lineHeight: 1.2,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      display: '-webkit-box',
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: 'vertical'
                    }}
                  >
                    {spotlightShow.title}
                  </h2>
                  {(spotlightShow.releaseYear > 0 || spotlightShow.genres) && (
                    <div style={{ fontSize: 12.5, color: 'var(--label-secondary)' }}>
                      {[spotlightShow.releaseYear || '', spotlightShow.genres]
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                  )}
                  {spotlightShow.overview && (
                    <p
                      style={{
                        fontSize: 12.5,
                        color: 'var(--label-secondary)',
                        lineHeight: 1.45,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        display: '-webkit-box',
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: 'vertical',
                        margin: 0
                      }}
                    >
                      {spotlightShow.overview}
                    </p>
                  )}
                  <div style={{ marginTop: 4 }}>
                    <button
                      type="button"
                      className="ios-press"
                      onClick={(e) => {
                        e.stopPropagation();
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
                        padding: '7px 14px',
                        borderRadius: 999,
                        background: savedDramaIds.has(spotlightShow.id)
                          ? 'var(--bg-tertiary)'
                          : 'var(--accent)',
                        color: savedDramaIds.has(spotlightShow.id)
                          ? 'var(--accent)'
                          : 'var(--on-accent)',
                        fontSize: 12.5,
                        fontWeight: 700
                      }}
                    >
                      {savedDramaIds.has(spotlightShow.id) ? (
                        <>
                          <Check size={14} />
                          <span>In Library</span>
                        </>
                      ) : (
                        <>
                          <Plus size={14} />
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

            {(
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
                  <h2 style={{ fontSize: 18, fontWeight: 700 }}>{title}</h2>
                  <ScrollableRail scrollStep={460}>
                    {list.map((d, i) => renderShowCard(d, i))}
                  </ScrollableRail>
                </section>
              ) : null
            )}
          </>
        )}
      </main>
    </div>
  );
};

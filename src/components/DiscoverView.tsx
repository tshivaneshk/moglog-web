import React from 'react';
import { Drama } from '../types/models';
import { getOptimizedPosterUrl } from '../services/tmdb';
import { Check, KeyRound, Plus, RefreshCw, Search, Star, X } from 'lucide-react';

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
  onOpenDrama: (drama: Drama) => void;
  onQuickAddPlanned: (drama: Drama) => void;
  onNavigateToSettings: () => void;
}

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
  onOpenDrama,
  onQuickAddPlanned,
  onNavigateToSettings
}) => {
  const renderShowCard = (drama: Drama) => {
    const isSaved = savedDramaIds.has(drama.id);
    return (
      <div
        key={drama.id}
        className="poster-card ios-press"
        onClick={() => onOpenDrama(drama)}
        style={{ width: 132, flexShrink: 0 }}
      >
        <div className="poster-frame">
          <div
            style={{
              width: '100%',
              height: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 12,
              padding: 8,
              textAlign: 'center',
              color: 'var(--label-secondary)'
            }}
          >
            {drama.title}
          </div>
          {drama.posterPath && (
            <img
              src={getOptimizedPosterUrl(drama.posterPath, 'w342')}
              alt={drama.title}
              loading="lazy"
              decoding="async"
              onError={(e) => {
                (e.currentTarget as HTMLElement).style.display = 'none';
              }}
              style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
            />
          )}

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
            {hasApiKey && (
              <button
                className="ios-circle-btn ios-press"
                title="Refresh Feed"
                onClick={onRefreshRails}
              >
                <RefreshCw size={17} />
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
              {searchResults.map((drama) => {
                const isSaved = savedDramaIds.has(drama.id);
                return (
                  <div
                    key={drama.id}
                    className="poster-card ios-press"
                    onClick={() => onOpenDrama(drama)}
                  >
                    <div className="poster-frame">
                      <div
                        style={{
                          width: '100%',
                          height: '100%',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          padding: 8,
                          fontSize: 12,
                          textAlign: 'center',
                          color: 'var(--label-secondary)'
                        }}
                      >
                        {drama.title}
                      </div>
                      {drama.posterPath && (
                        <img
                          src={getOptimizedPosterUrl(drama.posterPath, 'w342')}
                          alt={drama.title}
                          loading="lazy"
                          decoding="async"
                          onError={(e) => {
                            (e.currentTarget as HTMLElement).style.display = 'none';
                          }}
                          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
                        />
                      )}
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

            {rails.error && (
              <div className="ios-card" style={{ color: 'var(--destructive)', fontSize: 14 }}>
                {rails.error}
              </div>
            )}

            {(
              [
                ['Trending This Week', rails.trending],
                ['Popular on TV', rails.popular],
                ['Airing Today', rails.airingToday],
                ['Currently On The Air', rails.onTheAir]
              ] as [string, Drama[]][]
            ).map(([title, list]) =>
              list.length > 0 ? (
                <section
                  key={title}
                  style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
                >
                  <h2 style={{ fontSize: 18, fontWeight: 700 }}>{title}</h2>
                  <div className="horizontal-rail">{list.map(renderShowCard)}</div>
                </section>
              ) : null
            )}
          </>
        )}
      </main>
    </div>
  );
};

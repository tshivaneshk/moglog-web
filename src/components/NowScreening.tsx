import React, { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Play } from 'lucide-react';
import { Drama, getProgressFraction } from '../types/models';
import { getOptimizedPosterUrl } from '../services/tmdb';
import { formatTimecode, tiltHandlers } from '../services/motion';
import { getGenerativePosterBackground, PosterImage } from './PosterImage';

interface NowScreeningProps {
  drama: Drama;
  onIncrementEpisode: (drama: Drama, e?: React.MouseEvent) => void;
  onOpenDetails: (dramaId: number, posterEl?: HTMLElement | null) => void;
}

export const NowScreening: React.FC<NowScreeningProps> = ({
  drama,
  onIncrementEpisode,
  onOpenDetails
}) => {
  const posterFrameRef = useRef<HTMLDivElement | null>(null);
  const backdropUrl = getOptimizedPosterUrl(drama.posterPath, 'w500');
  const [backdropFailed, setBackdropFailed] = useState(false);

  useEffect(() => {
    setBackdropFailed(false);
  }, [backdropUrl]);

  useEffect(() => {
    if (!backdropUrl) return;
    const probe = new Image();
    probe.onload = () => setBackdropFailed(false);
    probe.onerror = () => setBackdropFailed(true);
    probe.src = backdropUrl;
  }, [backdropUrl]);

  const pct = Math.round(getProgressFraction(drama) * 100);
  const remaining =
    drama.totalEpisodes > 0 ? Math.max(0, drama.totalEpisodes - drama.episodesWatched) : null;
  const maxVal = drama.totalEpisodes > 0 ? drama.totalEpisodes : Math.max(1, drama.episodesWatched || 1);
  const timecode = formatTimecode(
    drama.currentSeason || 1,
    drama.episodesWatched,
    drama.totalEpisodes
  );

  const backdropStyle: React.CSSProperties =
    backdropUrl && !backdropFailed
      ? { backgroundImage: `url("${backdropUrl}")` }
      : { background: getGenerativePosterBackground(drama.title) };

  return (
    <section className="now-screening" aria-label={`Now screening: ${drama.title}`}>
      <div className="now-screening-backdrop" style={backdropStyle} aria-hidden="true" />
      <div className="now-screening-scrim" aria-hidden="true" />

      <div className="now-screening-grid">
        <div style={{ minWidth: 0 }}>
          <div className="now-screening-live">
            <span className="now-screening-dot" aria-hidden="true" />
            <span>NOW SCREENING</span>
          </div>

          <h2 className="now-screening-title">{drama.title}</h2>

          <div className="now-screening-meta">
            <span>{timecode}</span>
            {remaining !== null && (
              <>
                <span aria-hidden="true" style={{ color: 'var(--label-tertiary)' }}>
                  ·
                </span>
                <span style={{ color: 'var(--accent)' }}>
                  {remaining === 0 ? 'All episodes watched' : `${remaining} to go`}
                </span>
              </>
            )}
            {drama.releaseYear > 0 && (
              <>
                <span aria-hidden="true" style={{ color: 'var(--label-tertiary)' }}>
                  ·
                </span>
                <span>{drama.releaseYear}</span>
              </>
            )}
          </div>

          <div
            className="ticks"
            role="progressbar"
            aria-label={`Episode progress for ${drama.title}`}
            aria-valuenow={drama.episodesWatched}
            aria-valuemin={0}
            aria-valuemax={maxVal}
            style={{ marginTop: 14, maxWidth: 460 }}
          >
            <i style={{ width: `${drama.episodesWatched > 0 ? Math.max(4, pct) : 0}%` }} />
          </div>

          {drama.overview && <p className="now-screening-overview">{drama.overview}</p>}

          <div className="now-screening-actions">
            <button
              type="button"
              className="ios-btn-primary ios-press"
              onClick={(e) => onIncrementEpisode(drama, e)}
            >
              <Play size={16} fill="currentColor" aria-hidden="true" />
              <span>Watched next episode</span>
            </button>
            <button
              type="button"
              className="ios-btn-secondary ios-press"
              onClick={() => onOpenDetails(drama.id, posterFrameRef.current)}
            >
              <span>Open details</span>
              <ArrowUpRight size={16} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div
          className="now-screening-poster poster-card"
          {...tiltHandlers}
        >
          <div
            ref={posterFrameRef}
            role="button"
            tabIndex={0}
            aria-label={`Open details for ${drama.title}`}
            className="poster-frame ios-press"
            onClick={() => onOpenDetails(drama.id, posterFrameRef.current)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onOpenDetails(drama.id, posterFrameRef.current);
              }
            }}
          >
            <PosterImage
              path={drama.posterPath}
              alt={drama.title}
              size="w500"
              priority={true}
            />
          </div>
        </div>
      </div>
    </section>
  );
};

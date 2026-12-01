import React, { useMemo, useRef, useState } from 'react';
import { PosterImage } from './PosterImage';
import { Drama, getGenreList } from '../types/models';
import {
  computeBingePersona,
  generateAndDownloadWrappedCard,
  getPrestigeTiersCatalog
} from '../services/wrappedCardCanvas';
import { formatTimecode, useDialogFocusTrap } from '../services/motion';
import {
  Award,
  Calendar,
  ChevronRight,
  Clock,
  Download,
  Share2,
  Star,
  X
} from 'lucide-react';

interface StatsViewProps {
  dramas: Drama[];
  onOpenDrama: (id: number, posterEl?: HTMLElement | null) => void;
  onShowToast?: (msg: string) => void;
}

export const StatsView: React.FC<StatsViewProps> = ({ dramas, onOpenDrama, onShowToast }) => {
  const [showTiersModal, setShowTiersModal] = useState(false);
  const tiersSheetRef = useRef<HTMLDivElement | null>(null);
  useDialogFocusTrap(showTiersModal, tiersSheetRef, () => setShowTiersModal(false));

  const activeDramas = useMemo(() => dramas.filter((d) => !d.isDeleted), [dramas]);
  const watchingCount = activeDramas.filter((d) => d.status === 'Watching').length;
  const plannedCount = activeDramas.filter((d) => d.status === 'Planned').length;
  const doneCount = activeDramas.filter((d) => d.status === 'Done').length;

  const totalEpisodesWatched = activeDramas.reduce((acc, d) => {
    if (d.status === 'Done' && d.episodesWatched === 0 && d.totalEpisodes > 0) {
      return acc + d.totalEpisodes;
    }
    return acc + d.episodesWatched;
  }, 0);

  const estimatedHours = Math.floor((totalEpisodesWatched * 45) / 60);

  const genreBreakdown = useMemo(() => {
    const counts = new Map<string, number>();
    activeDramas.forEach((d) => {
      getGenreList(d).forEach((g) => {
        counts.set(g, (counts.get(g) || 0) + 1);
      });
    });
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);
  }, [activeDramas]);

  const topGenre = genreBreakdown[0]?.[0] || 'Drama';

  const persona = useMemo(() => {
    return computeBingePersona(
      estimatedHours,
      doneCount,
      activeDramas.length,
      totalEpisodesWatched,
      topGenre
    );
  }, [estimatedHours, doneCount, activeDramas.length, totalEpisodesWatched, topGenre]);

  const watchingDramas = useMemo(
    () => activeDramas.filter((d) => d.status === 'Watching'),
    [activeDramas]
  );

  const remainingWatchingEpisodes = useMemo(() => {
    return watchingDramas.reduce((sum, d) => {
      if (d.totalEpisodes > d.episodesWatched) {
        return sum + (d.totalEpisodes - d.episodesWatched);
      }
      return sum;
    }, 0);
  }, [watchingDramas]);

  const remainingWatchingHours = Math.round((remainingWatchingEpisodes * 45) / 60);

  const upcomingAiringDramas = useMemo(() => {
    return activeDramas
      .filter(
        (d) =>
          Boolean(d.nextEpisodeAirDate) &&
          (d.status === 'Watching' || d.status === 'Planned')
      )
      .sort((a, b) => (a.nextEpisodeAirDate || '').localeCompare(b.nextEpisodeAirDate || ''))
      .slice(0, 8);
  }, [activeDramas]);

  const tvDiaryEntries = useMemo(() => {
    return [...activeDramas]
      .filter((d) => (d.updatedAt || 0) > 0 || (d.completedAt || 0) > 0 || (d.addedAt || 0) > 0)
      .sort((a, b) => {
        const aTs = Math.max(a.completedAt || 0, a.updatedAt || 0, a.addedAt || 0);
        const bTs = Math.max(b.completedAt || 0, b.updatedAt || 0, b.addedAt || 0);
        return bTs - aTs;
      })
      .slice(0, 7);
  }, [activeDramas]);

  const monthlyActivity = useMemo(() => {
    const now = new Date();
    const buckets: { label: string; count: number }[] = [];
    for (let i = 11; i >= 0; i--) {
      const dt = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const yr = dt.getFullYear();
      const mo = dt.getMonth();
      const label = dt.toLocaleString('en-US', { month: 'short' }).toUpperCase();
      const count = activeDramas.filter((d) => {
        const ts = d.completedAt > 0 ? d.completedAt : d.updatedAt > 0 ? d.updatedAt : d.addedAt;
        if (!ts) return false;
        const tDate = new Date(ts);
        return tDate.getFullYear() === yr && tDate.getMonth() === mo;
      }).length;
      buckets.push({ label, count });
    }
    return buckets;
  }, [activeDramas]);

  const currentStreakMonths = useMemo(() => {
    let s = 0;
    for (let i = monthlyActivity.length - 1; i >= 0; i--) {
      if (monthlyActivity[i].count > 0) s++;
      else break;
    }
    return s;
  }, [monthlyActivity]);

  const topRatedShows = useMemo(() => {
    return [...activeDramas]
      .sort(
        (a, b) =>
          (b.myRating > 0 ? b.myRating : b.rating) -
          (a.myRating > 0 ? a.myRating : a.rating)
      )
      .slice(0, 5);
  }, [activeDramas]);

  const handleShareWrapped = () => {
    generateAndDownloadWrappedCard(
      {
        persona,
        topGenre,
        hoursWatched: estimatedHours,
        episodesWatched: totalEpisodesWatched,
        doneCount,
        totalShows: activeDramas.length,
        streakMonths: currentStreakMonths,
        topShows: topRatedShows
      },
      onShowToast
    );
  };

  const totalForRing = Math.max(1, watchingCount + plannedCount + doneCount);
  const watchPct = (watchingCount / totalForRing) * 100;
  const planPct = (plannedCount / totalForRing) * 100;

  return (
    <div className="ios-page stats-view">
      <header className="ios-header">
        <div className="ios-header-content">
          <div className="ios-header-top">
            <div className="header-eyebrow">
              ARCHIVE METRICS · {activeDramas.length}{' '}
              {activeDramas.length === 1 ? 'SERIES' : 'SERIES'}
            </div>
            {activeDramas.length > 0 && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <button
                  type="button"
                  className="ios-circle-btn ios-press"
                  onClick={handleShareWrapped}
                  title="Download Wrapped Card"
                  aria-label="Download Wrapped stats card"
                >
                  <Download size={17} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="ios-circle-btn ios-press"
                  onClick={handleShareWrapped}
                  title="Share Wrapped Card"
                  aria-label="Share Wrapped stats card"
                >
                  <Share2 size={17} aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
          <h1 className="ios-large-title">Stats</h1>
        </div>
      </header>

      <div className="screen-body stats-container">
        {activeDramas.length === 0 ? (
          <div className="empty-stage">
            <div className="header-eyebrow" style={{ marginBottom: 10 }}>
              METRICS · NO DATA YET
            </div>
            <h2 className="empty-stage-title">No screening metrics recorded yet.</h2>
            <p className="empty-stage-copy">
              Add series to your library and log episodes to unlock status distribution, genre
              analytics, and your 12-month timecode ledger.
            </p>
          </div>
        ) : (
          <>
            {/* Summary Metric Cards — 44px Serif Numerals + 1px Amber Top Edge */}
            <div className="stats-summary-grid">
              <div className="ios-card stats-summary-card">
                <div className="header-eyebrow" style={{ margin: 0, color: 'var(--accent)' }}>
                  TOTAL SERIES
                </div>
                <div className="stats-numeral" style={{ marginTop: 8 }}>
                  {activeDramas.length}
                </div>
                <div
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: 11.5,
                    color: 'var(--label-secondary)',
                    marginTop: 6
                  }}
                >
                  {doneCount} completed
                </div>
              </div>

              <div className="ios-card stats-summary-card">
                <div
                  className="header-eyebrow"
                  style={{ margin: 0, color: 'var(--status-watching)' }}
                >
                  EPISODES LOGGED
                </div>
                <div className="stats-numeral" style={{ marginTop: 8 }}>
                  {totalEpisodesWatched}
                </div>
                <div
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: 11.5,
                    color: 'var(--label-secondary)',
                    marginTop: 6
                  }}
                >
                  Across archive
                </div>
              </div>

              <div className="ios-card stats-summary-card">
                <div
                  className="header-eyebrow"
                  style={{ margin: 0, color: 'var(--status-planned)' }}
                >
                  SCREENING HOURS
                </div>
                <div className="stats-numeral" style={{ marginTop: 8 }}>
                  {estimatedHours}h
                </div>
                <div
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: 11.5,
                    color: 'var(--label-secondary)',
                    marginTop: 6
                  }}
                >
                  ~{(estimatedHours / 24).toFixed(1)} days
                </div>
              </div>

              <div className="ios-card stats-summary-card">
                <div
                  className="header-eyebrow"
                  style={{ margin: 0, color: 'var(--status-done)' }}
                >
                  MONTHLY STREAK
                </div>
                <div className="stats-numeral" style={{ marginTop: 8 }}>
                  {currentStreakMonths}m
                </div>
                <div
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: 11.5,
                    color: 'var(--label-secondary)',
                    marginTop: 6
                  }}
                >
                  Consecutive months
                </div>
              </div>
            </div>

            <div className="bento-top">
              {/* Screening Identity & Prestige Card */}
              <div
                className="ios-card"
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: 14,
                  padding: '22px'
                }}
              >
                <div>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      flexWrap: 'wrap'
                    }}
                  >
                    <button
                      type="button"
                      className="ios-press"
                      onClick={() => setShowTiersModal(true)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        padding: '4px 11px',
                        borderRadius: 999,
                        background: 'var(--accent-subtle)',
                        border: '1px solid var(--separator-strong)',
                        fontFamily: 'var(--font-mono)',
                        fontSize: 11,
                        fontWeight: 600,
                        letterSpacing: '0.08em',
                        color: 'var(--accent)',
                        textTransform: 'uppercase'
                      }}
                    >
                      <Award size={13} aria-hidden="true" />
                      <span>{persona.rankBadge}</span>
                      <ChevronRight size={13} aria-hidden="true" />
                    </button>
                    <span className="header-eyebrow" style={{ margin: 0 }}>
                      ARCHIVE PERSONA
                    </span>
                  </div>

                  <h2
                    style={{
                      fontFamily: 'var(--font-display)',
                      fontSize: 'clamp(28px, 3.6vw, 38px)',
                      lineHeight: 1.04,
                      color: 'var(--label-primary)',
                      marginTop: 12
                    }}
                  >
                    {persona.title}
                  </h2>

                  <p
                    style={{
                      fontSize: 13.5,
                      color: 'var(--label-secondary)',
                      lineHeight: 1.55,
                      marginTop: 6
                    }}
                  >
                    Signature genre:{' '}
                    <strong style={{ color: 'var(--label-primary)' }}>{topGenre}</strong> ·{' '}
                    {estimatedHours}h logged across {totalEpisodesWatched} episodes ({doneCount}{' '}
                    completed).
                  </p>
                </div>

                <button
                  type="button"
                  className="ios-press"
                  onClick={() => setShowTiersModal(true)}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 7,
                    width: '100%',
                    textAlign: 'left',
                    marginTop: 4
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      width: '100%',
                      fontFamily: 'var(--font-mono)',
                      fontSize: 11,
                      color: 'var(--accent)'
                    }}
                  >
                    <span>PRESTIGE RANK {String(persona.tierLevel).padStart(2, '0')} / 13</span>
                    <span>ROADMAP ›</span>
                  </div>
                  <div
                    className="ticks"
                    role="progressbar"
                    aria-label="Prestige rank progress"
                    aria-valuenow={Math.round(persona.progressFraction * 100)}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    style={{ width: '100%' }}
                  >
                    <i style={{ width: `${Math.max(4, Math.round(persona.progressFraction * 100))}%` }} />
                  </div>
                  <span
                    style={{
                      fontFamily: 'var(--font-mono)',
                      fontSize: 11,
                      color: 'var(--label-tertiary)'
                    }}
                  >
                    {persona.tierLevel >= 13
                      ? persona.nextRankTitle
                      : `Next: ${persona.nextRankTitle}`}
                  </span>
                </button>
              </div>

              {/* Queue Pace Calculator */}
              {watchingDramas.length > 0 && remainingWatchingEpisodes > 0 && (
                <div
                  className="ios-card"
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: 14,
                    padding: '22px'
                  }}
                >
                  <div>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between'
                      }}
                    >
                      <span
                        className="header-eyebrow"
                        style={{ margin: 0, color: 'var(--status-watching)' }}
                      >
                        QUEUE PACE · ACTIVE
                      </span>
                      <span
                        style={{
                          fontFamily: 'var(--font-mono)',
                          fontSize: 11.5,
                          color: 'var(--label-secondary)'
                        }}
                      >
                        {watchingDramas.length} watching
                      </span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginTop: 10 }}>
                      <span className="stats-numeral">{remainingWatchingEpisodes}</span>
                      <span style={{ fontSize: 13.5, color: 'var(--label-secondary)' }}>
                        episodes remaining (~{remainingWatchingHours}h)
                      </span>
                    </div>
                  </div>

                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(112px, 1fr))',
                      gap: 10
                    }}
                  >
                    {[
                      ['1 EP / DAY', `~${Math.ceil(remainingWatchingEpisodes / 1)}d`],
                      ['2 EPS / DAY', `~${Math.ceil(remainingWatchingEpisodes / 2)}d`],
                      ['MARATHON', `~${(remainingWatchingHours / 8).toFixed(1)}d`]
                    ].map(([lbl, val]) => (
                      <div
                        key={lbl}
                        style={{
                          background: 'var(--bg-tertiary)',
                          border: '1px solid var(--separator)',
                          borderRadius: 12,
                          padding: '10px 12px'
                        }}
                      >
                        <div
                          style={{
                            fontFamily: 'var(--font-mono)',
                            fontSize: 10,
                            color: 'var(--label-tertiary)',
                            letterSpacing: '0.06em'
                          }}
                        >
                          {lbl}
                        </div>
                        <div
                          style={{
                            fontFamily: 'var(--font-mono)',
                            fontSize: 15,
                            fontWeight: 600,
                            color: 'var(--label-primary)',
                            marginTop: 3
                          }}
                        >
                          {val}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Status Donut & Genre Breakdown (Watching Amber, Planned Sky, Done Sage) */}
            <div className="stats-charts-grid">
              <div className="ios-card" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
                <div>
                  <div className="header-eyebrow" style={{ margin: 0 }}>
                    DISTRIBUTION
                  </div>
                  <h2
                    style={{
                      fontFamily: 'var(--font-display)',
                      fontSize: 26,
                      lineHeight: 1.08,
                      marginTop: 2
                    }}
                  >
                    Status Breakdown
                  </h2>
                </div>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-around',
                    gap: 18,
                    flexWrap: 'wrap'
                  }}
                >
                  <div
                    style={{
                      width: 132,
                      height: 132,
                      borderRadius: '50%',
                      background: `conic-gradient(
                        var(--status-watching) 0% ${watchPct}%,
                        var(--status-planned) ${watchPct}% ${watchPct + planPct}%,
                        var(--status-done) ${watchPct + planPct}% 100%
                      )`,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0
                    }}
                  >
                    <div
                      style={{
                        width: 92,
                        height: 92,
                        borderRadius: '50%',
                        background: 'var(--bg-secondary)',
                        border: '1px solid var(--separator)',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center'
                      }}
                    >
                      <span
                        style={{
                          fontFamily: 'var(--font-display)',
                          fontSize: 30,
                          lineHeight: 1
                        }}
                      >
                        {activeDramas.length}
                      </span>
                      <span
                        style={{
                          fontFamily: 'var(--font-mono)',
                          fontSize: 10,
                          color: 'var(--label-tertiary)',
                          letterSpacing: '0.08em',
                          marginTop: 3
                        }}
                      >
                        TITLES
                      </span>
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 160 }}>
                    {(
                      [
                        ['Watching', watchingCount, 'var(--status-watching)'],
                        ['Planned', plannedCount, 'var(--status-planned)'],
                        ['Done', doneCount, 'var(--status-done)']
                      ] as [string, number, string][]
                    ).map(([label, cnt, color]) => (
                      <div
                        key={label}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 12,
                          paddingBottom: 8,
                          borderBottom: '1px solid var(--separator)'
                        }}
                      >
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 9 }}>
                          <span
                            style={{
                              width: 9,
                              height: 9,
                              borderRadius: 2,
                              background: color,
                              flexShrink: 0
                            }}
                          />
                          <span style={{ fontSize: 14, color: 'var(--label-secondary)' }}>
                            {label}
                          </span>
                        </span>
                        <span
                          style={{
                            fontFamily: 'var(--font-mono)',
                            fontSize: 13.5,
                            fontWeight: 600,
                            color: 'var(--label-primary)'
                          }}
                        >
                          {cnt}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {genreBreakdown.length > 0 && (
                <div className="ios-card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div>
                    <div className="header-eyebrow" style={{ margin: 0 }}>
                      CATALOGUE MIX
                    </div>
                    <h2
                      style={{
                        fontFamily: 'var(--font-display)',
                        fontSize: 26,
                        lineHeight: 1.08,
                        marginTop: 2
                      }}
                    >
                      Top Genres
                    </h2>
                  </div>

                  {genreBreakdown.map(([genre, count]) => {
                    const max = Math.max(1, genreBreakdown[0][1]);
                    const pct = Math.max(6, Math.round((count / max) * 100));
                    return (
                      <div
                        key={genre}
                        style={{ display: 'flex', flexDirection: 'column', gap: 5 }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            fontSize: 13.5
                          }}
                        >
                          <span style={{ fontWeight: 500 }}>{genre}</span>
                          <span
                            style={{
                              fontFamily: 'var(--font-mono)',
                              fontSize: 12,
                              color: 'var(--label-secondary)'
                            }}
                          >
                            {count}
                          </span>
                        </div>
                        <div
                          className="ticks"
                          role="progressbar"
                          aria-label={`${genre}: ${count} series`}
                          aria-valuenow={count}
                          aria-valuemin={0}
                          aria-valuemax={max}
                        >
                          <i style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 12-Month Activity Histogram — Hairline Grid Axes & Vertical Tick-Style Bars */}
            <div className="ios-card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                <div>
                  <div className="header-eyebrow" style={{ margin: 0 }}>
                    TIMECODE LEDGER
                  </div>
                  <h2
                    style={{
                      fontFamily: 'var(--font-display)',
                      fontSize: 26,
                      lineHeight: 1.08,
                      marginTop: 2
                    }}
                  >
                    12-Month Activity
                  </h2>
                </div>
                <span
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: 11.5,
                    color: 'var(--label-tertiary)'
                  }}
                >
                  ACTIVE SERIES / MONTH
                </span>
              </div>

              <div
                style={{
                  position: 'relative',
                  height: 136,
                  paddingTop: 10,
                  borderBottom: '1px solid var(--separator-strong)',
                  backgroundImage:
                    'linear-gradient(to bottom, var(--separator) 1px, transparent 1px)',
                  backgroundSize: '100% 34px',
                  display: 'flex',
                  alignItems: 'flex-end',
                  justifyContent: 'space-between',
                  gap: 8
                }}
              >
                {monthlyActivity.map((m, idx) => {
                  const maxM = Math.max(1, ...monthlyActivity.map((x) => x.count));
                  const pct =
                    m.count === 0 ? 6 : Math.max(16, Math.round((m.count / maxM) * 100));
                  return (
                    <div
                      key={`${m.label}_${idx}`}
                      style={{
                        flex: 1,
                        height: '100%',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'flex-end'
                      }}
                      title={`${m.label}: ${m.count} shows`}
                    >
                      <div
                        style={{
                          width: 'min(20px, 65%)',
                          height: `${pct}%`,
                          background:
                            m.count > 0 ? 'var(--status-watching)' : 'var(--bg-tertiary)',
                          WebkitMaskImage:
                            'repeating-linear-gradient(to top, #000 0 4px, transparent 4px 6px)',
                          maskImage:
                            'repeating-linear-gradient(to top, #000 0 4px, transparent 4px 6px)',
                          transition: 'height var(--dur-2) var(--ease-out)'
                        }}
                      />
                    </div>
                  );
                })}
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginTop: -8 }}>
                {monthlyActivity.map((m, idx) => (
                  <span
                    key={`lbl_${m.label}_${idx}`}
                    style={{
                      flex: 1,
                      textAlign: 'center',
                      fontFamily: 'var(--font-mono)',
                      fontSize: 10,
                      color: m.count > 0 ? 'var(--label-secondary)' : 'var(--label-tertiary)'
                    }}
                  >
                    {m.label}
                  </span>
                ))}
              </div>
            </div>

            <div className="bento-lists">
              {/* Release Radar */}
              {upcomingAiringDramas.length > 0 && (
                <div className="ios-grouped-card">
                  <div
                    style={{
                      padding: '16px 18px 10px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10
                    }}
                  >
                    <Calendar size={17} color="var(--accent)" aria-hidden="true" />
                    <h3
                      style={{
                        fontFamily: 'var(--font-display)',
                        fontSize: 22,
                        lineHeight: 1.1
                      }}
                    >
                      Release Radar
                    </h3>
                  </div>
                  {upcomingAiringDramas.map((drama) => {
                    const epLabel =
                      (drama.nextSeasonNumber || 0) > 0 && (drama.nextEpisodeNumber || 0) > 0
                        ? `S${String(drama.nextSeasonNumber).padStart(2, '0')} · EP ${String(
                            drama.nextEpisodeNumber
                          ).padStart(2, '0')}`
                        : 'NEXT EP';
                    return (
                      <button
                        key={drama.id}
                        type="button"
                        className="ios-grouped-row ios-press"
                        onClick={() => onOpenDrama(drama.id)}
                        style={{ width: '100%', textAlign: 'left' }}
                      >
                        <div
                          className="poster-frame"
                          style={{
                            width: 38,
                            height: 56,
                            aspectRatio: 'auto',
                            borderRadius: 6,
                            flexShrink: 0
                          }}
                        >
                          <PosterImage
                            path={drama.posterPath}
                            alt={drama.title}
                            size="w185"
                            showFallbackTitle={false}
                          />
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div
                            style={{
                              fontSize: 14.5,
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
                              marginTop: 2
                            }}
                          >
                            {epLabel}
                          </div>
                        </div>
                        <span
                          style={{
                            padding: '4px 9px',
                            borderRadius: 6,
                            background: 'var(--accent-subtle)',
                            border: '1px solid var(--separator-strong)',
                            color: 'var(--accent)',
                            fontFamily: 'var(--font-mono)',
                            fontSize: 11,
                            fontWeight: 600
                          }}
                        >
                          {drama.nextEpisodeAirDate}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* TV Diary Timeline */}
              {tvDiaryEntries.length > 0 && (
                <div className="ios-grouped-card">
                  <div
                    style={{
                      padding: '16px 18px 10px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <Clock size={17} color="var(--status-watching)" aria-hidden="true" />
                      <h3
                        style={{
                          fontFamily: 'var(--font-display)',
                          fontSize: 22,
                          lineHeight: 1.1
                        }}
                      >
                        Screening Log
                      </h3>
                    </div>
                    <span className="header-eyebrow" style={{ margin: 0 }}>
                      RECENT {tvDiaryEntries.length}
                    </span>
                  </div>
                  {tvDiaryEntries.map((drama) => {
                    const eventTs = Math.max(
                      drama.completedAt || 0,
                      drama.updatedAt || 0,
                      drama.addedAt || 0
                    );
                    const dateText =
                      eventTs > 0
                        ? new Date(eventTs).toLocaleDateString('en-US', {
                            month: 'short',
                            day: 'numeric'
                          })
                        : 'Recent';
                    const actionDescription =
                      drama.status === 'Done'
                        ? `COMPLETED · ${Math.max(drama.totalEpisodes, drama.episodesWatched)} EPS`
                        : drama.status === 'Watching' && drama.episodesWatched > 0
                          ? formatTimecode(
                              drama.currentSeason || 1,
                              drama.episodesWatched,
                              drama.totalEpisodes
                            )
                          : `${drama.status.toUpperCase()}`;

                    const dotColor =
                      drama.status === 'Done'
                        ? 'var(--status-done)'
                        : drama.status === 'Watching'
                          ? 'var(--status-watching)'
                          : 'var(--status-planned)';

                    return (
                      <button
                        key={drama.id}
                        type="button"
                        className="ios-grouped-row ios-press"
                        onClick={() => onOpenDrama(drama.id)}
                        style={{ width: '100%', textAlign: 'left' }}
                      >
                        <span
                          style={{
                            width: 8,
                            height: 8,
                            borderRadius: '50%',
                            background: dotColor,
                            flexShrink: 0
                          }}
                          aria-hidden="true"
                        />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div
                            style={{
                              fontSize: 14.5,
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
                              fontSize: 11,
                              color: 'var(--label-secondary)',
                              marginTop: 2
                            }}
                          >
                            {actionDescription}
                          </div>
                        </div>
                        <span
                          style={{
                            fontFamily: 'var(--font-mono)',
                            fontSize: 11,
                            color: 'var(--label-tertiary)',
                            whiteSpace: 'nowrap'
                          }}
                        >
                          {dateText}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Top Rated Shows */}
              {topRatedShows.length > 0 && (
                <div className="ios-grouped-card">
                  <div style={{ padding: '16px 18px 10px' }}>
                    <h3
                      style={{
                        fontFamily: 'var(--font-display)',
                        fontSize: 22,
                        lineHeight: 1.1
                      }}
                    >
                      Highest Rated
                    </h3>
                  </div>
                  {topRatedShows.map((drama, idx) => {
                    const score = drama.myRating > 0 ? drama.myRating : drama.rating;
                    return (
                      <button
                        key={drama.id}
                        type="button"
                        className="ios-grouped-row ios-press"
                        onClick={() => onOpenDrama(drama.id)}
                        style={{ width: '100%', textAlign: 'left' }}
                      >
                        <span
                          style={{
                            width: 24,
                            fontFamily: 'var(--font-mono)',
                            fontSize: 12,
                            fontWeight: 600,
                            color: 'var(--accent)'
                          }}
                        >
                          0{idx + 1}
                        </span>
                        <div
                          className="poster-frame"
                          style={{
                            width: 38,
                            height: 56,
                            aspectRatio: 'auto',
                            borderRadius: 6,
                            flexShrink: 0
                          }}
                        >
                          <PosterImage
                            path={drama.posterPath}
                            alt={drama.title}
                            size="w185"
                            showFallbackTitle={false}
                          />
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div
                            style={{
                              fontSize: 14.5,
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
                              fontSize: 11,
                              color: 'var(--label-secondary)',
                              marginTop: 2
                            }}
                          >
                            {drama.status.toUpperCase()}
                          </div>
                        </div>
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            fontFamily: 'var(--font-mono)',
                            fontWeight: 600,
                            fontSize: 13,
                            color: drama.myRating > 0 ? 'var(--accent)' : 'var(--star-gold)'
                          }}
                        >
                          <Star size={12} fill="currentColor" aria-hidden="true" />
                          <span>{score.toFixed(1)}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}

        {/* Prestige Rank & Tier Roadmap Modal */}
        {showTiersModal && (
          <div className="ios-modal-backdrop" onClick={() => setShowTiersModal(false)}>
            <div
              ref={tiersSheetRef}
              className="ios-sheet"
              role="dialog"
              aria-modal="true"
              aria-labelledby="prestige-tiers-title"
              onClick={(e) => e.stopPropagation()}
              style={{ maxWidth: 600 }}
            >
              <div className="ios-sheet-handle" aria-hidden="true" />
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  marginBottom: 14
                }}
              >
                <div>
                  <h3 id="prestige-tiers-title">Prestige Rank Roadmap</h3>
                  <p style={{ fontSize: 12.5, color: 'var(--label-secondary)', marginTop: 2 }}>
                    13 archive ranks unlocked by hours logged or series completed
                  </p>
                </div>
                <button
                  type="button"
                  className="ios-circle-btn ios-press"
                  aria-label="Close Prestige Rank Roadmap"
                  onClick={() => setShowTiersModal(false)}
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {getPrestigeTiersCatalog(topGenre).map((tier) => {
                  const effectiveHours = Math.max(estimatedHours, doneCount * 10);
                  const isCurrent = tier.level === persona.tierLevel;
                  const isUnlocked = effectiveHours >= tier.minHours;
                  const hoursNeeded = Math.max(0, tier.minHours - effectiveHours);

                  return (
                    <div
                      key={tier.level}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 12,
                        padding: '11px 14px',
                        borderRadius: 14,
                        background: isCurrent ? 'var(--accent-subtle)' : 'var(--bg-tertiary)',
                        border: `1px solid ${
                          isCurrent ? 'var(--accent)' : 'var(--separator)'
                        }`,
                        opacity: isUnlocked ? 1 : 0.68
                      }}
                    >
                      <span
                        style={{
                          width: 34,
                          height: 34,
                          borderRadius: 9,
                          background: isCurrent ? 'var(--accent)' : 'var(--bg-secondary)',
                          color: isCurrent ? 'var(--on-accent)' : 'var(--label-secondary)',
                          fontFamily: 'var(--font-mono)',
                          fontSize: 12.5,
                          fontWeight: 600,
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0
                        }}
                      >
                        {String(tier.level).padStart(2, '0')}
                      </span>

                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div
                          style={{
                            fontFamily: 'var(--font-mono)',
                            fontSize: 10.5,
                            color: isCurrent ? 'var(--accent)' : 'var(--label-tertiary)',
                            letterSpacing: '0.06em'
                          }}
                        >
                          {tier.badge}
                        </div>
                        <div style={{ fontSize: 14.5, fontWeight: 600, marginTop: 1 }}>
                          {tier.sampleTitle}
                        </div>
                        <div style={{ fontSize: 11.5, color: 'var(--label-secondary)' }}>
                          {tier.unlockCriteria}
                        </div>
                      </div>

                      <div style={{ textAlign: 'right', flexShrink: 0 }}>
                        <div
                          style={{
                            fontFamily: 'var(--font-mono)',
                            fontSize: 11,
                            color: isUnlocked ? 'var(--accent)' : 'var(--label-secondary)'
                          }}
                        >
                          {tier.hoursRangeLabel}
                        </div>
                        <div
                          style={{
                            fontFamily: 'var(--font-mono)',
                            fontSize: 10.5,
                            color: 'var(--label-tertiary)',
                            marginTop: 2
                          }}
                        >
                          {isCurrent
                            ? 'CURRENT'
                            : isUnlocked
                              ? 'UNLOCKED'
                              : `+${hoursNeeded}h`}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

import React from 'react';
import { Drama, getGenreList } from '../types/models';
import {
  computeBingePersona,
  generateAndDownloadWrappedCard,
  getPrestigeTiersCatalog
} from '../services/wrappedCardCanvas';
import { BarChart3, Star, Share2, Download, Award, ChevronRight, X, Calendar, Clock } from 'lucide-react';

interface StatsViewProps {
  dramas: Drama[];
  onOpenDrama: (id: number) => void;
  onShowToast?: (msg: string) => void;
}

export const StatsView: React.FC<StatsViewProps> = ({ dramas, onOpenDrama, onShowToast }) => {
  const [showTiersModal, setShowTiersModal] = React.useState(false);
  const activeDramas = dramas.filter((d) => !d.isDeleted);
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

  const genreBreakdown = React.useMemo(() => {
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

  // Moglog Wrapped 12-Tier Binge Persona & Prestige Rank calculation matching Android
  const persona = React.useMemo(() => {
    return computeBingePersona(
      estimatedHours,
      doneCount,
      activeDramas.length,
      totalEpisodesWatched,
      topGenre
    );
  }, [estimatedHours, doneCount, activeDramas.length, totalEpisodesWatched, topGenre]);

  // Binge calculator: remaining episodes on watching shows
  const watchingDramas = React.useMemo(() => {
    return activeDramas.filter((d) => d.status === 'Watching');
  }, [activeDramas]);

  const remainingWatchingEpisodes = React.useMemo(() => {
    return watchingDramas.reduce((sum, d) => {
      if (d.totalEpisodes > d.episodesWatched) {
        return sum + (d.totalEpisodes - d.episodesWatched);
      }
      return sum;
    }, 0);
  }, [watchingDramas]);

  const remainingWatchingHours = Math.round((remainingWatchingEpisodes * 45) / 60);

  // Airing Schedule / Release Radar
  const upcomingAiringDramas = React.useMemo(() => {
    return activeDramas
      .filter((d) => Boolean(d.nextEpisodeAirDate) && (d.status === 'Watching' || d.status === 'Planned'))
      .sort((a, b) => (a.nextEpisodeAirDate || '').localeCompare(b.nextEpisodeAirDate || ''))
      .slice(0, 8);
  }, [activeDramas]);

  // TV Diary (Chronological activity)
  const tvDiaryEntries = React.useMemo(() => {
    return [...activeDramas]
      .filter((d) => (d.updatedAt || 0) > 0 || (d.completedAt || 0) > 0 || (d.addedAt || 0) > 0)
      .sort((a, b) => {
        const aTs = Math.max(a.completedAt || 0, a.updatedAt || 0, a.addedAt || 0);
        const bTs = Math.max(b.completedAt || 0, b.updatedAt || 0, b.addedAt || 0);
        return bTs - aTs;
      })
      .slice(0, 8);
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

  const monthlyActivity = React.useMemo(() => {
    const now = new Date();
    const buckets: { label: string; count: number }[] = [];
    for (let i = 11; i >= 0; i--) {
      const dt = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const yr = dt.getFullYear();
      const mo = dt.getMonth();
      const label = dt.toLocaleString('en-US', { month: 'short' });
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

  const currentStreakMonths = React.useMemo(() => {
    let s = 0;
    for (let i = monthlyActivity.length - 1; i >= 0; i--) {
      if (monthlyActivity[i].count > 0) s++;
      else break;
    }
    return s;
  }, [monthlyActivity]);

  const topRatedShows = React.useMemo(() => {
    return [...activeDramas]
      .sort(
        (a, b) =>
          (b.myRating > 0 ? b.myRating : b.rating) -
          (a.myRating > 0 ? a.myRating : a.rating)
      )
      .slice(0, 5);
  }, [activeDramas]);

  const totalForRing = Math.max(1, watchingCount + plannedCount + doneCount);
  const watchPct = (watchingCount / totalForRing) * 100;
  const planPct = (plannedCount / totalForRing) * 100;

  return (
    <div className="ios-page stats-view">
      <header className="ios-header">
        <div className="ios-header-content">
          <h1 className="ios-large-title" style={{ marginTop: 6 }}>Stats</h1>
        </div>
      </header>

      <main className="screen-body stats-container">
        {activeDramas.length === 0 ? (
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
              <BarChart3 size={30} />
            </div>
            <h3 style={{ fontSize: 19, fontWeight: 700 }}>No Watch Statistics Yet</h3>
            <p style={{ fontSize: 14, color: 'var(--label-secondary)', maxWidth: 320 }}>
              Add shows to your library to see your watching breakdown, genre distribution, and
              monthly activity.
            </p>
          </div>
        ) : (
          <>
            <div className="bento-top">
            {/* Moglog Wrapped Binge Identity Hero Card (Zero Emojis, Pure Premium Typography) */}
            <div
              className="ios-card"
              style={{
                background: `linear-gradient(135deg, ${persona.accentColor}28 0%, var(--bg-secondary) 58%, var(--bg-secondary) 100%)`,
                border: `1px solid ${persona.accentColor}66`,
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
                padding: '20px'
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  flexWrap: 'wrap'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  {/* Interactive Prestige Tier Button -> Opens All Tiers Sheet */}
                  <button
                    type="button"
                    className="ios-press"
                    onClick={() => setShowTiersModal(true)}
                    title="Click to view all 12 Prestige Tiers & required hours"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      padding: '5px 11px',
                      borderRadius: 999,
                      background: `${persona.accentColor}24`,
                      border: `1px solid ${persona.accentColor}75`,
                      fontSize: 11,
                      fontWeight: 800,
                      letterSpacing: '0.07em',
                      color: persona.accentColor,
                      textTransform: 'uppercase',
                      cursor: 'pointer'
                    }}
                  >
                    <Award size={13} strokeWidth={2.5} />
                    <span>{persona.rankBadge}</span>
                    <ChevronRight size={13} strokeWidth={2.5} />
                  </button>
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 600,
                      color: 'var(--label-secondary)',
                      letterSpacing: '0.04em'
                    }}
                  >
                    MOGLOG WRAPPED
                  </span>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <button
                    type="button"
                    className="ios-press"
                    onClick={handleShareWrapped}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      padding: '6px 12px',
                      borderRadius: 999,
                      background: 'var(--bg-tertiary)',
                      color: 'var(--label-primary)',
                      border: `1px solid ${persona.accentColor}66`,
                      fontWeight: 700,
                      fontSize: 12,
                      cursor: 'pointer'
                    }}
                  >
                    <Download size={13} color={persona.accentColor} strokeWidth={2.5} />
                    <span>Save Card</span>
                  </button>

                  <button
                    type="button"
                    className="ios-press"
                    onClick={handleShareWrapped}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '6px 14px',
                      borderRadius: 999,
                      background: persona.accentColor,
                      color: '#000',
                      border: 'none',
                      fontWeight: 700,
                      fontSize: 12,
                      cursor: 'pointer'
                    }}
                  >
                    <Share2 size={13} strokeWidth={2.5} />
                    <span>Share Card</span>
                  </button>
                </div>
              </div>

              <div style={{ fontSize: 24, fontWeight: 800, color: 'var(--label-primary)', letterSpacing: '-0.02em' }}>
                {persona.title}
              </div>

              <div style={{ fontSize: 13, color: 'var(--label-secondary)', lineHeight: 1.5 }}>
                Top Genre: <strong style={{ color: 'var(--label-primary)' }}>{topGenre}</strong> · {estimatedHours}h streamed across {totalEpisodesWatched} episodes ({doneCount} series completed).
              </div>

              {/* Prestige Rank Progress Bar (Interactive to view all tiers) */}
              <div
                className="ios-press"
                onClick={() => setShowTiersModal(true)}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                  marginTop: 2,
                  cursor: 'pointer'
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    fontSize: 11,
                    fontWeight: 600
                  }}
                >
                  <span style={{ color: persona.accentColor, fontWeight: 700 }}>
                    Prestige Rank {persona.tierLevel} / 12 · View All Ranks ›
                  </span>
                  <span style={{ color: 'var(--label-secondary)' }}>
                    Next: {persona.nextRankTitle}
                  </span>
                </div>
                <div
                  style={{
                    width: '100%',
                    height: 6,
                    borderRadius: 999,
                    background: 'var(--bg-tertiary)',
                    overflow: 'hidden'
                  }}
                >
                  <div
                    style={{
                      width: `${Math.round(persona.progressFraction * 100)}%`,
                      height: '100%',
                      borderRadius: 999,
                      background: persona.accentColor
                    }}
                  />
                </div>
              </div>
            </div>

            {/* Binge Calculator Card (if actively watching shows) */}
            {watchingDramas.length > 0 && remainingWatchingEpisodes > 0 && (
              <div
                className="ios-card"
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 12,
                  padding: '18px 20px',
                  background: 'var(--bg-secondary)',
                  border: '1px solid var(--separator)'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--status-watching)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    Binge Calculator · Watching Queue
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--label-secondary)' }}>
                    {watchingDramas.length} active shows
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                  <span style={{ fontSize: 28, fontWeight: 800, color: 'var(--label-primary)' }}>
                    {remainingWatchingEpisodes}
                  </span>
                  <span style={{ fontSize: 14, color: 'var(--label-secondary)' }}>
                    episodes remaining (~{remainingWatchingHours}h left)
                  </span>
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
                    gap: 10,
                    marginTop: 2
                  }}
                >
                  <div
                    style={{
                      background: 'var(--bg-tertiary)',
                      borderRadius: 10,
                      padding: '10px 12px'
                    }}
                  >
                    <div style={{ fontSize: 11, color: 'var(--label-secondary)' }}>At 1 ep / day</div>
                    <div style={{ fontSize: 16, fontWeight: 700, marginTop: 2 }}>
                      ~{Math.ceil(remainingWatchingEpisodes / 1)} days
                    </div>
                  </div>
                  <div
                    style={{
                      background: 'var(--bg-tertiary)',
                      borderRadius: 10,
                      padding: '10px 12px'
                    }}
                  >
                    <div style={{ fontSize: 11, color: 'var(--label-secondary)' }}>At 2 eps / day</div>
                    <div style={{ fontSize: 16, fontWeight: 700, marginTop: 2 }}>
                      ~{Math.ceil(remainingWatchingEpisodes / 2)} days
                    </div>
                  </div>
                  <div
                    style={{
                      background: 'var(--bg-tertiary)',
                      borderRadius: 10,
                      padding: '10px 12px'
                    }}
                  >
                    <div style={{ fontSize: 11, color: 'var(--label-secondary)' }}>Weekend Marathon</div>
                    <div style={{ fontSize: 16, fontWeight: 700, marginTop: 2 }}>
                      ~{(remainingWatchingHours / 8).toFixed(1)} days
                    </div>
                  </div>
                </div>
              </div>
            )}

            </div>

            {/* Summary Metric Cards */}
            <div className="stats-summary-grid">
              <div className="ios-card" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <div
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    color: 'var(--accent)',
                    textTransform: 'uppercase',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis'
                  }}
                >
                  Total Shows
                </div>
                <div style={{ fontSize: 30, fontWeight: 800 }}>{activeDramas.length}</div>
                <div
                  style={{
                    fontSize: 12,
                    color: 'var(--label-secondary)',
                    whiteSpace: 'nowrap'
                  }}
                >
                  {doneCount} completed
                </div>
              </div>

              <div className="ios-card" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <div
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    color: 'var(--status-watching)',
                    textTransform: 'uppercase',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis'
                  }}
                >
                  Episodes Watched
                </div>
                <div style={{ fontSize: 30, fontWeight: 800 }}>{totalEpisodesWatched}</div>
                <div
                  style={{
                    fontSize: 12,
                    color: 'var(--label-secondary)',
                    whiteSpace: 'nowrap'
                  }}
                >
                  Across all shows
                </div>
              </div>

              <div className="ios-card" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <div
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    color: 'var(--status-planned)',
                    textTransform: 'uppercase',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis'
                  }}
                >
                  Hours Watched
                </div>
                <div style={{ fontSize: 30, fontWeight: 800 }}>{estimatedHours}h</div>
                <div
                  style={{
                    fontSize: 12,
                    color: 'var(--label-secondary)',
                    whiteSpace: 'nowrap'
                  }}
                >
                  ~{(estimatedHours / 24).toFixed(1)} days
                </div>
              </div>

              <div className="ios-card" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <div
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    color: 'var(--star-gold)',
                    textTransform: 'uppercase',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis'
                  }}
                >
                  Activity Streak
                </div>
                <div style={{ fontSize: 30, fontWeight: 800 }}>{currentStreakMonths}m</div>
                <div
                  style={{
                    fontSize: 12,
                    color: 'var(--label-secondary)',
                    whiteSpace: 'nowrap'
                  }}
                >
                  Active months
                </div>
              </div>
            </div>

            {/* Status Donut & Genre Breakdown (Side-by-side in landscape/desktop) */}
            <div className="stats-charts-grid">
              <div className="ios-card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <h2 style={{ fontSize: 17, fontWeight: 700 }}>Status Breakdown</h2>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-around',
                    gap: 16
                  }}
                >
                  <div
                    style={{
                      width: 124,
                      height: 124,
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
                        width: 84,
                        height: 84,
                        borderRadius: '50%',
                        background: 'var(--bg-secondary)',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center'
                      }}
                    >
                      <span style={{ fontSize: 22, fontWeight: 800 }}>{activeDramas.length}</span>
                      <span style={{ fontSize: 11, color: 'var(--label-secondary)' }}>Shows</span>
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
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
                          gap: 8,
                          whiteSpace: 'nowrap'
                        }}
                      >
                        <span
                          style={{
                            width: 10,
                            height: 10,
                            borderRadius: '50%',
                            background: color,
                            flexShrink: 0
                          }}
                        />
                        <span
                          style={{
                            fontSize: 14,
                            color: 'var(--label-secondary)',
                            minWidth: 82,
                            whiteSpace: 'nowrap'
                          }}
                        >
                          {label}
                        </span>
                        <span style={{ fontSize: 14, fontWeight: 700 }}>{cnt}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {genreBreakdown.length > 0 && (
                <div
                  className="ios-card"
                  style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
                >
                  <h2 style={{ fontSize: 17, fontWeight: 700 }}>Top Genres</h2>
                  {genreBreakdown.map(([genre, count]) => {
                    const max = Math.max(1, genreBreakdown[0][1]);
                    const pct = Math.max(6, Math.round((count / max) * 100));
                    return (
                      <div
                        key={genre}
                        style={{ display: 'flex', flexDirection: 'column', gap: 4 }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            fontSize: 13
                          }}
                        >
                          <span style={{ fontWeight: 500 }}>{genre}</span>
                          <span style={{ color: 'var(--label-secondary)' }}>{count}</span>
                        </div>
                        <div
                          style={{
                            height: 7,
                            borderRadius: 999,
                            background: 'var(--bg-tertiary)',
                            overflow: 'hidden'
                          }}
                        >
                          <div
                            style={{
                              width: `${pct}%`,
                              height: '100%',
                              background: 'var(--accent)',
                              borderRadius: 999
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 12-Month Activity Histogram */}
            <div className="ios-card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <h2 style={{ fontSize: 17, fontWeight: 700 }}>12-Month Activity</h2>
              <div
                style={{
                  height: 110,
                  display: 'flex',
                  alignItems: 'flex-end',
                  justifyContent: 'space-between',
                  gap: 6
                }}
              >
                {monthlyActivity.map((m, idx) => {
                  const maxM = Math.max(1, ...monthlyActivity.map((x) => x.count));
                  const pct = m.count === 0 ? 8 : Math.max(14, Math.round((m.count / maxM) * 100));
                  return (
                    <div
                      key={`${m.label}_${idx}`}
                      style={{
                        flex: 1,
                        height: '100%',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'flex-end',
                        gap: 6
                      }}
                    >
                      <div
                        style={{
                          width: 14,
                          height: `${pct}%`,
                          borderRadius: 4,
                          background:
                            m.count > 0 ? 'var(--status-planned)' : 'var(--bg-tertiary)'
                        }}
                        title={`${m.label}: ${m.count} shows`}
                      />
                      <span style={{ fontSize: 11, color: 'var(--label-secondary)' }}>
                        {m.label.slice(0, 1)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="bento-lists">
            {/* Release Radar · Airing Schedule */}
            {upcomingAiringDramas.length > 0 && (
              <div className="ios-grouped-card">
                <div
                  style={{
                    padding: '16px 16px 8px',
                    fontSize: 17,
                    fontWeight: 700,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8
                  }}
                >
                  <Calendar size={18} color="var(--accent)" />
                  <span>Release Radar · Airing Schedule</span>
                </div>
                {upcomingAiringDramas.map((drama) => {
                  const epLabel =
                    (drama.nextSeasonNumber || 0) > 0 && (drama.nextEpisodeNumber || 0) > 0
                      ? `S${String(drama.nextSeasonNumber).padStart(2, '0')}E${String(drama.nextEpisodeNumber).padStart(2, '0')}`
                      : 'Next Episode';
                  return (
                    <div
                      key={drama.id}
                      className="ios-grouped-row ios-press"
                      onClick={() => onOpenDrama(drama.id)}
                    >
                      <div
                        style={{
                          width: 38,
                          height: 54,
                          borderRadius: 6,
                          overflow: 'hidden',
                          background: 'var(--bg-tertiary)',
                          flexShrink: 0
                        }}
                      >
                        {drama.posterPath && (
                          <img
                            src={drama.posterPath}
                            alt={drama.title}
                            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                          />
                        )}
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
                        <div style={{ fontSize: 12, color: 'var(--label-secondary)' }}>
                          {epLabel} · Airs {drama.nextEpisodeAirDate}
                        </div>
                      </div>
                      <div
                        style={{
                          padding: '4px 8px',
                          borderRadius: 6,
                          background: 'rgba(48, 209, 88, 0.16)',
                          color: 'var(--accent)',
                          fontSize: 11,
                          fontWeight: 700
                        }}
                      >
                        {drama.nextEpisodeAirDate}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* TV Diary Timeline */}
            {tvDiaryEntries.length > 0 && (
              <div className="ios-grouped-card">
                <div
                  style={{
                    padding: '16px 16px 8px',
                    fontSize: 17,
                    fontWeight: 700,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8
                  }}
                >
                  <Clock size={18} color="var(--status-watching)" />
                  <span>TV Diary Timeline</span>
                </div>
                {tvDiaryEntries.map((drama) => {
                  const eventTs = Math.max(drama.completedAt || 0, drama.updatedAt || 0, drama.addedAt || 0);
                  const dateText = eventTs > 0 ? new Date(eventTs).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'Recent';
                  const actionDescription =
                    drama.status === 'Done'
                      ? `Completed series (${Math.max(drama.totalEpisodes, drama.episodesWatched)} eps)`
                      : drama.status === 'Watching' && drama.episodesWatched > 0
                      ? `Watched up to S${Math.max(1, drama.currentSeason || 1)} · Ep ${drama.episodesWatched}`
                      : `Added to ${drama.status}`;

                  const dotColor =
                    drama.status === 'Done'
                      ? 'var(--status-done)'
                      : drama.status === 'Watching'
                      ? 'var(--status-watching)'
                      : 'var(--status-planned)';

                  return (
                    <div
                      key={drama.id}
                      className="ios-grouped-row ios-press"
                      onClick={() => onOpenDrama(drama.id)}
                    >
                      <div
                        style={{
                          width: 8,
                          height: 8,
                          borderRadius: '50%',
                          background: dotColor,
                          flexShrink: 0
                        }}
                      />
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
                        <div style={{ fontSize: 12, color: 'var(--label-secondary)' }}>
                          {actionDescription}
                        </div>
                      </div>
                      <div
                        style={{
                          fontSize: 11,
                          color: 'var(--label-secondary)',
                          whiteSpace: 'nowrap'
                        }}
                      >
                        {dateText}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Top Rated Shows */}
            {topRatedShows.length > 0 && (
              <div className="ios-grouped-card">
                <div style={{ padding: '16px 16px 8px', fontSize: 17, fontWeight: 700 }}>
                  Top Rated Shows
                </div>
                {topRatedShows.map((drama, idx) => {
                  const score = drama.myRating > 0 ? drama.myRating : drama.rating;
                  return (
                    <div
                      key={drama.id}
                      className="ios-grouped-row ios-press"
                      onClick={() => onOpenDrama(drama.id)}
                    >
                      <span
                        style={{
                          width: 22,
                          fontWeight: 700,
                          color: 'var(--label-secondary)'
                        }}
                      >
                        {idx + 1}
                      </span>
                      <div
                        style={{
                          width: 38,
                          height: 54,
                          borderRadius: 6,
                          overflow: 'hidden',
                          background: 'var(--bg-tertiary)',
                          flexShrink: 0
                        }}
                      >
                        {drama.posterPath && (
                          <img
                            src={drama.posterPath}
                            alt={drama.title}
                            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                          />
                        )}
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
                        <div style={{ fontSize: 12, color: 'var(--label-secondary)' }}>
                          {drama.status}
                        </div>
                      </div>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 4,
                          fontWeight: 700,
                          fontSize: 14,
                          color: drama.myRating > 0 ? 'var(--accent)' : 'var(--star-gold)'
                        }}
                      >
                        <Star size={14} fill="currentColor" />
                        {score.toFixed(1)}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            </div>
          </>
        )}

        {/* Prestige Rank & Tier Roadmap Bottom Sheet / Modal */}
        {showTiersModal && (
          <div
            onClick={() => setShowTiersModal(false)}
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 1200,
              background: 'rgba(0, 0, 0, 0.65)',
              backdropFilter: 'blur(8px)',
              display: 'flex',
              alignItems: 'flex-end',
              justifyContent: 'center'
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                width: '100%',
                maxWidth: 620,
                maxHeight: '84vh',
                background: 'var(--bg-secondary)',
                borderTopLeftRadius: 24,
                borderTopRightRadius: 24,
                border: '1px solid var(--separator)',
                display: 'flex',
                flexDirection: 'column',
                padding: '16px 20px 24px',
                gap: 14,
                boxShadow: '0 -12px 40px rgba(0, 0, 0, 0.5)'
              }}
            >
              {/* Drag Handle */}
              <div
                style={{
                  width: 38,
                  height: 5,
                  borderRadius: 999,
                  background: 'var(--label-tertiary)',
                  alignSelf: 'center',
                  marginBottom: 2
                }}
              />

              {/* Header */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12
                }}
              >
                <div>
                  <h3 style={{ fontSize: 19, fontWeight: 800, margin: 0 }}>
                    Prestige Rank & Tier Roadmap
                  </h3>
                  <p style={{ fontSize: 12, color: 'var(--label-secondary)', margin: '2px 0 0' }}>
                    12 unique ranks unlocked by hours streamed or series completed
                  </p>
                </div>
                <button
                  type="button"
                  className="ios-press"
                  onClick={() => setShowTiersModal(false)}
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: '50%',
                    border: 'none',
                    background: 'var(--bg-tertiary)',
                    color: 'var(--label-primary)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer'
                  }}
                >
                  <X size={16} />
                </button>
              </div>

              {/* Current Rank Summary Banner */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  padding: '12px 14px',
                  borderRadius: 14,
                  background: `${persona.accentColor}22`,
                  border: `1px solid ${persona.accentColor}66`
                }}
              >
                <div>
                  <div
                    style={{
                      fontSize: 10,
                      fontWeight: 800,
                      letterSpacing: '0.06em',
                      color: persona.accentColor
                    }}
                  >
                    CURRENT RANK · {persona.rankBadge}
                  </div>
                  <div style={{ fontSize: 16, fontWeight: 800, marginTop: 2 }}>
                    {persona.title}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--label-secondary)', marginTop: 2 }}>
                    {estimatedHours}h watched · {doneCount} completed (Effective score:{' '}
                    {Math.max(estimatedHours, doneCount * 10)}h)
                  </div>
                </div>
                <div
                  style={{
                    padding: '5px 11px',
                    borderRadius: 999,
                    background: persona.accentColor,
                    color: '#000',
                    fontSize: 12,
                    fontWeight: 800,
                    whiteSpace: 'nowrap'
                  }}
                >
                  Rank {persona.tierLevel}/12
                </div>
              </div>

              {/* Scrollable List of 12 Tiers */}
              <div
                style={{
                  overflowY: 'auto',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                  paddingRight: 2
                }}
              >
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
                        background: isCurrent
                          ? `${tier.color}26`
                          : isUnlocked
                          ? 'var(--bg-tertiary)'
                          : 'rgba(255, 255, 255, 0.03)',
                        border: isCurrent
                          ? `1.5px solid ${tier.color}`
                          : `1px solid ${tier.color}44`,
                        opacity: isUnlocked ? 1 : 0.72
                      }}
                    >
                      <div
                        style={{
                          width: 36,
                          height: 36,
                          borderRadius: '50%',
                          background: `${tier.color}28`,
                          border: `1.5px solid ${tier.color}`,
                          color: tier.color,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontWeight: 800,
                          fontSize: 14,
                          flexShrink: 0
                        }}
                      >
                        {tier.level}
                      </div>

                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <span
                            style={{
                              fontSize: 11,
                              fontWeight: 800,
                              letterSpacing: '0.05em',
                              color: tier.color
                            }}
                          >
                            {tier.badge}
                          </span>
                          {isCurrent && (
                            <span
                              style={{
                                padding: '1px 6px',
                                borderRadius: 999,
                                background: tier.color,
                                color: '#000',
                                fontSize: 9,
                                fontWeight: 800
                              }}
                            >
                              CURRENT
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: 14, fontWeight: 700, marginTop: 2 }}>
                          {tier.sampleTitle}
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--label-secondary)', marginTop: 1 }}>
                          {tier.unlockCriteria}
                        </div>
                      </div>

                      <div style={{ textAlign: 'right', flexShrink: 0 }}>
                        <div
                          style={{
                            display: 'inline-block',
                            padding: '3px 8px',
                            borderRadius: 8,
                            background: `${tier.color}24`,
                            color: tier.color,
                            fontSize: 11,
                            fontWeight: 800
                          }}
                        >
                          {tier.hoursRangeLabel}
                        </div>
                        <div
                          style={{
                            fontSize: 11,
                            marginTop: 3,
                            color: isUnlocked ? tier.color : 'var(--label-secondary)'
                          }}
                        >
                          {isCurrent
                            ? 'Active Rank'
                            : isUnlocked
                            ? 'Unlocked'
                            : `${hoursNeeded}h more needed`}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};

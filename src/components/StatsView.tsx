import React from 'react';
import { Drama, getGenreList } from '../types/models';
import { BarChart3, Star } from 'lucide-react';

interface StatsViewProps {
  dramas: Drama[];
  onOpenDrama: (id: number) => void;
}

export const StatsView: React.FC<StatsViewProps> = ({ dramas, onOpenDrama }) => {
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
          <div className="ios-header-top">
            <span className="ios-inline-title">Stats</span>
          </div>
          <h1 className="ios-large-title">Stats</h1>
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
          </>
        )}
      </main>
    </div>
  );
};

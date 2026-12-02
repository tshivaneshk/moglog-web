import React, { useEffect, useRef, useState } from 'react';
import {
  Drama,
  DramaExtraDetails,
  DramaStatus,
  getGenreList,
  Shortcut,
  ShowComment
} from '../types/models';
import { fetchDramaExtraDetails } from '../services/tmdb';
import {
  deleteShowComment,
  fetchShowComments,
  postOrUpdateShowComment
} from '../services/firebase';
import { PosterImage } from './PosterImage';
import { ScrollableRail } from './ScrollableRail';
import { formatTimecode, tiltHandlers, useDialogFocusTrap } from '../services/motion';
import { isValidTmdbCredential } from '../services/cryptoEnvelope';
import { getTmdbCredential, setTmdbCredential } from '../services/storage';
import { syncTmdbCredentialToCloud } from '../services/firebase';
import {
  triggerStepUpHaptic,
  triggerStepDownHaptic,
  triggerShowCompletionCelebration
} from '../services/celebration';
import {
  Bookmark,
  Check,
  ChevronLeft,
  Clock,
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Key,
  Minus,
  MoreHorizontal,
  Play,
  Plus,
  Share2,
  Star,
  Trash2,
  User
} from 'lucide-react';

function resolveStreamingWebDeepLink(providerName: string, title: string, fallbackUrl: string): string {
  const q = encodeURIComponent(title.trim());
  const norm = providerName.trim().toLowerCase();
  if (norm.includes('netflix')) return `https://www.netflix.com/search?q=${q}`;
  if (norm.includes('prime')) return `https://www.primevideo.com/search/ref=atv_nb_sr?phrase=${q}`;
  if (norm.includes('hotstar')) return `https://www.hotstar.com/in/explore?search_query=${q}`;
  if (norm.includes('disney')) return `https://www.disneyplus.com/search?q=${q}`;
  if (norm.includes('max') || norm.includes('hbo')) return `https://play.max.com/search?q=${q}`;
  if (norm.includes('hulu')) return `https://www.hulu.com/search?q=${q}`;
  if (norm.includes('apple')) return `https://tv.apple.com/search?term=${q}`;
  if (norm.includes('crunchyroll')) return `https://www.crunchyroll.com/search?q=${q}`;
  if (norm.includes('viki')) return `https://www.viki.com/search?q=${q}`;
  if (norm.includes('iqiyi')) return `https://www.iq.com/search?query=${q}`;
  if (norm.includes('wetv') || norm.includes('tencent')) return `https://wetv.vip/en/search?q=${q}`;
  if (norm.includes('youtube')) return `https://www.youtube.com/results?search_query=${q}`;
  if (norm.includes('plex')) return `https://watch.plex.tv/search?q=${q}`;
  return fallbackUrl;
}

interface DetailViewProps {
  drama: Drama;
  isAlreadyInList: boolean;
  shortcut?: Shortcut;
  isHiddenFromCircle?: boolean;
  isPinnedTopFour?: boolean;
  availableCollections?: string[];
  currentUserUid?: string | null;
  customDisplayName?: string;
  onRequestSignIn?: () => void;
  onToggleHideFromCircle?: (hidden: boolean) => void;
  onTogglePinTopFour?: () => void;
  onSaveShortcut: (shortcut?: Shortcut) => void;
  onBack: () => void;
  onSaveDrama: (drama: Drama) => void;
  onDeleteDrama: (drama: Drama) => void;
  onOpenRecommendation: (drama: Drama) => void;
  onShowToast: (message: string) => void;
}

export const DetailView: React.FC<DetailViewProps> = ({
  drama,
  isAlreadyInList,
  isHiddenFromCircle = false,
  isPinnedTopFour = false,
  availableCollections = ['Comfort Shows', 'Weekend Binge', 'Must Watch'],
  currentUserUid = null,
  customDisplayName = '',
  onRequestSignIn,
  onToggleHideFromCircle,
  onTogglePinTopFour,
  onBack,
  onSaveDrama,
  onDeleteDrama,
  onOpenRecommendation,
  onShowToast
}) => {
  const [selectedStatus, setSelectedStatus] = useState<DramaStatus>(drama.status);
  const [episodesWatched, setEpisodesWatched] = useState<number>(drama.episodesWatched);
  const [currentSeason, setCurrentSeason] = useState<number>(Math.max(1, drama.currentSeason || 1));
  const [myRating, setMyRating] = useState<number>(drama.myRating);
  const [notes, setNotes] = useState<string>(drama.notes);
  const [tags, setTags] = useState<string>(drama.tags);
  const [extraDetails, setExtraDetails] = useState<DramaExtraDetails | null>(null);
  const [hasTmdbKey, setHasTmdbKey] = useState<boolean>(() => Boolean(getTmdbCredential()));
  const [showApiKeyModal, setShowApiKeyModal] = useState<boolean>(false);
  const [apiKeyInput, setApiKeyInput] = useState<string>('');
  const [isLoadingExtra, setIsLoadingExtra] = useState<boolean>(false);
  const [bingeEpisodesPerDay, setBingeEpisodesPerDay] = useState<number>(2);
  const [overviewExpanded, setOverviewExpanded] = useState(false);
  const [showMoreSheet, setShowMoreSheet] = useState(false);
  const [showShelfModal, setShowShelfModal] = useState(false);
  const [communityComments, setCommunityComments] = useState<ShowComment[]>([]);
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [reviewText, setReviewText] = useState('');
  const [reviewRating, setReviewRating] = useState(0);
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [expandedReviewIds, setExpandedReviewIds] = useState<Record<string, boolean>>({});

  const moreSheetRef = useRef<HTMLDivElement | null>(null);
  const shelfSheetRef = useRef<HTMLDivElement | null>(null);
  const apiSheetRef = useRef<HTMLDivElement | null>(null);
  const reviewSheetRef = useRef<HTMLDivElement | null>(null);

  useDialogFocusTrap(showMoreSheet, moreSheetRef, () => setShowMoreSheet(false));
  useDialogFocusTrap(showShelfModal, shelfSheetRef, () => setShowShelfModal(false));
  useDialogFocusTrap(showApiKeyModal, apiSheetRef, () => setShowApiKeyModal(false));
  useDialogFocusTrap(showReviewModal, reviewSheetRef, () => {
    if (!reviewSubmitting) setShowReviewModal(false);
  });

  useEffect(() => {
    let active = true;
    fetchShowComments(drama.id).then((list) => {
      if (active) setCommunityComments(list);
    });
    return () => {
      active = false;
    };
  }, [drama.id]);

  useEffect(() => {
    setSelectedStatus(drama.status);
    setEpisodesWatched(drama.episodesWatched);
    setCurrentSeason(Math.max(1, drama.currentSeason || 1));
    setMyRating(drama.myRating);
    setNotes(drama.notes);
    setTags(drama.tags);
  }, [drama.id, drama.updatedAt]);

  useEffect(() => {
    let active = true;
    const cred = getTmdbCredential();
    if (!cred) {
      setHasTmdbKey(false);
      setExtraDetails(null);
      return;
    }
    setHasTmdbKey(true);
    setIsLoadingExtra(true);
    fetchDramaExtraDetails(drama.id)
      .then((res) => {
        if (active && res) setExtraDetails(res);
      })
      .finally(() => {
        if (active) setIsLoadingExtra(false);
      });
    return () => {
      active = false;
    };
  }, [drama.id]);

  const totalEpisodes =
    drama.totalEpisodes > 0 ? drama.totalEpisodes : extraDetails?.totalEpisodes || 0;
  const totalSeasons =
    Math.max(1, drama.totalSeasons > 0 ? drama.totalSeasons : extraDetails?.totalSeasons || 1);

  // Season Breakdown: exact per-season episode counts or synthesized distribution
  const seasonBreakdown = React.useMemo(() => {
    const sList = extraDetails?.seasons?.filter((s) => s.seasonNumber > 0) || [];
    if (sList.length > 0 && sList.some((s) => s.episodeCount > 0)) {
      return sList.map((s) => ({
        seasonNumber: s.seasonNumber,
        episodeCount: s.episodeCount
      }));
    }
    const count = Math.max(1, totalSeasons);
    const avg = totalEpisodes > 0 ? Math.floor(totalEpisodes / count) : 0;
    const rem = totalEpisodes > 0 ? totalEpisodes % count : 0;
    return Array.from({ length: count }, (_, i) => ({
      seasonNumber: i + 1,
      episodeCount: i === count - 1 ? avg + rem : avg
    }));
  }, [extraDetails?.seasons, totalSeasons, totalEpisodes]);

  const activeSeasonDef = seasonBreakdown.find((s) => s.seasonNumber === currentSeason) || {
    seasonNumber: currentSeason,
    episodeCount: Math.max(1, totalEpisodes)
  };
  const activeSeasonOffset = seasonBreakdown
    .filter((s) => s.seasonNumber < currentSeason)
    .reduce((acc, s) => acc + s.episodeCount, 0);

  const activeSeasonEpCount = activeSeasonDef.episodeCount;
  const activeSeasonWatched = Math.min(
    activeSeasonEpCount,
    Math.max(0, episodesWatched - activeSeasonOffset)
  );
  const releaseYear =
    drama.releaseYear > 0 ? drama.releaseYear : extraDetails?.releaseYear || 0;
  const genresList =
    getGenreList(drama).length > 0 ? getGenreList(drama) : extraDetails?.genres || [];

  const currentAssignedShelves = React.useMemo(() => {
    return (tags || '')
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
  }, [tags]);

  const toggleShelfAssignment = (shelfName: string) => {
    const isAssigned = currentAssignedShelves.some(
      (s) => s.toLowerCase() === shelfName.toLowerCase()
    );
    let nextList: string[];
    if (isAssigned) {
      nextList = currentAssignedShelves.filter(
        (s) => s.toLowerCase() !== shelfName.toLowerCase()
      );
      onShowToast(`Removed from "${shelfName}"`);
    } else {
      nextList = [...currentAssignedShelves, shelfName];
      onShowToast(`Added to "${shelfName}"`);
    }
    const nextTags = nextList.join(', ');
    setTags(nextTags);
    if (isAlreadyInList) {
      onSaveDrama(buildSnapshot(selectedStatus, episodesWatched, currentSeason, myRating, notes, nextTags));
    }
  };

  const buildSnapshot = (
    statusOverride: DramaStatus = selectedStatus,
    epOverride: number = episodesWatched,
    seasonOverride: number = currentSeason,
    ratingOverride: number = myRating,
    notesOverride: string = notes,
    tagsOverride: string = tags
  ): Drama => ({
    ...drama,
    status: statusOverride,
    episodesWatched: epOverride,
    currentEpisode: epOverride,
    currentSeason: seasonOverride,
    totalEpisodes,
    totalSeasons,
    releaseYear,
    genres: genresList.join(', '),
    myRating: ratingOverride,
    notes: notesOverride,
    tags: tagsOverride,
    nextEpisodeAirDate: extraDetails?.nextEpisodeAirDate ?? drama.nextEpisodeAirDate,
    nextEpisodeNumber: extraDetails?.nextEpisodeNumber || drama.nextEpisodeNumber,
    nextSeasonNumber: extraDetails?.nextSeasonNumber || drama.nextSeasonNumber
  });

  // Autosave when typing notes or editing rating/tags while show is already in library
  useEffect(() => {
    if (!isAlreadyInList) return;
    if (
      notes === drama.notes &&
      tags === drama.tags &&
      myRating === drama.myRating
    ) {
      return;
    }
    const timer = setTimeout(() => {
      onSaveDrama(buildSnapshot());
    }, 300);
    return () => clearTimeout(timer);
  }, [myRating, notes, tags]);

  const handleEpisodeChange = (nextVal: number) => {
    const capped = totalEpisodes > 0 ? Math.min(totalEpisodes, Math.max(0, nextVal)) : Math.max(0, nextVal);
    const prev = episodesWatched;
    if (capped === prev) return;

    if (capped > prev) {
      triggerStepUpHaptic();
    } else {
      triggerStepDownHaptic();
    }

    let nextStatus = selectedStatus;
    setEpisodesWatched(capped);
    const prevInSeason = totalSeasons > 1 && activeSeasonEpCount > 0
      ? Math.max(0, Math.min(activeSeasonEpCount, prev - activeSeasonOffset))
      : prev;
    const nextInSeason = totalSeasons > 1 && activeSeasonEpCount > 0
      ? Math.max(0, Math.min(activeSeasonEpCount, capped - activeSeasonOffset))
      : capped;
    if (prevInSeason === 0 && nextInSeason > 0 && selectedStatus === 'Planned') {
      nextStatus = 'Watching';
      setSelectedStatus('Watching');
      onShowToast('Moved to Watching');
    } else if (totalEpisodes > 0 && prev < totalEpisodes && capped >= totalEpisodes) {
      nextStatus = 'Done';
      setSelectedStatus('Done');
      triggerShowCompletionCelebration();
      onShowToast(`Completed "${drama.title}"! All ${totalEpisodes} episodes watched.`);
    }

    if (isAlreadyInList) {
      onSaveDrama(buildSnapshot(nextStatus, capped));
    }
  };

  return (
    <div className="ios-page detail-view" style={{ minHeight: '100dvh', paddingBottom: 90 }}>
      <div className="screen-body detail-container" style={{ paddingTop: 16 }}>
        <div className="detail-layout">
          {/* Left Pane (Poster + Navigation Actions + Save Button) */}
          <div className="detail-left-pane" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ position: 'relative', width: '100%' }}>
              <div
                className="poster-frame detail-poster"
                style={{
                  borderRadius: 16,
                  boxShadow: 'var(--shadow-card)'
                }}
              >
                <PosterImage
                  path={drama.posterPath}
                  alt={drama.title}
                  size="w500"
                  priority={true}
                />
              </div>

              <div
                style={{
                  position: 'absolute',
                  top: 12,
                  left: 12,
                  right: 12,
                  zIndex: 5,
                  display: 'flex',
                  justifyContent: 'space-between'
                }}
              >
                <button
                  type="button"
                  className="ios-circle-btn ios-press"
                  aria-label="Close show details"
                  onClick={onBack}
                  style={{
                    background: 'rgba(11, 10, 9, 0.78)',
                    borderColor: 'rgba(244, 238, 228, 0.2)',
                    color: '#f4eee4'
                  }}
                >
                  <ChevronLeft size={20} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="ios-circle-btn ios-press"
                  aria-label="More show options"
                  onClick={() => setShowMoreSheet(true)}
                  style={{
                    background: 'rgba(11, 10, 9, 0.78)',
                    borderColor: 'rgba(244, 238, 228, 0.2)',
                    color: '#f4eee4'
                  }}
                >
                  <MoreHorizontal size={20} aria-hidden="true" />
                </button>
              </div>
            </div>

            {!isAlreadyInList && (
              <button
                type="button"
                className="ios-btn-primary ios-press"
                onClick={() => {
                  onSaveDrama(buildSnapshot());
                  onShowToast(`Added "${drama.title}" to ${selectedStatus}`);
                }}
              >
                Add to Library
              </button>
            )}
          </div>

          {/* Right Pane (Details, Controls, Synopsis, Notes, Providers, Cast, Similar) */}
          <div className="detail-right-pane" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  flexWrap: 'wrap',
                  fontFamily: 'var(--font-mono)',
                  fontSize: 11,
                  letterSpacing: '0.1em',
                  textTransform: 'uppercase'
                }}
              >
                {isAlreadyInList ? (
                  <>
                    <span
                      style={{
                        width: 7,
                        height: 7,
                        borderRadius: '50%',
                        background: 'var(--accent)'
                      }}
                      aria-hidden="true"
                    />
                    <span style={{ color: 'var(--accent)', fontWeight: 600 }}>
                      IN ARCHIVE · {selectedStatus.toUpperCase()}
                    </span>
                  </>
                ) : (
                  <span style={{ color: 'var(--label-tertiary)' }}>CATALOGUE PREVIEW</span>
                )}
                {isAlreadyInList && isHiddenFromCircle && (
                  <>
                    <span style={{ color: 'var(--label-tertiary)' }}>·</span>
                    <span
                      style={{
                        color: 'var(--label-secondary)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4
                      }}
                    >
                      <EyeOff size={12} aria-hidden="true" /> HIDDEN FROM CIRCLE
                    </span>
                  </>
                )}
              </div>

              <h1 className="detail-serif-title">{drama.title}</h1>

              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  gap: '6px 12px',
                  fontFamily: 'var(--font-mono)',
                  fontSize: 12.5,
                  color: 'var(--label-secondary)'
                }}
              >
                <span
                  style={{
                    color: 'var(--star-gold)',
                    fontWeight: 600,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4
                  }}
                >
                  <Star size={13} fill="currentColor" aria-hidden="true" />
                  <span>{drama.rating.toFixed(1)}</span>
                </span>
                {releaseYear > 0 && <span>· {releaseYear}</span>}
                {totalSeasons > 0 && (
                  <span>
                    · {totalSeasons === 1 ? '01 SEASON' : `${String(totalSeasons).padStart(2, '0')} SEASONS`}
                  </span>
                )}
                {genresList.length > 0 && <span>· {genresList.slice(0, 3).join(' / ')}</span>}
              </div>
            </div>

            {/* Status Segmented Control */}
            <div className="ios-segmented" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
              {(['Watching', 'Planned', 'Done'] as DramaStatus[]).map((st) => {
                const label = totalSeasons > 1 ? `S${currentSeason} ${st}` : st;
                return (
                  <button
                    key={st}
                    className={`ios-segment-btn ios-press ${
                      (totalSeasons > 1
                        ? activeSeasonEpCount > 0 && activeSeasonWatched >= activeSeasonEpCount
                          ? 'Done'
                          : activeSeasonWatched > 0
                            ? 'Watching'
                            : selectedStatus === 'Planned'
                              ? 'Planned'
                              : 'Watching'
                        : selectedStatus) === st
                        ? 'active'
                        : ''
                    }`}
                    onClick={() => {
                      if (totalSeasons > 1 && st === 'Done' && currentSeason < totalSeasons) {
                        // Marking this season done: advance to next season in Watching
                        const targetEp = activeSeasonOffset + activeSeasonEpCount;
                        const nextSeason = currentSeason + 1;
                        setEpisodesWatched(targetEp);
                        setCurrentSeason(nextSeason);
                        setSelectedStatus('Watching');
                        if (isAlreadyInList) {
                          onSaveDrama(buildSnapshot('Watching', targetEp, nextSeason));
                        }
                        onShowToast(`Season ${currentSeason} completed! Moved to Season ${nextSeason}`);
                        return;
                      }
                      if (totalSeasons > 1 && st === 'Planned') {
                        setEpisodesWatched(activeSeasonOffset);
                        setSelectedStatus('Planned');
                        if (isAlreadyInList) {
                          onSaveDrama(buildSnapshot('Planned', activeSeasonOffset, currentSeason));
                        }
                        onShowToast(currentSeason > 1 ? `Season ${currentSeason} marked as Planned` : 'Marked as Planned');
                        return;
                      }
                      if (totalSeasons > 1 && st === 'Watching') {
                        setSelectedStatus('Watching');
                        let nextEp = episodesWatched;
                        if (activeSeasonWatched >= activeSeasonEpCount) {
                          nextEp = activeSeasonOffset;
                          setEpisodesWatched(activeSeasonOffset);
                        }
                        if (isAlreadyInList) {
                          onSaveDrama(buildSnapshot('Watching', nextEp, currentSeason));
                        }
                        return;
                      }
                      let nextEp = episodesWatched;
                      setSelectedStatus(st);
                      if (st === 'Done' && totalEpisodes > 0 && episodesWatched === 0) {
                        nextEp = totalEpisodes;
                        setEpisodesWatched(totalEpisodes);
                      } else if (st === 'Planned') {
                        nextEp = 0;
                        setEpisodesWatched(0);
                      }
                      if (isAlreadyInList) {
                        onSaveDrama(buildSnapshot(st, nextEp));
                      }
                    }}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            {/* Quick Actions: Pin to Top 4 Favorites + Shelf Assignment */}
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              {onTogglePinTopFour && (
                <button
                  type="button"
                  className="ios-press"
                  onClick={onTogglePinTopFour}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '8px 14px',
                    borderRadius: 999,
                    background: isPinnedTopFour ? 'rgba(255, 214, 10, 0.18)' : 'var(--bg-secondary)',
                    border: `1px solid ${isPinnedTopFour ? 'var(--star-gold)' : 'var(--separator)'}`,
                    color: isPinnedTopFour ? 'var(--star-gold)' : 'var(--label-primary)',
                    fontSize: 13,
                    fontWeight: 600,
                    cursor: 'pointer'
                  }}
                >
                  <Star size={14} fill={isPinnedTopFour ? 'currentColor' : 'none'} />
                  <span>{isPinnedTopFour ? 'Pinned in Top 4' : 'Pin to Top 4'}</span>
                </button>
              )}

              <button
                type="button"
                className="ios-press"
                onClick={() => setShowShelfModal(true)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '8px 14px',
                  borderRadius: 999,
                  background: currentAssignedShelves.length > 0 ? 'var(--accent-subtle)' : 'var(--bg-secondary)',
                  border: `1px solid ${currentAssignedShelves.length > 0 ? 'var(--accent)' : 'var(--separator)'}`,
                  color: currentAssignedShelves.length > 0 ? 'var(--accent)' : 'var(--label-primary)',
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                <Bookmark size={14} fill={currentAssignedShelves.length > 0 ? 'currentColor' : 'none'} aria-hidden="true" />
                <span>
                  {currentAssignedShelves.length > 0
                    ? `Shelves (${currentAssignedShelves.length})`
                    : 'Add to Shelf'}
                </span>
              </button>
            </div>

            {/* Progress Stepper Card */}
            <div className="ios-card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div className="header-eyebrow" style={{ margin: 0 }}>
                    {totalSeasons > 1 ? `TIMECODE · SEASON 0${currentSeason}` : 'TIMECODE PROGRESS'}
                  </div>
                  <div
                    style={{
                      fontFamily: 'var(--font-mono)',
                      fontSize: 20,
                      fontWeight: 600,
                      letterSpacing: '0.02em',
                      marginTop: 4
                    }}
                  >
                    {totalSeasons > 1
                      ? formatTimecode(currentSeason, activeSeasonWatched, activeSeasonEpCount)
                      : formatTimecode(1, episodesWatched, totalEpisodes)}
                  </div>
                  {totalSeasons > 1 && totalEpisodes > 0 && (
                    <div
                      style={{
                        fontFamily: 'var(--font-mono)',
                        fontSize: 11.5,
                        color: 'var(--label-secondary)',
                        marginTop: 3
                      }}
                    >
                      TOTAL ARCHIVE · EP {String(episodesWatched).padStart(2, '0')} /{' '}
                      {String(totalEpisodes).padStart(2, '0')}
                    </div>
                  )}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <button
                    type="button"
                    className="ios-circle-btn ios-press"
                    aria-label="Decrease episodes watched"
                    onClick={() => {
                      if (totalSeasons > 1) {
                        if (activeSeasonWatched > 0) {
                          handleEpisodeChange(episodesWatched - 1);
                        }
                      } else {
                        handleEpisodeChange(episodesWatched - 1);
                      }
                    }}
                  >
                    <Minus size={18} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="ios-circle-btn accent ios-press"
                    aria-label="Increase episodes watched"
                    onClick={() => {
                      if (totalSeasons > 1) {
                        if (activeSeasonWatched < activeSeasonEpCount) {
                          const nextTotal = episodesWatched + 1;
                          handleEpisodeChange(nextTotal);
                          if (activeSeasonWatched + 1 >= activeSeasonEpCount && currentSeason < totalSeasons) {
                            const nextSeason = currentSeason + 1;
                            setCurrentSeason(nextSeason);
                            if (isAlreadyInList) {
                              onSaveDrama(buildSnapshot('Watching', nextTotal, nextSeason));
                            }
                            onShowToast(`Season ${currentSeason} completed! Moved to Season ${nextSeason}`);
                          }
                        } else if (currentSeason < totalSeasons) {
                          const nextSeason = currentSeason + 1;
                          setCurrentSeason(nextSeason);
                          if (isAlreadyInList) {
                            onSaveDrama(buildSnapshot('Watching', episodesWatched, nextSeason));
                          }
                          onShowToast(`Moved to Season ${nextSeason}`);
                        }
                      } else {
                        handleEpisodeChange(episodesWatched + 1);
                      }
                    }}
                  >
                    <Plus size={18} aria-hidden="true" />
                  </button>
                </div>
              </div>

              {(totalSeasons > 1 ? activeSeasonEpCount : totalEpisodes) > 0 && (
                <div
                  className="ticks"
                  role="progressbar"
                  aria-label="Episode progress"
                  aria-valuenow={totalSeasons > 1 ? activeSeasonWatched : episodesWatched}
                  aria-valuemin={0}
                  aria-valuemax={totalSeasons > 1 ? activeSeasonEpCount : totalEpisodes}
                >
                  <i
                    style={{
                      width: `${Math.min(
                        100,
                        Math.round(
                          ((totalSeasons > 1 ? activeSeasonWatched : episodesWatched) /
                            Math.max(1, totalSeasons > 1 ? activeSeasonEpCount : totalEpisodes)) *
                            100
                        )
                      )}%`
                    }}
                  />
                </div>
              )}

              {totalSeasons > 1 && (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={{ fontSize: 13, color: 'var(--label-secondary)' }}>
                    Current Season
                  </span>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {Array.from({ length: Math.min(12, totalSeasons) }, (_, i) => i + 1).map(
                      (sNum) => {
                        const sDef = seasonBreakdown.find((s) => s.seasonNumber === sNum);
                        const sEpCount = sDef?.episodeCount || 0;
                        const sOffset = seasonBreakdown
                          .filter((s) => s.seasonNumber < sNum)
                          .reduce((acc, s) => acc + s.episodeCount, 0);
                        const isDone = sEpCount > 0 && episodesWatched >= sOffset + sEpCount;

                        return (
                          <button
                            key={sNum}
                            className="ios-press"
                            onClick={() => {
                              setCurrentSeason(sNum);
                              if (isAlreadyInList) {
                                onSaveDrama(buildSnapshot(selectedStatus, episodesWatched, sNum));
                              }
                            }}
                            style={{
                              padding: '4px 10px',
                              borderRadius: 999,
                              fontSize: 12,
                              fontWeight: 600,
                              background:
                                currentSeason === sNum ? 'var(--accent)' : 'var(--bg-tertiary)',
                              color:
                                currentSeason === sNum
                                  ? 'var(--on-accent)'
                                  : 'var(--label-primary)'
                            }}
                          >
                            {isDone ? `✓ S${sNum}` : `S${sNum}`}
                          </button>
                        );
                      }
                    )}
                  </div>
                </div>
              )}

              {(extraDetails?.nextEpisodeAirDate || drama.nextEpisodeAirDate) && (
                <div
                  style={{
                    padding: '8px 12px',
                    borderRadius: 10,
                    background: 'var(--accent-subtle)',
                    color: 'var(--accent)',
                    fontSize: 12,
                    fontWeight: 600
                  }}
                >
                  Next Episode (S
                  {extraDetails?.nextSeasonNumber || drama.nextSeasonNumber || currentSeason} · E
                  {extraDetails?.nextEpisodeNumber || drama.nextEpisodeNumber || episodesWatched + 1}
                  ) airs on {extraDetails?.nextEpisodeAirDate || drama.nextEpisodeAirDate}
                </div>
              )}
            </div>

            {/* Binge Time & Catch-Up Calculator Card */}
            {totalEpisodes > episodesWatched && selectedStatus !== 'Done' && (() => {
              const runtimePerEp =
                extraDetails?.episodeRuntime && extraDetails.episodeRuntime > 0
                  ? extraDetails.episodeRuntime
                  : 45;
              const remainingEpisodes = Math.max(0, totalEpisodes - episodesWatched);
              const totalMinutes = totalEpisodes * runtimePerEp;
              const remainingMinutes = remainingEpisodes * runtimePerEp;
              const totalHours = Math.floor(totalMinutes / 60);
              const totalRemMins = totalMinutes % 60;
              const remHours = Math.floor(remainingMinutes / 60);
              const remMins = remainingMinutes % 60;
              const daysToFinish =
                remainingEpisodes === 0
                  ? 0
                  : Math.ceil(remainingEpisodes / Math.max(1, bingeEpisodesPerDay));

              return (
                <div className="ios-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <Clock size={16} color="var(--accent)" />
                      <h3 style={{ fontSize: 16, fontWeight: 700 }}>Binge & Catch-Up Calculator</h3>
                    </div>
                    <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--label-secondary)' }}>
                      {runtimePerEp}m/ep · {totalRemMins > 0 ? `${totalHours}h ${totalRemMins}m` : `${totalHours}h`} total
                    </span>
                  </div>

                  {remainingEpisodes === 0 ? (
                    <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--accent)' }}>
                      You have completed all {totalEpisodes} episodes ({totalHours}h watched).
                    </div>
                  ) : (
                    <>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                        <div
                          style={{
                            background: 'var(--bg-tertiary)',
                            borderRadius: 10,
                            padding: '10px 12px',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 2
                          }}
                        >
                          <span style={{ fontSize: 10, fontWeight: 800, color: 'var(--label-tertiary)', letterSpacing: '0.06em' }}>
                            REMAINING
                          </span>
                          <span style={{ fontSize: 18, fontWeight: 800, color: 'var(--label-primary)' }}>
                            {remHours > 0 ? `${remHours}h ${remMins}m` : `${remMins}m`}
                          </span>
                          <span style={{ fontSize: 11, color: 'var(--label-secondary)' }}>
                            {remainingEpisodes} episodes left
                          </span>
                        </div>

                        <div
                          style={{
                            background: 'var(--bg-tertiary)',
                            borderRadius: 10,
                            padding: '10px 12px',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 2
                          }}
                        >
                          <span style={{ fontSize: 10, fontWeight: 800, color: 'var(--label-tertiary)', letterSpacing: '0.06em' }}>
                            EST. FINISH
                          </span>
                          <span style={{ fontSize: 18, fontWeight: 800, color: 'var(--accent)' }}>
                            {daysToFinish === 1 ? '1 Day' : `${daysToFinish} Days`}
                          </span>
                          <span style={{ fontSize: 11, color: 'var(--label-secondary)' }}>
                            At {bingeEpisodesPerDay} ep/day pace
                          </span>
                        </div>
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: 12, color: 'var(--label-secondary)', fontWeight: 500 }}>
                          Daily Pace:
                        </span>
                        <div style={{ display: 'flex', gap: 6 }}>
                          {[1, 2, 3, 5].map((pace) => {
                            const selected = bingeEpisodesPerDay === pace;
                            return (
                              <button
                                key={pace}
                                type="button"
                                className="ios-press"
                                onClick={() => setBingeEpisodesPerDay(pace)}
                                style={{
                                  padding: '4px 10px',
                                  borderRadius: 8,
                                  fontSize: 11,
                                  fontWeight: 700,
                                  background: selected ? 'var(--accent)' : 'var(--bg-tertiary)',
                                  color: selected ? 'var(--on-accent)' : 'var(--label-secondary)',
                                  border: 'none',
                                  cursor: 'pointer'
                                }}
                              >
                                {pace} ep/d
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </>
                  )}
                </div>
              );
            })()}

            {/* Prompt to connect TMDB API Key if not present on this device */}
            {!hasTmdbKey && (
              <div
                className="ios-card"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  background: 'var(--bg-secondary)',
                  border: '1px solid var(--accent-subtle)',
                  padding: 14
                }}
              >
                <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                  <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--label-primary)' }}>
                    Unlock Cast, Trailers & Similar Shows
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--label-secondary)' }}>
                    TMDB API key is not connected on this device. Connect your free key to see cast, recommendations & streaming links.
                  </div>
                </div>
                <button
                  type="button"
                  className="ios-btn-primary ios-press"
                  onClick={() => {
                    setApiKeyInput('');
                    setShowApiKeyModal(true);
                  }}
                  style={{ padding: '8px 14px', fontSize: 12, fontWeight: 700, flexShrink: 0, width: 'auto' }}
                >
                  Enter Key
                </button>
              </div>
            )}

            {/* Loading Indicator for Extra Details */}
            {isLoadingExtra && (
              <div
                className="ios-card"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: '16px 0',
                  gap: 8,
                  color: 'var(--label-secondary)',
                  fontSize: 13
                }}
              >
                <span className="spin" style={{ display: 'inline-block', width: 14, height: 14, border: '2px solid var(--accent)', borderTopColor: 'transparent', borderRadius: '50%' }} />
                <span>Loading Cast, Trailers & Streaming details...</span>
              </div>
            )}

            {/* Synopsis + Trailer / Web Search */}
            <div className="ios-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <h3 style={{ fontSize: 16, fontWeight: 700 }}>Synopsis</h3>
              <p
                style={{
                  fontSize: 14,
                  color: 'var(--label-secondary)',
                  lineHeight: 1.5,
                  display: overviewExpanded ? 'block' : '-webkit-box',
                  WebkitLineClamp: overviewExpanded ? undefined : 4,
                  WebkitBoxOrient: 'vertical',
                  overflow: 'hidden'
                }}
              >
                {drama.overview || 'No synopsis available for this show.'}
              </p>
              {drama.overview && drama.overview.length > 160 && (
                <button
                  className="ios-press"
                  onClick={() => setOverviewExpanded(!overviewExpanded)}
                  style={{
                    alignSelf: 'flex-start',
                    fontSize: 13,
                    fontWeight: 600,
                    color: 'var(--accent)'
                  }}
                >
                  {overviewExpanded ? 'Read Less' : 'Read More'}
                </button>
              )}

              <div style={{ display: 'flex', gap: 10, marginTop: 4 }}>
                {extraDetails?.trailerKey && (
                  <a
                    href={`https://www.youtube.com/watch?v=${encodeURIComponent(extraDetails.trailerKey)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ios-btn-secondary ios-press"
                    style={{
                      flex: 1,
                      textDecoration: 'none',
                      color: 'var(--destructive)'
                    }}
                  >
                    <Play size={16} /> Watch Trailer
                  </a>
                )}
                <a
                  href={`https://www.themoviedb.org/tv/${drama.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ios-btn-secondary ios-press"
                  style={{ flex: 1, textDecoration: 'none' }}
                >
                  <ExternalLink size={16} /> Open in TMDB
                </a>
              </div>
            </div>

            {/* Personal Rating & Community / Google Reviews */}
            <div className="ios-card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 16, fontWeight: 700 }}>My Rating</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span style={{ fontSize: 16, fontWeight: 800, color: 'var(--accent)' }}>
                    {myRating > 0 ? `${myRating.toFixed(1)} / 10` : 'Unrated'}
                  </span>
                  {myRating > 0 && (
                    <button
                      type="button"
                      onClick={() => setMyRating(0)}
                      style={{
                        border: 'none',
                        background: 'transparent',
                        color: 'var(--label-secondary)',
                        fontSize: 12,
                        fontWeight: 600,
                        cursor: 'pointer',
                        padding: '2px 4px'
                      }}
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>
              <input
                type="range"
                aria-label="My rating out of 10"
                min={0}
                max={10}
                step={0.5}
                value={myRating}
                onChange={(e) => setMyRating(Number(e.target.value))}
                style={{ width: '100%', accentColor: 'var(--accent)' }}
              />

              {/* Audience & Community Reviews Section */}
              <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h3 style={{ fontSize: 16, fontWeight: 700 }}>Audience Reviews</h3>
                  <a
                    href={`https://www.google.com/search?q=${encodeURIComponent(drama.title + ' audience reviews ratings')}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      fontSize: 12,
                      fontWeight: 600,
                      color: 'var(--accent)',
                      textDecoration: 'none',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 4
                    }}
                  >
                    Google Reviews <ExternalLink size={13} />
                  </a>
                </div>

                {communityComments.length > 0 || (extraDetails?.reviews && extraDetails.reviews.length > 0) ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {communityComments.map((comment) => {
                      const isMine = Boolean(currentUserUid && comment.uid === currentUserUid);
                      const isExpanded = Boolean(expandedReviewIds[`comment_${comment.id}`]);
                      return (
                        <div
                          key={`comment_${comment.id}`}
                          style={{
                            background: 'var(--bg-tertiary)',
                            borderRadius: 12,
                            padding: 12,
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 6
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                              {comment.avatarUrl ? (
                                <img
                                  src={comment.avatarUrl}
                                  alt={comment.author}
                                  style={{ width: 24, height: 24, borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }}
                                />
                              ) : (
                                <div
                                  style={{
                                    width: 24,
                                    height: 24,
                                    borderRadius: '50%',
                                    background: 'var(--bg-secondary)',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    flexShrink: 0
                                  }}
                                >
                                  <User size={13} color="var(--label-secondary)" />
                                </div>
                              )}
                              <span style={{ fontSize: 13, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {comment.author}
                              </span>
                              {isMine && (
                                <span
                                  style={{
                                    fontSize: 11,
                                    fontWeight: 700,
                                    padding: '2px 7px',
                                    borderRadius: 999,
                                    background: 'var(--accent-subtle)',
                                    color: 'var(--accent)',
                                    flexShrink: 0
                                  }}
                                >
                                  You
                                </span>
                              )}
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                              {comment.rating > 0 && (
                                <span
                                  style={{
                                    fontSize: 12,
                                    fontWeight: 700,
                                    color: 'var(--star-gold)',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 3
                                  }}
                                >
                                  <Star size={12} fill="currentColor" /> {comment.rating.toFixed(1)}/10
                                </span>
                              )}
                              {isMine && (
                                <button
                                  type="button"
                                  title="Edit Review"
                                  aria-label="Edit your review"
                                  onClick={() => {
                                    setReviewText(comment.content);
                                    setReviewRating(comment.rating);
                                    setReviewError(null);
                                    setShowReviewModal(true);
                                  }}
                                  style={{
                                    border: 'none',
                                    background: 'transparent',
                                    color: 'var(--label-secondary)',
                                    cursor: 'pointer',
                                    padding: 4,
                                    display: 'flex'
                                  }}
                                >
                                  <Edit3 size={14} aria-hidden="true" />
                                </button>
                              )}
                              <button
                                type="button"
                                title="Copy Review"
                                aria-label="Copy review text"
                                onClick={async () => {
                                  await navigator.clipboard?.writeText(comment.content);
                                  onShowToast('Copied review to clipboard');
                                }}
                                style={{
                                  border: 'none',
                                  background: 'transparent',
                                  color: 'var(--label-secondary)',
                                  cursor: 'pointer',
                                  padding: 4,
                                  display: 'flex'
                                }}
                              >
                                <Copy size={14} aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                title="Share Review"
                                aria-label="Share review"
                                onClick={async () => {
                                  const scorePart = comment.rating > 0 ? ` (${comment.rating.toFixed(1)}/10)` : '';
                                  const shareText = `${drama.title}${scorePart} — "${comment.content}" (${comment.author} on Moglog)`;
                                  if (navigator.share) {
                                    try {
                                      await navigator.share({ text: shareText });
                                    } catch {
                                      // Cancelled by user
                                    }
                                  } else {
                                    await navigator.clipboard?.writeText(shareText);
                                    onShowToast('Copied review for sharing');
                                  }
                                }}
                                style={{
                                  border: 'none',
                                  background: 'transparent',
                                  color: 'var(--label-secondary)',
                                  cursor: 'pointer',
                                  padding: 4,
                                  display: 'flex'
                                }}
                              >
                                <Share2 size={14} aria-hidden="true" />
                              </button>
                              {isMine && (
                                <button
                                  type="button"
                                  title="Delete Review"
                                  aria-label="Delete your review"
                                  onClick={async () => {
                                    if (!window.confirm(`Delete your review on "${drama.title}"?`)) return;
                                    try {
                                      await deleteShowComment(drama.id);
                                      setCommunityComments((prev) => prev.filter((c) => c.uid !== currentUserUid));
                                      onShowToast('Your review was deleted.');
                                    } catch (err) {
                                      onShowToast(err instanceof Error ? err.message : 'Failed to delete review.');
                                    }
                                  }}
                                  style={{
                                    border: 'none',
                                    background: 'transparent',
                                    color: 'var(--destructive)',
                                    cursor: 'pointer',
                                    padding: 4,
                                    display: 'flex'
                                  }}
                                >
                                  <Trash2 size={14} aria-hidden="true" />
                                </button>
                              )}
                            </div>
                          </div>
                          <p style={{ fontSize: 13, color: 'var(--label-secondary)', lineHeight: 1.45 }}>
                            {!isExpanded && comment.content.length > 280
                              ? `${comment.content.slice(0, 280)}…`
                              : comment.content}
                          </p>
                          {comment.content.length > 280 && (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedReviewIds((prev) => ({
                                  ...prev,
                                  [`comment_${comment.id}`]: !isExpanded
                                }))
                              }
                              style={{
                                border: 'none',
                                background: 'transparent',
                                padding: 0,
                                fontSize: 11,
                                color: 'var(--accent)',
                                alignSelf: 'flex-start',
                                fontWeight: 600,
                                cursor: 'pointer'
                              }}
                            >
                              {isExpanded ? 'Show less' : 'Read full review'}
                            </button>
                          )}
                        </div>
                      );
                    })}
                    {extraDetails?.reviews?.map((rev) => (
                      <div
                        key={rev.id}
                        style={{
                          background: 'var(--bg-tertiary)',
                          borderRadius: 12,
                          padding: 12,
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 6
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            {rev.avatarUrl ? (
                              <img
                                src={rev.avatarUrl}
                                alt={rev.author}
                                style={{ width: 24, height: 24, borderRadius: '50%', objectFit: 'cover' }}
                              />
                            ) : (
                              <div
                                style={{
                                  width: 24,
                                  height: 24,
                                  borderRadius: '50%',
                                  background: 'var(--bg-secondary)',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center'
                                }}
                              >
                                <User size={13} color="var(--label-secondary)" />
                              </div>
                            )}
                            <span style={{ fontSize: 13, fontWeight: 600 }}>{rev.author}</span>
                          </div>
                          {rev.rating !== null && (
                            <span
                              style={{
                                fontSize: 12,
                                fontWeight: 700,
                                color: 'var(--star-gold)',
                                display: 'flex',
                                alignItems: 'center',
                                gap: 3
                              }}
                            >
                              <Star size={12} fill="currentColor" /> {rev.rating}/10
                            </span>
                          )}
                        </div>
                        <p style={{ fontSize: 13, color: 'var(--label-secondary)', lineHeight: 1.45 }}>
                          {rev.content.length > 280 ? `${rev.content.slice(0, 280)}…` : rev.content}
                        </p>
                        {rev.url && (
                          <a
                            href={rev.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{
                              fontSize: 11,
                              color: 'var(--accent)',
                              textDecoration: 'none',
                              alignSelf: 'flex-start',
                              fontWeight: 600
                            }}
                          >
                            Read Full Review
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div
                    style={{
                      background: 'var(--bg-tertiary)',
                      borderRadius: 12,
                      padding: '14px 16px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 12
                    }}
                  >
                    <span style={{ fontSize: 13, color: 'var(--label-secondary)' }}>
                      No direct community reviews yet.
                    </span>
                    <a
                      href={`https://www.google.com/search?q=${encodeURIComponent(drama.title + ' audience reviews ratings')}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ios-press"
                      style={{
                        padding: '6px 12px',
                        borderRadius: 999,
                        background: 'var(--accent-subtle)',
                        color: 'var(--accent)',
                        fontSize: 12,
                        fontWeight: 600,
                        textDecoration: 'none',
                        flexShrink: 0
                      }}
                    >
                      Find on Google
                    </a>
                  </div>
                )}
                <button
                  type="button"
                  className="ios-btn-primary ios-press"
                  onClick={() => {
                    if (!currentUserUid) {
                      onShowToast('Sign in with Google to post a review.');
                      onRequestSignIn?.();
                      return;
                    }
                    const mine = communityComments.find((c) => c.uid === currentUserUid);
                    setReviewText(mine?.content || '');
                    setReviewRating(mine && mine.rating > 0 ? mine.rating : myRating);
                    setReviewError(null);
                    setShowReviewModal(true);
                  }}
                >
                  {communityComments.some((c) => c.uid === currentUserUid)
                    ? 'Edit Your Review'
                    : 'Write a Review'}
                </button>
              </div>
            </div>

            {/* Where to Watch (Only rendered when regional providers are available) */}
            {extraDetails?.watchProviders && extraDetails.watchProviders.length > 0 && (
              <div className="ios-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h3 style={{ fontSize: 16, fontWeight: 700 }}>Where to Watch</h3>
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 600,
                      padding: '3px 8px',
                      borderRadius: 6,
                      background: 'var(--bg-tertiary)',
                      color: extraDetails.watchProviders[0]?.isRegionFallback ? 'var(--label-secondary)' : 'var(--accent)'
                    }}
                  >
                    {extraDetails.watchProviders[0]?.isRegionFallback
                      ? `Not in ${(navigator.language || 'en-US').split('-')[1] || 'Your Region'} · Showing ${extraDetails.watchProviders[0]?.regionCode || 'Global'}`
                      : `Region: ${extraDetails.watchProviders[0]?.regionCode || (navigator.language || 'en-US').split('-')[1] || 'Global'}`}
                  </span>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                  {extraDetails.watchProviders.map((prov) => {
                    const directUrl = resolveStreamingWebDeepLink(prov.name, drama.title, prov.link || `https://www.themoviedb.org/tv/${drama.id}/watch`);
                    return (
                      <a
                        key={prov.id}
                        href={directUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="ios-press"
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                          padding: '6px 12px',
                          borderRadius: 10,
                          background: 'var(--bg-tertiary)',
                          textDecoration: 'none',
                          color: 'var(--label-primary)',
                          fontSize: 13,
                          fontWeight: 500
                        }}
                      >
                        {prov.logoUrl && (
                          <img
                            src={prov.logoUrl}
                            alt={prov.name}
                            style={{ width: 24, height: 24, borderRadius: 6 }}
                          />
                        )}
                        <div style={{ display: 'flex', flexDirection: 'column' }}>
                          <span style={{ fontWeight: 600 }}>{prov.name}</span>
                          <span style={{ fontSize: 10, color: 'var(--label-secondary)' }}>
                            {prov.availabilityType || 'Stream'}
                          </span>
                        </div>
                      </a>
                    );
                  })}
                </div>
                <span style={{ fontSize: 11, color: 'var(--label-tertiary)' }}>
                  Availability data powered by JustWatch · Tap any platform to open
                </span>
              </div>
            )}

            {/* Cast Rail */}
            {extraDetails?.cast && extraDetails.cast.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 24, lineHeight: 1.1 }}>
                  Cast
                </h3>
                <ScrollableRail scrollStep={320} showArrowsAlways={true}>
                  {extraDetails.cast.map((member, i) => (
                    <div
                      key={`${member.name}_${i}`}
                      style={{
                        width: 78,
                        flexShrink: 0,
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        textAlign: 'center',
                        gap: 4
                      }}
                    >
                      <div
                        style={{
                          width: 64,
                          height: 64,
                          borderRadius: '50%',
                          overflow: 'hidden',
                          background: 'var(--bg-secondary)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center'
                        }}
                      >
                        {member.profilePath ? (
                          <img
                            src={member.profilePath}
                            alt={member.name}
                            loading="lazy"
                            decoding="async"
                            onError={(e) => {
                              (e.currentTarget as HTMLElement).style.display = 'none';
                            }}
                            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                          />
                        ) : (
                          <User size={24} color="var(--label-secondary)" />
                        )}
                      </div>
                      <span
                        style={{
                          fontSize: 11,
                          fontWeight: 600,
                          width: '100%',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis'
                        }}
                      >
                        {member.name}
                      </span>
                      <span
                        style={{
                          fontSize: 10,
                          color: 'var(--label-secondary)',
                          width: '100%',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis'
                        }}
                      >
                        {member.character}
                      </span>
                    </div>
                  ))}
                </ScrollableRail>
              </div>
            )}

            {/* Similar Shows Rail */}
            {extraDetails?.recommendations && extraDetails.recommendations.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 24, lineHeight: 1.1 }}>
                  Similar Shows
                </h3>
                <ScrollableRail scrollStep={360} showArrowsAlways={true}>
                  {extraDetails.recommendations.map((rec, index) => (
                    <div
                      key={rec.id}
                      role="button"
                      tabIndex={0}
                      aria-label={`Open ${rec.title}`}
                      className="poster-card ios-press"
                      onClick={() => onOpenRecommendation(rec)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onOpenRecommendation(rec);
                        }
                      }}
                      style={{ width: 120, flexShrink: 0 }}
                      {...tiltHandlers}
                    >
                      <div className="poster-frame">
                        <PosterImage
                          path={rec.posterPath}
                          alt={rec.title}
                          size="w342"
                          priority={index < 4}
                        />
                      </div>
                      <span className="poster-title">{rec.title}</span>
                    </div>
                  ))}
                </ScrollableRail>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* More Menu Sheet */}
      {showMoreSheet && (
        <div className="ios-modal-backdrop" onClick={() => setShowMoreSheet(false)}>
          <div
            ref={moreSheetRef}
            className="ios-sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="detail-more-sheet-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="ios-sheet-handle" aria-hidden="true" />
            <h3 id="detail-more-sheet-title" style={{ marginBottom: 14 }}>
              {drama.title}
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <button
                className="ios-btn-secondary ios-press"
                onClick={async () => {
                  setShowMoreSheet(false);
                  const tmdbUrl = `https://www.themoviedb.org/tv/${drama.id}`;
                  const primaryProv = extraDetails?.watchProviders?.[0];
                  const primaryWatchUrl = primaryProv
                    ? resolveStreamingWebDeepLink(primaryProv.name, drama.title, primaryProv.link || `${tmdbUrl}/watch`)
                    : null;

                  const lines: string[] = [
                    releaseYear > 0 ? `${drama.title} (${releaseYear})` : drama.title
                  ];
                  if (myRating > 0) {
                    lines.push(`My Rating: ${myRating.toFixed(1)}/10`);
                  } else if (drama.rating > 0) {
                    lines.push(`Rating: ${drama.rating.toFixed(1)}/10`);
                  }
                  if (isAlreadyInList) {
                    const epText =
                      episodesWatched > 0
                        ? ` · Ep ${episodesWatched}${totalEpisodes > 0 ? `/${totalEpisodes}` : ''}`
                        : '';
                    lines.push(`Status: ${selectedStatus}${epText}`);
                  }
                  lines.push('');
                  if (primaryProv && primaryWatchUrl) {
                    lines.push(`Watch on ${primaryProv.name}: ${primaryWatchUrl}`);
                    lines.push(`Show Info: ${tmdbUrl}`);
                  } else {
                    lines.push(tmdbUrl);
                  }
                  lines.push('');
                  lines.push('Track your shows with Moglog — https://moglog-web.vercel.app');
                  const shareText = lines.join('\n');

                  try {
                    if (navigator.share) {
                      let posterFile: File | null = null;
                      const rawPoster = drama.posterPath?.trim() || '';
                      const fileName = rawPoster ? rawPoster.slice(rawPoster.lastIndexOf('/') + 1) : '';
                      if (fileName && /^[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$/i.test(fileName)) {
                        try {
                          const resp = await fetch(`/api/poster?path=${encodeURIComponent(fileName)}`);
                          if (resp.ok) {
                            const blob = await resp.blob();
                            const safeName = drama.title.replace(/[^a-z0-9]/gi, '_').slice(0, 40) || 'show';
                            posterFile = new File([blob], `${safeName}.jpg`, {
                              type: blob.type || 'image/jpeg'
                            });
                          }
                        } catch {
                          posterFile = null;
                        }
                      }
                      if (posterFile && navigator.canShare?.({ files: [posterFile] })) {
                        await navigator.share({
                          title: drama.title,
                          text: shareText,
                          files: [posterFile]
                        });
                      } else {
                        await navigator.share({
                          title: drama.title,
                          text: shareText
                        });
                      }
                      return;
                    }
                  } catch (err) {
                    if (err instanceof Error && err.name === 'AbortError') return;
                  }

                  try {
                    await navigator.clipboard.writeText(shareText);
                    onShowToast('Show details & link copied to clipboard');
                  } catch {
                    onShowToast('Unable to share show');
                  }
                }}
              >
                <Share2 size={16} /> Share Show
              </button>
              <a
                href={`https://www.themoviedb.org/tv/${drama.id}`}
                target="_blank"
                rel="noopener noreferrer"
                className="ios-btn-secondary ios-press"
                style={{ textDecoration: 'none' }}
              >
                <ExternalLink size={16} /> Open on TMDB
              </a>
              {isAlreadyInList && onToggleHideFromCircle && (
                <button
                  className="ios-btn-secondary ios-press"
                  onClick={() => {
                    const next = !isHiddenFromCircle;
                    onToggleHideFromCircle(next);
                    onShowToast(
                      next ? 'Hidden from Watch Circle & Friends' : 'Visible in Watch Circle'
                    );
                    setShowMoreSheet(false);
                  }}
                >
                  {isHiddenFromCircle ? <Eye size={16} /> : <EyeOff size={16} />}
                  {isHiddenFromCircle ? 'Unhide from Watch Circle' : 'Hide from Watch Circle'}
                </button>
              )}
              {isAlreadyInList && (
                <button
                  className="ios-btn-secondary ios-press"
                  style={{ color: 'var(--destructive)' }}
                  onClick={() => {
                    onDeleteDrama(drama);
                    setShowMoreSheet(false);
                  }}
                >
                  <Trash2 size={16} /> Move to Recycle Bin
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Shelf Assignment Modal */}
      {showShelfModal && (
        <div className="ios-modal-backdrop" onClick={() => setShowShelfModal(false)}>
          <div
            ref={shelfSheetRef}
            className="ios-sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="detail-shelf-sheet-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="ios-sheet-handle" aria-hidden="true" />
            <h3 id="detail-shelf-sheet-title" style={{ marginBottom: 4 }}>
              Assign to Collection Shelf
            </h3>
            <p style={{ fontSize: 13, color: 'var(--label-secondary)', marginBottom: 16 }}>
              Organize &ldquo;{drama.title}&rdquo; into your custom library shelves.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {availableCollections.map((shelf) => {
                const isAssigned = currentAssignedShelves.some(
                  (s) => s.toLowerCase() === shelf.toLowerCase()
                );
                return (
                  <button
                    key={shelf}
                    type="button"
                    aria-pressed={isAssigned}
                    className="ios-press"
                    onClick={() => toggleShelfAssignment(shelf)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '12px 16px',
                      borderRadius: 12,
                      background: isAssigned ? 'var(--accent-subtle)' : 'var(--bg-tertiary)',
                      border: `1px solid ${isAssigned ? 'var(--accent)' : 'var(--separator)'}`,
                      color: 'var(--label-primary)',
                      cursor: 'pointer',
                      textAlign: 'left'
                    }}
                  >
                    <span style={{ fontSize: 15, fontWeight: isAssigned ? 700 : 500 }}>{shelf}</span>
                    {isAssigned ? (
                      <Check size={18} color="var(--accent)" aria-hidden="true" />
                    ) : (
                      <Bookmark size={18} color="var(--label-tertiary)" aria-hidden="true" />
                    )}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              className="ios-btn-secondary ios-press"
              style={{ marginTop: 18 }}
              onClick={() => setShowShelfModal(false)}
            >
              Done
            </button>
          </div>
        </div>
      )}

      {/* TMDB API Key Quick Setup Modal */}
      {showApiKeyModal && (
        <div className="ios-modal-backdrop" onClick={() => setShowApiKeyModal(false)}>
          <div
            ref={apiSheetRef}
            className="ios-sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="detail-apikey-sheet-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="ios-sheet-handle" aria-hidden="true" />
            <h3 id="detail-apikey-sheet-title" style={{ marginBottom: 4 }}>
              Connect TMDB API Key
            </h3>
            <p style={{ fontSize: 13, color: 'var(--label-secondary)', marginBottom: 16 }}>
              Paste your free TMDB v3 API Key to unlock Cast, Trailers, Streaming Providers, and Recommendations across all shows.
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const clean = apiKeyInput.trim();
                if (isValidTmdbCredential(clean)) {
                  setTmdbCredential(clean);
                  void syncTmdbCredentialToCloud(clean).catch(() => {});
                  setHasTmdbKey(true);
                  setShowApiKeyModal(false);
                  setApiKeyInput('');
                  onShowToast('TMDB API Key connected!');
                  setIsLoadingExtra(true);
                  fetchDramaExtraDetails(drama.id)
                    .then((res) => {
                      if (res) setExtraDetails(res);
                    })
                    .finally(() => {
                      setIsLoadingExtra(false);
                    });
                } else {
                  onShowToast('Invalid TMDB key (expected 32 hex chars or v4 token)');
                }
              }}
              style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
            >
              <input
                type="text"
                value={apiKeyInput}
                onChange={(e) => setApiKeyInput(e.target.value)}
                placeholder="Paste TMDB v3 API Key (32 hex characters)"
                autoFocus
                style={{
                  width: '100%',
                  padding: '12px 14px',
                  borderRadius: 10,
                  border: '1px solid var(--separator-strong)',
                  background: 'var(--bg-tertiary)',
                  color: 'var(--label-primary)',
                  fontSize: 14,
                  boxSizing: 'border-box'
                }}
              />
              <div style={{ display: 'flex', gap: 10 }}>
                <button type="submit" className="ios-btn-primary ios-press" style={{ flex: 1 }}>
                  Save & Load Show Details
                </button>
                <button
                  type="button"
                  className="ios-btn-secondary ios-press"
                  onClick={() => setShowApiKeyModal(false)}
                >
                  Cancel
                </button>
              </div>
              <a
                href="https://moglog-instructions.vercel.app/obtain-api-key"
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  fontSize: 12,
                  color: 'var(--accent)',
                  textDecoration: 'none',
                  textAlign: 'center',
                  marginTop: 6
                }}
              >
                Need an API key? View 2-minute step-by-step setup guide &rarr;
              </a>
            </form>
          </div>
        </div>
      )}

      {/* Write / Edit Community Review Modal */}
      {showReviewModal && (
        <div className="ios-modal-backdrop" onClick={() => !reviewSubmitting && setShowReviewModal(false)}>
          <div
            ref={reviewSheetRef}
            className="ios-sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="detail-review-sheet-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="ios-sheet-handle" aria-hidden="true" />
            <h3 id="detail-review-sheet-title" style={{ marginBottom: 4 }}>
              {communityComments.some((c) => c.uid === currentUserUid) ? 'Edit Your Review' : 'Write a Review'}
            </h3>
            <p style={{ fontSize: 13, color: 'var(--label-secondary)', marginBottom: 14 }}>
              {drama.title}
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <span style={{ fontSize: 13, fontWeight: 600 }}>Rating (Optional)</span>
                  <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--accent)' }}>
                    {reviewRating > 0 ? `${reviewRating.toFixed(1)} / 10` : 'No score'}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={10}
                  step={0.5}
                  value={reviewRating}
                  onChange={(e) => setReviewRating(Number(e.target.value))}
                  style={{ width: '100%', accentColor: 'var(--accent)' }}
                />
              </div>
              <textarea
                rows={4}
                maxLength={2000}
                value={reviewText}
                onChange={(e) => {
                  setReviewText(e.target.value);
                  if (reviewError) setReviewError(null);
                }}
                placeholder={`Share your thoughts on "${drama.title}"...`}
                style={{
                  width: '100%',
                  padding: '12px 14px',
                  borderRadius: 12,
                  border: '1px solid var(--separator-strong)',
                  background: 'var(--bg-tertiary)',
                  color: 'var(--label-primary)',
                  fontSize: 14,
                  lineHeight: 1.45,
                  resize: 'vertical',
                  boxSizing: 'border-box'
                }}
              />
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 12, color: 'var(--destructive)' }}>
                  {reviewError || ''}
                </span>
                <span style={{ fontSize: 11, color: 'var(--label-secondary)' }}>
                  {reviewText.length}/2000
                </span>
              </div>
              <div style={{ display: 'flex', gap: 10 }}>
                <button
                  type="button"
                  disabled={reviewSubmitting}
                  className="ios-btn-primary ios-press"
                  style={{ flex: 1 }}
                  onClick={async () => {
                    if (!reviewText.trim()) {
                      setReviewError('Please enter your review before posting.');
                      return;
                    }
                    setReviewSubmitting(true);
                    setReviewError(null);
                    try {
                      const existing = communityComments.find((c) => c.uid === currentUserUid);
                      const saved = await postOrUpdateShowComment({
                        dramaId: drama.id,
                        content: reviewText,
                        rating: reviewRating,
                        customDisplayName,
                        existingCreatedAt: existing?.createdAt
                      });
                      setCommunityComments((prev) => [
                        saved,
                        ...prev.filter((c) => c.uid !== saved.uid)
                      ]);
                      setShowReviewModal(false);
                      onShowToast(existing ? 'Review updated!' : 'Review posted!');
                    } catch (err) {
                      setReviewError(err instanceof Error ? err.message : 'Failed to post review.');
                    } finally {
                      setReviewSubmitting(false);
                    }
                  }}
                >
                  {reviewSubmitting
                    ? 'Saving…'
                    : communityComments.some((c) => c.uid === currentUserUid)
                      ? 'Save Changes'
                      : 'Post Review'}
                </button>
                <button
                  type="button"
                  disabled={reviewSubmitting}
                  className="ios-btn-secondary ios-press"
                  onClick={() => setShowReviewModal(false)}
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

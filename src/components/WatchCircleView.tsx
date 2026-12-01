import React, { useRef, useState } from 'react';
import { useDialogFocusTrap } from '../services/motion';
import { Drama, FriendProfile, CircleNudge, CoWatchPair, TasteBlendResult } from '../types/models';
import {
  generateInviteCode,
  normalizeInviteCode,
  extractInviteCodeFromText,
  computeBlend,
  buildCoWatchPairs
} from '../services/watchCircle';
import {
  Users,
  Copy,
  Share2,
  Plus,
  Zap,
  Flame,
  Check,
  X,
  ChevronLeft,
  RefreshCw,
  Sparkles,
  Eye,
  Heart,
  Trophy,
  Tv
} from 'lucide-react';

interface WatchCircleViewProps {
  currentUser: any;
  myDramas: Drama[];
  friends: FriendProfile[];
  nudges: CircleNudge[];
  isLoading: boolean;
  sharingEnabled: boolean;
  customDisplayName: string;
  customProfileImageBase64: string;
  customInviteCode?: string;
  topFourFavoriteIds?: number[];
  onTogglePinTopFour?: (dramaId: number) => void;
  onBack: () => void;
  onSignInClick: () => void;
  onRefresh: () => void;
  onToggleSharing: (enabled: boolean) => void;
  onJoinByCode: (code: string) => Promise<void>;
  onRemoveFriend: (friendUid: string) => Promise<void>;
  onSendNudge: (toUid: string, dramaId: number, dramaTitle: string, emoji: string, message: string) => Promise<void>;
  onDismissNudge: (nudgeId: string) => void;
  onOpenDrama: (id: number) => void;
  onQuickAddShow: (show: any) => void;
  onShowToast: (msg: string) => void;
}

export const WatchCircleView: React.FC<WatchCircleViewProps> = ({
  currentUser,
  myDramas,
  friends,
  nudges,
  isLoading,
  sharingEnabled,
  customDisplayName,
  customProfileImageBase64,
  customInviteCode,
  topFourFavoriteIds = [],
  onTogglePinTopFour,
  onBack,
  onSignInClick,
  onRefresh,
  onToggleSharing,
  onJoinByCode,
  onRemoveFriend,
  onSendNudge,
  onDismissNudge,
  onOpenDrama,
  onQuickAddShow,
  onShowToast
}) => {
  const [showJoinSheet, setShowJoinSheet] = useState(false);
  const [selectedFriendForDetail, setSelectedFriendForDetail] = useState<FriendProfile | null>(null);
  const [activeNudgeTarget, setActiveNudgeTarget] = useState<{ friend: FriendProfile; show: any } | null>(null);
  const [friendToRemove, setFriendToRemove] = useState<FriendProfile | null>(null);
  const [showAddFavoriteModal, setShowAddFavoriteModal] = useState(false);
  const [favSearchQuery, setFavSearchQuery] = useState('');
  const [rawCode, setRawCode] = useState('');
  const [isJoining, setIsJoining] = useState(false);

  const joinSheetRef = useRef<HTMLDivElement | null>(null);
  const friendSheetRef = useRef<HTMLDivElement | null>(null);
  const removeSheetRef = useRef<HTMLDivElement | null>(null);
  const nudgeSheetRef = useRef<HTMLDivElement | null>(null);
  const addFavSheetRef = useRef<HTMLDivElement | null>(null);

  useDialogFocusTrap(showJoinSheet, joinSheetRef, () => setShowJoinSheet(false));
  useDialogFocusTrap(Boolean(selectedFriendForDetail && !friendToRemove && !activeNudgeTarget), friendSheetRef, () =>
    setSelectedFriendForDetail(null)
  );
  useDialogFocusTrap(Boolean(friendToRemove), removeSheetRef, () => setFriendToRemove(null));
  useDialogFocusTrap(Boolean(activeNudgeTarget), nudgeSheetRef, () => setActiveNudgeTarget(null));
  useDialogFocusTrap(showAddFavoriteModal, addFavSheetRef, () => setShowAddFavoriteModal(false));

  const topFourShows = React.useMemo(() => {
    return (topFourFavoriteIds || [])
      .map((id) => myDramas.find((d) => d.id === id && !d.isDeleted))
      .filter((d): d is Drama => Boolean(d))
      .slice(0, 4);
  }, [myDramas, topFourFavoriteIds]);

  const getSafePosterUrl = (path?: string) => {
    if (!path) return '/favicon.svg';
    if (path.startsWith('http')) return path;
    return `https://image.tmdb.org/t/p/w185${path}`;
  };

  const myInviteCode = currentUser
    ? customInviteCode && customInviteCode.trim().length === 6
      ? customInviteCode.trim()
      : generateInviteCode(currentUser.uid)
    : '';
  const coWatchPairs = React.useMemo(() => buildCoWatchPairs(myDramas, friends), [myDramas, friends]);
  const friendBlends = React.useMemo(() => {
    const map = new Map<string, TasteBlendResult>();
    for (const f of friends) {
      const allShows = (f.currentlyWatching || []).concat(f.recentlyCompleted || []);
      map.set(f.uid, computeBlend(myDramas, allShows));
    }
    return map;
  }, [myDramas, friends]);

  const copyCode = () => {
    if (!myInviteCode) return;
    navigator.clipboard.writeText(myInviteCode);
    onShowToast(`Circle Code ${myInviteCode} copied to clipboard!`);
  };

  const shareGroupLink = () => {
    if (!myInviteCode) return;
    const shareText = `Join my Watch Circle on Moglog to compare shows, see live episode progress, and share recommendations! Code: ${myInviteCode}\n${window.location.origin}/circle?code=${myInviteCode}`;
    if (navigator.share) {
      navigator.share({
        title: 'Moglog Watch Circle',
        text: shareText
      }).catch(() => {});
    } else {
      navigator.clipboard.writeText(shareText);
      onShowToast('Circle invite link copied to clipboard!');
    }
  };

  const handleJoin = async () => {
    if (rawCode.length !== 6 || isJoining) return;
    setIsJoining(true);
    try {
      await onJoinByCode(rawCode);
      setShowJoinSheet(false);
      setRawCode('');
      onShowToast('Connected to Watch Circle!');
    } catch (err: any) {
      onShowToast(err?.message || 'Failed to join circle');
    } finally {
      setIsJoining(false);
    }
  };

  return (
    <div className="ios-page settings-view" style={{ paddingBottom: '90px' }}>
      <header className="ios-header">
        <div className="ios-header-content">
          <div className="ios-header-top">
            <button className="ios-circle-btn ios-press" onClick={onBack} title="Back" aria-label="Back">
              <ChevronLeft size={22} />
            </button>
            <h1 className="ios-inline-title">Watch Circle</h1>
            <div style={{ display: 'flex', gap: '8px' }}>
              {currentUser && (
                <>
                  <button className="ios-circle-btn ios-press" onClick={onRefresh} title="Refresh Circle" aria-label="Refresh Circle">
                    <RefreshCw size={17} className={isLoading ? 'spin' : ''} />
                  </button>
                  <button
                    className="ios-circle-btn ios-press"
                    style={{ background: 'var(--accent)', color: 'var(--on-accent)' }}
                    onClick={() => setShowJoinSheet(true)}
                    title="Add Friend by Code"
                    aria-label="Add Friend by Code"
                  >
                    <Plus size={18} />
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </header>

      <main className="settings-container" style={{ padding: '16px' }}>
        {!currentUser ? (
          <div
            className="ios-card"
            style={{
              padding: '32px 20px',
              textAlign: 'center',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '16px'
            }}
          >
            <div
              style={{
                width: '68px',
                height: '68px',
                borderRadius: '50%',
                background: 'var(--accent-subtle)',
                color: 'var(--accent)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
            >
              <Users size={34} />
            </div>
            <h2 style={{ fontSize: '22px', fontWeight: 700 }}>Watch Circle & Taste Blend</h2>
            <p style={{ color: 'var(--label-secondary)', fontSize: '14px', lineHeight: 1.5, maxWidth: '420px' }}>
              Sign in with your Google Account to connect with friends, compare watching progress in live episode races, and see your Taste Blend compatibility.
            </p>
            <button
              className="ios-btn-primary ios-press"
              style={{ maxWidth: '320px', marginTop: '12px' }}
              onClick={onSignInClick}
            >
              Sign In with Google
            </button>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            {/* My Circle Pass Card */}
            <div
              className="ios-card"
              style={{
                padding: '20px',
                borderRadius: '22px',
                background: 'linear-gradient(145deg, var(--bg-secondary), var(--bg-tertiary))',
                border: '1px solid var(--separator)'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                  <div
                    style={{
                      width: '52px',
                      height: '52px',
                      borderRadius: '50%',
                      overflow: 'hidden',
                      border: '2px solid var(--accent)',
                      background: 'var(--bg-tertiary)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}
                  >
                    {customProfileImageBase64 ? (
                      <img
                        src={`data:image/jpeg;base64,${customProfileImageBase64}`}
                        alt="Profile"
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                      />
                    ) : currentUser.photoURL ? (
                      <img
                        src={currentUser.photoURL}
                        alt="Profile"
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                      />
                    ) : (
                      <Users size={26} color="var(--accent)" />
                    )}
                  </div>
                  <div>
                    <h2 style={{ fontSize: '18px', fontWeight: 700 }}>
                      {customDisplayName || currentUser.displayName || 'Moglog User'}
                    </h2>
                    <p style={{ fontSize: '13px', color: sharingEnabled ? 'var(--accent)' : 'var(--label-secondary)' }}>
                      {sharingEnabled ? `Sharing Active · ${friends.length} in Circle` : 'Activity Sharing Paused'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  className="ios-press"
                  onClick={copyCode}
                  aria-label={`Copy circle code ${myInviteCode}`}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    background: 'var(--accent-subtle)',
                    border: '1px solid var(--accent)',
                    borderRadius: '10px',
                    padding: '6px 12px',
                    cursor: 'pointer'
                  }}
                  title="Click to copy code"
                >
                  <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, letterSpacing: '0.12em', color: 'var(--accent)' }}>
                    {myInviteCode}
                  </span>
                  <Copy size={13} color="var(--accent)" aria-hidden="true" />
                </button>
              </div>

              {/* Action Buttons Row */}
              <div style={{ display: 'flex', gap: '10px', marginTop: '16px' }}>
                <button
                  className="ios-press"
                  onClick={shareGroupLink}
                  style={{
                    flex: 1,
                    height: '42px',
                    borderRadius: '12px',
                    background: 'var(--accent)',
                    color: 'var(--on-accent)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                    fontSize: '13px',
                    fontWeight: 600,
                    padding: '0 8px',
                    whiteSpace: 'nowrap'
                  }}
                >
                  <Share2 size={15} />
                  <span>Share Group Link</span>
                </button>

                <button
                  className="ios-press"
                  onClick={() => setShowJoinSheet(true)}
                  style={{
                    flex: 1,
                    height: '42px',
                    borderRadius: '12px',
                    background: 'var(--bg-tertiary)',
                    color: 'var(--label-primary)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                    fontSize: '13px',
                    fontWeight: 600,
                    padding: '0 8px',
                    whiteSpace: 'nowrap'
                  }}
                >
                  <Plus size={15} />
                  <span>Enter Friend Code</span>
                </button>
              </div>

              {/* My Top 4 All-Time Favorites */}
              <div style={{ borderTop: '0.5px solid var(--separator)', marginTop: '16px', paddingTop: '14px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
                  <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--star-gold)', letterSpacing: '0.8px' }}>
                    MY TOP 4 ALL-TIME FAVORITES
                  </span>
                  {topFourShows.length < 4 && (
                    <span style={{ fontSize: '11px', color: 'var(--label-secondary)' }}>
                      Tap + to add
                    </span>
                  )}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '10px' }}>
                  {topFourShows.map((show) => (
                    <div
                      key={`top4_${show.id}`}
                      style={{
                        position: 'relative',
                        aspectRatio: '2/3',
                        borderRadius: '10px',
                        overflow: 'hidden',
                        background: 'var(--bg-tertiary)'
                      }}
                    >
                      <button
                        type="button"
                        className="ios-press"
                        onClick={() => onOpenDrama(show.id)}
                        aria-label={`Open ${show.title}`}
                        title={show.title}
                        style={{ width: '100%', height: '100%', display: 'block', padding: 0 }}
                      >
                        <img
                          src={getSafePosterUrl(show.posterPath)}
                          alt={show.title}
                          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        />
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove ${show.title} from Top 4`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onTogglePinTopFour?.(show.id);
                          onShowToast(`Unpinned "${show.title}" from Top 4`);
                        }}
                        title="Remove from Top 4"
                        style={{
                          position: 'absolute',
                          top: '4px',
                          right: '4px',
                          width: '22px',
                          height: '22px',
                          borderRadius: '50%',
                          background: 'rgba(11,10,9,0.78)',
                          color: '#f4eee4',
                          border: '1px solid rgba(244,238,228,0.2)',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center'
                        }}
                      >
                        <X size={12} aria-hidden="true" />
                      </button>
                    </div>
                  ))}

                  {Array.from({ length: Math.max(0, 4 - topFourShows.length) }).map((_, idx) => (
                    <button
                      key={`top4_empty_${idx}`}
                      type="button"
                      className="ios-press"
                      aria-label="Pin a favorite show to Top 4"
                      onClick={() => setShowAddFavoriteModal(true)}
                      style={{
                        aspectRatio: '2/3',
                        borderRadius: '10px',
                        border: '1px dashed var(--accent)',
                        background: 'var(--accent-subtle)',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '4px',
                        cursor: 'pointer',
                        color: 'var(--accent)'
                      }}
                      title="Add a favorite show"
                    >
                      <Plus size={20} aria-hidden="true" />
                      <span style={{ fontSize: '11px', fontWeight: 600 }}>Add</span>
                    </button>
                  ))}
                </div>
              </div>

              <div style={{ borderTop: '1px solid var(--separator)', marginTop: '16px', paddingTop: '14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                <div>
                  <div style={{ fontSize: '15px', fontWeight: 600 }}>Share My Watch Activity</div>
                  <div style={{ fontSize: '12px', color: 'var(--label-secondary)' }}>
                    Friends see your Watching &amp; Completed shows (never private notes)
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-label="Share my watch activity"
                  aria-checked={sharingEnabled}
                  className={`ios-switch ${sharingEnabled ? 'on' : ''}`}
                  onClick={() => onToggleSharing(!sharingEnabled)}
                >
                  <span className="ios-switch-thumb" />
                </button>
              </div>
            </div>

            {/* Incoming Nudges */}
            {nudges.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--label-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                  Incoming Reactions ({nudges.length})
                </div>
                {nudges.map((nudge) => (
                  <div
                    key={nudge.id}
                    className="ios-card"
                    style={{
                      padding: '12px 14px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      borderRadius: '14px',
                      background: 'var(--bg-secondary)'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <div
                        style={{
                          width: 36,
                          height: 36,
                          borderRadius: '50%',
                          background: 'var(--accent-subtle)',
                          color: 'var(--accent)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0
                        }}
                      >
                        <Zap size={18} />
                      </div>
                      <div>
                        <div style={{ fontSize: '14px', fontWeight: 600 }}>
                          {nudge.fromName} reacted on <i>{nudge.dramaTitle}</i>
                        </div>
                        <div style={{ fontSize: '12px', color: 'var(--label-secondary)' }}>
                          "{nudge.message}"
                        </div>
                      </div>
                    </div>
                    <button
                      className="ios-circle-btn ios-press"
                      style={{ width: '28px', height: '28px' }}
                      onClick={() => onDismissNudge(nudge.id)}
                      aria-label="Dismiss nudge"
                    >
                      <X size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Co-Watching Episode Races */}
            {coWatchPairs.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 700, color: 'var(--label-secondary)', textTransform: 'uppercase' }}>
                  <Zap size={14} color="var(--accent)" />
                  <span>Watching Together · Episode Race</span>
                </div>
                <div className="ios-card" style={{ padding: '14px', borderRadius: '18px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  {coWatchPairs.slice(0, 4).map((pair, idx) => {
                    const total = Math.max(pair.totalEpisodes, pair.myEpisodes, pair.friendEpisodes, 1);
                    const myPct = Math.min(100, Math.max(5, (pair.myEpisodes / total) * 100));
                    const friendPct = Math.min(100, Math.max(5, (pair.friendEpisodes / total) * 100));
                    const statusText =
                      pair.episodeDelta > 0
                        ? `You're ${pair.episodeDelta} ep${pair.episodeDelta > 1 ? 's' : ''} ahead!`
                        : pair.episodeDelta < 0
                        ? `${pair.friendName} is ${-pair.episodeDelta} ep ahead!`
                        : `Tied on Ep ${pair.myEpisodes}!`;

                    return (
                      <button
                        key={`${pair.dramaId}_${pair.friendUid}`}
                        type="button"
                        className="ios-press"
                        style={{
                          borderTop: idx > 0 ? '1px solid var(--separator)' : 'none',
                          paddingTop: idx > 0 ? '12px' : 0,
                          cursor: 'pointer',
                          width: '100%',
                          textAlign: 'left'
                        }}
                        onClick={() => onOpenDrama(pair.dramaId)}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                          <span style={{ fontWeight: 600, fontSize: '14px' }}>{pair.title}</span>
                          <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--accent)' }}>{statusText}</span>
                        </div>
                        {/* You Bar */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                          <span style={{ width: '45px', fontSize: '11px', color: 'var(--label-secondary)' }}>You</span>
                          <div className="ticks" style={{ flex: 1 }}>
                            <i style={{ width: `${myPct}%` }} />
                          </div>
                          <span style={{ width: '66px', textAlign: 'right', fontFamily: 'var(--font-mono)', fontSize: '11px' }}>EP {pair.myEpisodes}/{pair.totalEpisodes || '?'}</span>
                        </div>
                        {/* Friend Bar */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span style={{ width: '45px', fontSize: '11px', color: 'var(--label-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {pair.friendName}
                          </span>
                          <div className="ticks" style={{ flex: 1 }}>
                            <i style={{ width: `${friendPct}%` }} />
                          </div>
                          <span style={{ width: '66px', textAlign: 'right', fontFamily: 'var(--font-mono)', fontSize: '11px' }}>EP {pair.friendEpisodes}/{pair.totalEpisodes || '?'}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Circle Members & Activity */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--label-secondary)', textTransform: 'uppercase' }}>
                Circle Members ({friends.length})
              </div>

              {friends.length === 0 ? (
                <div className="ios-card" style={{ padding: '28px 16px', textAlign: 'center', borderRadius: '18px' }}>
                  <Users size={32} color="var(--label-tertiary)" style={{ margin: '0 auto 8px' }} />
                  <div style={{ fontWeight: 600, fontSize: '15px' }}>Your Watch Circle is Empty</div>
                  <p style={{ fontSize: '13px', color: 'var(--label-secondary)', marginTop: '4px' }}>
                    Share your code <b>{myInviteCode}</b> with a friend or enter theirs to start co-watching!
                  </p>
                </div>
              ) : (
                friends.map((friend) => {
                  const blend = friendBlends.get(friend.uid) || {
                    compatibilityPercent: 65,
                    badgeTitle: 'Watch Buddies',
                    sharedShows: [],
                    sharedGenres: []
                  };

                  return (
                    <div
                      key={friend.uid}
                      className="ios-card"
                      style={{
                        padding: '16px',
                        borderRadius: '18px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '12px'
                      }}
                    >
                      <button
                        type="button"
                        className="ios-press"
                        style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer', width: '100%', textAlign: 'left' }}
                        onClick={() => setSelectedFriendForDetail(friend)}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                          <div
                            style={{
                              width: '44px',
                              height: '44px',
                              borderRadius: '50%',
                              overflow: 'hidden',
                              background: 'var(--bg-tertiary)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center'
                            }}
                          >
                            {friend.photoBase64 ? (
                              <img src={`data:image/jpeg;base64,${friend.photoBase64}`} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                            ) : friend.photoUrl ? (
                              <img src={friend.photoUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                            ) : (
                              <Users size={20} color="var(--label-secondary)" />
                            )}
                          </div>
                          <div>
                            <div style={{ fontWeight: 700, fontSize: '15px' }}>{friend.displayName}</div>
                            <div style={{ fontSize: '12px', color: 'var(--label-secondary)' }}>
                              {friend.totalWatched} completed · {friend.totalEpisodes} eps logged
                            </div>
                          </div>
                        </div>

                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '4px',
                            background: 'var(--accent-subtle)',
                            color: 'var(--accent)',
                            padding: '4px 10px',
                            borderRadius: '12px',
                            fontSize: '12px',
                            fontWeight: 700
                          }}
                        >
                          <Sparkles size={12} aria-hidden="true" />
                          <span>{blend.compatibilityPercent}% Match</span>
                        </div>
                      </button>

                      {/* Currently Watching Rail */}
                      {friend.currentlyWatching && friend.currentlyWatching.length > 0 && (
                        <div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: 'var(--label-secondary)', fontWeight: 600, textTransform: 'uppercase', marginBottom: '8px' }}>
                            <span>Currently Watching</span>
                            <button
                              type="button"
                              className="ios-press"
                              style={{ color: 'var(--accent)', cursor: 'pointer', fontSize: 11, fontWeight: 600 }}
                              onClick={() => setSelectedFriendForDetail(friend)}
                            >
                              View Blend →
                            </button>
                          </div>
                          <div className="horizontal-rail">
                            {friend.currentlyWatching.map((show) => (
                              <button
                                key={show.id}
                                type="button"
                                className="ios-press"
                                style={{ width: '100px', flexShrink: 0, cursor: 'pointer', position: 'relative', textAlign: 'left' }}
                                onClick={() => onOpenDrama(show.id)}
                              >
                                <div style={{ width: '100px', height: '145px', borderRadius: '10px', overflow: 'hidden', background: 'var(--bg-tertiary)', position: 'relative' }}>
                                  {show.posterPath && (
                                    <img
                                      src={`https://image.tmdb.org/t/p/w185${show.posterPath}`}
                                      alt={show.title}
                                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                    />
                                  )}
                                  <div
                                    style={{
                                      position: 'absolute',
                                      bottom: 0,
                                      left: 0,
                                      right: 0,
                                      background: 'linear-gradient(transparent, rgba(0,0,0,0.85))',
                                      padding: '4px 6px',
                                      fontFamily: 'var(--font-mono)',
                                      fontSize: '10px',
                                      fontWeight: 600,
                                      color: '#fff'
                                    }}
                                  >
                                    EP {show.episodesWatched}{show.totalEpisodes ? `/${show.totalEpisodes}` : ''}
                                  </div>
                                </div>
                                <div style={{ fontSize: '11px', fontWeight: 600, marginTop: '4px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                  {show.title}
                                </div>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </main>

      {/* Join Sheet */}
      {showJoinSheet && (
        <div className="ios-modal-backdrop" onClick={() => setShowJoinSheet(false)}>
          <div ref={joinSheetRef} className="ios-sheet" role="dialog" aria-modal="true" aria-label="Join a Watch Circle" onClick={(e) => e.stopPropagation()}>
            <div className="ios-sheet-handle" />
            <h3 style={{ fontSize: '18px', fontWeight: 700, marginBottom: '6px' }}>Join a Watch Circle</h3>
            <p style={{ fontSize: '13px', color: 'var(--label-secondary)', marginBottom: '16px' }}>
              Enter your friend's 6-character Circle Code to link your libraries and co-watch.
            </p>
            <div style={{ display: 'flex', gap: '8px', marginBottom: '16px' }}>
              <input
                type="text"
                placeholder="E.G. K7X9M2"
                maxLength={6}
                value={rawCode}
                onChange={(e) => setRawCode(normalizeInviteCode(e.target.value))}
                style={{
                  flex: 1,
                  height: '46px',
                  borderRadius: '12px',
                  background: 'var(--bg-tertiary)',
                  padding: '0 14px',
                  fontFamily: 'monospace',
                  fontSize: '18px',
                  fontWeight: 700,
                  letterSpacing: '2px',
                  textTransform: 'uppercase'
                }}
              />
              <button
                className="ios-press"
                onClick={async () => {
                  try {
                    const text = await navigator.clipboard.readText();
                    const extracted = extractInviteCodeFromText(text);
                    if (extracted) setRawCode(extracted);
                  } catch {}
                }}
                style={{
                  padding: '0 14px',
                  borderRadius: '12px',
                  background: 'var(--bg-tertiary)',
                  fontWeight: 600,
                  fontSize: '13px',
                  color: 'var(--accent)'
                }}
              >
                Paste
              </button>
            </div>
            <button
              className="ios-btn-primary ios-press"
              disabled={rawCode.length !== 6 || isJoining}
              onClick={handleJoin}
            >
              {isJoining ? 'Connecting…' : 'Connect Watch Circle'}
            </button>
          </div>
        </div>
      )}

      {/* Friend Detail & Taste Blend Sheet */}
      {selectedFriendForDetail && (
        <div className="ios-modal-backdrop" onClick={() => setSelectedFriendForDetail(null)}>
          <div ref={friendSheetRef} className="ios-sheet" role="dialog" aria-modal="true" aria-label="Friend Watch Circle details" onClick={(e) => e.stopPropagation()} style={{ maxHeight: '85vh' }}>
            <div className="ios-sheet-handle" />
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
              <div>
                <h3 style={{ fontSize: '20px', fontWeight: 700 }}>{selectedFriendForDetail.displayName}</h3>
                <div style={{ fontSize: '13px', color: 'var(--accent)', fontWeight: 600 }}>
                  {friendBlends.get(selectedFriendForDetail.uid)?.badgeTitle || 'Watch Buddies'} · {friendBlends.get(selectedFriendForDetail.uid)?.compatibilityPercent}% Compatibility
                </div>
              </div>
              <button
                className="ios-circle-btn ios-press"
                onClick={() => setSelectedFriendForDetail(null)}
                aria-label="Close friend details"
              >
                <X size={16} />
              </button>
            </div>

            {/* List shows */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '50vh', overflowY: 'auto' }}>
              {(selectedFriendForDetail.currentlyWatching || []).length === 0 ? (
                <div style={{ padding: '24px', textAlign: 'center', color: 'var(--label-secondary)', fontSize: '13px' }}>
                  No active shows shared currently.
                </div>
              ) : (
                (selectedFriendForDetail.currentlyWatching || []).map((show) => (
                  <div
                    key={show.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '8px 12px',
                      borderRadius: '12px',
                      background: 'var(--bg-tertiary)'
                    }}
                  >
                    <button
                      type="button"
                      className="ios-press"
                      style={{ flex: 1, cursor: 'pointer', textAlign: 'left' }}
                      onClick={() => {
                        setSelectedFriendForDetail(null);
                        onOpenDrama(show.id);
                      }}
                    >
                      <div style={{ fontWeight: 600, fontSize: '14px' }}>{show.title}</div>
                      <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--label-secondary)' }}>
                        EP {show.episodesWatched}/{show.totalEpisodes || '?'} · {(show.rating || 0).toFixed(1)}
                      </div>
                    </button>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <button
                        type="button"
                        className="ios-press"
                        aria-label={`Send nudge on ${show.title}`}
                        onClick={() => setActiveNudgeTarget({ friend: selectedFriendForDetail, show })}
                        style={{ width: 34, height: 34, borderRadius: '50%', background: 'var(--bg-secondary)', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
                        title="Send Nudge"
                      >
                        <Flame size={16} color="var(--status-watching)" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="ios-press"
                        aria-label={`Add ${show.title} to Planned`}
                        onClick={() => onQuickAddShow(show)}
                        style={{ width: 34, height: 34, borderRadius: '50%', background: 'var(--bg-secondary)', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
                        title="Add to Planned"
                      >
                        <Plus size={16} color="var(--accent)" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Destructive Remove Button */}
            <div style={{ marginTop: '20px', borderTop: '0.5px solid var(--separator)', paddingTop: '12px' }}>
              <button
                className="ios-press"
                style={{ color: 'var(--destructive)', fontSize: '14px', fontWeight: 600, width: '100%', textAlign: 'center', padding: '8px' }}
                onClick={() => setFriendToRemove(selectedFriendForDetail)}
              >
                Remove from Watch Circle
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Sheet for Removing Friend */}
      {friendToRemove && (
        <div className="ios-modal-backdrop" onClick={() => setFriendToRemove(null)}>
          <div ref={removeSheetRef} className="ios-sheet" role="dialog" aria-modal="true" aria-label="Remove friend confirmation" onClick={(e) => e.stopPropagation()}>
            <div className="ios-sheet-handle" />
            <h3 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--destructive)', marginBottom: '8px' }}>
              Remove {friendToRemove.displayName}?
            </h3>
            <p style={{ fontSize: '13px', color: 'var(--label-secondary)', marginBottom: '18px' }}>
              They will be removed from your Watch Circle. Neither of you will see each other's watching progress or episode activity.
            </p>
            <button
              className="ios-btn-primary ios-press"
              style={{ background: 'var(--destructive)', color: '#fff', marginBottom: '8px' }}
              onClick={async () => {
                const name = friendToRemove.displayName;
                const uid = friendToRemove.uid;
                setFriendToRemove(null);
                setSelectedFriendForDetail(null);
                await onRemoveFriend(uid);
                onShowToast(`Removed ${name} from Watch Circle`);
              }}
            >
              Remove from Circle
            </button>
            <button
              className="ios-btn-secondary ios-press"
              onClick={() => setFriendToRemove(null)}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Nudge Reaction Picker Sheet */}
      {activeNudgeTarget && (
        <div className="ios-modal-backdrop" onClick={() => setActiveNudgeTarget(null)}>
          <div ref={nudgeSheetRef} className="ios-sheet" role="dialog" aria-modal="true" aria-label="Send nudge reaction" onClick={(e) => e.stopPropagation()}>
            <div className="ios-sheet-handle" />
            <h3 style={{ fontSize: '17px', fontWeight: 700, marginBottom: '4px' }}>
              Nudge {activeNudgeTarget.friend.displayName}
            </h3>
            <p style={{ fontSize: '12px', color: 'var(--label-secondary)', marginBottom: '14px' }}>
              Send a reaction on <i>{activeNudgeTarget.show.title}</i>
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '10px' }}>
              {[
                { id: 'fire', icon: Flame, color: '#F97316', label: 'Fire', msg: 'Fire episode!' },
                { id: 'watch', icon: Eye, color: '#3B82F6', label: 'Wait Up', msg: 'Wait for me!' },
                { id: 'catchup', icon: Zap, color: '#EAB308', label: 'Catch Up', msg: 'Catch up!' },
                { id: 'masterpiece', icon: Trophy, color: '#F59E0B', label: 'Masterpiece', msg: 'Masterpiece!' },
                { id: 'emotional', icon: Heart, color: '#EC4899', label: 'Emotional', msg: 'Emotional damage!' },
                { id: 'bingeing', icon: Tv, color: '#10B981', label: 'Bingeing', msg: 'Bingeing tonight!' }
              ].map((preset) => {
                const IconComponent = preset.icon;
                return (
                  <button
                    key={preset.id}
                    className="ios-card ios-press"
                    onClick={async () => {
                      const target = activeNudgeTarget;
                      setActiveNudgeTarget(null);
                      await onSendNudge(
                        target.friend.uid,
                        target.show.id,
                        target.show.title,
                        preset.label,
                        preset.msg
                      );
                      onShowToast(`Sent "${preset.msg}" to ${target.friend.displayName}`);
                    }}
                    style={{
                      padding: '14px 8px',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: '6px',
                      borderRadius: '14px',
                      background: 'var(--bg-tertiary)',
                      border: '1px solid var(--separator)'
                    }}
                  >
                    <div
                      style={{
                        width: 38,
                        height: 38,
                        borderRadius: '50%',
                        background: 'var(--bg-secondary)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: preset.color
                      }}
                    >
                      <IconComponent size={20} />
                    </div>
                    <span style={{ fontSize: '11px', fontWeight: 600 }}>{preset.msg}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Pick Favorite Show to Pin to Top 4 */}
      {showAddFavoriteModal && (
        <div className="ios-modal-backdrop" onClick={() => setShowAddFavoriteModal(false)}>
          <div ref={addFavSheetRef} className="ios-sheet" role="dialog" aria-modal="true" aria-label="Add to Top 4 Favorites" onClick={(e) => e.stopPropagation()} style={{ maxHeight: '80vh' }}>
            <div className="ios-sheet-handle" />
            <h3 style={{ fontSize: '18px', fontWeight: 700, marginBottom: '6px' }}>
              Add to Top 4 Favorites
            </h3>
            <p style={{ fontSize: '13px', color: 'var(--label-secondary)', marginBottom: '14px' }}>
              Select any drama from your library to pin to your Watch Circle Pass.
            </p>

            <div style={{ position: 'relative', marginBottom: '12px' }}>
              <input
                type="text"
                placeholder="Search your library…"
                value={favSearchQuery}
                onChange={(e) => setFavSearchQuery(e.target.value)}
                style={{
                  width: '100%',
                  height: '42px',
                  borderRadius: '12px',
                  background: 'var(--bg-tertiary)',
                  padding: '0 14px',
                  fontSize: '14px'
                }}
                autoFocus
              />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '42vh', overflowY: 'auto' }}>
              {myDramas
                .filter((d) => !d.isDeleted && !(topFourFavoriteIds || []).includes(d.id))
                .filter((d) => !favSearchQuery || d.title.toLowerCase().includes(favSearchQuery.toLowerCase()))
                .map((drama) => (
                  <button
                    key={drama.id}
                    type="button"
                    className="ios-press"
                    onClick={() => {
                      onTogglePinTopFour?.(drama.id);
                      onShowToast(`Pinned "${drama.title}" to Top 4`);
                      if ((topFourFavoriteIds || []).length >= 3) {
                        setShowAddFavoriteModal(false);
                      }
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '12px',
                      padding: '10px 12px',
                      borderRadius: '12px',
                      background: 'var(--bg-tertiary)',
                      cursor: 'pointer',
                      width: '100%',
                      textAlign: 'left'
                    }}
                  >
                    <div style={{ width: 36, height: 50, borderRadius: 6, overflow: 'hidden', background: 'var(--bg-secondary)', flexShrink: 0 }}>
                      <img
                        src={getSafePosterUrl(drama.posterPath)}
                        alt={drama.title}
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                      />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: '14px', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {drama.title}
                      </div>
                      <div style={{ fontSize: '12px', color: 'var(--label-secondary)' }}>
                        {drama.status} · Ep {drama.episodesWatched}{drama.totalEpisodes ? `/${drama.totalEpisodes}` : ''}
                      </div>
                    </div>
                    <span
                      style={{
                        padding: '4px 10px',
                        borderRadius: 999,
                        background: 'var(--accent-subtle)',
                        color: 'var(--accent)',
                        fontSize: 12,
                        fontWeight: 700
                      }}
                    >
                      + Pin
                    </span>
                  </button>
                ))}
            </div>

            <button
              className="ios-btn-secondary ios-press"
              style={{ marginTop: '14px' }}
              onClick={() => {
                setShowAddFavoriteModal(false);
                setFavSearchQuery('');
              }}
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

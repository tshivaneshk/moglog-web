import React from 'react';
import { AppSettings, Drama } from '../types/models';
import { User } from 'firebase/auth';
import { normalizeProfileImageSrc, requestNotificationPermission } from '../services/notificationsAndProfile';
import {
  Bell,
  Camera,
  ChevronRight,
  ExternalLink,
  Lock,
  Shield,
  Sparkles,
  SunMoon,
  User as UserIcon,
  Users
} from 'lucide-react';

interface SettingsViewProps {
  dramas: Drama[];
  settings: AppSettings;
  currentUser: User | null;
  circleFriendsCount?: number;
  onUpdateSettings: (partial: Partial<AppSettings>) => void;
  onSyncProfileOnly: (nextSettings: AppSettings) => void;
  onNavigateToAccount: () => void;
  onNavigateToWatchCircle: () => void;
  onNavigateToAppearance: () => void;
  onNavigateToAdvanced: () => void;
  onOpenPrivacy: () => void;
  onShowToast: (msg: string) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  currentUser,
  circleFriendsCount = 0,
  onUpdateSettings,
  onSyncProfileOnly,
  onNavigateToAccount,
  onNavigateToWatchCircle,
  onNavigateToAppearance,
  onNavigateToAdvanced,
  onOpenPrivacy,
  onShowToast
}) => {
  const effectiveDisplayName =
    settings.customDisplayName.trim() || currentUser?.displayName || 'Moglog User';
  const avatarSrc = settings.customProfileImageBase64
    ? normalizeProfileImageSrc(settings.customProfileImageBase64)
    : currentUser?.photoURL || '';

  const syncSubtitle = currentUser?.email
    ? currentUser.email
    : 'Sign in to Google account';

  return (
    <div className="ios-page settings-view" style={{ paddingBottom: '32px' }}>
      <div className="ios-nav-bar">
        <div className="settings-nav-inner" style={{ justifyContent: 'center' }}>
          <span style={{ fontSize: 17, fontWeight: 700 }}>Settings</span>
        </div>
      </div>

      <div className="settings-container">
        {/* Samsung One UI Top Profile Card (Hero Banner) */}
        <section className="ios-grouped-section">
          <div
            className="ios-grouped-card ios-press"
            onClick={onNavigateToAccount}
            style={{
              padding: '16px 18px',
              display: 'flex',
              alignItems: 'center',
              gap: 16,
              cursor: 'pointer'
            }}
          >
            <div style={{ position: 'relative', flexShrink: 0 }}>
              <div
                style={{
                  width: 58,
                  height: 58,
                  borderRadius: '50%',
                  overflow: 'hidden',
                  background: 'var(--bg-tertiary)',
                  border: '2px solid var(--accent)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
              >
                {avatarSrc ? (
                  <img
                    src={avatarSrc}
                    alt="Avatar"
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                ) : (
                  <UserIcon size={28} color="var(--accent)" />
                )}
              </div>
              <div
                style={{
                  position: 'absolute',
                  bottom: -2,
                  right: -2,
                  width: 22,
                  height: 22,
                  borderRadius: '50%',
                  background: 'var(--accent)',
                  color: 'var(--on-accent)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  border: '2px solid var(--bg-secondary)',
                  boxShadow: '0 2px 4px rgba(0,0,0,0.3)'
                }}
              >
                <Camera size={11} />
              </div>
            </div>

            <div style={{ flex: 1, minWidth: 0 }}>
              <div
                style={{
                  fontSize: 18,
                  fontWeight: 700,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis'
                }}
              >
                {effectiveDisplayName}
              </div>
              <div
                style={{
                  fontSize: 13,
                  color: 'var(--label-secondary)',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  marginTop: 2
                }}
              >
                {syncSubtitle}
              </div>
            </div>

            <ChevronRight size={20} color="var(--label-tertiary)" style={{ flexShrink: 0 }} />
          </div>
        </section>

        {/* 1. Connected Services (Watch Circle & Friends) */}
        <section className="ios-grouped-section">
          <div className="ios-grouped-header">Connected Services</div>
          <div className="ios-grouped-card">
            <button
              className="ios-grouped-row ios-press"
              onClick={onNavigateToWatchCircle}
              style={{ cursor: 'pointer' }}
            >
              <div className="ios-row-icon" style={{ background: 'var(--accent)' }}>
                <Users size={17} />
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 15, fontWeight: 500 }}>Watch Circle & Friends</div>
                <div style={{ fontSize: 12, color: 'var(--label-secondary)' }}>
                  {currentUser
                    ? `${circleFriendsCount} friend${circleFriendsCount === 1 ? '' : 's'} connected`
                    : 'Requires Google Sign-In'}
                </div>
              </div>
              <ChevronRight size={16} color="var(--label-tertiary)" />
            </button>

            {currentUser && (
              <div className="ios-grouped-row">
                <div className="ios-row-icon" style={{ background: 'var(--status-planned)' }}>
                  <Sparkles size={17} />
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 15, fontWeight: 500 }}>Share My Watch Activity</div>
                  <div style={{ fontSize: 12, color: 'var(--label-secondary)' }}>
                    Allow Circle friends to view your Watching & Completed shows
                  </div>
                </div>
                <div
                  className={`ios-switch ${settings.watchCircleSharingEnabled ? 'checked' : ''}`}
                  onClick={() => {
                    const next = !settings.watchCircleSharingEnabled;
                    const nextSettings = { ...settings, watchCircleSharingEnabled: next };
                    onUpdateSettings({ watchCircleSharingEnabled: next });
                    onSyncProfileOnly(nextSettings);
                    onShowToast(
                      next ? 'Activity sharing enabled' : 'Activity sharing paused'
                    );
                  }}
                >
                  <div className="ios-switch-thumb" />
                </div>
              </div>
            )}
          </div>
        </section>

        {/* 2. Preferences (Appearance & Advanced) */}
        <section className="ios-grouped-section">
          <div className="ios-grouped-header">Preferences</div>
          <div className="ios-grouped-card">
            <button
              className="ios-grouped-row ios-press"
              onClick={onNavigateToAppearance}
              style={{ cursor: 'pointer' }}
            >
              <div className="ios-row-icon" style={{ background: 'var(--accent)' }}>
                <SunMoon size={17} />
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 15, fontWeight: 500 }}>Appearance</div>
                <div style={{ fontSize: 12, color: 'var(--label-secondary)' }}>
                  Theme, poster accent glow & grid density
                </div>
              </div>
              <ChevronRight size={16} color="var(--label-tertiary)" />
            </button>

            <button
              className="ios-grouped-row ios-press"
              onClick={onNavigateToAdvanced}
              style={{ cursor: 'pointer' }}
            >
              <div className="ios-row-icon" style={{ background: 'var(--status-planned)' }}>
                <Lock size={17} />
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 15, fontWeight: 500 }}>Advanced & Storage</div>
                <div style={{ fontSize: 12, color: 'var(--label-secondary)' }}>
                  Export/import, recycle bin, metadata cache & TMDB API
                </div>
              </div>
              <ChevronRight size={16} color="var(--label-tertiary)" />
            </button>
          </div>
        </section>

        {/* 3. Notifications */}
        <section className="ios-grouped-section">
          <div className="ios-grouped-header">Notifications</div>
          <div className="ios-grouped-card">
            <div className="ios-grouped-row">
              <div className="ios-row-icon" style={{ background: 'var(--status-planned)' }}>
                <Bell size={17} />
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 15, fontWeight: 500 }}>Episode Air-Date Reminders</div>
                <div style={{ fontSize: 12, color: 'var(--label-secondary)' }}>
                  Notify when a Watching show airs a new episode
                </div>
              </div>
              <div
                className={`ios-switch ${settings.episodeRemindersEnabled ? 'checked' : ''}`}
                onClick={async () => {
                  const next = !settings.episodeRemindersEnabled;
                  if (next) {
                    const granted = await requestNotificationPermission();
                    if (granted) {
                      onUpdateSettings({ episodeRemindersEnabled: true });
                      onShowToast('Episode Air-Date Reminders enabled');
                    } else {
                      onUpdateSettings({ episodeRemindersEnabled: false });
                      onShowToast('Browser notification permission is required');
                    }
                  } else {
                    onUpdateSettings({ episodeRemindersEnabled: false });
                  }
                }}
              >
                <div className="ios-switch-thumb" />
              </div>
            </div>
          </div>
          <div className="ios-grouped-footer">
            Moglog checks airing schedules in the background and alerts you when a new episode is released.
          </div>
        </section>

        {/* 4. About & Legal */}
        <section className="ios-grouped-section">
          <div className="ios-grouped-header">About</div>
          <div className="ios-grouped-card">
            <button
              className="ios-grouped-row ios-press"
              onClick={onOpenPrivacy}
              style={{ cursor: 'pointer' }}
            >
              <div className="ios-row-icon" style={{ background: 'var(--accent)' }}>
                <Shield size={17} />
              </div>
              <div style={{ flex: 1, fontSize: 15 }}>Privacy & Security Architecture</div>
              <ChevronRight size={16} color="var(--label-tertiary)" />
            </button>

            <a
              href="https://www.themoviedb.org/terms-of-use"
              target="_blank"
              rel="noopener noreferrer"
              className="ios-grouped-row ios-press"
              style={{ textDecoration: 'none', color: 'inherit' }}
            >
              <div className="ios-row-icon" style={{ background: 'var(--status-planned)' }}>
                <ExternalLink size={17} />
              </div>
              <div style={{ flex: 1, fontSize: 15 }}>TMDB Terms of Use</div>
              <ChevronRight size={16} color="var(--label-tertiary)" />
            </a>

            <a
              href="https://moglog-instructions.vercel.app/obtain-api-key"
              target="_blank"
              rel="noopener noreferrer"
              className="ios-grouped-row ios-press"
              style={{ textDecoration: 'none', color: 'inherit' }}
            >
              <div className="ios-row-icon" style={{ background: 'var(--accent)' }}>
                <ExternalLink size={17} />
              </div>
              <div style={{ flex: 1, fontSize: 15 }}>Setup Instructions</div>
              <ChevronRight size={16} color="var(--label-tertiary)" />
            </a>

            <div className="ios-grouped-row">
              <div style={{ flex: 1, fontSize: 15 }}>Version</div>
              <div style={{ fontSize: 14, color: 'var(--label-secondary)' }}>
                3.0.0
              </div>
            </div>
          </div>
          <div className="ios-grouped-footer">
            This product uses the TMDB API but is not endorsed or certified by TMDB.
          </div>
        </section>
      </div>
    </div>
  );
};

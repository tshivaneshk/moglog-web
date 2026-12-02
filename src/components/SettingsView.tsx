import React from 'react';
import { AppSettings, Drama } from '../types/models';
import { User } from 'firebase/auth';
import {
  normalizeProfileImageSrc,
  requestNotificationPermission
} from '../services/notificationsAndProfile';
import {
  Bell,
  Camera,
  ChevronRight,
  Database,
  Download,
  ExternalLink,
  Info,
  Puzzle,
  Shield,
  Share2,
  SunMoon,
  User as UserIcon,
  Users
} from 'lucide-react';

interface SettingsViewProps {
  dramas: Drama[];
  settings: AppSettings;
  currentUser: User | null;
  circleFriendsCount?: number;
  vaultMode?: 'device' | 'passcode';
  extensionVersion?: string | null;
  onUpdateSettings: (partial: Partial<AppSettings>) => void;
  onSyncProfileOnly: (nextSettings: AppSettings) => void;
  onNavigateToAccount: () => void;
  onNavigateToWatchCircle: () => void;
  onNavigateToAppearance: () => void;
  onNavigateToAdvanced: () => void;
  onNavigateToSecurity?: () => void;
  onOpenPrivacy: () => void;
  onOpenAbout: () => void;
  onShowToast: (msg: string) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  currentUser,
  circleFriendsCount = 0,
  vaultMode = 'device',
  extensionVersion = null,
  onUpdateSettings,
  onSyncProfileOnly,
  onNavigateToAccount,
  onNavigateToWatchCircle,
  onNavigateToAppearance,
  onNavigateToAdvanced,
  onNavigateToSecurity,
  onOpenPrivacy,
  onOpenAbout,
  onShowToast
}) => {
  const effectiveDisplayName =
    settings.customDisplayName.trim() || currentUser?.displayName || 'Screening Guest';
  const avatarSrc = settings.customProfileImageBase64
    ? normalizeProfileImageSrc(settings.customProfileImageBase64)
    : currentUser?.photoURL || '';

  const syncSubtitle = currentUser?.email
    ? currentUser.email
    : 'Local archive · Sign in with Google to sync';

  return (
    <div className="ios-page settings-view">
      <header className="ios-header">
        <div className="ios-header-content">
          <div className="ios-header-top">
            <div className="header-eyebrow">PREFERENCES &amp; VAULT</div>
          </div>
          <h1 className="ios-large-title">Settings</h1>
        </div>
      </header>

      <div className="settings-container">
        {/* Top Profile Hero Card with Amber Ring */}
        <section className="ios-grouped-section">
          <button
            type="button"
            className="ios-grouped-card ios-press"
            onClick={onNavigateToAccount}
            style={{
              padding: '18px 20px',
              display: 'flex',
              alignItems: 'center',
              gap: 16,
              width: '100%',
              textAlign: 'left'
            }}
          >
            <div style={{ position: 'relative', flexShrink: 0 }}>
              <div
                style={{
                  width: 60,
                  height: 60,
                  borderRadius: '50%',
                  overflow: 'hidden',
                  background: 'var(--bg-tertiary)',
                  border: '2px solid var(--accent)',
                  boxShadow: '0 0 0 3px var(--accent-subtle)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
              >
                {avatarSrc ? (
                  <img
                    src={avatarSrc}
                    alt=""
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                ) : (
                  <UserIcon size={26} color="var(--accent)" aria-hidden="true" />
                )}
              </div>
              <div
                aria-hidden="true"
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
                  border: '2px solid var(--bg-secondary)'
                }}
              >
                <Camera size={11} />
              </div>
            </div>

            <div style={{ flex: 1, minWidth: 0 }}>
              <div
                style={{
                  fontFamily: 'var(--font-display)',
                  fontSize: 26,
                  lineHeight: 1.06,
                  color: 'var(--label-primary)',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis'
                }}
              >
                {effectiveDisplayName}
              </div>
              <div
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: 11.5,
                  color: 'var(--label-secondary)',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  marginTop: 4
                }}
              >
                {syncSubtitle}
              </div>
            </div>

            <ChevronRight size={18} color="var(--label-tertiary)" aria-hidden="true" />
          </button>
        </section>

        {/* 1. Security & Vault */}
        <section className="ios-grouped-section">
          <div className="ios-grouped-header">Security &amp; Encryption</div>
          <div className="ios-grouped-card">
            <button
              type="button"
              className="ios-grouped-row ios-press"
              onClick={onNavigateToSecurity || onOpenPrivacy}
              style={{ width: '100%', textAlign: 'left' }}
            >
              <div className="ios-row-icon" aria-hidden="true">
                <Shield size={17} />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 15, fontWeight: 500 }}>Vault &amp; Security</div>
                <div style={{ fontSize: 12, color: 'var(--label-secondary)' }}>
                  {vaultMode === 'passcode'
                    ? 'Passcode vault active · Auto-lock & privacy veil'
                    : 'Device-key sealed · Enable passcode lock & privacy veil'}
                </div>
              </div>
              <span
                className={`posture-pill ${vaultMode === 'passcode' ? 'ok' : 'warn'}`}
                style={{ marginRight: 4 }}
              >
                {vaultMode === 'passcode' ? 'SEALED' : 'DEVICE'}
              </span>
              <ChevronRight size={16} color="var(--label-tertiary)" aria-hidden="true" />
            </button>
          </div>
        </section>

        {/* 2. Connected Services (Watch Circle & Friends) */}
        <section className="ios-grouped-section">
          <div className="ios-grouped-header">Connected Services</div>
          <div className="ios-grouped-card">
            <button
              type="button"
              className="ios-grouped-row ios-press"
              onClick={onNavigateToWatchCircle}
              style={{ width: '100%', textAlign: 'left' }}
            >
              <div className="ios-row-icon" aria-hidden="true">
                <Users size={17} />
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 15, fontWeight: 500 }}>Watch Circle &amp; Friends</div>
                <div style={{ fontSize: 12, color: 'var(--label-secondary)' }}>
                  {currentUser
                    ? `${circleFriendsCount} friend${circleFriendsCount === 1 ? '' : 's'} connected`
                    : 'Requires Google Sign-In'}
                </div>
              </div>
              <ChevronRight size={16} color="var(--label-tertiary)" aria-hidden="true" />
            </button>

            {currentUser && (
              <div className="ios-grouped-row">
                <div className="ios-row-icon" aria-hidden="true">
                  <Share2 size={17} />
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 15, fontWeight: 500 }}>Share My Watch Activity</div>
                  <div style={{ fontSize: 12, color: 'var(--label-secondary)' }}>
                    Allow Circle friends to view your Watching &amp; Completed shows
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-label="Share my watch activity"
                  aria-checked={Boolean(settings.watchCircleSharingEnabled)}
                  className={`ios-switch ${settings.watchCircleSharingEnabled ? 'on' : ''}`}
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
                  <span className="ios-switch-thumb" />
                </button>
              </div>
            )}

            <div className="ios-grouped-row">
              <div className="ios-row-icon" aria-hidden="true">
                <Puzzle size={17} />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 15, fontWeight: 500 }}>Browser Extension</span>
                  <span className={`posture-pill ${extensionVersion ? 'ok' : 'warn'}`}>
                    {extensionVersion ? `CONNECTED · v${extensionVersion}` : 'NOT DETECTED'}
                  </span>
                </div>
                <div style={{ fontSize: 12, color: 'var(--label-secondary)', marginTop: 2 }}>
                  Auto-track episodes from Netflix, Crunchyroll, and streaming sites
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                <a
                  href="/downloads/moglog-extension.zip"
                  download="moglog-extension.zip"
                  className="ios-pill-btn ios-press"
                  title="Download Moglog Companion extension (.zip)"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    fontSize: 12,
                    padding: '6px 10px',
                    textDecoration: 'none'
                  }}
                >
                  <Download size={13} />
                  <span>ZIP</span>
                </a>
                <a
                  href="https://moglog-instructions.vercel.app/extension"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ios-pill-btn ios-press"
                  title="Extension setup guide"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    fontSize: 12,
                    padding: '6px 10px',
                    textDecoration: 'none'
                  }}
                >
                  <span>Guide</span>
                  <ExternalLink size={12} />
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* 3. Preferences */}
        <section className="ios-grouped-section">
          <div className="ios-grouped-header">Preferences</div>
          <div className="ios-grouped-card">
            <button
              type="button"
              className="ios-grouped-row ios-press"
              onClick={onNavigateToAppearance}
              style={{ width: '100%', textAlign: 'left' }}
            >
              <div className="ios-row-icon" aria-hidden="true">
                <SunMoon size={17} />
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 15, fontWeight: 500 }}>Appearance</div>
                <div style={{ fontSize: 12, color: 'var(--label-secondary)' }}>
                  Booth dark or paper light theme &amp; grid density
                </div>
              </div>
              <ChevronRight size={16} color="var(--label-tertiary)" aria-hidden="true" />
            </button>

            <button
              type="button"
              className="ios-grouped-row ios-press"
              onClick={onNavigateToAdvanced}
              style={{ width: '100%', textAlign: 'left' }}
            >
              <div className="ios-row-icon" aria-hidden="true">
                <Database size={17} />
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 15, fontWeight: 500 }}>Advanced &amp; Storage</div>
                <div style={{ fontSize: 12, color: 'var(--label-secondary)' }}>
                  Encrypted .moglog / CSV migration, recycle bin &amp; TMDB key
                </div>
              </div>
              <ChevronRight size={16} color="var(--label-tertiary)" aria-hidden="true" />
            </button>
          </div>
        </section>

        {/* 4. Notifications */}
        <section className="ios-grouped-section">
          <div className="ios-grouped-header">Notifications</div>
          <div className="ios-grouped-card">
            <div className="ios-grouped-row">
              <div className="ios-row-icon" aria-hidden="true">
                <Bell size={17} />
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 15, fontWeight: 500 }}>Episode Air-Date Reminders</div>
                <div style={{ fontSize: 12, color: 'var(--label-secondary)' }}>
                  Notify when a Watching show airs a new episode
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-label="Episode air-date reminders"
                aria-checked={Boolean(settings.episodeRemindersEnabled)}
                className={`ios-switch ${settings.episodeRemindersEnabled ? 'on' : ''}`}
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
                <span className="ios-switch-thumb" />
              </button>
            </div>
          </div>
          <div className="ios-grouped-footer">
            Moglog checks airing schedules locally when launched and alerts you on release days.
          </div>
        </section>

        {/* 5. About */}
        <section className="ios-grouped-section">
          <div className="ios-grouped-header">Archive Info</div>
          <div className="ios-grouped-card">
            <button
              type="button"
              className="ios-grouped-row ios-press"
              onClick={onOpenAbout}
              style={{ textAlign: 'left', width: '100%' }}
            >
              <div className="ios-row-icon" aria-hidden="true">
                <Info size={17} />
              </div>
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
                <span style={{ fontSize: 15, fontWeight: 500 }}>About Moglog</span>
                <span style={{ fontSize: 12.5, color: 'var(--label-secondary)' }}>
                  Developer, documentation &amp; release notes
                </span>
              </div>
              <ChevronRight size={16} color="var(--label-tertiary)" aria-hidden="true" />
            </button>

            <div className="ios-grouped-row">
              <div style={{ flex: 1, fontSize: 15 }}>Build Version</div>
              <div
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: 12.5,
                  color: 'var(--label-secondary)'
                }}
              >
                v3.2.0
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

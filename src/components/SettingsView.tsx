import React, { useRef, useState } from 'react';
import {
  AppSettings,
  Drama,
  LibraryLayoutMode,
  SyncFrequency,
  ThemeMode
} from '../types/models';
import { User } from 'firebase/auth';
import {
  decryptBackupEnvelope,
  encryptBackupEnvelope,
  isValidTmdbCredential,
  parseEnvelopeOrNull
} from '../services/cryptoEnvelope';
import {
  getBackupPassphrase,
  getTmdbCredential,
  sanitizeImportedDramas,
  setBackupPassphrase,
  setTmdbCredential
} from '../services/storage';
import {
  cropAndCompressProfileImage,
  normalizeProfileImageSrc,
  postEpisodeWebNotification,
  requestNotificationPermission,
  stripDataUrlPrefix
} from '../services/notificationsAndProfile';
import {
  Bell,
  ChevronRight,
  Download,
  ExternalLink,
  Grid,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  Shield,
  SunMoon,
  Trash2,
  Upload,
  User as UserIcon
} from 'lucide-react';

interface SettingsViewProps {
  dramas: Drama[];
  settings: AppSettings;
  currentUser: User | null;
  isSyncing: boolean;
  onUpdateSettings: (partial: Partial<AppSettings>) => void;
  onSignInClick: () => void;
  onSignOutClick: () => void;
  onSyncToCloud: () => void;
  onSyncProfileOnly: (nextSettings: AppSettings) => void;
  onRestoreFromCloud: (explicitPassphrase?: string) => void;
  onDeleteAccount: (deleteLocal: boolean) => void;
  onOpenRecycleBin: () => void;
  onOpenPrivacy: () => void;
  onClearMetadataCache: () => void;
  onMergeImportedDramas: (incoming: Drama[]) => {
    added: number;
    updated: number;
    skipped: number;
  };
  onTmdbKeyUpdated: () => void;
  onShowToast: (msg: string) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  dramas,
  settings,
  currentUser,
  isSyncing,
  onUpdateSettings,
  onSignInClick,
  onSignOutClick,
  onSyncToCloud,
  onSyncProfileOnly,
  onRestoreFromCloud,
  onDeleteAccount,
  onOpenRecycleBin,
  onOpenPrivacy,
  onClearMetadataCache,
  onMergeImportedDramas,
  onTmdbKeyUpdated,
  onShowToast
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  const [showProfileSheet, setShowProfileSheet] = useState(false);
  const [showNameModal, setShowNameModal] = useState(false);
  const [nameInput, setNameInput] = useState(
    settings.customDisplayName || currentUser?.displayName || ''
  );

  const [showSyncFreqModal, setShowSyncFreqModal] = useState(false);
  const [showTmdbModal, setShowTmdbModal] = useState(false);
  const [tmdbInput, setTmdbInput] = useState(getTmdbCredential());
  const [tmdbError, setTmdbError] = useState<string | null>(null);

  const [showPassphraseModal, setShowPassphraseModal] = useState(false);
  const [passphraseInput, setPassphraseInput] = useState(getBackupPassphrase());

  const [showExportModal, setShowExportModal] = useState(false);
  const [showEncryptExportModal, setShowEncryptExportModal] = useState(false);
  const [exportPassInput, setExportPassInput] = useState(getBackupPassphrase());

  const [pendingImportText, setPendingImportText] = useState<string | null>(null);
  const [decryptPassInput, setDecryptPassInput] = useState('');

  const [showDeleteAccountModal, setShowDeleteAccountModal] = useState(false);

  const deletedCount = dramas.filter((d) => d.isDeleted).length;
  const hasTmdbKey = getTmdbCredential().length > 0;
  const hasPassphrase = getBackupPassphrase().length > 0;

  const effectiveDisplayName =
    settings.customDisplayName.trim() || currentUser?.displayName || 'Moglog User';
  const avatarSrc = settings.customProfileImageBase64
    ? normalizeProfileImageSrc(settings.customProfileImageBase64)
    : currentUser?.photoURL || '';

  const handleAvatarSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await cropAndCompressProfileImage(file);
      const rawBase64 = stripDataUrlPrefix(dataUrl);
      const next = { ...settings, customProfileImageBase64: rawBase64 };
      onUpdateSettings({ customProfileImageBase64: rawBase64 });
      if (currentUser) {
        onSyncProfileOnly(next);
      }
      onShowToast(
        currentUser ? 'Profile photo updated & synced' : 'Profile photo updated'
      );
    } catch {
      onShowToast('Failed to process selected image');
    } finally {
      e.target.value = '';
    }
  };

  const downloadFile = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      onShowToast('Backup file exceeds 10 MB limit.');
      e.target.value = '';
      return;
    }
    try {
      const text = await file.text();
      const envelope = parseEnvelopeOrNull(text);
      if (envelope) {
        const savedPass = getBackupPassphrase();
        if (savedPass) {
          try {
            const plain = await decryptBackupEnvelope(envelope, savedPass);
            const parsed = sanitizeImportedDramas(JSON.parse(plain));
            const res = onMergeImportedDramas(parsed);
            onShowToast(
              `Imported: ${res.added} added, ${res.updated} updated, ${res.skipped} skipped`
            );
            e.target.value = '';
            return;
          } catch {
            // prompt user for passphrase
          }
        }
        setPendingImportText(text);
      } else {
        const parsed = sanitizeImportedDramas(JSON.parse(text));
        const res = onMergeImportedDramas(parsed);
        onShowToast(
          `Imported: ${res.added} added, ${res.updated} updated, ${res.skipped} skipped`
        );
      }
    } catch {
      onShowToast('Invalid backup file format.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="ios-page settings-view">
      <header className="ios-header">
        <div className="ios-header-content">
          <div className="ios-header-top">
            <span className="ios-inline-title">Settings</span>
          </div>
          <h1 className="ios-large-title">Settings</h1>
        </div>
      </header>

      <input
        ref={avatarInputRef}
        type="file"
        accept="image/*"
        style={{ display: 'none' }}
        onChange={handleAvatarSelected}
      />
      <input
        ref={fileInputRef}
        type="file"
        accept=".moglog,.json,application/json"
        style={{ display: 'none' }}
        onChange={handleImportFile}
      />

      <main className="screen-body settings-container">
        {/* 1. Profile & Cloud Sync */}
        <section className="ios-grouped-section">
          <div className="ios-grouped-header">Profile & Cloud Sync</div>
          <div className="ios-grouped-card">
            <div
              className="ios-grouped-row ios-press"
              onClick={() => setShowProfileSheet(true)}
            >
              <div style={{ position: 'relative', width: 56, height: 56, flexShrink: 0 }}>
                {avatarSrc ? (
                  <img
                    src={avatarSrc}
                    alt="Profile"
                    style={{
                      width: 56,
                      height: 56,
                      borderRadius: '50%',
                      objectFit: 'cover',
                      border: '1px solid var(--separator)'
                    }}
                  />
                ) : (
                  <div
                    style={{
                      width: 56,
                      height: 56,
                      borderRadius: '50%',
                      background: 'var(--accent-subtle)',
                      color: 'var(--accent)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}
                  >
                    <UserIcon size={28} />
                  </div>
                )}
                <div
                  style={{
                    position: 'absolute',
                    bottom: 0,
                    right: 0,
                    width: 20,
                    height: 20,
                    borderRadius: '50%',
                    background: 'var(--accent)',
                    color: 'var(--on-accent)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    border: '2px solid var(--bg-secondary)'
                  }}
                >
                  <Plus size={12} />
                </div>
              </div>

              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 16, fontWeight: 700 }}>{effectiveDisplayName}</div>
                <div style={{ fontSize: 12, color: 'var(--label-secondary)', marginTop: 2 }}>
                  {currentUser?.email || 'Local Profile · Tap to edit photo or name'}
                </div>
              </div>
              <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--accent)' }}>
                Edit
              </span>
            </div>

            {!currentUser ? (
              <button className="ios-grouped-row ios-press" onClick={onSignInClick}>
                <div className="ios-row-icon" style={{ background: 'var(--accent)' }}>
                  <UserIcon size={17} />
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 15, fontWeight: 500 }}>Sign In with Google</div>
                  <div style={{ fontSize: 12, color: 'var(--label-secondary)' }}>
                    Sync profile photo & encrypted watchlist across Android, iOS & Web
                  </div>
                </div>
                <ChevronRight size={16} color="var(--label-tertiary)" />
              </button>
            ) : (
              <>
                <button
                  className="ios-grouped-row ios-press"
                  onClick={() => !isSyncing && onSyncToCloud()}
                >
                  <div className="ios-row-icon" style={{ background: 'var(--accent)' }}>
                    <Upload size={17} />
                  </div>
                  <div style={{ flex: 1, fontSize: 15 }}>
                    {isSyncing ? 'Syncing…' : 'Back Up Now'}
                  </div>
                </button>

                <button
                  className="ios-grouped-row ios-press"
                  onClick={() => !isSyncing && onRestoreFromCloud()}
                >
                  <div
                    className="ios-row-icon"
                    style={{ background: 'var(--status-planned)' }}
                  >
                    <Download size={17} />
                  </div>
                  <div style={{ flex: 1, fontSize: 15 }}>Restore from Cloud</div>
                </button>

                <button
                  className="ios-grouped-row ios-press"
                  onClick={() => setShowSyncFreqModal(true)}
                >
                  <div
                    className="ios-row-icon"
                    style={{ background: 'var(--status-watching)' }}
                  >
                    <RefreshCw size={17} />
                  </div>
                  <div style={{ flex: 1, fontSize: 15 }}>Auto-Sync Frequency</div>
                  <span style={{ fontSize: 14, color: 'var(--label-secondary)' }}>
                    {settings.syncFrequency}
                  </span>
                  <ChevronRight size={16} color="var(--label-tertiary)" />
                </button>

                <div className="ios-grouped-row">
                  <div className="ios-row-icon" style={{ background: 'var(--accent)' }}>
                    <Lock size={17} />
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 15 }}>End-to-End Encrypted Backup</div>
                    <div style={{ fontSize: 12, color: 'var(--label-secondary)' }}>
                      Encrypts cloud backup with your passphrase (AES-256-GCM)
                    </div>
                  </div>
                  <div
                    className={`ios-switch ${settings.encryptedCloudBackupEnabled ? 'checked' : ''}`}
                    onClick={() => {
                      const next = !settings.encryptedCloudBackupEnabled;
                      if (next && !hasPassphrase) {
                        setShowPassphraseModal(true);
                      } else {
                        onUpdateSettings({ encryptedCloudBackupEnabled: next });
                      }
                    }}
                  >
                    <div className="ios-switch-thumb" />
                  </div>
                </div>

                {(settings.encryptedCloudBackupEnabled || hasPassphrase) && (
                  <button
                    className="ios-grouped-row ios-press"
                    onClick={() => setShowPassphraseModal(true)}
                  >
                    <div
                      className="ios-row-icon"
                      style={{ background: 'var(--status-planned)' }}
                    >
                      <KeyRound size={17} />
                    </div>
                    <div style={{ flex: 1, fontSize: 15 }}>Backup Passphrase</div>
                    <span style={{ fontSize: 14, color: 'var(--label-secondary)' }}>
                      {hasPassphrase ? 'Configured' : 'Set'}
                    </span>
                    <ChevronRight size={16} color="var(--label-tertiary)" />
                  </button>
                )}

                <button
                  className="ios-grouped-row ios-press"
                  onClick={onSignOutClick}
                  style={{ color: 'var(--status-watching)' }}
                >
                  Sign Out
                </button>

                <button
                  className="ios-grouped-row ios-press"
                  onClick={() => setShowDeleteAccountModal(true)}
                  style={{ color: 'var(--destructive)' }}
                >
                  Delete Cloud Account & Data
                </button>
              </>
            )}
          </div>
          <div className="ios-grouped-footer">
            {currentUser
              ? settings.lastSyncedAt > 0
                ? `Last synced ${new Date(settings.lastSyncedAt).toLocaleString()}`
                : 'Not synced yet'
              : 'Tap your avatar to customize your profile picture. Sign in with Google to sync across Android, iPhone, and Desktop.'}
          </div>
        </section>

        {/* 2. Appearance */}
        <section className="ios-grouped-section">
          <div className="ios-grouped-header">Appearance</div>
          <div className="ios-grouped-card">
            <div style={{ padding: '12px 16px', borderBottom: '0.5px solid var(--separator)' }}>
              <div style={{ fontSize: 13, color: 'var(--label-secondary)', marginBottom: 8 }}>
                Theme
              </div>
              <div className="ios-segmented" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
                {(['SYSTEM', 'DARK', 'LIGHT'] as ThemeMode[]).map((mode) => (
                  <button
                    key={mode}
                    className={`ios-segment-btn ios-press ${settings.themeMode === mode ? 'active' : ''}`}
                    onClick={() => onUpdateSettings({ themeMode: mode })}
                  >
                    {mode === 'SYSTEM' ? 'System' : mode === 'DARK' ? 'Dark' : 'Light'}
                  </button>
                ))}
              </div>
            </div>

            <button
              className="ios-grouped-row ios-press"
              onClick={() =>
                onUpdateSettings({
                  layoutMode: settings.layoutMode === 'GRID' ? 'LIST' : 'GRID'
                })
              }
            >
              <div className="ios-row-icon" style={{ background: 'var(--status-planned)' }}>
                <Grid size={17} />
              </div>
              <div style={{ flex: 1, fontSize: 15 }}>Default Library View</div>
              <span style={{ fontSize: 14, color: 'var(--label-secondary)' }}>
                {settings.layoutMode === 'GRID' ? 'Poster Grid' : 'Compact List'}
              </span>
            </button>

            <button
              className="ios-grouped-row ios-press"
              onClick={() => {
                const next =
                  settings.gridColumns === 2 ? 3 : settings.gridColumns === 3 ? 4 : 2;
                onUpdateSettings({ gridColumns: next });
              }}
            >
              <div className="ios-row-icon" style={{ background: 'var(--status-watching)' }}>
                <SunMoon size={17} />
              </div>
              <div style={{ flex: 1, fontSize: 15 }}>Poster Grid Density</div>
              <span style={{ fontSize: 14, color: 'var(--label-secondary)' }}>
                {settings.gridColumns} Columns
              </span>
            </button>
          </div>
        </section>

        {/* 3. Data, Notifications & Storage */}
        <section className="ios-grouped-section">
          <div className="ios-grouped-header">Data & Notifications</div>
          <div className="ios-grouped-card">
            <div className="ios-grouped-row">
              <div className="ios-row-icon" style={{ background: 'var(--status-planned)' }}>
                <Bell size={17} />
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 15 }}>Episode Air-Date Reminders</div>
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

            {settings.episodeRemindersEnabled && (
              <button
                className="ios-grouped-row ios-press"
                onClick={async () => {
                  const granted = await requestNotificationPermission();
                  if (!granted) {
                    onShowToast('Please allow notifications in your browser');
                    return;
                  }
                  const sample =
                    dramas.find((d) => !d.isDeleted && d.status === 'Watching') ||
                    dramas.find((d) => !d.isDeleted);
                  const sent = postEpisodeWebNotification({
                    title: sample?.title || 'Severance',
                    season: sample?.currentSeason || 2,
                    episode: (sample?.episodesWatched || 0) + 1,
                    posterUrl: sample?.posterPath,
                    isPreview: true
                  });
                  if (sent) {
                    onShowToast('Sent test reminder notification!');
                  }
                }}
              >
                <div className="ios-row-icon" style={{ background: 'var(--accent)' }}>
                  <Bell size={17} />
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 15 }}>Send Test Reminder Notification</div>
                  <div style={{ fontSize: 12, color: 'var(--label-secondary)' }}>
                    Preview Moglog’s episode air-date notification
                  </div>
                </div>
              </button>
            )}

            <button
              className="ios-grouped-row ios-press"
              onClick={() => setShowExportModal(true)}
            >
              <div className="ios-row-icon" style={{ background: 'var(--accent)' }}>
                <Download size={17} />
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 15 }}>Export Library Backup</div>
                <div style={{ fontSize: 12, color: 'var(--label-secondary)' }}>
                  Save as encrypted .moglog or JSON (compatible with Android app)
                </div>
              </div>
              <ChevronRight size={16} color="var(--label-tertiary)" />
            </button>

            <button
              className="ios-grouped-row ios-press"
              onClick={() => fileInputRef.current?.click()}
            >
              <div className="ios-row-icon" style={{ background: 'var(--status-planned)' }}>
                <Upload size={17} />
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 15 }}>Import Library Backup</div>
                <div style={{ fontSize: 12, color: 'var(--label-secondary)' }}>
                  Merge shows from .moglog or JSON file
                </div>
              </div>
              <ChevronRight size={16} color="var(--label-tertiary)" />
            </button>

            <button className="ios-grouped-row ios-press" onClick={onOpenRecycleBin}>
              <div className="ios-row-icon" style={{ background: 'var(--destructive)' }}>
                <Trash2 size={17} />
              </div>
              <div style={{ flex: 1, fontSize: 15 }}>Recycle Bin</div>
              <span style={{ fontSize: 14, color: 'var(--label-secondary)' }}>
                {deletedCount}
              </span>
              <ChevronRight size={16} color="var(--label-tertiary)" />
            </button>

            <button
              className="ios-grouped-row ios-press"
              onClick={() => {
                onClearMetadataCache();
                onShowToast('Metadata cache cleared');
              }}
            >
              <div className="ios-row-icon" style={{ background: 'var(--status-watching)' }}>
                <RefreshCw size={17} />
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 15 }}>Clear Metadata Cache</div>
                <div style={{ fontSize: 12, color: 'var(--label-secondary)' }}>
                  Refresh cached TMDB details
                </div>
              </div>
            </button>
          </div>
        </section>

        {/* 4. TMDB Integration */}
        <section className="ios-grouped-section">
          <div className="ios-grouped-header">TMDB Integration</div>
          <div className="ios-grouped-card">
            <button
              className="ios-grouped-row ios-press"
              onClick={() => {
                setTmdbInput(getTmdbCredential());
                setTmdbError(null);
                setShowTmdbModal(true);
              }}
            >
              <div
                className="ios-row-icon"
                style={{
                  background: hasTmdbKey ? 'var(--accent)' : 'var(--status-watching)'
                }}
              >
                <KeyRound size={17} />
              </div>
              <div style={{ flex: 1, fontSize: 15 }}>TMDB API Key / Read Token</div>
              <span style={{ fontSize: 14, color: 'var(--label-secondary)' }}>
                {hasTmdbKey ? 'Configured' : 'Not Set'}
              </span>
              <ChevronRight size={16} color="var(--label-tertiary)" />
            </button>
          </div>
          <div className="ios-grouped-footer">
            Stored strictly on-device in your browser storage and never transmitted to Firestore.
          </div>
        </section>

        {/* 5. About & Security */}
        <section className="ios-grouped-section">
          <div className="ios-grouped-header">About</div>
          <div className="ios-grouped-card">
            <button className="ios-grouped-row ios-press" onClick={onOpenPrivacy}>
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
              style={{ textDecoration: 'none' }}
            >
              <div className="ios-row-icon" style={{ background: 'var(--status-planned)' }}>
                <ExternalLink size={17} />
              </div>
              <div style={{ flex: 1, fontSize: 15 }}>TMDB Terms of Use</div>
              <ChevronRight size={16} color="var(--label-tertiary)" />
            </a>

            <div className="ios-grouped-row">
              <div style={{ flex: 1, fontSize: 15 }}>Version</div>
              <span style={{ fontSize: 14, color: 'var(--label-secondary)' }}>
                2.0.0 (Web & PWA)
              </span>
            </div>
          </div>
          <div className="ios-grouped-footer">
            This product uses the TMDB API but is not endorsed or certified by TMDB.
          </div>
        </section>
      </main>

      {/* Profile Action Sheet */}
      {showProfileSheet && (
        <div className="ios-modal-backdrop" onClick={() => setShowProfileSheet(false)}>
          <div className="ios-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="ios-sheet-handle" />
            <h3 style={{ fontSize: 17, fontWeight: 700, marginBottom: 6 }}>
              Profile Customization
            </h3>
            <p style={{ fontSize: 12, color: 'var(--label-secondary)', marginBottom: 14 }}>
              Your profile photo and display name automatically sync with your Google cloud
              account across Android, iPhone, and Web.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <button
                className="ios-btn-primary ios-press"
                onClick={() => {
                  setShowProfileSheet(false);
                  avatarInputRef.current?.click();
                }}
              >
                {settings.customProfileImageBase64
                  ? 'Change Profile Photo'
                  : 'Choose Profile Photo'}
              </button>
              <button
                className="ios-btn-secondary ios-press"
                onClick={() => {
                  setShowProfileSheet(false);
                  setNameInput(
                    settings.customDisplayName || currentUser?.displayName || ''
                  );
                  setShowNameModal(true);
                }}
              >
                Edit Display Name
              </button>
              {settings.customProfileImageBase64 && (
                <button
                  className="ios-btn-secondary ios-press"
                  style={{ color: 'var(--destructive)' }}
                  onClick={() => {
                    const next = { ...settings, customProfileImageBase64: '' };
                    onUpdateSettings({ customProfileImageBase64: '' });
                    if (currentUser) onSyncProfileOnly(next);
                    setShowProfileSheet(false);
                    onShowToast('Profile photo removed');
                  }}
                >
                  Remove Profile Photo
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Edit Display Name Modal */}
      {showNameModal && (
        <div className="ios-modal-backdrop" onClick={() => setShowNameModal(false)}>
          <div className="ios-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="ios-sheet-handle" />
            <h3 style={{ fontSize: 17, fontWeight: 700, marginBottom: 12 }}>
              Edit Display Name
            </h3>
            <input
              type="text"
              maxLength={40}
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder="Moglog User"
              style={{
                width: '100%',
                padding: 12,
                borderRadius: 10,
                background: 'var(--bg-tertiary)',
                fontSize: 15,
                marginBottom: 12
              }}
            />
            <button
              className="ios-btn-primary ios-press"
              onClick={() => {
                const trimmed = nameInput.trim();
                const next = { ...settings, customDisplayName: trimmed };
                onUpdateSettings({ customDisplayName: trimmed });
                if (currentUser) onSyncProfileOnly(next);
                setShowNameModal(false);
                onShowToast('Display name updated');
              }}
            >
              Save Name
            </button>
          </div>
        </div>
      )}

      {/* Sync Frequency Sheet */}
      {showSyncFreqModal && (
        <div className="ios-modal-backdrop" onClick={() => setShowSyncFreqModal(false)}>
          <div className="ios-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="ios-sheet-handle" />
            <h3 style={{ fontSize: 17, fontWeight: 700, marginBottom: 12 }}>
              Auto-Sync Frequency
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {(['Manual Only', 'On App Launch', 'On Every Change'] as SyncFrequency[]).map(
                (freq) => (
                  <button
                    key={freq}
                    className="ios-btn-secondary ios-press"
                    onClick={() => {
                      onUpdateSettings({ syncFrequency: freq });
                      setShowSyncFreqModal(false);
                    }}
                  >
                    {settings.syncFrequency === freq ? `${freq} ✓` : freq}
                  </button>
                )
              )}
            </div>
          </div>
        </div>
      )}

      {/* TMDB Credential Modal */}
      {showTmdbModal && (
        <div className="ios-modal-backdrop" onClick={() => setShowTmdbModal(false)}>
          <div className="ios-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="ios-sheet-handle" />
            <h3 style={{ fontSize: 17, fontWeight: 700, marginBottom: 6 }}>
              TMDB API Credential
            </h3>
            <p style={{ fontSize: 12, color: 'var(--label-secondary)', marginBottom: 12 }}>
              Accepts either a 32-character v3 API Key or a v4 Read Access Token (JWT).
            </p>
            <input
              type="password"
              value={tmdbInput}
              onChange={(e) => {
                setTmdbInput(e.target.value);
                setTmdbError(null);
              }}
              placeholder="Paste TMDB API key or Bearer token"
              style={{
                width: '100%',
                padding: 12,
                borderRadius: 10,
                background: 'var(--bg-tertiary)',
                fontSize: 14,
                marginBottom: 8
              }}
            />
            {tmdbError && (
              <div style={{ color: 'var(--destructive)', fontSize: 12, marginBottom: 8 }}>
                {tmdbError}
              </div>
            )}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <button
                className="ios-btn-primary ios-press"
                onClick={() => {
                  const trimmed = tmdbInput.trim();
                  if (!isValidTmdbCredential(trimmed)) {
                    setTmdbError(
                      'Enter a valid 32-char hex v3 API key or v4 JWT Read Access Token.'
                    );
                    return;
                  }
                  setTmdbCredential(trimmed);
                  onTmdbKeyUpdated();
                  setShowTmdbModal(false);
                  onShowToast('TMDB credential saved');
                }}
              >
                Save Credential
              </button>
              {hasTmdbKey && (
                <button
                  className="ios-btn-secondary ios-press"
                  style={{ color: 'var(--destructive)' }}
                  onClick={() => {
                    setTmdbCredential('');
                    onTmdbKeyUpdated();
                    setShowTmdbModal(false);
                    onShowToast('TMDB credential removed');
                  }}
                >
                  Remove Saved Key
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* E2E Passphrase Modal */}
      {showPassphraseModal && (
        <div className="ios-modal-backdrop" onClick={() => setShowPassphraseModal(false)}>
          <div className="ios-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="ios-sheet-handle" />
            <h3 style={{ fontSize: 17, fontWeight: 700, marginBottom: 6 }}>
              E2E Backup Passphrase
            </h3>
            <p style={{ fontSize: 12, color: 'var(--label-secondary)', marginBottom: 12 }}>
              Used to encrypt and decrypt your cloud backup client-side using PBKDF2-HMAC-SHA256
              (600,000 iterations) + AES-256-GCM.
            </p>
            <input
              type="password"
              value={passphraseInput}
              onChange={(e) => setPassphraseInput(e.target.value)}
              placeholder="Minimum 6 characters"
              style={{
                width: '100%',
                padding: 12,
                borderRadius: 10,
                background: 'var(--bg-tertiary)',
                fontSize: 14,
                marginBottom: 12
              }}
            />
            <button
              className="ios-btn-primary ios-press"
              disabled={passphraseInput.trim().length < 6}
              onClick={() => {
                setBackupPassphrase(passphraseInput.trim());
                onUpdateSettings({ encryptedCloudBackupEnabled: true });
                setShowPassphraseModal(false);
                onShowToast('E2E backup passphrase saved');
              }}
            >
              Save Passphrase
            </button>
          </div>
        </div>
      )}

      {/* Export Mode Sheet */}
      {showExportModal && (
        <div className="ios-modal-backdrop" onClick={() => setShowExportModal(false)}>
          <div className="ios-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="ios-sheet-handle" />
            <h3 style={{ fontSize: 17, fontWeight: 700, marginBottom: 6 }}>
              Export Library Backup
            </h3>
            <p style={{ fontSize: 12, color: 'var(--label-secondary)', marginBottom: 14 }}>
              Encrypted .moglog archives are 100% compatible with the Moglog Android app.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <button
                className="ios-btn-primary ios-press"
                onClick={() => {
                  setShowExportModal(false);
                  setExportPassInput(getBackupPassphrase());
                  setShowEncryptExportModal(true);
                }}
              >
                <Lock size={16} /> Export Encrypted Backup (.moglog)
              </button>
              <button
                className="ios-btn-secondary ios-press"
                onClick={() => {
                  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
                  downloadFile(
                    JSON.stringify(dramas, null, 2),
                    `moglog_backup_${stamp}.json`,
                    'application/json'
                  );
                  setShowExportModal(false);
                  onShowToast(`Exported ${dramas.length} shows (JSON)`);
                }}
              >
                <Download size={16} /> Export Plain JSON (.json)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Encrypted Export Passphrase Modal */}
      {showEncryptExportModal && (
        <div
          className="ios-modal-backdrop"
          onClick={() => setShowEncryptExportModal(false)}
        >
          <div className="ios-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="ios-sheet-handle" />
            <h3 style={{ fontSize: 17, fontWeight: 700, marginBottom: 6 }}>
              Encrypt .moglog Export
            </h3>
            <p style={{ fontSize: 12, color: 'var(--label-secondary)', marginBottom: 12 }}>
              Enter a passphrase (minimum 6 characters) to encrypt this archive.
            </p>
            <input
              type="password"
              value={exportPassInput}
              onChange={(e) => setExportPassInput(e.target.value)}
              placeholder="Minimum 6 characters"
              style={{
                width: '100%',
                padding: 12,
                borderRadius: 10,
                background: 'var(--bg-tertiary)',
                fontSize: 14,
                marginBottom: 12
              }}
            />
            <button
              className="ios-btn-primary ios-press"
              disabled={exportPassInput.trim().length < 6}
              onClick={async () => {
                try {
                  const env = await encryptBackupEnvelope(
                    JSON.stringify(dramas),
                    exportPassInput.trim(),
                    'local'
                  );
                  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
                  downloadFile(
                    JSON.stringify(env),
                    `moglog_backup_${stamp}.moglog`,
                    'application/octet-stream'
                  );
                  setShowEncryptExportModal(false);
                  onShowToast(`Exported ${dramas.length} shows (encrypted .moglog)`);
                } catch {
                  onShowToast('Encryption failed');
                }
              }}
            >
              Download Encrypted .moglog
            </button>
          </div>
        </div>
      )}

      {/* Decrypt Imported .moglog Modal */}
      {pendingImportText && (
        <div className="ios-modal-backdrop" onClick={() => setPendingImportText(null)}>
          <div className="ios-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="ios-sheet-handle" />
            <h3 style={{ fontSize: 17, fontWeight: 700, marginBottom: 6 }}>
              Decrypt .moglog Backup
            </h3>
            <p style={{ fontSize: 12, color: 'var(--label-secondary)', marginBottom: 12 }}>
              Enter the passphrase used to encrypt this .moglog file.
            </p>
            <input
              type="password"
              value={decryptPassInput}
              onChange={(e) => setDecryptPassInput(e.target.value)}
              placeholder="Enter passphrase"
              style={{
                width: '100%',
                padding: 12,
                borderRadius: 10,
                background: 'var(--bg-tertiary)',
                fontSize: 14,
                marginBottom: 12
              }}
            />
            <button
              className="ios-btn-primary ios-press"
              onClick={async () => {
                try {
                  const env = parseEnvelopeOrNull(pendingImportText);
                  if (!env) throw new Error('Invalid envelope');
                  const plain = await decryptBackupEnvelope(env, decryptPassInput.trim());
                  const parsed = sanitizeImportedDramas(JSON.parse(plain));
                  const res = onMergeImportedDramas(parsed);
                  setPendingImportText(null);
                  setDecryptPassInput('');
                  onShowToast(
                    `Imported: ${res.added} added, ${res.updated} updated, ${res.skipped} skipped`
                  );
                } catch {
                  onShowToast('Incorrect passphrase or corrupted backup.');
                }
              }}
            >
              Decrypt & Import
            </button>
          </div>
        </div>
      )}

      {/* Delete Cloud Account Sheet */}
      {showDeleteAccountModal && (
        <div
          className="ios-modal-backdrop"
          onClick={() => setShowDeleteAccountModal(false)}
        >
          <div className="ios-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="ios-sheet-handle" />
            <h3 style={{ fontSize: 17, fontWeight: 700, marginBottom: 6 }}>
              Delete Cloud Account & Data?
            </h3>
            <p style={{ fontSize: 12, color: 'var(--label-secondary)', marginBottom: 14 }}>
              This permanently deletes your Firestore cloud backup and Firebase Auth account.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <button
                className="ios-btn-secondary ios-press"
                style={{ color: 'var(--destructive)' }}
                onClick={() => {
                  setShowDeleteAccountModal(false);
                  onDeleteAccount(false);
                }}
              >
                Delete Cloud Data Only (Keep Local Library)
              </button>
              <button
                className="ios-btn-secondary ios-press"
                style={{ color: 'var(--destructive)' }}
                onClick={() => {
                  setShowDeleteAccountModal(false);
                  onDeleteAccount(true);
                }}
              >
                Delete Everything (Cloud + Local Library)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

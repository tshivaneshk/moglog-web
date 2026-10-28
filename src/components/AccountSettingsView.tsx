import React, { useRef, useState } from 'react';
import { AppSettings, SyncFrequency } from '../types/models';
import { User } from 'firebase/auth';
import {
  getBackupPassphrase,
  setBackupPassphrase
} from '../services/storage';
import {
  normalizeProfileImageSrc,
  stripDataUrlPrefix
} from '../services/notificationsAndProfile';
import { ProfilePhotoCropperModal } from './ProfilePhotoCropperModal';
import { ProfilePhotoViewerModal } from './ProfilePhotoViewerModal';
import {
  AlertTriangle,
  Camera,
  ChevronLeft,
  ChevronRight,
  Download,
  Edit2,
  Eye,
  Image as ImageIcon,
  KeyRound,
  Lock,
  LogOut,
  RefreshCw,
  Trash2,
  Upload,
  User as UserIcon
} from 'lucide-react';

interface AccountSettingsViewProps {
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
  onBack: () => void;
  onShowToast: (msg: string) => void;
}

export const AccountSettingsView: React.FC<AccountSettingsViewProps> = ({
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
  onBack,
  onShowToast
}) => {
  const avatarGalleryInputRef = useRef<HTMLInputElement>(null);
  const avatarCameraInputRef = useRef<HTMLInputElement>(null);

  const [showProfileSheet, setShowProfileSheet] = useState(false);
  const [showPhotoViewer, setShowPhotoViewer] = useState(false);
  const [pendingCropImageSrc, setPendingCropImageSrc] = useState<string | null>(null);

  const [showNameModal, setShowNameModal] = useState(false);
  const [nameInput, setNameInput] = useState(
    settings.customDisplayName || currentUser?.displayName || ''
  );

  const [showSyncFreqModal, setShowSyncFreqModal] = useState(false);
  const [showPassphraseModal, setShowPassphraseModal] = useState(false);
  const [passphraseInput, setPassphraseInput] = useState(getBackupPassphrase());

  const [showSignOutModal, setShowSignOutModal] = useState(false);
  const [showDeleteAccountModal, setShowDeleteAccountModal] = useState(false);
  const [deleteLocalCheckbox, setDeleteLocalCheckbox] = useState(false);
  const [deleteStep, setDeleteStep] = useState<1 | 2>(1);

  const hasPassphrase = getBackupPassphrase().length > 0;
  const effectiveDisplayName =
    settings.customDisplayName.trim() || currentUser?.displayName || 'Moglog User';
  const avatarSrc = settings.customProfileImageBase64
    ? normalizeProfileImageSrc(settings.customProfileImageBase64)
    : currentUser?.photoURL || '';

  const handleFilePickedForCrop = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPendingCropImageSrc(reader.result);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleCropCompleted = (dataUrl: string) => {
    const rawBase64 = stripDataUrlPrefix(dataUrl);
    const next = { ...settings, customProfileImageBase64: rawBase64 };
    onUpdateSettings({ customProfileImageBase64: rawBase64 });
    if (currentUser) {
      onSyncProfileOnly(next);
    }
    onShowToast(
      currentUser
        ? 'Profile photo updated & securely backed up'
        : 'Profile photo updated'
    );
    setPendingCropImageSrc(null);
  };

  return (
    <div className="ios-page settings-view" style={{ paddingBottom: '32px' }}>
      {/* Top Navigation Bar with Back Button */}
      <div className="ios-nav-bar">
        <div className="settings-nav-inner">
          <button
            className="ios-press"
            onClick={onBack}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              color: 'var(--accent)',
              fontSize: 16,
              fontWeight: 500,
              cursor: 'pointer'
            }}
          >
            <ChevronLeft size={22} />
            <span>Settings</span>
          </button>
          <span style={{ fontSize: 17, fontWeight: 700 }}>Account & Sync</span>
          <div style={{ width: 68 }} />
        </div>
      </div>

      <div className="settings-container">
        {/* Profile Card */}
        <section className="ios-grouped-section">
          <div className="ios-grouped-card" style={{ padding: '20px 16px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
            <div style={{ position: 'relative' }}>
              <div
                style={{
                  width: 88,
                  height: 88,
                  borderRadius: '50%',
                  overflow: 'hidden',
                  background: 'var(--bg-tertiary)',
                  border: '2.5px solid var(--accent)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
              >
                {avatarSrc ? (
                  <img
                    src={avatarSrc}
                    alt="Profile"
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                ) : (
                  <UserIcon size={44} color="var(--label-secondary)" />
                )}
              </div>
              <button
                className="ios-press"
                onClick={() => setShowProfileSheet(true)}
                style={{
                  position: 'absolute',
                  bottom: 0,
                  right: 0,
                  width: 30,
                  height: 30,
                  borderRadius: '50%',
                  background: 'var(--accent)',
                  color: 'var(--on-accent)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  border: '2px solid var(--bg-secondary)',
                  cursor: 'pointer'
                }}
              >
                <Camera size={15} />
              </button>
            </div>

            <div style={{ textAlign: 'center', width: '100%' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
                <span style={{ fontSize: 20, fontWeight: 700 }}>{effectiveDisplayName}</span>
                <button
                  className="ios-press"
                  onClick={() => {
                    setNameInput(settings.customDisplayName || currentUser?.displayName || '');
                    setShowNameModal(true);
                  }}
                  style={{ color: 'var(--label-secondary)', cursor: 'pointer' }}
                >
                  <Edit2 size={15} />
                </button>
              </div>
              <span style={{ fontSize: 13, color: 'var(--label-secondary)', display: 'block', marginTop: 3 }}>
                {currentUser ? currentUser.email : 'Local Guest Account (Not Signed In)'}
              </span>
            </div>

            {/* Gallery picker */}
            <input
              type="file"
              ref={avatarGalleryInputRef}
              accept="image/*"
              style={{ display: 'none' }}
              onChange={handleFilePickedForCrop}
            />
            {/* Camera capture */}
            <input
              type="file"
              ref={avatarCameraInputRef}
              accept="image/*"
              capture="user"
              style={{ display: 'none' }}
              onChange={handleFilePickedForCrop}
            />
          </div>
        </section>

        {/* Cloud Backup & Sync Section */}
        <section className="ios-grouped-section">
          <div className="ios-grouped-header">Cloud Backup & Sync</div>
          <div className="ios-grouped-card">
            {!currentUser ? (
              <button
                className="ios-grouped-row ios-press"
                onClick={onSignInClick}
                style={{ cursor: 'pointer' }}
              >
                <div className="ios-row-icon" style={{ background: 'var(--accent)' }}>
                  <UserIcon size={17} />
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 15, fontWeight: 600 }}>Sign in with Google</div>
                  <div style={{ fontSize: 12, color: 'var(--label-secondary)' }}>
                    Sync profile, watchlist & friends across Android, iOS & Web
                  </div>
                </div>
                <ChevronRight size={16} color="var(--label-tertiary)" />
              </button>
            ) : (
              <>
                <button
                  className="ios-grouped-row ios-press"
                  onClick={() => !isSyncing && onSyncToCloud()}
                  style={{ cursor: 'pointer' }}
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
                  style={{ cursor: 'pointer' }}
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
                  style={{ cursor: 'pointer' }}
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
                      Encrypts watchlist with your secret passphrase (AES-256-GCM)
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
                    style={{ cursor: 'pointer' }}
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
              </>
            )}
          </div>
          <div className="ios-grouped-footer">
            {currentUser
              ? settings.lastSyncedAt > 0
                ? `Last backed up ${new Date(settings.lastSyncedAt).toLocaleString()}`
                : 'Not synced yet'
              : 'Sign in to automatically sync watchlist, watch progress, and watch circle friends.'}
          </div>
        </section>

        {/* Account Actions Section */}
        {currentUser && (
          <section className="ios-grouped-section">
            <div className="ios-grouped-header">Session & Account</div>
            <div className="ios-grouped-card">
              <button
                className="ios-grouped-row ios-press"
                onClick={() => setShowSignOutModal(true)}
                style={{ color: 'var(--status-watching)', cursor: 'pointer' }}
              >
                <div className="ios-row-icon" style={{ background: 'rgba(255, 159, 10, 0.18)' }}>
                  <LogOut size={17} color="var(--status-watching)" />
                </div>
                <div style={{ flex: 1, fontSize: 15, fontWeight: 600 }}>Sign Out</div>
              </button>

              <button
                className="ios-grouped-row ios-press"
                onClick={() => {
                  setDeleteStep(1);
                  setDeleteLocalCheckbox(false);
                  setShowDeleteAccountModal(true);
                }}
                style={{ color: 'var(--destructive)', cursor: 'pointer' }}
              >
                <div className="ios-row-icon" style={{ background: 'rgba(255, 69, 58, 0.18)' }}>
                  <Trash2 size={17} color="var(--destructive)" />
                </div>
                <div style={{ flex: 1, fontSize: 15, fontWeight: 600 }}>
                  Delete Cloud Account & Data
                </div>
              </button>
            </div>
          </section>
        )}
      </div>

      {/* Profile Photo Action Sheet */}
      {showProfileSheet && (
        <div className="ios-modal-backdrop" onClick={() => setShowProfileSheet(false)}>
          <div className="ios-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="ios-sheet-handle" />
            <h3 style={{ fontSize: 17, fontWeight: 700, marginBottom: 4 }}>Profile Photo</h3>
            <p style={{ fontSize: 13, color: 'var(--label-secondary)', marginBottom: 14 }}>
              {currentUser
                ? 'Your profile photo is securely backed up to your Google account.'
                : 'Personalize your profile photo locally and in Watch Circle.'}
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {avatarSrc && (
                <button
                  className="ios-btn-secondary ios-press"
                  onClick={() => {
                    setShowProfileSheet(false);
                    setShowPhotoViewer(true);
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                    fontWeight: 600
                  }}
                >
                  <Eye size={17} />
                  <span>View Photo</span>
                </button>
              )}

              <button
                className="ios-btn-primary ios-press"
                onClick={() => {
                  setShowProfileSheet(false);
                  avatarGalleryInputRef.current?.click();
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                  fontWeight: 600
                }}
              >
                <ImageIcon size={17} />
                <span>Choose Photo</span>
              </button>

              <button
                className="ios-btn-secondary ios-press"
                onClick={() => {
                  setShowProfileSheet(false);
                  avatarCameraInputRef.current?.click();
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                  fontWeight: 600
                }}
              >
                <Camera size={17} />
                <span>Take Photo</span>
              </button>

              <button
                className="ios-btn-secondary ios-press"
                onClick={() => {
                  setShowProfileSheet(false);
                  setNameInput(settings.customDisplayName || currentUser?.displayName || '');
                  setShowNameModal(true);
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                  fontWeight: 600
                }}
              >
                <Edit2 size={17} />
                <span>Edit Display Name</span>
              </button>

              {settings.customProfileImageBase64 && (
                <button
                  className="ios-btn-secondary ios-press"
                  style={{
                    color: 'var(--destructive)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                    fontWeight: 600
                  }}
                  onClick={() => {
                    const next = { ...settings, customProfileImageBase64: '' };
                    onUpdateSettings({ customProfileImageBase64: '' });
                    if (currentUser) {
                      onSyncProfileOnly(next);
                    }
                    setShowProfileSheet(false);
                    onShowToast('Custom photo removed');
                  }}
                >
                  <Trash2 size={17} />
                  <span>Remove Profile Photo</span>
                </button>
              )}

              <button
                className="ios-btn-secondary ios-press"
                onClick={() => setShowProfileSheet(false)}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Interactive Move and Scale Cropper Modal */}
      {pendingCropImageSrc && (
        <ProfilePhotoCropperModal
          imageSrc={pendingCropImageSrc}
          onCropCompleted={handleCropCompleted}
          onClose={() => setPendingCropImageSrc(null)}
        />
      )}

      {/* Immersive Profile Photo Viewer Modal */}
      {showPhotoViewer && (
        <ProfilePhotoViewerModal
          displayName={effectiveDisplayName}
          photoSrc={avatarSrc}
          onClose={() => setShowPhotoViewer(false)}
        />
      )}

      {/* Display Name Modal */}
      {showNameModal && (
        <div className="ios-modal-backdrop" onClick={() => setShowNameModal(false)}>
          <div className="ios-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="ios-sheet-handle" />
            <h3 style={{ fontSize: 17, fontWeight: 700, marginBottom: 12 }}>Edit Display Name</h3>
            <input
              type="text"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder="Your name"
              maxLength={40}
              style={{
                width: '100%',
                padding: '12px 14px',
                borderRadius: 10,
                background: 'var(--bg-tertiary)',
                fontSize: 15,
                marginBottom: 12
              }}
            />
            <div style={{ display: 'flex', gap: 10 }}>
              <button
                className="ios-btn-primary ios-press"
                style={{ flex: 1 }}
                onClick={() => {
                  const trimmed = nameInput.trim();
                  const next = { ...settings, customDisplayName: trimmed };
                  onUpdateSettings({ customDisplayName: trimmed });
                  if (currentUser) {
                    onSyncProfileOnly(next);
                  }
                  setShowNameModal(false);
                  onShowToast('Display name saved');
                }}
              >
                Save
              </button>
              <button
                className="ios-btn-secondary ios-press"
                style={{ flex: 1 }}
                onClick={() => setShowNameModal(false)}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Sync Frequency Modal */}
      {showSyncFreqModal && (
        <div className="ios-modal-backdrop" onClick={() => setShowSyncFreqModal(false)}>
          <div className="ios-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="ios-sheet-handle" />
            <h3 style={{ fontSize: 17, fontWeight: 700, marginBottom: 12 }}>Auto-Sync Frequency</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {(['On Every Change', 'Daily', 'Manual Only'] as SyncFrequency[]).map((freq) => (
                <button
                  key={freq}
                  className={`ios-btn-secondary ios-press ${settings.syncFrequency === freq ? 'active' : ''}`}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '12px 16px',
                    borderColor: settings.syncFrequency === freq ? 'var(--accent)' : 'transparent'
                  }}
                  onClick={() => {
                    onUpdateSettings({ syncFrequency: freq });
                    setShowSyncFreqModal(false);
                    onShowToast(`Auto-sync set to ${freq}`);
                  }}
                >
                  <span style={{ fontSize: 15 }}>{freq}</span>
                  {settings.syncFrequency === freq && (
                    <span style={{ color: 'var(--accent)', fontWeight: 700 }}>✓</span>
                  )}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Backup Passphrase Modal */}
      {showPassphraseModal && (
        <div className="ios-modal-backdrop" onClick={() => setShowPassphraseModal(false)}>
          <div className="ios-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="ios-sheet-handle" />
            <h3 style={{ fontSize: 17, fontWeight: 700, marginBottom: 6 }}>
              End-to-End Backup Passphrase
            </h3>
            <p style={{ fontSize: 13, color: 'var(--label-secondary)', marginBottom: 12, lineHeight: 1.4 }}>
              Used to encrypt cloud backups and .moglog export files with AES-256-GCM. Moglog servers never store or transmit this passphrase.
            </p>
            <input
              type="password"
              value={passphraseInput}
              onChange={(e) => setPassphraseInput(e.target.value)}
              placeholder="Enter secure passphrase"
              style={{
                width: '100%',
                padding: '12px 14px',
                borderRadius: 10,
                background: 'var(--bg-tertiary)',
                fontSize: 15,
                marginBottom: 12
              }}
            />
            <div style={{ display: 'flex', gap: 10 }}>
              <button
                className="ios-btn-primary ios-press"
                style={{ flex: 1 }}
                onClick={() => {
                  setBackupPassphrase(passphraseInput);
                  onUpdateSettings({ encryptedCloudBackupEnabled: passphraseInput.length > 0 });
                  setShowPassphraseModal(false);
                  onShowToast(
                    passphraseInput.length > 0
                      ? 'Backup passphrase saved'
                      : 'Backup passphrase cleared'
                  );
                }}
              >
                Save Passphrase
              </button>
              <button
                className="ios-btn-secondary ios-press"
                style={{ flex: 1 }}
                onClick={() => setShowPassphraseModal(false)}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Sign Out Confirmation Modal */}
      {showSignOutModal && (
        <div className="ios-modal-backdrop" onClick={() => setShowSignOutModal(false)}>
          <div className="ios-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="ios-sheet-handle" />
            <h3 style={{ fontSize: 17, fontWeight: 700, marginBottom: 6 }}>Sign Out?</h3>
            <p style={{ fontSize: 13, color: 'var(--label-secondary)', marginBottom: 16 }}>
              Your watchlist will remain stored safely on this device. Cloud sync and Watch Circle activity will be paused until you sign back in.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <button
                className="ios-btn-secondary ios-press"
                style={{ color: 'var(--status-watching)', fontWeight: 700 }}
                onClick={() => {
                  setShowSignOutModal(false);
                  onSignOutClick();
                }}
              >
                Sign Out
              </button>
              <button
                className="ios-btn-secondary ios-press"
                onClick={() => setShowSignOutModal(false)}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2-Step Destructive Delete Account Modal */}
      {showDeleteAccountModal && (
        <div className="ios-modal-backdrop" onClick={() => setShowDeleteAccountModal(false)}>
          <div className="ios-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="ios-sheet-handle" />
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8, color: 'var(--destructive)' }}>
              <AlertTriangle size={22} />
              <h3 style={{ fontSize: 18, fontWeight: 800 }}>Delete Cloud Account</h3>
            </div>

            {deleteStep === 1 ? (
              <>
                <p style={{ fontSize: 13, color: 'var(--label-secondary)', marginBottom: 14, lineHeight: 1.45 }}>
                  This will permanently delete your Moglog cloud profile, backup records, and mutual Watch Circle links from Google Firestore.
                </p>
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    padding: '12px',
                    borderRadius: 10,
                    background: 'var(--bg-tertiary)',
                    marginBottom: 16,
                    cursor: 'pointer'
                  }}
                >
                  <input
                    type="checkbox"
                    checked={deleteLocalCheckbox}
                    onChange={(e) => setDeleteLocalCheckbox(e.target.checked)}
                    style={{ width: 18, height: 18, accentColor: 'var(--destructive)' }}
                  />
                  <span style={{ fontSize: 13, fontWeight: 500 }}>
                    Also delete local watchlist on this device
                  </span>
                </label>
                <div style={{ display: 'flex', gap: 10 }}>
                  <button
                    className="ios-btn-secondary ios-press"
                    style={{ flex: 1, color: 'var(--destructive)', fontWeight: 700 }}
                    onClick={() => setDeleteStep(2)}
                  >
                    Proceed to Confirmation
                  </button>
                  <button
                    className="ios-btn-secondary ios-press"
                    style={{ flex: 1 }}
                    onClick={() => setShowDeleteAccountModal(false)}
                  >
                    Cancel
                  </button>
                </div>
              </>
            ) : (
              <>
                <p style={{ fontSize: 13, color: 'var(--destructive)', marginBottom: 16, lineHeight: 1.45, fontWeight: 600 }}>
                  Are you absolutely certain? This action is irreversible. All your cloud data and friend connections will be removed.
                </p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <button
                    className="ios-btn-primary ios-press"
                    style={{ background: 'var(--destructive)', color: '#FFFFFF', fontWeight: 700 }}
                    onClick={() => {
                      setShowDeleteAccountModal(false);
                      onDeleteAccount(deleteLocalCheckbox);
                    }}
                  >
                    Permanently Delete Everything
                  </button>
                  <button
                    className="ios-btn-secondary ios-press"
                    onClick={() => setShowDeleteAccountModal(false)}
                  >
                    Cancel
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

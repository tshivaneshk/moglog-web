import React, { useRef, useState } from 'react';
import { AppSettings, Drama } from '../types/models';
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
  setTmdbCredential
} from '../services/storage';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  KeyRound,
  Lock,
  RefreshCw,
  Trash2,
  Upload
} from 'lucide-react';

interface AdvancedSettingsViewProps {
  dramas: Drama[];
  settings: AppSettings;
  onOpenRecycleBin: () => void;
  onClearMetadataCache: () => void;
  onMergeImportedDramas: (incoming: Drama[]) => {
    added: number;
    updated: number;
    skipped: number;
  };
  onTmdbKeyUpdated: () => void;
  onBack: () => void;
  onShowToast: (msg: string) => void;
}

export const AdvancedSettingsView: React.FC<AdvancedSettingsViewProps> = ({
  dramas,
  settings,
  onOpenRecycleBin,
  onClearMetadataCache,
  onMergeImportedDramas,
  onTmdbKeyUpdated,
  onBack,
  onShowToast
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [showTmdbModal, setShowTmdbModal] = useState(false);
  const [tmdbInput, setTmdbInput] = useState(getTmdbCredential());
  const [tmdbError, setTmdbError] = useState<string | null>(null);

  const [showExportModal, setShowExportModal] = useState(false);
  const [showEncryptExportModal, setShowEncryptExportModal] = useState(false);
  const [exportPassInput, setExportPassInput] = useState(getBackupPassphrase());

  const [pendingImportText, setPendingImportText] = useState<string | null>(null);
  const [decryptPassInput, setDecryptPassInput] = useState('');

  const deletedCount = dramas.filter((d) => d.isDeleted).length;
  const hasTmdbKey = getTmdbCredential().length > 0;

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

  const handleExportJson = () => {
    const payload = JSON.stringify(
      {
        version: 1,
        exportedAt: Date.now(),
        dramas
      },
      null,
      2
    );
    const dateStr = new Date().toISOString().slice(0, 10);
    downloadFile(payload, `moglog-backup-${dateStr}.json`, 'application/json');
    setShowExportModal(false);
    onShowToast(`Exported ${dramas.length} shows to JSON`);
  };

  const handleExportEncrypted = async () => {
    if (!exportPassInput) {
      onShowToast('Passphrase required for encrypted export');
      return;
    }
    try {
      const envelope = await encryptBackupEnvelope(
        JSON.stringify(dramas),
        exportPassInput
      );
      const dateStr = new Date().toISOString().slice(0, 10);
      downloadFile(
        JSON.stringify(envelope, null, 2),
        `moglog-backup-${dateStr}.moglog`,
        'application/octet-stream'
      );
      setShowEncryptExportModal(false);
      setShowExportModal(false);
      onShowToast(`Exported ${dramas.length} shows to encrypted .moglog`);
    } catch {
      onShowToast('Encryption failed');
    }
  };

  const handleFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const envelope = parseEnvelopeOrNull(text);
      if (envelope) {
        setPendingImportText(text);
        setDecryptPassInput(getBackupPassphrase());
        return;
      }
      const parsed = JSON.parse(text);
      const rawList = Array.isArray(parsed) ? parsed : parsed.dramas || [];
      const sanitized = sanitizeImportedDramas(rawList);
      if (sanitized.length === 0) {
        onShowToast('No valid dramas found in file');
        return;
      }
      const summary = onMergeImportedDramas(sanitized);
      onShowToast(
        `Imported: ${summary.added} added, ${summary.updated} updated, ${summary.skipped} skipped`
      );
    } catch {
      onShowToast('Invalid backup file');
    } finally {
      e.target.value = '';
    }
  };

  const handleDecryptImport = async () => {
    if (!pendingImportText) return;
    try {
      const envelope = parseEnvelopeOrNull(pendingImportText);
      if (!envelope) return;
      const decrypted = await decryptBackupEnvelope(envelope, decryptPassInput);
      const sanitized = sanitizeImportedDramas(decrypted);
      const summary = onMergeImportedDramas(sanitized);
      onShowToast(
        `Imported: ${summary.added} added, ${summary.updated} updated, ${summary.skipped} skipped`
      );
      setPendingImportText(null);
      setDecryptPassInput('');
    } catch {
      onShowToast('Incorrect passphrase or corrupted file');
    }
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
          <span style={{ fontSize: 17, fontWeight: 700 }}>Advanced & Storage</span>
          <div style={{ width: 68 }} />
        </div>
      </div>

      <div className="settings-container">
        {/* Backup & Migration Section */}
        <section className="ios-grouped-section">
          <div className="ios-grouped-header">Backup & File Migration</div>
          <div className="ios-grouped-card">
            <button
              className="ios-grouped-row ios-press"
              onClick={() => setShowExportModal(true)}
              style={{ cursor: 'pointer' }}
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
              style={{ cursor: 'pointer' }}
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
          </div>
          <input
            type="file"
            ref={fileInputRef}
            accept=".json,.moglog,application/json,application/octet-stream"
            style={{ display: 'none' }}
            onChange={handleFilePicked}
          />
        </section>

        {/* Storage & Maintenance */}
        <section className="ios-grouped-section">
          <div className="ios-grouped-header">Storage & Maintenance</div>
          <div className="ios-grouped-card">
            <button className="ios-grouped-row ios-press" onClick={onOpenRecycleBin} style={{ cursor: 'pointer' }}>
              <div className="ios-row-icon" style={{ background: 'var(--destructive)' }}>
                <Trash2 size={17} />
              </div>
              <div style={{ flex: 1, fontSize: 15 }}>Recycle Bin</div>
              <span style={{ fontSize: 14, color: 'var(--label-secondary)' }}>
                {deletedCount} {deletedCount === 1 ? 'show' : 'shows'}
              </span>
              <ChevronRight size={16} color="var(--label-tertiary)" />
            </button>

            <button
              className="ios-grouped-row ios-press"
              onClick={() => {
                onClearMetadataCache();
                onShowToast('Metadata cache cleared');
              }}
              style={{ cursor: 'pointer' }}
            >
              <div className="ios-row-icon" style={{ background: 'var(--status-watching)' }}>
                <RefreshCw size={17} />
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 15 }}>Clear Metadata Cache</div>
                <div style={{ fontSize: 12, color: 'var(--label-secondary)' }}>
                  Refresh cached TMDB details, posters & casts
                </div>
              </div>
            </button>
          </div>
        </section>

        {/* TMDB Integration */}
        <section className="ios-grouped-section">
          <div className="ios-grouped-header">The Movie Database (TMDB) API</div>
          <div className="ios-grouped-card">
            <button
              className="ios-grouped-row ios-press"
              onClick={() => {
                setTmdbInput(getTmdbCredential());
                setTmdbError(null);
                setShowTmdbModal(true);
              }}
              style={{ cursor: 'pointer' }}
            >
              <div className="ios-row-icon" style={{ background: 'var(--status-planned)' }}>
                <KeyRound size={17} />
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 15 }}>TMDB API Key / Access Token</div>
                <div style={{ fontSize: 12, color: 'var(--label-secondary)' }}>
                  {hasTmdbKey ? 'Configured & Active' : 'Not configured (Required for Discover)'}
                </div>
              </div>
              <span style={{ fontSize: 14, color: hasTmdbKey ? 'var(--accent)' : 'var(--destructive)' }}>
                {hasTmdbKey ? 'Active' : 'Missing'}
              </span>
              <ChevronRight size={16} color="var(--label-tertiary)" />
            </button>
          </div>
          <div className="ios-grouped-footer">
            Your TMDB API key is securely stored in local browser IndexedDB and never transmitted to Moglog servers.
          </div>
        </section>
      </div>

      {/* Export Format Modal */}
      {showExportModal && (
        <div className="ios-modal-backdrop" onClick={() => setShowExportModal(false)}>
          <div className="ios-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="ios-sheet-handle" />
            <h3 style={{ fontSize: 17, fontWeight: 700, marginBottom: 12 }}>Export Format</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <button
                className="ios-btn-primary ios-press"
                onClick={() => {
                  setShowExportModal(false);
                  setShowEncryptExportModal(true);
                }}
              >
                <Lock size={16} /> Encrypted .moglog (AES-256-GCM)
              </button>
              <button
                className="ios-btn-secondary ios-press"
                onClick={handleExportJson}
              >
                Plain JSON Backup
              </button>
              <button
                className="ios-btn-secondary ios-press"
                onClick={() => setShowExportModal(false)}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Encrypted Export Passphrase Modal */}
      {showEncryptExportModal && (
        <div className="ios-modal-backdrop" onClick={() => setShowEncryptExportModal(false)}>
          <div className="ios-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="ios-sheet-handle" />
            <h3 style={{ fontSize: 17, fontWeight: 700, marginBottom: 6 }}>
              Set Export Passphrase
            </h3>
            <p style={{ fontSize: 13, color: 'var(--label-secondary)', marginBottom: 12 }}>
              Choose a passphrase to encrypt your .moglog backup file. You will need this passphrase to restore it.
            </p>
            <input
              type="password"
              value={exportPassInput}
              onChange={(e) => setExportPassInput(e.target.value)}
              placeholder="Enter encryption passphrase"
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
                onClick={handleExportEncrypted}
              >
                Export Encrypted
              </button>
              <button
                className="ios-btn-secondary ios-press"
                style={{ flex: 1 }}
                onClick={() => setShowEncryptExportModal(false)}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Decrypt Import Modal */}
      {pendingImportText && (
        <div className="ios-modal-backdrop" onClick={() => setPendingImportText(null)}>
          <div className="ios-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="ios-sheet-handle" />
            <h3 style={{ fontSize: 17, fontWeight: 700, marginBottom: 6 }}>
              Decrypt .moglog Backup
            </h3>
            <p style={{ fontSize: 13, color: 'var(--label-secondary)', marginBottom: 12 }}>
              This backup file is encrypted with AES-256-GCM. Enter the passphrase used during export.
            </p>
            <input
              type="password"
              value={decryptPassInput}
              onChange={(e) => setDecryptPassInput(e.target.value)}
              placeholder="Enter backup passphrase"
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
                onClick={handleDecryptImport}
              >
                Decrypt & Import
              </button>
              <button
                className="ios-btn-secondary ios-press"
                style={{ flex: 1 }}
                onClick={() => setPendingImportText(null)}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TMDB API Key Modal */}
      {showTmdbModal && (
        <div className="ios-modal-backdrop" onClick={() => setShowTmdbModal(false)}>
          <div className="ios-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="ios-sheet-handle" />
            <h3 style={{ fontSize: 17, fontWeight: 700, marginBottom: 6 }}>
              TMDB API Key / Token
            </h3>
            <p style={{ fontSize: 13, color: 'var(--label-secondary)', marginBottom: 12, lineHeight: 1.4 }}>
              Enter your TMDB v3 API Key (32 hex characters) or v4 Read Access Token (JWT starting with eyJ).
            </p>
            <input
              type="text"
              value={tmdbInput}
              onChange={(e) => {
                setTmdbInput(e.target.value);
                setTmdbError(null);
              }}
              placeholder="Paste TMDB API Key or Access Token"
              style={{
                width: '100%',
                padding: '12px 14px',
                borderRadius: 10,
                background: 'var(--bg-tertiary)',
                fontSize: 14,
                marginBottom: 8
              }}
            />
            {tmdbError && (
              <div style={{ fontSize: 12, color: 'var(--destructive)', marginBottom: 10 }}>
                {tmdbError}
              </div>
            )}
            <div style={{ display: 'flex', gap: 10, marginTop: 4 }}>
              <button
                className="ios-btn-primary ios-press"
                style={{ flex: 1 }}
                onClick={() => {
                  const val = tmdbInput.trim();
                  if (val.length > 0 && !isValidTmdbCredential(val)) {
                    setTmdbError('Invalid key format. Expected 32-char hex key or v4 JWT token.');
                    return;
                  }
                  setTmdbCredential(val);
                  onTmdbKeyUpdated();
                  setShowTmdbModal(false);
                  onShowToast(val.length > 0 ? 'TMDB API credential updated' : 'TMDB key cleared');
                }}
              >
                Save Key
              </button>
              <button
                className="ios-btn-secondary ios-press"
                style={{ flex: 1 }}
                onClick={() => setShowTmdbModal(false)}
              >
                Cancel
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 14 }}>
              <a
                href="https://moglog-instructions.vercel.app/obtain-api-key"
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  fontSize: 12.5,
                  color: 'var(--accent)',
                  fontWeight: 600,
                  textDecoration: 'none'
                }}
              >
                <ExternalLink size={13} />
                <span>How to Obtain Your API Key (7-Step Guide)</span>
              </a>
              <a
                href="https://www.themoviedb.org/settings/api"
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  fontSize: 12,
                  color: 'var(--label-secondary)',
                  textDecoration: 'none'
                }}
              >
                <ExternalLink size={12} />
                <span>Open TMDB API Settings directly</span>
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

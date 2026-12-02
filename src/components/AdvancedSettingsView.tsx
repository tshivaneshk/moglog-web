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
import { syncTmdbCredentialToCloud } from '../services/firebase';
import { fetchDramaById, searchTmdbShows } from '../services/tmdb';
import {
  Bookmark,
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
  const csvInputRef = useRef<HTMLInputElement>(null);
  const [isImportingCsv, setIsImportingCsv] = useState(false);

  const [showTmdbModal, setShowTmdbModal] = useState(false);
  const [tmdbInput, setTmdbInput] = useState(getTmdbCredential());
  const [tmdbError, setTmdbError] = useState<string | null>(null);

  const [showExportModal, setShowExportModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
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

  const handleExportCsv = () => {
    const active = dramas.filter((d) => !d.isDeleted);
    const escapeCsv = (val: string | number) => {
      const s = String(val ?? '');
      if (s.includes(',') || s.includes('"') || s.includes('\n')) {
        return `"${s.replace(/"/g, '""')}"`;
      }
      return s;
    };
    const header = 'title,tmdb_id,status,episodes_watched,season,rating';
    const rows = active.map((d) =>
      [
        escapeCsv(d.title),
        d.id,
        escapeCsv(d.status),
        d.episodesWatched || 0,
        d.currentSeason || 1,
        d.myRating || 0
      ].join(',')
    );
    const csvContent = [header, ...rows].join('\n');
    const dateStr = new Date().toISOString().slice(0, 10);
    downloadFile(csvContent, `moglog-watchlist-${dateStr}.csv`, 'text/csv;charset=utf-8');
    setShowExportModal(false);
    onShowToast(`Exported ${active.length} shows to CSV`);
  };

  const parseAndImportCsv = async (rawCsv: string) => {
    const lines = rawCsv
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) {
      onShowToast('CSV file contains no show rows');
      return;
    }

    const splitCsvRow = (row: string): string[] => {
      const result: string[] = [];
      let current = '';
      let inQuotes = false;
      for (let i = 0; i < row.length; i++) {
        const ch = row[i];
        if (ch === '"') {
          inQuotes = !inQuotes;
        } else if ((ch === ',' || ch === ';') && !inQuotes) {
          result.push(current.trim().replace(/^"|"$/g, ''));
          current = '';
        } else {
          current += ch;
        }
      }
      result.push(current.trim().replace(/^"|"$/g, ''));
      return result;
    };

    const headers = splitCsvRow(lines[0]).map((h) => h.toLowerCase());
    const findIdx = (names: string[]) => headers.findIndex((h) => names.includes(h));

    const titleIdx = Math.max(
      0,
      findIdx(['title', 'show_title', 'series_title', 'name', 'show', 'tv_show_name', 'series'])
    );
    const tmdbIdx = findIdx(['tmdb_id', 'tmdbid', 'tmdb', 'show_tmdb_id', 'id']);
    const statusIdx = findIdx(['status', 'watch_status', 'state', 'list']);
    const episodesIdx = findIdx([
      'episodes_watched',
      'watched_episodes',
      'episodes',
      'episode_number',
      'episode',
      'plays'
    ]);
    const seasonIdx = findIdx(['season', 'season_number', 'current_season']);
    const ratingIdx = findIdx(['rating', 'my_rating', 'user_rating', 'score']);

    interface AggRow {
      title: string;
      tmdbId: number;
      status: 'Watching' | 'Planned' | 'Done';
      episodesWatched: number;
      maxSeason: number;
      rating: number;
      rowCount: number;
    }

    const grouped = new Map<string, AggRow>();
    for (let i = 1; i < lines.length; i++) {
      const cols = splitCsvRow(lines[i]);
      const rawTitle = (cols[titleIdx] || '').trim();
      if (!rawTitle) continue;
      const key = rawTitle.toLowerCase();
      const agg = grouped.get(key) || {
        title: rawTitle,
        tmdbId: 0,
        status: 'Watching' as const,
        episodesWatched: 0,
        maxSeason: 1,
        rating: 0,
        rowCount: 0
      };
      agg.rowCount++;

      if (tmdbIdx >= 0) {
        const parsedId = parseInt(cols[tmdbIdx] || '0', 10);
        if (parsedId > 0) agg.tmdbId = parsedId;
      }
      if (statusIdx >= 0) {
        const rawSt = (cols[statusIdx] || '').toLowerCase();
        if (rawSt.includes('done') || rawSt.includes('complet') || rawSt.includes('finish')) {
          agg.status = 'Done';
        } else if (
          rawSt.includes('plan') ||
          rawSt.includes('watchlist') ||
          rawSt.includes('to watch')
        ) {
          agg.status = 'Planned';
        } else {
          agg.status = 'Watching';
        }
      }
      if (episodesIdx >= 0) {
        const epVal = parseInt(cols[episodesIdx] || '0', 10) || 0;
        if (epVal > agg.episodesWatched) agg.episodesWatched = epVal;
      }
      if (seasonIdx >= 0) {
        const sVal = parseInt(cols[seasonIdx] || '1', 10) || 1;
        if (sVal > agg.maxSeason) agg.maxSeason = sVal;
      }
      if (ratingIdx >= 0) {
        const rVal = parseFloat(cols[ratingIdx] || '0') || 0;
        if (rVal > 0) {
          agg.rating =
            rVal <= 5 && !headers[ratingIdx].includes('10')
              ? rVal * 2
              : Math.min(10, Math.max(0, rVal));
        }
      }
      grouped.set(key, agg);
    }

    setIsImportingCsv(true);
    onShowToast(`Importing ${grouped.size} shows from CSV...`);
    try {
      const now = Date.now();
      const hasKey = getTmdbCredential().length > 0;
      let tmdbLookups = 0;
      const constructed: Drama[] = [];

      for (const [, item] of grouped) {
        const effectiveEps =
          item.episodesWatched > 0 ? item.episodesWatched : item.rowCount > 1 ? item.rowCount : 0;

        let resolved: Drama | null = null;
        if (hasKey && tmdbLookups < 35) {
          tmdbLookups++;
          try {
            if (item.tmdbId > 0) {
              resolved = await fetchDramaById(item.tmdbId);
            } else {
              const results = await searchTmdbShows(item.title);
              resolved = results[0] || null;
            }
          } catch {
            resolved = null;
          }
        }

        const hashId =
          Math.abs(
            Array.from(item.title.toLowerCase()).reduce(
              (acc, ch) => (acc * 31 + ch.charCodeAt(0)) | 0,
              7
            )
          ) || 1;
        const finalId = resolved?.id || (item.tmdbId > 0 ? item.tmdbId : hashId);

        const finalStatus: 'Watching' | 'Planned' | 'Done' =
          resolved && resolved.totalEpisodes > 0 && effectiveEps >= resolved.totalEpisodes
            ? 'Done'
            : item.status;

        constructed.push({
          id: finalId,
          title: resolved?.title || item.title,
          overview: resolved?.overview || '',
          posterPath: resolved?.posterPath || '',
          rating: resolved?.rating || 0,
          status: finalStatus,
          episodesWatched: effectiveEps,
          totalEpisodes: resolved?.totalEpisodes || 0,
          currentSeason: Math.max(1, item.maxSeason),
          currentEpisode: effectiveEps,
          totalSeasons: resolved?.totalSeasons || 0,
          releaseYear: resolved?.releaseYear || 0,
          genres: resolved?.genres || '',
          myRating: item.rating,
          notes: '',
          tags: '',
          isDeleted: false,
          deletedAt: 0,
          addedAt: now,
          updatedAt: now,
          completedAt: finalStatus === 'Done' ? now : 0
        });
      }

      const summary = onMergeImportedDramas(constructed);
      onShowToast(
        `CSV Imported: ${summary.added} added, ${summary.updated} updated, ${summary.skipped} skipped`
      );
    } finally {
      setIsImportingCsv(false);
    }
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
      if (file.name.toLowerCase().endsWith('.csv')) {
        await parseAndImportCsv(text);
        return;
      }
      const envelope = parseEnvelopeOrNull(text);
      if (envelope) {
        setPendingImportText(text);
        setDecryptPassInput(getBackupPassphrase());
        return;
      }
      onShowToast('Unsupported format. Please select an encrypted .moglog or CSV file.');
    } catch {
      onShowToast('Invalid backup file');
    } finally {
      e.target.value = '';
    }
  };

  const handleCsvPicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      await parseAndImportCsv(text);
    } catch {
      onShowToast('Failed to parse CSV file');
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
      const parsed: unknown = JSON.parse(decrypted);
      const rawArray = Array.isArray(parsed)
        ? parsed
        : parsed && typeof parsed === 'object' && Array.isArray((parsed as { dramas?: unknown }).dramas)
          ? (parsed as { dramas: unknown[] }).dramas
          : [];
      const sanitized = sanitizeImportedDramas(rawArray);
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
                  Save as encrypted .moglog or CSV spreadsheet (compatible with Android app)
                </div>
              </div>
              <ChevronRight size={16} color="var(--label-tertiary)" />
            </button>

            <button
              className="ios-grouped-row ios-press"
              onClick={() => setShowImportModal(true)}
              disabled={isImportingCsv}
              style={{ cursor: 'pointer', opacity: isImportingCsv ? 0.6 : 1 }}
            >
              <div className="ios-row-icon" style={{ background: 'var(--status-planned)' }}>
                <Upload size={17} />
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 15 }}>
                  {isImportingCsv ? 'Importing CSV...' : 'Import Library Backup'}
                </div>
                <div style={{ fontSize: 12, color: 'var(--label-secondary)' }}>
                  Merge shows from encrypted .moglog or CSV spreadsheet
                </div>
              </div>
              <ChevronRight size={16} color="var(--label-tertiary)" />
            </button>
          </div>
          <input
            type="file"
            ref={fileInputRef}
            accept=".moglog,.csv,application/octet-stream,text/csv"
            style={{ display: 'none' }}
            onChange={handleFilePicked}
          />
          <input
            type="file"
            ref={csvInputRef}
            accept=".csv,text/csv,text/comma-separated-values,text/plain"
            style={{ display: 'none' }}
            onChange={handleCsvPicked}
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
          <div className="ios-sheet" role="dialog" aria-modal="true" aria-label="Export format" onClick={(e) => e.stopPropagation()}>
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
                <Lock size={16} /> Encrypted .moglog Backup
              </button>
              <button
                className="ios-btn-secondary ios-press"
                onClick={handleExportCsv}
              >
                CSV Spreadsheet (.csv)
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

      {/* Import Format Modal */}
      {showImportModal && (
        <div className="ios-modal-backdrop" onClick={() => setShowImportModal(false)}>
          <div className="ios-sheet" role="dialog" aria-modal="true" aria-label="Import library backup" onClick={(e) => e.stopPropagation()}>
            <div className="ios-sheet-handle" />
            <h3 style={{ fontSize: 17, fontWeight: 700, marginBottom: 4 }}>Import Library Backup</h3>
            <p style={{ fontSize: 13, color: 'var(--label-secondary)', marginBottom: 14 }}>
              Choose an encrypted .moglog backup file or a CSV spreadsheet (supports TV Time and Trakt exports).
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <button
                className="ios-btn-primary ios-press"
                onClick={() => {
                  setShowImportModal(false);
                  fileInputRef.current?.click();
                }}
              >
                <Lock size={16} /> Import Encrypted (.moglog)
              </button>
              <button
                className="ios-btn-secondary ios-press"
                onClick={() => {
                  setShowImportModal(false);
                  csvInputRef.current?.click();
                }}
              >
                <Bookmark size={16} /> Import CSV / TV Time / Trakt (.csv)
              </button>
              <button
                className="ios-btn-secondary ios-press"
                onClick={() => setShowImportModal(false)}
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
          <div className="ios-sheet" role="dialog" aria-modal="true" aria-label="Set export passphrase" onClick={(e) => e.stopPropagation()}>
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
          <div className="ios-sheet" role="dialog" aria-modal="true" aria-label="Decrypt backup" onClick={(e) => e.stopPropagation()}>
            <div className="ios-sheet-handle" />
            <h3 style={{ fontSize: 17, fontWeight: 700, marginBottom: 6 }}>
              Decrypt .moglog Backup
            </h3>
            <p style={{ fontSize: 13, color: 'var(--label-secondary)', marginBottom: 12 }}>
              This backup file is encrypted. Enter the passphrase used during export.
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
          <div className="ios-sheet" role="dialog" aria-modal="true" aria-label="TMDB API key" onClick={(e) => e.stopPropagation()}>
            <div className="ios-sheet-handle" />
            <h3 style={{ fontSize: 17, fontWeight: 700, marginBottom: 6 }}>
              TMDB API Key / Token
            </h3>
            <p style={{ fontSize: 13, color: 'var(--label-secondary)', marginBottom: 12, lineHeight: 1.4 }}>
              Enter your personal TMDB API Key or Read Access Token to load show artwork and details.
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
                  void syncTmdbCredentialToCloud(val).catch(() => {});
                  onTmdbKeyUpdated();
                  setShowTmdbModal(false);
                  onShowToast(
                    val.length > 0
                      ? 'TMDB API credential saved & synced'
                      : 'TMDB key cleared'
                  );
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

import React, { useState } from 'react';
import { Drama } from '../types/models';
import { isValidTmdbCredential } from '../services/cryptoEnvelope';
import { setTmdbCredential } from '../services/storage';
import { ReelScene } from './ReelScene';
import { formatCompactEp } from '../services/motion';
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  RotateCcw,
  Shield,
  Trash2,
  User
} from 'lucide-react';

export const OnboardingView: React.FC<{
  onSignInClick: () => void;
  isSignedIn: boolean;
  signedInEmail?: string | null;
  onFinish: () => void;
}> = ({ onSignInClick, isSignedIn, signedInEmail, onFinish }) => {
  const [step, setStep] = useState(0);
  const [keyInput, setKeyInput] = useState('');
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="onboarding-stage">
      <main className="onboarding-column">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 11,
            marginBottom: 32
          }}
        >
          <img
            src="/Logo2.png"
            alt="Moglog"
            style={{
              width: 34,
              height: 34,
              borderRadius: 9,
              border: '1px solid var(--separator-strong)',
              objectFit: 'cover'
            }}
          />
          <span
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: 11,
              letterSpacing: '0.16em',
              textTransform: 'uppercase',
              color: 'var(--label-secondary)'
            }}
          >
            MOGLOG · SCREENING ROOM
          </span>
        </div>

        <div
          className="onboarding-steps"
          role="group"
          aria-label={`Onboarding step ${step + 1} of 3`}
        >
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className={`onboarding-step-seg ${
                step === i ? 'active' : step > i ? 'done' : ''
              }`}
              aria-hidden="true"
            />
          ))}
          <span
            style={{
              marginLeft: 8,
              fontFamily: 'var(--font-mono)',
              fontSize: 11,
              letterSpacing: '0.1em',
              color: 'var(--label-tertiary)'
            }}
          >
            0{step + 1} / 03
          </span>
        </div>

        {step === 0 && (
          <>
            <h1 className="onboarding-headline">
              Every show you love, <em>kept private.</em>
            </h1>
            <p className="onboarding-lede">
              A personal cinema archive for television, K-dramas, and anime. Local-first storage,
              timecode episode tracking, and zero-knowledge encrypted sync across Web, Android, and
              iPhone.
            </p>
            <div className="onboarding-trust">
              E2E ENCRYPTED · AES-256-GCM · NO TRACKING
            </div>

            <div style={{ display: 'flex', gap: 12, marginTop: 32, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="ios-btn-primary ios-press"
                onClick={() => setStep(1)}
                style={{ width: 'auto', minWidth: 200 }}
              >
                <span>Begin setup</span>
                <ArrowRight size={16} aria-hidden="true" />
              </button>
            </div>
          </>
        )}

        {step === 1 && (
          <>
            <h1 className="onboarding-headline">
              Connect your <em>screening key.</em>
            </h1>
            <p className="onboarding-lede">
              Paste your personal TMDB API Key (32-character hex) or v4 Read Access Token (JWT) to
              load artwork, seasons, cast credits, and regional streaming links. It is sealed
              locally on this device and never uploaded to cloud servers.
            </p>

            <div style={{ marginTop: 22, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <input
                type="password"
                aria-label="TMDB API key or v4 JWT token"
                value={keyInput}
                onChange={(e) => {
                  setKeyInput(e.target.value);
                  setError(null);
                }}
                placeholder="32-char v3 API key or eyJ… v4 token"
                style={{
                  height: 52,
                  padding: '0 16px',
                  borderRadius: 'var(--radius-btn)',
                  background: 'var(--bg-secondary)',
                  border: `1px solid ${error ? 'var(--destructive)' : 'var(--separator-strong)'}`,
                  fontFamily: 'var(--font-mono)',
                  fontSize: 13.5,
                  color: 'var(--label-primary)',
                  width: '100%'
                }}
              />
              {error && (
                <div
                  role="alert"
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: 12,
                    color: 'var(--destructive)'
                  }}
                >
                  {error}
                </div>
              )}
            </div>

            <div className="onboarding-trust">
              SEALED ON DEVICE · INDEXEDDB DEVICE KEY · ZERO TELEMETRY
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                marginTop: 28,
                flexWrap: 'wrap'
              }}
            >
              <button
                type="button"
                className="ios-btn-secondary ios-press"
                onClick={() => setStep(0)}
                aria-label="Back to step 1"
                style={{ width: 'auto', padding: '0 16px' }}
              >
                <ArrowLeft size={16} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="ios-btn-primary ios-press"
                style={{ flex: 1, minWidth: 200 }}
                onClick={() => {
                  if (keyInput.trim()) {
                    if (!isValidTmdbCredential(keyInput.trim())) {
                      setError('Enter a valid 32-character v3 API key or v4 JWT token.');
                      return;
                    }
                    setTmdbCredential(keyInput.trim());
                  }
                  setStep(2);
                }}
              >
                <span>{keyInput.trim() ? 'Save key & continue' : 'Skip for now'}</span>
                <ArrowRight size={16} aria-hidden="true" />
              </button>
            </div>

            <a
              href="https://moglog-instructions.vercel.app/obtain-api-key"
              target="_blank"
              rel="noopener noreferrer"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                marginTop: 16,
                fontFamily: 'var(--font-mono)',
                fontSize: 12,
                color: 'var(--accent)',
                textDecoration: 'none',
                width: 'fit-content'
              }}
            >
              <span>How to get a free TMDB API key</span>
              <ExternalLink size={13} aria-hidden="true" />
            </a>
          </>
        )}

        {step === 2 && (
          <>
            <h1 className="onboarding-headline">
              Sync across <em>every screen.</em>
            </h1>
            <p className="onboarding-lede">
              Sign in with the Google account you use on Android or iPhone to restore encrypted
              cloud backups and join friends in Watch Circle, or stay completely local.
            </p>

            <div style={{ marginTop: 22 }}>
              {isSignedIn ? (
                <div
                  style={{
                    padding: '13px 16px',
                    borderRadius: 'var(--radius-btn)',
                    background: 'var(--accent-subtle)',
                    border: '1px solid var(--accent)',
                    color: 'var(--accent)',
                    fontFamily: 'var(--font-mono)',
                    fontSize: 12.5,
                    fontWeight: 500
                  }}
                >
                  SIGNED IN · {signedInEmail}
                </div>
              ) : (
                <button
                  type="button"
                  className="ios-btn-secondary ios-press"
                  onClick={onSignInClick}
                >
                  Sign in with Google
                </button>
              )}
            </div>

            <div className="onboarding-trust">
              PBKDF2-SHA256 · 600,000 ITERATIONS · ANDROID &amp; IOS COMPATIBLE
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                marginTop: 28,
                flexWrap: 'wrap'
              }}
            >
              <button
                type="button"
                className="ios-btn-secondary ios-press"
                onClick={() => setStep(1)}
                aria-label="Back to step 2"
                style={{ width: 'auto', padding: '0 16px' }}
              >
                <ArrowLeft size={16} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="ios-btn-primary ios-press"
                style={{ flex: 1, minWidth: 200 }}
                onClick={onFinish}
              >
                <span>Enter Screening Room</span>
                <ArrowRight size={16} aria-hidden="true" />
              </button>
            </div>
          </>
        )}
      </main>

      <div className="onboarding-reel-layer" aria-hidden="true">
        <ReelScene />
      </div>
    </div>
  );
};

export const RecycleBinView: React.FC<{
  deletedDramas: Drama[];
  onBack: () => void;
  onRestore: (drama: Drama) => void;
  onDeletePermanently: (drama: Drama) => void;
  onEmptyBin: () => void;
}> = ({ deletedDramas, onBack, onRestore, onDeletePermanently, onEmptyBin }) => {
  return (
    <div className="ios-page settings-view">
      <header className="ios-header">
        <div className="ios-header-content">
          <div className="ios-header-top">
            <button
              type="button"
              className="ios-circle-btn ios-press"
              onClick={onBack}
              aria-label="Back to Advanced Settings"
            >
              <ChevronLeft size={18} aria-hidden="true" />
            </button>
            <span className="ios-inline-title">Recycle Bin</span>
            {deletedDramas.length > 0 ? (
              <button
                type="button"
                className="ios-press"
                onClick={onEmptyBin}
                style={{
                  color: 'var(--destructive)',
                  fontFamily: 'var(--font-mono)',
                  fontSize: 12,
                  fontWeight: 600,
                  minHeight: 40,
                  padding: '0 10px'
                }}
              >
                EMPTY ALL
              </button>
            ) : (
              <span style={{ width: 40 }} />
            )}
          </div>
        </div>
      </header>

      <div className="screen-body settings-container">
        {deletedDramas.length === 0 ? (
          <div
            className="ios-card"
            style={{
              textAlign: 'center',
              padding: '48px 24px',
              color: 'var(--label-secondary)'
            }}
          >
            <div className="header-eyebrow" style={{ marginBottom: 8 }}>
              00 DELETED TITLES
            </div>
            <p style={{ fontSize: 14, lineHeight: 1.55 }}>
              Recycle Bin is empty. Removed series stay recoverable here for 30 days before
              automatic purge.
            </p>
          </div>
        ) : (
          <div className="ios-grouped-card">
            {deletedDramas.map((drama) => (
              <div key={drama.id} className="ios-grouped-row">
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 15, fontWeight: 600 }}>{drama.title}</div>
                  <div
                    style={{
                      fontFamily: 'var(--font-mono)',
                      fontSize: 11.5,
                      color: 'var(--label-secondary)',
                      marginTop: 2
                    }}
                  >
                    {drama.status.toUpperCase()} ·{' '}
                    {formatCompactEp(drama.episodesWatched, drama.totalEpisodes)}
                  </div>
                </div>
                <button
                  type="button"
                  className="ios-circle-btn ios-press"
                  title="Restore"
                  aria-label={`Restore ${drama.title}`}
                  onClick={() => onRestore(drama)}
                  style={{ color: 'var(--accent)' }}
                >
                  <RotateCcw size={16} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="ios-circle-btn ios-press"
                  title="Delete permanently"
                  aria-label={`Delete ${drama.title} permanently`}
                  onClick={() => onDeletePermanently(drama)}
                  style={{ color: 'var(--destructive)' }}
                >
                  <Trash2 size={16} aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export const PrivacyView: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  return (
    <div className="ios-page privacy-view">
      <header className="ios-header">
        <div className="ios-header-content">
          <div className="ios-header-top">
            <button
              type="button"
              className="ios-circle-btn ios-press"
              onClick={onBack}
              aria-label="Back to Settings"
            >
              <ChevronLeft size={18} aria-hidden="true" />
            </button>
            <span className="ios-inline-title">Privacy Architecture</span>
            <span style={{ width: 40 }} />
          </div>
        </div>
      </header>

      <div className="screen-body settings-container">
        <div className="ios-card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="ios-row-icon" aria-hidden="true">
              <Shield size={18} />
            </div>
            <div>
              <div className="header-eyebrow" style={{ margin: 0 }}>
                SECURITY SPECIFICATION
              </div>
              <h2
                style={{
                  fontFamily: 'var(--font-display)',
                  fontSize: 28,
                  lineHeight: 1.08,
                  marginTop: 2
                }}
              >
                Zero-Knowledge Storage &amp; Sync
              </h2>
            </div>
          </div>

          <p style={{ fontSize: 14, color: 'var(--label-secondary)', lineHeight: 1.6 }}>
            1. <strong style={{ color: 'var(--label-primary)' }}>E2E Cloud &amp; File Envelope (AES-256-GCM):</strong>{' '}
            Cloud backups and <code>.moglog</code> archives use Web Crypto (<code>SubtleCrypto</code>)
            with <code>PBKDF2-HMAC-SHA256</code> (600,000 iterations), a 16-byte random salt, 12-byte
            IV, and Authenticated Additional Data (<code>moglog-backup:v1:uid=&lt;uid&gt;</code>) —
            binary-compatible with Moglog on Android and iOS.
          </p>
          <p style={{ fontSize: 14, color: 'var(--label-secondary)', lineHeight: 1.6 }}>
            2. <strong style={{ color: 'var(--label-primary)' }}>Sealed Local Vault (IndexedDB):</strong>{' '}
            Your TMDB credential and backup passphrase are never kept in plaintext{' '}
            <code>localStorage</code>. They are encrypted with a non-extractable Web Crypto{' '}
            <code>CryptoKey</code> in IndexedDB, with optional Passcode Vault key wrapping and
            exponential brute-force lockout.
          </p>
          <p style={{ fontSize: 14, color: 'var(--label-secondary)', lineHeight: 1.6 }}>
            3. <strong style={{ color: 'var(--label-primary)' }}>Strict Browser Hardening:</strong>{' '}
            Self-hosted typography (zero third-party font requests), strict{' '}
            <code>Content-Security-Policy</code>, <code>HSTS</code>,{' '}
            <code>frame-ancestors &apos;none&apos;</code>, and schema validation on every imported
            record.
          </p>
        </div>
      </div>
    </div>
  );
};

export const AboutView: React.FC<{
  onBack: () => void;
  onOpenPrivacy: () => void;
}> = ({ onBack, onOpenPrivacy }) => {
  return (
    <div className="ios-page settings-view">
      <header className="ios-header">
        <div className="ios-header-content">
          <div className="ios-header-top">
            <button
              type="button"
              className="ios-circle-btn ios-press"
              onClick={onBack}
              aria-label="Back to Settings"
            >
              <ChevronLeft size={18} aria-hidden="true" />
            </button>
            <span className="ios-inline-title">About</span>
            <span style={{ width: 40 }} />
          </div>
        </div>
      </header>

      <div className="screen-body settings-container" style={{ gap: 22 }}>
        <div
          style={{
            textAlign: 'center',
            padding: '18px 0 6px',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 6
          }}
        >
          <div className="header-eyebrow">RELEASE · V3.2.0</div>
          <h1
            style={{
              fontFamily: 'var(--font-display)',
              fontSize: 48,
              lineHeight: 0.98,
              letterSpacing: '-0.015em'
            }}
          >
            Moglog
          </h1>
          <div style={{ fontSize: 13.5, color: 'var(--label-secondary)' }}>
            Private screening archive for television, K-dramas &amp; anime
          </div>
        </div>

        <section className="ios-grouped-section">
          <div className="ios-grouped-header">Official Resources</div>
          <div className="ios-grouped-card">
            <a
              href="https://moglog-instructions.vercel.app"
              target="_blank"
              rel="noopener noreferrer"
              className="ios-grouped-row ios-press"
              style={{ textDecoration: 'none', color: 'inherit' }}
            >
              <div className="ios-row-icon" aria-hidden="true">
                <User size={17} />
              </div>
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
                <span style={{ fontSize: 15, fontWeight: 500 }}>Documentation &amp; Developer</span>
                <span style={{ fontSize: 12.5, color: 'var(--label-secondary)' }}>
                  SKECH by T Shivanesh Kumar
                </span>
              </div>
              <ChevronRight size={16} color="var(--label-tertiary)" aria-hidden="true" />
            </a>

            <a
              href="https://github.com/tshivaneshk/Moglog-Releases"
              target="_blank"
              rel="noopener noreferrer"
              className="ios-grouped-row ios-press"
              style={{ textDecoration: 'none', color: 'inherit' }}
            >
              <div className="ios-row-icon" aria-hidden="true">
                <ExternalLink size={17} />
              </div>
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
                <span style={{ fontSize: 15, fontWeight: 500 }}>GitHub Releases</span>
                <span style={{ fontSize: 12.5, color: 'var(--label-secondary)' }}>
                  Android APK, iOS IPA, changelog &amp; issue tracker
                </span>
              </div>
              <ChevronRight size={16} color="var(--label-tertiary)" aria-hidden="true" />
            </a>
          </div>
        </section>

        <section className="ios-grouped-section">
          <div className="ios-grouped-header">Architecture &amp; Legal</div>
          <div className="ios-grouped-card">
            <button
              type="button"
              className="ios-grouped-row ios-press"
              onClick={onOpenPrivacy}
              style={{ textAlign: 'left', width: '100%' }}
            >
              <div className="ios-row-icon" aria-hidden="true">
                <Shield size={17} />
              </div>
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
                <span style={{ fontSize: 15, fontWeight: 500 }}>
                  Privacy &amp; Security Architecture
                </span>
                <span style={{ fontSize: 12.5, color: 'var(--label-secondary)' }}>
                  Web Crypto vault &amp; E2E AES-256-GCM sync
                </span>
              </div>
              <ChevronRight size={16} color="var(--label-tertiary)" aria-hidden="true" />
            </button>

            <a
              href="https://www.themoviedb.org/terms-of-use"
              target="_blank"
              rel="noopener noreferrer"
              className="ios-grouped-row ios-press"
              style={{ textDecoration: 'none', color: 'inherit' }}
            >
              <div className="ios-row-icon" aria-hidden="true">
                <ExternalLink size={17} />
              </div>
              <div style={{ flex: 1, fontSize: 15 }}>TMDB Terms of Use</div>
              <ChevronRight size={16} color="var(--label-tertiary)" aria-hidden="true" />
            </a>
          </div>
          <div className="ios-grouped-footer">
            This product uses the TMDB API but is not endorsed or certified by TMDB.
          </div>
        </section>
      </div>
    </div>
  );
};

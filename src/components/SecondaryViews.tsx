import React, { useState } from 'react';
import { Drama } from '../types/models';
import { isValidTmdbCredential } from '../services/cryptoEnvelope';
import { setTmdbCredential } from '../services/storage';
import { syncTmdbCredentialToCloud } from '../services/firebase';
import { ReelScene } from './ReelScene';
import { InfoTip } from './InfoTip';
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
            <div
              className="onboarding-trust"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}
            >
              <span>PRIVATE · ENCRYPTED SYNC · NO TRACKING</span>
              <InfoTip
                title="Privacy & Encryption"
                details="Your library stays on this device. Optional cloud backups are encrypted client-side with AES-256-GCM (PBKDF2-SHA256, 600,000 iterations) before leaving your browser."
              />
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
              Paste your personal TMDB key to load posters, episode guides, cast credits, and
              streaming links. It stays strictly on this device.
            </p>

            <div style={{ marginTop: 22, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <input
                type="password"
                aria-label="TMDB API key"
                value={keyInput}
                onChange={(e) => {
                  setKeyInput(e.target.value);
                  setError(null);
                }}
                placeholder="Paste your TMDB key"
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

            <div
              className="onboarding-trust"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}
            >
              <span>KEPT ON THIS DEVICE ONLY</span>
              <InfoTip
                title="TMDB Key Storage"
                details="Accepts a 32-character TMDB v3 API key or a v4 Read Access Token (JWT). It is sealed in local IndexedDB with a non-extractable Web Crypto key and is never uploaded to cloud servers."
              />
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
                    void syncTmdbCredentialToCloud(keyInput.trim()).catch(() => {});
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

            <div
              className="onboarding-trust"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}
            >
              <span>SYNC ACROSS ANDROID, IPHONE &amp; WEB</span>
              <InfoTip
                title="Cross-Device Sync"
                details="Backups use PBKDF2-SHA256 (600,000 iterations) and AES-256-GCM envelopes binary-compatible with Moglog on Android and iPhone."
              />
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
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div className="ios-row-icon" aria-hidden="true">
                <Shield size={18} />
              </div>
              <div>
                <div className="header-eyebrow" style={{ margin: 0 }}>
                  PRIVACY
                </div>
                <h2
                  style={{
                    fontFamily: 'var(--font-display)',
                    fontSize: 28,
                    lineHeight: 1.08,
                    marginTop: 2
                  }}
                >
                  Private by Default
                </h2>
              </div>
            </div>
            <InfoTip
              title="Technical Architecture"
              details="Cloud backups and .moglog files use Web Crypto AES-256-GCM with PBKDF2-HMAC-SHA256 (600,000 iterations), a 16-byte random salt, 12-byte IV, and UID-bound AAD. Local secrets are sealed in IndexedDB with a non-extractable CryptoKey, and the app enforces strict CSP, HSTS, and frame-ancestors 'none'."
            />
          </div>

          <p style={{ fontSize: 14, color: 'var(--label-secondary)', lineHeight: 1.6 }}>
            1. <strong style={{ color: 'var(--label-primary)' }}>Encrypted Cloud &amp; File Backups:</strong>{' '}
            Your watchlist backups are encrypted on your device before they are uploaded or
            exported, using the same format across Android, iPhone, and Web.
          </p>
          <p style={{ fontSize: 14, color: 'var(--label-secondary)', lineHeight: 1.6 }}>
            2. <strong style={{ color: 'var(--label-primary)' }}>On-Device Secrets:</strong>{' '}
            Your TMDB key and backup passphrase stay strictly on this device and are never
            uploaded to cloud servers.
          </p>
          <p style={{ fontSize: 14, color: 'var(--label-secondary)', lineHeight: 1.6 }}>
            3. <strong style={{ color: 'var(--label-primary)' }}>No Tracking:</strong>{' '}
            Self-hosted fonts and zero third-party ad trackers. Full setup and security guides are
            available on the Instructions site.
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
              href="https://github.com/tshivaneshk/moglog-web"
              target="_blank"
              rel="noopener noreferrer"
              className="ios-grouped-row ios-press"
              style={{ textDecoration: 'none', color: 'inherit' }}
            >
              <div className="ios-row-icon" aria-hidden="true">
                <ExternalLink size={17} />
              </div>
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
                <span style={{ fontSize: 15, fontWeight: 500 }}>Open-Source Web &amp; Extension (MIT)</span>
                <span style={{ fontSize: 12.5, color: 'var(--label-secondary)' }}>
                  github.com/tshivaneshk/moglog-web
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
          <div className="ios-grouped-header">Support Development</div>
          <div
            className="ios-grouped-card"
            style={{
              padding: '20px 18px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 14,
              textAlign: 'center'
            }}
          >
            <div
              style={{
                padding: 10,
                background: '#ffffff',
                borderRadius: 16,
                border: '1px solid var(--separator)',
                display: 'inline-flex'
              }}
            >
              <img
                src="/bmc-qr.png"
                alt="Buy Me a Coffee QR Code for tshivaneshk"
                style={{ width: 156, height: 156, borderRadius: 10, display: 'block' }}
              />
            </div>
            <a
              href="https://www.buymeacoffee.com/tshivaneshk"
              target="_blank"
              rel="noopener noreferrer"
              className="ios-press"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                padding: '10px 20px',
                borderRadius: 12,
                background: '#FFDD00',
                color: '#000000',
                border: '1.5px solid #000000',
                fontWeight: 700,
                fontSize: 15,
                textDecoration: 'none',
                letterSpacing: '0.01em'
              }}
            >
              <span aria-hidden="true">☕</span>
              <span>Buy me a coffee</span>
            </a>
            <div style={{ fontSize: 12, color: 'var(--label-secondary)' }}>
              buymeacoffee.com/tshivaneshk · 100% free &amp; ad-free
            </div>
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
                  Privacy &amp; Security
                </span>
                <span style={{ fontSize: 12.5, color: 'var(--label-secondary)' }}>
                  On-device lock &amp; encrypted backups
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

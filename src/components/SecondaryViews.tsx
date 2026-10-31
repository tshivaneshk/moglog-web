import React, { useState } from 'react';
import { Drama } from '../types/models';
import { isValidTmdbCredential } from '../services/cryptoEnvelope';
import { setTmdbCredential } from '../services/storage';
import { ChevronLeft, KeyRound, Lock, RotateCcw, Shield, Trash2 } from 'lucide-react';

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
    <div
      style={{
        minHeight: '100dvh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20
      }}
    >
      <div
        className="ios-card"
        style={{
          maxWidth: 460,
          width: '100%',
          padding: 28,
          display: 'flex',
          flexDirection: 'column',
          gap: 18,
          boxShadow: 'var(--shadow-card)'
        }}
      >
        <div style={{ display: 'flex', gap: 6, justifyContent: 'center' }}>
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              style={{
                width: step === i ? 24 : 8,
                height: 8,
                borderRadius: 999,
                background: step === i ? 'var(--accent)' : 'var(--bg-tertiary)',
                transition: 'width 0.2s ease'
              }}
            />
          ))}
        </div>

        {step === 0 && (
          <>
            <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 10 }}>
              <img
                src="/Logo2.png"
                alt="Moglog"
                style={{ width: 72, height: 72, margin: '0 auto', borderRadius: 18, objectFit: 'contain' }}
              />
              <h1 style={{ fontSize: 26, fontWeight: 800 }}>Welcome to Moglog</h1>
              <p style={{ fontSize: 14, color: 'var(--label-secondary)', lineHeight: 1.5 }}>
                Your clean, iOS-native TV show & drama tracker for iPhone, Android, Desktop, and
                Web. Installable as a home-screen app with offline support and E2E encrypted sync.
              </p>
            </div>
            <button className="ios-btn-primary ios-press" onClick={() => setStep(1)}>
              Get Started
            </button>
          </>
        )}

        {step === 1 && (
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div className="ios-row-icon" style={{ background: 'var(--accent)' }}>
                <KeyRound size={17} />
              </div>
              <h2 style={{ fontSize: 20, fontWeight: 700 }}>Connect TMDB API</h2>
            </div>
            <p style={{ fontSize: 13, color: 'var(--label-secondary)', lineHeight: 1.5 }}>
              Moglog uses your personal TMDB API Key (32-char hex) or v4 Read Access Token (JWT)
              to fetch posters, episodes, and streaming providers. It stays strictly in your
              local browser storage.
            </p>
            <input
              type="password"
              value={keyInput}
              onChange={(e) => {
                setKeyInput(e.target.value);
                setError(null);
              }}
              placeholder="Paste TMDB API key or v4 JWT token"
              style={{
                padding: 12,
                borderRadius: 10,
                background: 'var(--bg-tertiary)',
                fontSize: 14
              }}
            />
            {error && (
              <span style={{ fontSize: 12, color: 'var(--destructive)' }}>{error}</span>
            )}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <button
                className="ios-btn-primary ios-press"
                onClick={() => {
                  if (keyInput.trim()) {
                    if (!isValidTmdbCredential(keyInput.trim())) {
                      setError('Please enter a valid 32-char v3 API key or v4 JWT token.');
                      return;
                    }
                    setTmdbCredential(keyInput.trim());
                  }
                  setStep(2);
                }}
              >
                {keyInput.trim() ? 'Save Key & Continue' : 'Skip for Now'}
              </button>
              <a
                href="https://moglog-instructions.vercel.app/obtain-api-key"
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  textAlign: 'center',
                  fontSize: 12.5,
                  color: 'var(--accent)',
                  fontWeight: 600,
                  textDecoration: 'none',
                  padding: '6px 0'
                }}
              >
                How to get a free API Key ›
              </a>
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div className="ios-row-icon" style={{ background: 'var(--status-planned)' }}>
                <Lock size={17} />
              </div>
              <h2 style={{ fontSize: 20, fontWeight: 700 }}>Cloud Sync & Backup</h2>
            </div>
            <p style={{ fontSize: 13, color: 'var(--label-secondary)', lineHeight: 1.5 }}>
              Sign in with the same Google account you use on the Moglog Android app to sync your
              watchlist and custom profile photo automatically across all devices.
            </p>
            {isSignedIn ? (
              <div
                style={{
                  padding: 12,
                  borderRadius: 12,
                  background: 'var(--accent-subtle)',
                  color: 'var(--accent)',
                  fontSize: 13,
                  fontWeight: 600,
                  textAlign: 'center'
                }}
              >
                Signed in as {signedInEmail}
              </div>
            ) : (
              <button className="ios-btn-secondary ios-press" onClick={onSignInClick}>
                Sign In with Google
              </button>
            )}
            <button className="ios-btn-primary ios-press" onClick={onFinish}>
              Enter Moglog
            </button>
          </>
        )}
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
            <button className="ios-circle-btn ios-press" onClick={onBack}>
              <ChevronLeft size={18} />
            </button>
            <span className="ios-inline-title">Recycle Bin</span>
            {deletedDramas.length > 0 ? (
              <button
                className="ios-press"
                onClick={onEmptyBin}
                style={{ color: 'var(--destructive)', fontSize: 14, fontWeight: 600 }}
              >
                Empty
              </button>
            ) : (
              <span style={{ width: 36 }} />
            )}
          </div>
        </div>
      </header>

      <main className="screen-body settings-container">
        {deletedDramas.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '56px 24px', color: 'var(--label-secondary)' }}>
            Recycle Bin is empty. Shows moved here are automatically purged after 30 days.
          </div>
        ) : (
          <div className="ios-grouped-card">
            {deletedDramas.map((drama) => (
              <div key={drama.id} className="ios-grouped-row">
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 15, fontWeight: 600 }}>{drama.title}</div>
                  <div style={{ fontSize: 12, color: 'var(--label-secondary)' }}>
                    {drama.status} · Ep {drama.episodesWatched}
                  </div>
                </div>
                <button
                  className="ios-circle-btn ios-press"
                  title="Restore"
                  onClick={() => onRestore(drama)}
                  style={{ color: 'var(--accent)' }}
                >
                  <RotateCcw size={16} />
                </button>
                <button
                  className="ios-circle-btn ios-press"
                  title="Delete Permanently"
                  onClick={() => onDeletePermanently(drama)}
                  style={{ color: 'var(--destructive)' }}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
};

export const PrivacyView: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  return (
    <div className="ios-page settings-view">
      <header className="ios-header">
        <div className="ios-header-content">
          <div className="ios-header-top">
            <button className="ios-circle-btn ios-press" onClick={onBack}>
              <ChevronLeft size={18} />
            </button>
            <span className="ios-inline-title">Privacy & Security</span>
            <span style={{ width: 36 }} />
          </div>
        </div>
      </header>

      <main className="screen-body settings-container">
        <div className="ios-card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Shield size={22} color="var(--accent)" />
            <h2 style={{ fontSize: 18, fontWeight: 700 }}>
              Moglog Web & PWA Security Architecture
            </h2>
          </div>
          <p style={{ fontSize: 14, color: 'var(--label-secondary)', lineHeight: 1.55 }}>
            1. <strong>Client-Side E2E Encryption (AES-256-GCM):</strong> Cloud backups and{' '}
            <code>.moglog</code> exports use the Web Crypto API (<code>SubtleCrypto</code>) with{' '}
            <code>PBKDF2-HMAC-SHA256</code> (600,000 iterations), a 16-byte random salt, 12-byte
            IV, and Authenticated Additional Data (AAD) bound to your user ID—100% compatible
            with the Android app.
          </p>
          <p style={{ fontSize: 14, color: 'var(--label-secondary)', lineHeight: 1.55 }}>
            2. <strong>Zero-Knowledge TMDB Key Isolation:</strong> Your TMDB API credential stays
            strictly on-device and is never uploaded to Firebase Firestore.
          </p>
          <p style={{ fontSize: 14, color: 'var(--label-secondary)', lineHeight: 1.55 }}>
            3. <strong>Hardened HTTP Security Headers:</strong> Deployed with strict{' '}
            <code>Content-Security-Policy</code>, <code>Strict-Transport-Security (HSTS)</code>,{' '}
            <code>X-Frame-Options: DENY</code>, <code>X-Content-Type-Options: nosniff</code>, and
            input schema validation against XSS and prototype pollution.
          </p>
        </div>
      </main>
    </div>
  );
};

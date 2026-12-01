import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Eye, EyeOff, Lock, Shield, Unlock } from 'lucide-react';
import { ReelScene } from './ReelScene';
import { InfoTip } from './InfoTip';
import { useDialogFocusTrap } from '../services/motion';

export interface UnlockAttemptResult {
  ok: boolean;
  error?: string;
  lockedUntil?: number;
  failed?: number;
}

interface LockScreenProps {
  lockedUntil: number;
  failedAttempts: number;
  onUnlock: (passcode: string) => Promise<UnlockAttemptResult>;
  onEraseDevice: () => Promise<void>;
}

function formatRemainingMs(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const LockScreen: React.FC<LockScreenProps> = ({
  lockedUntil: initialLockedUntil,
  failedAttempts: initialFailed,
  onUnlock,
  onEraseDevice
}) => {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const [passcode, setPasscode] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shakeNonce, setShakeNonce] = useState(0);
  const [lockedUntil, setLockedUntil] = useState<number>(initialLockedUntil || 0);
  const [failedCount, setFailedCount] = useState<number>(initialFailed || 0);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [eraseStep, setEraseStep] = useState<0 | 1 | 2>(0);
  const [erasing, setErasing] = useState(false);

  useDialogFocusTrap(true, panelRef);

  useEffect(() => {
    setLockedUntil(initialLockedUntil || 0);
  }, [initialLockedUntil]);

  useEffect(() => {
    setFailedCount(initialFailed || 0);
  }, [initialFailed]);

  const remainingMs = Math.max(0, lockedUntil - nowMs);
  const isLockedOut = remainingMs > 0;

  useEffect(() => {
    if (lockedUntil <= Date.now()) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => {
      const n = Date.now();
      setNowMs(n);
      if (n >= lockedUntil) {
        window.clearInterval(id);
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [lockedUntil]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || isLockedOut) return;
    if (!passcode) {
      setError('Enter your vault passcode.');
      setShakeNonce((n) => n + 1);
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const res = await onUnlock(passcode);
      if (!res.ok) {
        if (typeof res.lockedUntil === 'number') setLockedUntil(res.lockedUntil);
        if (typeof res.failed === 'number') setFailedCount(res.failed);
        setNowMs(Date.now());
        setError(res.error || 'Incorrect passcode.');
        setShakeNonce((n) => n + 1);
        setPasscode('');
        inputRef.current?.focus();
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="lock-screen">
      <div className="lock-screen-bg" aria-hidden="true">
        <ReelScene />
      </div>

      <div
        ref={panelRef}
        key={shakeNonce}
        className={`lock-panel ${shakeNonce > 0 ? 'shake' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="lock-screen-title"
      >
        {eraseStep === 0 ? (
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '4px 10px',
                  borderRadius: 999,
                  background: 'var(--accent-subtle)',
                  border: '1px solid var(--separator-strong)',
                  color: 'var(--accent)',
                  fontFamily: 'var(--font-mono)',
                  fontSize: 10.5,
                  letterSpacing: '0.1em',
                  textTransform: 'uppercase'
                }}
              >
                <Shield size={13} aria-hidden="true" />
                <span>PRIVATE VAULT</span>
              </div>
              <InfoTip
                title="Vault Encryption"
                details="Protected with Web Crypto AES-256-GCM and PBKDF2-SHA256 (600,000 iterations). The unwrapped key stays only in memory as a non-extractable CryptoKey."
              />
            </div>

            <h1
              id="lock-screen-title"
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: 'clamp(36px, 6vw, 46px)',
                lineHeight: 1.02,
                marginTop: 14,
                color: 'var(--label-primary)'
              }}
            >
              Vault <em style={{ fontStyle: 'italic', color: 'var(--accent)' }}>sealed</em>
            </h1>

            <p
              style={{
                fontSize: 14,
                color: 'var(--label-secondary)',
                marginTop: 8,
                lineHeight: 1.5
              }}
            >
              Enter your passcode to unwrap the local encryption key and open your library.
            </p>

            <form onSubmit={handleSubmit} style={{ marginTop: 20, display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div
                style={{
                  position: 'relative',
                  display: 'flex',
                  alignItems: 'center',
                  background: 'var(--bg-secondary)',
                  border: '1px solid var(--separator-strong)',
                  borderRadius: 'var(--radius-btn)',
                  height: 50,
                  padding: '0 8px 0 14px'
                }}
              >
                <Lock
                  size={16}
                  color="var(--label-tertiary)"
                  style={{ marginRight: 10, flexShrink: 0 }}
                  aria-hidden="true"
                />
                <input
                  ref={inputRef}
                  type={showPasscode ? 'text' : 'password'}
                  autoFocus
                  autoComplete="current-password"
                  aria-label="Vault passcode"
                  disabled={isLockedOut || submitting}
                  value={passcode}
                  onChange={(e) => {
                    setPasscode(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="Enter passcode"
                  style={{
                    flex: 1,
                    height: '100%',
                    fontFamily: 'var(--font-mono)',
                    fontSize: 14.5,
                    letterSpacing: showPasscode ? '0.02em' : '0.12em',
                    color: 'var(--label-primary)'
                  }}
                />
                <button
                  type="button"
                  className="ios-press"
                  aria-label={showPasscode ? 'Hide passcode' : 'Show passcode'}
                  onClick={() => setShowPasscode((v) => !v)}
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: 9,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: 'var(--label-secondary)'
                  }}
                >
                  {showPasscode ? (
                    <EyeOff size={16} aria-hidden="true" />
                  ) : (
                    <Eye size={16} aria-hidden="true" />
                  )}
                </button>
              </div>

              {(error || isLockedOut) && (
                <div
                  role="alert"
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: 12,
                    lineHeight: 1.45,
                    color: 'var(--destructive)',
                    padding: '9px 12px',
                    borderRadius: 10,
                    background: 'rgba(255, 106, 92, 0.1)',
                    border: '1px solid rgba(255, 106, 92, 0.28)'
                  }}
                >
                  {isLockedOut
                    ? `Too many failed attempts (${failedCount}). Try again in ${formatRemainingMs(
                        remainingMs
                      )}.`
                    : error}
                </div>
              )}

              <button
                type="submit"
                className="ios-btn-primary ios-press"
                disabled={isLockedOut || submitting}
                style={{ opacity: isLockedOut || submitting ? 0.55 : 1 }}
              >
                <Unlock size={16} aria-hidden="true" />
                <span>
                  {isLockedOut
                    ? `Locked (${formatRemainingMs(remainingMs)})`
                    : submitting
                      ? 'Unwrapping key…'
                      : 'Unlock vault'}
                </span>
              </button>
            </form>

            <div style={{ marginTop: 18, textAlign: 'center' }}>
              <button
                type="button"
                className="ios-press"
                onClick={() => setEraseStep(1)}
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: 12,
                  color: 'var(--label-secondary)',
                  padding: '6px 10px',
                  minHeight: 36
                }}
              >
                Forgot passcode?
              </button>
            </div>
          </>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: 11,
                background: 'rgba(255, 106, 92, 0.14)',
                border: '1px solid rgba(255, 106, 92, 0.35)',
                color: 'var(--destructive)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
              aria-hidden="true"
            >
              <AlertTriangle size={19} />
            </div>

            <h2
              id="lock-screen-title"
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: 32,
                lineHeight: 1.06,
                color: 'var(--label-primary)'
              }}
            >
              {eraseStep === 1 ? 'Erase this device?' : 'Final confirmation'}
            </h2>

            <p style={{ fontSize: 13.5, color: 'var(--label-secondary)', lineHeight: 1.55 }}>
              {eraseStep === 1
                ? 'Your passcode is never stored and cannot be recovered. Resetting erases encrypted data stored on this browser only. If you enabled Cloud Sync, your cloud backup survives untouched and can be restored after signing back in.'
                : 'This permanently wipes the sealed library, local settings, and saved TMDB key from this browser. Cloud backups in your Google account are not affected.'}
            </p>

            {eraseStep === 1 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 4 }}>
                <button
                  type="button"
                  className="ios-btn-secondary ios-press"
                  style={{
                    color: 'var(--destructive)',
                    borderColor: 'rgba(255, 106, 92, 0.38)'
                  }}
                  onClick={() => setEraseStep(2)}
                >
                  Continue to device reset
                </button>
                <button
                  type="button"
                  className="ios-btn-secondary ios-press"
                  onClick={() => setEraseStep(0)}
                >
                  Back to passcode
                </button>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 4 }}>
                <button
                  type="button"
                  disabled={erasing}
                  className="ios-btn-primary ios-press"
                  style={{
                    background: 'var(--destructive)',
                    color: '#fffaf5'
                  }}
                  onClick={async () => {
                    setErasing(true);
                    await onEraseDevice();
                  }}
                >
                  {erasing ? 'Erasing local vault…' : 'Erase this device now'}
                </button>
                <button
                  type="button"
                  disabled={erasing}
                  className="ios-btn-secondary ios-press"
                  onClick={() => setEraseStep(0)}
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

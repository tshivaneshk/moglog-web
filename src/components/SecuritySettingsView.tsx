import React, { useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  ChevronLeft,
  Clock,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Shield,
  Unlock
} from 'lucide-react';
import { AppSettings } from '../types/models';
import { areSecretsSealed, getBackupPassphrase } from '../services/storage';
import {
  estimateStrength,
  isCryptoAvailable,
  VaultAutoLockMin,
  VaultStatus
} from '../services/vault';
import { useDialogFocusTrap } from '../services/motion';
import { InfoTip } from './InfoTip';

interface SecuritySettingsViewProps {
  settings: AppSettings;
  currentUser: User | null;
  vaultStatus: VaultStatus;
  onEnablePasscode: (passcode: string) => Promise<void>;
  onChangePasscode: (currentPasscode: string, newPasscode: string) => Promise<void>;
  onDisablePasscode: (currentPasscode: string) => Promise<void>;
  onUpdateVaultPrefs: (
    prefs: Partial<{ autoLockMin: VaultAutoLockMin; veil: boolean }>
  ) => Promise<void>;
  onLockNow: () => void;
  onBack: () => void;
  onShowToast: (msg: string) => void;
}

const AUTO_LOCK_OPTIONS: { value: VaultAutoLockMin; label: string }[] = [
  { value: 1, label: '1 min' },
  { value: 5, label: '5 min' },
  { value: 15, label: '15 min' },
  { value: 30, label: '30 min' },
  { value: 0, label: 'Never' }
];

export const SecuritySettingsView: React.FC<SecuritySettingsViewProps> = ({
  settings,
  currentUser,
  vaultStatus,
  onEnablePasscode,
  onChangePasscode,
  onDisablePasscode,
  onUpdateVaultPrefs,
  onLockNow,
  onBack,
  onShowToast
}) => {
  const [activeSheet, setActiveSheet] = useState<'enable' | 'change' | 'disable' | null>(null);
  const [currentPass, setCurrentPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [sheetError, setSheetError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const sheetRef = useRef<HTMLDivElement | null>(null);
  const closeSheet = () => {
    if (busy) return;
    setActiveSheet(null);
    setCurrentPass('');
    setNewPass('');
    setConfirmPass('');
    setSheetError(null);
    setShowPass(false);
  };

  useDialogFocusTrap(activeSheet !== null, sheetRef, closeSheet);

  const postureItems = useMemo(() => {
    const secureCtx = typeof window !== 'undefined' && window.isSecureContext;
    const cryptoOk = isCryptoAvailable();
    const secretsOk = areSecretsSealed();
    const passcodeOn = vaultStatus.mode === 'passcode';
    const hasBackupPass = getBackupPassphrase().trim().length > 0;
    const e2eCloudOn = Boolean(settings.encryptedCloudBackupEnabled && hasBackupPass);
    const e2ePartial = Boolean(settings.encryptedCloudBackupEnabled && !hasBackupPass);
    const signedIn = Boolean(currentUser);
    const veilOn = Boolean(vaultStatus.veil);

    return [
      {
        id: 'https',
        title: 'Secure connection',
        detail: secureCtx ? 'Encrypted browser connection active' : 'Insecure HTTP connection',
        state: (secureCtx ? 'ok' : 'warn') as 'ok' | 'warn' | 'off',
        pill: secureCtx ? 'OK' : 'WARN'
      },
      {
        id: 'webcrypto',
        title: 'Browser encryption',
        detail: cryptoOk ? 'On-device encryption ready' : 'Unavailable in this browser',
        state: (cryptoOk ? 'ok' : 'warn') as 'ok' | 'warn' | 'off',
        pill: cryptoOk ? 'OK' : 'WARN'
      },
      {
        id: 'secrets',
        title: 'Saved keys protected',
        detail: secretsOk
          ? 'API key & backup passphrase sealed on this device'
          : 'Waiting for device key',
        state: (secretsOk ? 'ok' : 'warn') as 'ok' | 'warn' | 'off',
        pill: secretsOk ? 'OK' : 'WARN'
      },
      {
        id: 'passcode',
        title: 'Passcode vault',
        detail: passcodeOn
          ? 'Library & settings locked behind your passcode'
          : 'Optional — enable below to require a passcode',
        state: (passcodeOn ? 'ok' : 'off') as 'ok' | 'warn' | 'off',
        pill: passcodeOn ? 'OK' : 'OFF'
      },
      {
        id: 'e2e',
        title: 'Encrypted cloud backup',
        detail: e2eCloudOn
          ? 'Cloud & file backups protected with your passphrase'
          : e2ePartial
            ? 'Enabled in Account settings, but passphrase is missing'
            : 'Configure in Account & Sync settings',
        state: (e2eCloudOn ? 'ok' : e2ePartial ? 'warn' : 'off') as 'ok' | 'warn' | 'off',
        pill: e2eCloudOn ? 'OK' : e2ePartial ? 'WARN' : 'OFF'
      },
      {
        id: 'auth',
        title: 'Signed-in',
        detail: signedIn
          ? currentUser?.email || 'Authenticated with Google'
          : 'Local-only session (not signed in)',
        state: (signedIn ? 'ok' : 'off') as 'ok' | 'warn' | 'off',
        pill: signedIn ? 'OK' : 'OFF'
      },
      {
        id: 'veil',
        title: 'Privacy veil',
        detail: veilOn
          ? 'Blurs screen when switching tabs or windows'
          : 'Off — screen stays visible in background tabs',
        state: (veilOn ? 'ok' : 'off') as 'ok' | 'warn' | 'off',
        pill: veilOn ? 'OK' : 'OFF'
      }
    ];
  }, [currentUser, settings.encryptedCloudBackupEnabled, vaultStatus]);

  const okCount = postureItems.filter((i) => i.state === 'ok').length;
  const totalCount = postureItems.length;
  const ringRadius = 27;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset = ringCirc * (1 - okCount / totalCount);

  const strength = estimateStrength(newPass);

  const handleSheetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setSheetError(null);

    try {
      setBusy(true);
      if (activeSheet === 'enable') {
        if (newPass.length < 8) {
          setSheetError('Passcode must be at least 8 characters.');
          return;
        }
        if (newPass !== confirmPass) {
          setSheetError('Passcodes do not match.');
          return;
        }
        await onEnablePasscode(newPass);
        onShowToast('Passcode vault enabled & local library sealed');
        closeSheet();
      } else if (activeSheet === 'change') {
        if (!currentPass) {
          setSheetError('Enter your current passcode.');
          return;
        }
        if (newPass.length < 8) {
          setSheetError('New passcode must be at least 8 characters.');
          return;
        }
        if (newPass !== confirmPass) {
          setSheetError('New passcodes do not match.');
          return;
        }
        await onChangePasscode(currentPass, newPass);
        onShowToast('Vault passcode updated');
        closeSheet();
      } else if (activeSheet === 'disable') {
        if (!currentPass) {
          setSheetError('Enter your current passcode to disable the vault.');
          return;
        }
        await onDisablePasscode(currentPass);
        onShowToast('Passcode vault disabled (secrets remain device-key sealed)');
        closeSheet();
      }
    } catch (err: unknown) {
      setSheetError(err instanceof Error ? err.message : 'Vault operation failed.');
    } finally {
      setBusy(false);
    }
  };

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
            <span className="ios-inline-title">Vault &amp; Security</span>
            <span style={{ width: 40 }} />
          </div>
        </div>
      </header>

      <div className="settings-container">
        {/* Posture Summary Ring + Header */}
        <section className="ios-grouped-section">
          <div
            className="ios-card"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 18,
              padding: '20px 22px'
            }}
          >
            <div
              style={{
                position: 'relative',
                width: 68,
                height: 68,
                flexShrink: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
              role="progressbar"
              aria-label="Security posture score"
              aria-valuenow={okCount}
              aria-valuemin={0}
              aria-valuemax={totalCount}
            >
              <svg width="68" height="68" viewBox="0 0 68 68" aria-hidden="true">
                <circle
                  cx="34"
                  cy="34"
                  r={ringRadius}
                  fill="none"
                  stroke="var(--bg-tertiary)"
                  strokeWidth="5"
                />
                <circle
                  cx="34"
                  cy="34"
                  r={ringRadius}
                  fill="none"
                  stroke="var(--accent)"
                  strokeWidth="5"
                  strokeLinecap="round"
                  strokeDasharray={ringCirc}
                  strokeDashoffset={ringOffset}
                  transform="rotate(-90 34 34)"
                  style={{ transition: 'stroke-dashoffset var(--dur-3) var(--ease-out)' }}
                />
              </svg>
              <span
                style={{
                  position: 'absolute',
                  fontFamily: 'var(--font-mono)',
                  fontSize: 13.5,
                  fontWeight: 600,
                  color: 'var(--label-primary)'
                }}
              >
                {okCount}/{totalCount}
              </span>
            </div>

            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <div className="header-eyebrow" style={{ margin: 0 }}>
                  SECURITY STATUS
                </div>
                <InfoTip
                  title="Encryption Details"
                  details="Local secrets use a non-extractable AES-256-GCM CryptoKey in IndexedDB. Passcode mode wraps a 256-bit master key via PBKDF2-HMAC-SHA256 (600,000 iterations) with exponential lockout after 5 failed attempts."
                />
              </div>
              <h1
                style={{
                  fontFamily: 'var(--font-display)',
                  fontSize: 28,
                  lineHeight: 1.06,
                  marginTop: 3,
                  color: 'var(--label-primary)'
                }}
              >
                {vaultStatus.mode === 'passcode' ? 'Passcode Vault Active' : 'Device Protected'}
              </h1>
              <p style={{ fontSize: 13, color: 'var(--label-secondary)', marginTop: 4 }}>
                {vaultStatus.mode === 'passcode'
                  ? 'Your local library and settings are locked behind your passcode.'
                  : 'Your saved keys are sealed to this device.'}
              </p>
            </div>
          </div>
        </section>

        {/* 7-Item Posture Checklist */}
        <section className="ios-grouped-section">
          <div className="ios-grouped-header">Posture Readout</div>
          <div className="ios-grouped-card">
            {postureItems.map((item) => (
              <div key={item.id} className="ios-grouped-row">
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 14.5, fontWeight: 500, color: 'var(--label-primary)' }}>
                    {item.title}
                  </div>
                  <div
                    style={{
                      fontFamily: 'var(--font-mono)',
                      fontSize: 11.5,
                      color: 'var(--label-secondary)',
                      marginTop: 2
                    }}
                  >
                    {item.detail}
                  </div>
                </div>
                <span className={`posture-pill ${item.state}`}>{item.pill}</span>
              </div>
            ))}
          </div>
        </section>

        {/* Passcode Vault & Session Controls */}
        <section className="ios-grouped-section">
          <div className="ios-grouped-header">Local Vault &amp; Session</div>
          <div className="ios-grouped-card">
            {vaultStatus.mode === 'device' ? (
              <button
                type="button"
                className="ios-grouped-row ios-press"
                onClick={() => setActiveSheet('enable')}
                style={{ width: '100%', textAlign: 'left' }}
              >
                <div className="ios-row-icon" aria-hidden="true">
                  <Lock size={17} />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 15, fontWeight: 600 }}>Enable Passcode Vault</div>
                  <div style={{ fontSize: 12.5, color: 'var(--label-secondary)', marginTop: 1 }}>
                    Encrypt shows, notes, and shelves at rest on this device
                  </div>
                </div>
                <span
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: 11.5,
                    color: 'var(--accent)',
                    fontWeight: 600
                  }}
                >
                  CONFIGURE
                </span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className="ios-grouped-row ios-press"
                  onClick={onLockNow}
                  style={{ width: '100%', textAlign: 'left' }}
                >
                  <div className="ios-row-icon" aria-hidden="true">
                    <Lock size={17} />
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 15, fontWeight: 600 }}>Lock vault now</div>
                    <div style={{ fontSize: 12.5, color: 'var(--label-secondary)' }}>
                      Clears working key from memory and reloads into Lock Screen
                    </div>
                  </div>
                  <kbd
                    style={{
                      fontFamily: 'var(--font-mono)',
                      fontSize: 11,
                      padding: '2px 7px',
                      borderRadius: 6,
                      border: '1px solid var(--separator-strong)',
                      color: 'var(--label-tertiary)'
                    }}
                  >
                    Ctrl L
                  </kbd>
                </button>

                <div className="ios-grouped-row" style={{ flexWrap: 'wrap', gap: 10 }}>
                  <div className="ios-row-icon" aria-hidden="true">
                    <Clock size={17} />
                  </div>
                  <div style={{ flex: '1 1 180px' }}>
                    <div style={{ fontSize: 15, fontWeight: 500 }}>Auto-lock on idle</div>
                    <div style={{ fontSize: 12, color: 'var(--label-secondary)' }}>
                      Seals vault when pointer, keyboard, and scroll stop
                    </div>
                  </div>
                  <div
                    role="group"
                    aria-label="Auto-lock timeout"
                    style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}
                  >
                    {AUTO_LOCK_OPTIONS.map((opt) => {
                      const active = vaultStatus.autoLockMin === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          aria-pressed={active}
                          className="ios-press"
                          onClick={async () => {
                            await onUpdateVaultPrefs({ autoLockMin: opt.value });
                            onShowToast(
                              opt.value === 0
                                ? 'Idle auto-lock disabled'
                                : `Auto-lock set to ${opt.label}`
                            );
                          }}
                          style={{
                            minHeight: 34,
                            padding: '0 10px',
                            borderRadius: 8,
                            fontFamily: 'var(--font-mono)',
                            fontSize: 11.5,
                            fontWeight: active ? 600 : 500,
                            background: active ? 'var(--accent)' : 'var(--bg-tertiary)',
                            border: `1px solid ${active ? 'var(--accent)' : 'var(--separator)'}`,
                            color: active ? 'var(--on-accent)' : 'var(--label-secondary)'
                          }}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="button"
                  className="ios-grouped-row ios-press"
                  onClick={() => setActiveSheet('change')}
                  style={{ width: '100%', textAlign: 'left' }}
                >
                  <div className="ios-row-icon" aria-hidden="true">
                    <KeyRound size={17} />
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 15, fontWeight: 500 }}>Change vault passcode</div>
                    <div style={{ fontSize: 12, color: 'var(--label-secondary)' }}>
                      Update the passcode used to unlock this device
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  className="ios-grouped-row ios-press"
                  onClick={() => setActiveSheet('disable')}
                  style={{ width: '100%', textAlign: 'left' }}
                >
                  <div className="ios-row-icon" aria-hidden="true">
                    <Unlock size={17} />
                  </div>
                  <div style={{ flex: 1 }}>
                    <div
                      style={{
                        fontSize: 15,
                        fontWeight: 500,
                        color: 'var(--destructive)'
                      }}
                    >
                      Disable Passcode Vault
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--label-secondary)' }}>
                      Requires current passcode; reverts to device-key mode
                    </div>
                  </div>
                </button>
              </>
            )}

            {/* Privacy Veil Toggle (available in both modes) */}
            <div className="ios-grouped-row">
              <div className="ios-row-icon" aria-hidden="true">
                <Shield size={17} />
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 15, fontWeight: 500 }}>Privacy veil</div>
                <div style={{ fontSize: 12, color: 'var(--label-secondary)' }}>
                  Apply a 34px frosted screen veil when switching tabs or windows
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-label="Toggle privacy veil"
                aria-checked={Boolean(vaultStatus.veil)}
                className={`ios-switch ${vaultStatus.veil ? 'on' : ''}`}
                onClick={async () => {
                  const next = !vaultStatus.veil;
                  await onUpdateVaultPrefs({ veil: next });
                  onShowToast(next ? 'Privacy veil enabled' : 'Privacy veil disabled');
                }}
              >
                <span className="ios-switch-thumb" />
              </button>
            </div>
          </div>
        </section>

        {/* Honest Threat-Model Card */}
        <section className="ios-grouped-section">
          <div
            className="ios-grouped-header"
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}
          >
            <span>Protection Scope</span>
            <InfoTip
              title="Technical Threat Model"
              details="TMDB credentials and backup passphrases are sealed in IndexedDB (never plaintext localStorage). Passcode Vault encrypts local IndexedDB stores with AES-256-GCM (PBKDF2-SHA256, 600,000 iterations), and locking reloads the page to clear the non-extractable working key from memory."
            />
          </div>
          <div className="ios-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div>
              <div
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: 11,
                  fontWeight: 600,
                  letterSpacing: '0.08em',
                  color: 'var(--status-done)',
                  textTransform: 'uppercase'
                }}
              >
                What this protects
              </div>
              <p style={{ fontSize: 13.5, color: 'var(--label-secondary)', lineHeight: 1.55, marginTop: 4 }}>
                Data saved in this browser: your API key, backup passphrase, and (when Passcode
                Vault is on) your entire show archive. Locking clears the session key immediately.
              </p>
            </div>

            <div style={{ borderTop: '1px solid var(--separator)', paddingTop: 12 }}>
              <div
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: 11,
                  fontWeight: 600,
                  letterSpacing: '0.08em',
                  color: 'var(--accent)',
                  textTransform: 'uppercase'
                }}
              >
                What this does not protect
              </div>
              <p style={{ fontSize: 13.5, color: 'var(--label-secondary)', lineHeight: 1.55, marginTop: 4 }}>
                A compromised device, malicious browser extensions, or someone using your computer
                while the vault is unlocked.
              </p>
            </div>
          </div>
        </section>
      </div>

      {/* Enable / Change / Disable Passcode Sheet */}
      {activeSheet !== null && (
        <div className="ios-modal-backdrop" onClick={closeSheet}>
          <div
            ref={sheetRef}
            className="ios-sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="vault-sheet-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="ios-sheet-handle" aria-hidden="true" />
            <h3 id="vault-sheet-title" style={{ marginBottom: 6 }}>
              {activeSheet === 'enable'
                ? 'Enable Passcode Vault'
                : activeSheet === 'change'
                  ? 'Change Vault Passcode'
                  : 'Disable Passcode Vault'}
            </h3>
            <p style={{ fontSize: 13, color: 'var(--label-secondary)', marginBottom: 16, lineHeight: 1.5 }}>
              {activeSheet === 'enable'
                ? 'Choose a passcode of at least 8 characters. Warning: it cannot be recovered — forgetting it requires erasing local browser data.'
                : activeSheet === 'change'
                  ? 'Enter your current passcode and choose a new one (minimum 8 characters).'
                  : 'Enter your current passcode to decrypt your local stores back to standard device-key mode.'}
            </p>

            <form onSubmit={handleSheetSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {(activeSheet === 'change' || activeSheet === 'disable') && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    background: 'var(--bg-tertiary)',
                    border: '1px solid var(--separator-strong)',
                    borderRadius: 'var(--radius-btn)',
                    height: 46,
                    padding: '0 8px 0 12px'
                  }}
                >
                  <input
                    type={showPass ? 'text' : 'password'}
                    autoFocus
                    aria-label="Current passcode"
                    value={currentPass}
                    onChange={(e) => {
                      setCurrentPass(e.target.value);
                      setSheetError(null);
                    }}
                    placeholder="Current passcode"
                    style={{
                      flex: 1,
                      height: '100%',
                      fontFamily: 'var(--font-mono)',
                      fontSize: 14
                    }}
                  />
                  <button
                    type="button"
                    className="ios-press"
                    aria-label={showPass ? 'Hide passcode' : 'Show passcode'}
                    onClick={() => setShowPass((v) => !v)}
                    style={{ width: 34, height: 34, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: 'var(--label-secondary)' }}
                  >
                    {showPass ? <EyeOff size={15} aria-hidden="true" /> : <Eye size={15} aria-hidden="true" />}
                  </button>
                </div>
              )}

              {(activeSheet === 'enable' || activeSheet === 'change') && (
                <>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      background: 'var(--bg-tertiary)',
                      border: '1px solid var(--separator-strong)',
                      borderRadius: 'var(--radius-btn)',
                      height: 46,
                      padding: '0 8px 0 12px'
                    }}
                  >
                    <input
                      type={showPass ? 'text' : 'password'}
                      autoFocus={activeSheet === 'enable'}
                      aria-label="New passcode"
                      value={newPass}
                      onChange={(e) => {
                        setNewPass(e.target.value);
                        setSheetError(null);
                      }}
                      placeholder="New passcode (min 8 chars)"
                      style={{
                        flex: 1,
                        height: '100%',
                        fontFamily: 'var(--font-mono)',
                        fontSize: 14
                      }}
                    />
                    {activeSheet === 'enable' && (
                      <button
                        type="button"
                        className="ios-press"
                        aria-label={showPass ? 'Hide passcode' : 'Show passcode'}
                        onClick={() => setShowPass((v) => !v)}
                        style={{ width: 34, height: 34, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: 'var(--label-secondary)' }}
                      >
                        {showPass ? <EyeOff size={15} aria-hidden="true" /> : <Eye size={15} aria-hidden="true" />}
                      </button>
                    )}
                  </div>

                  {/* Live Strength Meter */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div
                      className="ticks"
                      role="progressbar"
                      aria-label="Passcode strength"
                      aria-valuenow={strength.score}
                      aria-valuemin={0}
                      aria-valuemax={4}
                    >
                      <i style={{ width: `${(strength.score / 4) * 100}%` }} />
                    </div>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        fontFamily: 'var(--font-mono)',
                        fontSize: 11,
                        color: 'var(--label-secondary)'
                      }}
                    >
                      <span>
                        {strength.label.toUpperCase()}
                        {strength.entropyBits > 0 ? ` · ~${strength.entropyBits} BITS` : ''}
                      </span>
                      <span>{strength.hint}</span>
                    </div>
                  </div>

                  <input
                    type={showPass ? 'text' : 'password'}
                    aria-label="Confirm new passcode"
                    value={confirmPass}
                    onChange={(e) => {
                      setConfirmPass(e.target.value);
                      setSheetError(null);
                    }}
                    placeholder="Confirm passcode"
                    style={{
                      height: 46,
                      padding: '0 12px',
                      background: 'var(--bg-tertiary)',
                      border: '1px solid var(--separator-strong)',
                      borderRadius: 'var(--radius-btn)',
                      fontFamily: 'var(--font-mono)',
                      fontSize: 14
                    }}
                  />
                </>
              )}

              {sheetError && (
                <div
                  role="alert"
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: 12,
                    color: 'var(--destructive)'
                  }}
                >
                  {sheetError}
                </div>
              )}

              <div style={{ display: 'flex', gap: 10, marginTop: 4 }}>
                <button
                  type="button"
                  disabled={busy}
                  className="ios-btn-secondary ios-press"
                  onClick={closeSheet}
                  style={{ flex: 1 }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="ios-btn-primary ios-press"
                  style={{
                    flex: 1,
                    background: activeSheet === 'disable' ? 'var(--destructive)' : undefined,
                    color: activeSheet === 'disable' ? '#fffaf5' : undefined
                  }}
                >
                  {busy
                    ? 'Working…'
                    : activeSheet === 'enable'
                      ? 'Seal Vault'
                      : activeSheet === 'change'
                        ? 'Update'
                        : 'Disable'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

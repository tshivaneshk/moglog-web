import { del, get, set } from 'idb-keyval';

const DEVICE_KEY_IDB = 'moglog_device_key_v1';
const VAULT_META_IDB = 'moglog_vault_meta_v1';
const PBKDF2_ITERATIONS = 600_000;
const MAX_LOCKOUT_MS = 15 * 60 * 1000;

export type VaultMode = 'device' | 'passcode';
export type VaultAutoLockMin = 0 | 1 | 5 | 15 | 30;

export interface SealedEnvelope {
  __mgl: 1;
  iv: string;
  ct: string;
}

interface StoredVaultMeta {
  version: 1;
  mode: VaultMode;
  salt?: string;
  iterations?: number;
  wrapIv?: string;
  wrappedKey?: string;
  autoLockMin: VaultAutoLockMin;
  veil: boolean;
  failed: number;
  lockedUntil: number;
}

export interface VaultStatus {
  mode: VaultMode;
  locked: boolean;
  autoLockMin: VaultAutoLockMin;
  veil: boolean;
  failed: number;
  lockedUntil: number;
  deviceKeyReady: boolean;
}

const DEFAULT_META: StoredVaultMeta = {
  version: 1,
  mode: 'device',
  autoLockMin: 15,
  veil: false,
  failed: 0,
  lockedUntil: 0
};

// Non-extractable working CryptoKey kept strictly in module memory.
let workingKey: CryptoKey | null = null;
let cachedMeta: StoredVaultMeta = { ...DEFAULT_META };
let deviceKeyReadyFlag = false;

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

function toArrayBuffer(u8: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(u8.byteLength);
  copy.set(u8);
  return copy.buffer;
}

export function isCryptoAvailable(): boolean {
  return Boolean(
    typeof window !== 'undefined' &&
      window.isSecureContext &&
      typeof window.crypto !== 'undefined' &&
      typeof window.crypto.subtle !== 'undefined'
  );
}

export function isSealedEnvelope(v: unknown): v is SealedEnvelope {
  if (!v || typeof v !== 'object') return false;
  const rec = v as Record<string, unknown>;
  return rec.__mgl === 1 && typeof rec.iv === 'string' && typeof rec.ct === 'string';
}

async function ensureDeviceKey(): Promise<CryptoKey | null> {
  if (!isCryptoAvailable()) return null;
  try {
    const existing = await get<CryptoKey>(DEVICE_KEY_IDB);
    if (existing && typeof existing === 'object' && 'type' in existing) {
      deviceKeyReadyFlag = true;
      return existing;
    }
  } catch {
    // regenerate if corrupted
  }
  const generated = await crypto.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    false, // non-extractable
    ['encrypt', 'decrypt']
  );
  await set(DEVICE_KEY_IDB, generated);
  deviceKeyReadyFlag = true;
  return generated;
}

async function deriveKek(
  passcode: string,
  salt: Uint8Array,
  iterations: number
): Promise<CryptoKey> {
  const baseKey = await crypto.subtle.importKey(
    'raw',
    toArrayBuffer(encoder.encode(passcode)),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: toArrayBuffer(salt),
      iterations,
      hash: 'SHA-256'
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['wrapKey', 'unwrapKey']
  );
}

function computeLockoutMs(failedCount: number): number {
  if (failedCount < 5) return 0;
  // 5s doubling after 5th failure: 5s, 10s, 20s, 40s... capped at 15 minutes
  const seconds = 5 * Math.pow(2, failedCount - 5);
  return Math.min(MAX_LOCKOUT_MS, Math.round(seconds * 1000));
}

export function getVaultStatus(): VaultStatus {
  return {
    mode: cachedMeta.mode,
    locked: cachedMeta.mode === 'passcode' ? workingKey === null : false,
    autoLockMin: cachedMeta.autoLockMin,
    veil: cachedMeta.veil,
    failed: cachedMeta.failed || 0,
    lockedUntil: cachedMeta.lockedUntil || 0,
    deviceKeyReady: deviceKeyReadyFlag
  };
}

export function clearWorkingKey(): void {
  workingKey = null;
}

export async function initVault(): Promise<VaultStatus> {
  try {
    const stored = await get<StoredVaultMeta>(VAULT_META_IDB);
    if (stored && stored.version === 1) {
      cachedMeta = { ...DEFAULT_META, ...stored };
    } else {
      cachedMeta = { ...DEFAULT_META };
    }
  } catch {
    cachedMeta = { ...DEFAULT_META };
  }

  // Always ensure the non-extractable device CryptoKey exists so posture reflects hardware/IDB readiness
  const devKey = await ensureDeviceKey();

  if (cachedMeta.mode === 'passcode' && cachedMeta.wrappedKey && cachedMeta.salt && cachedMeta.wrapIv) {
    // Remain locked until unlock(passcode) succeeds
    return getVaultStatus();
  }

  cachedMeta.mode = 'device';
  workingKey = devKey;
  return getVaultStatus();
}

export async function unlock(
  passcode: string
): Promise<{ ok: boolean; error?: string; lockedUntil?: number; failed?: number }> {
  if (!isCryptoAvailable()) {
    return { ok: false, error: 'Web Crypto API requires a secure HTTPS or localhost context.' };
  }
  if (
    cachedMeta.mode !== 'passcode' ||
    !cachedMeta.wrappedKey ||
    !cachedMeta.salt ||
    !cachedMeta.wrapIv
  ) {
    const devKey = await ensureDeviceKey();
    workingKey = devKey;
    return { ok: true };
  }

  const now = Date.now();
  if (cachedMeta.lockedUntil > now) {
    return {
      ok: false,
      error: 'Vault temporarily locked due to failed attempts.',
      lockedUntil: cachedMeta.lockedUntil,
      failed: cachedMeta.failed
    };
  }

  try {
    const salt = base64ToBytes(cachedMeta.salt);
    const wrapIv = base64ToBytes(cachedMeta.wrapIv);
    const wrapped = base64ToBytes(cachedMeta.wrappedKey);
    const kek = await deriveKek(passcode, salt, cachedMeta.iterations || PBKDF2_ITERATIONS);

    const unwrapped = await crypto.subtle.unwrapKey(
      'raw',
      toArrayBuffer(wrapped),
      kek,
      { name: 'AES-GCM', iv: toArrayBuffer(wrapIv) },
      { name: 'AES-GCM', length: 256 },
      false, // non-extractable working key in memory
      ['encrypt', 'decrypt']
    );

    workingKey = unwrapped;
    if (cachedMeta.failed > 0 || cachedMeta.lockedUntil > 0) {
      cachedMeta = { ...cachedMeta, failed: 0, lockedUntil: 0 };
      await set(VAULT_META_IDB, cachedMeta);
    }
    return { ok: true, failed: 0, lockedUntil: 0 };
  } catch {
    const failed = (cachedMeta.failed || 0) + 1;
    const delay = computeLockoutMs(failed);
    const lockedUntil = delay > 0 ? Date.now() + delay : 0;
    cachedMeta = { ...cachedMeta, failed, lockedUntil };
    await set(VAULT_META_IDB, cachedMeta);
    return {
      ok: false,
      error:
        delay > 0
          ? 'Incorrect passcode. Exponential lockout engaged.'
          : `Incorrect passcode (${failed}/5 before lockout).`,
      lockedUntil,
      failed
    };
  }
}

export async function enablePasscode(
  passcode: string,
  prefs?: Partial<{ autoLockMin: VaultAutoLockMin; veil: boolean }>
): Promise<VaultStatus> {
  if (!isCryptoAvailable()) {
    throw new Error('Web Crypto API is unavailable in this context.');
  }
  if (!passcode || passcode.length < 8) {
    throw new Error('Passcode must be at least 8 characters.');
  }

  const salt = crypto.getRandomValues(new Uint8Array(16));
  const wrapIv = crypto.getRandomValues(new Uint8Array(12));
  const kek = await deriveKek(passcode, salt, PBKDF2_ITERATIONS);

  // Generate ephemeral extractable master key strictly to wrap it once, then unwrap as non-extractable
  const ephemeralMaster = await crypto.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt']
  );

  const wrappedBuf = await crypto.subtle.wrapKey(
    'raw',
    ephemeralMaster,
    kek,
    { name: 'AES-GCM', iv: toArrayBuffer(wrapIv) }
  );

  const nonExtractableWorking = await crypto.subtle.unwrapKey(
    'raw',
    wrappedBuf,
    kek,
    { name: 'AES-GCM', iv: toArrayBuffer(wrapIv) },
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );

  workingKey = nonExtractableWorking;
  cachedMeta = {
    version: 1,
    mode: 'passcode',
    salt: bytesToBase64(salt),
    iterations: PBKDF2_ITERATIONS,
    wrapIv: bytesToBase64(wrapIv),
    wrappedKey: bytesToBase64(new Uint8Array(wrappedBuf)),
    autoLockMin: prefs?.autoLockMin ?? cachedMeta.autoLockMin ?? 15,
    veil: prefs?.veil ?? cachedMeta.veil ?? false,
    failed: 0,
    lockedUntil: 0
  };
  await set(VAULT_META_IDB, cachedMeta);
  return getVaultStatus();
}

export async function disablePasscode(currentPasscode: string): Promise<VaultStatus> {
  const verify = await unlock(currentPasscode);
  if (!verify.ok) {
    throw new Error(verify.error || 'Current passcode is incorrect.');
  }

  const devKey = await ensureDeviceKey();
  workingKey = devKey;
  cachedMeta = {
    version: 1,
    mode: 'device',
    autoLockMin: cachedMeta.autoLockMin,
    veil: cachedMeta.veil,
    failed: 0,
    lockedUntil: 0
  };
  await set(VAULT_META_IDB, cachedMeta);
  return getVaultStatus();
}

export async function changePasscode(
  currentPasscode: string,
  newPasscode: string
): Promise<VaultStatus> {
  if (!newPasscode || newPasscode.length < 8) {
    throw new Error('New passcode must be at least 8 characters.');
  }
  if (
    cachedMeta.mode !== 'passcode' ||
    !cachedMeta.wrappedKey ||
    !cachedMeta.salt ||
    !cachedMeta.wrapIv
  ) {
    throw new Error('Passcode vault is not enabled.');
  }
  if (cachedMeta.lockedUntil > Date.now()) {
    throw new Error('Vault is temporarily locked. Wait for lockout timer to expire.');
  }

  // Unwrap existing master key inside local scope using current passcode, then re-wrap with fresh salt & IV
  let tempExtractable: CryptoKey;
  try {
    const oldSalt = base64ToBytes(cachedMeta.salt);
    const oldIv = base64ToBytes(cachedMeta.wrapIv);
    const oldWrapped = base64ToBytes(cachedMeta.wrappedKey);
    const oldKek = await deriveKek(
      currentPasscode,
      oldSalt,
      cachedMeta.iterations || PBKDF2_ITERATIONS
    );
    tempExtractable = await crypto.subtle.unwrapKey(
      'raw',
      toArrayBuffer(oldWrapped),
      oldKek,
      { name: 'AES-GCM', iv: toArrayBuffer(oldIv) },
      { name: 'AES-GCM', length: 256 },
      true,
      ['encrypt', 'decrypt']
    );
  } catch {
    const failed = (cachedMeta.failed || 0) + 1;
    const delay = computeLockoutMs(failed);
    const lockedUntil = delay > 0 ? Date.now() + delay : 0;
    cachedMeta = { ...cachedMeta, failed, lockedUntil };
    await set(VAULT_META_IDB, cachedMeta);
    throw new Error('Current passcode is incorrect.');
  }

  const newSalt = crypto.getRandomValues(new Uint8Array(16));
  const newWrapIv = crypto.getRandomValues(new Uint8Array(12));
  const newKek = await deriveKek(newPasscode, newSalt, PBKDF2_ITERATIONS);

  const newWrappedBuf = await crypto.subtle.wrapKey(
    'raw',
    tempExtractable,
    newKek,
    { name: 'AES-GCM', iv: toArrayBuffer(newWrapIv) }
  );

  workingKey = await crypto.subtle.unwrapKey(
    'raw',
    newWrappedBuf,
    newKek,
    { name: 'AES-GCM', iv: toArrayBuffer(newWrapIv) },
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );

  cachedMeta = {
    ...cachedMeta,
    salt: bytesToBase64(newSalt),
    iterations: PBKDF2_ITERATIONS,
    wrapIv: bytesToBase64(newWrapIv),
    wrappedKey: bytesToBase64(new Uint8Array(newWrappedBuf)),
    failed: 0,
    lockedUntil: 0
  };
  await set(VAULT_META_IDB, cachedMeta);
  return getVaultStatus();
}

export async function updateVaultPrefs(
  prefs: Partial<{ autoLockMin: VaultAutoLockMin; veil: boolean }>
): Promise<VaultStatus> {
  cachedMeta = {
    ...cachedMeta,
    ...(prefs.autoLockMin !== undefined ? { autoLockMin: prefs.autoLockMin } : {}),
    ...(prefs.veil !== undefined ? { veil: prefs.veil } : {})
  };
  await set(VAULT_META_IDB, cachedMeta);
  return getVaultStatus();
}

export async function destroyVault(): Promise<void> {
  workingKey = null;
  deviceKeyReadyFlag = false;
  cachedMeta = { ...DEFAULT_META };
  await Promise.all([del(VAULT_META_IDB), del(DEVICE_KEY_IDB)]);
}

async function getActiveCryptoKey(): Promise<CryptoKey> {
  if (workingKey) return workingKey;
  if (cachedMeta.mode === 'device') {
    const devKey = await ensureDeviceKey();
    if (devKey) {
      workingKey = devKey;
      return devKey;
    }
  }
  throw new Error('Vault key is unavailable or sealed.');
}

export async function sealString(plaintext: string, aad: string): Promise<SealedEnvelope> {
  const key = await getActiveCryptoKey();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ctBuf = await crypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv: toArrayBuffer(iv),
      additionalData: toArrayBuffer(encoder.encode(aad))
    },
    key,
    toArrayBuffer(encoder.encode(plaintext))
  );
  return {
    __mgl: 1,
    iv: bytesToBase64(iv),
    ct: bytesToBase64(new Uint8Array(ctBuf))
  };
}

export async function openString(envelope: unknown, aad: string): Promise<string> {
  if (!isSealedEnvelope(envelope)) {
    throw new Error('Invalid sealed envelope.');
  }
  const key = await getActiveCryptoKey();
  const iv = base64ToBytes(envelope.iv);
  const ct = base64ToBytes(envelope.ct);
  const plainBuf = await crypto.subtle.decrypt(
    {
      name: 'AES-GCM',
      iv: toArrayBuffer(iv),
      additionalData: toArrayBuffer(encoder.encode(aad))
    },
    key,
    toArrayBuffer(ct)
  );
  return decoder.decode(plainBuf);
}

export async function sealJson(value: unknown, aad = 'moglog-store:v1'): Promise<SealedEnvelope> {
  return sealString(JSON.stringify(value), aad);
}

export async function openJson<T>(envelope: unknown, aad = 'moglog-store:v1'): Promise<T> {
  const text = await openString(envelope, aad);
  return JSON.parse(text) as T;
}

export function estimateStrength(passcode: string): {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
  entropyBits: number;
  hint: string;
} {
  if (!passcode) {
    return { score: 0, label: 'Empty', entropyBits: 0, hint: 'Minimum 8 characters required.' };
  }
  let pool = 0;
  if (/[a-z]/.test(passcode)) pool += 26;
  if (/[A-Z]/.test(passcode)) pool += 26;
  if (/[0-9]/.test(passcode)) pool += 10;
  if (/[^A-Za-z0-9]/.test(passcode)) pool += 33;
  if (pool === 0) pool = 32;

  const uniqueRatio = new Set(passcode).size / passcode.length;
  const rawBits = passcode.length * Math.log2(pool);
  const effectiveBits = Math.round(rawBits * (0.55 + 0.45 * uniqueRatio));

  if (passcode.length < 8) {
    return {
      score: 0,
      label: 'Too short',
      entropyBits: effectiveBits,
      hint: `Add ${8 - passcode.length} more character${8 - passcode.length === 1 ? '' : 's'}.`
    };
  }
  if (effectiveBits < 45) {
    return {
      score: 1,
      label: 'Weak',
      entropyBits: effectiveBits,
      hint: 'Mix words, uppercase, numbers, or symbols.'
    };
  }
  if (effectiveBits < 64) {
    return {
      score: 2,
      label: 'Fair',
      entropyBits: effectiveBits,
      hint: 'Good length; adding another word increases brute-force resistance.'
    };
  }
  if (effectiveBits < 85) {
    return {
      score: 3,
      label: 'Strong',
      entropyBits: effectiveBits,
      hint: 'Strong key-wrapping entropy with 600k PBKDF2 rounds.'
    };
  }
  return {
    score: 4,
    label: 'High-entropy',
    entropyBits: effectiveBits,
    hint: 'Excellent resistance against offline key-unwrapping.'
  };
}

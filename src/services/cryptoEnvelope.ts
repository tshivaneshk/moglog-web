/**
 * Versioned client-side encryption envelope for Cloud Backup and `.moglog` file exports.
 * 100% binary-compatible with Android's `BackupCryptoEnvelope.kt`:
 * - KDF: PBKDF2WithHmacSHA256, 600,000 iterations, 16-byte random salt, 256-bit derived key
 * - Cipher: AES-GCM, 12-byte random IV, 128-bit authentication tag
 * - AAD: "moglog-backup:v<schemaVersion>:uid=<uid>" bound into GCM authentication tag
 */

export const FORMAT_MAGIC = 'MOGLOG_ENC_V1';
export const CURRENT_SCHEMA_VERSION = 1;
export const KDF_ALGO = 'PBKDF2WithHmacSHA256';
export const DEFAULT_ITERATIONS = 600_000;

export interface BackupEnvelopePayload {
  format: string;
  schemaVersion: number;
  kdf: string;
  kdfIterations: number;
  salt: string;
  iv: string;
  ciphertext: string;
  uid: string;
  createdAt?: number;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64.trim());
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function buildAad(uid: string, schemaVersion: number): Uint8Array {
  return new TextEncoder().encode(`moglog-backup:v${schemaVersion}:uid=${uid}`);
}

async function deriveAesGcmKey(
  passphrase: string,
  salt: Uint8Array,
  iterations: number
): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const baseKey = await window.crypto.subtle.importKey(
    'raw',
    enc.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );

  return window.crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations,
      hash: 'SHA-256'
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptBackupEnvelope(
  plaintextJson: string,
  passphrase: string,
  uid = 'local',
  schemaVersion = CURRENT_SCHEMA_VERSION,
  iterations = DEFAULT_ITERATIONS
): Promise<BackupEnvelopePayload> {
  if (!passphrase || !passphrase.trim()) {
    throw new Error('Passphrase must not be blank');
  }

  const salt = window.crypto.getRandomValues(new Uint8Array(16));
  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesGcmKey(passphrase, salt, iterations);
  const aad = buildAad(uid, schemaVersion);
  const plainBytes = new TextEncoder().encode(plaintextJson);

  const encryptedBuffer = await window.crypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv: iv as BufferSource,
      additionalData: aad as BufferSource,
      tagLength: 128
    },
    key,
    plainBytes
  );

  return {
    format: FORMAT_MAGIC,
    schemaVersion,
    kdf: KDF_ALGO,
    kdfIterations: iterations,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(encryptedBuffer)),
    uid,
    createdAt: Date.now()
  };
}

export async function decryptBackupEnvelope(
  envelope: BackupEnvelopePayload,
  passphrase: string,
  expectedUid?: string
): Promise<string> {
  if (!passphrase || !passphrase.trim()) {
    throw new Error('Passphrase required to decrypt backup');
  }

  const uidForAad = expectedUid || envelope.uid || 'local';
  const salt = base64ToBytes(envelope.salt);
  const iv = base64ToBytes(envelope.iv);
  const ciphertextBytes = base64ToBytes(envelope.ciphertext);
  const iterations = Math.min(2_000_000, Math.max(10_000, envelope.kdfIterations || DEFAULT_ITERATIONS));

  const key = await deriveAesGcmKey(passphrase, salt, iterations);
  const aad = buildAad(uidForAad, envelope.schemaVersion || CURRENT_SCHEMA_VERSION);

  const decryptedBuffer = await window.crypto.subtle.decrypt(
    {
      name: 'AES-GCM',
      iv: iv as BufferSource,
      additionalData: aad as BufferSource,
      tagLength: 128
    },
    key,
    ciphertextBytes as BufferSource
  );

  return new TextDecoder().decode(decryptedBuffer);
}

export function parseEnvelopeOrNull(rawJson: string): BackupEnvelopePayload | null {
  const trimmed = rawJson.trim();
  if (!trimmed.startsWith('{')) return null;
  try {
    const parsed = JSON.parse(trimmed) as Partial<BackupEnvelopePayload>;
    if (
      parsed &&
      parsed.format === FORMAT_MAGIC &&
      typeof parsed.salt === 'string' &&
      parsed.salt.length > 0 &&
      typeof parsed.iv === 'string' &&
      parsed.iv.length > 0 &&
      typeof parsed.ciphertext === 'string' &&
      parsed.ciphertext.length > 0
    ) {
      return {
        format: parsed.format,
        schemaVersion: typeof parsed.schemaVersion === 'number' ? parsed.schemaVersion : CURRENT_SCHEMA_VERSION,
        kdf: parsed.kdf || KDF_ALGO,
        kdfIterations: typeof parsed.kdfIterations === 'number' ? parsed.kdfIterations : DEFAULT_ITERATIONS,
        salt: parsed.salt,
        iv: parsed.iv,
        ciphertext: parsed.ciphertext,
        uid: parsed.uid || 'local',
        createdAt: parsed.createdAt
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function isValidTmdbCredential(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  // Never accept the legacy revoked hardcoded key from v1.0
  if (trimmed.toLowerCase() === 'b30d871ab7f51c18054f0e6d0921da16') return false;
  const v3HexRegex = /^[a-fA-F0-9]{32}$/;
  const v4JwtRegex = /^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
  return v3HexRegex.test(trimmed) || v4JwtRegex.test(trimmed);
}

const TMDB_ENVELOPE_FORMAT = 'MOGLOG_TMDB_V1';
const TMDB_ENVELOPE_ITERATIONS = 100_000;

function deriveAccountSecretMaterial(uid: string): string {
  return `moglog-account-secret:v1:${uid}`;
}

function buildTmdbAad(uid: string): Uint8Array {
  return new TextEncoder().encode(`moglog-tmdb:v1:uid=${uid}`);
}

export async function encryptTmdbEnvelope(apiKey: string, uid: string): Promise<string> {
  const clean = apiKey.trim();
  if (!clean) throw new Error('API key must not be blank');
  const salt = window.crypto.getRandomValues(new Uint8Array(16));
  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesGcmKey(
    deriveAccountSecretMaterial(uid),
    salt,
    TMDB_ENVELOPE_ITERATIONS
  );
  const aad = buildTmdbAad(uid);
  const plainBytes = new TextEncoder().encode(clean);
  const encryptedBuffer = await window.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource, additionalData: aad as BufferSource, tagLength: 128 },
    key,
    plainBytes
  );
  return JSON.stringify({
    format: TMDB_ENVELOPE_FORMAT,
    kdf: KDF_ALGO,
    kdfIterations: TMDB_ENVELOPE_ITERATIONS,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(encryptedBuffer)),
    uid
  });
}

export async function decryptTmdbEnvelope(serialized: string, uid: string): Promise<string | null> {
  try {
    const parsed = JSON.parse(serialized) as Record<string, unknown>;
    if (!parsed || parsed.format !== TMDB_ENVELOPE_FORMAT || parsed.uid !== uid) return null;
    const iterations = Number(parsed.kdfIterations || TMDB_ENVELOPE_ITERATIONS);
    if (iterations < 10_000 || iterations > 1_000_000) return null;
    const salt = base64ToBytes(String(parsed.salt || ''));
    const iv = base64ToBytes(String(parsed.iv || ''));
    const ciphertext = base64ToBytes(String(parsed.ciphertext || ''));
    const key = await deriveAesGcmKey(deriveAccountSecretMaterial(uid), salt, iterations);
    const aad = buildTmdbAad(uid);
    const decryptedBuffer = await window.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv as BufferSource, additionalData: aad as BufferSource, tagLength: 128 },
      key,
      ciphertext as BufferSource
    );
    const plain = new TextDecoder().decode(decryptedBuffer).trim();
    return isValidTmdbCredential(plain) ? plain : null;
  } catch {
    return null;
  }
}

export function sanitizeExternalUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

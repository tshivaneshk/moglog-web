import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut as fbSignOut,
  deleteUser,
  onAuthStateChanged,
  User
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  deleteDoc,
  collection,
  getDocs,
  deleteField
} from 'firebase/firestore';
import { AppSettings, Drama } from '../types/models';
import {
  BackupEnvelopePayload,
  CURRENT_SCHEMA_VERSION,
  DEFAULT_ITERATIONS,
  decryptBackupEnvelope,
  encryptBackupEnvelope,
  FORMAT_MAGIC,
  KDF_ALGO
} from './cryptoEnvelope';
import { getBackupPassphrase, sanitizeImportedDramas } from './storage';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'AIzaSyBhb-VmC-7d2hUJnwPVaz1igxqJGyV1pIE',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'moglog-a07ad.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'moglog-a07ad',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'moglog-a07ad.firebasestorage.app',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '819495450860',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:819495450860:android:d5dacd303a819a24ef4dc9'
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const firestore = getFirestore(app);
const googleProvider = new GoogleAuthProvider();

const MAX_CHUNK_CHARS = 450_000;

function chunkString(str: string, size: number): string[] {
  if (!str) return [''];
  const chunks: string[] = [];
  for (let i = 0; i < str.length; i += size) {
    chunks.push(str.slice(i, i + size));
  }
  return chunks;
}

export function subscribeToAuthChanges(callback: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, callback);
}

export async function signInWithGooglePopup(): Promise<User> {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    return result.user;
  } catch (err: unknown) {
    // If popup was blocked by browser or iframe policy, fallback smoothly to redirect
    const fbError = err as { code?: string; message?: string };
    if (
      fbError?.code === 'auth/popup-blocked' ||
      fbError?.code === 'auth/popup-closed-by-user' ||
      fbError?.code === 'auth/cancelled-popup-request'
    ) {
      await signInWithRedirect(auth, googleProvider);
      throw new Error('Redirecting to Google Sign-In…');
    }
    throw err;
  }
}

export async function checkRedirectAuthResult(): Promise<User | null> {
  try {
    const res = await getRedirectResult(auth);
    return res?.user || null;
  } catch {
    return null;
  }
}

export async function signOutFirebase(): Promise<void> {
  await fbSignOut(auth);
}

export async function checkCloudAccountExists(uid: string): Promise<boolean> {
  try {
    const snap = await getDoc(doc(firestore, 'users', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function syncToCloudFirestore(
  dramas: Drama[],
  settings: AppSettings
): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Not signed in');
  const uid = user.uid;
  const now = Date.now();
  const passphrase = getBackupPassphrase();
  const useE2e = settings.encryptedCloudBackupEnabled && passphrase.trim().length > 0;

  const userDocRef = doc(firestore, 'users', uid);
  const backupCollRef = collection(firestore, 'users', uid, 'backup');

  if (useE2e) {
    const plaintextJson = JSON.stringify(dramas);
    const envelope = await encryptBackupEnvelope(plaintextJson, passphrase, uid);
    const chunks = chunkString(envelope.ciphertext, MAX_CHUNK_CHARS);

    for (let idx = 0; idx < chunks.length; idx++) {
      await setDoc(doc(backupCollRef, `chunk_${idx}`), {
        index: idx,
        totalChunks: chunks.length,
        encrypted: true,
        format: envelope.format,
        schemaVersion: envelope.schemaVersion,
        kdf: envelope.kdf,
        kdfIterations: envelope.kdfIterations,
        salt: envelope.salt,
        iv: envelope.iv,
        ciphertextChunk: chunks[idx],
        updatedAt: now
      });
    }

    const existingSnap = await getDocs(backupCollRef);
    for (const d of existingSnap.docs) {
      const idx = Number(d.data().index ?? -1);
      if (idx >= chunks.length) {
        await deleteDoc(d.ref);
      }
    }

    await setDoc(
      userDocRef,
      {
        encryptedBackup: true,
        backupChunks: chunks.length,
        lastSyncedAt: now,
        dramas: deleteField(),
        tmdbApiKey: deleteField(),
        profileImageBase64: settings.customProfileImageBase64
          ? settings.customProfileImageBase64
          : deleteField(),
        customDisplayName: settings.customDisplayName
          ? settings.customDisplayName
          : deleteField()
      },
      { merge: true }
    );
  } else {
    const json = JSON.stringify(dramas);
    const chunks = chunkString(json, MAX_CHUNK_CHARS);

    for (let idx = 0; idx < chunks.length; idx++) {
      await setDoc(doc(backupCollRef, `chunk_${idx}`), {
        index: idx,
        totalChunks: chunks.length,
        encrypted: false,
        payloadChunk: chunks[idx],
        updatedAt: now
      });
    }

    const existingSnap = await getDocs(backupCollRef);
    for (const d of existingSnap.docs) {
      const idx = Number(d.data().index ?? -1);
      if (idx >= chunks.length) {
        await deleteDoc(d.ref);
      }
    }

    await setDoc(
      userDocRef,
      {
        encryptedBackup: false,
        backupChunks: chunks.length,
        lastSyncedAt: now,
        dramas: deleteField(),
        tmdbApiKey: deleteField(),
        profileImageBase64: settings.customProfileImageBase64
          ? settings.customProfileImageBase64
          : deleteField(),
        customDisplayName: settings.customDisplayName
          ? settings.customDisplayName
          : deleteField()
      },
      { merge: true }
    );
  }
}

export async function syncProfileOnlyToCloud(settings: AppSettings): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const now = Date.now();
  const userDocRef = doc(firestore, 'users', user.uid);
  await setDoc(
    userDocRef,
    {
      lastSyncedAt: now,
      profileImageBase64: settings.customProfileImageBase64
        ? settings.customProfileImageBase64
        : deleteField(),
      customDisplayName: settings.customDisplayName
        ? settings.customDisplayName
        : deleteField()
    },
    { merge: true }
  );
}

export interface CloudRestoreResult {
  dramas: Drama[];
  profileImageBase64?: string;
  customDisplayName?: string;
  needsPassphrase?: boolean;
}

export async function fetchFromCloudFirestore(
  explicitPassphrase?: string
): Promise<CloudRestoreResult | null> {
  const user = auth.currentUser;
  if (!user) return null;
  const uid = user.uid;

  const userDocRef = doc(firestore, 'users', uid);
  const snapshot = await getDoc(userDocRef);
  if (!snapshot.exists()) return null;

  const rootData = snapshot.data() || {};
  if ('tmdbApiKey' in rootData) {
    try {
      await setDoc(userDocRef, { tmdbApiKey: deleteField() }, { merge: true });
    } catch {
      // ignore
    }
  }

  const profileImageBase64 =
    typeof rootData.profileImageBase64 === 'string' ? rootData.profileImageBase64 : undefined;
  const customDisplayName =
    typeof rootData.customDisplayName === 'string' ? rootData.customDisplayName : undefined;

  const backupSnap = await getDocs(collection(firestore, 'users', uid, 'backup'));
  const backupDocs = backupSnap.docs
    .map((d) => d.data())
    .sort((a, b) => Number(a.index || 0) - Number(b.index || 0));

  if (backupDocs.length > 0) {
    const firstDoc = backupDocs[0];
    const isEncrypted = Boolean(firstDoc.encrypted);
    if (isEncrypted) {
      const pass = (explicitPassphrase || getBackupPassphrase()).trim();
      if (!pass) {
        return { dramas: [], profileImageBase64, customDisplayName, needsPassphrase: true };
      }
      const fullCiphertext = backupDocs.map((d) => String(d.ciphertextChunk || '')).join('');
      const envelope: BackupEnvelopePayload = {
        format: String(firstDoc.format || FORMAT_MAGIC),
        schemaVersion: Number(firstDoc.schemaVersion || CURRENT_SCHEMA_VERSION),
        kdf: String(firstDoc.kdf || KDF_ALGO),
        kdfIterations: Number(firstDoc.kdfIterations || DEFAULT_ITERATIONS),
        salt: String(firstDoc.salt || ''),
        iv: String(firstDoc.iv || ''),
        ciphertext: fullCiphertext,
        uid
      };
      const decryptedJson = await decryptBackupEnvelope(envelope, pass, uid);
      const parsed = JSON.parse(decryptedJson);
      return {
        dramas: sanitizeImportedDramas(parsed),
        profileImageBase64,
        customDisplayName
      };
    } else {
      const fullJson = backupDocs.map((d) => String(d.payloadChunk || '')).join('');
      if (fullJson.trim()) {
        const parsed = JSON.parse(fullJson);
        return {
          dramas: sanitizeImportedDramas(parsed),
          profileImageBase64,
          customDisplayName
        };
      }
    }
  }

  if (Array.isArray(rootData.dramas)) {
    return {
      dramas: sanitizeImportedDramas(rootData.dramas),
      profileImageBase64,
      customDisplayName
    };
  }

  return {
    dramas: [],
    profileImageBase64,
    customDisplayName
  };
}

export async function deleteCloudAccountAndData(): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Not signed in');
  const uid = user.uid;
  const backupSnap = await getDocs(collection(firestore, 'users', uid, 'backup'));
  for (const d of backupSnap.docs) {
    await deleteDoc(d.ref);
  }
  await deleteDoc(doc(firestore, 'users', uid));
  await deleteUser(user);
}

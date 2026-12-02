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
  browserPopupRedirectResolver,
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
  deleteField,
  onSnapshot,
  writeBatch,
  query,
  orderBy,
  limit
} from 'firebase/firestore';
import { AppSettings, Drama, FriendProfile, CircleNudge, SharedShowItem, ShowComment } from '../types/models';
import { generateInviteCode, normalizeInviteCode } from './watchCircle';
import {
  BackupEnvelopePayload,
  CURRENT_SCHEMA_VERSION,
  DEFAULT_ITERATIONS,
  decryptBackupEnvelope,
  decryptTmdbEnvelope,
  encryptBackupEnvelope,
  encryptTmdbEnvelope,
  FORMAT_MAGIC,
  isValidTmdbCredential,
  KDF_ALGO
} from './cryptoEnvelope';
import { getBackupPassphrase, getTmdbCredential, sanitizeImportedDramas, setTmdbCredential } from './storage';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'AIzaSyBF2gNFserJuIFdiAQGEr9TYZJ7K-EGsnI',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'moglog-a07ad.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'moglog-a07ad',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'moglog-a07ad.firebasestorage.app',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '819495450860',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:819495450860:web:f951b74e5d81767fef4dc9'
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const firestore = getFirestore(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.addScope('profile');
googleProvider.addScope('email');
googleProvider.setCustomParameters({
  prompt: 'select_account'
});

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
  const result = await signInWithPopup(auth, googleProvider, browserPopupRedirectResolver);
  return result.user;
}

export async function signInWithGoogleRedirect(): Promise<void> {
  await signInWithRedirect(auth, googleProvider, browserPopupRedirectResolver);
}

export async function checkRedirectAuthResult(): Promise<User | null> {
  try {
    const res = await getRedirectResult(auth);
    return res?.user || null;
  } catch (err: unknown) {
    console.error('getRedirectResult error:', err);
    return null;
  }
}

export async function signOutFirebase(): Promise<void> {
  await fbSignOut(auth);
  // Clear local TMDB key on sign-out so guests or other accounts don't inherit it
  setTmdbCredential('');
}

export async function syncTmdbCredentialToCloud(apiKey: string): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const secretsRef = doc(firestore, 'users', user.uid, 'private', 'secrets');
  const clean = apiKey.trim();
  if (!clean) {
    await deleteDoc(secretsRef).catch(() => {});
    return;
  }
  if (!isValidTmdbCredential(clean)) return;
  const envelope = await encryptTmdbEnvelope(clean, user.uid);
  await setDoc(secretsRef, {
    tmdbEnvelope: envelope,
    updatedAt: Date.now()
  });
}

export async function reconcileTmdbCredentialWithCloud(): Promise<string> {
  const user = auth.currentUser;
  const localKey = getTmdbCredential();
  if (!user) return localKey;

  const secretsRef = doc(firestore, 'users', user.uid, 'private', 'secrets');
  try {
    const snap = await getDoc(secretsRef);
    if (snap.exists()) {
      const data = snap.data();
      const envStr = typeof data.tmdbEnvelope === 'string' ? data.tmdbEnvelope : '';
      if (envStr) {
        const decrypted = await decryptTmdbEnvelope(envStr, user.uid);
        if (decrypted) {
          if (decrypted !== localKey) {
            setTmdbCredential(decrypted);
          }
          return decrypted;
        }
      }
    }
    // Cloud has no key yet: if user entered one locally before signing in, back it up securely
    if (localKey) {
      await syncTmdbCredentialToCloud(localKey);
    }
  } catch {
    // Non-fatal: keep local credential working offline
  }
  return getTmdbCredential();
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
  settings: AppSettings,
  explicitTimestamp?: number
): Promise<number> {
  const user = auth.currentUser;
  if (!user) throw new Error('Not signed in');
  const uid = user.uid;
  const now = explicitTimestamp || Date.now();
  const passphrase = getBackupPassphrase();
  const useE2e = settings.encryptedCloudBackupEnabled && passphrase.trim().length > 0;

  const userDocRef = doc(firestore, 'users', uid);
  const backupCollRef = collection(firestore, 'users', uid, 'backup');

  if (dramas.length === 0) {
    try {
      const existingSnap = await getDocs(backupCollRef);
      if (!existingSnap.empty) {
        console.warn('Safety abort: Attempted to sync 0 shows over existing cloud backup.');
        return now;
      }
    } catch {
      // ignore
    }
  }

  if (useE2e) {
    const plaintextJson = JSON.stringify(dramas);
    const envelope = await encryptBackupEnvelope(plaintextJson, passphrase, uid);
    const chunks = chunkString(envelope.ciphertext, MAX_CHUNK_CHARS);
    const batch = writeBatch(firestore);

    for (let idx = 0; idx < chunks.length; idx++) {
      batch.set(doc(backupCollRef, `chunk_${idx}`), {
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

    // Proactively delete any extra chunks without an extra network read
    for (let extraIdx = chunks.length; extraIdx <= chunks.length + 2; extraIdx++) {
      batch.delete(doc(backupCollRef, `chunk_${extraIdx}`));
    }

    batch.set(
      userDocRef,
      {
        encryptedBackup: true,
        backupChunks: chunks.length,
        lastSyncedAt: now,
        topFourFavoriteIds: settings.topFourFavoriteIds || [],
        customCollections: settings.customCollections || [],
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
    await batch.commit();
  } else {
    const json = JSON.stringify(dramas);
    const chunks = chunkString(json, MAX_CHUNK_CHARS);
    const batch = writeBatch(firestore);

    for (let idx = 0; idx < chunks.length; idx++) {
      batch.set(doc(backupCollRef, `chunk_${idx}`), {
        index: idx,
        totalChunks: chunks.length,
        encrypted: false,
        payloadChunk: chunks[idx],
        updatedAt: now
      });
    }

    // Proactively delete any extra chunks without an extra network read
    for (let extraIdx = chunks.length; extraIdx <= chunks.length + 2; extraIdx++) {
      batch.delete(doc(backupCollRef, `chunk_${extraIdx}`));
    }

    batch.set(
      userDocRef,
      {
        encryptedBackup: false,
        backupChunks: chunks.length,
        lastSyncedAt: now,
        topFourFavoriteIds: settings.topFourFavoriteIds || [],
        customCollections: settings.customCollections || [],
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
    await batch.commit();
  }
  return now;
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
      topFourFavoriteIds: settings.topFourFavoriteIds || [],
      customCollections: settings.customCollections || [],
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
  customInviteCode?: string;
  topFourFavoriteIds?: number[];
  customCollections?: string[];
  needsPassphrase?: boolean;
}

export async function fetchFromCloudFirestore(
  explicitPassphrase?: string
): Promise<CloudRestoreResult | null> {
  const user = auth.currentUser;
  if (!user) return null;
  const uid = user.uid;

  const userDocRef = doc(firestore, 'users', uid);
  const [snapshot, backupSnap] = await Promise.all([
    getDoc(userDocRef),
    getDocs(collection(firestore, 'users', uid, 'backup'))
  ]);
  if (!snapshot.exists()) return null;

  const rootData = snapshot.data() || {};
  if ('tmdbApiKey' in rootData) {
    setDoc(userDocRef, { tmdbApiKey: deleteField() }, { merge: true }).catch(() => {});
  }

  const profileImageBase64 =
    typeof rootData.profileImageBase64 === 'string' ? rootData.profileImageBase64 : undefined;
  const customDisplayName =
    typeof rootData.customDisplayName === 'string' ? rootData.customDisplayName : undefined;
  const customInviteCode =
    typeof rootData.customInviteCode === 'string' && rootData.customInviteCode.trim().length === 6
      ? rootData.customInviteCode.trim()
      : undefined;
  const topFourFavoriteIds = Array.isArray(rootData.topFourFavoriteIds)
    ? rootData.topFourFavoriteIds.map((n: unknown) => Number(n)).filter((n: number) => !isNaN(n))
    : undefined;
  const customCollections = Array.isArray(rootData.customCollections)
    ? rootData.customCollections.map((s: unknown) => String(s)).filter(Boolean)
    : undefined;

  const backupDocs = backupSnap.docs
    .map((d) => d.data())
    .sort((a, b) => Number(a.index || 0) - Number(b.index || 0));

  if (backupDocs.length > 0) {
    const firstDoc = backupDocs[0];
    const isEncrypted = Boolean(firstDoc.encrypted);
    if (isEncrypted) {
      const pass = (explicitPassphrase || getBackupPassphrase()).trim();
      if (!pass) {
        return {
          dramas: [],
          profileImageBase64,
          customDisplayName,
          customInviteCode,
          topFourFavoriteIds,
          customCollections,
          needsPassphrase: true
        };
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
      const rawDramas = Array.isArray(parsed) ? parsed : (parsed && Array.isArray(parsed.dramas) ? parsed.dramas : []);
      if (parsed && typeof parsed.tmdbApiKey === 'string' && isValidTmdbCredential(parsed.tmdbApiKey)) {
        setTmdbCredential(parsed.tmdbApiKey);
      }
      return {
        dramas: sanitizeImportedDramas(rawDramas),
        profileImageBase64,
        customDisplayName,
        customInviteCode,
        topFourFavoriteIds,
        customCollections
      };
    } else {
      const fullJson = backupDocs.map((d) => String(d.payloadChunk || '')).join('');
      if (fullJson.trim()) {
        const parsed = JSON.parse(fullJson);
        const rawDramas = Array.isArray(parsed) ? parsed : (parsed && Array.isArray(parsed.dramas) ? parsed.dramas : []);
        if (parsed && typeof parsed.tmdbApiKey === 'string' && isValidTmdbCredential(parsed.tmdbApiKey)) {
          setTmdbCredential(parsed.tmdbApiKey);
        }
        return {
          dramas: sanitizeImportedDramas(rawDramas),
          profileImageBase64,
          customDisplayName,
          customInviteCode,
          topFourFavoriteIds,
          customCollections
        };
      }
    }
  }

  if (Array.isArray(rootData.dramas)) {
    return {
      dramas: sanitizeImportedDramas(rootData.dramas),
      profileImageBase64,
      customDisplayName,
      customInviteCode,
      topFourFavoriteIds,
      customCollections
    };
  }

  return {
    dramas: [],
    profileImageBase64,
    customDisplayName,
    customInviteCode,
    topFourFavoriteIds,
    customCollections
  };
}

export function subscribeToUserDocChanges(
  onUpdate: (data: {
    lastSyncedAt: number;
    hasPendingWrites: boolean;
    profileImageBase64?: string;
    customDisplayName?: string;
    customInviteCode?: string;
    topFourFavoriteIds?: number[];
    customCollections?: string[];
  }) => void
): () => void {
  const user = auth.currentUser;
  if (!user) return () => {};
  const userDocRef = doc(firestore, 'users', user.uid);
  return onSnapshot(userDocRef, (snap) => {
    if (!snap.exists()) return;
    if (snap.metadata.hasPendingWrites) return;
    const d = snap.data();
    onUpdate({
      lastSyncedAt: Number(d.lastSyncedAt || 0),
      hasPendingWrites: snap.metadata.hasPendingWrites,
      profileImageBase64: typeof d.profileImageBase64 === 'string' ? d.profileImageBase64 : undefined,
      customDisplayName: typeof d.customDisplayName === 'string' ? d.customDisplayName : undefined,
      customInviteCode:
        typeof d.customInviteCode === 'string' && d.customInviteCode.trim().length === 6
          ? d.customInviteCode.trim()
          : undefined,
      topFourFavoriteIds: Array.isArray(d.topFourFavoriteIds)
        ? d.topFourFavoriteIds.map((n: unknown) => Number(n)).filter((n: number) => !isNaN(n))
        : undefined,
      customCollections: Array.isArray(d.customCollections)
        ? d.customCollections.map((s: unknown) => String(s)).filter(Boolean)
        : undefined
    });
  });
}

export async function deleteCloudAccountAndData(): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Not signed in');
  const uid = user.uid;
  const backupSnap = await getDocs(collection(firestore, 'users', uid, 'backup'));
  for (const d of backupSnap.docs) {
    await deleteDoc(d.ref);
  }
  await deleteDoc(doc(firestore, 'users', uid, 'private', 'secrets')).catch(() => {});
  await deleteDoc(doc(firestore, 'users', uid));
  // Clean up social profile if present
  try {
    await deleteDoc(doc(firestore, 'social_profiles', uid));
  } catch {}
  await deleteUser(user);
}

// Watch Circle Social APIs
export async function publishWatchCircleActivity(
  dramas: Drama[],
  settings: AppSettings
): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const uid = user.uid;
  const now = Date.now();
  const sharingEnabled = settings.watchCircleSharingEnabled !== false;
  const hiddenIds = new Set(settings.hiddenFromCircleDramaIds || []);

  const active = dramas.filter((d) => !d.isDeleted && !hiddenIds.has(d.id));

  const formatShow = (d: Drama) => ({
    id: d.id,
    title: d.title.slice(0, 160),
    posterPath: (d.posterPath || '').slice(0, 300),
    status: d.status,
    episodesWatched: d.episodesWatched || 0,
    totalEpisodes: d.totalEpisodes || 0,
    rating: d.rating || 0,
    myRating: d.myRating || 0,
    genres: (d.genres || '').slice(0, 200),
    updatedAt: d.updatedAt || now
  });

  const watching = sharingEnabled
    ? active
        .filter((d) => d.status === 'Watching')
        .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
        .slice(0, 15)
        .map(formatShow)
    : [];

  const completed = sharingEnabled
    ? active
        .filter((d) => d.status === 'Done')
        .sort((a, b) => (b.myRating || 0) - (a.myRating || 0))
        .slice(0, 15)
        .map(formatShow)
    : [];

  const planned = sharingEnabled
    ? active
        .filter((d) => d.status === 'Planned')
        .sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0))
        .slice(0, 10)
        .map(formatShow)
    : [];

  const topFourIds = settings.topFourFavoriteIds || [];
  const topFourShows = sharingEnabled
    ? topFourIds
        .map((id) => active.find((d) => d.id === id))
        .filter((d): d is Drama => Boolean(d))
        .slice(0, 4)
        .map(formatShow)
    : [];

  const genreCounts: Record<string, number> = {};
  active.forEach((d) => {
    (d.genres || '')
      .split(',')
      .map((g) => g.trim())
      .filter(Boolean)
      .forEach((g) => {
        genreCounts[g] = (genreCounts[g] || 0) + 1;
      });
  });
  const topGenres = Object.entries(genreCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map((e) => e[0]);

  // Preserve existing published inviteCode if present on profile, or fallback to deterministic code
  let inviteCode = generateInviteCode(uid);
  try {
    const existingProfileSnap = await getDoc(doc(firestore, 'social_profiles', uid));
    const remoteCode = existingProfileSnap.data()?.inviteCode;
    if (typeof remoteCode === 'string' && remoteCode.trim().length === 6) {
      inviteCode = remoteCode.trim();
    }
  } catch {
    // ignore
  }

  const displayName =
    settings.customDisplayName || user.displayName || 'Moglog User';
  const photoUrl = user.photoURL || '';
  const photoBase64 = (settings.customProfileImageBase64 || '').slice(0, 120_000);

  const profileDoc = {
    uid,
    inviteCode,
    displayName,
    photoUrl,
    photoBase64,
    sharingEnabled,
    currentlyWatching: watching,
    recentlyCompleted: completed,
    recentlyPlanned: planned,
    plannedShows: planned,
    topFourFavorites: topFourShows,
    totalWatched: sharingEnabled ? active.filter((d) => d.status === 'Done').length : 0,
    totalEpisodes: sharingEnabled ? active.reduce((sum, d) => sum + (d.episodesWatched || 0), 0) : 0,
    topGenres,
    updatedAt: now
  };

  try {
    const batch = writeBatch(firestore);
    batch.set(doc(firestore, 'social_profiles', uid), profileDoc, { merge: true });
    batch.set(
      doc(firestore, 'invite_codes', inviteCode),
      {
        code: inviteCode,
        uid,
        displayName,
        updatedAt: now
      },
      { merge: true }
    );
    await batch.commit();
  } catch (err) {
    console.error('Failed to publish watch circle activity:', err);
  }
}

function parseFriendProfile(
  snapData: any,
  fallbackUid: string,
  fallbackName?: string
): FriendProfile {
  const uid = snapData?.uid || fallbackUid;
  const parseShowList = (fieldA: string, fieldB?: string): SharedShowItem[] => {
    const raw = Array.isArray(snapData?.[fieldA])
      ? snapData[fieldA]
      : (fieldB && Array.isArray(snapData?.[fieldB]) ? snapData[fieldB] : []);
    return raw
      .map((m: any) => ({
        id: Number(m.id) || 0,
        title: String(m.title || ''),
        posterPath: String(m.posterPath || ''),
        status: String(m.status || 'Watching'),
        episodesWatched: Number(m.episodesWatched) || 0,
        totalEpisodes: Number(m.totalEpisodes) || 0,
        rating: Number(m.rating) || 0,
        myRating: Number(m.myRating) || 0,
        genres: String(m.genres || ''),
        updatedAt: Number(m.updatedAt) || 0
      }))
      .filter((s: SharedShowItem) => s.id > 0 && s.title);
  };

  const currentlyWatching = parseShowList('currentlyWatching');
  const recentlyCompleted = parseShowList('recentlyCompleted');
  const plannedShows = parseShowList('plannedShows', 'recentlyPlanned');
  const topFourFavorites = parseShowList('topFourFavorites');

  return {
    uid,
    inviteCode: snapData?.inviteCode || generateInviteCode(uid),
    displayName: snapData?.displayName || fallbackName || 'Moglog Friend',
    photoUrl: snapData?.photoUrl || '',
    photoBase64: snapData?.photoBase64 || '',
    sharingEnabled: snapData?.sharingEnabled !== false,
    updatedAt: Number(snapData?.updatedAt) || 0,
    totalWatched: Number(snapData?.totalWatched) || 0,
    totalEpisodes: Number(snapData?.totalEpisodes) || 0,
    topGenres: Array.isArray(snapData?.topGenres) ? snapData.topGenres : [],
    currentlyWatching,
    recentlyCompleted,
    recentlyPlanned: plannedShows,
    plannedShows,
    topFourFavorites
  };
}

export async function fetchWatchCircleData(): Promise<{
  friends: FriendProfile[];
  nudges: CircleNudge[];
}> {
  const user = auth.currentUser;
  if (!user) return { friends: [], nudges: [] };
  const uid = user.uid;

  try {
    // 1. Fetch circle_members, friends, and nudges in parallel!
    const [membersSnap, friendsSnap, nudgesSnap] = await Promise.all([
      getDocs(collection(firestore, 'social_profiles', uid, 'circle_members')).catch(() => null),
      getDocs(collection(firestore, 'users', uid, 'friends')).catch(() => null),
      getDocs(collection(firestore, 'social_profiles', uid, 'nudges')).catch(() => null)
    ]);

    const memberUids = membersSnap ? membersSnap.docs.map((d) => d.data()?.uid || d.id) : [];
    const friendUids = friendsSnap ? friendsSnap.docs.map((d) => d.data()?.uid || d.id) : [];

    const allUids = Array.from(new Set([...memberUids, ...friendUids])).filter(
      (id) => Boolean(id) && id !== uid
    );

    // 2. Fetch all friend profiles in parallel!
    const fetchedProfiles = await Promise.all(
      allUids.map(async (fUid) => {
        try {
          const snap = await getDoc(doc(firestore, 'social_profiles', fUid));
          return snap.exists() ? parseFriendProfile(snap.data(), fUid) : null;
        } catch (e) {
          console.warn('Failed to load friend profile:', fUid, e);
          return null;
        }
      })
    );
    const friends: FriendProfile[] = fetchedProfiles.filter((p): p is FriendProfile => Boolean(p));

    // 3. Parse nudges
    const nudges: CircleNudge[] = nudgesSnap
      ? nudgesSnap.docs
          .map((d) => {
            const nd = d.data() || {};
            return {
              id: d.id,
              fromUid: String(nd.fromUid || ''),
              fromName: String(nd.fromName || 'Friend'),
              fromPhotoUrl: String(nd.fromPhotoUrl || ''),
              fromPhotoBase64: String(nd.fromPhotoBase64 || ''),
              dramaId: Number(nd.dramaId) || 0,
              dramaTitle: String(nd.dramaTitle || ''),
              emoji: String(nd.emoji || 'ZAP'),
              message: String(nd.message || ''),
              timestamp: Number(nd.createdAt || nd.timestamp || 0)
            };
          })
          .filter((n) => Boolean(n.fromUid))
          .sort((a, b) => b.timestamp - a.timestamp)
      : [];

    return {
      friends: friends.sort((a, b) => b.updatedAt - a.updatedAt),
      nudges
    };
  } catch (err) {
    console.error('Failed to fetch watch circle data:', err);
    return { friends: [], nudges: [] };
  }
}

export async function joinCircleByCode(code: string): Promise<{
  success: boolean;
  message?: string;
  friendName?: string;
  profile?: FriendProfile;
}> {
  const user = auth.currentUser;
  if (!user) {
    return { success: false, message: 'Sign in with Google to join a Watch Circle.' };
  }
  const normalized = normalizeInviteCode(code);
  if (normalized.length !== 6) {
    return { success: false, message: 'Enter a valid 6-character Circle Code.' };
  }

  const myCode = generateInviteCode(user.uid);
  if (normalized === myCode) {
    return {
      success: false,
      message: "That's your own Watch Circle code! Share it with a friend."
    };
  }

  try {
    const codeSnap = await getDoc(doc(firestore, 'invite_codes', normalized));
    if (!codeSnap.exists()) {
      return { success: false, message: `No user found with Circle Code "${normalized}".` };
    }

    const targetUid = codeSnap.data()?.uid;
    if (!targetUid || targetUid === user.uid) {
      return { success: false, message: 'You cannot join your own Watch Circle.' };
    }

    const now = Date.now();
    // Mutual link:
    // 1. Add targetUid to my friends
    await setDoc(doc(firestore, 'users', user.uid, 'friends', targetUid), {
      uid: targetUid,
      addedAt: now
    });
    // 2. Add me to targetUid's circle_members
    try {
      await setDoc(doc(firestore, 'social_profiles', targetUid, 'circle_members', user.uid), {
        uid: user.uid,
        addedAt: now
      });
    } catch {
      // Non-fatal if target profile subcollection cannot be written directly
    }

    const profileSnap = await getDoc(doc(firestore, 'social_profiles', targetUid));
    const profile = profileSnap.exists()
      ? parseFriendProfile(profileSnap.data(), targetUid, codeSnap.data()?.displayName)
      : undefined;

    return {
      success: true,
      friendName: profile?.displayName || codeSnap.data()?.displayName || 'Friend',
      profile
    };
  } catch (err: any) {
    return {
      success: false,
      message: err?.message || 'Failed to join circle'
    };
  }
}

export async function removeFriendFromCircle(friendUid: string): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  try {
    await deleteDoc(doc(firestore, 'users', user.uid, 'friends', friendUid));
  } catch {}
  try {
    await deleteDoc(doc(firestore, 'social_profiles', user.uid, 'circle_members', friendUid));
  } catch {}
  try {
    await deleteDoc(doc(firestore, 'social_profiles', friendUid, 'circle_members', user.uid));
  } catch {}
}

export async function sendCircleNudge(
  toUid: string,
  dramaId: number,
  dramaTitle: string,
  emoji: string,
  message: string,
  settings: AppSettings
): Promise<boolean> {
  const user = auth.currentUser;
  if (!user) return false;
  try {
    const now = Date.now();
    const nudgeId = `nudge_${now}_${Math.floor(Math.random() * 1000)}`;
    const nudgeDoc = {
      id: nudgeId,
      fromUid: user.uid,
      fromName: (settings.customDisplayName || user.displayName || 'Friend').slice(0, 60),
      fromPhotoUrl: user.photoURL || '',
      fromPhotoBase64: (settings.customProfileImageBase64 || '').slice(0, 100_000),
      dramaId,
      dramaTitle: dramaTitle.slice(0, 120),
      emoji: emoji.slice(0, 8),
      message: message.slice(0, 140),
      createdAt: now,
      timestamp: now
    };
    await setDoc(doc(firestore, 'social_profiles', toUid, 'nudges', nudgeId), nudgeDoc);
    return true;
  } catch (err) {
    console.error('Failed to send nudge:', err);
    return false;
  }
}

export async function dismissCircleNudge(nudgeId: string): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  try {
    await deleteDoc(doc(firestore, 'social_profiles', user.uid, 'nudges', nudgeId));
  } catch (err) {
    console.error('Failed to dismiss nudge:', err);
  }
}

export async function fetchShowComments(dramaId: number): Promise<ShowComment[]> {
  if (!dramaId || dramaId <= 0) return [];
  try {
    const q = query(
      collection(firestore, 'show_reviews', String(dramaId), 'comments'),
      orderBy('updatedAt', 'desc'),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        const authorRaw = typeof data.author === 'string' ? data.author.trim() : '';
        return {
          id: d.id,
          dramaId: typeof data.dramaId === 'number' ? data.dramaId : dramaId,
          uid: typeof data.uid === 'string' ? data.uid : d.id,
          author: authorRaw || 'Moglog Member',
          avatarUrl: typeof data.avatarUrl === 'string' && data.avatarUrl ? data.avatarUrl : undefined,
          content: typeof data.content === 'string' ? data.content : '',
          rating: typeof data.rating === 'number' ? data.rating : 0,
          createdAt: typeof data.createdAt === 'number' ? data.createdAt : 0,
          updatedAt: typeof data.updatedAt === 'number' ? data.updatedAt : 0
        } satisfies ShowComment;
      })
      .filter((c) => c.content.trim().length > 0);
  } catch (err) {
    console.error('Failed to fetch show comments:', err);
    return [];
  }
}

export async function postOrUpdateShowComment(params: {
  dramaId: number;
  content: string;
  rating: number;
  customDisplayName?: string;
  existingCreatedAt?: number;
}): Promise<ShowComment> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Sign in with Google in Settings to post a review.');
  }
  const cleanContent = params.content.trim();
  if (!cleanContent) {
    throw new Error('Review text cannot be empty.');
  }
  if (cleanContent.length > 2000) {
    throw new Error('Review must be 2,000 characters or fewer.');
  }

  const customName = (params.customDisplayName || '').trim();
  const rawName = customName || (user.displayName || '').trim() || 'Moglog Member';
  const safeAuthor = rawName.slice(0, 80);
  const safePhoto = (user.photoURL || '').trim();
  const nowMs = Date.now();
  const safeRating = Math.max(0, Math.min(10, Number(params.rating) || 0));
  const createdAt = params.existingCreatedAt || nowMs;

  const payload: Record<string, unknown> = {
    uid: user.uid,
    dramaId: params.dramaId,
    author: safeAuthor,
    content: cleanContent,
    rating: safeRating,
    createdAt,
    updatedAt: nowMs
  };
  if (safePhoto && safePhoto.length <= 500) {
    payload.avatarUrl = safePhoto;
  }

  await setDoc(
    doc(firestore, 'show_reviews', String(params.dramaId), 'comments', user.uid),
    payload
  );

  return {
    id: user.uid,
    dramaId: params.dramaId,
    uid: user.uid,
    author: safeAuthor,
    avatarUrl: safePhoto && safePhoto.length <= 500 ? safePhoto : undefined,
    content: cleanContent,
    rating: safeRating,
    createdAt,
    updatedAt: nowMs
  };
}

export async function deleteShowComment(dramaId: number): Promise<void> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Sign in with Google to delete your review.');
  }
  await deleteDoc(doc(firestore, 'show_reviews', String(dramaId), 'comments', user.uid));
}

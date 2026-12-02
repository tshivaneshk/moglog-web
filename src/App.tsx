import React, { useEffect, useRef, useState } from 'react';
import {
  AppSettings,
  CircleNudge,
  DEFAULT_FILTER_STATE,
  Drama,
  FriendProfile,
  LibraryFilterState,
  Shortcut
} from './types/models';
import {
  DEFAULT_SETTINGS,
  getTmdbCredential,
  initSecrets,
  loadDramasFromStorage,
  loadSettingsFromStorage,
  loadShortcutsFromStorage,
  rekeyAll,
  saveDramasToStorage,
  saveSettingsToStorage,
  saveShortcutsToStorage,
  wipeLocalData
} from './services/storage';
import {
  changePasscode,
  clearWorkingKey,
  disablePasscode,
  enablePasscode,
  getVaultStatus,
  initVault,
  unlock as unlockVaultWithPasscode,
  updateVaultPrefs,
  VaultAutoLockMin,
  VaultStatus
} from './services/vault';
import {
  clearTmdbMetadataCache,
  fetchDiscoverFeed,
  fetchDramaById,
  searchTmdbShows
} from './services/tmdb';
import {
  checkCloudAccountExists,
  checkRedirectAuthResult,
  deleteCloudAccountAndData,
  dismissCircleNudge,
  fetchFromCloudFirestore,
  fetchWatchCircleData,
  joinCircleByCode,
  publishWatchCircleActivity,
  reconcileTmdbCredentialWithCloud,
  removeFriendFromCircle,
  sendCircleNudge,
  signInWithGooglePopup,
  signInWithGoogleRedirect,
  signOutFirebase,
  subscribeToAuthChanges,
  subscribeToUserDocChanges,
  syncProfileOnlyToCloud,
  syncToCloudFirestore
} from './services/firebase';
import {
  checkTodayAiringEpisodes,
  normalizeProfileImageSrc
} from './services/notificationsAndProfile';
import { User } from 'firebase/auth';
import { Analytics } from '@vercel/analytics/react';
import { LibraryView } from './components/LibraryView';
import { DiscoverView } from './components/DiscoverView';
import { StatsView } from './components/StatsView';
import { SettingsView } from './components/SettingsView';
import { AccountSettingsView } from './components/AccountSettingsView';
import { AppearanceSettingsView } from './components/AppearanceSettingsView';
import { AdvancedSettingsView } from './components/AdvancedSettingsView';
import { WatchCircleView } from './components/WatchCircleView';
import { DetailView } from './components/DetailView';
import { AboutView, OnboardingView, PrivacyView, RecycleBinView } from './components/SecondaryViews';
import { SecuritySettingsView } from './components/SecuritySettingsView';
import { LockScreen } from './components/LockScreen';
import { PanelLeft } from 'lucide-react';
import { Sidebar } from './components/Sidebar';
import { Dock } from './components/Dock';
import { CommandPalette } from './components/CommandPalette';
import { useDialogFocusTrap, withTransition } from './services/motion';
import {
  applyExtensionEventToDrama,
  buildAutoAddedDrama,
  matchDramaForExtensionEvent,
  pickBestTmdbMatch,
  subscribeToExtensionBridge
} from './services/extensionBridge';

type MainTab = 'LIBRARY' | 'DISCOVER' | 'STATS' | 'SETTINGS';

export const App: React.FC = () => {
  const [vaultBooted, setVaultBooted] = useState(false);
  const [vaultStatus, setVaultStatus] = useState<VaultStatus>(() => getVaultStatus());
  const [isVeiled, setIsVeiled] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [dramas, setDramas] = useState<Drama[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const dramasRef = useRef<Drama[]>([]);
  const settingsRef = useRef<AppSettings>(DEFAULT_SETTINGS);
  const lastLocalSyncTimestampRef = useRef<number>(0);

  useEffect(() => {
    dramasRef.current = dramas;
  }, [dramas]);

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);
  const [shortcuts, setShortcuts] = useState<Record<number, Shortcut>>({});
  const [hasApiKey, setHasApiKey] = useState<boolean>(() => getTmdbCredential().length > 0);

  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [pendingNewUser, setPendingNewUser] = useState<User | null>(null);
  const [extensionVersion, setExtensionVersion] = useState<string | null>(null);

  // URL-driven navigation & routing state
  const [currentPath, setCurrentPath] = useState<string>(() => {
    const p = window.location.pathname;
    return p && p !== '/' ? p : '/home';
  });
  const [activeDrama, setActiveDrama] = useState<Drama | null>(null);

  // Watch Circle state
  const [circleFriends, setCircleFriends] = useState<FriendProfile[]>([]);
  const [circleNudges, setCircleNudges] = useState<CircleNudge[]>([]);
  const [circleLoading, setCircleLoading] = useState(false);

  // Persisted Library Filter, Tab & Search State
  const [librarySelectedStatus, setLibrarySelectedStatus] = useState<string>('All');
  const [librarySearchQuery, setLibrarySearchQuery] = useState<string>('');
  const [libraryFilterState, setLibraryFilterState] =
    useState<LibraryFilterState>(DEFAULT_FILTER_STATE);
  const [librarySelectedShelf, setLibrarySelectedShelf] = useState<string | null>(null);

  // Discover state
  const [discoverQuery, setDiscoverQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Drama[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [rails, setRails] = useState<{
    isLoading: boolean;
    trending: Drama[];
    popular: Drama[];
    airingToday: Drama[];
    onTheAir: Drama[];
    error: string | null;
  }>({
    isLoading: false,
    trending: [],
    popular: [],
    airingToday: [],
    onTheAir: [],
    error: null
  });

  // Studio shell state: sidebar shelf selection, desktop drawer
  const [requestedShelf, setRequestedShelf] = useState<{ name: string | null; nonce: number } | null>(null);
  const [lastListPath, setLastListPath] = useState<string>('/home');
  const [resolvedTheme, setResolvedTheme] = useState<'dark' | 'light'>('dark');
  const [isDesktop, setIsDesktop] = useState<boolean>(
    () => typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches
  );

  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('moglog_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [showEmptyLibraryWarningModal, setShowEmptyLibraryWarningModal] = useState(false);
  const [isPaletteOpen, setIsPaletteOpen] = useState(false);

  const newUserSheetRef = useRef<HTMLDivElement | null>(null);
  const emptyLibSheetRef = useRef<HTMLDivElement | null>(null);
  const detailDrawerRef = useRef<HTMLElement | null>(null);

  const toggleSidebar = () => {
    if (isDesktop) {
      setIsSidebarCollapsed((prev) => {
        const next = !prev;
        try {
          localStorage.setItem('moglog_sidebar_collapsed', next ? 'true' : 'false');
        } catch {}
        return next;
      });
    } else {
      setMobileSidebarOpen((prev) => !prev);
    }
  };

  // Toast state
  const [toast, setToast] = useState<{
    key: number;
    message: string;
    undo?: () => void;
    duration?: number;
  } | null>(null);

  const showToast = (message: string, undo?: () => void, duration = 3500) => {
    setToast({ key: Date.now() + Math.random(), message, undo, duration });
  };

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.duration || 3500);
    return () => clearTimeout(t);
  }, [toast]);

  // Navigate helper with history push / replace + View Transitions
  const navigateTo = (path: string, replace = false, posterEl?: HTMLElement | null) => {
    if (replace) {
      window.history.replaceState(null, '', path);
    } else if (window.location.pathname !== path) {
      window.history.pushState(null, '', path);
    }
    const opensDesktopDrawer =
      path.startsWith('/detail/') && window.matchMedia('(min-width: 1024px)').matches;
    withTransition(() => {
      setCurrentPath(path);
    }, posterEl);
    if (!opensDesktopDrawer) {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  };

  // Sync route from window.location.pathname (with scanner protection)
  const syncRouteFromLocation = async (loadedDramas?: Drama[]) => {
    const rawPath = window.location.pathname;
    const path = rawPath.replace(/\/+$/, '') || '/';

    const detailMatch = path.match(/^\/detail\/(\d+)/);
    if (detailMatch) {
      const showId = parseInt(detailMatch[1], 10);
      const pool = loadedDramas || dramas;
      const local = pool.find((d) => d.id === showId && !d.isDeleted);
      if (local) {
        setActiveDrama(local);
        setCurrentPath(path);
      } else {
        const remote = await fetchDramaById(showId);
        if (remote) {
          setActiveDrama(remote);
          setCurrentPath(path);
        } else {
          navigateTo('/home', true);
        }
      }
      return;
    }

    const validRoutes = [
      '/',
      '/home',
      '/discover',
      '/stats',
      '/settings',
      '/settings/account',
      '/settings/appearance',
      '/settings/advanced',
      '/settings/security',
      '/circle',
      '/recycle-bin',
      '/privacy',
      '/about'
    ];

    if (validRoutes.includes(path)) {
      const normalized = path === '/' ? '/home' : path;
      setCurrentPath(normalized);
    } else {
      // Scanner protection (e.g. dirsearch / gobuster searching for /admin, /.env, /config)
      // Redirect safely to /home without leaking internal errors
      navigateTo('/home', true);
    }
  };

  // Listen to browser Back / Forward buttons
  useEffect(() => {
    const onPopState = () => {
      syncRouteFromLocation();
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [dramas]);

  // Boot sequence: initVault() -> if locked, render LockScreen BEFORE hydration;
  // once unlocked, run initSecrets() -> recompute hasApiKey -> hydrate stores.
  const hydrateApplication = async () => {
    await initSecrets();
    setHasApiKey(getTmdbCredential().length > 0);
    setVaultStatus(getVaultStatus());
    const [loadedDramas, loadedSettings, loadedShortcuts] = await Promise.all([
      loadDramasFromStorage(),
      loadSettingsFromStorage(),
      loadShortcutsFromStorage()
    ]);
    dramasRef.current = loadedDramas;
    settingsRef.current = loadedSettings;
    lastLocalSyncTimestampRef.current = loadedSettings.lastSyncedAt || 0;
    setDramas(loadedDramas);
    setSettings(loadedSettings);
    setShortcuts(loadedShortcuts);

    if (loadedSettings.episodeRemindersEnabled) {
      checkTodayAiringEpisodes(loadedDramas);
    }
    await syncRouteFromLocation(loadedDramas);
    setHydrated(true);
  };

  useEffect(() => {
    let cancelled = false;
    initVault().then(async (status) => {
      if (cancelled) return;
      setVaultStatus(status);
      setVaultBooted(true);
      if (!status.locked) {
        await hydrateApplication();
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const lockVaultNow = () => {
    clearWorkingKey();
    window.location.reload();
  };

  // Idle auto-lock timer (passcode mode only, reset on pointer / key / scroll)
  useEffect(() => {
    if (
      vaultStatus.mode !== 'passcode' ||
      vaultStatus.locked ||
      !vaultStatus.autoLockMin ||
      vaultStatus.autoLockMin <= 0
    ) {
      return;
    }
    const timeoutMs = vaultStatus.autoLockMin * 60 * 1000;
    let timerId = window.setTimeout(lockVaultNow, timeoutMs);

    const resetIdleTimer = () => {
      window.clearTimeout(timerId);
      timerId = window.setTimeout(lockVaultNow, timeoutMs);
    };

    window.addEventListener('pointerdown', resetIdleTimer, { passive: true });
    window.addEventListener('keydown', resetIdleTimer, { passive: true });
    window.addEventListener('scroll', resetIdleTimer, { passive: true, capture: true });
    return () => {
      window.clearTimeout(timerId);
      window.removeEventListener('pointerdown', resetIdleTimer);
      window.removeEventListener('keydown', resetIdleTimer);
      window.removeEventListener('scroll', resetIdleTimer, true);
    };
  }, [vaultStatus.mode, vaultStatus.locked, vaultStatus.autoLockMin]);

  // Privacy veil on tab hide / window blur
  useEffect(() => {
    if (!vaultStatus.veil) {
      setIsVeiled(false);
      return;
    }
    const onVis = () => {
      setIsVeiled(document.hidden || !document.hasFocus());
    };
    const onBlur = () => setIsVeiled(true);
    const onFocus = () => setIsVeiled(false);
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', onFocus);
    onVis();
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', onFocus);
    };
  }, [vaultStatus.veil]);

  // Theme application
  useEffect(() => {
    const applyTheme = () => {
      const prefersLight =
        window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches;
      const resolved =
        settings.themeMode === 'SYSTEM'
          ? prefersLight
            ? 'light'
            : 'dark'
          : settings.themeMode === 'LIGHT'
            ? 'light'
            : 'dark';
      document.documentElement.setAttribute('data-theme', resolved);
      setResolvedTheme(resolved === 'light' ? 'light' : 'dark');
    };
    applyTheme();
    const mq = window.matchMedia('(prefers-color-scheme: light)');
    mq.addEventListener('change', applyTheme);
    return () => mq.removeEventListener('change', applyTheme);
  }, [settings.themeMode]);

  // Subscribe to Moglog Companion browser extension events (strictly after unlock & hydration)
  useEffect(() => {
    if (!hydrated || vaultStatus.locked) return;
    return subscribeToExtensionBridge({
      onHello: (ver) => setExtensionVersion(ver),
      onEvents: async (events, { autoAddNewShows }) => {
        const ackIds: string[] = [];
        let workingList = [...dramasRef.current];
        const prevSnapshot = dramasRef.current;
        let updatedCount = 0;
        let addedCount = 0;
        let lastTitle = '';
        let lastEp = 0;
        let unmatchedTitle = '';

        for (const evt of events) {
          ackIds.push(evt.id);
          const match = matchDramaForExtensionEvent(workingList, evt);
          if (match) {
            const updated = applyExtensionEventToDrama(match, evt);
            if (updated) {
              workingList = workingList.map((d) => (d.id === updated.id ? updated : d));
              updatedCount++;
              lastTitle = updated.title;
              lastEp = updated.episodesWatched;
            }
            continue;
          }

          if (!autoAddNewShows) {
            unmatchedTitle = evt.title;
            continue;
          }

          // Check Recycle Bin first in case the show was previously deleted
          const trashedMatch = matchDramaForExtensionEvent(
            workingList.filter((d) => d.isDeleted).map((d) => ({ ...d, isDeleted: false })),
            evt
          );
          if (trashedMatch) {
            const restored = buildAutoAddedDrama(
              workingList.find((d) => d.id === trashedMatch.id) || trashedMatch,
              evt
            );
            workingList = workingList.map((d) => (d.id === restored.id ? restored : d));
            addedCount++;
            lastTitle = restored.title;
            lastEp = restored.episodesWatched;
            continue;
          }

          // Resolve full show metadata from TMDB when configured, falling back to a local entry
          let resolved: Drama | null = null;
          if (getTmdbCredential().length > 0) {
            try {
              const cleanedQuery = evt.title
                .replace(/^(?:home|anime|series|tv|watch)\s*[/>»›|·•:\-]?\s+/i, '')
                .trim();
              const queries = Array.from(
                new Set([evt.title, cleanedQuery].filter((q) => q.length >= 2))
              );
              for (const q of queries) {
                const results = await searchTmdbShows(q);
                const best = pickBestTmdbMatch(results, q);
                if (best) {
                  resolved = (await fetchDramaById(best.id)) || best;
                  break;
                }
              }
            } catch {
              // Fall back to local entry if TMDB lookup fails
            }
          }

          // If TMDB resolved to a show ID already in library (e.g. alternate title), update it
          if (resolved) {
            const existingById = workingList.find((d) => d.id === resolved!.id);
            if (existingById) {
              if (existingById.isDeleted) {
                const restored = buildAutoAddedDrama(existingById, evt);
                workingList = workingList.map((d) => (d.id === restored.id ? restored : d));
                addedCount++;
                lastTitle = restored.title;
                lastEp = restored.episodesWatched;
              } else {
                const updated = applyExtensionEventToDrama(existingById, evt);
                if (updated) {
                  workingList = workingList.map((d) => (d.id === updated.id ? updated : d));
                  updatedCount++;
                  lastTitle = updated.title;
                  lastEp = updated.episodesWatched;
                }
              }
              continue;
            }
          }

          const newDrama = buildAutoAddedDrama(resolved, evt);
          workingList = [...workingList, newDrama];
          addedCount++;
          lastTitle = newDrama.title;
          lastEp = newDrama.episodesWatched;
        }

        const totalChanges = updatedCount + addedCount;
        if (totalChanges > 0) {
          persistDramas(workingList, true);
          let message: string;
          if (totalChanges === 1) {
            message =
              addedCount === 1
                ? `Added "${lastTitle}" · Ep ${lastEp} to Watching`
                : `Synced "${lastTitle}" · Ep ${lastEp} from extension`;
          } else {
            message = `Synced ${totalChanges} shows from extension`;
          }
          showToast(message, () => persistDramas(prevSnapshot, true));
        } else if (unmatchedTitle) {
          showToast(`Extension detected "${unmatchedTitle}" — enable Auto-add to track it`);
        }

        return ackIds;
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, vaultStatus.locked]);

  // Subscribe to Firebase Auth
  useEffect(() => {
    checkRedirectAuthResult().then((user) => {
      if (user) {
        showToast(`Signed in as ${user.displayName || user.email || 'user'}`);
      }
    });
    return subscribeToAuthChanges((user) => {
      setCurrentUser(user);
      if (!user) {
        setHasApiKey(getTmdbCredential().length > 0);
      }
    });
  }, []);

  const lastCircleRefreshMsRef = useRef<number>(0);

  // Refresh Watch Circle data
  const refreshWatchCircle = async (forceRefresh = false) => {
    if (!currentUser) {
      setCircleFriends([]);
      setCircleNudges([]);
      return;
    }
    const cacheKey = `moglog_circle_cache_${currentUser.uid}`;
    if (circleFriends.length === 0) {
      try {
        const cachedRaw = localStorage.getItem(cacheKey);
        if (cachedRaw) {
          const parsed = JSON.parse(cachedRaw) as {
            friends?: FriendProfile[];
            nudges?: CircleNudge[];
          };
          if (parsed?.friends?.length) {
            setCircleFriends(parsed.friends);
          }
          if (parsed?.nudges?.length) {
            setCircleNudges(parsed.nudges);
          }
        }
      } catch {}
    }
    const now = Date.now();
    if (
      !forceRefresh &&
      circleFriends.length > 0 &&
      lastCircleRefreshMsRef.current > 0 &&
      now - lastCircleRefreshMsRef.current < 5 * 60 * 1000
    ) {
      return;
    }
    setCircleLoading(true);
    try {
      const data = await fetchWatchCircleData();
      lastCircleRefreshMsRef.current = Date.now();
      setCircleFriends(data.friends);
      setCircleNudges(data.nudges);
      if (vaultStatus.mode !== 'passcode') {
        try {
          localStorage.setItem(cacheKey, JSON.stringify(data));
        } catch {}
      }
    } catch (err) {
      console.warn('Failed to fetch watch circle data', err);
    } finally {
      setCircleLoading(false);
    }
  };

  // Sync public Watch Circle profile & activity
  const syncCircleActivity = async (
    dramaList: Drama[],
    currentSettings: AppSettings
  ) => {
    if (!currentUser || !hydrated) return;
    try {
      await publishWatchCircleActivity(dramaList, currentSettings);
    } catch (err) {
      console.warn('Failed to publish watch circle activity', err);
    }
  };

  // Refresh Watch Circle when user changes or navigating to /circle
  useEffect(() => {
    if (currentUser && hydrated) {
      refreshWatchCircle(false);
      syncCircleActivity(dramas, settings);
    } else if (!currentUser) {
      lastCircleRefreshMsRef.current = 0;
      setCircleFriends([]);
      setCircleNudges([]);
    }
  }, [currentUser, hydrated]);

  useEffect(() => {
    if (currentPath === '/circle' && currentUser) {
      refreshWatchCircle(false);
    }
  }, [currentPath]);

  // Real-time instantaneous bidirectional cloud sync subscription (Gmail-grade)
  useEffect(() => {
    if (!currentUser || !hydrated) return;

    const reconcileWithCloud = async (remoteSyncTimestamp?: number) => {
      try {
        const cloud = await fetchFromCloudFirestore();
        if (!cloud || cloud.needsPassphrase) return;

        const currentLocal = dramasRef.current;
        const localMap = new Map(currentLocal.map((d) => [d.id, d]));
        const cloudMap = new Map(cloud.dramas.map((d) => [d.id, d]));

        let localChanged = false;
        let cloudNeedsUpdate = false;

        for (const remoteItem of cloud.dramas) {
          const existing = localMap.get(remoteItem.id);
          if (!existing) {
            localMap.set(remoteItem.id, remoteItem);
            localChanged = true;
          } else if (remoteItem.updatedAt > existing.updatedAt) {
            localMap.set(remoteItem.id, remoteItem);
            localChanged = true;
          } else if (existing.updatedAt > remoteItem.updatedAt) {
            cloudNeedsUpdate = true;
          } else if (
            remoteItem.status !== existing.status ||
            remoteItem.episodesWatched !== existing.episodesWatched ||
            remoteItem.isDeleted !== existing.isDeleted ||
            remoteItem.myRating !== existing.myRating ||
            remoteItem.notes !== existing.notes ||
            remoteItem.tags !== existing.tags
          ) {
            localMap.set(remoteItem.id, remoteItem);
            localChanged = true;
          }
        }

        for (const [id] of localMap) {
          if (!cloudMap.has(id)) {
            cloudNeedsUpdate = true;
          }
        }

        const merged = Array.from(localMap.values());
        if (localChanged) {
          dramasRef.current = merged;
          setDramas(merged);
          saveDramasToStorage(merged);
          setActiveDrama((prev) => {
            if (!prev) return null;
            const updated = localMap.get(prev.id);
            return updated || prev;
          });
        }

        if (cloudNeedsUpdate && merged.length > 0) {
          const syncTs = Date.now();
          lastLocalSyncTimestampRef.current = syncTs;
          updateSettings({ lastSyncedAt: syncTs });
          await syncToCloudFirestore(merged, settingsRef.current, syncTs);
          await syncCircleActivity(merged, settingsRef.current);
        } else if (remoteSyncTimestamp && remoteSyncTimestamp > 0) {
          lastLocalSyncTimestampRef.current = remoteSyncTimestamp;
          updateSettings({ lastSyncedAt: remoteSyncTimestamp });
        }
      } catch (err) {
        console.warn('Cloud reconciliation error:', err);
      }
    };

    // Perform initial bidirectional reconciliation & account TMDB key sync on mount / sign-in
    reconcileWithCloud();
    reconcileTmdbCredentialWithCloud().then((key) => {
      setHasApiKey(key.length > 0);
    });

    const unsub = subscribeToUserDocChanges(async (remoteData) => {
      if (remoteData.hasPendingWrites) return;
      const curSettings = settingsRef.current;
      let changed = false;
      const partial: Partial<AppSettings> = {};

      if (remoteData.topFourFavoriteIds !== undefined) {
        const cur = JSON.stringify(curSettings.topFourFavoriteIds || []);
        const next = JSON.stringify(remoteData.topFourFavoriteIds);
        if (cur !== next) {
          partial.topFourFavoriteIds = remoteData.topFourFavoriteIds;
          changed = true;
        }
      }

      if (remoteData.customCollections !== undefined && remoteData.customCollections.length > 0) {
        const cur = JSON.stringify(curSettings.customCollections || []);
        const next = JSON.stringify(remoteData.customCollections);
        if (cur !== next) {
          partial.customCollections = remoteData.customCollections;
          changed = true;
        }
      }

      if (
        remoteData.profileImageBase64 !== undefined &&
        remoteData.profileImageBase64 !== curSettings.customProfileImageBase64
      ) {
        partial.customProfileImageBase64 = remoteData.profileImageBase64;
        changed = true;
      }

      if (
        remoteData.customDisplayName !== undefined &&
        remoteData.customDisplayName !== curSettings.customDisplayName
      ) {
        partial.customDisplayName = remoteData.customDisplayName;
        changed = true;
      }

      if (
        remoteData.customInviteCode !== undefined &&
        remoteData.customInviteCode !== curSettings.customInviteCode
      ) {
        partial.customInviteCode = remoteData.customInviteCode;
        changed = true;
      }

      if (changed) {
        updateSettings(partial);
      }

      // If remote has a different sync timestamp than our own last push, reconcile immediately!
      if (
        remoteData.lastSyncedAt > 0 &&
        remoteData.lastSyncedAt !== lastLocalSyncTimestampRef.current &&
        remoteData.lastSyncedAt !== (curSettings.lastSyncedAt || 0)
      ) {
        await reconcileWithCloud(remoteData.lastSyncedAt);
      }
    });
    return () => unsub();
  }, [currentUser, hydrated]);

  const updateSettings = (partial: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...partial };
      settingsRef.current = next;
      saveSettingsToStorage(next);
      return next;
    });
  };

  const cloudSyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const persistDramas = (nextDramas: Drama[], triggerCloudSync = true) => {
    dramasRef.current = nextDramas;
    setDramas(nextDramas);
    saveDramasToStorage(nextDramas);
    if (currentUser && triggerCloudSync) {
      if (cloudSyncTimerRef.current) {
        clearTimeout(cloudSyncTimerRef.current);
      }
      cloudSyncTimerRef.current = setTimeout(() => {
        const syncTs = Date.now();
        lastLocalSyncTimestampRef.current = syncTs;
        updateSettings({ lastSyncedAt: syncTs });
        syncToCloudFirestore(nextDramas, settingsRef.current, syncTs).catch((err) => {
          console.error('Auto cloud sync error:', err);
        });
        syncCircleActivity(nextDramas, settingsRef.current);
      }, 220);
    }
  };

  const saveDrama = (incoming: Drama) => {
    const now = Date.now();
    const currentList = dramasRef.current;
    const existing = currentList.find((d) => d.id === incoming.id);
    const updatedDrama: Drama = {
      ...incoming,
      addedAt: existing && existing.addedAt > 0 ? existing.addedAt : now,
      updatedAt: now,
      completedAt:
        incoming.status === 'Done' && existing?.status !== 'Done'
          ? now
          : existing?.completedAt || 0
    };
    const nextList = existing
      ? currentList.map((d) => (d.id === updatedDrama.id ? updatedDrama : d))
      : [...currentList, updatedDrama];

    persistDramas(nextList, true);
    if (activeDrama?.id === updatedDrama.id) {
      setActiveDrama(updatedDrama);
    }
  };

  const moveToRecycleBin = (drama: Drama) => {
    const now = Date.now();
    const updated: Drama = {
      ...drama,
      isDeleted: true,
      deletedAt: now,
      updatedAt: now
    };
    const nextList = dramasRef.current.map((d) => (d.id === drama.id ? updated : d));
    persistDramas(nextList, true);
  };

  const restoreDrama = (drama: Drama) => {
    const now = Date.now();
    const updated: Drama = {
      ...drama,
      isDeleted: false,
      deletedAt: 0,
      updatedAt: now
    };
    const nextList = dramasRef.current.map((d) => (d.id === drama.id ? updated : d));
    persistDramas(nextList, true);
  };

  const addCustomCollection = (name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const current = settings.customCollections || [];
    if (current.includes(trimmed)) return;
    const next = [...current, trimmed];
    const nextSettings = { ...settings, customCollections: next };
    updateSettings({ customCollections: next });
    if (currentUser) {
      syncProfileOnlyToCloud(nextSettings);
      syncCircleActivity(dramas, nextSettings);
    }
    showToast(`Created shelf "${trimmed}"`);
  };

  const deleteCustomCollection = (name: string) => {
    const current = settings.customCollections || [];
    const next = current.filter((c) => c !== name);
    // Also remove tag from any dramas that had it in tags
    const nextDramas = dramas.map((d) => {
      const tagList = (d.tags || '').split(',').map((t) => t.trim()).filter(Boolean);
      if (tagList.some((t) => t.toLowerCase() === name.toLowerCase())) {
        const filteredTags = tagList.filter((t) => t.toLowerCase() !== name.toLowerCase()).join(', ');
        return {
          ...d,
          tags: filteredTags,
          updatedAt: Date.now()
        };
      }
      return d;
    });
    persistDramas(nextDramas, true);
    const nextSettings = { ...settings, customCollections: next };
    updateSettings({ customCollections: next });
    if (currentUser) {
      syncProfileOnlyToCloud(nextSettings);
      syncCircleActivity(nextDramas, nextSettings);
    }
    showToast(`Deleted shelf "${name}"`);
  };

  const renameCustomCollection = (oldName: string, newName: string) => {
    const trimmed = newName.trim();
    if (!trimmed || trimmed === oldName) return;
    const current = settings.customCollections || [];
    const next = current.map((c) => (c === oldName ? trimmed : c));
    const nextDramas = dramas.map((d) => {
      const tagList = (d.tags || '').split(',').map((t) => t.trim()).filter(Boolean);
      if (tagList.some((t) => t.toLowerCase() === oldName.toLowerCase())) {
        const replacedTags = tagList
          .map((t) => (t.toLowerCase() === oldName.toLowerCase() ? trimmed : t))
          .join(', ');
        return {
          ...d,
          tags: replacedTags,
          updatedAt: Date.now()
        };
      }
      return d;
    });
    persistDramas(nextDramas, true);
    const nextSettings = { ...settings, customCollections: next };
    updateSettings({ customCollections: next });
    if (currentUser) {
      syncProfileOnlyToCloud(nextSettings);
      syncCircleActivity(nextDramas, nextSettings);
    }
    showToast(`Renamed shelf to "${trimmed}"`);
  };

  const toggleTopFourFavorite = (dramaId: number) => {
    const current = settings.topFourFavoriteIds || [];
    const isPinned = current.includes(dramaId);
    let next: number[];
    if (isPinned) {
      next = current.filter((id) => id !== dramaId);
      showToast('Removed from Top 4 Favorites');
    } else {
      if (current.length >= 4) {
        showToast('Maximum 4 favorites pinned');
        return;
      }
      next = [...current, dramaId];
      showToast('Pinned to Top 4 Favorites');
    }
    const nextSettings = { ...settings, topFourFavoriteIds: next };
    updateSettings({ topFourFavoriteIds: next });
    if (currentUser) {
      syncProfileOnlyToCloud(nextSettings);
      syncCircleActivity(dramas, nextSettings);
    }
  };

  // Load Discover Rails
  const loadDiscoverRails = async (force = false) => {
    if (!getTmdbCredential()) return;
    if (!force && rails.trending.length > 0) return;
    setRails((prev) => ({ ...prev, isLoading: true, error: null }));
    try {
      const feed = await fetchDiscoverFeed(force);
      setRails({
        isLoading: false,
        ...feed,
        error: null
      });
    } catch (e: unknown) {
      setRails((prev) => ({
        ...prev,
        isLoading: false,
        error: e instanceof Error ? e.message : 'Unable to load Discover feed'
      }));
    }
  };

  useEffect(() => {
    if (hasApiKey) {
      loadDiscoverRails(false);
    }
  }, [hasApiKey]);

  // Debounced Discover Search
  useEffect(() => {
    if (!discoverQuery.trim() || !hasApiKey) {
      setSearchResults([]);
      setIsSearching(false);
      return;
    }
    setIsSearching(true);
    const timer = setTimeout(async () => {
      try {
        const res = await searchTmdbShows(discoverQuery);
        setSearchResults(res);
        if (res.length > 0) {
          const trimmed = discoverQuery.trim();
          const nextRecent = [
            trimmed,
            ...settings.recentSearches.filter(
              (s) => s.toLowerCase() !== trimmed.toLowerCase()
            )
          ].slice(0, 8);
          updateSettings({ recentSearches: nextRecent });
        }
      } catch {
        setSearchResults([]);
      } finally {
        setIsSearching(false);
      }
    }, 420);
    return () => clearTimeout(timer);
  }, [discoverQuery, hasApiKey]);

  const handleGoogleSignIn = async () => {
    try {
      showToast('Opening Google Sign-In…');
      const user = await signInWithGooglePopup();
      const exists = await checkCloudAccountExists(user.uid);
      if (exists) {
        await handleRestoreFromCloud();
        showToast(`Signed in as ${user.displayName || user.email || 'user'}`);
      } else {
        setPendingNewUser(user);
      }
    } catch (err: unknown) {
      const fbErr = err as { code?: string; message?: string };
      console.error('Firebase Auth Error:', fbErr);

      if (fbErr?.code === 'auth/unauthorized-domain') {
        const host = window.location.hostname || 'your domain';
        showToast(
          `Domain "${host}" not authorized! Add "${host}" in Firebase Console Authorized Domains.`,
          undefined,
          10000
        );
      } else if (
        fbErr?.code === 'auth/popup-blocked' ||
        fbErr?.code === 'auth/cancelled-popup-request'
      ) {
        showToast('Popup was blocked by your browser. Redirecting to Google Sign-In…');
        try {
          await signInWithGoogleRedirect();
        } catch (redirErr) {
          console.error('Redirect sign-in error:', redirErr);
        }
      } else if (fbErr?.code === 'auth/popup-closed-by-user') {
        showToast('Google Sign-In window was closed.');
      } else if (fbErr?.code === 'auth/network-request-failed') {
        showToast('Network error connecting to Firebase. Check internet connection.');
      } else {
        showToast(fbErr?.message || 'Google Sign-In failed.');
      }
    }
  };

  const handleSyncToCloud = async () => {
    if (!currentUser) return;
    if (dramas.length === 0) {
      try {
        const cloud = await fetchFromCloudFirestore();
        if (cloud && cloud.dramas && cloud.dramas.length > 0) {
          setShowEmptyLibraryWarningModal(true);
          return;
        } else {
          showToast('Your library has 0 shows. Add shows to create a cloud backup.');
          return;
        }
      } catch {
        // ignore
      }
    }
    setIsSyncing(true);
    try {
      const syncTs = Date.now();
      lastLocalSyncTimestampRef.current = syncTs;
      updateSettings({ lastSyncedAt: syncTs });
      await syncToCloudFirestore(dramasRef.current, settingsRef.current, syncTs);
      await syncCircleActivity(dramasRef.current, settingsRef.current);
      showToast('Backed up to cloud');
    } catch (e: unknown) {
      showToast(e instanceof Error ? e.message : 'Cloud sync failed');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleRestoreFromCloud = async (explicitPassphrase?: string) => {
    setIsSyncing(true);
    try {
      const cloud = await fetchFromCloudFirestore(explicitPassphrase);
      if (!cloud) {
        showToast('No cloud backup found');
        return;
      }
      if (cloud.needsPassphrase) {
        showToast('Set your E2E Backup Passphrase in Settings to unlock cloud backup');
        return;
      }
      if (cloud.profileImageBase64 !== undefined) {
        updateSettings({ customProfileImageBase64: cloud.profileImageBase64 });
      }
      if (cloud.customDisplayName !== undefined) {
        updateSettings({ customDisplayName: cloud.customDisplayName });
      }
      if (cloud.customInviteCode !== undefined) {
        updateSettings({ customInviteCode: cloud.customInviteCode });
      }
      if (cloud.topFourFavoriteIds !== undefined) {
        updateSettings({ topFourFavoriteIds: cloud.topFourFavoriteIds });
      }
      if (cloud.customCollections !== undefined && cloud.customCollections.length > 0) {
        updateSettings({ customCollections: cloud.customCollections });
      }
      if (cloud.dramas.length > 0) {
        mergeImportedDramas(cloud.dramas);
      }
      const now = Date.now();
      lastLocalSyncTimestampRef.current = now;
      updateSettings({ lastSyncedAt: now });
      showToast(`Restored ${cloud.dramas.length} shows from cloud`);
    } catch {
      showToast('Failed to restore from cloud (check passphrase or connection)');
    } finally {
      setIsSyncing(false);
    }
  };

  const mergeImportedDramas = (incoming: Drama[], syncToCloudAfterMerge = false) => {
    const localMap = new Map(dramasRef.current.map((d) => [d.id, d]));
    let added = 0;
    let updated = 0;
    let skipped = 0;

    for (const item of incoming) {
      const existing = localMap.get(item.id);
      if (!existing) {
        localMap.set(item.id, item);
        added++;
      } else if (item.updatedAt >= existing.updatedAt) {
        localMap.set(item.id, item);
        updated++;
      } else {
        skipped++;
      }
    }
    const merged = Array.from(localMap.values());
    persistDramas(merged, syncToCloudAfterMerge);
    return { added, updated, skipped };
  };

  const openDramaById = async (id: number, posterEl?: HTMLElement | null) => {
    const local = dramas.find((d) => d.id === id && !d.isDeleted);
    if (local) {
      const nextPath = `/detail/${id}`;
      if (window.location.pathname !== nextPath) {
        window.history.pushState(null, '', nextPath);
      }
      withTransition(() => {
        setActiveDrama(local);
        setCurrentPath(nextPath);
      }, posterEl);
      return;
    }
    const remote = await fetchDramaById(id);
    if (remote) {
      const nextPath = `/detail/${id}`;
      if (window.location.pathname !== nextPath) {
        window.history.pushState(null, '', nextPath);
      }
      withTransition(() => {
        setActiveDrama(remote);
        setCurrentPath(nextPath);
      }, posterEl);
    }
  };

  // ---- Studio shell helpers (hooks must stay above the early returns) ----
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const onChange = () => {
      const matches = mq.matches;
      setIsDesktop(matches);
      if (matches) {
        setMobileSidebarOpen(false);
      }
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (!currentPath.startsWith('/detail/')) {
      setLastListPath(currentPath === '/' ? '/home' : currentPath);
    }
  }, [currentPath]);

  const allShelves = React.useMemo(() => {
    const fromTags = dramas
      .filter((d) => !d.isDeleted)
      .flatMap((d) => (d.tags || '').split(',').map((t) => t.trim()).filter(Boolean));
    return Array.from(new Set([...(settings.customCollections || []), ...fromTags])).filter(Boolean);
  }, [dramas, settings.customCollections]);

  const shelfCounts = React.useMemo(() => {
    const counts: Record<string, number> = {};
    const active = dramas.filter((d) => !d.isDeleted);
    active.forEach((d) => {
      (d.tags || '').split(',').forEach((t) => {
        const clean = t.trim().toLowerCase();
        if (clean) counts[clean] = (counts[clean] || 0) + 1;
      });
    });
    return counts;
  }, [dramas]);

  const selectShelf = (name: string | null) => {
    setRequestedShelf({ name, nonce: Date.now() });
    navigateTo('/home');
    if (!isDesktop) setMobileSidebarOpen(false);
  };

  const toggleTheme = () => {
    updateSettings({ themeMode: resolvedTheme === 'dark' ? 'LIGHT' : 'DARK' });
  };

  // Desktop sidebar, Command Palette (Ctrl/Cmd+K & /), Lock (Ctrl/Cmd+L), and Escape key handling
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (vaultStatus.locked) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'l' && vaultStatus.mode === 'passcode') {
        e.preventDefault();
        lockVaultNow();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        toggleSidebar();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsPaletteOpen((prev) => !prev);
        return;
      }
      if (
        e.key === '/' &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !(
          e.target instanceof HTMLInputElement ||
          e.target instanceof HTMLTextAreaElement ||
          e.target instanceof HTMLSelectElement ||
          (e.target instanceof HTMLElement && e.target.isContentEditable)
        )
      ) {
        e.preventDefault();
        setIsPaletteOpen(true);
        return;
      }
      if (e.key === 'Escape') {
        if (isPaletteOpen) {
          return;
        }
        if (!isDesktop && mobileSidebarOpen) {
          setMobileSidebarOpen(false);
          return;
        }
        if (window.matchMedia('(min-width: 1024px)').matches && window.location.pathname.startsWith('/detail/')) {
          if (window.history.length > 1) window.history.back();
          else navigateTo('/home');
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDesktop, mobileSidebarOpen, isPaletteOpen, vaultStatus.locked, vaultStatus.mode]);

  useDialogFocusTrap(Boolean(pendingNewUser), newUserSheetRef, async () => {
    setPendingNewUser(null);
    await signOutFirebase();
  });

  useDialogFocusTrap(showEmptyLibraryWarningModal, emptyLibSheetRef, () => {
    setShowEmptyLibraryWarningModal(false);
  });

  useDialogFocusTrap(
    currentPath.startsWith('/detail/') && isDesktop && Boolean(activeDrama),
    detailDrawerRef,
    () => {
      if (window.history.length > 1) window.history.back();
      else navigateTo('/home');
    }
  );

  if (vaultBooted && vaultStatus.locked) {
    return (
      <LockScreen
        lockedUntil={vaultStatus.lockedUntil}
        failedAttempts={vaultStatus.failed}
        onUnlock={async (passcode) => {
          const res = await unlockVaultWithPasscode(passcode);
          const next = getVaultStatus();
          setVaultStatus(next);
          if (res.ok) {
            await hydrateApplication();
          }
          return res;
        }}
        onEraseDevice={async () => {
          await wipeLocalData();
          window.location.reload();
        }}
      />
    );
  }

  if (!hydrated) {
    return (
      <div
        style={{
          minHeight: '100dvh',
          width: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'var(--bg-primary, #0b0a09)',
          color: 'var(--label-primary, #f4eee4)',
          padding: 24,
          userSelect: 'none'
        }}
      >
        <img
          src="/Logo2.png"
          alt="Moglog Logo"
          style={{
            width: 72,
            height: 72,
            borderRadius: 18,
            border: '1px solid var(--separator-strong)',
            boxShadow: '0 18px 44px rgba(0, 0, 0, 0.5)',
            objectFit: 'cover'
          }}
        />
        <div
          className="ticks"
          style={{
            marginTop: 28,
            width: 132
          }}
          aria-hidden="true"
        >
          <i style={{ width: '55%' }} />
        </div>
      </div>
    );
  }

  if (settings.isFirstLaunch) {
    return (
      <OnboardingView
        onSignInClick={handleGoogleSignIn}
        isSignedIn={Boolean(currentUser)}
        signedInEmail={currentUser?.email}
        onFinish={() => {
          setHasApiKey(getTmdbCredential().length > 0);
          updateSettings({ isFirstLaunch: false });
          navigateTo('/home', true);
        }}
      />
    );
  }

  const savedDramaIds = new Set(dramas.filter((d) => !d.isDeleted).map((d) => d.id));

  const detailElement = activeDrama ? (
        <DetailView
          drama={dramas.find((d) => d.id === activeDrama.id && !d.isDeleted) || activeDrama}
          isAlreadyInList={savedDramaIds.has(activeDrama.id)}
          isHiddenFromCircle={settings.hiddenFromCircleDramaIds?.includes(activeDrama.id)}
          isPinnedTopFour={Boolean(settings.topFourFavoriteIds?.includes(activeDrama.id))}
          availableCollections={settings.customCollections}
          currentUserUid={currentUser?.uid ?? null}
          customDisplayName={settings.customDisplayName}
          onRequestSignIn={handleGoogleSignIn}
          onTogglePinTopFour={() => toggleTopFourFavorite(activeDrama.id)}
          onToggleHideFromCircle={(hidden) => {
            const currentList = settings.hiddenFromCircleDramaIds || [];
            const nextList = hidden
              ? Array.from(new Set([...currentList, activeDrama.id]))
              : currentList.filter((id) => id !== activeDrama.id);
            const nextSettings = { ...settings, hiddenFromCircleDramaIds: nextList };
            updateSettings({ hiddenFromCircleDramaIds: nextList });
            if (currentUser) {
              syncCircleActivity(dramas, nextSettings);
            }
          }}
          shortcut={shortcuts[activeDrama.id]}
          onSaveShortcut={(sc) => {
            const next = { ...shortcuts };
            if (sc) next[activeDrama.id] = sc;
            else delete next[activeDrama.id];
            setShortcuts(next);
            saveShortcutsToStorage(next);
          }}
          onBack={() => {
            if (window.history.length > 1) {
              window.history.back();
            } else {
              navigateTo('/home');
            }
          }}
          onSaveDrama={saveDrama}
          onDeleteDrama={(d) => {
            moveToRecycleBin(d);
            navigateTo('/home');
            showToast(`Moved "${d.title}" to Recycle Bin`, () => restoreDrama(d));
          }}
          onOpenRecommendation={(rec) => {
            const existing = dramas.find((d) => d.id === rec.id && !d.isDeleted);
            const nextPath = `/detail/${rec.id}`;
            if (window.location.pathname !== nextPath) {
              window.history.pushState(null, '', nextPath);
            }
            withTransition(() => {
              setActiveDrama(existing || rec);
              setCurrentPath(nextPath);
            });
          }}
          onShowToast={(msg) => showToast(msg)}
        />
  ) : null;

  const renderPage = (path: string) => (
    path === '/circle' ? (
        /* Route: /circle (Watch Circle & Friends) */
        <WatchCircleView
          currentUser={currentUser}
          myDramas={dramas}
          friends={circleFriends}
          nudges={circleNudges}
          isLoading={circleLoading}
          sharingEnabled={Boolean(settings.watchCircleSharingEnabled)}
          customDisplayName={settings.customDisplayName}
          customProfileImageBase64={settings.customProfileImageBase64}
          customInviteCode={settings.customInviteCode}
          topFourFavoriteIds={settings.topFourFavoriteIds}
          onTogglePinTopFour={toggleTopFourFavorite}
          onBack={() => navigateTo('/settings')}
          onSignInClick={handleGoogleSignIn}
          onRefresh={() => refreshWatchCircle(true)}
          onToggleSharing={(enabled) => {
            const nextSettings = { ...settings, watchCircleSharingEnabled: enabled };
            updateSettings({ watchCircleSharingEnabled: enabled });
            syncCircleActivity(dramas, nextSettings);
            showToast(enabled ? 'Circle activity sharing enabled' : 'Circle activity sharing paused');
          }}
          onJoinByCode={async (code) => {
            if (!currentUser) return;
            const res = await joinCircleByCode(code);
            if (res.success) {
              await refreshWatchCircle(true);
              showToast(`Connected with ${res.friendName || 'friend'}!`);
            } else {
              showToast(res.message || 'Failed to join circle');
              throw new Error(res.message || 'Failed to join circle');
            }
          }}
          onRemoveFriend={async (friendUid) => {
            if (!currentUser) return;
            try {
              await removeFriendFromCircle(friendUid);
              await refreshWatchCircle(true);
              showToast('Removed from Watch Circle');
            } catch {
              showToast('Failed to remove friend');
            }
          }}
          onSendNudge={async (toUid, dramaId, dramaTitle, emoji, message) => {
            if (!currentUser) return;
            const ok = await sendCircleNudge(
              toUid,
              dramaId,
              dramaTitle,
              emoji,
              message,
              settings
            );
            if (ok) {
              showToast('Nudge sent!');
            } else {
              showToast('Failed to send nudge');
            }
          }}
          onDismissNudge={(nudgeId) => {
            if (currentUser) {
              dismissCircleNudge(nudgeId);
            }
            setCircleNudges((prev) => prev.filter((n) => n.id !== nudgeId));
          }}
          onOpenDrama={(id) => openDramaById(id)}
          onQuickAddShow={(show) => {
            saveDrama({ ...show, status: 'Planned' });
            showToast(`Added "${show.title}" to Planned`);
          }}
          onShowToast={(msg) => showToast(msg)}
        />
      ) : path === '/settings/account' ? (
        /* Route: /settings/account (Dedicated Account & Sync) */
        <AccountSettingsView
          settings={settings}
          currentUser={currentUser}
          isSyncing={isSyncing}
          onUpdateSettings={updateSettings}
          onSignInClick={handleGoogleSignIn}
          onSignOutClick={async () => {
            await signOutFirebase();
            showToast('Signed out');
          }}
          onSyncToCloud={handleSyncToCloud}
          onSyncProfileOnly={(nextSettings) => {
            syncProfileOnlyToCloud(nextSettings).catch(() => {});
            syncCircleActivity(dramas, nextSettings);
          }}
          onRestoreFromCloud={handleRestoreFromCloud}
          onDeleteAccount={async (deleteLocal) => {
            try {
              await deleteCloudAccountAndData();
              if (deleteLocal) {
                persistDramas([], false);
              }
              showToast('Cloud account and circle data deleted');
              navigateTo('/settings');
            } catch {
              showToast('Re-authentication required. Sign out and sign in again first.');
            }
          }}
          onBack={() => navigateTo('/settings')}
          onShowToast={(msg) => showToast(msg)}
        />
      ) : path === '/settings/appearance' ? (
        /* Route: /settings/appearance (Dedicated Appearance) */
        <AppearanceSettingsView
          settings={settings}
          onUpdateSettings={updateSettings}
          onBack={() => navigateTo('/settings')}
          onShowToast={(msg) => showToast(msg)}
        />
      ) : path === '/settings/advanced' ? (
        /* Route: /settings/advanced (Dedicated Advanced & Storage) */
        <AdvancedSettingsView
          dramas={dramas}
          settings={settings}
          onOpenRecycleBin={() => navigateTo('/recycle-bin')}
          onClearMetadataCache={clearTmdbMetadataCache}
          onMergeImportedDramas={(incoming) => mergeImportedDramas(incoming, true)}
          onTmdbKeyUpdated={() => {
            const has = getTmdbCredential().length > 0;
            setHasApiKey(has);
            if (has) loadDiscoverRails(true);
          }}
          onBack={() => navigateTo('/settings')}
          onShowToast={(msg) => showToast(msg)}
        />
      ) : path === '/settings/security' ? (
        /* Route: /settings/security */
        <SecuritySettingsView
          settings={settings}
          currentUser={currentUser}
          vaultStatus={vaultStatus}
          onEnablePasscode={async (passcode) => {
            const next = await enablePasscode(passcode);
            setVaultStatus(next);
            await rekeyAll({
              dramas: dramasRef.current,
              settings: settingsRef.current,
              shortcuts
            });
          }}
          onChangePasscode={async (curPass, nextPass) => {
            const next = await changePasscode(curPass, nextPass);
            setVaultStatus(next);
          }}
          onDisablePasscode={async (curPass) => {
            const next = await disablePasscode(curPass);
            setVaultStatus(next);
            await rekeyAll({
              dramas: dramasRef.current,
              settings: settingsRef.current,
              shortcuts
            });
          }}
          onUpdateVaultPrefs={async (prefs: Partial<{ autoLockMin: VaultAutoLockMin; veil: boolean }>) => {
            const next = await updateVaultPrefs(prefs);
            setVaultStatus(next);
          }}
          onLockNow={lockVaultNow}
          onBack={() => navigateTo('/settings')}
          onShowToast={(msg) => showToast(msg)}
        />
      ) : path === '/recycle-bin' ? (
        /* Route: /recycle-bin */
        <RecycleBinView
          deletedDramas={dramas.filter((d) => d.isDeleted)}
          onBack={() => navigateTo('/settings/advanced')}
          onRestore={(d) => {
            restoreDrama(d);
            showToast(`Restored "${d.title}"`);
          }}
          onDeletePermanently={(d) => {
            const next = dramas.filter((item) => item.id !== d.id);
            persistDramas(next, true);
          }}
          onEmptyBin={() => {
            const next = dramas.filter((item) => !item.isDeleted);
            persistDramas(next, true);
            showToast('Recycle Bin emptied');
          }}
        />
      ) : path === '/privacy' ? (
        /* Route: /privacy */
        <PrivacyView onBack={() => navigateTo('/settings')} />
      ) : path === '/about' ? (
        /* Route: /about */
        <AboutView
          onBack={() => navigateTo('/settings')}
          onOpenPrivacy={() => navigateTo('/privacy')}
        />
      ) : path === '/discover' ? (
        /* Route: /discover */
        <DiscoverView
          hasApiKey={hasApiKey}
          query={discoverQuery}
          onQueryChange={setDiscoverQuery}
          searchResults={searchResults}
          isSearching={isSearching}
          recentSearches={settings.recentSearches}
          onClearRecentSearches={() => updateSettings({ recentSearches: [] })}
          rails={rails}
          onRefreshRails={() => loadDiscoverRails(true)}
          savedDramaIds={savedDramaIds}
          isSignedIn={Boolean(currentUser)}
          circleFriends={circleFriends}
          unreadNudgesCount={circleNudges.length}
          onOpenWatchCircle={() => navigateTo('/circle')}
          onOpenDrama={(d, posterEl) => {
            const existing = dramas.find((item) => item.id === d.id && !item.isDeleted);
            const nextPath = `/detail/${d.id}`;
            if (window.location.pathname !== nextPath) {
              window.history.pushState(null, '', nextPath);
            }
            withTransition(() => {
              setActiveDrama(existing || d);
              setCurrentPath(nextPath);
            }, posterEl);
          }}
          onQuickAddPlanned={(d) => {
            saveDrama({ ...d, status: 'Planned' });
            showToast(`Added "${d.title}" to Planned`);
          }}
          onNavigateToSettings={() => navigateTo('/settings')}
        />
      ) : path === '/stats' ? (
        /* Route: /stats */
        <StatsView
          dramas={dramas}
          onOpenDrama={openDramaById}
          onShowToast={(msg) => showToast(msg)}
        />
      ) : path === '/settings' ? (
        /* Route: /settings */
        <SettingsView
          dramas={dramas}
          settings={settings}
          currentUser={currentUser}
          circleFriendsCount={circleFriends.length}
          vaultMode={vaultStatus.mode}
          extensionVersion={extensionVersion}
          onUpdateSettings={updateSettings}
          onSyncProfileOnly={(nextSettings) => {
            syncProfileOnlyToCloud(nextSettings).catch(() => {});
            syncCircleActivity(dramas, nextSettings);
          }}
          onNavigateToAccount={() => navigateTo('/settings/account')}
          onNavigateToWatchCircle={() => navigateTo('/circle')}
          onNavigateToAppearance={() => navigateTo('/settings/appearance')}
          onNavigateToAdvanced={() => navigateTo('/settings/advanced')}
          onNavigateToSecurity={() => navigateTo('/settings/security')}
          onOpenPrivacy={() => navigateTo('/privacy')}
          onOpenAbout={() => navigateTo('/about')}
          onShowToast={(msg) => showToast(msg)}
        />
      ) : (
        /* Default Route: /home or / */
        <LibraryView
          dramas={dramas}
          layoutMode={settings.layoutMode}
          gridColumns={settings.gridColumns}
          selectedStatus={librarySelectedStatus}
          onSelectedStatusChange={setLibrarySelectedStatus}
          searchQuery={librarySearchQuery}
          onSearchQueryChange={setLibrarySearchQuery}
          filterState={libraryFilterState}
          onFilterStateChange={setLibraryFilterState}
          selectedShelf={librarySelectedShelf}
          onSelectedShelfChange={setLibrarySelectedShelf}
          onToggleLayoutMode={(mode) => updateSettings({ layoutMode: mode })}
          onOpenDrama={openDramaById}
          onNavigateToDiscover={() => navigateTo('/discover')}
          onUpdateDrama={saveDrama}
          onMoveToRecycleBin={moveToRecycleBin}
          onShowToast={showToast}
          customCollections={settings.customCollections}
          topFourFavoriteIds={settings.topFourFavoriteIds}
          onAddCustomCollection={addCustomCollection}
          onDeleteCustomCollection={deleteCustomCollection}
          onRenameCustomCollection={renameCustomCollection}
          requestedShelf={requestedShelf}
        />
      )
  );

  const isDetailRoute = currentPath.startsWith('/detail/') && Boolean(activeDrama);
  const isTopLevelTabRoute =
    currentPath === '/' ||
    currentPath === '/home' ||
    currentPath === '/discover' ||
    currentPath === '/stats' ||
    currentPath === '/settings';

  const showExpandButton =
    (isDesktop && isSidebarCollapsed) ||
    (!isDesktop && !mobileSidebarOpen && !isDetailRoute && isTopLevelTabRoute);

  const watchingCount = dramas.filter((d) => !d.isDeleted && d.status === 'Watching').length;

  return (
    <div
      className={`app-shell studio ${isDesktop && isSidebarCollapsed ? 'sidebar-collapsed' : ''} ${
        showExpandButton ? 'has-expand-btn' : ''
      }`}
    >
      <a href="#main-content" className="skip-link">
        Skip to content
      </a>

      {showExpandButton && (
        <button
          type="button"
          className="studio-expand-toggle-btn ios-press"
          onClick={toggleSidebar}
          title="Toggle sidebar (Ctrl+B)"
          aria-label="Toggle sidebar"
        >
          <PanelLeft size={18} aria-hidden="true" />
        </button>
      )}

      {/* Backdrop Scrim for Mobile Sidebar Drawer */}
      {!isDesktop && mobileSidebarOpen && (
        <div
          className="studio-sidebar-scrim"
          onClick={() => setMobileSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      <Sidebar
        currentPath={currentPath}
        watchingCount={watchingCount}
        shelves={allShelves}
        shelfCounts={shelfCounts}
        activeShelf={requestedShelf ? requestedShelf.name : null}
        profileName={settings.customDisplayName || currentUser?.displayName || 'Guest'}
        profileEmail={currentUser?.email}
        profileImageSrc={
          settings.customProfileImageBase64
            ? normalizeProfileImageSrc(settings.customProfileImageBase64)
            : currentUser?.photoURL || undefined
        }
        isSignedIn={Boolean(currentUser)}
        isSyncing={isSyncing}
        lastSyncedAt={settings.lastSyncedAt || 0}
        resolvedTheme={resolvedTheme}
        isCollapsed={isDesktop ? isSidebarCollapsed : false}
        isOpenMobile={!isDesktop && mobileSidebarOpen}
        vaultMode={vaultStatus.mode}
        onToggleSidebar={toggleSidebar}
        onNavigate={(p) => {
          navigateTo(p);
          if (!isDesktop) setMobileSidebarOpen(false);
        }}
        onSelectShelf={(s) => {
          selectShelf(s);
          if (!isDesktop) setMobileSidebarOpen(false);
        }}
        onAddShelf={addCustomCollection}
        onRenameShelf={renameCustomCollection}
        onDeleteShelf={deleteCustomCollection}
        onToggleTheme={toggleTheme}
        onOpenPalette={() => {
          if (!isDesktop) setMobileSidebarOpen(false);
          setIsPaletteOpen(true);
        }}
        onLockVault={lockVaultNow}
      />

      <main
        id="main-content"
        tabIndex={-1}
        className={`studio-main ${isDetailRoute ? 'no-dock-pad' : ''}`}
      >
        {isDetailRoute && !isDesktop
          ? detailElement
          : renderPage(isDetailRoute ? lastListPath : currentPath)}
        {isDetailRoute && isDesktop && activeDrama && (
          <>
            <div
              className="studio-drawer-scrim"
              onClick={() => {
                if (window.history.length > 1) window.history.back();
                else navigateTo('/home');
              }}
              aria-hidden="true"
            />
            <aside
              ref={detailDrawerRef}
              key={activeDrama.id}
              className="studio-drawer"
              role="dialog"
              aria-modal="true"
              aria-label="Show details"
            >
              {detailElement}
            </aside>
          </>
        )}
      </main>

      <Dock
        currentPath={currentPath}
        watchingCount={watchingCount}
        unreadNudgesCount={circleNudges.length}
        onNavigate={(p) => navigateTo(p)}
      />

      <CommandPalette
        isOpen={isPaletteOpen}
        dramas={dramas}
        shelves={allShelves}
        resolvedTheme={resolvedTheme}
        isSignedIn={Boolean(currentUser)}
        canLockVault={vaultStatus.mode === 'passcode'}
        onClose={() => setIsPaletteOpen(false)}
        onNavigate={(p) => navigateTo(p)}
        onOpenDrama={(id) => openDramaById(id)}
        onSelectShelf={(s) => selectShelf(s)}
        onToggleTheme={toggleTheme}
        onLockVault={lockVaultNow}
        onSyncNow={handleSyncToCloud}
      />

      {/* Privacy Veil Overlay when tab is hidden or window loses focus */}
      {isVeiled && (
        <div className="veil" aria-hidden="true">
          <img
            src="/Logo2.png"
            alt=""
            style={{
              width: 56,
              height: 56,
              borderRadius: 15,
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
            PRIVACY VEIL · SCREEN SHIELDED
          </span>
        </div>
      )}

      {/* Create Cloud Account Prompt for New Google Sign-In */}
      {pendingNewUser && (
        <div
          className="ios-modal-backdrop"
          onClick={async () => {
            setPendingNewUser(null);
            await signOutFirebase();
          }}
        >
          <div
            ref={newUserSheetRef}
            className="ios-sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="new-cloud-account-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="ios-sheet-handle" aria-hidden="true" />
            <h3 id="new-cloud-account-title" style={{ marginBottom: 8 }}>
              Create Cloud Backup Account?
            </h3>
            <p style={{ fontSize: 13.5, color: 'var(--label-secondary)', marginBottom: 16 }}>
              No existing Moglog cloud backup was found for {pendingNewUser.email}. Would you
              like to initialize one?
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <button
                type="button"
                className="ios-btn-primary ios-press"
                onClick={async () => {
                  setPendingNewUser(null);
                  await handleSyncToCloud();
                  showToast('Cloud account created & sync enabled');
                }}
              >
                Create Account & Enable Sync
              </button>
              <button
                type="button"
                className="ios-btn-secondary ios-press"
                onClick={async () => {
                  setPendingNewUser(null);
                  await signOutFirebase();
                }}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Empty Library Warning Modal */}
      {showEmptyLibraryWarningModal && (
        <div className="ios-modal-backdrop" onClick={() => setShowEmptyLibraryWarningModal(false)}>
          <div
            ref={emptyLibSheetRef}
            className="ios-sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="empty-lib-warning-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="ios-sheet-handle" aria-hidden="true" />
            <h3 id="empty-lib-warning-title" style={{ marginBottom: 8 }}>
              Cloud Backup Found
            </h3>
            <p style={{ fontSize: 13.5, color: 'var(--label-secondary)', marginBottom: 16 }}>
              Your device library is empty (0 shows), but your cloud account contains saved shows. Backing up now will erase your cloud backup. Did you mean to select &ldquo;Restore from Cloud&rdquo; instead?
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <button
                type="button"
                className="ios-btn-primary ios-press"
                onClick={async () => {
                  setShowEmptyLibraryWarningModal(false);
                  await handleRestoreFromCloud();
                }}
              >
                Restore from Cloud
              </button>
              <button
                type="button"
                className="ios-btn-secondary ios-press"
                onClick={() => setShowEmptyLibraryWarningModal(false)}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Toast Banner */}
      {toast && (
        <div className="ios-toast" role="status" aria-live="polite">
          <span style={{ fontSize: 14, fontWeight: 500 }}>{toast.message}</span>
          {toast.undo && (
            <button
              type="button"
              className="ios-press"
              style={{ color: 'var(--accent)', fontWeight: 700, fontSize: 14 }}
              onClick={() => {
                toast.undo?.();
                setToast(null);
              }}
            >
              Undo
            </button>
          )}
          <i
            key={toast.key}
            className="ios-toast-bar"
            style={{ '--toast-dur': `${toast.duration || 3500}ms` } as React.CSSProperties}
            aria-hidden="true"
          />
        </div>
      )}
      <Analytics />
    </div>
  );
};

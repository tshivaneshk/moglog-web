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
  loadDramasFromStorage,
  loadSettingsFromStorage,
  loadShortcutsFromStorage,
  saveDramasToStorage,
  saveSettingsToStorage,
  saveShortcutsToStorage
} from './services/storage';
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
import { BarChart3, Bookmark, Compass, Film, Moon, PanelLeft, Plus, Search, Settings, Sun, Users, Cloud, LogIn } from 'lucide-react';
import { Sidebar } from './components/Sidebar';
import { CommandPalette, PaletteItem } from './components/CommandPalette';

type MainTab = 'LIBRARY' | 'DISCOVER' | 'STATS' | 'SETTINGS';

export const App: React.FC = () => {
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

  // Studio shell state: command palette, sidebar shelf selection, desktop drawer
  const [paletteOpen, setPaletteOpen] = useState(false);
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
    message: string;
    undo?: () => void;
    duration?: number;
  } | null>(null);

  const showToast = (message: string, undo?: () => void, duration = 3500) => {
    setToast({ message, undo, duration });
  };

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.duration || 3500);
    return () => clearTimeout(t);
  }, [toast]);

  // Navigate helper with history push / replace
  const navigateTo = (path: string, replace = false) => {
    if (replace) {
      window.history.replaceState(null, '', path);
    } else if (window.location.pathname !== path) {
      window.history.pushState(null, '', path);
    }
    setCurrentPath(path);
    const opensDesktopDrawer =
      path.startsWith('/detail/') && window.matchMedia('(min-width: 1024px)').matches;
    if (!opensDesktopDrawer) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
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
      '/circle',
      '/recycle-bin',
      '/privacy'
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

  // Initial Hydration from IndexedDB with minimum smooth splash duration
  useEffect(() => {
    const startMs = performance.now();
    Promise.all([
      loadDramasFromStorage(),
      loadSettingsFromStorage(),
      loadShortcutsFromStorage()
    ]).then(([loadedDramas, loadedSettings, loadedShortcuts]) => {
      dramasRef.current = loadedDramas;
      settingsRef.current = loadedSettings;
      lastLocalSyncTimestampRef.current = loadedSettings.lastSyncedAt || 0;
      setDramas(loadedDramas);
      setSettings(loadedSettings);
      setShortcuts(loadedShortcuts);

      if (loadedSettings.episodeRemindersEnabled) {
        checkTodayAiringEpisodes(loadedDramas);
      }
      syncRouteFromLocation(loadedDramas);

      const elapsed = performance.now() - startMs;
      const remaining = Math.max(0, 520 - elapsed);
      setTimeout(() => {
        setHydrated(true);
      }, remaining);
    });
  }, []);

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

  // Subscribe to Firebase Auth
  useEffect(() => {
    checkRedirectAuthResult().then((user) => {
      if (user) {
        showToast(`Signed in as ${user.displayName || user.email || 'user'}`);
      }
    });
    return subscribeToAuthChanges((user) => {
      setCurrentUser(user);
    });
  }, []);

  // Refresh Watch Circle data
  const refreshWatchCircle = async () => {
    if (!currentUser) {
      setCircleFriends([]);
      setCircleNudges([]);
      return;
    }
    setCircleLoading(true);
    try {
      const data = await fetchWatchCircleData();
      setCircleFriends(data.friends);
      setCircleNudges(data.nudges);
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
    if (!currentUser) return;
    try {
      await publishWatchCircleActivity(dramaList, currentSettings);
    } catch (err) {
      console.warn('Failed to publish watch circle activity', err);
    }
  };

  // Refresh Watch Circle when user changes or navigating to /circle
  useEffect(() => {
    if (currentUser) {
      refreshWatchCircle();
      syncCircleActivity(dramas, settings);
    } else {
      setCircleFriends([]);
      setCircleNudges([]);
    }
  }, [currentUser]);

  useEffect(() => {
    if (currentPath === '/circle' && currentUser) {
      refreshWatchCircle();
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

    // Perform initial bidirectional reconciliation on mount / sign-in
    reconcileWithCloud();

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
      const feed = await fetchDiscoverFeed();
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

  const openDramaById = async (id: number) => {
    const local = dramas.find((d) => d.id === id && !d.isDeleted);
    if (local) {
      setActiveDrama(local);
      navigateTo(`/detail/${id}`);
      return;
    }
    const remote = await fetchDramaById(id);
    if (remote) {
      setActiveDrama(remote);
      navigateTo(`/detail/${id}`);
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

  // Global keyboard shortcuts: Ctrl/Cmd+K, "/" and "G" then L/D/S/C/","
  useEffect(() => {
    let gArmedAt = 0;
    const isTyping = (el: EventTarget | null) => {
      const node = el as HTMLElement | null;
      if (!node) return false;
      const tag = node.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || node.isContentEditable;
    };
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((o) => !o);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        toggleSidebar();
        return;
      }
      if (e.key === 'Escape') {
        if (paletteOpen) return;
        if (!isDesktop && mobileSidebarOpen) {
          setMobileSidebarOpen(false);
          return;
        }
        if (window.matchMedia('(min-width: 1024px)').matches && window.location.pathname.startsWith('/detail/')) {
          if (window.history.length > 1) window.history.back();
          else navigateTo('/home');
        }
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target) || paletteOpen) return;
      if (e.key === '/') {
        e.preventDefault();
        setPaletteOpen(true);
        return;
      }
      const k = e.key.toLowerCase();
      if (k === 'g') {
        gArmedAt = Date.now();
        return;
      }
      if (gArmedAt && Date.now() - gArmedAt < 900) {
        const map: Record<string, string> = {
          l: '/home',
          d: '/discover',
          s: '/stats',
          c: '/circle',
          ',': '/settings'
        };
        if (map[k]) {
          e.preventDefault();
          navigateTo(map[k]);
        }
        gArmedAt = 0;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paletteOpen]);

  const paletteItems = React.useMemo<PaletteItem[]>(() => {
    const go = (label: string, path: string, icon: React.ReactNode, hint?: string): PaletteItem => ({
      id: `go:${path}`,
      group: 'Pages',
      label,
      hint,
      keywords: 'go open navigate',
      icon,
      run: () => navigateTo(path)
    });
    const list: PaletteItem[] = [
      go('Library', '/home', <Film size={15} />, 'G L'),
      go('Discover', '/discover', <Compass size={15} />, 'G D'),
      go('Stats and Wrapped', '/stats', <BarChart3 size={15} />, 'G S'),
      go('Watch Circle and Friends', '/circle', <Users size={15} />, 'G C'),
      go('Settings', '/settings', <Settings size={15} />, 'G ,'),
      go('Account and Sync', '/settings/account', <Cloud size={15} />),
      go('Appearance', '/settings/appearance', <Sun size={15} />),
      go('Advanced and Storage', '/settings/advanced', <Settings size={15} />),
      go('Recycle Bin', '/recycle-bin', <Film size={15} />)
    ];
    allShelves.forEach((name) =>
      list.push({
        id: `shelf:${name}`,
        group: 'Shelves',
        label: name,
        hint: 'Open shelf',
        keywords: 'shelf collection',
        icon: <Bookmark size={15} />,
        run: () => selectShelf(name)
      })
    );
    list.push({
      id: 'act:theme',
      group: 'Actions',
      label: resolvedTheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme',
      keywords: 'theme dark light appearance',
      icon: resolvedTheme === 'dark' ? <Sun size={15} /> : <Moon size={15} />,
      run: toggleTheme
    });
    if (currentUser) {
      list.push({
        id: 'act:sync',
        group: 'Actions',
        label: 'Sync to cloud now',
        keywords: 'backup cloud sync upload',
        icon: <Cloud size={15} />,
        run: () => {
          handleSyncToCloud();
        }
      });
    } else {
      list.push({
        id: 'act:signin',
        group: 'Actions',
        label: 'Sign in with Google',
        keywords: 'login account sync',
        icon: <LogIn size={15} />,
        run: () => {
          handleGoogleSignIn();
        }
      });
    }
    dramas
      .filter((d) => !d.isDeleted)
      .forEach((d) =>
        list.push({
          id: `show:${d.id}`,
          group: 'Your shows',
          label: d.title,
          hint: d.status,
          keywords: `${d.status} ${d.genres || ''}`,
          icon: <Film size={15} />,
          run: () => {
            openDramaById(d.id);
          }
        })
      );
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dramas, allShelves, resolvedTheme, currentUser]);

  const paletteDynamicItems = (q: string): PaletteItem[] => {
    const out: PaletteItem[] = [
      {
        id: 'dyn:tmdb',
        group: 'Search',
        label: `Search TMDB for "${q}"`,
        hint: 'Discover',
        icon: <Search size={15} />,
        run: () => {
          setDiscoverQuery(q);
          navigateTo('/discover');
        }
      }
    ];
    if (!allShelves.some((s) => s.toLowerCase() === q.toLowerCase())) {
      out.push({
        id: 'dyn:shelf',
        group: 'Create',
        label: `Create shelf "${q}"`,
        hint: 'New shelf',
        icon: <Plus size={15} />,
        run: () => addCustomCollection(q)
      });
    }
    return out;
  };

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
          background: 'var(--bg-primary, #000000)',
          color: 'var(--label-primary, #FFFFFF)',
          padding: 24,
          userSelect: 'none'
        }}
      >
        <img
          src="/Logo2.png"
          alt="Moglog Logo"
          style={{
            width: 86,
            height: 86,
            borderRadius: 22,
            boxShadow: '0 16px 40px rgba(48, 209, 88, 0.22)',
            objectFit: 'cover'
          }}
        />
        <div
          style={{
            marginTop: 32,
            width: 140,
            height: 4,
            borderRadius: 999,
            background: 'rgba(255, 255, 255, 0.12)',
            overflow: 'hidden'
          }}
        >
          <div
            style={{
              width: '45%',
              height: '100%',
              borderRadius: 999,
              background: '#30D158',
              animation: 'spin 1.2s ease-in-out infinite alternate'
            }}
          />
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
            setActiveDrama(existing || rec);
            navigateTo(`/detail/${rec.id}`);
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
          topFourFavoriteIds={settings.topFourFavoriteIds}
          onTogglePinTopFour={toggleTopFourFavorite}
          onBack={() => navigateTo('/settings')}
          onSignInClick={handleGoogleSignIn}
          onRefresh={refreshWatchCircle}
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
              await refreshWatchCircle();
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
              await refreshWatchCircle();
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
          onOpenDrama={(d) => {
            const existing = dramas.find((item) => item.id === d.id && !item.isDeleted);
            setActiveDrama(existing || d);
            navigateTo(`/detail/${d.id}`);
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
        /* Route: /settings (Samsung One UI Overview) */
        <SettingsView
          dramas={dramas}
          settings={settings}
          currentUser={currentUser}
          circleFriendsCount={circleFriends.length}
          onUpdateSettings={updateSettings}
          onSyncProfileOnly={(nextSettings) => {
            syncProfileOnlyToCloud(nextSettings).catch(() => {});
            syncCircleActivity(dramas, nextSettings);
          }}
          onNavigateToAccount={() => navigateTo('/settings/account')}
          onNavigateToWatchCircle={() => navigateTo('/circle')}
          onNavigateToAppearance={() => navigateTo('/settings/appearance')}
          onNavigateToAdvanced={() => navigateTo('/settings/advanced')}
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

  const showExpandButton =
    (isDesktop && isSidebarCollapsed) ||
    (!isDesktop && !mobileSidebarOpen && !isDetailRoute);

  return (
    <div
      className={`app-shell studio ${isDesktop && isSidebarCollapsed ? 'sidebar-collapsed' : ''} ${
        showExpandButton ? 'has-expand-btn' : ''
      }`}
    >
      {showExpandButton && (
        <button
          type="button"
          className="studio-expand-toggle-btn ios-press"
          onClick={toggleSidebar}
          title="Toggle sidebar (Ctrl+B)"
          aria-label="Toggle sidebar"
        >
          <PanelLeft size={18} />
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
        watchingCount={dramas.filter((d) => !d.isDeleted && d.status === 'Watching').length}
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
        onOpenPalette={() => {
          if (!isDesktop) setMobileSidebarOpen(false);
          setPaletteOpen(true);
        }}
        onToggleTheme={toggleTheme}
      />

      <div className="studio-main">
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
            />
            <aside
              key={activeDrama.id}
              className="studio-drawer"
              role="dialog"
              aria-label="Show details"
            >
              {detailElement}
            </aside>
          </>
        )}
      </div>

      <CommandPalette
        open={paletteOpen}
        items={paletteItems}
        dynamicItems={paletteDynamicItems}
        onClose={() => setPaletteOpen(false)}
      />

      {/* Create Cloud Account Prompt for New Google Sign-In */}
      {pendingNewUser && (
        <div
          className="ios-modal-backdrop"
          onClick={async () => {
            setPendingNewUser(null);
            await signOutFirebase();
          }}
        >
          <div className="ios-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="ios-sheet-handle" />
            <h3 style={{ fontSize: 17, fontWeight: 700, marginBottom: 6 }}>
              Create Cloud Backup Account?
            </h3>
            <p style={{ fontSize: 13, color: 'var(--label-secondary)', marginBottom: 14 }}>
              No existing Moglog cloud backup was found for {pendingNewUser.email}. Would you
              like to initialize one?
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <button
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
          <div className="ios-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="ios-sheet-handle" />
            <h3 style={{ fontSize: 17, fontWeight: 700, marginBottom: 6 }}>
              Cloud Backup Found
            </h3>
            <p style={{ fontSize: 13, color: 'var(--label-secondary)', marginBottom: 14 }}>
              Your device library is empty (0 shows), but your cloud account contains saved shows. Backing up now will erase your cloud backup. Did you mean to tap 'Restore from Cloud' instead?
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <button
                className="ios-btn-primary ios-press"
                onClick={async () => {
                  setShowEmptyLibraryWarningModal(false);
                  await handleRestoreFromCloud();
                }}
              >
                Restore from Cloud
              </button>
              <button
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
        <div className="ios-toast">
          <span style={{ fontSize: 14, fontWeight: 500 }}>{toast.message}</span>
          {toast.undo && (
            <button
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
        </div>
      )}
      <Analytics />
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import {
  AppSettings,
  DEFAULT_FILTER_STATE,
  Drama,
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
  fetchFromCloudFirestore,
  signInWithGooglePopup,
  signInWithGoogleRedirect,
  signOutFirebase,
  subscribeToAuthChanges,
  syncProfileOnlyToCloud,
  syncToCloudFirestore
} from './services/firebase';
import { checkTodayAiringEpisodes } from './services/notificationsAndProfile';
import { User } from 'firebase/auth';
import { LibraryView } from './components/LibraryView';
import { DiscoverView } from './components/DiscoverView';
import { StatsView } from './components/StatsView';
import { SettingsView } from './components/SettingsView';
import { DetailView } from './components/DetailView';
import { OnboardingView, PrivacyView, RecycleBinView } from './components/SecondaryViews';
import { BarChart3, Compass, Film, Settings } from 'lucide-react';

type MainTab = 'LIBRARY' | 'DISCOVER' | 'STATS' | 'SETTINGS';
type SubView = 'NONE' | 'DETAIL' | 'RECYCLE_BIN' | 'PRIVACY';

export const App: React.FC = () => {
  const [hydrated, setHydrated] = useState(false);
  const [dramas, setDramas] = useState<Drama[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [shortcuts, setShortcuts] = useState<Record<number, Shortcut>>({});
  const [hasApiKey, setHasApiKey] = useState<boolean>(() => getTmdbCredential().length > 0);

  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [pendingNewUser, setPendingNewUser] = useState<User | null>(null);

  const [activeTab, setActiveTab] = useState<MainTab>('LIBRARY');
  const [subView, setSubView] = useState<SubView>('NONE');
  const [activeDrama, setActiveDrama] = useState<Drama | null>(null);

  // Persisted Library Filter, Tab & Search State across navigation
  const [librarySelectedStatus, setLibrarySelectedStatus] = useState<string>('All');
  const [librarySearchQuery, setLibrarySearchQuery] = useState<string>('');
  const [libraryFilterState, setLibraryFilterState] =
    useState<LibraryFilterState>(DEFAULT_FILTER_STATE);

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

  // Toast state
  const [toast, setToast] = useState<{ message: string; undo?: () => void; duration?: number } | null>(null);

  const showToast = (message: string, undo?: () => void, duration = 3500) => {
    setToast({ message, undo, duration });
  };

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.duration || 3500);
    return () => clearTimeout(t);
  }, [toast]);

  // Initial Hydration from IndexedDB
  useEffect(() => {
    Promise.all([
      loadDramasFromStorage(),
      loadSettingsFromStorage(),
      loadShortcutsFromStorage()
    ]).then(([loadedDramas, loadedSettings, loadedShortcuts]) => {
      setDramas(loadedDramas);
      setSettings(loadedSettings);
      setShortcuts(loadedShortcuts);
      setHydrated(true);
      if (loadedSettings.episodeRemindersEnabled) {
        checkTodayAiringEpisodes(loadedDramas);
      }
    });
  }, []);

  // Apply Dark / Light / System Theme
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

  const updateSettings = (partial: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...partial };
      saveSettingsToStorage(next);
      return next;
    });
  };

  const persistDramas = (nextDramas: Drama[], triggerCloudSync = true) => {
    setDramas(nextDramas);
    saveDramasToStorage(nextDramas);
    if (
      triggerCloudSync &&
      currentUser &&
      settings.syncFrequency === 'On Every Change'
    ) {
      syncToCloudFirestore(nextDramas, settings)
        .then(() => {
          updateSettings({ lastSyncedAt: Date.now() });
        })
        .catch(() => {});
    }
  };

  const saveDrama = (incoming: Drama) => {
    const now = Date.now();
    const existing = dramas.find((d) => d.id === incoming.id);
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
      ? dramas.map((d) => (d.id === updatedDrama.id ? updatedDrama : d))
      : [...dramas, updatedDrama];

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
    const nextList = dramas.map((d) => (d.id === drama.id ? updated : d));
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
    const nextList = dramas.map((d) => (d.id === drama.id ? updated : d));
    persistDramas(nextList, true);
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
          `Domain "${host}" not authorized! In Firebase Console -> Authentication -> Settings -> Authorized domains, add "${host}".`,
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
    setIsSyncing(true);
    try {
      await syncToCloudFirestore(dramas, settings);
      updateSettings({ lastSyncedAt: Date.now() });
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
      if (cloud.dramas.length > 0) {
        mergeImportedDramas(cloud.dramas);
      }
      updateSettings({ lastSyncedAt: Date.now() });
      showToast(`Restored ${cloud.dramas.length} shows from cloud`);
    } catch {
      showToast('Failed to restore from cloud (check passphrase or connection)');
    } finally {
      setIsSyncing(false);
    }
  };

  const mergeImportedDramas = (incoming: Drama[]) => {
    const localMap = new Map(dramas.map((d) => [d.id, d]));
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
    persistDramas(merged, false);
    return { added, updated, skipped };
  };

  const openDramaById = async (id: number) => {
    const local = dramas.find((d) => d.id === id && !d.isDeleted);
    if (local) {
      setActiveDrama(local);
      setSubView('DETAIL');
      return;
    }
    const remote = await fetchDramaById(id);
    if (remote) {
      setActiveDrama(remote);
      setSubView('DETAIL');
    }
  };

  if (!hydrated) {
    return null;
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
        }}
      />
    );
  }

  const savedDramaIds = new Set(dramas.filter((d) => !d.isDeleted).map((d) => d.id));

  return (
    <div className="app-shell">
      {subView === 'DETAIL' && activeDrama ? (
        <DetailView
          drama={dramas.find((d) => d.id === activeDrama.id && !d.isDeleted) || activeDrama}
          isAlreadyInList={savedDramaIds.has(activeDrama.id)}
          shortcut={shortcuts[activeDrama.id]}
          onSaveShortcut={(sc) => {
            const next = { ...shortcuts };
            if (sc) next[activeDrama.id] = sc;
            else delete next[activeDrama.id];
            setShortcuts(next);
            saveShortcutsToStorage(next);
          }}
          onBack={() => setSubView('NONE')}
          onSaveDrama={saveDrama}
          onDeleteDrama={(d) => {
            moveToRecycleBin(d);
            setSubView('NONE');
            showToast(`Moved "${d.title}" to Recycle Bin`, () => restoreDrama(d));
          }}
          onOpenRecommendation={(rec) => {
            const existing = dramas.find((d) => d.id === rec.id && !d.isDeleted);
            setActiveDrama(existing || rec);
          }}
          onShowToast={(msg) => showToast(msg)}
        />
      ) : subView === 'RECYCLE_BIN' ? (
        <RecycleBinView
          deletedDramas={dramas.filter((d) => d.isDeleted)}
          onBack={() => setSubView('NONE')}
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
      ) : subView === 'PRIVACY' ? (
        <PrivacyView onBack={() => setSubView('NONE')} />
      ) : activeTab === 'LIBRARY' ? (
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
          onToggleLayoutMode={(mode) => updateSettings({ layoutMode: mode })}
          onOpenDrama={openDramaById}
          onNavigateToDiscover={() => setActiveTab('DISCOVER')}
          onUpdateDrama={saveDrama}
          onMoveToRecycleBin={moveToRecycleBin}
          onShowToast={showToast}
        />
      ) : activeTab === 'DISCOVER' ? (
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
            setSubView('DETAIL');
          }}
          onQuickAddPlanned={(d) => {
            saveDrama({ ...d, status: 'Planned' });
            showToast(`Added "${d.title}" to Planned`);
          }}
          onNavigateToSettings={() => setActiveTab('SETTINGS')}
        />
      ) : activeTab === 'STATS' ? (
        <StatsView dramas={dramas} onOpenDrama={openDramaById} />
      ) : (
        <SettingsView
          dramas={dramas}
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
          }}
          onRestoreFromCloud={handleRestoreFromCloud}
          onDeleteAccount={async (deleteLocal) => {
            try {
              await deleteCloudAccountAndData();
              if (deleteLocal) {
                persistDramas([], false);
              }
              showToast('Cloud account deleted');
            } catch {
              showToast('Re-authentication required. Sign out and sign in again first.');
            }
          }}
          onOpenRecycleBin={() => setSubView('RECYCLE_BIN')}
          onOpenPrivacy={() => setSubView('PRIVACY')}
          onClearMetadataCache={clearTmdbMetadataCache}
          onMergeImportedDramas={mergeImportedDramas}
          onTmdbKeyUpdated={() => {
            const has = getTmdbCredential().length > 0;
            setHasApiKey(has);
            if (has) loadDiscoverRails(true);
          }}
          onShowToast={(msg) => showToast(msg)}
        />
      )}

      {/* Bottom 4-Tab Bar */}
      {subView === 'NONE' && (
        <nav className="ios-tab-bar">
          <div className="ios-tab-bar-inner">
            {(
              [
                ['LIBRARY', 'Library', Film],
                ['DISCOVER', 'Discover', Compass],
                ['STATS', 'Stats', BarChart3],
                ['SETTINGS', 'Settings', Settings]
              ] as const
            ).map(([tabKey, label, IconComp]) => {
              const active = activeTab === tabKey;
              return (
                <button
                  key={tabKey}
                  className={`ios-tab-item ios-press ${active ? 'active' : ''}`}
                  onClick={() => setActiveTab(tabKey)}
                >
                  <IconComp size={21} />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </nav>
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
    </div>
  );
};

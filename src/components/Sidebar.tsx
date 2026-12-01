import React, { useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  Bookmark,
  Compass,
  Film,
  Lock,
  Moon,
  MoreHorizontal,
  PanelLeft,
  Plus,
  Search,
  Settings,
  Shield,
  Star,
  Sun,
  Users,
  X
} from 'lucide-react';
import { useDialogFocusTrap } from '../services/motion';

interface SidebarProps {
  currentPath: string;
  watchingCount: number;
  shelves: string[];
  shelfCounts?: Record<string, number>;
  activeShelf: string | null;
  profileName: string;
  profileEmail?: string | null;
  profileImageSrc?: string;
  isSignedIn: boolean;
  isSyncing: boolean;
  lastSyncedAt: number;
  resolvedTheme: 'dark' | 'light';
  isCollapsed: boolean;
  isOpenMobile?: boolean;
  vaultMode?: 'device' | 'passcode';
  onToggleSidebar: () => void;
  onNavigate: (path: string) => void;
  onSelectShelf: (name: string | null) => void;
  onAddShelf?: (name: string) => void;
  onRenameShelf?: (oldName: string, newName: string) => void;
  onDeleteShelf?: (name: string) => void;
  onToggleTheme: () => void;
  onOpenPalette?: () => void;
  onLockVault?: () => void;
}

const NAV: {
  num: string;
  label: string;
  path: string;
  match: (p: string) => boolean;
  icon: typeof Film;
}[] = [
  {
    num: '01',
    label: 'Library',
    path: '/home',
    match: (p) => p === '/home' || p === '/',
    icon: Film
  },
  {
    num: '02',
    label: 'Discover',
    path: '/discover',
    match: (p) => p === '/discover',
    icon: Compass
  },
  {
    num: '03',
    label: 'Stats',
    path: '/stats',
    match: (p) => p === '/stats',
    icon: BarChart3
  },
  {
    num: '04',
    label: 'Watch Circle',
    path: '/circle',
    match: (p) => p === '/circle',
    icon: Users
  },
  {
    num: '05',
    label: 'Settings',
    path: '/settings',
    match: (p) =>
      p.startsWith('/settings') || p === '/privacy' || p === '/recycle-bin' || p === '/about',
    icon: Settings
  }
];

function relativeSync(ts: number): string {
  if (!ts) return 'Local archive';
  const diff = Math.max(0, Date.now() - ts);
  const m = Math.floor(diff / 60000);
  if (m < 1) return 'Synced now';
  if (m < 60) return `Synced ${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `Synced ${h}h ago`;
  return `Synced ${Math.floor(h / 24)}d ago`;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentPath,
  watchingCount,
  shelves,
  shelfCounts = {},
  activeShelf,
  profileName,
  profileEmail,
  profileImageSrc,
  isSignedIn,
  isSyncing,
  lastSyncedAt,
  resolvedTheme,
  isCollapsed,
  isOpenMobile = false,
  vaultMode = 'device',
  onToggleSidebar,
  onNavigate,
  onSelectShelf,
  onAddShelf,
  onRenameShelf,
  onDeleteShelf,
  onToggleTheme,
  onOpenPalette,
  onLockVault
}) => {
  const onLibrary = currentPath === '/home' || currentPath === '/';
  const initial = (profileName || '?').trim().charAt(0).toUpperCase();
  const asideRef = useRef<HTMLElement | null>(null);

  const [isDesktopViewport, setIsDesktopViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 1024px)').matches : true
  );

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mql = window.matchMedia('(min-width: 1024px)');
    const onChange = (e: MediaQueryListEvent) => setIsDesktopViewport(e.matches);
    setIsDesktopViewport(mql.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);

  // Apply `inert` when sidebar is off-screen (collapsed on desktop or closed drawer on <1024px)
  const shouldBeInert = isDesktopViewport ? isCollapsed : !isOpenMobile;
  useEffect(() => {
    const el = asideRef.current;
    if (!el) return;
    if (shouldBeInert) {
      el.setAttribute('inert', '');
    } else {
      el.removeAttribute('inert');
    }
  }, [shouldBeInert]);

  // Shelf management local modal states
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newShelfInput, setNewShelfInput] = useState('');
  const [shelfToManage, setShelfToManage] = useState<string | null>(null);
  const [shelfToRename, setShelfToRename] = useState<string | null>(null);
  const [renameInput, setRenameInput] = useState('');
  const [shelfToDeleteConfirm, setShelfToDeleteConfirm] = useState<string | null>(null);

  const createSheetRef = useRef<HTMLDivElement | null>(null);
  const manageSheetRef = useRef<HTMLDivElement | null>(null);
  const renameSheetRef = useRef<HTMLDivElement | null>(null);
  const deleteSheetRef = useRef<HTMLDivElement | null>(null);

  useDialogFocusTrap(showCreateModal, createSheetRef, () => setShowCreateModal(false));
  useDialogFocusTrap(Boolean(shelfToManage), manageSheetRef, () => setShelfToManage(null));
  useDialogFocusTrap(Boolean(shelfToRename), renameSheetRef, () => setShelfToRename(null));
  useDialogFocusTrap(Boolean(shelfToDeleteConfirm), deleteSheetRef, () =>
    setShelfToDeleteConfirm(null)
  );

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newShelfInput.trim();
    if (clean) {
      onAddShelf?.(clean);
      setNewShelfInput('');
      setShowCreateModal(false);
      onSelectShelf(clean);
    }
  };

  const handleRenameSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = renameInput.trim();
    if (clean && shelfToRename && clean !== shelfToRename) {
      onRenameShelf?.(shelfToRename, clean);
    }
    setShelfToRename(null);
    setRenameInput('');
  };

  const handleDeleteConfirmed = () => {
    if (shelfToDeleteConfirm) {
      onDeleteShelf?.(shelfToDeleteConfirm);
      if (activeShelf?.toLowerCase() === shelfToDeleteConfirm.toLowerCase()) {
        onSelectShelf(null);
      }
      setShelfToDeleteConfirm(null);
    }
  };

  const syncSummary = !isSignedIn
    ? 'Local only'
    : isSyncing
      ? 'Syncing…'
      : relativeSync(lastSyncedAt);

  return (
    <>
      <aside
        ref={asideRef}
        className={`studio-sidebar ${isCollapsed ? 'collapsed' : ''} ${isOpenMobile ? 'mobile-open' : ''}`}
        aria-label="Index navigation"
      >
        {/* Brand row: 38px logo + 30px serif wordmark + mono caption */}
        <div className="studio-brand-row">
          <button
            type="button"
            className="studio-brand"
            onClick={() => onNavigate('/home')}
            aria-label="Moglog Screening Room Home"
          >
            <img src="/Logo2.png" alt="" width={38} height={38} aria-hidden="true" />
            <span className="studio-brand-wordmark">
              <span className="studio-brand-title">Moglog</span>
              <span className="studio-brand-sub">SCREENING ROOM</span>
            </span>
          </button>
          <button
            type="button"
            className="studio-sidebar-toggle-btn ios-press"
            onClick={onToggleSidebar}
            title="Collapse sidebar (Ctrl+B)"
            aria-label="Collapse sidebar"
          >
            <PanelLeft size={18} aria-hidden="true" />
          </button>
        </div>

        {/* Command Palette Trigger */}
        <button
          type="button"
          className="studio-search-trigger ios-press"
          onClick={() => onOpenPalette?.()}
          aria-label="Search or jump to show, shelf, or page (Ctrl+K)"
        >
          <Search size={14} aria-hidden="true" />
          <span>Search or jump to…</span>
          <kbd aria-hidden="true">Ctrl K</kbd>
        </button>

        {/* Numbered Index Navigation */}
        <nav className="studio-nav" aria-label="Main sections">
          {NAV.map((item) => {
            const Icon = item.icon;
            const active = item.match(currentPath);
            return (
              <button
                key={item.path}
                type="button"
                className={`studio-nav-item ${active ? 'active' : ''}`}
                onClick={() => onNavigate(item.path)}
                aria-current={active ? 'page' : undefined}
              >
                <span className="studio-nav-num" aria-hidden="true">
                  {item.num}
                </span>
                <Icon size={16} strokeWidth={active ? 2.2 : 1.8} aria-hidden="true" />
                <span className="studio-nav-label">{item.label}</span>
                {item.path === '/home' && watchingCount > 0 && (
                  <em className="studio-count" aria-label={`${watchingCount} in progress`}>
                    {watchingCount}
                  </em>
                )}
              </button>
            );
          })}
        </nav>

        {/* Shelves Section Header */}
        <div className="studio-section-header">
          <span className="studio-section-label">Shelves</span>
          {onAddShelf && (
            <button
              type="button"
              className="studio-shelf-add-btn ios-press"
              onClick={() => {
                setNewShelfInput('');
                setShowCreateModal(true);
              }}
              title="Create new shelf"
              aria-label="Create new shelf"
            >
              <Plus size={14} aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="studio-shelves">
          <button
            type="button"
            className={`studio-nav-item sub ${onLibrary && activeShelf === null ? 'active' : ''}`}
            onClick={() => onSelectShelf(null)}
          >
            <Film size={15} aria-hidden="true" />
            <span>All Shows</span>
          </button>
          <button
            type="button"
            className={`studio-nav-item sub ${onLibrary && activeShelf === '__TOP_FOUR__' ? 'active' : ''}`}
            onClick={() => onSelectShelf('__TOP_FOUR__')}
          >
            <Star size={15} aria-hidden="true" />
            <span>Top 4 Favorites</span>
          </button>
          {shelves.map((name) => {
            const isSelected = onLibrary && activeShelf?.toLowerCase() === name.toLowerCase();
            const count = shelfCounts[name.toLowerCase()] ?? 0;
            return (
              <div key={name} className={`studio-shelf-item ${isSelected ? 'active' : ''}`}>
                <button
                  type="button"
                  className="studio-shelf-btn"
                  onClick={() => onSelectShelf(name)}
                  title={name}
                >
                  <Bookmark size={15} aria-hidden="true" />
                  <span className="studio-shelf-name">{name}</span>
                  {count > 0 && <span className="studio-count">{count}</span>}
                </button>
                {(onRenameShelf || onDeleteShelf) && (
                  <button
                    type="button"
                    className="studio-shelf-more-btn ios-press"
                    onClick={(e) => {
                      e.stopPropagation();
                      setShelfToManage(name);
                    }}
                    title={`Manage ${name}`}
                    aria-label={`Manage shelf ${name}`}
                  >
                    <MoreHorizontal size={14} aria-hidden="true" />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <div className="studio-spacer" />

        {/* Footer: Vault Chip + Profile Row + Optional Lock + Theme Toggle */}
        <div className="studio-footer">
          <button
            type="button"
            className="vault-chip ios-press"
            onClick={() => onNavigate('/settings/security')}
            aria-label="Open Vault & Security settings"
          >
            <span className="vault-chip-icon" aria-hidden="true">
              <Shield size={15} />
            </span>
            <span className="vault-chip-body">
              <span className="vault-chip-title">
                <span>{vaultMode === 'passcode' ? 'Vault sealed' : 'Device-key sealed'}</span>
                <i
                  className={`studio-dot ${isSignedIn ? 'on' : ''}`}
                  aria-hidden="true"
                  title={isSignedIn ? 'Signed in to Cloud Sync' : 'Local archive'}
                />
              </span>
              <span className="vault-chip-detail">AES-256-GCM · {syncSummary}</span>
            </span>
          </button>

          <div className="studio-profile-row">
            <button
              type="button"
              className="studio-profile"
              onClick={() => onNavigate('/settings/account')}
              title="Account settings"
            >
              {profileImageSrc ? (
                <img src={profileImageSrc} alt="" />
              ) : (
                <span className="studio-avatar-fallback" aria-hidden="true">
                  {initial}
                </span>
              )}
              <span className="studio-profile-text">
                <strong>{profileName || 'Guest'}</strong>
                <small>{profileEmail || 'Local account'}</small>
              </span>
            </button>

            {vaultMode === 'passcode' && onLockVault && (
              <button
                type="button"
                className="studio-icon-btn ios-press"
                onClick={onLockVault}
                aria-label="Lock vault (Ctrl+L)"
                title="Lock vault (Ctrl+L)"
              >
                <Lock size={15} aria-hidden="true" />
              </button>
            )}

            <button
              type="button"
              className="studio-icon-btn ios-press"
              onClick={onToggleTheme}
              aria-label={
                resolvedTheme === 'dark' ? 'Switch to light paper theme' : 'Switch to dark booth theme'
              }
              title="Toggle light / dark"
            >
              {resolvedTheme === 'dark' ? (
                <Sun size={15} aria-hidden="true" />
              ) : (
                <Moon size={15} aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </aside>

      {/* Create Shelf Modal */}
      {showCreateModal && (
        <div className="ios-modal-backdrop" onClick={() => setShowCreateModal(false)}>
          <div
            ref={createSheetRef}
            className="ios-sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-shelf-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="ios-sheet-handle" aria-hidden="true" />
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: 14
              }}
            >
              <h3 id="create-shelf-title">New Shelf</h3>
              <button
                type="button"
                className="ios-circle-btn ios-press"
                onClick={() => setShowCreateModal(false)}
                aria-label="Close new shelf dialog"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>
            <form onSubmit={handleCreateSubmit}>
              <input
                type="text"
                placeholder="e.g. Noir Classics, Weekend Binge"
                aria-label="Shelf name"
                value={newShelfInput}
                maxLength={28}
                onChange={(e) => setNewShelfInput(e.target.value)}
                style={{
                  width: '100%',
                  padding: '12px 14px',
                  borderRadius: 12,
                  background: 'var(--bg-tertiary)',
                  border: '1px solid var(--separator-strong)',
                  color: 'var(--label-primary)',
                  fontSize: 15,
                  marginBottom: 16
                }}
                autoFocus
              />
              <div style={{ display: 'flex', gap: 10 }}>
                <button
                  type="submit"
                  className="ios-btn-primary ios-press"
                  style={{ flex: 1 }}
                  disabled={!newShelfInput.trim()}
                >
                  Create Shelf
                </button>
                <button
                  type="button"
                  className="ios-btn-secondary ios-press"
                  style={{ flex: 1 }}
                  onClick={() => setShowCreateModal(false)}
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Manage Shelf Actions Sheet */}
      {shelfToManage && (
        <div className="ios-modal-backdrop" onClick={() => setShelfToManage(null)}>
          <div
            ref={manageSheetRef}
            className="ios-sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="manage-shelf-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="ios-sheet-handle" aria-hidden="true" />
            <h3 id="manage-shelf-title" style={{ marginBottom: 16 }}>
              Shelf: {shelfToManage}
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <button
                type="button"
                className="ios-btn-secondary ios-press"
                onClick={() => {
                  const target = shelfToManage;
                  setShelfToManage(null);
                  setRenameInput(target);
                  setShelfToRename(target);
                }}
              >
                Rename Shelf
              </button>
              <button
                type="button"
                className="ios-press"
                style={{
                  minHeight: 44,
                  borderRadius: 'var(--radius-btn)',
                  background: 'rgba(255, 106, 92, 0.14)',
                  color: 'var(--destructive)',
                  fontWeight: 600,
                  fontSize: 14.5,
                  border: '1px solid var(--destructive)'
                }}
                onClick={() => {
                  const target = shelfToManage;
                  setShelfToManage(null);
                  setShelfToDeleteConfirm(target);
                }}
              >
                Delete Shelf
              </button>
              <button
                type="button"
                className="ios-btn-secondary ios-press"
                onClick={() => setShelfToManage(null)}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Rename Shelf Modal */}
      {shelfToRename && (
        <div className="ios-modal-backdrop" onClick={() => setShelfToRename(null)}>
          <div
            ref={renameSheetRef}
            className="ios-sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="rename-shelf-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="ios-sheet-handle" aria-hidden="true" />
            <h3 id="rename-shelf-title" style={{ marginBottom: 14 }}>
              Rename Shelf
            </h3>
            <form onSubmit={handleRenameSubmit}>
              <input
                type="text"
                placeholder="New shelf name"
                aria-label="New shelf name"
                value={renameInput}
                maxLength={28}
                onChange={(e) => setRenameInput(e.target.value)}
                style={{
                  width: '100%',
                  padding: '12px 14px',
                  borderRadius: 12,
                  background: 'var(--bg-tertiary)',
                  border: '1px solid var(--separator-strong)',
                  color: 'var(--label-primary)',
                  fontSize: 15,
                  marginBottom: 16
                }}
                autoFocus
              />
              <div style={{ display: 'flex', gap: 10 }}>
                <button
                  type="submit"
                  className="ios-btn-primary ios-press"
                  style={{ flex: 1 }}
                  disabled={!renameInput.trim()}
                >
                  Save
                </button>
                <button
                  type="button"
                  className="ios-btn-secondary ios-press"
                  style={{ flex: 1 }}
                  onClick={() => setShelfToRename(null)}
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Shelf Confirmation Modal */}
      {shelfToDeleteConfirm && (
        <div className="ios-modal-backdrop" onClick={() => setShelfToDeleteConfirm(null)}>
          <div
            ref={deleteSheetRef}
            className="ios-sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-shelf-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="ios-sheet-handle" aria-hidden="true" />
            <h3 id="delete-shelf-title" style={{ marginBottom: 8 }}>
              Delete &ldquo;{shelfToDeleteConfirm}&rdquo;?
            </h3>
            <p style={{ fontSize: 14, color: 'var(--label-secondary)', marginBottom: 18, lineHeight: 1.5 }}>
              Shows in this shelf will stay in your library; only the shelf tag will be removed.
            </p>
            <div style={{ display: 'flex', gap: 10 }}>
              <button
                type="button"
                className="ios-press"
                style={{
                  flex: 1,
                  minHeight: 44,
                  borderRadius: 'var(--radius-btn)',
                  background: 'var(--destructive)',
                  color: '#fff',
                  fontWeight: 600,
                  fontSize: 14.5
                }}
                onClick={handleDeleteConfirmed}
              >
                Delete
              </button>
              <button
                type="button"
                className="ios-btn-secondary ios-press"
                style={{ flex: 1 }}
                onClick={() => setShelfToDeleteConfirm(null)}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

import React, { useState } from 'react';
import {
  BarChart3,
  Bookmark,
  Cloud,
  Command,
  Compass,
  Film,
  Moon,
  MoreHorizontal,
  PanelLeft,
  Plus,
  Search,
  Settings,
  Star,
  Sun,
  Users,
  X
} from 'lucide-react';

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
  onToggleSidebar: () => void;
  onNavigate: (path: string) => void;
  onSelectShelf: (name: string | null) => void;
  onAddShelf?: (name: string) => void;
  onRenameShelf?: (oldName: string, newName: string) => void;
  onDeleteShelf?: (name: string) => void;
  onOpenPalette: () => void;
  onToggleTheme: () => void;
}

const NAV: { label: string; path: string; match: (p: string) => boolean; icon: typeof Film; hint: string }[] = [
  { label: 'Library', path: '/home', match: (p) => p === '/home' || p === '/', icon: Film, hint: 'G L' },
  { label: 'Discover', path: '/discover', match: (p) => p === '/discover', icon: Compass, hint: 'G D' },
  { label: 'Stats', path: '/stats', match: (p) => p === '/stats', icon: BarChart3, hint: 'G S' },
  { label: 'Watch Circle', path: '/circle', match: (p) => p === '/circle', icon: Users, hint: 'G C' },
  { label: 'Settings', path: '/settings', match: (p) => p.startsWith('/settings') || p === '/privacy' || p === '/recycle-bin', icon: Settings, hint: 'G ,' }
];

function relativeSync(ts: number): string {
  if (!ts) return 'Not synced yet';
  const diff = Math.max(0, Date.now() - ts);
  const m = Math.floor(diff / 60000);
  if (m < 1) return 'Synced just now';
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
  onToggleSidebar,
  onNavigate,
  onSelectShelf,
  onAddShelf,
  onRenameShelf,
  onDeleteShelf,
  onOpenPalette,
  onToggleTheme
}) => {
  const onLibrary = currentPath === '/home' || currentPath === '/';
  const initial = (profileName || '?').trim().charAt(0).toUpperCase();

  // Shelf management local modal states
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newShelfInput, setNewShelfInput] = useState('');
  const [shelfToManage, setShelfToManage] = useState<string | null>(null);
  const [shelfToRename, setShelfToRename] = useState<string | null>(null);
  const [renameInput, setRenameInput] = useState('');
  const [shelfToDeleteConfirm, setShelfToDeleteConfirm] = useState<string | null>(null);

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

  return (
    <>
      <aside
        className={`studio-sidebar ${isCollapsed ? 'collapsed' : ''} ${isOpenMobile ? 'mobile-open' : ''}`}
        aria-label="Primary"
      >
        {/* Brand row with prominent Logo, Name, and Sidebar Toggle */}
        <div className="studio-brand-row">
          <button type="button" className="studio-brand" onClick={() => onNavigate('/home')}>
            <img src="/Logo2.png" alt="Moglog" width={36} height={36} />
            <span>Moglog</span>
          </button>
          <button
            type="button"
            className="studio-sidebar-toggle-btn ios-press"
            onClick={onToggleSidebar}
            title="Collapse sidebar (Ctrl+B)"
            aria-label="Collapse sidebar"
          >
            <PanelLeft size={18} />
          </button>
        </div>

        <button type="button" className="studio-search-trigger" onClick={onOpenPalette}>
          <Search size={15} />
          <span>Search or jump to</span>
          <kbd>
            <Command size={10} />K
          </kbd>
        </button>

        <nav className="studio-nav">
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
                <Icon size={17} strokeWidth={active ? 2.3 : 1.9} />
                <span>{item.label}</span>
                {item.path === '/home' && watchingCount > 0 ? (
                  <em className="studio-count">{watchingCount}</em>
                ) : (
                  <kbd className="studio-hint">{item.hint}</kbd>
                )}
              </button>
            );
          })}
        </nav>

        {/* Shelves Section Header with + icon */}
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
              <Plus size={14} />
            </button>
          )}
        </div>

        <div className="studio-shelves">
          <button
            type="button"
            className={`studio-nav-item sub ${onLibrary && activeShelf === null ? 'active' : ''}`}
            onClick={() => onSelectShelf(null)}
          >
            <Film size={15} />
            <span>All Shows</span>
          </button>
          <button
            type="button"
            className={`studio-nav-item sub ${onLibrary && activeShelf === '__TOP_FOUR__' ? 'active' : ''}`}
            onClick={() => onSelectShelf('__TOP_FOUR__')}
          >
            <Star size={15} />
            <span>Top 4 Favorites</span>
          </button>
          {shelves.map((name) => {
            const isSelected = onLibrary && activeShelf?.toLowerCase() === name.toLowerCase();
            const count = shelfCounts[name.toLowerCase()] ?? 0;
            return (
              <div
                key={name}
                className={`studio-shelf-item ${isSelected ? 'active' : ''}`}
              >
                <button
                  type="button"
                  className="studio-shelf-btn"
                  onClick={() => onSelectShelf(name)}
                  title={name}
                >
                  <Bookmark size={15} />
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
                    aria-label={`Manage ${name}`}
                  >
                    <MoreHorizontal size={14} />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <div className="studio-spacer" />

        <div className="studio-footer">
          <div className="studio-sync" title={isSignedIn ? 'Cloud sync is active' : 'Sign in to sync with the app'}>
            <Cloud size={14} className={isSyncing ? 'spin' : ''} />
            <span>
              {!isSignedIn ? 'Local only' : isSyncing ? 'Syncing...' : relativeSync(lastSyncedAt)}
            </span>
            <i className={`studio-dot ${isSignedIn ? 'on' : ''}`} />
          </div>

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
                <span className="studio-avatar-fallback">{initial}</span>
              )}
              <span className="studio-profile-text">
                <strong>{profileName || 'Guest'}</strong>
                <small>{profileEmail || 'Local account'}</small>
              </span>
            </button>
            <button
              type="button"
              className="studio-icon-btn"
              onClick={onToggleTheme}
              aria-label="Toggle theme"
              title="Toggle light / dark"
            >
              {resolvedTheme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
            </button>
          </div>
        </div>
      </aside>

      {/* Create Shelf Modal */}
      {showCreateModal && (
        <div className="ios-modal-backdrop" onClick={() => setShowCreateModal(false)}>
          <div className="ios-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="ios-sheet-handle" />
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
              <h3 style={{ fontSize: 17, fontWeight: 700 }}>New Shelf</h3>
              <button
                type="button"
                className="ios-press"
                onClick={() => setShowCreateModal(false)}
                style={{ border: 'none', background: 'transparent', color: 'var(--label-secondary)', cursor: 'pointer' }}
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleCreateSubmit}>
              <input
                type="text"
                placeholder="e.g. Cozy K-Dramas, Anime Classics"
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
          <div className="ios-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="ios-sheet-handle" />
            <h3 style={{ fontSize: 17, fontWeight: 700, marginBottom: 14 }}>
              Shelf: {shelfToManage}
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <button
                type="button"
                className="ios-btn-secondary ios-press"
                style={{ height: 46, borderRadius: 14, fontWeight: 600 }}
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
                  height: 46,
                  borderRadius: 14,
                  background: 'rgba(255, 69, 58, 0.15)',
                  color: 'var(--destructive)',
                  fontWeight: 600,
                  fontSize: 15,
                  border: '1px solid var(--destructive)',
                  cursor: 'pointer'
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
          <div className="ios-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="ios-sheet-handle" />
            <h3 style={{ fontSize: 17, fontWeight: 700, marginBottom: 12 }}>Rename Shelf</h3>
            <form onSubmit={handleRenameSubmit}>
              <input
                type="text"
                placeholder="New shelf name"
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
          <div className="ios-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="ios-sheet-handle" />
            <h3 style={{ fontSize: 17, fontWeight: 700, marginBottom: 6 }}>
              Delete Shelf?
            </h3>
            <p style={{ fontSize: 13, color: 'var(--label-secondary)', marginBottom: 16 }}>
              Are you sure you want to delete the "{shelfToDeleteConfirm}" shelf? All shows will remain safely in your library.
            </p>
            <div style={{ display: 'flex', gap: 10 }}>
              <button
                type="button"
                className="ios-press"
                style={{
                  flex: 1,
                  height: 46,
                  borderRadius: 14,
                  background: 'var(--destructive)',
                  color: '#fff',
                  fontWeight: 600,
                  fontSize: 14,
                  border: 'none',
                  cursor: 'pointer'
                }}
                onClick={handleDeleteConfirmed}
              >
                Delete Shelf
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
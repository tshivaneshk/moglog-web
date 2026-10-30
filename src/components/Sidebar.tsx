import React from 'react';
import {
  BarChart3,
  Bookmark,
  Command,
  Compass,
  Film,
  Moon,
  Search,
  Settings,
  Star,
  Sun,
  Users,
  Cloud
} from 'lucide-react';

interface SidebarProps {
  currentPath: string;
  watchingCount: number;
  shelves: string[];
  activeShelf: string | null;
  profileName: string;
  profileEmail?: string | null;
  profileImageSrc?: string;
  isSignedIn: boolean;
  isSyncing: boolean;
  lastSyncedAt: number;
  resolvedTheme: 'dark' | 'light';
  onNavigate: (path: string) => void;
  onSelectShelf: (name: string | null) => void;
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
  activeShelf,
  profileName,
  profileEmail,
  profileImageSrc,
  isSignedIn,
  isSyncing,
  lastSyncedAt,
  resolvedTheme,
  onNavigate,
  onSelectShelf,
  onOpenPalette,
  onToggleTheme
}) => {
  const onLibrary = currentPath === '/home' || currentPath === '/';
  const initial = (profileName || '?').trim().charAt(0).toUpperCase();

  return (
    <aside className="studio-sidebar" aria-label="Primary">
      <button type="button" className="studio-brand" onClick={() => onNavigate('/home')}>
        <img src="/favicon.png" alt="" width={28} height={28} />
        <span>Moglog</span>
      </button>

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

      <div className="studio-section-label">Shelves</div>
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
        {shelves.map((name) => (
          <button
            key={name}
            type="button"
            className={`studio-nav-item sub ${onLibrary && activeShelf === name ? 'active' : ''}`}
            onClick={() => onSelectShelf(name)}
            title={name}
          >
            <Bookmark size={15} />
            <span>{name}</span>
          </button>
        ))}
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
  );
};

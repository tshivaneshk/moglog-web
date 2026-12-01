import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Bookmark,
  Compass,
  CornerDownLeft,
  Film,
  Lock,
  Moon,
  RefreshCw,
  Search,
  Settings,
  Shield,
  Star,
  Sun,
  Trash2,
  Users
} from 'lucide-react';
import { Drama } from '../types/models';
import { formatTimecode, useDialogFocusTrap } from '../services/motion';

interface CommandPaletteProps {
  isOpen: boolean;
  dramas: Drama[];
  shelves: string[];
  resolvedTheme: 'dark' | 'light';
  isSignedIn: boolean;
  canLockVault: boolean;
  onClose: () => void;
  onNavigate: (path: string) => void;
  onOpenDrama: (id: number) => void;
  onSelectShelf: (shelf: string | null) => void;
  onToggleTheme: () => void;
  onLockVault: () => void;
  onSyncNow: () => void;
}

interface PaletteEntry {
  id: string;
  group: 'Pages' | 'Library' | 'Shelves' | 'Actions';
  label: string;
  hint?: string;
  keywords: string;
  icon: React.ReactNode;
  run: () => void;
}

function fuzzyMatch(haystack: string, rawQuery: string): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;
  const target = haystack.toLowerCase();
  const tokens = q.split(/\s+/).filter(Boolean);
  for (const token of tokens) {
    if (target.includes(token)) continue;
    let ti = 0;
    for (let i = 0; i < target.length && ti < token.length; i++) {
      if (target[i] === token[ti]) ti++;
    }
    if (ti < token.length) return false;
  }
  return true;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  isOpen,
  dramas,
  shelves,
  resolvedTheme,
  isSignedIn,
  canLockVault,
  onClose,
  onNavigate,
  onOpenDrama,
  onSelectShelf,
  onToggleTheme,
  onLockVault,
  onSyncNow
}) => {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  useDialogFocusTrap(isOpen, dialogRef, onClose);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setActiveIndex(0);
    }
  }, [isOpen]);

  const entries = useMemo<PaletteEntry[]>(() => {
    const list: PaletteEntry[] = [
      {
        id: 'page-home',
        group: 'Pages',
        label: '01 · Library',
        hint: '/home',
        keywords: 'home library shows watching planned done',
        icon: <Film size={16} aria-hidden="true" />,
        run: () => onNavigate('/home')
      },
      {
        id: 'page-discover',
        group: 'Pages',
        label: '02 · Discover',
        hint: '/discover',
        keywords: 'discover search tmdb trending popular explore',
        icon: <Compass size={16} aria-hidden="true" />,
        run: () => onNavigate('/discover')
      },
      {
        id: 'page-stats',
        group: 'Pages',
        label: '03 · Stats & Archive',
        hint: '/stats',
        keywords: 'stats analytics wrapped hours binge streak',
        icon: <BarChart3 size={16} aria-hidden="true" />,
        run: () => onNavigate('/stats')
      },
      {
        id: 'page-circle',
        group: 'Pages',
        label: '04 · Watch Circle',
        hint: '/circle',
        keywords: 'watch circle friends blend code social nudges',
        icon: <Users size={16} aria-hidden="true" />,
        run: () => onNavigate('/circle')
      },
      {
        id: 'page-settings',
        group: 'Pages',
        label: '05 · Settings',
        hint: '/settings',
        keywords: 'settings preferences profile appearance advanced',
        icon: <Settings size={16} aria-hidden="true" />,
        run: () => onNavigate('/settings')
      },
      {
        id: 'page-security',
        group: 'Pages',
        label: 'Security & Vault',
        hint: '/settings/security',
        keywords: 'security vault passcode encryption lock veil posture',
        icon: <Shield size={16} aria-hidden="true" />,
        run: () => onNavigate('/settings/security')
      },
      {
        id: 'page-recycle',
        group: 'Pages',
        label: 'Recycle Bin',
        hint: '/recycle-bin',
        keywords: 'recycle bin trash deleted restore',
        icon: <Trash2 size={16} aria-hidden="true" />,
        run: () => onNavigate('/recycle-bin')
      }
    ];

    list.push({
      id: 'act-theme',
      group: 'Actions',
      label: resolvedTheme === 'dark' ? 'Switch to Paper (Light) Theme' : 'Switch to Booth (Dark) Theme',
      hint: 'Theme',
      keywords: 'toggle theme light dark paper booth appearance',
      icon:
        resolvedTheme === 'dark' ? (
          <Sun size={16} aria-hidden="true" />
        ) : (
          <Moon size={16} aria-hidden="true" />
        ),
      run: () => onToggleTheme()
    });

    list.push({
      id: 'act-security',
      group: 'Actions',
      label: 'Open Security Posture',
      hint: 'Vault',
      keywords: 'open security vault encryption passcode',
      icon: <Shield size={16} aria-hidden="true" />,
      run: () => onNavigate('/settings/security')
    });

    if (canLockVault) {
      list.push({
        id: 'act-lock',
        group: 'Actions',
        label: 'Lock Vault Now',
        hint: 'Ctrl L',
        keywords: 'lock vault seal passcode',
        icon: <Lock size={16} aria-hidden="true" />,
        run: () => onLockVault()
      });
    }

    if (isSignedIn) {
      list.push({
        id: 'act-sync',
        group: 'Actions',
        label: 'Sync Cloud Backup Now',
        hint: 'Cloud',
        keywords: 'sync backup cloud firestore now',
        icon: <RefreshCw size={16} aria-hidden="true" />,
        run: () => onSyncNow()
      });
    }

    list.push(
      {
        id: 'shelf-all',
        group: 'Shelves',
        label: 'All Shows',
        hint: 'Shelf',
        keywords: 'shelf all shows library',
        icon: <Film size={16} aria-hidden="true" />,
        run: () => onSelectShelf(null)
      },
      {
        id: 'shelf-top4',
        group: 'Shelves',
        label: 'Top 4 Favorites',
        hint: 'Shelf',
        keywords: 'shelf top 4 favorites pinned',
        icon: <Star size={16} aria-hidden="true" />,
        run: () => onSelectShelf('__TOP_FOUR__')
      }
    );

    for (const s of shelves) {
      list.push({
        id: `shelf-${s}`,
        group: 'Shelves',
        label: s,
        hint: 'Shelf',
        keywords: `shelf collection ${s}`,
        icon: <Bookmark size={16} aria-hidden="true" />,
        run: () => onSelectShelf(s)
      });
    }

    const activeDramas = dramas.filter((d) => !d.isDeleted);
    for (const d of activeDramas) {
      list.push({
        id: `drama-${d.id}`,
        group: 'Library',
        label: d.title,
        hint: formatTimecode(d.currentSeason || 1, d.episodesWatched, d.totalEpisodes),
        keywords: `${d.title} ${d.status} ${d.genres || ''} ${d.tags || ''}`,
        icon: <Film size={16} aria-hidden="true" />,
        run: () => onOpenDrama(d.id)
      });
    }

    return list;
  }, [
    dramas,
    shelves,
    resolvedTheme,
    isSignedIn,
    canLockVault,
    onNavigate,
    onOpenDrama,
    onSelectShelf,
    onToggleTheme,
    onLockVault,
    onSyncNow
  ]);

  const filtered = useMemo(() => {
    const q = query.trim();
    const matched = entries.filter((item) =>
      fuzzyMatch(`${item.label} ${item.group} ${item.keywords}`, q)
    );
    // When empty query, cap Library items so Pages/Actions/Shelves remain prominent
    if (!q) {
      let libCount = 0;
      return matched.filter((item) => {
        if (item.group !== 'Library') return true;
        libCount++;
        return libCount <= 12;
      });
    }
    return matched.slice(0, 50);
  }, [entries, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    const container = listRef.current;
    if (!container) return;
    const activeEl = container.querySelector<HTMLElement>(`[data-palette-idx="${activeIndex}"]`);
    if (activeEl) {
      activeEl.scrollIntoView({ block: 'nearest' });
    }
  }, [activeIndex]);

  if (!isOpen) return null;

  const clampedIdx = Math.min(activeIndex, Math.max(0, filtered.length - 1));
  const activeEntry = filtered[clampedIdx];

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (filtered.length > 0) {
        setActiveIndex((prev) => (prev + 1) % filtered.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (filtered.length > 0) {
        setActiveIndex((prev) => (prev - 1 + filtered.length) % filtered.length);
      }
    } else if (e.key === 'Enter' && activeEntry) {
      e.preventDefault();
      onClose();
      activeEntry.run();
    }
  };

  let flatIdx = -1;
  const groups: ('Pages' | 'Actions' | 'Shelves' | 'Library')[] = [
    'Pages',
    'Actions',
    'Shelves',
    'Library'
  ];

  return (
    <div className="palette-backdrop" onClick={onClose}>
      <div
        ref={dialogRef}
        className="palette"
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <div className="palette-input-row">
          <Search size={18} aria-hidden="true" />
          <input
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls="palette-listbox"
            aria-autocomplete="list"
            aria-activedescendant={activeEntry ? `palette-opt-${activeEntry.id}` : undefined}
            aria-label="Search pages, shows, shelves, and actions"
            placeholder="Jump to a show, shelf, page, or command…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoFocus
          />
          <kbd>ESC</kbd>
        </div>

        <div id="palette-listbox" ref={listRef} className="palette-list" role="listbox">
          {filtered.length === 0 ? (
            <div className="palette-empty">No matching shows, shelves, or commands.</div>
          ) : (
            groups.map((grp) => {
              const items = filtered.filter((e) => e.group === grp);
              if (items.length === 0) return null;
              return (
                <React.Fragment key={grp}>
                  <div className="palette-group" role="presentation">
                    {grp}
                  </div>
                  {items.map((item) => {
                    flatIdx++;
                    const idx = flatIdx;
                    const isActive = idx === clampedIdx;
                    return (
                      <button
                        key={item.id}
                        id={`palette-opt-${item.id}`}
                        data-palette-idx={idx}
                        type="button"
                        role="option"
                        aria-selected={isActive}
                        className={`palette-item ${isActive ? 'active' : ''}`}
                        onMouseEnter={() => setActiveIndex(idx)}
                        onClick={() => {
                          onClose();
                          item.run();
                        }}
                      >
                        <span className="palette-icon">{item.icon}</span>
                        <span className="palette-label">{item.label}</span>
                        {item.hint && <span className="palette-hint">{item.hint}</span>}
                        {isActive && (
                          <CornerDownLeft size={13} className="palette-enter" aria-hidden="true" />
                        )}
                      </button>
                    );
                  })}
                </React.Fragment>
              );
            })
          )}
        </div>

        <div className="palette-footer" aria-hidden="true">
          <span>
            <kbd>↑</kbd>
            <kbd>↓</kbd> Navigate
          </span>
          <span>
            <kbd>↵</kbd> Open
          </span>
          <span>
            <kbd>ESC</kbd> Close
          </span>
        </div>
      </div>
    </div>
  );
};

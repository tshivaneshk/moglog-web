import React from 'react';
import { BarChart3, Compass, Film, Settings, Users } from 'lucide-react';

interface DockProps {
  currentPath: string;
  watchingCount: number;
  unreadNudgesCount: number;
  onNavigate: (path: string) => void;
}

const DOCK_ITEMS: {
  label: string;
  path: string;
  icon: typeof Film;
  match: (p: string) => boolean;
}[] = [
  {
    label: 'Library',
    path: '/home',
    icon: Film,
    match: (p) => p === '/' || p === '/home'
  },
  {
    label: 'Discover',
    path: '/discover',
    icon: Compass,
    match: (p) => p === '/discover'
  },
  {
    label: 'Circle',
    path: '/circle',
    icon: Users,
    match: (p) => p === '/circle'
  },
  {
    label: 'Stats',
    path: '/stats',
    icon: BarChart3,
    match: (p) => p === '/stats'
  },
  {
    label: 'Settings',
    path: '/settings',
    icon: Settings,
    match: (p) =>
      p.startsWith('/settings') || p === '/privacy' || p === '/recycle-bin' || p === '/about'
  }
];

export const Dock: React.FC<DockProps> = ({
  currentPath,
  watchingCount,
  unreadNudgesCount,
  onNavigate
}) => {
  if (currentPath.startsWith('/detail/')) {
    return null;
  }

  return (
    <nav className="dock" aria-label="Mobile navigation">
      {DOCK_ITEMS.map((item) => {
        const Icon = item.icon;
        const active = item.match(currentPath);
        const badge =
          item.path === '/home'
            ? watchingCount
            : item.path === '/circle'
              ? unreadNudgesCount
              : 0;

        return (
          <button
            key={item.path}
            type="button"
            className={`dock-item ios-press ${active ? 'active' : ''}`}
            onClick={() => onNavigate(item.path)}
            aria-current={active ? 'page' : undefined}
            aria-label={badge > 0 ? `${item.label} (${badge})` : item.label}
          >
            <Icon size={20} strokeWidth={active ? 2.2 : 1.8} aria-hidden="true" />
            <span>{item.label}</span>
            {badge > 0 && (
              <span className="dock-badge" aria-hidden="true">
                {badge > 99 ? '99+' : badge}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
};

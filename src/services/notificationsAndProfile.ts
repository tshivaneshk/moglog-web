import { Drama } from '../types/models';
import { fetchDramaExtraDetails } from './tmdb';

export function isNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function hasNotificationPermission(): boolean {
  if (!isNotificationSupported()) return false;
  return Notification.permission === 'granted';
}

export async function requestNotificationPermission(): Promise<boolean> {
  if (!isNotificationSupported()) return false;
  if (Notification.permission === 'granted') return true;
  try {
    const result = await Notification.requestPermission();
    return result === 'granted';
  } catch {
    return false;
  }
}

export function postEpisodeWebNotification(params: {
  title: string;
  season: number;
  episode: number;
  posterUrl?: string;
  isPreview?: boolean;
}): boolean {
  if (!hasNotificationPermission()) return false;
  const { title, season, episode, posterUrl, isPreview } = params;
  const epBadge = episode > 0 ? `Season ${season} · Episode ${episode}` : 'New Episode';
  const body = `${epBadge} drops today! Tap to log your watch progress on Moglog.`;

  try {
    const n = new Notification(`🎬 ${title}`, {
      body,
      icon: posterUrl || '/favicon.svg',
      badge: '/favicon.svg',
      tag: isPreview ? 'moglog-preview' : `moglog-ep-${title}`
    });
    n.onclick = () => {
      window.focus();
      n.close();
    };
    return true;
  } catch {
    return false;
  }
}

export async function checkTodayAiringEpisodes(dramas: Drama[]): Promise<void> {
  if (!hasNotificationPermission()) return;
  const todayIso = new Date().toISOString().slice(0, 10);
  const notifiedKey = `moglog_notified_${todayIso}`;
  if (sessionStorage.getItem(notifiedKey)) return;
  sessionStorage.setItem(notifiedKey, '1');

  const watching = dramas.filter((d) => !d.isDeleted && d.status === 'Watching');
  for (const drama of watching) {
    const details = await fetchDramaExtraDetails(drama.id);
    const airDate = details?.nextEpisodeAirDate || drama.nextEpisodeAirDate;
    if (airDate === todayIso) {
      const epNum =
        details?.nextEpisodeNumber && details.nextEpisodeNumber > 0
          ? details.nextEpisodeNumber
          : drama.nextEpisodeNumber || 1;
      const sNum =
        details?.nextSeasonNumber && details.nextSeasonNumber > 0
          ? details.nextSeasonNumber
          : Math.max(1, drama.nextSeasonNumber || drama.currentSeason || 1);

      postEpisodeWebNotification({
        title: drama.title,
        season: sNum,
        episode: epNum,
        posterUrl: drama.posterPath
      });
    }
  }
}

export async function cropAndCompressProfileImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image format'));
      img.onload = () => {
        const size = Math.min(img.width, img.height);
        const sx = Math.floor((img.width - size) / 2);
        const sy = Math.floor((img.height - size) / 2);

        const canvas = document.createElement('canvas');
        canvas.width = 256;
        canvas.height = 256;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable'));
          return;
        }
        ctx.drawImage(img, sx, sy, size, size, 0, 0, 256, 256);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function normalizeProfileImageSrc(base64OrDataUrl: string): string {
  if (!base64OrDataUrl) return '';
  if (base64OrDataUrl.startsWith('data:image/')) return base64OrDataUrl;
  return `data:image/jpeg;base64,${base64OrDataUrl}`;
}

export function stripDataUrlPrefix(dataUrl: string): string {
  const idx = dataUrl.indexOf('base64,');
  return idx !== -1 ? dataUrl.slice(idx + 7) : dataUrl;
}

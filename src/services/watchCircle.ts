import { Drama, FriendProfile, SharedShowItem, TasteBlendResult, CoWatchPair } from '../types/models';

export function generateInviteCode(uid: string): string {
  if (!uid) return 'MOG000';
  let hash = 0;
  for (let i = 0; i < uid.length; i++) {
    hash = (hash * 31 + uid.charCodeAt(i)) >>> 0;
  }
  const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  let code = '';
  let temp = hash;
  for (let i = 0; i < 6; i++) {
    code += chars[temp % chars.length];
    temp = Math.floor(temp / chars.length);
  }
  return code.padEnd(6, 'X');
}

export function normalizeInviteCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}

export function extractInviteCodeFromText(text: string): string {
  if (!text) return '';
  const match = text.match(/\b([2-9A-HJ-NP-Z]{6})\b/i);
  return match ? match[1].toUpperCase() : '';
}

export function computeBlend(myDramas: Drama[], friendDramas: SharedShowItem[]): TasteBlendResult {
  const activeMy = myDramas.filter((d) => !d.isDeleted);
  const myIds = new Set(activeMy.map((d) => d.id));

  const sharedShows = friendDramas.filter((f) => myIds.has(f.id));

  // Compute common genres
  const myGenres = new Set(
    activeMy.flatMap((d) => (d.genres ? d.genres.split(',').map((g) => g.trim()) : []))
  );
  const friendGenres = new Set(
    friendDramas.flatMap((d) => (d.genres ? d.genres.split(',').map((g) => g.trim()) : []))
  );
  const sharedGenres = Array.from(myGenres).filter((g) => friendGenres.has(g));

  let score = 50; // base
  score += Math.min(30, sharedShows.length * 10);
  score += Math.min(20, sharedGenres.length * 5);
  const compatibilityPercent = Math.min(99, Math.max(35, score));

  let badgeTitle = 'Watch Buddies';
  if (compatibilityPercent >= 85) badgeTitle = 'Soulmates in Series';
  else if (compatibilityPercent >= 75) badgeTitle = 'Binge Partners';
  else if (compatibilityPercent >= 65) badgeTitle = 'Taste Twins';

  return {
    compatibilityPercent,
    badgeTitle,
    sharedShows,
    sharedGenres
  };
}

export function buildCoWatchPairs(myDramas: Drama[], friends: FriendProfile[]): CoWatchPair[] {
  const myMap = new Map(myDramas.filter((d) => !d.isDeleted).map((d) => [d.id, d]));
  const pairs: CoWatchPair[] = [];

  for (const friend of friends) {
    for (const friendShow of friend.currentlyWatching) {
      const myShow = myMap.get(friendShow.id);
      if (myShow && (myShow.status === 'Watching' || myShow.status === 'Done')) {
        const myEp = myShow.status === 'Done' ? (myShow.totalEpisodes || myShow.episodesWatched) : myShow.episodesWatched;
        const total = Math.max(myShow.totalEpisodes, friendShow.totalEpisodes, 1);
        pairs.push({
          dramaId: friendShow.id,
          title: friendShow.title,
          posterPath: friendShow.posterPath,
          friendUid: friend.uid,
          friendName: friend.displayName,
          friendEpisodes: friendShow.episodesWatched,
          myEpisodes: myEp,
          totalEpisodes: total,
          episodeDelta: myEp - friendShow.episodesWatched
        });
      }
    }
  }

  return pairs;
}

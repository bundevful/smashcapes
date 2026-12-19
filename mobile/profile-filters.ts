import { games } from '../shared/games.mjs';
import type { GameKey } from '../shared/games.mjs';
import type { Period, Venue } from './api';

export const periods: { value: Period; label: string }[] = [
  { value: 'all', label: 'All time' }, { value: 'year', label: 'Last year' }, { value: 'quarter', label: 'Last 90 days' },
];
export const venues: { value: Venue; label: string }[] = [
  { value: 'all', label: 'All events' }, { value: 'offline', label: 'Offline' }, { value: 'online', label: 'Online' },
];

export function hasPlayedSets<T extends { wins: number; losses: number }>(profile: T | null | undefined): profile is T {
  return !!profile && profile.wins + profile.losses > 0;
}

export function emptyHistoryLabel(game: GameKey, hasOtherSets: boolean, hasMorePages: boolean) {
  if (hasOtherSets) return 'No sets match these filters';
  if (hasMorePages) return `No ${games[game].label} singles sets in the loaded history`;
  return `No completed ${games[game].label} singles sets found`;
}

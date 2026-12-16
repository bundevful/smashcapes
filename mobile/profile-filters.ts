import type { Period, Venue } from './api';

export const periods: { value: Period; label: string }[] = [
  { value: 'all', label: 'All time' }, { value: 'year', label: 'Last year' }, { value: 'quarter', label: 'Last 90 days' },
];
export const venues: { value: Venue; label: string }[] = [
  { value: 'all', label: 'All events' }, { value: 'offline', label: 'Offline' }, { value: 'online', label: 'Online' },
];

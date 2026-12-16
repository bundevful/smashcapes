import type { Directory, Period, Profile, Venue } from '../mobile/api';
import type { ImportedEvent } from './startgg.mjs';
type Index = { player: Directory['players'][number]; terms: string[] }[];
export function mergeEvents(current: ImportedEvent[], incoming: ImportedEvent[]): ImportedEvent[];
export function buildDirectory(events: ImportedEvent[]): Index;
export function searchDirectory(directory: Index, query: string, eventCount: number): Directory;
export function deviceProfile(events: ImportedEvent[], directory: Index, id: string, period: Period, venue: Venue): Profile | null;

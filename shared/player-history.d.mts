import type { GameKey } from './games.mjs';
import type { Player, ProfileLink } from '../mobile/api';
import type { ImportedEvent, RemoteEvent, Request } from './startgg.mjs';
export type PlayerLookup = { id: string; slug?: never } | { slug: string; id?: never };
export function playerLookup(text: string): PlayerLookup | null;
export function readPlayerHistory(request: Request, lookup: PlayerLookup, from?: number, game?: GameKey): Promise<{
  player: Player; nextPage: number | null; events: ImportedEvent[];
}>;
export function findRecentChileEvents(request: Request, game?: GameKey): Promise<RemoteEvent[]>;
export function readProfileLinks(request: Request, id: string): Promise<ProfileLink[]>;
export type PlayerRanking = { id: string; rank: number; title: string; image: string };
export function readPlayerRankings(request: Request, id: string, game?: GameKey): Promise<PlayerRanking[]>;

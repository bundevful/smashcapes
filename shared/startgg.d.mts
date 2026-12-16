export type Request = (query: string, variables: Record<string, unknown>) => Promise<unknown>;

export type Entrant = {
  id: string; playerId: string | null; tag: string; alias: string; prefix: string;
  slug: string; name: string; avatar?: string; placement: number | null; seed: number | null;
};
export type Character = { id: string | number; name: string };
export type PlayedSet = {
  id: string; a: string; b: string; winner: string; at: number; round: string;
  scores: [number | null, number | null]; games: { winner: string; a: Character | null; b: Character | null }[];
};
export type ImportedEvent = {
  id: string; name: string; slug: string; at: number; online: boolean; size: number;
  tournament: string; location: string; thumbnail?: string; banner?: string; entrants: Entrant[]; sets: PlayedSet[];
};
export type RemoteEvent = { id: number | string; name: string; numEntrants: number };

export function createStartggClient(token: string, fetcher?: typeof fetch, interval?: number, signal?: AbortSignal): Request;
export function findEvents(request: Request, input: string): Promise<RemoteEvent[]>;
export function readEvent(request: Request, event: RemoteEvent): Promise<ImportedEvent | null>;
export function parseSlug(input: string): string;

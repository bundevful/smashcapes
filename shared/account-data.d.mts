import type { GameKey } from './games.mjs';
import type { Player } from '../mobile/api';
import type { Request } from './startgg.mjs';

export type Account = { id: string; slug: string; name: string; player: Player | null };
export type Page<T> = { items: T[]; nextPage: number | null };
export type AccountEvent = {
  game: GameKey; id: string; name: string; slug: string; state: string; at: number; online: boolean; entrants: number;
  tournament: string; tournamentId: string; tournamentSlug: string; venue: string; location: string;
  eventStarts: number; address: string; coordinates: [number, number] | null; tournamentStarts: number; tournamentEnds: number; thumbnail: string; banner: string;
};
export type Pool = { id: string; identifier: string };
export type Phase = { id: string; name: string; type: string; pools: Page<Pool> };
export type EventDetails = AccountEvent & { phases: Phase[]; description?: string };
export type DiscoverArea = { country?: string; nearby?: { coordinates: [number, number]; radius: number } };
export type TournamentSummary = {
  id: string; name: string; slug: string; at: number; ends: number; online: boolean; attendees: number;
  registrationOpen: boolean; venue: string; address: string; location: string; coordinates: [number, number] | null;
  thumbnail: string; banner: string;
};
export type DiscoverTournament = TournamentSummary & { games: GameKey[]; distanceKm?: number };
export type TournamentDetails = TournamentSummary & { description: string; events: AccountEvent[] };
export type Attendee = {
  id: string; name: string; seed: number | null; placement: number | null; avatar: string;
  players: { id: string; tag: string; prefix: string; avatar: string }[];
};
export type MatchSlot = {
  entrant: Attendee | null; score: number | null; character: string;
  source: string; sourceType: string; sourcePlace: number | null;
  seed: number | null; groupSeed: number | null; bye: boolean; placeholder: string;
};
export type LiveSet = { id: string; state: number; startedAt: number | null; station: string };
export type BracketMatch = LiveSet & {
  identifier: string; round: number; label: string; winner: string; slots: MatchSlot[];
};
export function readAccount(request: Request): Promise<Account>;
export function readMyEvents(request: Request, slug: string, page?: number, game?: GameKey | 'all'): Promise<Page<AccountEvent>>;
export function discoverTournaments(request: Request, page: number, game: GameKey | 'all', area: DiscoverArea): Promise<Page<DiscoverTournament>>;
export function readTournamentDetails(request: Request, tournamentId: string): Promise<TournamentDetails>;
export function readEventDetails(request: Request, eventId: string): Promise<EventDetails>;
export function readPools(request: Request, phaseId: string, page: number): Promise<Page<Pool>>;
export function readAttendees(request: Request, eventId: string, page?: number): Promise<Page<Attendee>>;
export function readBracket(request: Request, groupId: string, page?: number): Promise<Page<BracketMatch>>;

export type PhaseSeed = { id: string; seed: number | null; groupSeed: number | null; pool: string; entrant: Attendee | null };
export function readUpcomingEvents(request: Request, account: Pick<Account, 'id' | 'slug'>, page?: number, game?: GameKey | 'all'): Promise<Page<AccountEvent>>;
export function readPhaseSeeds(request: Request, phaseId: string, page?: number): Promise<Page<PhaseSeed>>;
export function readCompleteBracket(request: Request, groupId: string, progress?: (count: number) => void, cancelled?: () => boolean): Promise<BracketMatch[]>;

export function readEventResults(request: Request, eventId: string, page?: number): Promise<Page<Attendee & { placement: number }>>;
export function readResultCharacters(request: Request, eventId: string, entrantIds: string[], cancelled?: () => boolean): Promise<Record<string, string>>;
export function readLiveBracket(request: Request, groupId: string, cancelled?: () => boolean): Promise<LiveSet[]>;

export type DetailedSet = BracketMatch & {
  game: GameKey; eventId: string; eventName: string; tournament: string; score: string; bestOf: number | null;
  completedAt: number | null; vod: string;
  games: { id: string; order: number; winner: string; stage: string; stocks: [number | null, number | null];
    picks: { entrant: string; name: string }[] }[];
};
export type MyEntry = { id: string; seed: number | null; placement: number | null;
  pools: (Pool & { phase: string; seed: number | null })[] };
export type RunSet = BracketMatch & { completedAt: number | null; score: string; pool: Pool | null };
export function readSetDetails(request: Request, setId: string): Promise<DetailedSet>;
export function readMyEntry(request: Request, eventId: string, userId: string): Promise<MyEntry | null>;
export function readMyRun(request: Request, eventId: string, entrantId: string, cancelled?: () => boolean):
  Promise<{ played: RunSet[]; next: RunSet | null }>;

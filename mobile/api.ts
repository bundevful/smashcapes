export type ProfileLink = { label: string; icon: string; handle: string; url: string };

export type Player = {
  id: string;
  tag: string;
  prefix: string;
  avatar?: string;
  banner?: string;
  bio?: string;
  accountId?: string;
  location?: { city: string; region: string; country: string };
  slug: string;
  name: string;
};

export type Directory = { players: (Player & { events: number })[]; events: number };
export type RecordLine = { wins: number; losses: number };

export type SetResult = {
  id: string;
  opponentId: string | null;
  opponent: string;
  opponentPrefix?: string;
  won: boolean;
  at: number;
  event: string;
  eventId: string;
  eventSlug: string;
  round: string;
  score: string | null;
};

export type Upset = SetResult & { playerSeed: number; opponentSeed: number };

export type EventResult = RecordLine & {
  id: string;
  name: string;
  slug: string;
  tournament: string;
  location: string;
  online: 0 | 1;
  thumbnail?: string;
  at: number;
  size: number;
  seed: number | null;
  placement: number | null;
  upsets: Upset[];
};

export type FighterRecord = RecordLine & { id: string; name: string };
export type Rival = RecordLine & { id: string; name: string; prefix?: string; avatar?: string; recent: SetResult[] };

export type Profile = RecordLine & {
  player: Player;
  eventCount: number;
  topEights: number;
  gameWins: number;
  gameLosses: number;
  pickGames: number;
  setsWithPicks: number;
  gamesWithBothPicks: number;
  characters: (FighterRecord & { picks: number })[];
  against: FighterRecord[];
  matchups: (FighterRecord & { character: string })[];
  rivals: Rival[];
  opponents: Rival[];
  characterMonths: { month: string; picks: { name: string; count: number }[] }[];
  recentCharacters: { name: string; picks: number }[];
  events: EventResult[];
  sets: SetResult[];
  deviceHistory?: 'indexed' | 'partial' | 'loaded';
};

export type Period = 'all' | 'year' | 'quarter';
export type Venue = 'all' | 'offline' | 'online';

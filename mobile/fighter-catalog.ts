import { defaultGame } from '../shared/games.mjs';
import type { GameKey } from '../shared/games.mjs';

const catalogBase = 'https://smashcapes-data.4leaf-clover-bun.workers.dev/';
const gameFolder = (game: GameKey) => game === defaultGame ? '' : game + '/';
export const catalogUrl = catalogBase + 'index.json';
export const libraryIndexUrl = (game: GameKey = defaultGame) => catalogBase + gameFolder(game) + 'index.json';
export const vodChannelsUrl = catalogBase + 'vod_channels.json';

type Publication = { id: string; title: string; author: string; publishedAt: string; sourceUrl?: string };
export type TierList = Publication & {
  orderedWithinTiers: boolean;
  tiers: { label: string; entries: string[] }[];
};
export type MatchupChart = Publication & {
  fighterId: string;
  ratings: { label: string; opponentIds: string[] }[];
};
type Reference = { label: string; url: string };
export type FighterProfile = {
  fighterId: string;
  players: { tag: string; playerId?: string; detail?: string; sourceUrl?: string }[];
  results: { label: string; eventId?: string; url?: string }[];
  links: Reference[];
};
export type FighterCatalog = { tierLists: TierList[]; matchupCharts: MatchupChart[]; fighterProfiles: FighterProfile[] };

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Expected a catalog object.');
  return value as Record<string, unknown>;
}

function list(value: unknown, max = 200): unknown[] {
  if (!Array.isArray(value) || value.length > max) throw new Error('Invalid catalog list.');
  return value;
}

function string(value: unknown, max = 240) {
  if (typeof value !== 'string' || !value.trim() || value.length > max) throw new Error('Invalid catalog text.');
  return value.trim();
}

function slug(value: unknown) {
  const id = string(value, 100);
  if (!/^[a-z0-9][a-z0-9_-]*$/.test(id)) throw new Error('Invalid catalog ID.');
  return id;
}

function url(value: unknown) {
  const link = string(value, 2000);
  if (!/^https:\/\/[a-z0-9][a-z0-9.-]*(?::\d{1,5})?(?:[/?#]|$)/i.test(link) ||
    /[\s\\]/.test(link)) throw new Error('Invalid catalog link.');
  return link;
}

function optionalStartggId(value: unknown) {
  if (value === undefined) return;
  const id = String(value);
  if (!/^\d{1,18}$/.test(id)) throw new Error('Invalid start.gg ID.');
  return id;
}

function publication(value: Record<string, unknown>): Publication {
  const publishedAt = string(value.publishedAt, 10);
  const date = new Date(publishedAt + 'T00:00:00Z');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(publishedAt) || !Number.isFinite(date.valueOf()) ||
    date.toISOString().slice(0, 10) !== publishedAt) throw new Error('Invalid publication date.');
  return { id: slug(value.id), title: string(value.title), author: string(value.author), publishedAt,
    sourceUrl: value.sourceUrl === undefined ? undefined : url(value.sourceUrl) };
}

function checkVersion(value: Record<string, unknown>, type: string, game: GameKey) {
  if (value.schemaVersion !== 1 || value.type !== type || value.game !== game) {
    throw new Error('Unsupported fighter catalog document.');
  }
}

function distinct<T>(values: T[], key: (value: T) => string) {
  if (new Set(values.map(key)).size !== values.length) throw new Error('Duplicate fighter catalog entry.');
  return values;
}

function readTierList(input: unknown, game: GameKey = defaultGame): TierList {
  const value = object(input);
  checkVersion(value, 'tier-list', game);
  const tiers = list(value.tiers, 40).map(raw => {
    const tier = object(raw);
    return { label: string(tier.label), entries: list(tier.entries).map(slug) };
  });
  distinct(tiers, tier => tier.label);
  distinct(tiers.flatMap(tier => tier.entries), id => id);
  return { ...publication(value), orderedWithinTiers: value.orderedWithinTiers === true, tiers };
}

function readMatchupChart(input: unknown, game: GameKey = defaultGame): MatchupChart {
  const value = object(input);
  checkVersion(value, 'matchup-chart', game);
  const ratings = list(value.ratings, 40).map(raw => {
    const rating = object(raw);
    return { label: string(rating.label), opponentIds: list(rating.opponentIds).map(slug) };
  });
  distinct(ratings, rating => rating.label);
  distinct(ratings.flatMap(rating => rating.opponentIds), id => id);
  return { ...publication(value), fighterId: slug(value.fighterId), ratings };
}

function readFighterProfile(input: unknown, game: GameKey = defaultGame): FighterProfile {
  const value = object(input);
  checkVersion(value, 'fighter-profile', game);
  const players = list(value.players ?? []).map(raw => {
    const player = object(raw);
    return {
      tag: string(player.tag),
      playerId: optionalStartggId(player.playerId),
      detail: player.detail === undefined ? undefined : string(player.detail),
      sourceUrl: player.sourceUrl === undefined ? undefined : url(player.sourceUrl),
    };
  });
  const results = list(value.results ?? []).map(raw => {
    const result = object(raw);
    return {
      label: string(result.label), eventId: optionalStartggId(result.eventId),
      url: result.url === undefined ? undefined : url(result.url),
    };
  });
  const links = list(value.links ?? []).map(raw => {
    const link = object(raw);
    return { label: string(link.label), url: url(link.url) };
  });
  return { fighterId: slug(value.fighterId), players, results, links };
}

export async function fetchFighterCatalog(read: (url: string) => Promise<unknown>, game: GameKey = defaultGame): Promise<FighterCatalog> {
  const index = object(await read(libraryIndexUrl(game)));
  if (index.schemaVersion !== 1) throw new Error('Unsupported fighter catalog version.');

  async function section<T>(entries: unknown, folder: string, parse: (value: unknown) => T, key: (value: T) => string) {
    const paths = distinct(list(entries ?? []).map(path => {
      const relative = string(path);
      if (!new RegExp(`^${folder}/[a-z0-9][a-z0-9_-]*\\.json$`).test(relative)) {
        throw new Error('Invalid fighter catalog path.');
      }
      return catalogBase + gameFolder(game) + relative;
    }), path => path);
    return distinct(await Promise.all(paths.map(async path => parse(await read(path)))), key);
  }

  const [tierLists, matchupCharts, fighterProfiles] = await Promise.all([
    section(index.tierLists, 'tier_lists', data => readTierList(data, game), item => item.id),
    section(index.matchupCharts, 'matchup_charts', data => readMatchupChart(data, game), item => item.id),
    section(index.fighterProfiles, 'fighters', data => readFighterProfile(data, game), item => item.fighterId),
  ]);
  return { tierLists, matchupCharts, fighterProfiles };
}

export function placementFor(list: Pick<TierList, 'tiers'>, fighter: string, membersOf: (id: string) => readonly string[]) {
  const entry = list.tiers.flatMap(tier => tier.entries.map(id => ({ id, label: tier.label })));
  return entry.find(row => row.id === fighter) ?? entry.find(row => membersOf(row.id).includes(fighter));
}

const publicationFolders = {
  'tier-list': 'tier_lists', 'matchup-chart': 'matchup_charts',
  'tier-board': 'publications', table: 'publications', guide: 'publications',
} as const;

export type PublicationType = keyof typeof publicationFolders;
export type LibraryEntry = Publication & {
  game?: GameKey; type: PublicationType; path: string; categoryIds: string[]; fighterIds: string[]; tags: string[];
  summary?: string; tiers?: TierList['tiers'];
};
type Category = { id: string; label: string };
const defaultCategories: Category[] = [
  { id: 'rankings', label: 'Rankings' }, { id: 'matchups', label: 'Matchups' }, { id: 'match-play', label: 'Match Play' },
];
export type LibraryIndex = { categories: Category[]; entries: LibraryEntry[]; fighterProfiles: FighterProfile[] };
export type BoardEntry = { label: string; fighterId?: string };
type TierBoard = { type: 'tier-board'; showFighterLabels: boolean; tiers: { label: string; entries: BoardEntry[] }[] };
type TableCell = string | number | null;
type PublicationTable = { type: 'table'; columns: { label: string; type: 'text' | 'number' | 'percent' | 'fighter' }[]; rows: TableCell[][] };
export type GuideBlock = TierBoard | PublicationTable | { type: 'text'; text: string; heading?: string };
type PublicationNotes = { description?: string; caption?: string };
export type LibraryPublication = PublicationNotes & (
  | { type: 'tier-list'; data: TierList }
  | { type: 'matchup-chart'; data: MatchupChart }
  | { type: 'tier-board' | 'table' | 'guide'; blocks: GuideBlock[] }
);

function publicationType(value: unknown): PublicationType {
  if (typeof value !== 'string' || !Object.hasOwn(publicationFolders, value)) throw new Error('Unknown publication type.');
  return value as PublicationType;
}

function publicationPath(value: unknown, type: PublicationType) {
  const path = string(value);
  if (!new RegExp('^' + publicationFolders[type] + '/[a-z0-9][a-z0-9_-]*\\.json$').test(path)) {
    throw new Error('Invalid publication path.');
  }
  return path;
}

function libraryEntry(raw: unknown, game: GameKey): LibraryEntry {
  const value = object(raw);
  const type = publicationType(value.type);
  return {
    ...publication(value), ...(game === defaultGame ? {} : { game }), type, path: publicationPath(value.path, type),
    categoryIds: distinct(list(value.categoryIds, 12).map(slug), id => id),
    fighterIds: distinct(list(value.fighterIds ?? [], 100).map(slug), id => id),
    tags: distinct(list(value.tags ?? [], 24).map(tag => string(tag, 48)), tag => tag.toLowerCase()),
    summary: value.summary === undefined ? undefined : string(value.summary, 400),
    tiers: type === 'tier-list' && value.tiers !== undefined ? readTierList({ ...value, schemaVersion: 1, game }, game).tiers : undefined,
  };
}

export async function fetchLibraryIndex(read: (url: string) => Promise<unknown>, game: GameKey = defaultGame): Promise<LibraryIndex> {
  const address = libraryIndexUrl(game);
  const index = object(await read(address));
  if (index.schemaVersion !== 1) throw new Error('Unsupported fighter catalog version.');
  const profiles = () => fetchFighterCatalog(url => url === address
    ? Promise.resolve({ schemaVersion: 1, fighterProfiles: index.fighterProfiles }) : read(url), game);
  if (index.library === undefined) {
    const catalog = await fetchFighterCatalog(url => url === address ? Promise.resolve(index) : read(url), game);
    const tierPaths = list(index.tierLists ?? []);
    const chartPaths = list(index.matchupCharts ?? []);
    return { categories: defaultCategories, fighterProfiles: catalog.fighterProfiles, entries: [
      ...catalog.tierLists.map((entry, i) => libraryEntry({ ...entry, type: 'tier-list', path: tierPaths[i], categoryIds: ['rankings'] }, game)),
      ...catalog.matchupCharts.map((entry, i) => libraryEntry({
        ...entry, type: 'matchup-chart', path: chartPaths[i], categoryIds: ['matchups'], fighterIds: [entry.fighterId],
      }, game)),
    ] };
  }

  const library = object(index.library);
  if (library.schemaVersion !== 1) throw new Error('Unsupported publication index version.');
  const categories = distinct(list(library.categories, 40).map(raw => {
    const category = object(raw);
    const id = slug(category.id);
    if (id === 'all') throw new Error('The all category is reserved.');
    return { id, label: string(category.label, 48) };
  }), category => category.id);
  const entries = distinct(list(library.entries, 2500).map(raw => libraryEntry(raw, game)), entry => publicationFolders[entry.type] + '/' + entry.id);
  distinct(entries, entry => entry.path);
  const categoryIds = new Set(categories.map(category => category.id));
  if (entries.some(entry => !entry.categoryIds.length || entry.categoryIds.some(id => !categoryIds.has(id)))) {
    throw new Error('Unknown publication category.');
  }
  return { categories, entries, fighterProfiles: (await profiles()).fighterProfiles };
}

function readBlock(input: unknown): GuideBlock {
  const value = object(input);
  switch (value.type) {
    case 'text': return {
      type: 'text', text: string(value.text, 6000),
      heading: value.heading === undefined ? undefined : string(value.heading),
    };
    case 'tier-board': return {
      type: 'tier-board',
      showFighterLabels: value.showFighterLabels !== false,
      tiers: distinct(list(value.tiers, 40).map(raw => {
        const tier = object(raw);
        return { label: string(tier.label), entries: list(tier.entries).map(rawEntry => {
          if (typeof rawEntry === 'string') return { label: string(rawEntry) };
          const entry = object(rawEntry);
          return { label: string(entry.label), fighterId: entry.fighterId === undefined ? undefined : slug(entry.fighterId) };
        }) };
      }), tier => tier.label),
    };
    case 'table': {
      const columns = list(value.columns, 12).map(raw => {
        const column = object(raw);
        const { type = 'text' } = column;
        if (type !== 'text' && type !== 'number' && type !== 'percent' && type !== 'fighter') throw new Error('Unknown table column type.');
        return { label: string(column.label, 80), type } as PublicationTable['columns'][number];
      });
      if (!columns.length) throw new Error('A table needs at least one column.');
      const rows = list(value.rows, 500).map(raw => {
        const row = list(raw, 12);
        if (row.length !== columns.length) throw new Error('Table row does not match its columns.');
        return row.map((cell, index) => {
          if (cell === null) return null;
          switch (columns[index].type) {
            case 'fighter': return slug(cell);
            case 'text': return string(cell, 1000);
            default:
              if (typeof cell !== 'number' || !Number.isFinite(cell)) throw new Error('Expected a numeric table cell.');
              return cell;
          }
        });
      });
      return { type: 'table', columns, rows };
    }
    default: throw new Error('Unknown guide block.');
  }
}

export function readLibraryPublication(input: unknown, entry: LibraryEntry): LibraryPublication {
  const raw = object(input);
  const game = entry.game ?? defaultGame;
  checkVersion(raw, entry.type, game);
  if (publication(raw).id !== entry.id) throw new Error('Publication ID does not match the catalog.');
  const notes = {
    description: raw.description === undefined ? undefined : string(raw.description, 6000),
    caption: raw.caption === undefined ? undefined : string(raw.caption, 600),
  };
  switch (entry.type) {
    case 'tier-list': return { ...notes, type: entry.type, data: readTierList(raw, game) };
    case 'matchup-chart': return { ...notes, type: entry.type, data: readMatchupChart(raw, game) };
    case 'guide': return { ...notes, type: 'guide', blocks: list(raw.blocks, 40).map(readBlock) };
    default: return { ...notes, type: entry.type, blocks: [readBlock(raw)] };
  }
}

export function libraryPublicationUrl(entry: LibraryEntry) {
  return catalogBase + gameFolder(entry.game ?? defaultGame) + publicationPath(entry.path, entry.type);
}

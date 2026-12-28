import { eventFields, isGameSingles, normalizeEntrant, normalizeEvent, normalizeSet } from './startgg.mjs';
import { defaultGame, games } from './games.mjs';

import { pickImage } from './media.mjs';
import { profileLinks } from './profile-links.mjs';

const identity = 'id gamerTag prefix user { id slug name bio images { url type } location { city state country } }';
const resolve = `query SmashcapesIdentity($slug: String!) { user(slug: $slug) { player { ${identity} } } }`;
const linkedAccounts = `query SmashcapesProfileLinks($id: ID!) {
  player(id: $id) { user { authorizations { type externalUsername url } } }
}`;
const rankings = `query SmashcapesPlayerRankings($id: ID!, $game: ID!) {
  player(id: $id) { rankings(videogameId: $game, limit: 10) { id rank title images { url type } } }
}`;
const history = `query SmashcapesHistory($id: ID!, $page: Int!, $size: Int!, $events: [ID]) {
  player(id: $id) {
    ${identity}
    sets(page: $page, perPage: $size, filters: {state: [3], entrantSize: [1], hideEmpty: true, eventIds: $events}) {
      pageInfo { totalPages }
      nodes {
        id state winnerId completedAt displayScore fullRoundText
        event { ${eventFields} }
        slots {
          standing { stats { score { value } } }
          entrant {
            id name initialSeedNum standing { placement }
            participants { gamerTag player { id gamerTag prefix } user { slug name images { url type } } }
          }
        }
        games { id winnerId selections { entrant { id } character { id name } } }
      }
    }
  }
}`;
const recentStandings = game => `query ${game === defaultGame ? 'SmashcapesUltimateHistory' : 'SmashcapesGameHistory'}($id: ID!) {
  player(id: $id) {
    recentStandings(videogameId: ${games[game].id}, limit: 20, onlySinglesEvents: true) {
      entrant { event { id } }
    }
  }
}`;
const discover = game => `query SmashcapesChile($after: Timestamp!) {
  tournaments(query: {page: 1, perPage: 12, sortBy: "startAt desc", filter: {
    countryCode: "CL", videogameIds: [${games[game].id}], past: true, publiclySearchable: true, afterDate: $after
  }}) {
    nodes { events(filter: {videogameId: [${games[game].id}]}) { ${eventFields} } }
  }
}`;

export function playerLookup(text) {
  if (text.length > 160) return null;
  const value = text.trim();
  if (/^\d{1,18}$/.test(value)) return { id: value };
  const match = /^(?:(?:https?:\/\/)?(?:www\.)?start\.gg\/)?user\/([a-z0-9-]{3,64})\/?(?:[?#].*)?$/i.exec(value);
  return match ? { slug: `user/${match[1]}` } : null;
}

export async function findRecentChileEvents(request, game = defaultGame) {
  const result = await request(discover(game), { after: Math.floor(Date.now() / 1000) - 90 * 86_400 });
  return (result.tournaments?.nodes ?? []).flatMap(tournament => tournament?.events ?? [])
    .filter(event => isGameSingles(event, game) && event.tournament.countryCode === 'CL' && event.numEntrants <= 64);
}

function collect(results, rows, playerId, game) {
  for (const raw of rows) {
    const event = raw?.event;
    if (!isGameSingles(event, game, true)) continue;
    const entrants = (raw.slots ?? []).map(slot => slot.entrant);
    if (entrants.some(entrant => !entrant || entrant.participants?.length > 1)) continue;
    const normalized = entrants.map(normalizeEntrant);
    if (!normalized.some(entrant => entrant.playerId === playerId)) continue;
    const set = normalizeSet(raw, event, new Set(normalized.map(entrant => entrant.id)));
    if (!set) continue;
    const id = String(event.id);
    if (!results.has(id)) results.set(id, { ...normalizeEvent(event), entrants: new Map(), sets: new Map() });
    const result = results.get(id);
    for (const entrant of normalized) {
      result.entrants.set(entrant.id, event.state === 'COMPLETED' ? entrant : { ...entrant, placement: null });
    }
    result.sets.set(set.id, set);
  }
}

const pageSize = 10;
const pagesPerRequest = 8;

export async function readProfileLinks(request, id) {
  const data = await request(linkedAccounts, { id });
  return profileLinks(data.player?.user?.authorizations);
}

export async function readPlayerRankings(request, id, game = defaultGame) {
  const { player } = await request(rankings, { id, game: games[game].id });
  const rows = new Map();
  for (const row of player?.rankings ?? []) {
    const key = String(row?.id ?? '');
    if (!/^\d{1,18}$/.test(key) || !Number.isInteger(row.rank) || row.rank < 1 || !row.title?.trim()) continue;
    if (!rows.has(key)) rows.set(key, {
      id: key, rank: row.rank, title: row.title.trim(), image: pickImage(row.images, ['logo', 'profile', 'thumbnail']),
    });
  }
  return [...rows.values()];
}

export async function readPlayerHistory(request, lookup, from = 1, game = defaultGame) {
  const resolved = lookup.slug ? (await request(resolve, { slug: lookup.slug })).user?.player : null;
  const id = String(resolved?.id ?? lookup.id ?? '');
  if (!id) throw new Error('No start.gg player found for that profile link.');
  const results = new Map();
  let player;
  let totalPages;
  let page = from;
  for (; page < from + pagesPerRequest; page++) {
    const response = await request(history, { id, page, size: pageSize, events: null });
    if (!response.player) throw new Error('No start.gg player found for that player ID.');
    player = response.player;
    const connection = player.sets;
    if (connection === null) {
      totalPages = 0;
      break;
    }
    if (!Number.isInteger(connection?.pageInfo?.totalPages) || connection.pageInfo.totalPages < 0) {
      throw new Error('start.gg returned an incomplete set history.');
    }
    totalPages = connection.pageInfo.totalPages;
    collect(results, connection.nodes ?? [], id, game);
    if (page >= totalPages) break;
  }
  if (!results.size && from === 1) {
    const response = await request(recentStandings(game), { id });
    const ids = [...new Set((response.player?.recentStandings ?? []).map(row => row?.entrant?.event?.id).filter(Boolean))];
    if (ids.length) {
      for (let verifiedPage = 1; verifiedPage <= 3; verifiedPage++) {
        const verified = (await request(history, { id, page: verifiedPage, size: pageSize, events: ids })).player?.sets;
        collect(results, verified?.nodes ?? [], id, game);
        if (verifiedPage >= (verified?.pageInfo?.totalPages ?? 0) || results.size) break;
      }
    }
  }
  const nextPage = page >= totalPages && page < from + pagesPerRequest
    ? null : page <= totalPages ? page : null;
  const user = player.user ?? resolved?.user;
  const location = user?.location;
  return {
    player: { id, tag: player.gamerTag, prefix: player.prefix ?? '', slug: player.user?.slug ?? resolved?.user?.slug ?? '',
      name: user?.name ?? '', bio: user?.bio?.trim() || undefined, accountId: user?.id == null ? '' : String(user.id),
      location: location ? { city: location.city ?? '', region: location.state ?? '', country: location.country ?? '' } : undefined,
      avatar: pickImage(user?.images?.filter(image => image?.type !== 'banner'), ['profile', 'avatar']),
      banner: pickImage(user?.images?.filter(image => image?.type === 'banner'), ['banner']) },
    nextPage,
    events: [...results.values()].map(event => ({ ...event, entrants: [...event.entrants.values()], sets: [...event.sets.values()] })),
  };
}

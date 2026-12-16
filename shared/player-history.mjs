import { eventFields, isUltimateSingles, normalizeEntrant, normalizeEvent, normalizeSet } from './startgg.mjs';

import { pickImage } from './media.mjs';
import { profileLinks } from './profile-links.mjs';

const identity = 'id gamerTag prefix user { id slug name images { url type } location { city state country } }';
const resolve = `query SmashcapesIdentity($slug: String!) { user(slug: $slug) { player { ${identity} } } }`;
const linkedAccounts = `query SmashcapesProfileLinks($id: ID!) {
  player(id: $id) { user { authorizations { type externalUsername url } } }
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
const recentUltimate = `query SmashcapesUltimateHistory($id: ID!) {
  player(id: $id) {
    recentStandings(videogameId: 1386, limit: 24, onlySinglesEvents: true) {
      entrant { event { id } }
    }
  }
}`;
const discover = `query SmashcapesChile($after: Timestamp!) {
  tournaments(query: {page: 1, perPage: 12, sortBy: "startAt desc", filter: {
    countryCode: "CL", videogameIds: [1386], past: true, publiclySearchable: true, afterDate: $after
  }}) {
    nodes { events(filter: {videogameId: [1386]}) { ${eventFields} } }
  }
}`;

export function playerLookup(text) {
  if (text.length > 160) return null;
  const value = text.trim();
  if (/^\d{1,18}$/.test(value)) return { id: value };
  const match = /^(?:(?:https?:\/\/)?(?:www\.)?start\.gg\/)?user\/([a-z0-9-]{3,64})\/?(?:[?#].*)?$/i.exec(value);
  return match ? { slug: `user/${match[1]}` } : null;
}

export async function findRecentChileEvents(request) {
  const result = await request(discover, { after: Math.floor(Date.now() / 1000) - 90 * 86_400 });
  return (result.tournaments?.nodes ?? []).flatMap(tournament => tournament?.events ?? [])
    .filter(event => isUltimateSingles(event) && event.tournament.countryCode === 'CL' && event.numEntrants <= 64);
}

function collect(results, rows, playerId) {
  for (const raw of rows) {
    const event = raw?.event;
    if (!isUltimateSingles(event, true)) continue;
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

export async function readPlayerHistory(request, lookup, from = 1) {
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
    if (!Number.isInteger(connection?.pageInfo?.totalPages)) {
      throw new Error('start.gg returned an incomplete set history.');
    }
    totalPages = connection.pageInfo.totalPages;
    collect(results, connection.nodes ?? [], id);
    if (page >= totalPages) break;
  }
  if (!results.size && from === 1) {
    const response = await request(recentUltimate, { id });
    const ids = [...new Set((response.player?.recentStandings ?? []).map(row => row?.entrant?.event?.id).filter(Boolean))];
    if (ids.length) {
      for (let verifiedPage = 1; verifiedPage <= 3; verifiedPage++) {
        const verified = (await request(history, { id, page: verifiedPage, size: pageSize, events: ids })).player?.sets;
        collect(results, verified?.nodes ?? [], id);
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
      name: user?.name ?? '', accountId: user?.id == null ? '' : String(user.id),
      location: location ? { city: location.city ?? '', region: location.state ?? '', country: location.country ?? '' } : undefined,
      avatar: pickImage(player.user?.images ?? resolved?.user?.images, ['profile', 'avatar']) },
    nextPage,
    events: [...results.values()].map(event => ({ ...event, entrants: [...event.entrants.values()], sets: [...event.sets.values()] })),
  };
}

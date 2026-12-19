import { imagePair, pickImage } from './media.mjs';
import { defaultGame, games } from './games.mjs';

const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

const endpoint = 'https://api.start.gg/gql/alpha';
export const eventFields = `
  id name slug state startAt isOnline numEntrants
  videogame { id } teamRosterSize { maxPlayers } images { url type }
  tournament { name slug city addrState countryCode startAt images { url type } }
`;
const eventQuery = `query SmashcapesEvent($slug: String!) {
  event(slug: $slug) { ${eventFields} }
}`;
const tournamentQuery = `query SmashcapesTournament($slug: String!) {
  tournament(slug: $slug) {
    events(filter: {videogameId: [1386]}) { ${eventFields} }
  }
}`;
const entrantQuery = `query SmashcapesEntrants($id: ID!, $page: Int!, $size: Int!) {
  event(id: $id) {
    entrants(query: {page: $page, perPage: $size}) {
      pageInfo { totalPages }
      nodes {
        id name initialSeedNum standing { placement }
        participants { gamerTag player { id gamerTag prefix } user { slug name } }
      }
    }
  }
}`;
const setQuery = `query SmashcapesSets($id: ID!, $page: Int!, $size: Int!) {
  event(id: $id) {
    sets(page: $page, perPage: $size, sortType: STANDARD, filters: {hideEmpty: true, state: [3]}) {
      pageInfo { totalPages }
      nodes {
        id state winnerId completedAt displayScore fullRoundText
        slots { entrant { id } standing { stats { score { value } } } }
        games {
          id winnerId
          selections { entrant { id } character { id name } }
        }
      }
    }
  }
}`;

export function createStartggClient(token, fetcher = fetch, interval = 850, signal) {
  let nextRequest = 0;
  return async (query, variables) => {
    for (let attempt = 0; attempt < 4; attempt++) {
      if (signal?.aborted) throw new Error('Cancelled');
      const now = Date.now();
      const start = Math.max(now, nextRequest);
      nextRequest = start + interval;
      await delay(start - now);
      if (signal?.aborted) throw new Error('Cancelled');
      let response;
      const controller = new AbortController();
      const cancel = () => controller.abort();
      signal?.addEventListener('abort', cancel, { once: true });
      const timeout = setTimeout(cancel, 25_000);
      try {
        response = await fetcher(endpoint, {
          method: 'POST',
          headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
          body: JSON.stringify({ query, variables }),
          signal: controller.signal,
        });
      } catch (error) {
        if (signal?.aborted) throw new Error('Cancelled');
        if (attempt === 3) throw new Error('Could not reach start.gg', { cause: error });
      } finally {
        clearTimeout(timeout);
        signal?.removeEventListener('abort', cancel);
      }
      if (response?.ok) {
        const payload = await response.json();
        const errors = payload.errors?.map(({ message }) => message).join('; ') ?? payload.message;
        if (!errors && payload.data) return payload.data;
        if (!/rate limit/i.test(errors ?? '')) throw new Error(errors ?? 'start.gg returned no data');
      } else if (response && response.status !== 429 && response.status < 500) {
        throw new Error(`start.gg returned HTTP ${response.status}`);
      }
      if (attempt < 3) {
        const retryAfter = response?.headers.get('retry-after');
        await delay(Math.max((Number(retryAfter) || 0) * 1000, 1500 * 2 ** attempt));
      }
    }
    throw new Error('start.gg stayed unavailable or rate-limited after retries');
  };
}

export function parseSlug(input) {
  const value = input.trim().replace(/^https?:\/\/(?:www\.)?start\.gg\//i, '').split(/[?#]/)[0]
    .replace(/^\/+|\/+$/g, '');
  const match = /^(?:tournament\/)?([\w-]+)(?:\/event\/([\w-]+)(?:\/.*)?|\/(?:details|events|attendees)(?:\/.*)?)?$/i.exec(value);
  if (!match) throw new Error(`Expected a start.gg tournament or event link: ${input}`);
  return match[2] ? `tournament/${match[1]}/event/${match[2]}` : match[1];
}

export async function findEvents(request, input) {
  const slug = parseSlug(input);
  if (slug.includes('/event/')) {
    const { event } = await request(eventQuery, { slug });
    if (!event) throw new Error(`Event not found: ${slug}`);
    return [event];
  }
  const { tournament } = await request(tournamentQuery, { slug });
  if (!tournament) throw new Error(`Tournament not found: ${slug}`);
  return tournament.events ?? [];
}

async function fetchPages(request, query, collection, id, size) {
  const rows = [];
  for (let page = 1; ; page++) {
    let connection;
    try {
      const result = await request(query, { id, page, size });
      connection = result.event?.[collection];
    } catch (error) {
      if (size <= 1 || !/complexity/i.test(error.message)) throw error;
      return fetchPages(request, query, collection, id, Math.floor(size / 2));
    }
    if (!Array.isArray(connection?.nodes) || !Number.isInteger(connection.pageInfo?.totalPages)) {
      throw new Error(`Incomplete start.gg ${collection} response for event ${id}`);
    }
    rows.push(...connection.nodes.filter(Boolean));
    if (page >= connection.pageInfo.totalPages) return rows;
  }
}

export function isSinglesBracket(event) {
  return !(event.teamRosterSize?.maxPlayers > 1) &&
    !/\b(doubles|dobles|crews?|squad strike|teams?|ffa|free.for.all)\b/i.test(event.name);
}

export function isGameSingles(event, game, includeActive = false) {
  return String(event?.videogame?.id) === String(games[game].id) &&
    (event.state === 'COMPLETED' || (includeActive && event.state === 'ACTIVE')) && isSinglesBracket(event);
}

export function isUltimateSingles(event, includeActive = false) {
  return isGameSingles(event, defaultGame, includeActive);
}

export function normalizeEvent(event) {
  return {
    ...imagePair(event),
    id: String(event.id), name: event.name, slug: event.slug, online: event.isOnline === true,
    at: event.startAt ?? event.tournament.startAt ?? 0,
    size: event.numEntrants ?? 0, tournament: event.tournament.name,
    location: [event.tournament.city, event.tournament.addrState, event.tournament.countryCode].filter(Boolean).join(', '),
  };
}

export function normalizeEntrant(entrant) {
  const participant = entrant.participants?.[0];
  const player = participant?.player;
  return {
    id: String(entrant.id), playerId: player?.id == null ? null : String(player.id),
    tag: player?.gamerTag || participant?.gamerTag || entrant.name,
    alias: participant?.gamerTag || entrant.name, prefix: player?.prefix ?? '',
    slug: participant?.user?.slug ?? '', name: participant?.user?.name ?? '',
    avatar: pickImage(participant?.user?.images, ['profile', 'avatar']) || pickImage(participant?.images, ['profile']),
    placement: entrant.standing?.placement ?? null, seed: entrant.initialSeedNum ?? null,
  };
}

export function normalizeSet(raw, event, entrantIds) {
  const slots = raw.slots ?? [];
  if (raw.state !== 3 || slots.length !== 2 || /^\s*(?:DQ|bye)\s*$/i.test(raw.displayScore ?? '')) return null;
  const scores = slots.map(slot => slot.standing?.stats?.score?.value ?? null);
  if (scores.some(score => score !== null && score < 0)) return null;
  const [a, b] = slots.map(slot => String(slot.entrant?.id));
  const winner = String(raw.winnerId);
  if (!entrantIds.has(a) || !entrantIds.has(b) || a === b || ![a, b].includes(winner)) return null;

  const games = new Map();
  for (const game of raw.games ?? []) {
    const gameWinner = String(game.winnerId);
    if (![a, b].includes(gameWinner)) continue;
    const characterFor = entrantId => {
      const picks = (game.selections ?? []).filter(selection =>
        String(selection.entrant?.id) === entrantId && selection.character?.name);
      return picks.length === 1 ? picks[0].character : null;
    };
    games.set(String(game.id), { winner: gameWinner, a: characterFor(a), b: characterFor(b) });
  }
  return {
    id: String(raw.id), a, b, winner, scores, games: [...games.values()],
    at: raw.completedAt ?? event.startAt ?? event.tournament.startAt ?? 0,
    round: raw.fullRoundText ?? '',
  };
}

export async function readEvent(request, event) {
  if (!isUltimateSingles(event)) return null;
  const entrants = await fetchPages(request, entrantQuery, 'entrants', event.id, 40);
  if (entrants.some(entrant => entrant.participants?.length > 1)) return null;
  const entrantIds = new Set(entrants.map(entrant => String(entrant.id)));
  const rawSets = await fetchPages(request, setQuery, 'sets', event.id, 12);
  const sets = new Map();
  for (const raw of rawSets) {
    const set = normalizeSet(raw, event, entrantIds);
    if (set) sets.set(set.id, set);
  }
  const playedEntrants = new Set([...sets.values()].flatMap(({ a, b }) => [a, b]));
  return {
    ...normalizeEvent(event),
    size: event.numEntrants ?? entrants.length,
    entrants: entrants.filter(entrant => playedEntrants.has(String(entrant.id))).map(normalizeEntrant),
    sets: [...sets.values()],
  };
}

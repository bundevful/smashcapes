import { defaultGame, gameForVideogame, games } from './games.mjs';
import { isSinglesBracket } from './startgg.mjs';
import { imagePair, pickImage } from './media.mjs';
const identity = 'id name slug images { url type } player { id gamerTag prefix }';
const eventFields = `id name slug startAt state numEntrants isOnline
  videogame { id } teamRosterSize { maxPlayers } images { url type }`;
const tournamentFields = 'id name slug city addrState countryCode venueName venueAddress lat lng startAt endAt images { url type }';
const tournamentMetadata = `${tournamentFields} isRegistrationOpen isOnline numAttendees`;
const eventInfo = `${eventFields} tournament { ${tournamentFields} }`;
const paged = 'pageInfo { totalPages }';
const accountQuery = `query SmashcapesAccount { currentUser { ${identity} } }`;
const videogameIds = game => game === 'all' ? Object.values(games).map(value => value.id).join(', ') : games[game].id;
const discoverQuery = (game, area) => `query SmashcapesDiscoverTournaments($page: Int!${area.nearby ? ', $coordinates: String!, $radius: String!' : area.country ? ', $country: String!' : ''}) {
  tournaments(query: {page: $page, perPage: 16, sortBy: "startAt asc", filter: {
    upcoming: true, publiclySearchable: true, videogameIds: [${videogameIds(game)}]
    ${area.nearby ? 'location: {distanceFrom: $coordinates, distance: $radius}' : area.country ? 'countryCode: $country' : ''}
  }}) {
    ${paged} nodes {
      ${tournamentMetadata}
      events(filter: {videogameId: [${videogameIds('all')}]}) { state isOnline videogame { id } }
    }
  }
}`;
const tournamentQuery = `query SmashcapesTournamentDetails($id: ID!) {
  tournament(id: $id) {
    ${tournamentMetadata} rules
    events(filter: {videogameId: [${videogameIds('all')}]}) { ${eventFields} }
  }
}`;
const eventsQuery = game => `query SmashcapesMyEvents($slug: String!, $page: Int!) {
  user(slug: $slug) { events(query: { page: $page, perPage: 24, filter: { videogameId: [${videogameIds(game)}] } }) {
    ${paged} nodes { ${eventInfo} }
  } }
}`;
const upcomingQuery = game => `query SmashcapesUpcoming($slug: String!, $user: ID!, $page: Int!) {
  user(slug: $slug) { tournaments(query: {page: $page, perPage: 12, sortBy: "startAt asc",
      filter: {upcoming: true, videogameId: [${videogameIds(game)}]}}) {
    ${paged} nodes {
      events(filter: {videogameId: [${videogameIds(game)}]}) {
        ${eventInfo} userEntrant(userId: $user) { id }
      }
    }
  } }
}`;
const seedsQuery = `query SmashcapesPhaseSeeds($id: ID!, $page: Int!) {
  phase(id: $id) { seeds(query: {page: $page, perPage: 40}) {
    ${paged} nodes { id seedNum groupSeedNum phaseGroup { displayIdentifier }
      entrant { id name initialSeedNum participants { gamerTag prefix player { id gamerTag prefix } user { images { url type } } images { url type } } }
    }
  } }
}`;
const detailQuery = `query SmashcapesEventDetails($id: ID!) {
  event(id: $id) {
    ${eventInfo}
    rulesMarkdown matchRulesMarkdown
    phases {
      id name bracketType
      phaseGroups(query: { page: 1, perPage: 24 }) { ${paged} nodes { id displayIdentifier } }
    }
  }
}`;
const poolsQuery = `query SmashcapesPools($id: ID!, $page: Int!) {
  phase(id: $id) { phaseGroups(query: { page: $page, perPage: 24 }) {
    ${paged} nodes { id displayIdentifier }
  } }
}`;
const participantFields = 'name id initialSeedNum participants { gamerTag prefix player { id gamerTag prefix } }';
const attendeesQuery = `query SmashcapesAttendees($id: ID!, $page: Int!) {
  event(id: $id) {
    videogame { id }
    entrants(query: { page: $page, perPage: 30 }) {
      ${paged} nodes { ${participantFields} pictures: participants { user { images { url type } } images { url type } } standing { placement } }
    }
  }
}`;
const resultsQuery = `query SmashcapesResults($id: ID!, $page: Int!) {
  event(id: $id) { videogame { id }
    standings(query: {page: $page, perPage: 16}) { ${paged} nodes {
      placement entrant { ${participantFields} pictures: participants { user { images { url type } } images { url type } } }
    } }
  }
}`;
const resultPicksQuery = `query SmashcapesResultPicks($id: ID!, $entrants: [ID!]!, $page: Int!) {
  event(id: $id) { sets(page: $page, perPage: 16, sortType: RECENT, filters: {entrantIds: $entrants, state: [3]}) {
    ${paged} nodes { games { id selections { entrant { id } character { id name } } } }
  } }
}`;
const liveQuery = `query SmashcapesLiveBracket($id: ID!, $page: Int!) {
  phaseGroup(id: $id) { sets(page: $page, perPage: 40, filters: {state: [2]}) {
    ${paged} nodes { id state startedAt station { number identifier } }
  } }
}`;
const bracketQuery = `query SmashcapesBracket($id: ID!, $page: Int!, $size: Int!) {
  phaseGroup(id: $id) {
    phase { event { videogame { id } } }
    sets(page: $page, perPage: $size, sortType: STANDARD, filters: {showByes:true}) {
      ${paged} nodes {
        id identifier round fullRoundText state winnerId startedAt station { number identifier }
        slots(includeByes: true) {
          slotIndex prereqType prereqId prereqPlacement
          seed { seedNum groupSeedNum isBye placeholderName }
          entrant { ${participantFields} }
          standing { stats { score { value } } }
        }
        games { id selections { entrant { id } character { id name } } }
      }
    }
  }
}`;

const setDetailsQuery = `query SmashcapesSetDetails($id: ID!) {
  set(id: $id) {
    id identifier fullRoundText state winnerId startedAt completedAt displayScore bestOf vodUrl
    station { number identifier }
    event { id name slug videogame { id } tournament { name } }
    slots(includeByes: true) {
      slotIndex seed { seedNum } entrant { ${participantFields} }
      standing { stats { score { value } } }
    }
    games { id orderNum winnerId entrant1Score entrant2Score stage { name }
      selections { entrant { id } character { id name } }
    }
  }
}`;
const myEntryQuery = `query SmashcapesMyEntry($id: ID!, $user: ID!) {
  event(id: $id) {
    videogame { id }
    userEntrant(userId: $user) {
      id initialSeedNum standing { placement }
      seeds { seedNum phaseGroup { id displayIdentifier } phase { name } }
    }
  }
}`;
const myRunQuery = `query SmashcapesMyRun($id: ID!, $entrant: ID!, $page: Int!) {
  event(id: $id) {
    videogame { id }
    sets(page: $page, perPage: 12, sortType: STANDARD, filters: {entrantIds: [$entrant], hideEmpty: true}) {
      ${paged} nodes {
        id identifier fullRoundText state winnerId startedAt completedAt displayScore
        station { number identifier }
        phaseGroup { id displayIdentifier }
        slots { slotIndex entrant { ${participantFields} } standing { stats { score { value } } } }
      }
    }
  }
}`;

function text(value) {
  return typeof value === 'string' ? value : '';
}
function id(value) {
  return value == null ? '' : String(value);
}
function pageOf(connection, page, convert) {
  if (!connection) return { items: [], nextPage: null };
  const total = connection.pageInfo?.totalPages;
  return { items: (connection.nodes ?? []).filter(Boolean).map(convert), nextPage: total > page ? page + 1 : null };
}
function visibleEvent(row, scope) {
  if (!row) return false;
  const game = row.videogame ? gameForVideogame(row.videogame.id) : scope === 'all' ? undefined : scope;
  return !!game && (scope === 'all' || game === scope) && (game === defaultGame || isSinglesBracket(row));
}

function eventSummary(event, fallback = defaultGame) {
  const tournament = event.tournament ?? {};
  return {
    game: gameForVideogame(event.videogame?.id) ?? fallback,
    id: id(event.id), name: text(event.name), slug: text(event.slug), state: text(event.state),
    at: event.startAt ?? tournament.startAt ?? 0, online: event.isOnline === true, entrants: event.numEntrants ?? 0,
    eventStarts: event.startAt ?? 0,
    tournament: text(tournament.name), tournamentId: id(tournament.id), tournamentSlug: text(tournament.slug),
    venue: text(tournament.venueName),
    location: [tournament.city, tournament.addrState, tournament.countryCode].filter(Boolean).join(', '),
    address: text(tournament.venueAddress),
    coordinates: Number.isFinite(tournament.lat) && Number.isFinite(tournament.lng) ? [tournament.lat, tournament.lng] : null,
    ...imagePair(event),
    tournamentStarts: tournament.startAt ?? 0, tournamentEnds: tournament.endAt ?? 0,
  };
}
function tournamentSummary(tournament) {
  return {
    id: id(tournament.id), name: text(tournament.name), slug: text(tournament.slug),
    at: tournament.startAt ?? 0, ends: tournament.endAt ?? 0, online: tournament.isOnline === true,
    attendees: tournament.numAttendees ?? 0, registrationOpen: tournament.isRegistrationOpen === true,
    venue: text(tournament.venueName), address: text(tournament.venueAddress),
    location: [tournament.city, tournament.addrState, tournament.countryCode].filter(Boolean).join(', '),
    coordinates: Number.isFinite(tournament.lat) && Number.isFinite(tournament.lng) ? [tournament.lat, tournament.lng] : null,
    ...imagePair(tournament),
  };
}
const pool = row => ({ id: id(row.id), identifier: text(row.displayIdentifier) || id(row.id) });

function participantAvatar(participant) {
  return pickImage(participant?.user?.images, ['profile', 'avatar']) ||
    pickImage(participant?.images, ['profile', 'avatar']);
}
function entrant(row) {
  return {
    id: id(row.id), name: text(row.name), seed: row.initialSeedNum ?? null, placement: row.standing?.placement ?? null,
    avatar: participantAvatar(row.pictures?.[0] ?? row.participants?.[0]),
    players: (row.participants ?? []).filter(Boolean).map((participant, index) => {
      const tag = text(participant.gamerTag) || text(participant.player?.gamerTag);
      return {
        id: id(participant.player?.id),
        avatar: participantAvatar(row.pictures?.[index] ?? participant),
        tag: tag || text(row.name),
        prefix: tag ? text(participant.prefix ?? participant.player?.prefix) : '',
      };
    }),
  };
}

function liveSet(row) {
  return {
    id: id(row.id), state: row.state ?? 0, startedAt: row.startedAt ?? null,
    station: text(row.station?.identifier) || id(row.station?.number),
  };
}

function match(row) {
  const slots = (row.slots ?? []).filter(Boolean).sort((a, b) => (a.slotIndex ?? 0) - (b.slotIndex ?? 0));
  return {
    ...liveSet(row), identifier: text(row.identifier), round: row.round ?? 0,
    label: text(row.fullRoundText), winner: id(row.winnerId),
    slots: slots.map(slot => {
      const entry = slot.entrant ? entrant(slot.entrant) : null;
      const picks = new Map();
      if (entry) {
        for (const game of row.games ?? []) {
          const selection = game?.selections?.find(item => id(item?.entrant?.id) === entry.id && item.character?.name);
          if (selection) {
            const name = selection.character.name;
            picks.set(name, (picks.get(name) ?? 0) + 1);
          }
        }
      }
      const character = [...picks].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
      return {
        entrant: entry, seed: slot.seed?.seedNum ?? entry?.seed ?? null,
        groupSeed: slot.seed?.groupSeedNum ?? null,
        bye: slot.seed?.isBye === true, placeholder: text(slot.seed?.placeholderName),
        score: slot.standing?.stats?.score?.value ?? null, character,
        source: id(slot.prereqId), sourceType: text(slot.prereqType), sourcePlace: slot.prereqPlacement ?? null,
      };
    }),
  };
}

export async function readAccount(request) {
  const { currentUser: user } = await request(accountQuery, {});
  if (!user?.id || !user.slug) throw new Error('This start.gg credential could not identify an account.');
  return {
    id: id(user.id), slug: text(user.slug), name: text(user.name),
    player: user.player?.id ? {
      id: id(user.player.id), tag: text(user.player.gamerTag), prefix: text(user.player.prefix),
      name: text(user.name), slug: text(user.slug), avatar: pickImage(user.images, ['profile', 'avatar']),
    } : null,
  };
}
export async function readMyEvents(request, slug, page = 1, game = defaultGame) {
  const { user } = await request(eventsQuery(game), { slug, page });
  if (!user) throw new Error('The linked start.gg account is unavailable.');
  const result = pageOf(user.events, page, row => row);
  return { ...result, items: result.items.filter(row => visibleEvent(row, game)).map(row => eventSummary(row, game)) };
}

function distanceKm(origin, destination) {
  const radians = degrees => degrees * Math.PI / 180;
  const [fromLat, fromLng] = origin;
  const [toLat, toLng] = destination;
  const a = Math.sin(radians(toLat - fromLat) / 2) ** 2 +
    Math.cos(radians(fromLat)) * Math.cos(radians(toLat)) * Math.sin(radians(toLng - fromLng) / 2) ** 2;
  return Math.round(12742 * Math.asin(Math.sqrt(Math.min(1, a))));
}

export async function discoverTournaments(request, page, game, area) {
  const variables = { page };
  if (area.nearby) {
    variables.coordinates = area.nearby.coordinates.join(',');
    variables.radius = `${area.nearby.radius}km`;
  } else if (area.country) variables.country = area.country;
  const { tournaments } = await request(discoverQuery(game, area), variables);
  const result = pageOf(tournaments, page, tournament => {
    const availableGames = new Set((tournament.events ?? [])
      .filter(row => row && row.state !== 'COMPLETED' && !(area.nearby && row.isOnline))
      .map(row => gameForVideogame(row.videogame?.id)));
    const supportedGames = Object.keys(games).filter(key => availableGames.has(key));
    if (!tournament.id || !supportedGames.length || (game !== 'all' && !availableGames.has(game))) return [];
    const item = tournamentSummary(tournament);
    return [{ ...item, games: supportedGames,
      distanceKm: area.nearby && item.coordinates ? distanceKm(area.nearby.coordinates, item.coordinates) : undefined }];
  });
  return { items: result.items.flat(), nextPage: result.nextPage };
}

export async function readTournamentDetails(request, tournamentId) {
  const { tournament } = await request(tournamentQuery, { id: tournamentId });
  if (!tournament?.id) throw new Error('This start.gg tournament is unavailable.');
  return {
    ...tournamentSummary(tournament),
    description: text(tournament.rules).trim(),
    events: (tournament.events ?? []).filter(row => row?.id && gameForVideogame(row.videogame?.id))
      .map(row => eventSummary({ ...row, tournament })).sort((a, b) => a.at - b.at),
  };
}
export async function readUpcomingEvents(request, account, page = 1, game = defaultGame) {
  const { user } = await request(upcomingQuery(game), { slug: account.slug, user: account.id, page });
  const result = pageOf(user?.tournaments, page, tournament => tournament.events ?? []);
  return {
    items: result.items.flat().filter(row => visibleEvent(row, game) && row.userEntrant?.id && row.state !== 'COMPLETED').map(row => eventSummary(row, game)),
    nextPage: result.nextPage,
  };
}

export async function readPhaseSeeds(request, phaseId, page = 1) {
  const { phase } = await request(seedsQuery, { id: phaseId, page });
  const result = pageOf(phase?.seeds, page, row => ({
    id: id(row.id), seed: row.seedNum ?? null, groupSeed: row.groupSeedNum ?? null,
    pool: text(row.phaseGroup?.displayIdentifier), entrant: row.entrant ? entrant(row.entrant) : null,
  }));
  return { ...result, items: result.items.filter(row => row.entrant) };
}

export async function readEventDetails(request, eventId) {
  const { event } = await request(detailQuery, { id: eventId });
  if (!gameForVideogame(event?.videogame?.id)) throw new Error('This start.gg event is unavailable.');
  return {
    ...eventSummary(event),
    description: [event.rulesMarkdown, event.matchRulesMarkdown]
      .map(value => text(value).trim()).find(Boolean),
    phases: (event.phases ?? []).filter(Boolean).map(phase => ({
      id: id(phase.id), name: text(phase.name), type: text(phase.bracketType), pools: pageOf(phase.phaseGroups, 1, pool),
    })),
  };
}
export async function readPools(request, phaseId, page) {
  const { phase } = await request(poolsQuery, { id: phaseId, page });
  return pageOf(phase?.phaseGroups, page, pool);
}
export async function readAttendees(request, eventId, page = 1) {
  const { event } = await request(attendeesQuery, { id: eventId, page });
  if (!gameForVideogame(event?.videogame?.id)) throw new Error('This start.gg event is unavailable.');
  return pageOf(event.entrants, page, entrant);
}
export async function readSetDetails(request, setId) {
  const { set } = await request(setDetailsQuery, { id: setId });
  if (!gameForVideogame(set?.event?.videogame?.id)) throw new Error('This start.gg set is unavailable.');
  return {
    ...match(set), game: gameForVideogame(set.event.videogame.id), eventId: id(set.event.id), eventName: text(set.event.name),
    tournament: text(set.event.tournament?.name), score: text(set.displayScore), bestOf: set.bestOf ?? null,
    completedAt: set.completedAt ?? null, vod: text(set.vodUrl),
    games: (set.games ?? []).filter(Boolean).map((game, index) => ({
      id: id(game.id), order: game.orderNum ?? index + 1, winner: id(game.winnerId), stage: text(game.stage?.name),
      stocks: [game.entrant1Score ?? null, game.entrant2Score ?? null],
      picks: (game.selections ?? []).filter(selection => selection?.entrant?.id && selection.character?.name)
        .map(selection => ({ entrant: id(selection.entrant.id), name: selection.character.name })),
    })).sort((a, b) => a.order - b.order),
  };
}

export async function readMyEntry(request, eventId, userId) {
  const { event } = await request(myEntryQuery, { id: eventId, user: userId });
  const entry = event?.userEntrant;
  if (!gameForVideogame(event?.videogame?.id) || !entry?.id) return null;
  return {
    id: id(entry.id), seed: entry.initialSeedNum ?? null, placement: entry.standing?.placement ?? null,
    pools: (entry.seeds ?? []).flatMap(seed => seed?.phaseGroup?.id ? [
      { ...pool(seed.phaseGroup), phase: text(seed.phase?.name), seed: seed.seedNum ?? null },
    ] : []),
  };
}

export async function readMyRun(request, eventId, entrantId, cancelled = () => false) {
  const sets = new Map();
  let page = 1;
  while (page && !cancelled()) {
    const { event } = await request(myRunQuery, { id: eventId, entrant: entrantId, page });
    if (!gameForVideogame(event?.videogame?.id)) throw new Error('This start.gg event is unavailable.');
    const result = pageOf(event.sets, page, row => ({
      ...match(row), completedAt: row.completedAt ?? null, score: text(row.displayScore),
      pool: row.phaseGroup ? pool(row.phaseGroup) : null,
    }));
    for (const set of result.items) if (set.slots.some(slot => slot.entrant?.id === entrantId)) sets.set(set.id, set);
    page = result.nextPage;
  }
  const verified = [...sets.values()];
  return {
    played: verified.filter(set => set.state === 3 && set.winner && set.slots.filter(slot => slot.entrant).length >= 2)
      .sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0)),
    next: verified.filter(set => set.state !== 3 && set.slots.filter(slot => slot.entrant).length >= 2)
      .sort((a, b) => Number(b.state === 2) - Number(a.state === 2))[0] ?? null,
  };
}

export async function readEventResults(request, eventId, page = 1) {
  const { event } = await request(resultsQuery, { id: eventId, page });
  if (!gameForVideogame(event?.videogame?.id)) throw new Error('These start.gg results are unavailable.');
  const result = pageOf(event.standings, page, row =>
    row.entrant && row.placement > 0 ? { ...entrant(row.entrant), placement: row.placement } : null);
  return { ...result, items: result.items.filter(Boolean) };
}

export async function readResultCharacters(request, eventId, entrantIds, cancelled = () => false) {
  if (!entrantIds.length) return {};
  const ids = new Set(entrantIds);
  const picks = new Map();
  const seen = new Set();
  let page = 1;
  while (page && !cancelled()) {
    const { event } = await request(resultPicksQuery, { id: eventId, entrants: entrantIds, page });
    const result = pageOf(event?.sets, page, row => row.games ?? []);
    for (const game of result.items.flat()) {
      if (!game || seen.has(game.id)) continue;
      seen.add(game.id);
      for (const selection of game.selections ?? []) {
        const entrantId = id(selection?.entrant?.id);
        const character = selection?.character?.name;
        if (!ids.has(entrantId) || !character) continue;
        if (!picks.has(entrantId)) picks.set(entrantId, new Map());
        const games = picks.get(entrantId);
        games.set(character, (games.get(character) ?? 0) + 1);
      }
    }
    page = result.nextPage;
  }
  return Object.fromEntries([...picks].map(([entrantId, games]) =>
    [entrantId, [...games].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0]]));
}

export async function readLiveBracket(request, groupId, cancelled = () => false) {
  const matches = [];
  let page = 1;
  while (page && !cancelled()) {
    const { phaseGroup } = await request(liveQuery, { id: groupId, page });
    const result = pageOf(phaseGroup?.sets, page, liveSet);
    matches.push(...result.items.filter(match => match.state === 2));
    page = result.nextPage;
  }
  return matches;
}

export async function readBracket(request, groupId, page = 1, size = 12) {
  const { phaseGroup } = await request(bracketQuery, { id: groupId, page, size });
  if (!gameForVideogame(phaseGroup?.phase?.event?.videogame?.id)) throw new Error('This start.gg bracket is unavailable.');
  return pageOf(phaseGroup.sets, page, match);
}

export async function readCompleteBracket(request, groupId, progress = () => {}, cancelled = () => false) {
  let size = 12;
  for (;;) {
    const sets = new Map();
    let page = 1;
    try {
      while (page && !cancelled()) {
        const result = await readBracket(request, groupId, page, size);
        for (const set of result.items) sets.set(set.id, set);
        progress(sets.size);
        page = result.nextPage;
      }
      return [...sets.values()];
    } catch (error) {
      if (size <= 3 || !/complexity/i.test(error.message)) throw error;
      size = Math.floor(size / 2);
    }
  }
}

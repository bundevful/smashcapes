import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import { createApi } from '../server/http.mjs';
import { parseSlug, readEvent } from '../server/startgg.mjs';
import { openStore } from '../server/store.mjs';

const event = {
  id: 9, name: 'Ultimate Singles', slug: 'tournament/local/event/ultimate', startAt: 1760000000,
  state: 'COMPLETED', isOnline: false, videogame: { id: 1386 }, teamRosterSize: { maxPlayers: 1 },
  tournament: { name: 'Local', city: 'Santiago', countryCode: 'CL' },
};
const entrant = (id, tag, alias, name, slug) => ({
  id, name: alias, initialSeedNum: id, standing: { placement: id },
  participants: [{ gamerTag: alias, player: { id: 100 + id, gamerTag: tag }, user: { name, slug } }],
});
const slot = (id, value) => ({ entrant: id ? { id } : null, standing: { stats: { score: { value } } } });
const pick = (id, character, name) => ({ entrant: { id }, character: { id: character, name } });
const entrants = [
  entrant(1, 'Ámbar', 'Legacy.Tag', 'Ana Luz', 'user/abc123ef'),
  entrant(2, 'Niebla', 'Niebla', 'Dani Ruta', 'user/def342af'),
  entrant(3, 'NoShow', 'NoShow', 'Sin Juego', 'user/aaa111ab'),
];
const sets = [
  {
    id: 18, state: 3, winnerId: 1, slots: [slot(1, 2), slot(2, 1)], completedAt: event.startAt + 200,
    fullRoundText: 'Grand Final', games: [
      { id: 1000, winnerId: 1, selections: [pick(1, 10, 'Lucina'), pick(2, 20, 'Ryu')] },
      { id: 1001, winnerId: 2, selections: [pick(1, 10, 'Lucina'), pick(2, 20, 'Ryu')] },
      { id: 1002, winnerId: 1, selections: [pick(1, 11, 'Corrin')] },
    ],
  },
  {
    id: 17, state: 3, winnerId: 2, slots: [slot(2, 2), slot(1, 0)], completedAt: event.startAt + 100, games: [],
  },
  { id: 16, state: 3, winnerId: 1, slots: [slot(1, 0), slot(3, -1)] },
  { id: 15, state: 3, winnerId: 1, slots: [slot(1, null), slot(null, null)] },
  { id: 14, state: 2, winnerId: 1, slots: [slot(1, 2), slot(2, 0)] },
];

const mockedRequest = (query, { page }) => {
  if (query.includes('SmashcapesEntrants')) {
    return { event: { entrants: { nodes: entrants, pageInfo: { totalPages: 1 } } } };
  }
  assert.match(query, /selections\s*\{\s*entrant\s*\{\s*id/);
  return { event: { sets: { nodes: page === 1 ? sets.slice(0, 2) : sets.slice(2), pageInfo: { totalPages: 2 } } } };
};

test('indexes completed Ultimate singles players and derives statistics from recorded results', async () => {
  const store = openStore(':memory:');
  try {
    const data = await readEvent(mockedRequest, event);
    store.saveEvent(data);
    store.saveEvent(data);
    assert.deepEqual(store.search('ambar').players.map(player => player.id), ['101']);
    assert.equal(store.search('Legacy.Tag').players[0].id, '101');
    assert.equal(store.search('Ana Lu').players[0].id, '101');
    assert.equal(store.search('https://www.start.gg/user/abc123ef?ref=app').players[0].id, '101');
    assert.equal(store.search('NoShow').players.length, 0);
    assert.equal(store.search('(*"').players.length, 0);
    assert.equal(store.profile('103'), null);
    const profile = store.profile('101');
    assert.equal(profile.eventCount, 1);
    assert.deepEqual([profile.wins, profile.losses], [1, 1]);
    assert.deepEqual([profile.gameWins, profile.gameLosses], [2, 3]);
    assert.equal(profile.setsWithPicks, 1);
    assert.equal(profile.gamesWithBothPicks, 2);
    assert.deepEqual(profile.characters.map(({ name, picks }) => [name, picks]), [['Lucina', 2], ['Corrin', 1]]);
    assert.deepEqual(profile.matchups.map(({ character, name, wins, losses }) => [character, name, wins, losses]),
      [['Lucina', 'Ryu', 1, 1]]);
    assert.deepEqual(profile.rivals.map(({ id, wins, losses }) => [id, wins, losses]), [['102', 1, 1]]);
    assert.equal(profile.events[0].placement, 1);
    assert.deepEqual(profile.events[0].upsets.map(({ id, won, playerSeed, opponentSeed }) => [id, won, playerSeed, opponentSeed]),
      [['17', false, 1, 2]]);
    assert.deepEqual(store.profile('102').events[0].upsets.map(set => [set.id, set.won]), [['17', true]]);
    assert.equal(store.profile('101', 'all', 'online').wins, 0);

    store.saveEvent({ ...data, entrants: [], sets: [] });
    assert.equal(store.search('ambar').players.length, 0);
    assert.equal(store.profile('101'), null);
  } finally {
    store.close();
  }
});

test('rejects other games, team events, and unfinished events before requesting results', async () => {
  const unexpected = () => { throw new Error('Unexpected request'); };
  assert.equal(await readEvent(unexpected, { ...event, videogame: { id: 1 } }), null);
  assert.equal(await readEvent(unexpected, { ...event, state: 'ACTIVE' }), null);
  assert.equal(await readEvent(unexpected, { ...event, teamRosterSize: { maxPlayers: 2 } }), null);
  assert.equal(parseSlug('https://www.start.gg/tournament/local/event/ultimate/brackets/42?x=y'), event.slug);
  assert.equal(parseSlug('https://www.start.gg/tournament/local/details'), 'local');
});

test('serves the player directory and profiles through the read-only API', async () => {
  const store = openStore(':memory:');
  store.saveEvent(await readEvent(mockedRequest, event));
  const server = createApi(store).listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    const url = `http://127.0.0.1:${server.address().port}/api/players`;
    const result = await fetch(`${url}?q=nie`).then(response => response.json());
    assert.equal(result.players[0].tag, 'Niebla');
    const profile = await fetch(`${url}/102`).then(response => response.json());
    assert.equal(profile.player.tag, 'Niebla');
    assert.equal((await fetch(`${url}/404`)).status, 404);
    assert.equal((await fetch(url, { method: 'POST' })).status, 405);
  } finally {
    if (server.listening) await new Promise(resolve => server.close(resolve));
    store.close();
  }
});

test('device search indexes only verified players and uses public profile links without arbitrary URLs', async () => {
  const { buildDirectory, deviceProfile, mergeEvents, searchDirectory } = await import('../shared/device-index.mjs');
  const { playerLookup } = await import('../shared/player-history.mjs');
  const imported = await readEvent(mockedRequest, event);
  const events = mergeEvents([imported], [imported]);
  const index = buildDirectory(events);
  assert.equal(searchDirectory(index, 'legacy.tag', events.length).players[0].id, '101');
  assert.equal(searchDirectory(index, 'https://start.gg/user/abc123ef', events.length).players[0].id, '101');
  assert.equal(searchDirectory(index, 'NoShow', events.length).players.length, 0);
  assert.equal(playerLookup('https://example.com/user/abc123ef'), null);
  assert.deepEqual(playerLookup('https://www.start.gg/user/abc123ef?ref=app'), { slug: 'user/abc123ef' });
  const profile = deviceProfile(events, index, '101', 'all', 'offline');
  assert.deepEqual([profile.wins, profile.losses, profile.characters[0].name], [1, 1, 'Lucina']);
  assert.equal(deviceProfile(events, index, '101', 'all', 'online').wins, 0);
  assert.deepEqual(profile.events[0].upsets.map(({ id, won, playerSeed, opponentSeed }) => [id, won, playerSeed, opponentSeed]),
    [['17', false, 1, 2]]);
  assert.deepEqual(deviceProfile(events, index, '102', 'all', 'offline').events[0].upsets.map(set => [set.id, set.won]),
    [['17', true]]);
  assert.equal(deviceProfile(events, index, '103', 'all', 'all'), null);
});

test('exact player lookup validates actual Ultimate singles sets across pages', async () => {
  const { readPlayerHistory } = await import('../shared/player-history.mjs');
  const slots = sets[0].slots.map((row, index) => ({ ...row, entrant: entrants[index] }));
  const base = { ...sets[0], slots, event };
  const tried = [];
  const request = async (query, vars) => {
    if (query.includes('SmashcapesIdentity')) {
      assert.equal(vars.slug, 'user/abc123ef');
      return { user: { player: { id: 101 } } };
    }
    tried.push(vars.page);
    const data = [
      { ...base, event: { ...event, videogame: { id: 1 } } },
      { ...base, event: { ...event, teamRosterSize: { maxPlayers: 2 } } },
      base,
    ];
    return { player: {
      id: 101, gamerTag: 'Ámbar', user: { slug: 'user/abc123ef' },
      sets: { pageInfo: { totalPages: 3 }, nodes: [data[vars.page - 1]] },
    } };
  };
  const result = await readPlayerHistory(request, { slug: 'user/abc123ef' });
  assert.deepEqual(tried, [1, 2, 3]);
  assert.equal(result.player.id, '101');
  assert.equal(result.nextPage, null);
  assert.deepEqual(result.events.map(row => row.id), ['9']);
  assert.deepEqual(result.events[0].sets.map(row => row.id), ['18']);
});

test('counts reported picks from completed sets while an Ultimate event is still running', async () => {
  const { readPlayerHistory } = await import('../shared/player-history.mjs');
  const { buildDirectory, deviceProfile } = await import('../shared/device-index.mjs');
  const { describeLocation } = await import('../shared/profile-location.mjs');
  const slots = sets[0].slots.map((row, index) => ({ ...row, entrant: entrants[index] }));
  const request = async () => ({ player: {
    id: 101, gamerTag: 'Ámbar', user: { id: 90, slug: 'user/abc123ef', images: [
      { type: 'banner', url: 'https://example.test/banner.png' },
      { type: 'profile', url: 'https://example.test/avatar.png' },
    ], location: { city: 'Santiago', state: '', country: 'Chile' } },
    sets: { pageInfo: { totalPages: 1 }, nodes: [
      { ...sets[0], slots, event: { ...event, state: 'ACTIVE' } },
      { ...sets[0], id: 19, state: 2, slots, event: { ...event, state: 'ACTIVE' } },
    ] },
  } });
  const { events, player } = await readPlayerHistory(request, { id: '101' });
  const profile = deviceProfile(events, buildDirectory(events), player.id, 'all', 'all');
  assert.equal(profile.wins, 1);
  assert.equal(profile.pickGames, 3);
  assert.equal(player.banner, 'https://example.test/banner.png');
  assert.equal(player.avatar, 'https://example.test/avatar.png');
  assert.equal(profile.events[0].placement, null);
  assert.equal(player.accountId, '90');
  assert.deepEqual(describeLocation(player.location), { label: 'Santiago, Chile', flag: '🇨🇱' });
});

test('groups and orders upsets using valid seeds from each event', async () => {
  const { summarize } = await import('../shared/stats.mjs');
  const sets = [
    ['a', 'local', 'me', 10, 9],
    ['b', 'local', 'me', 10, 2],
    ['c', 'local', 'them', 10, 20],
    ['d', 'local', 'me', 10, 10],
    ['e', 'local', 'me', 10, null],
    ['f', 'other', 'them', 1, 0],
  ].map(([id, event_id, winner, my_seed, opponent_seed], index) => ({
    id, event_id, winner, my_seed, opponent_seed, my_id: 'me', at: 1760000000 - index, games: '[]',
  }));
  const { events } = summarize([{ id: 'local' }, { id: 'other' }], sets);
  assert.deepEqual(events.map(event => event.upsets.map(set => set.id)), [['c', 'b', 'a'], []]);
});

test('the same start.gg player has separate Melee and Ultimate singles history', async () => {
  const { readPlayerHistory } = await import('../shared/player-history.mjs');
  const melee = { ...event, id: 10, name: 'Melee Singles', videogame: { id: 1 } };
  const doubles = { ...melee, id: 11, name: 'Melee Doubles' };
  const slots = [0, 1].map(i => ({ ...sets[0].slots[i], entrant: entrants[i] }));
  const request = async () => ({ player: {
    id: '101', gamerTag: 'Ámbar', sets: { pageInfo: { totalPages: 1 }, nodes: [
      { ...sets[0], slots, event },
      { ...sets[0], id: 20, slots, event: melee, games: [{ id: 9000, winnerId: 1, selections: [pick(1, 30, 'Fox')] }] },
      { ...sets[0], id: 21, slots, event: doubles },
    ] },
  } });
  const ultimateHistory = await readPlayerHistory(request, { id: '101' });
  const meleeHistory = await readPlayerHistory(request, { id: '101' }, 1, 'melee');
  assert.deepEqual(ultimateHistory.events.map(row => row.id), ['9']);
  assert.deepEqual(meleeHistory.events.map(row => row.id), ['10']);
  assert.equal(meleeHistory.events[0].sets[0].games[0].a.name, 'Fox');
});

test('loads a player identity when there are no completed sets for the selected game', async () => {
  const { readPlayerHistory } = await import('../shared/player-history.mjs');
  const player = {
    id: '101', gamerTag: 'Ámbar',
    user: { id: '401', slug: 'user/abc123ef', name: 'Ana Luz', bio: '  Local tournament player.  ' },
  };
  const request = async query => {
    if (query.includes('SmashcapesHistory')) {
      assert.match(query, /user\s*\{[^}]*\bbio\b/);
      return { player: { ...player, sets: null } };
    }
    assert.match(query, /recentStandings\(videogameId: 53945, limit: 20\b/);
    return { player: { recentStandings: [] } };
  };
  const result = await readPlayerHistory(request, { id: '101' }, 1, 'roa2');
  assert.equal(result.player.tag, 'Ámbar');
  assert.equal(result.player.accountId, '401');
  assert.equal(result.player.bio, 'Local tournament player.');
  assert.deepEqual(result.events, []);
  assert.equal(result.nextPage, null);
  await assert.rejects(readPlayerHistory(async () => ({ player }), { id: '101' }, 1, 'roa2'), /incomplete set history/);
});

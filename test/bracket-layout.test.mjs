import assert from 'node:assert/strict';
import test from 'node:test';
import { readCompleteBracket, readUpcomingEvents } from '../shared/account-data.mjs';
import { bracketMetrics, layoutBracket, publishedBracketMatches } from '../shared/bracket-layout.mjs';

const slot = (source = '', sourcePlace = 1) => ({
  source, sourceType: source ? 'set' : '', sourcePlace,
});
const match = (id, round, slots = [slot(), slot()]) => ({ id, identifier: id, label: `Round ${round}`, round, slots });

test('aligns winners and losers columns and connects paths that advance a column', () => {
  const matches = [
    match('G', 3, [slot('W'), slot('L2')]),
    match('W', 2, [slot('A'), slot('B')]),
    match('A', 1),
    match('B', 1),
    match('L1', -1, [slot('A', 2), slot('B', 2)]),
    match('L2', -2, [slot('L1'), slot('W', 2)]),
  ];
  const board = layoutBracket(matches);
  assert.equal(board.cards.length, 6);
  assert.equal(board.connections.length, 5);
  assert.ok(board.connections.every(line => line.x2 > line.x1));
  const position = id => board.cards.find(row => row.match.id === id);
  assert.equal(position('A').x, position('L1').x);
  assert.equal(position('B').y - position('A').y, position('A').height + bracketMetrics.gap);
  assert.ok(position('G').x > position('L2').x);
  assert.equal(position('L1').match.slots[0].sourcePlace, 2);
  assert.deepEqual(board.bands.map(band => band.lane), ['winners', 'losers']);
  assert.equal(layoutBracket(matches, 'losers').cards.length, 2);
});

test('automatically follows every bracket page and retains slot seeds', async () => {
  const calls = [];
  const request = async (_query, { page }) => {
    calls.push(page);
    return { phaseGroup: {
      phase: { event: { videogame: { id: 1386 } } },
      sets: { pageInfo: { totalPages: 3 }, nodes: [{ id: page, slots: [{ seed: { seedNum: 6, groupSeedNum: 2 } }] }] },
    } };
  };
  const matches = await readCompleteBracket(request, '17');
  assert.deepEqual(calls, [1, 2, 3]);
  assert.deepEqual(matches.map(row => row.id), ['1', '2', '3']);
  assert.equal(matches[0].slots[0].seed, 6);
  assert.equal(matches[0].slots[0].groupSeed, 2);
});

test('upcoming events require a verified entry, with thumbnail fallback', async () => {
  const upcoming = await readUpcomingEvents(async () => ({
    user: { tournaments: { pageInfo: { totalPages: 1 }, nodes: [{ events: [
      { id: 1, state: 'CREATED', userEntrant: { id: '7' }, tournament: { images: [{ url: 'https://example.test/event.png', type: 'profile' }] } },
      { id: 2, state: 'CREATED' },
      { id: 3, state: 'COMPLETED', userEntrant: { id: '8' } },
    ] }] } },
  }), { id: '10', slug: 'user/example' });
  assert.deepEqual(upcoming.items.map(event => event.id), ['1']);
  assert.equal(upcoming.items[0].thumbnail, 'https://example.test/event.png');
});

test('omits empty sets and keeps future sets that connect to a published entrant', () => {
  const matches = [
    match('empty', 1),
    match('orphan', 2, [slot('empty'), slot('missing')]),
    match('first', 1, [{ ...slot(), entrant: { name: 'Entrant' } }, slot()]),
    match('later', 2, [slot('first'), slot('orphan')]),
    match('final', 3, [slot('later'), slot()]),
  ];
  assert.deepEqual(publishedBracketMatches(matches).map(row => row.id), ['first', 'later', 'final']);
});

test('collapses automatic advances and carries the real prerequisite through consecutive byes', () => {
  const seeded = (id, seed) => ({ ...slot(), entrant: { id, name: id }, seed });
  const bye = { ...slot(), sourceType: 'bye' };
  const source = match('A', 1, [seeded('P1', 1), seeded('P2', 8)]);
  const matches = [
    source,
    { ...match('CA', -1, [slot('A', 2), bye]), state: 3 },
    { ...match('CP', -2, [bye, slot('CA')]), state: 3 },
    { ...match('VT', 1, [seeded('P3', 3), slot()]), state: 3, winner: 'P3' },
    match('D', 2, [slot('VT'), slot('A')]),
    match('AF', -3, [slot('CP'), seeded('P4', 4)]),
    { ...match('DQ', 1, [{ ...seeded('P5', 5), score: 0 }, { ...seeded('P6', 6), score: -1 }]), state: 3, winner: 'P5' },
  ];

  const visible = publishedBracketMatches(matches);
  assert.deepEqual(visible.map(row => row.id), ['A', 'D', 'AF', 'DQ']);
  assert.equal(visible[1].slots[0].entrant.id, 'P3');
  assert.equal(visible[1].slots[0].source, '');
  assert.deepEqual(visible[2].slots[0], {
    ...slot('A', 2), entrant: undefined, seed: undefined, groupSeed: undefined, placeholder: undefined, bye: false,
  });
  assert.ok(layoutBracket(visible).connections.some(line => line.id === 'D:1'));
});

test('keeps vertical space for directly seeded matches in the next round', () => {
  const matches = [
    match('A', 1), match('B', 1), match('C', 1),
    match('D', 2, [slot(), slot('A')]), match('E', 2),
    match('F', 2, [slot(), slot('B')]), match('G', 2, [slot(), slot('C')]),
    match('H', 3, [slot('D'), slot('E')]), match('I', 3, [slot('F'), slot('G')]),
    match('J', 4, [slot('H'), slot('I')]),
  ];
  const board = layoutBracket(matches);
  const y = id => board.cards.find(row => row.match.id === id).y;
  assert.deepEqual(['A', 'B', 'C'].map(y), ['D', 'F', 'G'].map(y));
  assert.ok(y('D') < y('E') && y('E') < y('F'));
  assert.ok(y('B') - y('A') > y('C') - y('B'));
});

test('loads a combined event schedule with game IDs and filters Melee doubles', async () => {
  const { readMyEvents, readEventDetails, readSetDetails } = await import('../shared/account-data.mjs');
  const ultimate = { id: 9, name: 'Ultimate Singles', videogame: { id: 1386 } };
  const melee = { id: 10, name: 'Melee Singles', videogame: { id: 1 }, phases: [] };
  const rivals = { ...melee, id: 13, name: 'Rivals II Singles', videogame: { id: 53945 } };
  const projectPlus = { ...melee, id: 14, name: 'Project+ Singles', videogame: { id: 33602 } };
  const doubles = { ...melee, id: 11, name: 'Melee Doubles', teamRosterSize: { maxPlayers: 2 } };
  const unsupported = { id: 12, name: 'Another game', videogame: { id: 3 } };
  const accountEvents = async query => {
    assert.match(query, /videogameId: \[1386, 1, 33602, 53945\]/);
    return { user: { events: { nodes: [ultimate, melee, rivals, projectPlus, doubles, unsupported], pageInfo: { totalPages: 1 } } } };
  };
  assert.deepEqual((await readMyEvents(accountEvents, 'user/sample', 1, 'all')).items.map(item => [item.id, item.game]),
    [['9', 'ssbu'], ['10', 'melee'], ['13', 'roa2'], ['14', 'pplus']]);
  const details = await readEventDetails(async query => {
    assert.match(query, /rulesMarkdown matchRulesMarkdown/);
    return { event: { ...melee, rulesMarkdown: '  Bring a controller.  ' } };
  }, '10');
  assert.equal(details.game, 'melee');
  assert.equal(details.description, 'Bring a controller.');
  const fallback = await readEventDetails(async () => ({ event: { ...melee, matchRulesMarkdown: 'Match rules.' } }), '10');
  assert.equal(fallback.description, 'Match rules.');
  assert.equal((await readSetDetails(async () => ({ set: { id: 22, event: melee } }), '22')).game, 'melee');
  await assert.rejects(readEventDetails(async () => ({ event: unsupported }), '12'), /unavailable/);
});

test('discovers each nearby tournament once and keeps all its qualifying games', async () => {
  const { discoverTournaments } = await import('../shared/account-data.mjs');
  const upcoming = { id: 13, name: 'Melee Singles', videogame: { id: 1 }, state: 'CREATED' };
  const page = await discoverTournaments(async (query, variables) => {
    assert.match(query, /upcoming: true, publiclySearchable: true, videogameIds: \[1\]/);
    assert.deepEqual(variables, { page: 2, coordinates: '-33.45,-70.67', radius: '100km' });
    return { tournaments: { pageInfo: { totalPages: 3 }, nodes: [{ id: 100, name: 'Local tournament', city: 'Santiago',
      isRegistrationOpen: true, lat: -33.45, lng: -70.67, events: [upcoming,
        { ...upcoming, id: 14, isOnline: true, videogame: { id: 53945 } },
        { ...upcoming, id: 15, state: 'COMPLETED' }, { ...upcoming, id: 16, videogame: { id: 1386 } },
        { ...upcoming, id: 17, name: 'Melee Side Event' }] }] } };
  }, 2, 'melee', { nearby: { coordinates: [-33.45, -70.67], radius: 100 } });
  assert.equal(page.nextPage, 3);
  assert.equal(page.items.length, 1);
  assert.equal(page.items[0].name, 'Local tournament');
  assert.deepEqual(page.items[0].games, ['ssbu', 'melee']);
  assert.equal(page.items[0].distanceKm, 0);
  assert.equal(page.items[0].registrationOpen, true);
});

test('loads tournament rules and all supported child events including side brackets', async () => {
  const { readTournamentDetails } = await import('../shared/account-data.mjs');
  const tournament = await readTournamentDetails(async (query, variables) => {
    assert.match(query, /tournament\(id: \$id\)/);
    assert.equal(variables.id, '100');
    return { tournament: { id: 100, name: 'Local tournament', rules: '  Tournament description.  ', events: [
      { id: 1, name: 'Melee Singles', videogame: { id: 1 } },
      { id: 2, name: 'Resurrection!', videogame: { id: 1386 } },
      { id: 3, name: 'Ultimate Singles', videogame: { id: 1386 } },
      { id: 4, name: 'Rivals II Doubles', videogame: { id: 53945 }, teamRosterSize: { maxPlayers: 2 } },
    ] } };
  }, '100');
  assert.equal(tournament.description, 'Tournament description.');
  assert.deepEqual(tournament.events.map(event => [event.tournamentId, event.game, event.name]), [
    ['100', 'melee', 'Melee Singles'], ['100', 'ssbu', 'Resurrection!'], ['100', 'ssbu', 'Ultimate Singles'],
    ['100', 'roa2', 'Rivals II Doubles'],
  ]);
});

test('attendees and results carry separate team prefixes and tournament tags', async () => {
  const { readAttendees, readEventResults } = await import('../shared/account-data.mjs');
  const players = [
    { gamerTag: 'LocalTag', prefix: 'Local', player: { id: 1, gamerTag: 'CurrentTag', prefix: 'Current' } },
    { gamerTag: 'FreeAgent', prefix: '', player: { id: 2, prefix: 'JoinedLater' } },
    { gamerTag: 'Fallback', player: { id: 3, prefix: 'Current' } },
  ];
  const entry = { id: 17, name: 'Doubles Team', participants: players };
  const attendees = await readAttendees(async query => {
    assert.match(query, /participants\s*\{\s*gamerTag prefix player/);
    return { event: { videogame: { id: 1386 }, entrants: { nodes: [entry] } } };
  }, '1');
  const results = await readEventResults(async () => ({ event: { videogame: { id: 1386 },
    standings: { nodes: [{ placement: 1, entrant: entry }] } } }), '1');
  const names = ({ items: [item] }) => item.players.map(({ tag, prefix }) => [tag, prefix]);
  assert.deepEqual(names(attendees), [['LocalTag', 'Local'], ['FreeAgent', ''], ['Fallback', 'Current']]);
  assert.deepEqual(names(results), names(attendees));
});

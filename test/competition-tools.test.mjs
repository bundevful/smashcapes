import assert from 'node:assert/strict';
import test from 'node:test';
import { readMyEntry, readMyRun, readSetDetails } from '../shared/account-data.mjs';
import { summarize } from '../shared/stats.mjs';

const playerSlot = (id, score) => ({ entrant: { id, name: `Entrant ${id}` }, standing: { stats: { score: { value: score } } } });
const event = { id: 24, name: 'Ultimate Singles', videogame: { id: 1386 } };

test('set details retain published game order, stages, stocks, character picks, and VODs', async () => {
  const set = {
    id: 7, event, state: 3, winnerId: 1, bestOf: 3, vodUrl: 'https://www.youtube.com/watch?v=123',
    slots: [playerSlot(1, 2), playerSlot(2, 0)],
    games: [
      { id: 9, orderNum: 2, winnerId: 1, entrant1Score: 1, entrant2Score: 0, stage: { name: 'Battlefield' },
        selections: [{ entrant: { id: 1 }, character: { name: 'Mario' } }] },
      { id: 8, orderNum: 1, winnerId: 1 },
    ],
  };
  const result = await readSetDetails(async () => ({ set }), '7');
  assert.equal(result.eventId, '24');
  assert.equal(result.winner, '1');
  assert.equal(result.vod, set.vodUrl);
  assert.deepEqual(result.games.map(game => game.id), ['8', '9']);
  assert.deepEqual(result.games[1].stocks, [1, 0]);
  assert.equal(result.games[1].stage, 'Battlefield');
  assert.deepEqual(result.games[1].picks, [{ entrant: '1', name: 'Mario' }]);
});

test('my run requires a verified entry and only offers upcoming sets with a known opponent', async () => {
  const entry = await readMyEntry(async () => ({ event: { ...event, userEntrant: {
    id: 1, initialSeedNum: 14, seeds: [{ seedNum: 14, phaseGroup: { id: 3, displayIdentifier: 'A1' }, phase: { name: 'Pools' } }],
  } } }), '24', '5');
  assert.deepEqual(entry, { id: '1', seed: 14, placement: null, pools: [{ id: '3', identifier: 'A1', phase: 'Pools', seed: 14 }] });
  assert.equal(await readMyEntry(async () => ({ event }), '24', '6'), null);
  const sets = [
    { id: 1, state: 1, slots: [playerSlot(1), {}] },
    { id: 2, state: 1, slots: [playerSlot(1), playerSlot(5)] },
    { id: 3, state: 2, slots: [playerSlot(1), playerSlot(4)], station: { number: 3 } },
    { id: 4, state: 3, winnerId: 1, slots: [playerSlot(1, 2), playerSlot(2, 0)] },
    { id: 5, state: 3, winnerId: 2, slots: [playerSlot(2), playerSlot(4)] },
  ];
  const run = await readMyRun(async (_, { page }) => ({ event: { ...event, sets: {
    pageInfo: { totalPages: 2 }, nodes: page === 1 ? sets.slice(0, 2) : sets.slice(2),
  } } }), '24', '1');
  assert.equal(run.next.id, '3');
  assert.equal(run.next.station, '3');
  assert.deepEqual(run.played.map(set => set.id), ['4']);
});

test('scouting retains one-set opponents and counts recent picks independently of monthly usage', () => {
  const february = Date.parse('2026-02-05') / 1000;
  const january = Date.parse('2026-01-05') / 1000;
  const matches = Array.from({ length: 11 }, (_, index) => ({
    id: String(index), opponent: String(index + 20), opponent_tag: `Player ${index}`,
    winner: '1', my_id: '1', is_a: true, event_id: '24', at: index < 10 ? february : january,
    games: JSON.stringify([{ winner: '1', a: index < 10 ? { id: 1, name: 'Mario' } : { id: 2, name: 'Fox' } }]),
  }));
  const profile = summarize([], matches);
  assert.equal(profile.rivals.length, 0);
  assert.equal(profile.opponents.length, 11);
  assert.deepEqual(profile.recentCharacters, [{ name: 'Mario', picks: 10 }]);
  assert.deepEqual(profile.characterMonths.map(row => row.picks[0].name), ['Mario', 'Fox']);
});

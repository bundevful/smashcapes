import assert from 'node:assert/strict';
import test from 'node:test';
import { characterRoles } from '../shared/character-roles.mjs';
import { profileLinks } from '../shared/profile-links.mjs';
import { readLiveBracket, readResultCharacters } from '../shared/account-data.mjs';

test('only labels the runner-up as a secondary when its exact share meets the threshold', () => {
  const main = { name: 'Lucina', picks: 82 };
  const secondary = { name: 'Corrin', picks: 9 };
  const characters = [main, secondary, { name: 'Ryu', picks: 9 }];
  assert.deepEqual(characterRoles(characters, 100), { main, secondary: undefined, pocket: secondary });
  assert.deepEqual(characterRoles(characters, 90), { main, secondary, pocket: characters[2] });
  assert.deepEqual(characterRoles(characters, 100, 5), { main, secondary, pocket: characters[2] });
  assert.deepEqual(characterRoles([], 0), { main: undefined, secondary: undefined, pocket: undefined });
  assert.deepEqual(characterRoles(characters, 100, 10, 1, 10).pocket, undefined);
  assert.deepEqual(characterRoles(characters, 100, 10, 1, 9).pocket, secondary);
  assert.deepEqual(characterRoles(characters, 100, 5, 101).pocket, undefined);
  const ranked = [{ picks: 70 }, { picks: 15 }, { picks: 10 }, { picks: 5 }];
  assert.equal(characterRoles(ranked, 100).pocket, ranked[2]);
});

test('only builds safe destinations for linked accounts and retains public handles without links', () => {
  const links = profileLinks([
    { type: 'TWITCH', externalUsername: 'fighter', url: 'https://twitch.tv.example.com/fighter' },
    { type: 'DISCORD', externalUsername: 'fighter', url: 'javascript:alert(1)' },
    { type: 'STEAM', url: 'https://steamcommunity.com/id/fighter' },
    { type: 'RIOT', url: 'https://riotgames.com@unrelated.example/fighter' },
    { type: 'constructor', url: 'https://example.com' },
  ]);
  assert.deepEqual(links.map(({ icon, handle, url }) => [icon, handle, url]), [
    ['twitch', 'fighter', 'https://www.twitch.tv/fighter'],
    ['discord', 'fighter', ''],
    ['steam', '', 'https://steamcommunity.com/id/fighter'],
  ]);
});

test('shows timing and stations only for active sets returned by start.gg', async () => {
  const result = await readLiveBracket(async () => ({ phaseGroup: { sets: { nodes: [
    { id: 1, state: 2, startedAt: 1760000000, station: { number: 3 } },
    { id: 2, state: 3, startedAt: 1760000000, station: { number: 5 } },
  ] } } }), '7');
  assert.deepEqual(result, [{ id: '1', state: 2, startedAt: 1760000000, station: '3' }]);
});

test('uses event picks for results and counts a game once across pages', async () => {
  const games = [
    { id: 1, selections: [{ entrant: { id: 7 }, character: { name: 'Random' } }] },
    { id: 2, selections: [{ entrant: { id: 7 }, character: { name: 'Olimar' } }] },
    { id: 3, selections: [{ entrant: { id: 7 }, character: { name: 'Random' } }] },
  ];
  const result = await readResultCharacters(async (_, { page }) => ({ event: { sets: {
    nodes: [{ games: page === 1 ? games : [games[1], games[1], games[1]] }], pageInfo: { totalPages: 2 },
  } } }), '2', ['7', '9']);
  assert.deepEqual(result, { 7: 'Random' });
});

test('distinguishes missing game history, partial history, and filters that exclude played sets', async () => {
  const { emptyHistoryLabel, hasPlayedSets } = await import('../mobile/profile-filters.ts');
  assert.equal(hasPlayedSets(null), false);
  assert.equal(hasPlayedSets({ wins: 0, losses: 0 }), false);
  assert.equal(hasPlayedSets({ wins: 0, losses: 1 }), true);
  assert.equal(emptyHistoryLabel('roa2', false, false), 'No completed Rivals II singles sets found');
  assert.equal(emptyHistoryLabel('melee', false, true), 'No Melee singles sets in the loaded history');
  assert.equal(emptyHistoryLabel('ssbu', true, false), 'No sets match these filters');
});

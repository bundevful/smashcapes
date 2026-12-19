import assert from 'node:assert/strict';
import test from 'node:test';
import { catalogUrl, fetchFighterCatalog, fetchLibraryIndex, libraryPublicationUrl, placementFor,
  readLibraryPublication } from '../mobile/fighter-catalog.ts';

const author = {
  schemaVersion: 1,
  game: 'ssbu',
  title: 'Example',
  author: 'Example author',
  publishedAt: '2026-12-17',
  sourceUrl: 'https://example.com/@author/source',
};
const tierList = {
  ...author, type: 'tier-list', id: 'example-tiers', orderedWithinTiers: true,
  tiers: [{ label: 'S-', entries: ['aegis', 'peach_daisy'] }, { label: 'A', entries: ['mario'] }],
};
const papers = {
  'tier_lists/tiers.json': tierList,
  'matchup_charts/chart.json': {
    ...author, type: 'matchup-chart', id: 'example-chart', fighterId: 'sora',
    ratings: [{ label: '+1', opponentIds: ['peach_daisy'] }, { label: 'Even', opponentIds: ['mario'] }],
  },
  'fighters/sora.json': {
    schemaVersion: 1, game: 'ssbu', type: 'fighter-profile', fighterId: 'sora',
    players: [{ tag: 'Example player', playerId: '123' }],
    results: [{ label: 'Example event', eventId: '456' }],
  },
};
const read = index => async url => url === catalogUrl ? { schemaVersion: 1, ...index } : papers[new URL(url).pathname.slice(1)];

test('loads tier lists when the catalog has no matchup charts or fighter profiles', async () => {
  const catalog = await fetchFighterCatalog(read({ tierLists: ['tier_lists/tiers.json'], matchupCharts: [] }));
  assert.equal(catalog.tierLists[0].tiers[0].label, 'S-');
  assert.equal(catalog.tierLists[0].orderedWithinTiers, true);
  assert.deepEqual(catalog.matchupCharts, []);
  assert.deepEqual(catalog.fighterProfiles, []);
});

test('reads optional description and caption from a tier list document', () => {
  assert.equal(readLibraryPublication(tierList, tierList).description, undefined);
  const content = readLibraryPublication({ ...tierList, description: '  About the rankings\nSecond paragraph.  ',
    caption: 'Reflects the July patch.' }, tierList);
  assert.equal(content.description, 'About the rankings\nSecond paragraph.');
  assert.equal(content.caption, 'Reflects the July patch.');
  assert.throws(() => readLibraryPublication({ ...tierList, caption: 'x'.repeat(601) }, tierList), /Invalid catalog text/);
});

test('resolves explicitly grouped placements and preserves individual placements', () => {
  const membersOf = id => ({ aegis: ['pyra', 'mythra'], peach_daisy: ['peach', 'daisy'] })[id] ?? [id];
  assert.deepEqual(placementFor(tierList, 'daisy', membersOf), { id: 'peach_daisy', label: 'S-' });
  assert.deepEqual(placementFor(tierList, 'mythra', membersOf), { id: 'aegis', label: 'S-' });
  assert.deepEqual(placementFor(tierList, 'mario', membersOf), { id: 'mario', label: 'A' });
  assert.equal(placementFor(tierList, 'wolf', membersOf), undefined);
});

test('loads published matchup charts and optional fighter references', async () => {
  const catalog = await fetchFighterCatalog(read({
    matchupCharts: ['matchup_charts/chart.json'], fighterProfiles: ['fighters/sora.json'],
  }));
  assert.equal(catalog.matchupCharts[0].fighterId, 'sora');
  assert.deepEqual(catalog.matchupCharts[0].ratings.map(row => row.label), ['+1', 'Even']);
  assert.equal(catalog.fighterProfiles[0].players[0].playerId, '123');
  assert.equal(catalog.fighterProfiles[0].results[0].eventId, '456');
});

test('only requests JSON documents from allowlisted catalog folders on the data host', async () => {
  for (const path of ['https://example.com/tiers.json', 'tier_lists/../tiers.json', 'tier_lists/tiers.json?x=1']) {
    const visited = [];
    await assert.rejects(fetchFighterCatalog(async url => {
      visited.push(url);
      return { schemaVersion: 1, tierLists: [path] };
    }), /Invalid fighter catalog path/);
    assert.deepEqual(visited, [catalogUrl]);
  }
});

test('allows an at-sign in a source path and rejects credentials in the host', async () => {
  const paths = { schemaVersion: 1, tierLists: ['tier_lists/tiers.json'] };
  const catalog = await fetchFighterCatalog(read(paths));
  assert.equal(catalog.tierLists[0].sourceUrl, author.sourceUrl);
  await assert.rejects(fetchFighterCatalog(async url => url === catalogUrl ? paths : {
    ...tierList, sourceUrl: 'https://example.com@other.example/source',
  }), /Invalid catalog link/);
});

test('reads a lightweight library index without downloading publications', async () => {
  const guide = {
    ...author, id: 'example-guide', type: 'guide', path: 'publications/guide.json',
    categoryIds: ['matchups', 'match-play'], fighterIds: ['sora'], tags: ['KO options'],
  };
  const index = {
    schemaVersion: 1,
    tierLists: ['tier_lists/tiers.json'],
    library: {
      schemaVersion: 1,
      categories: [{ id: 'matchups', label: 'Matchups' }, { id: 'match-play', label: 'Match Play' }],
      entries: [guide],
    },
  };
  const requested = [];
  const library = await fetchLibraryIndex(async url => { requested.push(url); return index; });
  assert.deepEqual(requested, [catalogUrl]);
  assert.deepEqual(library.entries[0].categoryIds, ['matchups', 'match-play']);
  assert.equal(libraryPublicationUrl(library.entries[0]), new URL(guide.path, catalogUrl).href);
  await assert.rejects(fetchLibraryIndex(async () => ({
    ...index, library: { ...index.library, entries: [{ ...guide, path: 'publications/../secret.json' }] },
  })), /Invalid publication path/);
});

test('keeps IDs and placements for publications in the older catalog', async () => {
  const library = await fetchLibraryIndex(read({
    tierLists: ['tier_lists/tiers.json'], matchupCharts: ['matchup_charts/chart.json'],
  }));
  assert.deepEqual(library.entries.map(entry => [entry.type, entry.id]), [
    ['tier-list', 'example-tiers'], ['matchup-chart', 'example-chart'],
  ]);
  assert.deepEqual(library.entries[0].tiers, tierList.tiers);
  assert.deepEqual(library.entries[1].fighterIds, ['sora']);
});

test('validates a guide with text, custom tier entries and typed table cells', () => {
  const entry = { ...author, id: 'special-guide', type: 'guide' };
  const blocks = [
    { type: 'text', heading: 'Conditions', text: 'Example text' },
    { type: 'tier-board', tiers: [{ label: 'Often', entries: ['Aerial', { label: 'Landing', fighterId: 'sora' }] }] },
    { type: 'table', columns: [{ label: 'Opponent', type: 'fighter' }, { label: 'Percent', type: 'percent' }], rows: [['mario', null]] },
  ];
  const doc = { ...entry, blocks };
  const publication = readLibraryPublication(doc, entry);
  assert.equal(publication.blocks[1].showFighterLabels, true);
  assert.deepEqual(publication.blocks[1].tiers[0].entries, [{ label: 'Aerial' }, { label: 'Landing', fighterId: 'sora' }]);
  const iconBoard = readLibraryPublication({ ...doc, blocks: [{ ...blocks[1], showFighterLabels: false }] }, entry);
  assert.equal(iconBoard.blocks[0].showFighterLabels, false);
  assert.deepEqual(iconBoard.blocks[0].tiers, publication.blocks[1].tiers);
  assert.deepEqual(publication.blocks[2].rows[0], ['mario', null]);
  assert.throws(() => readLibraryPublication({ ...doc, id: 'another-guide' }, entry), /Publication ID/);
  assert.throws(() => readLibraryPublication({ ...doc, blocks: [{ ...blocks[2], rows: [['mario', '100%']] }] }, entry), /numeric table cell/);
});

test('Melee publications have scoped URLs and reject data for the wrong game', async () => {
  const existing = { ...author, type: 'tier-board', id: 'fox-chart', game: 'melee', tiers: [{ label: '1', entries: ['Fox'] }] };
  const index = {
    schemaVersion: 1,
    library: { schemaVersion: 1, categories: [{ id: 'rankings', label: 'Rankings' }],
      entries: [{ ...existing, path: 'publications/fox.json', categoryIds: ['rankings'] }] },
  };
  const library = await fetchLibraryIndex(async url => {
    assert.equal(new URL(url).pathname, '/melee/index.json');
    return index;
  }, 'melee');
  const [entry] = library.entries;
  assert.equal(new URL(libraryPublicationUrl(entry)).pathname, '/melee/publications/fox.json');
  assert.equal(readLibraryPublication(existing, entry).blocks[0].tiers[0].entries[0].label, 'Fox');
  assert.throws(() => readLibraryPublication({ ...existing, game: 'ssbu' }, entry), /Unsupported/);
});

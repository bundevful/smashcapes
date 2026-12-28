import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import worker from '../worker/index.mjs';
import { readTierPost } from '../shared/tier-post.mjs';

const post = {
  game: 'melee', title: 'Example rankings', description: '', caption: '', category: 'rankings', fighterId: '',
  tiers: [{ label: 'S', entries: [{ label: 'Fox', fighterId: 'fox' }] }],
};

test('a post requires filled tiers with unique labels and fighter placements', () => {
  assert.deepEqual(readTierPost(post), post);
  assert.throws(() => readTierPost({ ...post, tiers: [...post.tiers, { label: 'A', entries: post.tiers[0].entries }] }), /only once/);
  assert.throws(() => readTierPost({ ...post, tiers: [...post.tiers, { label: 's', entries: [] }] }), /different label/);
  assert.throws(() => readTierPost({ ...post, category: 'matchups' }), /Invalid fighter/);
  assert.equal(readTierPost({ ...post, category: 'match-play' }).fighterId, '');
});

test('authenticated publishing, editing, likes, and removal enforce ownership and keep counts consistent', async t => {
  const storage = new DatabaseSync(':memory:');
  t.after(() => storage.close());
  for (const migration of ['0001_tier_posts.sql', '0002_tier_post_likes.sql', '0003_tier_post_popularity.sql']) {
    storage.exec(readFileSync(new URL('../worker/migrations/' + migration, import.meta.url), 'utf8'));
  }
  const DB = { prepare(sql) {
    const stmt = storage.prepare(sql);
    return { bind(...args) {
      return {
        first: async () => stmt.get(...args),
        all: async () => ({ results: stmt.all(...args) }),
        run: async () => stmt.run(...args),
      };
    } };
  } };
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    const id = { 'Bearer athlete-one': '101', 'Bearer athlete-two': '202' }[options.headers.authorization];
    return Response.json({ data: { currentUser: id ? { id, player: { gamerTag: 'Official author ' + id } } : null } });
  });
  const owner = 'athlete-one';
  const visitor = 'athlete-two';
  const id = '/posts/101-newdraft1';
  async function call(path, method = 'GET', token, payload) {
    return worker.fetch(new Request('https://tier-posts.test' + path, {
      method, headers: token ? { Authorization: 'Bearer ' + token } : {}, body: payload ? JSON.stringify(payload) : undefined,
    }), { DB });
  }
  assert.equal((await call(id, 'PUT', undefined, post)).status, 401);
  assert.equal((await call(id, 'PUT', visitor, post)).status, 403);
  const created = await call(id, 'PUT', owner, { ...post, author: 'Untrusted name' });
  assert.equal(created.status, 201);
  assert.equal((await created.json()).author, 'Official author 101');
  assert.equal((await call(id, 'PUT', owner, { ...post, game: 'ssbu' })).status, 409);
  const edited = await call(id, 'PUT', owner, { ...post, title: 'Edited list', category: 'match-play', fighterId: 'falco' });
  assert.equal((await edited.json()).fighter_id, 'falco');
  const list = await call('/posts?game=melee');
  assert.equal((await list.json()).items.length, 1);
  assert.equal((await (await call('/posts/mine?game=melee', 'GET', visitor)).json()).items.length, 0);
  for (let i = 0; i < 2; i++) {
    assert.deepEqual(await (await call(id + '/like', 'PUT', visitor)).json(), { likes: 1, liked: true });
  }
  const ownerView = await (await call(id, 'GET', owner)).json();
  assert.equal(ownerView.post.fighterId, 'falco');
  assert.equal(ownerView.liked, false);
  assert.equal(ownerView.likes, 1);
  assert.equal((await (await call(id, 'GET', visitor)).json()).liked, true);
  for (let i = 0; i < 2; i++) {
    assert.deepEqual(await (await call(id + '/like', 'DELETE', visitor)).json(), { likes: 0, liked: false });
  }
  assert.equal((await call(id, 'DELETE', visitor)).status, 403);
  assert.equal((await call(id, 'DELETE', owner)).status, 200);
  assert.equal((await call(id)).status, 404);

  const insert = storage.prepare(`INSERT INTO tier_posts
    (id, owner_id, game, author, title, category, updated_at, created_at, body, likes)
    VALUES (?, '101', 'melee', 'Author', 'List', 'rankings', ?, ?, '{}', ?)`);
  const expected = Array.from({ length: 31 }, (_, i) => ({ id: `101-fixture${String(i).padStart(2, '0')}`, time: 100 + (i >> 1), likes: i % 4 }));
  for (const row of expected) insert.run(row.id, row.time, row.time, row.likes);
  const timeOrder = (a, b) => a.time - b.time || a.id.localeCompare(b.id);
  for (const [sort, compare] of [
    ['recent', (a, b) => timeOrder(b, a)], ['oldest', timeOrder],
    ['likes', (a, b) => b.likes - a.likes || timeOrder(b, a)],
  ]) {
    const route = `/posts?game=melee&sort=${sort}`;
    const page = await (await call(route)).json();
    assert.equal(page.items.length, 25);
    assert.ok(page.next);
    const rest = await (await call(`${route}&before=${encodeURIComponent(page.next)}`)).json();
    assert.equal(rest.next, null);
    assert.deepEqual([...page.items, ...rest.items].map(row => row.id), [...expected].sort(compare).map(row => row.id));
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import worker from '../auth-worker/index.mjs';

test('the start.gg Worker requires the initiating device and exchanges a code only once', async t => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  db.exec(readFileSync(new URL('../worker/migrations/0004_oauth_requests.sql', import.meta.url), 'utf8'));
  const limit = { limit: async () => ({ success: true }) };
  const env = {
    STARTGG_CLIENT_ID: 'test-client', STARTGG_CLIENT_SECRET: 'test-secret',
    STARTGG_REDIRECT_URI: 'https://test.example/auth/startgg/callback',
    START_LIMIT: limit, REFRESH_LIMIT: limit,
    DB: { prepare(sql) {
      const stmt = db.prepare(sql);
      return { bind(...args) { return {
        run: async () => ({ meta: stmt.run(...args) }), first: async () => stmt.get(...args),
      }; } };
    } },
  };
  const call = (path, token, method = 'POST') => worker.fetch(new Request('https://test.example/auth/' + path, {
    method, headers: token ? { Authorization: 'Bearer ' + token } : {},
  }), env);
  const exchanges = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    exchanges.push([url, JSON.parse(options.body)]);
    return Response.json({ data: { access_token: 'access', refresh_token: 'refresh-token', expires_in: 3600 } });
  });
  const { authorize, ticket } = await (await call('start')).json();
  const url = new URL(authorize);
  const state = url.searchParams.get('state');
  assert.equal(url.searchParams.get('scope'), 'user.identity');
  assert.equal(url.searchParams.get('redirect_uri'), env.STARTGG_REDIRECT_URI);
  assert.equal(await (await call('result', ticket)).json().then(data => data.pending), true);
  const callback = 'startgg/callback?state=' + state + '&code=sample';
  assert.equal((await call(callback, '', 'GET')).status, 200);
  assert.equal((await call(callback, '', 'GET')).status, 400);
  assert.equal((await call('result', state + '.' + 'a'.repeat(43))).status, 404);
  assert.equal(exchanges.length, 0);
  const responses = await Promise.all([call('result', ticket), call('result', ticket)]);
  assert.deepEqual(responses.map(r => r.status).sort(), [200, 404]);
  assert.equal(exchanges.length, 1);
  assert.equal(exchanges[0][1].code, 'sample');
  assert.equal((await responses.find(r => r.ok).json()).accessToken, 'access');
  assert.equal((await call('refresh', 'refresh-token')).status, 200);
  assert.equal(exchanges[1][1].grant_type, 'refresh_token');
  const attempt = await (await call('start')).json();
  db.exec('UPDATE oauth_requests SET expires=0');
  assert.equal((await call('result', attempt.ticket)).status, 404);
  await worker.scheduled(null, env);
  assert.equal(db.prepare('SELECT count(*) AS n FROM oauth_requests').get().n, 0);
});

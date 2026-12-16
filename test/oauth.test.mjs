import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import test from 'node:test';
import { createOAuthHandler } from '../server/oauth.mjs';

test('OAuth connects an account only through a valid state and one-time device ticket', async () => {
  const config = {
    STARTGG_CLIENT_ID: 'test-client',
    STARTGG_CLIENT_SECRET: 'test-secret',
    STARTGG_REDIRECT_URI: 'https://auth.example.test/auth/startgg/callback',
  };
  const exchanges = [];
  const handler = createOAuthHandler(config, async (url, options) => {
    exchanges.push({ url, body: JSON.parse(options.body) });
    return Response.json({ access_token: 'access-result', refresh_token: 'refresh-result', expires_in: 3600 });
  });
  const server = createServer((req, res) => { void handler(req, res, new URL(req.url, 'http://localhost')); });
  server.listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    const base = `http://127.0.0.1:${server.address().port}/auth`;
    const post = (path, ticket) => fetch(`${base}/${path}`, {
      method: 'POST', headers: ticket ? { authorization: `Bearer ${ticket}` } : {},
    });
    const start = await post('start').then(response => response.json());
    const url = new URL(start.authorize);
    const state = url.searchParams.get('state');
    assert.equal(url.origin, 'https://start.gg');
    assert.equal(url.searchParams.get('scope'), 'user.identity');
    assert.equal(url.searchParams.get('redirect_uri'), config.STARTGG_REDIRECT_URI);
    assert.equal(url.searchParams.has('client_secret'), false);
    assert.equal((await post('result', `${state}.${'A'.repeat(43)}`)).status, 404);
    assert.equal((await post('result', start.ticket)).status, 202);
    assert.equal((await fetch(`${base}/startgg/callback?state=bad&code=bad`)).status, 400);
    assert.equal(exchanges.length, 0);

    const callback = await fetch(`${base}/startgg/callback?state=${state}&code=approved`);
    assert.equal(callback.status, 200);
    assert.doesNotMatch(await callback.text(), /access-result|refresh-result|test-secret/);
    const result = await post('result', start.ticket);
    assert.equal(result.status, 200);
    assert.match(result.headers.get('cache-control'), /no-store/);
    assert.equal((await result.json()).accessToken, 'access-result');
    assert.equal((await post('result', start.ticket)).status, 404);
    assert.equal(exchanges[0].body.client_secret, config.STARTGG_CLIENT_SECRET);
    assert.equal(exchanges[0].body.code, 'approved');

    assert.equal((await post('refresh', 'refresh-result')).status, 200);
    assert.equal(exchanges[1].url, 'https://api.start.gg/oauth/refresh');
    assert.equal(exchanges[1].body.grant_type, 'refresh_token');
  } finally {
    if (server.listening) await new Promise(resolve => server.close(resolve));
  }
});

const scope = 'user.identity';
const lifetime = 10 * 60 * 1000;
const headers = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, content-type',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
  'cache-control': 'no-store',
  'referrer-policy': 'no-referrer',
  'x-content-type-options': 'nosniff',
};
const json = (status, body) => Response.json(body, { status, headers });
const error = (status, message) => json(status, { error: message });
const expired = () => error(404, 'Connection expired. Start again.');
const nonce = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))))
  .replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');

async function digest(value) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return btoa(String.fromCharCode(...new Uint8Array(bytes)));
}

function page(status, message) {
  return new Response(`<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1">
    <title>Smashcapes</title><body><h1>Smashcapes</h1><p>${message}</p></body></html>`, {
    status, headers: { ...headers, 'content-type': 'text/html; charset=utf-8',
      'content-security-policy': "default-src 'none'; frame-ancestors 'none'; base-uri 'none'" },
  });
}

async function exchange(env, path, data) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);
  try {
    const response = await fetch('https://api.start.gg/oauth/' + path, {
      method: 'POST', redirect: 'manual', signal: controller.signal,
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ client_id: env.STARTGG_CLIENT_ID, client_secret: env.STARTGG_CLIENT_SECRET,
        redirect_uri: env.STARTGG_REDIRECT_URI, scope, ...data }),
    });
    if (!response.ok) throw new Error('Authorization declined.');
    const body = await response.json();
    const result = body.data ?? body;
    const seconds = Number(result.expires_in);
    if (!result.access_token || typeof result.access_token !== 'string' ||
        !result.refresh_token || typeof result.refresh_token !== 'string' || !Number.isFinite(seconds) || seconds <= 0) {
      throw new Error('Incomplete authorization.');
    }
    return json(200, { accessToken: result.access_token, refreshToken: result.refresh_token,
      expiresAt: Date.now() + seconds * 1000 });
  } catch {
    return error(401, 'The start.gg connection could not be completed. Connect again.');
  } finally {
    clearTimeout(timeout);
  }
}

async function begin(env) {
  const state = nonce();
  const proof = nonce();
  const expiresAt = Date.now() + lifetime;
  await env.DB.prepare('INSERT INTO oauth_requests (state,proof_hash,expires) VALUES (?,?,?)')
    .bind(state, await digest(proof), expiresAt).run();
  const authorize = new URL('https://start.gg/oauth/authorize');
  authorize.search = new URLSearchParams({ response_type: 'code', client_id: env.STARTGG_CLIENT_ID,
    redirect_uri: env.STARTGG_REDIRECT_URI, scope, state }).toString();
  return json(200, { authorize: authorize.href, ticket: state + '.' + proof, expiresAt });
}

async function callback(env, url) {
  const state = url.searchParams.get('state');
  const code = url.searchParams.get('code');
  const cancelled = url.searchParams.has('error') || !code || code.length > 1024;
  if (!/^[A-Za-z0-9_-]{43}$/.test(state ?? '')) return page(400, 'Return to Smashcapes and start a new connection.');
  const result = await env.DB.prepare(`UPDATE oauth_requests SET code=?
    WHERE state=? AND expires>? AND code IS NULL`).bind(cancelled ? '' : code, state, Date.now()).run();
  if (!result.meta.changes) return page(400, 'This connection has expired or was already used.');
  return cancelled ? page(400, 'Connection cancelled. Return to Smashcapes to try again.')
    : page(200, 'Return to Smashcapes to finish signing in.');
}

async function result(env, authorization) {
  const ticket = /^Bearer ([A-Za-z0-9_-]{43})\.([A-Za-z0-9_-]{43})$/.exec(authorization);
  if (!ticket) return expired();
  const args = [ticket[1], await digest(ticket[2]), Date.now()];
  const filter = 'state=? AND proof_hash=? AND expires>?';
  const row = await env.DB.prepare(`SELECT code IS NULL AS pending FROM oauth_requests WHERE ${filter}`).bind(...args).first();
  if (!row) return expired();
  if (row.pending) return json(202, { pending: true });
  const claimed = await env.DB.prepare(`DELETE FROM oauth_requests WHERE ${filter} RETURNING code`).bind(...args).first();
  if (!claimed) return expired();
  if (!claimed.code) return error(400, 'start.gg did not approve the connection.');
  return exchange(env, 'access_token', { grant_type: 'authorization_code', code: claimed.code });
}

export default {
  async scheduled(_event, env) {
    await env.DB.prepare('DELETE FROM oauth_requests WHERE expires<=?').bind(Date.now()).run();
  },
  async fetch(request, env) {
    const url = new URL(request.url);
    const route = request.method + ' ' + url.pathname;
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    const configured = !!(env.STARTGG_CLIENT_ID?.trim() && env.STARTGG_CLIENT_SECRET?.trim() && env.STARTGG_REDIRECT_URI);
    if (route === 'GET /auth/status') return json(200, { configured });
    if (route === 'GET /auth/startgg/callback' && !configured) return page(503, 'Smashcapes sign-in is awaiting configuration.');
    if (!['POST /auth/start', 'POST /auth/result', 'POST /auth/refresh', 'GET /auth/startgg/callback'].includes(route)) {
      return error(404, 'Unknown authorization endpoint.');
    }
    if (!configured) return error(503, 'start.gg account linking is not configured yet.');
    const authorization = request.headers.get('Authorization') ?? '';
    try {
      if (route === 'GET /auth/startgg/callback') return await callback(env, url);
      if (route === 'POST /auth/result') return await result(env, authorization);
      const limit = route === 'POST /auth/start' ? env.START_LIMIT : env.REFRESH_LIMIT;
      const { success } = await limit.limit({ key: request.headers.get('CF-Connecting-IP') ?? 'unknown' });
      if (!success) return error(429, 'Too many attempts. Try again shortly.');
      if (route === 'POST /auth/start') return await begin(env);
      const token = /^Bearer ([\x21-\x7e]{10,1024})$/.exec(authorization)?.[1];
      if (!token) return error(400, 'A refresh credential is required.');
      return await exchange(env, 'refresh', { grant_type: 'refresh_token', refresh_token: token });
    } catch {
      return error(503, 'The sign-in service is temporarily unavailable.');
    }
  },
};

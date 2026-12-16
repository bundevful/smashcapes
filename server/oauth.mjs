import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

const scope = 'user.identity';
const lifetime = 10 * 60 * 1000;
const nonce = () => randomBytes(32).toString('base64url');
const digest = value => createHash('sha256').update(value).digest();

export function createOAuthHandler(env = process.env, requestFetch = fetch) {
  const clientId = env.STARTGG_CLIENT_ID?.trim();
  const clientSecret = env.STARTGG_CLIENT_SECRET?.trim();
  const redirect = env.STARTGG_REDIRECT_URI?.trim();
  const configured = !!(clientId && clientSecret && redirect);
  const pending = new Map();
  const limited = new Map();
  if (configured) {
    const url = new URL(redirect);
    if (url.pathname !== '/auth/startgg/callback' || url.search || url.hash || url.username || url.password ||
      (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname)))) {
      throw new Error('STARTGG_REDIRECT_URI must use the HTTPS /auth/startgg/callback endpoint.');
    }
  }

  function allow(ip, action, maximum) {
    const now = Date.now();
    for (const [key, value] of limited) if (value.until <= now) limited.delete(key);
    const key = `${action}:${ip}`;
    const entry = limited.get(key) ?? { count: 0, until: now + 60_000 };
    if (entry.count >= maximum || (!limited.has(key) && limited.size >= 2000)) return false;
    entry.count++;
    limited.set(key, entry);
    return true;
  }

  async function exchange(path, payload) {
    const response = await requestFetch(`https://api.start.gg/oauth/${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        client_id: clientId, client_secret: clientSecret, redirect_uri: redirect, scope, ...payload,
      }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) throw new Error('start.gg declined the authorization.');
    const body = await response.json();
    const data = body.data ?? body;
    if (typeof data.access_token !== 'string' || typeof data.refresh_token !== 'string' ||
      !Number.isFinite(Number(data.expires_in)) || Number(data.expires_in) <= 0) {
      throw new Error('start.gg returned an incomplete authorization.');
    }
    return {
      accessToken: data.access_token, refreshToken: data.refresh_token,
      expiresAt: Date.now() + Number(data.expires_in) * 1000,
    };
  }

  return async function handle(req, res, url) {
    if (!url.pathname.startsWith('/auth/')) return false;
    const headers = {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': 'authorization, content-type',
      'access-control-allow-methods': 'GET, POST, OPTIONS',
      'cache-control': 'no-store',
      'referrer-policy': 'no-referrer',
      'x-content-type-options': 'nosniff',
    };
    const json = (status, body) => {
      res.writeHead(status, { ...headers, 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(body));
      return true;
    };
    const page = (status, heading, detail) => {
      res.writeHead(status, {
        ...headers, 'content-type': 'text/html; charset=utf-8', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'",
      });
      res.end(`<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Smashcapes</title><style>body{background:#141722;color:#eef0fb;font:17px system-ui;margin:12vh auto;padding:24px;max-width:460px}h1{color:#75deed}</style><h1>${heading}</h1><p>${detail}</p></html>`);
      return true;
    };
    if (req.method === 'OPTIONS') return json(200, {});
    if (url.pathname === '/auth/status' && req.method === 'GET') return json(200, { configured });
    if (!configured) return json(503, { error: 'start.gg account linking is not configured on this server.' });

    const ip = req.socket.remoteAddress || '';
    const now = Date.now();
    for (const [key, value] of pending) if (value.expires <= now) pending.delete(key);

    if (req.method === 'POST' && url.pathname === '/auth/start') {
      if (!allow(ip, 'start', 15) || pending.size >= 500) {
        return json(429, { error: 'Too many connection attempts. Try again shortly.' });
      }
      const state = nonce();
      const proof = nonce();
      pending.set(state, { proof: digest(proof), expires: now + lifetime, status: 'waiting' });
      const authorize = new URL('https://start.gg/oauth/authorize');
      authorize.search = new URLSearchParams({ response_type: 'code', client_id: clientId, redirect_uri: redirect, scope, state }).toString();
      return json(200, { authorize: authorize.toString(), ticket: `${state}.${proof}`, expiresAt: now + lifetime });
    }

    if (req.method === 'GET' && url.pathname === '/auth/startgg/callback') {
      const item = pending.get(url.searchParams.get('state'));
      if (!item || item.status !== 'waiting') return page(400, 'Connection expired', 'Return to Smashcapes and start a new connection.');
      item.status = 'exchanging';
      const code = url.searchParams.get('code');
      if (url.searchParams.get('error') || !code || code.length > 1024) {
        item.status = 'denied';
        return page(400, 'Connection cancelled', 'Return to Smashcapes to try again.');
      }
      try {
        item.credentials = await exchange('access_token', { grant_type: 'authorization_code', code });
        item.status = 'complete';
        return page(200, 'start.gg connected', 'Return to Smashcapes to see your profile and events.');
      } catch {
        item.status = 'denied';
        return page(502, 'Connection could not finish', 'Return to Smashcapes and try again.');
      }
    }

    if (req.method === 'POST' && url.pathname === '/auth/result') {
      const ticket = /^Bearer ([A-Za-z0-9_-]{43})\.([A-Za-z0-9_-]{43})$/.exec(req.headers.authorization ?? '');
      const item = ticket && pending.get(ticket[1]);
      if (!item || !timingSafeEqual(item.proof, digest(ticket[2]))) return json(404, { error: 'Connection expired. Start again.' });
      if (item.status === 'denied') {
        pending.delete(ticket[1]);
        return json(400, { error: 'start.gg did not approve the connection.' });
      }
      if (item.status !== 'complete') return json(202, { pending: true });
      pending.delete(ticket[1]);
      return json(200, item.credentials);
    }

    if (req.method === 'POST' && url.pathname === '/auth/refresh') {
      if (!allow(ip, 'refresh', 60)) return json(429, { error: 'Too many refresh requests. Try again shortly.' });
      const token = /^Bearer ([\x21-\x7e]{10,1024})$/.exec(req.headers.authorization ?? '')?.[1];
      if (!token) return json(400, { error: 'A refresh credential is required.' });
      try {
        return json(200, await exchange('refresh', { grant_type: 'refresh_token', refresh_token: token }));
      } catch {
        return json(401, { error: 'The start.gg connection expired. Connect again.' });
      }
    }
    return json(404, { error: 'Unknown authorization endpoint.' });
  };
}

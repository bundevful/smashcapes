import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { openStore } from './store.mjs';
import { createOAuthHandler } from './oauth.mjs';

export function createApi(store, oauth = createOAuthHandler()) {
  return createServer(async (request, response) => {
    const send = (status, body) => {
      response.writeHead(status, {
        'content-type': 'application/json; charset=utf-8',
        'access-control-allow-origin': '*',
        'cache-control': status === 200 ? 'public, max-age=30' : 'no-store',
      });
      response.end(JSON.stringify(body));
    };

    try {
      const url = new URL(request.url, 'http://localhost');
      if (await oauth(request, response, url)) return;
      if (request.method !== 'GET') return send(405, { error: 'Use GET for this read-only API.' });
      const { pathname, searchParams } = url;
      if (pathname === '/api/players') return send(200, store.search(searchParams.get('q') ?? ''));
      const match = /^\/api\/players\/(\d{1,18})$/.exec(pathname);
      if (match) {
        const profile = store.profile(match[1], searchParams.get('period'), searchParams.get('venue'));
        return profile ? send(200, profile) : send(404, { error: 'Player is outside the imported Ultimate events.' });
      }
      return send(404, { error: 'Route not found.' });
    } catch (error) {
      console.error(error);
      return send(500, { error: 'Smashcapes could not read the player index.' });
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const store = openStore();
  const port = Number(process.env.PORT || 8787);
  const host = process.env.SMASHCAPES_HOST || '0.0.0.0';
  const server = createApi(store);
  server.listen(port, host, () => console.log(`Smashcapes API listening on http://${host}:${port}`));
  server.on('close', () => store.close());
}

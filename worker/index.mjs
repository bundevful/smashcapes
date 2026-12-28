import { isGame } from '../shared/games.mjs';
import { readTierPost } from '../shared/tier-post.mjs';

const identityQuery = 'query SmashcapesPostAuthor { currentUser { id player { gamerTag } } }';
const fields = 'id, game, author, title, category, fighter_id, created_at, updated_at, likes';
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type',
};
const json = (value, status = 200, cacheControl = 'no-store') =>
  Response.json(value, { status, headers: { ...cors, 'Cache-Control': cacheControl } });
const fail = (message, status) => json({ error: message }, status);
const identifier = /^[0-9]{1,18}-[a-z0-9]{8,40}$/;

async function authorOf(request) {
  const header = request.headers.get('Authorization');
  if (!header || !/^Bearer [!-~]{8,2048}$/.test(header)) return;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  let response;
  try {
    response = await fetch('https://api.start.gg/gql/alpha', {
      method: 'POST',
      headers: { authorization: header, accept: 'application/json', 'content-type': 'application/json' },
      body: JSON.stringify({ query: identityQuery }),
      redirect: 'manual', signal: controller.signal,
    });
  } finally { clearTimeout(timer); }
  if (response.status === 401 || response.status === 403) return;
  if (response.status === 400) {
    const error = await response.json().catch(() => null);
    if (error?.message === 'Invalid authentication token') return;
  }
  if (!response.ok) {
    throw new Error(`Start.gg identity returned HTTP ${response.status}.`);
  }
  const { data } = await response.json();
  const id = String(data?.currentUser?.id ?? '');
  const tag = data?.currentUser?.player?.gamerTag?.trim();
  if (/^\d{1,18}$/.test(id) && tag) return { id, tag: tag.slice(0, 100) };
}

function cursorOf(value, sort) {
  if (!value) return null;
  const parts = value.split(':');
  const [timestamp, id, likes] = parts;
  if (parts.length !== (sort === 'likes' ? 3 : 2) || !/^\d{1,15}$/.test(timestamp) || !identifier.test(id ?? '') ||
      (sort === 'likes' && !/^\d{1,12}$/.test(likes))) throw new Error('Invalid page cursor.');
  return sort === 'likes' ? [Number(likes), Number(timestamp), id] : [Number(timestamp), id];
}

async function readFeed(db, url, owner) {
  const game = url.searchParams.get('game');
  if (!isGame(game)) return fail('Choose a supported game.', 400);
  const sort = url.searchParams.get('sort') ?? 'recent';
  if (sort !== 'recent' && sort !== 'oldest' && sort !== 'likes') return fail('Choose a supported sort order.', 400);
  let cursor;
  try { cursor = cursorOf(url.searchParams.get('before'), sort); }
  catch (error) { return fail(error.message, 400); }
  const scope = owner ? ' AND owner_id = ?' : '';
  const direction = sort === 'oldest' ? 'ASC' : 'DESC';
  const order = `${sort === 'likes' ? 'likes DESC, ' : ''}created_at ${direction}, id ${direction}`;
  const boundary = cursor ? sort === 'likes' ? ' AND (likes, created_at, id) < (?, ?, ?)'
    : ` AND (created_at, id) ${sort === 'oldest' ? '>' : '<'} (?, ?)` : '';
  const { results } = await db.prepare(`SELECT ${fields} FROM tier_posts WHERE game = ? AND hidden = 0${scope}${boundary}
    ORDER BY ${order} LIMIT 26`).bind(game, ...(owner ? [owner] : []), ...(cursor ?? [])).all();
  const items = results.slice(0, 25);
  const last = items.at(-1);
  return json({ items, next: results.length > 25 ? `${last.created_at}:${last.id}${sort === 'likes' ? `:${last.likes}` : ''}` : null }, 200,
    owner ? 'no-store' : 'public, max-age=30');
}

async function publish(request, db, author, id) {
  const reader = request.body?.getReader();
  if (!reader) return fail('A tier list is required.', 400);
  const decoder = new TextDecoder();
  let size = 0;
  let raw = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 32_768) {
      await reader.cancel();
      return fail('This tier list is too large.', 413);
    }
    raw += decoder.decode(value, { stream: true });
  }
  let post;
  try { post = readTierPost(JSON.parse(raw + decoder.decode())); }
  catch (error) { return fail(error.message, 400); }

  const now = Date.now();
  const existing = await db.prepare('SELECT owner_id, hidden FROM tier_posts WHERE id = ?').bind(id).first();
  if (existing) {
    if (existing.owner_id !== author.id || existing.hidden) return fail('This tier list cannot be edited.', 403);
    await db.prepare(`UPDATE tier_posts SET author=?, title=?, category=?, fighter_id=?, updated_at=?, body=?
      WHERE id=? AND owner_id=? AND game=? AND hidden=0`)
      .bind(author.tag, post.title, post.category, post.fighterId || null, now, JSON.stringify(post), id, author.id, post.game)
      .run();
    const saved = await db.prepare(`SELECT ${fields} FROM tier_posts WHERE id=? AND game=? AND hidden=0`).bind(id, post.game).first();
    return saved ? json(saved) : fail('The game on a published tier list is fixed.', 409);
  }
  const saved = await db.prepare(`
    INSERT INTO tier_posts (id, owner_id, game, author, title, category, fighter_id, updated_at, created_at, body)
    SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
    WHERE (SELECT count(*) FROM tier_posts WHERE owner_id=? AND created_at>=?) < 10
      AND (SELECT count(*) FROM tier_posts WHERE owner_id=? AND hidden=0) < 100
    ON CONFLICT(id) DO NOTHING RETURNING ${fields}`)
    .bind(id, author.id, post.game, author.tag, post.title, post.category, post.fighterId || null, now, now, JSON.stringify(post),
      author.id, now - 86_400_000, author.id).first();
  if (saved) return json(saved, 201);
  const retry = await db.prepare(`SELECT ${fields} FROM tier_posts WHERE id=? AND owner_id=? AND game=? AND hidden=0`)
    .bind(id, author.id, post.game).first();
  return retry ? json(retry) : fail('Posting limit reached. You can publish 10 lists a day and keep up to 100 public lists.', 429);
}

async function likesFor(db, id, user) {
  return db.prepare(`SELECT likes, EXISTS(SELECT 1 FROM tier_post_likes WHERE post_id=? AND account_id=?) AS liked
    FROM tier_posts WHERE id=? AND hidden=0`).bind(id, user?.id ?? '', id).first();
}

async function setLike(request, db, id) {
  if (request.method !== 'PUT' && request.method !== 'DELETE') return fail('Method not allowed.', 405);
  const user = await authorOf(request);
  if (!user) return fail('Connect your start.gg account to like a tier list.', 401);
  if (request.method === 'PUT') {
    await db.prepare(`INSERT OR IGNORE INTO tier_post_likes (post_id, account_id)
      SELECT id, ? FROM tier_posts WHERE id=? AND hidden=0`).bind(user.id, id).run();
  } else {
    await db.prepare('DELETE FROM tier_post_likes WHERE post_id=? AND account_id=?').bind(id, user.id).run();
  }
  const result = await likesFor(db, id, user);
  return result ? json({ likes: result.likes, liked: !!result.liked }) : fail('Tier list not found.', 404);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    try {
      if (request.method === 'GET' && path === '/posts') return await readFeed(env.DB, url);
      if (request.method === 'GET' && path === '/posts/mine') {
        const user = await authorOf(request);
        return user ? await readFeed(env.DB, url, user.id) : fail('Connect your start.gg account.', 401);
      }
      const match = /^\/posts\/([^/]+)(\/like)?$/.exec(path);
      const id = match?.[1] ?? '';
      if (!identifier.test(id)) return fail('Tier list not found.', 404);
      if (match?.[2]) return await setLike(request, env.DB, id);
      if (request.method === 'GET') {
        const row = await env.DB.prepare(`SELECT ${fields}, body FROM tier_posts WHERE id=? AND hidden=0`).bind(id).first();
        if (!row) return fail('Tier list not found.', 404);
        const { body, ...entry } = row;
        const signedIn = request.headers.has('Authorization');
        const user = signedIn ? await authorOf(request) : undefined;
        const state = user ? await likesFor(env.DB, id, user) : undefined;
        return json({ ...entry, likes: state?.likes ?? entry.likes, liked: !!state?.liked, post: JSON.parse(body) }, 200,
          signedIn ? 'no-store' : 'public, max-age=30');
      }
      if (request.method === 'PUT') {
        const user = await authorOf(request);
        if (!user) return fail('Connect your start.gg account to publish.', 401);
        if (id.split('-')[0] !== user.id) return fail('You can edit only your own tier lists.', 403);
        return await publish(request, env.DB, user, id);
      }
      if (request.method === 'DELETE') {
        const user = await authorOf(request);
        if (!user) return fail('Connect your start.gg account.', 401);
        if (id.split('-')[0] !== user.id) return fail('You can delete only your own tier lists.', 403);
        await env.DB.prepare("UPDATE tier_posts SET hidden=1, body='{}' WHERE id=? AND owner_id=? AND hidden=0")
          .bind(id, user.id).run();
        return json({ deleted: true });
      }
      return fail('Method not allowed.', 405);
    } catch (error) {
      // Provider failures can contain identifiers or SQL details. Keep them out of client responses.
      console.error(error.name, error.message);
      return fail('Tier lists are temporarily unavailable.', 503);
    }
  },
};

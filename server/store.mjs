import { summarize } from '../shared/stats.mjs';
export { summarize } from '../shared/stats.mjs';
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const schema = `
  PRAGMA foreign_keys = ON;
  PRAGMA busy_timeout = 5000;
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS players (
    id TEXT PRIMARY KEY, tag TEXT NOT NULL, prefix TEXT NOT NULL, slug TEXT NOT NULL,
    name TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS events (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, slug TEXT NOT NULL, tournament TEXT NOT NULL,
    at INTEGER NOT NULL, online INTEGER NOT NULL, size INTEGER NOT NULL, location TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS entrants (
    id TEXT PRIMARY KEY, event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    player_id TEXT REFERENCES players(id), tag TEXT NOT NULL, alias TEXT NOT NULL,
    placement INTEGER, seed INTEGER
  );
  CREATE INDEX IF NOT EXISTS entrants_by_event ON entrants(event_id);
  CREATE INDEX IF NOT EXISTS entrants_by_player ON entrants(player_id);
  CREATE TABLE IF NOT EXISTS sets (
    id TEXT PRIMARY KEY, event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    a TEXT NOT NULL REFERENCES entrants(id) ON DELETE CASCADE,
    b TEXT NOT NULL REFERENCES entrants(id) ON DELETE CASCADE,
    winner TEXT NOT NULL, at INTEGER NOT NULL, round TEXT NOT NULL,
    a_score INTEGER, b_score INTEGER, games TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS sets_by_a ON sets(a);
  CREATE INDEX IF NOT EXISTS sets_by_b ON sets(b);
  CREATE VIRTUAL TABLE IF NOT EXISTS player_search USING fts5(
    tag, name, slug, aliases, tokenize='unicode61 remove_diacritics 2', prefix='2 3'
  );
`;

const periodDays = { year: 365, quarter: 90 };

export function openStore(path = process.env.SMASHCAPES_DB || 'data/smashcapes.sqlite') {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(schema);

  const eventWrite = db.prepare('INSERT INTO events VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
  const playerWrite = db.prepare(`
    INSERT INTO players VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET tag = excluded.tag, prefix = excluded.prefix,
      slug = CASE WHEN excluded.slug = '' THEN players.slug ELSE excluded.slug END,
      name = CASE WHEN excluded.slug = '' THEN players.name ELSE excluded.name END
  `);
  const entrantWrite = db.prepare('INSERT INTO entrants VALUES (?, ?, ?, ?, ?, ?, ?)');
  const setWrite = db.prepare('INSERT INTO sets VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
  const previousPlayers = db.prepare('SELECT DISTINCT player_id FROM entrants WHERE event_id = ? AND player_id IS NOT NULL');
  const deleteEvent = db.prepare('DELETE FROM events WHERE id = ?');
  const deleteSearch = db.prepare('DELETE FROM player_search WHERE rowid = (SELECT rowid FROM players WHERE id = ?)');
  const insertSearch = db.prepare(`
    INSERT INTO player_search(rowid, tag, name, slug, aliases)
    SELECT p.rowid, p.tag, p.name, p.slug, group_concat(DISTINCT e.alias)
    FROM players p JOIN entrants e ON e.player_id = p.id WHERE p.id = ? GROUP BY p.rowid
  `);
  const directory = db.prepare(`
    SELECT p.*, (SELECT count(DISTINCT event_id) FROM entrants WHERE player_id = p.id) AS events
    FROM player_search JOIN players p ON p.rowid = player_search.rowid
    WHERE player_search MATCH ?
    ORDER BY bm25(player_search, 5.0, 2.0, 8.0, 1.0), events DESC, p.tag COLLATE NOCASE, p.id LIMIT 20
  `);
  const activePlayers = db.prepare(`
    SELECT p.*, count(DISTINCT e.event_id) AS events FROM players p JOIN entrants e ON e.player_id = p.id
    GROUP BY p.id ORDER BY events DESC, tag COLLATE NOCASE, p.id LIMIT 12
  `);
  const countEvents = db.prepare('SELECT count(*) AS total FROM events WHERE EXISTS (SELECT 1 FROM sets WHERE event_id = events.id)');
  const playerById = db.prepare(`
    SELECT p.* FROM players p WHERE p.id = ? AND EXISTS (SELECT 1 FROM entrants WHERE player_id = p.id)
  `);
  const playerEvents = db.prepare(`
    SELECT ev.*, min(e.placement) AS placement, min(e.seed) AS seed
    FROM entrants e JOIN events ev ON ev.id = e.event_id
    WHERE e.player_id = ? AND ev.at >= ? AND (? = -1 OR ev.online = ?)
    GROUP BY ev.id ORDER BY ev.at DESC, ev.id DESC
  `);
  const playerSets = db.prepare(`
    WITH played AS (
      SELECT s.*, mine.id AS my_id, mine.seed AS my_seed, s.b AS opponent_id, 1 AS is_a
        FROM entrants mine JOIN sets s ON s.a = mine.id WHERE mine.player_id = ?
      UNION ALL
      SELECT s.*, mine.id AS my_id, mine.seed AS my_seed, s.a AS opponent_id, 0 AS is_a
        FROM entrants mine JOIN sets s ON s.b = mine.id WHERE mine.player_id = ?
    )
    SELECT s.*, ev.tournament, ev.name AS event_name, ev.slug AS event_slug,
      opp.seed AS opponent_seed, opp.player_id AS opponent, coalesce(p.tag, opp.tag) AS opponent_tag, p.prefix AS opponent_prefix
    FROM played s JOIN events ev ON ev.id = s.event_id
    JOIN entrants opp ON opp.id = s.opponent_id LEFT JOIN players p ON p.id = opp.player_id
    WHERE (opp.player_id IS NULL OR opp.player_id <> ?) AND ev.at >= ? AND (? = -1 OR ev.online = ?)
    ORDER BY s.at DESC, s.id DESC
  `);

  return {
    close: () => db.close(),
    saveEvent(event) {
      db.exec('BEGIN IMMEDIATE');
      try {
        const affected = new Set(previousPlayers.all(event.id).map(row => row.player_id));
        deleteEvent.run(event.id);
        eventWrite.run(event.id, event.name, event.slug, event.tournament, event.at, +event.online, event.size, event.location);
        for (const entrant of event.entrants) {
          if (entrant.playerId) {
            affected.add(entrant.playerId);
            playerWrite.run(entrant.playerId, entrant.tag, entrant.prefix, entrant.slug, entrant.name);
          }
          entrantWrite.run(entrant.id, event.id, entrant.playerId, entrant.tag, entrant.alias, entrant.placement, entrant.seed);
        }
        for (const set of event.sets) {
          setWrite.run(set.id, event.id, set.a, set.b, set.winner, set.at, set.round,
            ...set.scores, JSON.stringify(set.games));
        }
        for (const playerId of affected) {
          deleteSearch.run(playerId);
          insertSearch.run(playerId);
        }
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
    search(query) {
      if (!query.trim()) return { players: activePlayers.all(), events: countEvents.get().total };
      const input = query.slice(0, 160);
      const profileLink = /^(?:https?:\/\/)?(?:www\.)?start\.gg\/user\/([\w-]+)/i.exec(input.trim());
      const clean = profileLink ? profileLink[1] : input;
      const tokens = clean.normalize('NFC').match(/[\p{L}\p{M}\p{N}]+/gu)?.slice(0, 8) ?? [];
      if (tokens.join('').length < 2) return { players: [], events: countEvents.get().total };
      const expression = tokens.map(token => `"${token}"*`).join(' AND ');
      return { players: directory.all(expression), events: countEvents.get().total };
    },
    profile(id, period, venue) {
      const player = playerById.get(id);
      if (!player) return null;
      const since = Object.hasOwn(periodDays, period) ? Math.floor(Date.now() / 1000) - periodDays[period] * 86_400 : 0;
      const online = venue === 'online' ? 1 : venue === 'offline' ? 0 : -1;
      const events = playerEvents.all(id, since, online, online);
      const sets = playerSets.all(id, id, id, since, online, online);
      return { player, ...summarize(events, sets) };
    },
  };
}

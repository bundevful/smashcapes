import { playerLookup } from './player-history.mjs';
import { summarize } from './stats.mjs';

export function mergeEvents(current, incoming) {
  const events = new Map(current.map(event => [event.id, event]));
  for (const event of incoming) {
    const existing = events.get(event.id);
    if (!existing) {
      events.set(event.id, event);
      continue;
    }
    const entrants = new Map(existing.entrants.map(row => [row.id, row]));
    const sets = new Map(existing.sets.map(row => [row.id, row]));
    for (const row of event.entrants) {
      const prior = entrants.get(row.id);
      entrants.set(row.id, {
        ...row,
        slug: row.slug || prior?.slug || '',
        avatar: row.avatar || prior?.avatar || '',
        placement: row.placement ?? prior?.placement ?? null,
        seed: row.seed ?? prior?.seed ?? null,
      });
    }
    for (const row of event.sets) {
      const prior = sets.get(row.id);
      sets.set(row.id, prior?.games.length > row.games.length ? prior : row);
    }
    events.set(event.id, { ...event, entrants: [...entrants.values()], sets: [...sets.values()] });
  }
  return [...events.values()].sort((a, b) => b.at - a.at);
}

const normalize = value => value.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
const words = value => normalize(value).match(/[\p{L}\p{N}]+/gu) ?? [];

export function buildDirectory(events) {
  const players = new Map();
  for (const event of events) {
    for (const row of event.entrants) {
      if (!row.playerId) continue;
      let entry = players.get(row.playerId);
      if (!entry) {
        entry = {
          id: row.playerId, tag: row.tag, prefix: row.prefix, slug: row.slug, name: row.name,
          events: new Set(), aliases: new Set(),
        };
        players.set(row.playerId, entry);
      }
      entry.events.add(event.id);
      entry.aliases.add(row.alias);
      if (!entry.slug) entry.slug = row.slug;
    }
  }
  return [...players.values()].map(entry => {
    const { aliases, events: attendance, ...player } = entry;
    return { player: { ...player, events: attendance.size },
      terms: words([entry.tag, entry.name, entry.slug, ...aliases].join(' ')) };
  }).sort((a, b) => b.player.events - a.player.events || a.player.tag.localeCompare(b.player.tag));
}

export function searchDirectory(directory, query, eventCount) {
  const text = query.trim();
  const lookup = playerLookup(text);
  if (lookup) {
    const players = directory.filter(({ player }) => lookup.id
      ? player.id === lookup.id : player.slug.toLowerCase() === lookup.slug.toLowerCase());
    return { players: players.map(entry => entry.player), events: eventCount };
  }
  const tokens = words(text).slice(0, 8);
  const rows = !text ? directory : tokens.join('').length >= 2
    ? directory.filter(row => tokens.every(token => row.terms.some(word => word.startsWith(token)))) : [];
  return { players: rows.slice(0, text ? 20 : 12).map(row => row.player), events: eventCount };
}

export function deviceProfile(events, directory, id, period, venue) {
  const entry = directory.find(row => row.player.id === id);
  if (!entry) return null;
  const now = Math.floor(Date.now() / 1000);
  const since = period === 'quarter' ? now - 90 * 86_400 : period === 'year' ? now - 365 * 86_400 : 0;
  const playedEvents = [];
  const playedSets = [];
  for (const event of events) {
    if (event.at < since || (venue !== 'all' && (venue === 'online') !== event.online)) continue;
    const entrants = new Map(event.entrants.map(row => [row.id, row]));
    const mine = event.entrants.find(row => row.playerId === id);
    if (!mine) continue;
    const started = playedSets.length;
    for (const set of event.sets) {
      if (set.a !== mine.id && set.b !== mine.id) continue;
      const isA = set.a === mine.id;
      const opponent = entrants.get(isA ? set.b : set.a);
      if (!opponent || opponent.playerId === id) continue;
      playedSets.push({
        ...set, my_id: mine.id, is_a: isA, opponent: opponent.playerId, opponent_tag: opponent.tag,
        opponent_prefix: opponent.prefix, opponent_avatar: opponent.avatar,
        my_seed: mine.seed, opponent_seed: opponent.seed,
        a_score: set.scores[0], b_score: set.scores[1], event_id: event.id,
        tournament: event.tournament, event_name: event.name, event_slug: event.slug,
        games: JSON.stringify(set.games),
      });
    }
    if (playedSets.length > started) {
      const { entrants: _entrants, sets: _sets, ...details } = event;
      playedEvents.push({ ...details, online: Number(event.online), placement: mine.placement, seed: mine.seed });
    }
  }
  playedSets.sort((a, b) => b.at - a.at || b.id.localeCompare(a.id));
  return { player: entry.player, ...summarize(playedEvents, playedSets) };
}

function addResult(map, key, info, won) {
  let row = map.get(key);
  if (!row) {
    row = { ...info, wins: 0, losses: 0 };
    map.set(key, row);
  }
  row[won ? 'wins' : 'losses']++;
  return row;
}

const played = ({ wins, losses }) => wins + losses;
const bySample = (a, b) => played(b) - played(a) || a.name.localeCompare(b.name);
const publishedSeed = seed => Number.isInteger(seed) && seed > 0;
const upsetGap = set => Math.abs(set.playerSeed - set.opponentSeed);

export function summarize(events, sets) {
  const opponents = new Map();
  const characters = new Map();
  const matchups = new Map();
  const against = new Map();
  const eventRecords = new Map();
  const recent = [];
  const recentCharacters = new Map();
  const characterMonths = new Map();
  let wins = 0;
  let gameWins = 0;
  let gameLosses = 0;
  let pickGames = 0;
  let setsWithPicks = 0;
  let gamesWithBothPicks = 0;

  for (const [index, set] of sets.entries()) {
    const won = set.winner === set.my_id;
    if (won) wins++;
    const eventRecord = addResult(eventRecords, set.event_id, { upsets: [] }, won);
    const own = set.is_a ? set.a_score : set.b_score;
    const other = set.is_a ? set.b_score : set.a_score;
    const validScore = Number.isInteger(own) && Number.isInteger(other) && own !== other && (own > other) === won;
    const games = JSON.parse(set.games);
    const countedWins = games.filter(game => game.winner === set.my_id).length;
    const countedLosses = games.length - countedWins;
    const consistentScore = validScore && own >= countedWins && other >= countedLosses;
    gameWins += consistentScore ? own : countedWins;
    gameLosses += consistentScore ? other : countedLosses;
    const result = {
      id: set.id, opponentId: set.opponent, opponent: set.opponent_tag, opponentPrefix: set.opponent_prefix ?? '', won, at: set.at,
      event: set.tournament, eventId: set.event_id, eventSlug: set.event_slug, round: set.round,
      score: validScore ? `${own}–${other}` : null,
    };
    const playerSeed = set.my_seed;
    const opponentSeed = set.opponent_seed;
    if (publishedSeed(playerSeed) && publishedSeed(opponentSeed) &&
      (won ? playerSeed > opponentSeed : playerSeed < opponentSeed)) {
      eventRecord.upsets.push({ ...result, playerSeed, opponentSeed });
    }
    if (recent.length < 100) recent.push(result);
    if (set.opponent) {
      const opponent = addResult(opponents, set.opponent,
        { id: set.opponent, name: set.opponent_tag, prefix: set.opponent_prefix ?? '', avatar: set.opponent_avatar ?? '', recent: [] }, won);
      if (!opponent.avatar && set.opponent_avatar) opponent.avatar = set.opponent_avatar;
      if (opponent.recent.length < 6) opponent.recent.push(result);
    }

    let hasPicks = false;
    const month = set.at > 0 ? new Date(set.at * 1000).toISOString().slice(0, 7) : '';
    for (const game of games) {
      const mine = set.is_a ? game.a : game.b;
      const theirs = set.is_a ? game.b : game.a;
      const wonGame = game.winner === set.my_id;
      if (mine) {
        hasPicks = true;
        pickGames++;
        if (index < 10) {
          const name = mine.name;
          recentCharacters.set(name, (recentCharacters.get(name) ?? 0) + 1);
        }
        if (month) {
          if (!characterMonths.has(month)) characterMonths.set(month, new Map());
          const picks = characterMonths.get(month);
          picks.set(mine.name, (picks.get(mine.name) ?? 0) + 1);
        }
        addResult(characters, String(mine.id), { id: String(mine.id), name: mine.name }, wonGame);
      }
      if (theirs) addResult(against, String(theirs.id), { id: String(theirs.id), name: theirs.name }, wonGame);
      if (!mine || !theirs) continue;
      gamesWithBothPicks++;
      const id = `${mine.id}:${theirs.id}`;
      addResult(matchups, id, { id, name: theirs.name, character: mine.name }, wonGame);
    }
    if (hasPicks) setsWithPicks++;
  }

  return {
    wins, losses: sets.length - wins, gameWins, gameLosses, pickGames, setsWithPicks, gamesWithBothPicks,
    eventCount: events.length, topEights: events.filter(event => event.placement > 0 && event.placement <= 8).length,
    events: events.slice(0, 100).map(event => {
      const stats = eventRecords.get(event.id);
      return {
        ...event, wins: stats?.wins ?? 0, losses: stats?.losses ?? 0,
        upsets: stats?.upsets.sort((a, b) => upsetGap(b) - upsetGap(a) || b.at - a.at) ?? [],
      };
    }),
    characters: [...characters.values()].sort(bySample).map(row => ({ ...row, picks: played(row) })),
    matchups: [...matchups.values()].sort(bySample),
    against: [...against.values()].sort(bySample),
    rivals: [...opponents.values()].filter(row => played(row) >= 2).sort(bySample).slice(0, 30),
    opponents: [...opponents.values()].sort(bySample),
    recentCharacters: [...recentCharacters].map(([name, picks]) => ({ name, picks }))
      .sort((a, b) => b.picks - a.picks || a.name.localeCompare(b.name)),
    characterMonths: [...characterMonths].slice(0, 6).map(([month, picks]) => ({
      month, picks: [...picks].map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
    })),
    sets: recent,
  };
}

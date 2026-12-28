import { isGame } from './games.mjs';

export const tierPostCategories = [
  { value: 'rankings', label: 'Rankings' },
  { value: 'matchups', label: 'Matchups' },
  { value: 'match-play', label: 'Match Play' },
];

export const tierPostLimits = { title: 100, description: 2000, caption: 400, tiers: 12, entries: 128, label: 48 };
const fighterPattern = /^[a-z0-9][a-z0-9_]{0,79}$/;

function text(value, maximum, label, required = false) {
  if (typeof value !== 'string' || value.length > maximum || (required && !value.trim())) throw new Error(`Invalid ${label}.`);
  return value.trim();
}

function fighter(value) {
  if (typeof value !== 'string' || !fighterPattern.test(value)) throw new Error('Invalid fighter.');
  return value;
}

export function readTierPost(input) {
  if (!input || !isGame(input.game)) throw new Error('Choose a supported game.');
  if (!tierPostCategories.some(option => option.value === input.category)) throw new Error('Choose a category.');
  const { game, category } = input;
  const title = text(input.title, tierPostLimits.title, 'title', true);
  const description = text(input.description, tierPostLimits.description, 'description');
  const caption = text(input.caption, tierPostLimits.caption, 'caption');
  const fighterId = category === 'matchups' || (category === 'match-play' && input.fighterId)
    ? fighter(input.fighterId) : '';
  if (!Array.isArray(input.tiers) || input.tiers.length < 1 || input.tiers.length > tierPostLimits.tiers) {
    throw new Error('Add between 1 and 12 tiers.');
  }
  const labels = new Set();
  const fighters = new Set();
  let entries = 0;
  const tiers = input.tiers.map(row => {
    const label = text(row?.label, tierPostLimits.label, 'tier label', true);
    if (labels.has(label.toLowerCase())) throw new Error('Use a different label for each tier.');
    labels.add(label.toLowerCase());
    if (!Array.isArray(row.entries) || entries + row.entries.length > tierPostLimits.entries) throw new Error('This list has too many entries.');
    entries += row.entries.length;
    return { label, entries: row.entries.map(entry => {
      if (entry?.fighterId != null) {
        const id = fighter(entry.fighterId);
        if (fighters.has(id)) throw new Error('A fighter can appear only once.');
        fighters.add(id);
        return { label: text(entry.label, tierPostLimits.label, 'fighter name', true), fighterId: id };
      }
      if (category !== 'match-play') throw new Error('Custom entries use the Match Play category.');
      return { label: text(entry?.label, tierPostLimits.label, 'entry label', true) };
    }) };
  });
  if (!entries) throw new Error('Add at least one entry.');
  return { game, category, title, description, caption, fighterId, tiers };
}

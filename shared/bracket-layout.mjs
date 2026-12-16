export const bracketMetrics = { card: 169, gutter: 30, header: 23, cardHeader: 0, slot: 25, gap: 10 };
const { card, gutter, header, cardHeader, slot, gap } = bracketMetrics;
const roundSide = round => round < 0 ? 'losers' : 'winners';
const cardHeight = match => cardHeader + Math.max(2, match.slots.length) * slot + (match.station || match.startedAt && match.state === 2 ? 16 : 0) + 2;
const order = new Intl.Collator(undefined, { numeric: true });

const isSetSource = slot => slot.sourceType.toLowerCase() === 'set';
const isBye = slot => slot.bye || slot.sourceType.toLowerCase() === 'bye';
const setOrder = (a, b) => {
  const left = a.identifier || a.id;
  const right = b.identifier || b.id;
  const letterIdentifiers = /^[A-Z]+$/;
  return (letterIdentifiers.test(left) && letterIdentifiers.test(right) ? left.length - right.length : 0) ||
    order.compare(left, right);
};

function byeAdvances(matches) {
  const advances = new Map();
  for (const match of matches) {
    const entrants = match.slots.filter(slot => slot.entrant?.id);
    const possible = match.slots.filter(slot => !isBye(slot));
    const automaticWin = match.state === 3 && entrants.length === 1 && entrants[0].entrant.id === match.winner &&
      !match.slots.some(slot => slot.score < 0);
    if (automaticWin || (entrants.length < 2 && possible.length < 2 && match.slots.some(isBye))) {
      advances.set(match.id, entrants.find(slot => slot.entrant.id === match.winner) ?? possible[0] ?? null);
    }
  }
  return advances;
}

function followAdvance(slot, advances) {
  let actual = slot;
  const visited = new Set();
  while (isSetSource(actual) && advances.has(actual.source)) {
    const id = actual.source;
    const bypass = actual.sourcePlace === 2 || visited.has(id) ? null : advances.get(id);
    if (!bypass) {
      actual = { ...actual, source: '', sourceType: '', sourcePlace: null, bye: !actual.entrant };
      break;
    }
    visited.add(id);
    actual = {
      ...actual,
      source: bypass.source, sourceType: bypass.sourceType, sourcePlace: bypass.sourcePlace,
      entrant: actual.entrant ?? bypass.entrant, seed: actual.seed ?? bypass.seed,
      groupSeed: actual.groupSeed ?? bypass.groupSeed,
      placeholder: bypass.placeholder, bye: false,
    };
  }
  return actual;
}

export function publishedBracketMatches(matches) {
  const advances = byeAdvances(matches);
  const competitive = matches.filter(match => !advances.has(match.id))
    .map(match => ({ ...match, slots: match.slots.map(slot => followAdvance(slot, advances)) }));
  const visible = new Set();
  const destinations = new Map();
  for (const match of competitive) {
    if (match.slots.some(slot => !isBye(slot) && (slot.entrant?.name || slot.entrant?.players?.length ||
      slot.seed != null || slot.score != null || slot.placeholder?.trim())) || match.winner) visible.add(match.id);
    for (const slot of match.slots) {
      if (!slot.source || !isSetSource(slot)) continue;
      const targets = destinations.get(slot.source) ?? [];
      targets.push(match.id);
      destinations.set(slot.source, targets);
    }
  }
  for (const source of visible) {
    for (const target of destinations.get(source) ?? []) visible.add(target);
  }
  return competitive.filter(match => visible.has(match.id));
}

export function layoutBracket(matches, side = 'all', elimination = true) {
  const lanes = side === 'all' && elimination ? ['winners', 'losers'] : [side];
  const candidates = new Map(matches.map(match => [match.id, match]));
  const groups = new Map();
  for (const match of candidates.values()) {
    const lane = elimination ? roundSide(match.round) : side;
    if (!lanes.includes(lane)) continue;
    const key = `${lane}:${match.round}`;
    if (!groups.has(key)) groups.set(key, { key, lane, round: match.round, matches: [], sources: new Set() });
    groups.get(key).matches.push(match);
  }
  const grouped = new Map();
  for (const group of groups.values()) {
    for (const match of group.matches) grouped.set(match.id, group);
  }
  const ordered = new Map();
  for (const lane of lanes) {
    const sequence = [...groups.values()].filter(group => group.lane === lane)
      .sort((a, b) => Math.abs(a.round) - Math.abs(b.round));
    ordered.set(lane, sequence);
    sequence.forEach((group, index) => {
      if (index) group.sources.add(sequence[index - 1]);
      for (const match of group.matches) {
        for (const destination of match.slots) {
          const source = grouped.get(destination.source);
          if (isSetSource(destination) && source && source !== group &&
            (source.lane === lane || lane === 'winners')) group.sources.add(source);
        }
      }
    });
  }

  const columns = new Map();
  function depth(group, visited = new Set()) {
    if (columns.has(group.key)) return columns.get(group.key);
    if (visited.has(group.key)) return 0;
    const trail = new Set([...visited, group.key]);
    const level = Math.max(0, ...[...group.sources].map(source => depth(source, trail) + 1));
    columns.set(group.key, level);
    return level;
  }
  for (const group of groups.values()) depth(group);

  const placement = new Map();
  const rounds = [];
  const bands = [];
  let bottom = 0;
  for (const [lane, sequence] of ordered) {
    if (!sequence.length) continue;
    const top = bottom + (bottom ? 14 : 5);
    const labelSpace = side === 'all' && elimination ? 21 : 0;
    if (labelSpace) bands.push({ lane, y: top });
    const nodes = new Map();
    for (const group of sequence) {
      const x = 24 + columns.get(group.key) * (card + gutter);
      const title = group.matches.find(match => match.label)?.label || `Round ${Math.abs(group.round)}`;
      rounds.push({ key: group.key, title, x, y: top + labelSpace });
      for (const match of group.matches) {
        nodes.set(match.id, { match, x, height: cardHeight(match), lane, children: [], parent: null });
      }
    }

    // Give each match one place in the layout tree. Other paths can still draw
    // connections, including both outcomes of a Grand Final feeding its reset.
    for (const node of [...nodes.values()].sort((a, b) => a.x - b.x || setOrder(a.match, b.match))) {
      for (const destination of node.match.slots) {
        if (!isSetSource(destination)) continue;
        const child = nodes.get(destination.source);
        if (!child || child.parent || child.x >= node.x) continue;
        child.parent = node;
        node.children.push(child);
      }
    }

    function place(node, y) {
      const children = node.children.map(child => {
        const placed = place(child, y);
        y = placed.bottom + gap;
        return placed;
      });
      if (children.length) {
        const first = children[0];
        const last = children.at(-1);
        const center = (first.center + last.center) / 2;
        const top = Math.max(first.top, Math.round(center - node.height / 2));
        placement.set(node.match.id, { match: node.match, x: node.x, y: top, height: node.height, lane });
        return { top: first.top, center: top + node.height / 2, bottom: Math.max(last.bottom, top + node.height) };
      }
      placement.set(node.match.id, { match: node.match, x: node.x, y, height: node.height, lane });
      return { top: y, center: y + node.height / 2, bottom: y + node.height };
    }

    let next = top + labelSpace + header;
    const roots = [...nodes.values()].filter(node => !node.parent)
      .sort((a, b) => setOrder(a.match, b.match));
    for (const root of roots) {
      next = place(root, next).bottom + gap;
      bottom = Math.max(bottom, next);
    }
  }

  const connections = [];
  for (const destination of placement.values()) {
    destination.match.slots.forEach((item, index) => {
      if (!isSetSource(item)) return;
      const source = placement.get(item.source);
      if (!source || source.x >= destination.x) return;
      connections.push({
        id: `${destination.match.id}:${index}`,
        x1: source.x + card, y1: source.y + Math.round(source.height / 2),
        x2: destination.x, y2: destination.y + cardHeader + index * slot + slot / 2,
        alternative: item.sourcePlace === 2,
      });
    });
  }
  const width = Math.max(card, ...rounds.map(round => round.x + card + 8));
  return { width, height: bottom || 64, rounds, bands, connections, cards: [...placement.values()] };
}

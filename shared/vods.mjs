export const vodChannels = {
  UCj1J3QuIftjOq9iv_rr7Egw: 'VGBootCamp',
  'UCuqHkuJKCbgarPZSX7-jdGA': 'Coliseo Smash',
  'UCg_rb1NQl9KQGWT-epW5_kA': 'Walito_10',
};

const videoId = /^[A-Za-z0-9_-]{11}$/;
const otherFormats = /\b(?:squad\s*strike|doubles|dobles|duplas|2\s*v\s*2|crew battle|friendlies|amistosos)\b/i;
const normalize = text => text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const eventName = text => normalize(text).replace(/(?:^|\s)(?:super )?smash bros ultimate$/, '').trim();

export function approvedVods(rows) {
  if (!Array.isArray(rows)) return [];
  return rows.filter(row => Array.isArray(row) && typeof row[0] === 'string' && videoId.test(row[0]) &&
    Object.hasOwn(vodChannels, row[1]) && typeof row[2] === 'string' && row[2].length <= 300 &&
    !otherFormats.test(row[2]));
}

export function mergeVods(...lists) {
  return [...new Map(lists.flatMap(approvedVods).map(row => [row[0], row])).values()];
}

function xmlText(text) {
  const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
  return text.replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (entity, name) => {
    if (name[0] !== '#') return named[name.toLowerCase()] ?? entity;
    const number = name[1].toLowerCase() === 'x' ? parseInt(name.slice(2), 16) : Number(name.slice(1));
    return number > 0 && number <= 0x10ffff ? String.fromCodePoint(number) : entity;
  });
}

export function parseYoutubeSearchPage(html) {
  const assigned = html.match(/(?:var ytInitialData\s*=|window\["ytInitialData"\]\s*=)\s*([\s\S]+?);?\s*<\/script>/)?.[1];
  const embedded = html.match(/<script\b[^>]*\bid=["']yt-initial-data["'][^>]*>([\s\S]*?)<\/script>/)?.[1];
  const data = JSON.parse(embedded ?? assigned ?? 'null');
  if (!data) throw new Error('YouTube did not return video results.');
  const items = [];
  const stack = [data];
  while (stack.length) {
    const node = stack.pop();
    if (!node || typeof node !== 'object') continue;
    const video = node.videoRenderer;
    if (video) {
      const owner = (video.ownerText ?? video.shortBylineText)?.runs
        ?.map(part => part.navigationEndpoint?.browseEndpoint?.browseId)
        .find(channel => Object.hasOwn(vodChannels, channel));
      const title = video.title?.runs?.map(part => part.text).join('') ?? video.title?.simpleText;
      items.push([video.videoId, owner, title]);
    }
    for (const child of Object.values(node).reverse()) {
      if (child && typeof child === 'object') stack.push(child);
    }
  }
  return mergeVods(items);
}

export function parseYoutubeApiResults(data) {
  return approvedVods((data?.items ?? []).map(item =>
    [item.id?.videoId, item.snippet?.channelId, xmlText(item.snippet?.title ?? '')]));
}

function roundKey(value) {
  const words = normalize(value);
  if (/\bgrand final(?:s)? reset\b|\breset\b/.test(words)) return 'grand reset';
  if (/\bgrand finals?\b|\bgran(?:des)? finales?\b/.test(words)) return 'grand final';
  const match = words.match(/\b(winners?|losers?)\s+(semi\s*finals?|semis|quarter\s*finals?|quarters|finals?|(?:round|r)\s*\d+)\b/);
  if (!match) return '';
  const round = match[2].replace(/\s/g, '');
  const key = round.startsWith('semi') ? 'semi' : round.startsWith('quarter') ? 'quarter' :
    round.startsWith('final') ? 'final' : round.match(/\d+$/)?.[0];
  return `${match[1].replace(/s$/, '')} ${key}`;
}

function titleParts(title) {
  const sides = title.replace(/\([^()]*\)/g, ' ').split(/\b(?:vs\.?|versus|contra)\s+/i);
  if (sides.length !== 2) return null;
  const right = sides[1].split(/\s+[-–—]\s+|\s+\|\s+(?=(?:winners?|losers?|grand|singles)\b)|\b(?:super )?smash (?:bros|ultimate)\b/i)[0];
  return {
    left: normalize(sides[0]),
    leftPlayer: normalize(sides[0].split(/\s+[|–—-]\s+|:\s+/).at(-1)),
    right: [right, right.split('|').at(-1)].map(normalize), round: roundKey(title),
  };
}

function matchesTitle(parts, set) {
  const event = eventName(set.event);
  if (!parts || !event || !parts.left.startsWith(event + ' ')) return false;
  const left = parts.left.slice(event.length).trim();
  const names = set.players.map(aliases => aliases.map(normalize).filter(Boolean));
  const ends = (text, name) => text === name || text.endsWith(' ' + name);
  const starts = (text, name) => text === name || text.startsWith(name + ' ');
  return names.some((group, i) => group.some(name => ends(left, name)) &&
    names[1 - i].some(name => parts.right.some(side => starts(side, name))));
}

export function findProfileVods(videos, sets) {
  return videos.flatMap(video => {
    const parts = titleParts(video[2]);
    const candidates = sets.filter(set => matchesTitle(parts, set) &&
      (!parts.round || !roundKey(set.round) || parts.round === roundKey(set.round)));
    if (!candidates.length) return [];
    const unique = candidates.length === 1 && parts?.round && parts.round === roundKey(candidates[0].round);
    const match = unique ? candidates[0] : undefined;
    return [{ video, event: candidates[0].event, at: candidates[0].at, match }];
  }).sort((a, b) => b.at - a.at);
}

export function findPlayerVods(videos, sets, aliases, { event, allowUnknownEvents } = {}) {
  const matches = findProfileVods(videos, sets);
  const linkedIds = new Set(matches.map(row => row.video[0]));
  const names = new Set(aliases.map(normalize).filter(Boolean));
  const eligibleEvents = [...new Map(sets.map(set => [eventName(set.event), set])).entries()]
    .sort(([a], [b]) => b.length - a.length);
  const unlinked = videos.flatMap(video => {
    if (linkedIds.has(video[0])) return [];
    const parts = titleParts(video[2]);
    if (!parts || ![parts.leftPlayer, ...parts.right].some(name => names.has(name))) return [];
    const known = eligibleEvents.find(([title]) => parts.left.startsWith(title + ' '))?.[1];
    if (event && !parts.left.startsWith(eventName(event) + ' ')) return [];
    if (!known && !allowUnknownEvents && !event) return [];
    return [{ video, event: known?.event ?? event ?? '', at: known?.at ?? 0 }];
  });
  return [...matches, ...unlinked].sort((a, b) => b.at - a.at);
}

export function findSetVod(videos, set) {
  const round = roundKey(set.round);
  if (!round) return undefined;
  const candidates = videos.filter(video => {
    const parts = titleParts(video[2]);
    return parts?.round === round && matchesTitle(parts, set);
  });
  return candidates.length === 1 ? candidates[0] : undefined;
}

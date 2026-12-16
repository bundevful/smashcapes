import assert from 'node:assert/strict';
import test from 'node:test';
import { approvedVods, findPlayerVods, findProfileVods, findSetVod, parseYoutubeApiResults, parseYoutubeSearchPage, vodChannels } from '../shared/vods.mjs';

const [vg, col, wal] = Object.keys(vodChannels);
const video = (id, title, channel = col) => [id, channel, title];
const fixture = { id: '1', event: 'Coliseo Smash: Fix 1001', players: [['Jushan'], ['HaruMaki']], round: 'Winners Round 3', at: 20 };
const searchRenderer = ([videoId, channelId, name]) => ({
  videoRenderer: {
    videoId, title: { runs: [{ text: name }] },
    ownerText: { runs: [{ navigationEndpoint: { browseEndpoint: { browseId: channelId } } }] },
  },
});

test('validates discovered video owners and excludes other formats', () => {
  const rows = [video('AAAAAAAAAAA', 'A & B vs. C'), video('BBBBBBBBBBB', 'A vs B | Squad Strike', vg),
    video('CCCCCCCCCCC', 'A vs B | Dobles', wal), video('DDDDDDDDDDD', 'A vs B', 'foreign')];
  const data = { contents: rows.map(searchRenderer) };
  assert.deepEqual(parseYoutubeSearchPage(`<script>var ytInitialData = ${JSON.stringify(data)};</script>`), [rows[0]]);
  assert.deepEqual(parseYoutubeSearchPage(`<script id="yt-initial-data" type="application/json">${JSON.stringify(data)}</script>`), [rows[0]]);
  assert.deepEqual(parseYoutubeApiResults({ items: rows.map(([videoId, channelId, title]) => ({
    id: { videoId }, snippet: { channelId, title: title.replace('&', '&amp;') },
  })) }), [rows[0]]);
  assert.equal(approvedVods([video('AAAAAAAAAAA', 'A vs B', 'foreign')]).length, 0);
});

test('links a set only when the event, both tags, and round agree', () => {
  const right = video('AAAAAAAAAAA', 'Coliseo Smash: Fix 1001 | HaruMaki vs Jushan | Winners Round 3 | Singles!');
  const wrongRound = video('BBBBBBBBBBB', 'Coliseo Smash: Fix 1001 | HaruMaki vs Jushan | Losers Round 3');
  const wrongEvent = video('CCCCCCCCCCC', 'Coliseo Smash: Fix 10010 | HaruMaki vs Jushan | Winners Round 3');
  const missingRound = video('DDDDDDDDDDD', 'Coliseo Smash: Fix 1001 | HaruMaki vs Jushan | Singles');
  assert.deepEqual(findSetVod([wrongRound, wrongEvent, missingRound, right], fixture), right);
  assert.deepEqual(findProfileVods([missingRound, right], [fixture]).map(row => row.match?.id), [undefined, '1']);
  assert.equal(findProfileVods([right], [fixture, { ...fixture, id: '2' }])[0].match, undefined);
});

test('discovers the two reported Gamer Guild replays without bundled links', () => {
  const sets = [
    { ...fixture, id: '110956420', event: 'Gamer Guild #4', players: [['Pepperoni'], ['Clover']], round: 'Winners Round 2' },
    { ...fixture, id: '110956534', event: 'Gamer Guild #4', players: [['Xente'], ['Skibidi']], round: 'Losers Round 1' },
  ];
  const data = { contents: [
    video('K08dDCMn2Rk', 'Gamer Guild #4: Pepperoni (Falco) Vs Clover (Pit) | Winners Round 2', wal),
    video('2qekVsCSoS8', 'Gamer Guild #4: Xente (Mii Brawler) Vs Skibidi (Incineroar) | Losers Round 1', wal),
  ].map(searchRenderer) };
  const discovered = parseYoutubeSearchPage(`<script>var ytInitialData = ${JSON.stringify(data)};</script>`);
  assert.deepEqual(findProfileVods([], sets), []);
  assert.deepEqual(findProfileVods(discovered, sets).map(row => row.match?.id), sets.map(set => set.id));
  assert.equal(findSetVod(discovered, sets[0])?.[0], 'K08dDCMn2Rk');
  assert.equal(findSetVod(discovered, sets[1])?.[0], '2qekVsCSoS8');
});

test('shows player-tagged uploads outside loaded history without assigning a set', () => {
  const older = video('AAAAAAAAAAA', 'Zenkoku Yosen - Santiago LOSERS SEMIS - Bros (Mario) Vs. Jushan (Steve) Smash Ultimate - SSBU', vg);
  const characterOnly = video('BBBBBBBBBBB', 'Gamer Guild #4: Toon (Steve) vs Clover (Jushan)', wal);
  const misleading = video('CCCCCCCCCCC', 'Jushan Cup - Toon (Steve) vs Clover (Pit)', wal);
  const eventOnly = video('DDDDDDDDDDD', 'Gamer Guild #4: Xente (Mii Brawler) Vs Skibidi (Incineroar) | Losers Round 1', wal);
  const rows = findPlayerVods([older, characterOnly, misleading], [], ['Jushan'], { allowUnknownEvents: true });
  assert.deepEqual(rows.map(row => [row.video[0], row.match]), [[older[0], undefined]]);
  assert.deepEqual(findPlayerVods([older, eventOnly], [], ['Xente'], { event: 'Gamer Guild #4' }).map(row => row.video[0]), [eventOnly[0]]);
  assert.deepEqual(findPlayerVods([older], [], ['Jushan'], { event: 'Gamer Guild #4' }), []);
  assert.deepEqual(findPlayerVods([older], [], ['Jushan']), []);
});

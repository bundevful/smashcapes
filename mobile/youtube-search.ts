import type { TrackRequest } from './page-refresh';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import { approvedVods, mergeChannelVods, parseYoutubeApiResults, parseYoutubeSearchPage } from '../shared/vods.mjs';
import type { Vod, VodPolicy } from '../shared/vods.mjs';
import { readCacheFile, writeCacheFile } from './cache-storage';

const web = Platform.OS === 'web';
const keyUrl = 'https://youtube.googleapis.com/youtube/v3/search';
const lookupCache = 'vod-search-v6';
export type VodQuery = string | { text: string; channel: string };
const entries = new Map<string, { at: number; videos: Vod[] }>();
const pending = new Map<string, Promise<Vod[]>>();
let writes = Promise.resolve();
const loaded = readCacheFile(lookupCache).then(raw => {
  if (!raw) return;
  for (const [query, row] of JSON.parse(raw) as [string, { at: number; videos: Vod[] }][]) {
    if (typeof query === 'string' && Number.isFinite(row?.at)) entries.set(query, { at: row.at, videos: row.videos });
  }
}).catch(() => {});

let webKey = '';
const listeners = new Set<() => void>();
function changeKey(key: string) {
  webKey = key.trim();
  listeners.forEach(listener => listener());
}
if (web) void readCacheFile('youtube-key').then(key => {
  if (!webKey && key) changeKey(key);
}).catch(() => {});
const subscribe = (callback: () => void) => {
  listeners.add(callback);
  return () => { listeners.delete(callback); };
};
const getKey = () => webKey;

export function useYouTubeKey() {
  return useSyncExternalStore(subscribe, getKey, () => '');
}

export async function saveYouTubeKey(key: string) {
  const value = key.trim();
  await writeCacheFile('youtube-key', value || null);
  changeKey(value);
}

function cacheSearch(query: string, videos: Vod[]) {
  entries.delete(query);
  entries.set(query, { at: Date.now(), videos });
  if (entries.size > 40) entries.delete(entries.keys().next().value!);
  writes = writes.then(() => writeCacheFile(lookupCache, JSON.stringify([...entries]))).catch(() => {});
}

async function search(query: VodQuery, key: string, refreshSince: number, policy: VodPolicy): Promise<Vod[]> {
  await loaded;
  const text = typeof query === 'string' ? query : query.text;
  const channel = typeof query === 'string' ? '' : query.channel;
  const cacheKey = JSON.stringify([text.toLowerCase(), channel, policy.game, Object.keys(policy.channels), policy.requireGameTag, policy.sharedGames]);
  const filterChannel = (rows: Vod[]) => channel ? rows.filter(video => video[1] === channel) : rows;
  const existing = entries.get(cacheKey);
  if (existing && existing.at >= refreshSince && Date.now() - existing.at < (existing.videos.length ? 60 * 60_000 : 15 * 60_000)) {
    return approvedVods(existing.videos, policy);
  }
  const waiting = pending.get(cacheKey);
  if (waiting) return waiting;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);
  const encoded = encodeURIComponent(text);
  async function fromPage(url: string) {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': 'Mozilla/5.0', 'Accept-Language': 'en-US,en;q=0.9' },
    });
    if (!response.ok) throw new Error('YouTube search is unavailable.');
    return parseYoutubeSearchPage(await response.text(), policy);
  }

  const task = (async () => {
    let videos: Vod[];
    if (web) {
      const params = new URLSearchParams({ key, q: text, part: 'snippet', type: 'video', maxResults: '50' });
      if (channel) params.set('channelId', channel);
      const url = `${keyUrl}?${params}`;
      const response = await fetch(url, { signal: controller.signal });
      if (!response.ok) throw new Error('YouTube search is unavailable.');
      videos = filterChannel(parseYoutubeApiResults(await response.json(), policy));
      if (!videos.length && !channel) {
        const channels = await Promise.allSettled(Object.keys(policy.channels).map(async channelId => {
          const scoped = await fetch(`${url}&channelId=${channelId}`, { signal: controller.signal });
          if (!scoped.ok) throw new Error('YouTube channel search is unavailable.');
          return parseYoutubeApiResults(await scoped.json(), policy).filter(video => video[1] === channelId);
        }));
        videos = mergeChannelVods(policy, ...channels.flatMap(result => result.status === 'fulfilled' ? [result.value] : []));
      }
    } else if (channel) {
      videos = filterChannel(await fromPage(`https://www.youtube.com/channel/${channel}/search?query=${encoded}`));
    } else {
      // Channel search can surface older uploads that the wider search omits.
      videos = await fromPage(`https://www.youtube.com/results?search_query=${encoded}`).catch(() => []);
      if (!videos.length) {
        const channels = await Promise.allSettled(Object.keys(policy.channels).map(async channel => {
          const rows = await fromPage(`https://www.youtube.com/channel/${channel}/search?query=${encoded}`);
          return rows.filter(video => video[1] === channel);
        }));
        if (channels.every(result => result.status === 'rejected')) throw new Error('YouTube search is unavailable.');
        videos = mergeChannelVods(policy, ...channels.flatMap(result => result.status === 'fulfilled' ? [result.value] : []));
      }
    }
    cacheSearch(cacheKey, videos);
    return videos;
  })().catch(err => {
    if (existing?.videos.length) return approvedVods(existing.videos, policy);
    throw err;
  }).finally(() => {
    pending.delete(cacheKey);
    clearTimeout(timeout);
  });
  pending.set(cacheKey, task);
  return task;
}

export function useVodSearch(queries: VodQuery[], active: boolean, policy: VodPolicy, refreshSince = 0, track: TrackRequest) {
  const key = useYouTubeKey();
  const searchKey = JSON.stringify([queries.filter(Boolean), policy]);
  const [result, setResult] = useState<{ query: string; videos: Vod[]; loading: boolean; error: boolean }>({
    query: '', videos: [], loading: false, error: false,
  });
  useEffect(() => {
    const [terms, scopedPolicy] = JSON.parse(searchKey) as [VodQuery[], VodPolicy];
    if (!active || !terms.length || !Object.keys(scopedPolicy.channels).length || (web && !key)) return;
    let current = true;
    let failures = 0;
    const discovered: Vod[][] = [];
    setResult(previous => ({ query: searchKey, videos: previous.query === searchKey ? previous.videos : [],
      loading: true, error: false }));
    const jobs = terms.map(async term => {
      try {
        discovered.push(await search(term, key, refreshSince, scopedPolicy));
        if (current) setResult({ query: searchKey, videos: mergeChannelVods(scopedPolicy, ...discovered), loading: true, error: false });
      } catch {
        failures++;
      }
    });
    const completion = Promise.all(jobs).then(() => {
      if (failures === terms.length) throw new Error('Could not load VODs.');
    });
    void track(completion).then(update, update);
    function update() {
      if (!current) return;
      setResult(previous => ({
        query: searchKey,
        videos: failures === terms.length ? previous.videos : mergeChannelVods(scopedPolicy, ...discovered),
        loading: false, error: failures === terms.length,
      }));
    }
    return () => { current = false; };
  }, [active, key, searchKey, refreshSince]);

  return result.query === searchKey ? result : { videos: [], loading: active && !!queries.length && !!Object.keys(policy.channels).length && (!web || !!key), error: false };
}

import { useEffect, useState } from 'react';
import type { GameKey } from '../shared/games.mjs';
import { fallbackVodPolicy, readVodPolicies } from '../shared/vods.mjs';
import type { VodPolicy } from '../shared/vods.mjs';
import { readCacheFile, writeCacheFile } from './cache-storage';
import { vodChannelsUrl } from './fighter-catalog';

type Snapshot = { at: number; document: unknown };
const cacheKey = 'vod-channels-v1';
const lifetime = 60 * 60_000;
let snapshot: Snapshot | undefined;
let pending: Promise<void> | undefined;
const ready = readCacheFile(cacheKey).then(raw => {
  if (!raw) return;
  const cached = JSON.parse(raw) as Snapshot;
  readVodPolicies(cached.document);
  if (Number.isFinite(cached.at)) snapshot = cached;
}).catch(() => {});

function policyFor(game: GameKey): VodPolicy {
  return (snapshot && readVodPolicies(snapshot.document)[game]) ?? fallbackVodPolicy(game);
}

async function loadChannels(refreshSince: number) {
  await ready;
  if (snapshot && snapshot.at >= refreshSince && Date.now() - snapshot.at < lifetime) return;
  if (pending) return pending;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 9000);
  pending = fetch(vodChannelsUrl, { signal: controller.signal, cache: 'no-cache' }).then(async response => {
    if (!response.ok) throw new Error('Could not refresh the VOD channel catalog.');
    const document: unknown = await response.json();
    readVodPolicies(document);
    snapshot = { at: Date.now(), document };
    await writeCacheFile(cacheKey, JSON.stringify(snapshot)).catch(() => {});
  }).finally(() => {
    clearTimeout(timeout);
    pending = undefined;
  });
  return pending;
}

export function useVodChannels(game: GameKey, active: boolean, refreshSince = 0) {
  const [state, setState] = useState<{ policy: VodPolicy; resolved: boolean }>(() => ({ policy: policyFor(game), resolved: !!snapshot }));
  useEffect(() => {
    if (!active) return;
    let current = true;
    const prepare = async () => {
      await ready;
      if (current && snapshot) setState({ policy: policyFor(game), resolved: true });
      await loadChannels(refreshSince).catch(() => {});
      if (current) setState({ policy: policyFor(game), resolved: true });
    };
    void prepare();
    return () => { current = false; };
  }, [game, active, refreshSince]);
  return state.policy.game === game
    ? { policy: state.policy, loading: active && !state.resolved }
    : { policy: policyFor(game), loading: active && !snapshot };
}

import { defaultGame } from '../shared/games.mjs';
import type { GameKey } from '../shared/games.mjs';
import { useCallback, useEffect, useRef, useState } from 'react';
import { readCacheFile, writeCacheFile } from './cache-storage';
import { fetchLibraryIndex, libraryPublicationUrl, readLibraryPublication } from './fighter-catalog';
import type { LibraryEntry, LibraryIndex, LibraryPublication } from './fighter-catalog';

const cacheKey = 'fighter-library-v1';
const downloads = new Map<string, Promise<unknown>>();

function download<T>(key: string, read: () => Promise<T>) {
  const existing = downloads.get(key);
  if (existing) return existing as Promise<T>;
  const request = read().then(async data => {
    await writeCacheFile(key, JSON.stringify(data)).catch(() => {});
    return data;
  }).finally(() => { downloads.delete(key); });
  downloads.set(key, request);
  return request;
}

async function readJson(url: string): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (response.status === 404 && url.endsWith('/pplus/index.json')) return { schemaVersion: 1 };
    if (!response.ok) throw new Error(`The catalog host returned HTTP ${response.status}.`);
    return await response.json() as unknown;
  } finally {
    clearTimeout(timer);
  }
}

function useCatalogResource<T>(key: string | undefined, read: (() => Promise<T>) | undefined, decode: (value: unknown) => T) {
  const [result, setResult] = useState<{ key: string; data?: T; loading?: boolean; error?: string }>();
  const pending = useRef('');
  const readers = useRef({ read, decode });
  readers.current = { read, decode };

  const load = useCallback(async (useCache: boolean, current: () => boolean) => {
    const { read, decode } = readers.current;
    if (!key || !read || pending.current === key) return;
    pending.current = key;
    const update = (patch: Omit<NonNullable<typeof result>, 'key'>) => {
      if (current()) setResult(previous => ({ ...(previous?.key === key ? previous : {}), key, ...patch }));
    };
    update({ loading: true, error: undefined });
    try {
      if (useCache) {
        const snapshot = await readCacheFile(key).catch(() => null);
        if (snapshot) {
          try { update({ data: decode(JSON.parse(snapshot)) }); return; }
          catch { /* Recover from an invalid cache entry. */ }
        }
      }
      update({ data: await download(key, read) });
    } catch (error) {
      update({ error: error instanceof Error ? error.message : 'Catalog request failed.' });
      if (!useCache) throw error;
    } finally {
      if (pending.current === key) pending.current = '';
      update({ loading: false });
    }
  }, [key]);

  const generation = useRef(0);
  useEffect(() => {
    const request = ++generation.current;
    void load(true, () => generation.current === request);
    return () => {
      generation.current++;
      if (pending.current === key) pending.current = '';
    };
  }, [key, load]);

  return {
    ...(result?.key === key ? result : undefined),
    refresh: () => {
      const request = generation.current;
      return load(false, () => generation.current === request);
    },
  };
}

export function useFighterCatalog(active: boolean, game: GameKey = defaultGame) {
  const enabled = useRef(false);
  if (active) enabled.current = true;
  return useCatalogResource<LibraryIndex>(enabled.current ? (game === defaultGame ? cacheKey : `${cacheKey}-${game}`) : undefined, () => fetchLibraryIndex(readJson, game), value => {
    const snapshot = value as LibraryIndex;
    if (!Array.isArray(snapshot?.categories) || !Array.isArray(snapshot.entries) || !Array.isArray(snapshot.fighterProfiles)) {
      throw new Error('Invalid cached catalog.');
    }
    return snapshot;
  });
}

export function useLibraryPublication(entry: LibraryEntry | undefined) {
  const read = entry ? () => readJson(libraryPublicationUrl(entry)).then(value => readLibraryPublication(value, entry)) : undefined;
  const key = entry ? `publication-${entry.game ? entry.game + '-' : ''}${entry.type}-${entry.id}${entry.type === 'tier-board' || entry.type === 'guide' ? '-v2' : ''}` : undefined;
  return useCatalogResource<LibraryPublication>(key, read, value => {
    const document = value as LibraryPublication;
    if (document?.type !== entry?.type) throw new Error('Invalid cached publication.');
    return document;
  });
}

export type FighterCatalogState = ReturnType<typeof useFighterCatalog>;

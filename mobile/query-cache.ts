import type { Request } from '../shared/startgg.mjs';
import { readCacheFile, writeCacheFile } from './cache-storage';

export type CacheSelector = Record<string, Record<string, unknown> | true>;
export type CachedRequest = Request & {
  uncached: Request;
  invalidate: (selectors: CacheSelector) => Promise<void>;
  close: (erase?: boolean) => Promise<void>;
};

type Entry = { key: string; query: string; variables: Record<string, unknown>; data: unknown };
type Query = Pick<Entry, 'query' | 'variables'>;
type Pending = Query & { task: Promise<unknown> };
const capacity = 7_500_000;
const queryName = (query: string) => /^\s*query\s+(\w+)/.exec(query)?.[1] ?? '';

export function createQueryCache(scope: string, fetchData: Request): CachedRequest {
  const entries = new Map<string, Entry>();
  const inflight = new Map<string, Pending>();
  let closed = false;
  let writes = Promise.resolve();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const ready = readCacheFile(scope).then(raw => {
    if (!raw) return;
    try {
      for (const entry of JSON.parse(raw) as Entry[]) entries.set(entry.key, entry);
    } catch {
      entries.clear();
    }
  });

  function publish(data: string | null) {
    writes = writes.then(() => writeCacheFile(scope, data)).catch(() => {});
    return writes;
  }

  function schedule() {
    if (timer) return;
    timer = setTimeout(() => {
      timer = undefined;
      const serialized: string[] = [];
      let length = 0;
      for (const entry of [...entries.values()].reverse()) {
        const line = JSON.stringify(entry);
        if (length + line.length > capacity) break;
        length += line.length;
        serialized.push(line);
      }
      void publish(`[${serialized.reverse().join(',')}]`);
    }, 1000);
  }

  const request: Request = async (query, variables) => {
    await ready;
    const operation = queryName(query);
    if (closed) throw new Error('This account is disconnected.');
    if (!operation) return fetchData(query, variables);
    const key = JSON.stringify([query, variables]);
    const pending = inflight.get(key);
    if (pending) return pending.task;
    const old = entries.get(key);
    if (old) {
      entries.delete(key);
      entries.set(key, old);
      return old.data;
    }
    const task = fetchData(query, variables).then(data => {
      if (!closed && inflight.get(key)?.task === task) {
        entries.set(key, { key, query: operation, variables, data });
        if (entries.size > 600) entries.delete(entries.keys().next().value ?? '');
        schedule();
      }
      return data;
    }).finally(() => {
      if (inflight.get(key)?.task === task) inflight.delete(key);
    });
    inflight.set(key, { query: operation, variables, task });
    return task;
  };

  return Object.assign(request, {
    uncached(query: string, variables: Record<string, unknown>) {
      if (closed) return Promise.reject(new Error('This account is disconnected.'));
      return fetchData(query, variables);
    },
    async invalidate(selectors: CacheSelector) {
      await ready;
      function matches(entry: Query) {
        const match = selectors[entry.query];
        return match === true || (match && Object.entries(match).every(([field, value]) => entry.variables[field] === value));
      }
      for (const [key, entry] of entries) if (matches(entry)) entries.delete(key);
      for (const [key, entry] of inflight) if (matches(entry)) inflight.delete(key);
      schedule();
    },
    async close(erase = false) {
      closed = true;
      await ready;
      clearTimeout(timer);
      if (erase) await publish(null);
    },
  });
}

import { createContext, useContext, useEffect, useRef, useState } from 'react';
import type { MutableRefObject } from 'react';

type Refresh = () => Promise<unknown>;
export const PageRefresh = createContext<MutableRefObject<Refresh | null> | null>(null);

export function usePageRefresh(active: boolean, refresh: Refresh) {
  const slot = useContext(PageRefresh);
  const callback = useRef(refresh);
  callback.current = refresh;
  useEffect(() => {
    if (!slot || !active) return;
    const run = () => callback.current();
    slot.current = run;
    return () => { if (slot.current === run) slot.current = null; };
  }, [active, slot]);
}

// An effect-driven page reload finishes when its new request settles, not when React schedules it.
export function useReload() {
  const [revision, setRevision] = useState(0);
  const pending = useRef<{ promise: Promise<void>; resolve: () => void; reject: (error: unknown) => void; count: number; failed: boolean } | null>(null);
  useEffect(() => () => {
    pending.current?.resolve();
    pending.current = null;
  }, []);

  function reload() {
    if (!pending.current) {
      let resolve!: () => void;
      let reject!: (error: unknown) => void;
      const promise = new Promise<void>((done, fail) => { resolve = done; reject = fail; });
      pending.current = { promise, resolve, reject, count: 0, failed: false };
      setRevision(value => value + 1);
    }
    return pending.current.promise;
  }

  function track<T>(request: Promise<T>) {
    const current = pending.current;
    if (current) {
      current.count++;
      function finish(failed: boolean) {
        if (!current || pending.current !== current) return;
        current.failed ||= failed;
        if (--current.count > 0) return;
        pending.current = null;
        if (current.failed) current.reject(new Error('Refresh failed.'));
        else current.resolve();
      }
      void request.then(() => finish(false), () => finish(true));
    }
    return request;
  }
  return { revision, reload, track };
}

export type TrackRequest = ReturnType<typeof useReload>['track'];

export function useRefreshIndicator(page: unknown) {
  const refresh = useRef<Refresh | null>(null);
  const [status, setStatus] = useState<'loading' | 'updated' | 'failed'>();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const operation = useRef(0);
  useEffect(() => {
    setStatus(undefined);
    return () => {
      operation.current++;
      clearTimeout(timer.current);
    };
  }, [page]);

  async function run() {
    const action = refresh.current;
    if (!action || status === 'loading') return;
    clearTimeout(timer.current);
    const id = ++operation.current;
    setStatus('loading');
    let next: 'updated' | 'failed' = 'updated';
    try { await action(); } catch { next = 'failed'; }
    if (operation.current !== id) return;
    if (refresh.current !== action) {
      setStatus(undefined);
      return;
    }
    setStatus(next);
    timer.current = setTimeout(() => setStatus(undefined), next === 'updated' ? 1600 : 3200);
  }
  return { refresh, status, run };
}

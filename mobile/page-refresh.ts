import { createContext, useContext, useEffect, useRef } from 'react';
import type { MutableRefObject } from 'react';

export const PageRefresh = createContext<MutableRefObject<(() => void) | null> | null>(null);

export function usePageRefresh(active: boolean, refresh: () => void) {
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

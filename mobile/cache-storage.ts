const prefix = 'smashcapes.data.';

export async function readCacheFile(scope: string): Promise<string | null> {
  if (typeof window === 'undefined') return null;
  try { return window.localStorage.getItem(prefix + scope); } catch { return null; }
}

export async function writeCacheFile(scope: string, data: string | null) {
  if (typeof window === 'undefined') return;
  if (data) window.localStorage.setItem(prefix + scope, data);
  else window.localStorage.removeItem(prefix + scope);
}

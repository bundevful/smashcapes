export type Credentials = {
  accessToken: string;
  refreshToken?: string;
  expiresAt?: number;
  cacheScope?: string;
};

const key = 'smashcapes.account';
export async function restoreCredentials(): Promise<Credentials | null> {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(key);
    return raw ? JSON.parse(raw) as Credentials : null;
  } catch {
    return null;
  }
}
export async function persistCredentials(credentials: Credentials | null) {
  if (typeof window === 'undefined') return;
  if (credentials) window.sessionStorage.setItem(key, JSON.stringify(credentials));
  else window.sessionStorage.removeItem(key);
}

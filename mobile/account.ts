import { createStartggClient } from '../shared/startgg.mjs';
import type { Request } from '../shared/startgg.mjs';
import { persistCredentials } from './credentials';
import type { Credentials } from './credentials';
import { createQueryCache } from './query-cache';
import type { CachedRequest } from './query-cache';

const configuredUrl = process.env.EXPO_PUBLIC_AUTH_URL?.trim().replace(/\/+$/, '') ||
  'https://smashcapes-auth.4leaf-clover-bun.workers.dev';
export const hasOAuthGateway = /^https:\/\//i.test(configuredUrl) ||
  /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/i.test(configuredUrl);

export type OAuthAttempt = { authorize: string; ticket: string; expiresAt: number };

async function gateway<T>(path: string, credential?: string, signal?: AbortSignal): Promise<T> {
  if (!hasOAuthGateway) throw new Error('Account linking needs a configured Smashcapes authorization service.');
  const response = await fetch(`${configuredUrl}/auth/${path}`, {
    method: 'POST', signal,
    headers: { accept: 'application/json', ...(credential ? { authorization: `Bearer ${credential}` } : {}) },
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? 'Could not reach the authorization service.');
  return result as T;
}

export const beginConnection = (signal?: AbortSignal) => gateway<OAuthAttempt>('start', undefined, signal);
export const pollConnection = (ticket: string, signal: AbortSignal) =>
  gateway<Credentials | { pending: true }>('result', ticket, signal);

export function createAccountRequest(initial: Credentials): CachedRequest & { accessToken: () => Promise<string> } {
  let credentials = initial;
  let request = createStartggClient(credentials.accessToken);
  let refreshing: Promise<void> | null = null;
  async function accessToken() {
    if (credentials.refreshToken && (credentials.expiresAt ?? 0) <= Date.now() + 60_000) {
      refreshing ??= gateway<Credentials>('refresh', credentials.refreshToken).then(async result => {
        credentials = { ...result, cacheScope: initial.cacheScope };
        await persistCredentials(credentials);
        request = createStartggClient(result.accessToken);
      }).finally(() => { refreshing = null; });
      await refreshing;
    }
    return credentials.accessToken;
  }
  const network: Request = async (query, variables) => {
    await accessToken();
    return request(query, variables);
  };
  return Object.assign(createQueryCache(initial.cacheScope ?? 'legacy', network), { accessToken });
}

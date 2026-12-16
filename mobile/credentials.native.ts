import * as SecureStore from 'expo-secure-store';
import type { Credentials } from './credentials';

const key = 'smashcapes.account';
const oldKey = 'smashcapes.startgg.token';
const options = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };

export async function restoreCredentials(): Promise<Credentials | null> {
  const raw = await SecureStore.getItemAsync(key, options);
  if (raw) return JSON.parse(raw) as Credentials;
  const existing = await SecureStore.getItemAsync(oldKey, options);
  return existing ? { accessToken: existing } : null;
}
export async function persistCredentials(credentials: Credentials | null) {
  if (credentials) await SecureStore.setItemAsync(key, JSON.stringify(credentials), options);
  else await SecureStore.deleteItemAsync(key, options);
  await SecureStore.deleteItemAsync(oldKey, options);
}

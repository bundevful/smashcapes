import { Linking } from 'react-native';
import type { Release } from '../shared/releases.mjs';

export async function installUpdate(release: Release, _progress: (message: string) => void) {
  await Linking.openURL(release.page);
}

export async function installSettings() {}

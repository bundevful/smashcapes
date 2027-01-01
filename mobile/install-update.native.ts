import { Platform, Linking } from 'react-native';
import { File, FileMode } from 'expo-file-system';
import * as Files from 'expo-file-system/legacy';
import { startActivityAsync } from 'expo-intent-launcher';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex } from '@noble/hashes/utils.js';
import type { Release } from '../shared/releases.mjs';
import appConfig from '../app.json';

async function verify(file: File, release: Release) {
  if (file.size !== release.size) throw new Error('The APK download is incomplete.');
  const hash = sha256.create();
  const handle = file.open(FileMode.ReadOnly);
  try {
    let remaining = file.size;
    while (remaining) {
      const chunk = await handle.readBytes(Math.min(remaining, 512 * 1024));
      if (!chunk.length) throw new Error('The APK download is incomplete.');
      hash.update(chunk);
      remaining -= chunk.length;
    }
  } finally {
    handle.close();
  }
  if ('sha256:' + bytesToHex(hash.digest()) !== release.digest) throw new Error('The APK checksum does not match GitHub.');
}

export async function installUpdate(release: Release, progress: (message: string) => void) {
  if (Platform.OS !== 'android') return Linking.openURL(release.page);
  const path = Files.cacheDirectory + 'smashcapes-update.apk';
  await Files.deleteAsync(path, { idempotent: true });
  try {
    const download = Files.createDownloadResumable(release.url, path, {}, ({ totalBytesWritten }) => {
      progress(`Downloading… ${Math.min(100, Math.floor(100 * totalBytesWritten / release.size))}%`);
    });
    const result = await download.downloadAsync();
    if (result?.status !== 200) throw new Error('Could not download the update.');
    progress('Verifying APK…');
    await verify(new File(path), release);
  } catch (error) {
    await Files.deleteAsync(path, { idempotent: true }).catch(() => {});
    throw error;
  }
  progress('Confirm the update in Android.');
  await startActivityAsync('android.intent.action.VIEW', {
    data: await Files.getContentUriAsync(path), type: 'application/vnd.android.package-archive', flags: 1,
  });
}

export function installSettings() {
  return startActivityAsync('android.settings.MANAGE_UNKNOWN_APP_SOURCES', {
    data: 'package:' + appConfig.expo.android.package,
  });
}

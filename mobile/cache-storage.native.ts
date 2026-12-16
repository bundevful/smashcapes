import * as Files from 'expo-file-system/legacy';

const directory = `${Files.documentDirectory}startgg-cache/`;
const filename = (scope: string) => `${directory}${scope}.json`;

export async function readCacheFile(scope: string): Promise<string | null> {
  const target = filename(scope);
  try { return await Files.readAsStringAsync(target); } catch {
    try { return await Files.readAsStringAsync(`${target}.bak`); } catch { return null; }
  }
}

export async function writeCacheFile(scope: string, data: string | null) {
  const target = filename(scope);
  if (!data) {
    await Files.deleteAsync(target, { idempotent: true });
    await Files.deleteAsync(`${target}.bak`, { idempotent: true });
    await Files.deleteAsync(`${target}.tmp`, { idempotent: true });
    return;
  }
  await Files.makeDirectoryAsync(directory, { intermediates: true });
  const temporary = `${target}.tmp`;
  await Files.writeAsStringAsync(temporary, data);
  if ((await Files.getInfoAsync(target)).exists) {
    await Files.deleteAsync(`${target}.bak`, { idempotent: true });
    await Files.moveAsync({ from: target, to: `${target}.bak` });
  }
  await Files.moveAsync({ from: temporary, to: target });
}

const repository = 'https://github.com/bundevful/smashcapes/releases';
export const latestReleaseUrl = 'https://api.github.com/repos/bundevful/smashcapes/releases/latest';
const versionPattern = /^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/;
const minimumMarker = /^<!-- smashcapes:min-version=(\d+\.\d+\.\d+) -->$/m;

function compare(a, b) {
  const left = a.split('.').map(Number);
  const right = b.split('.').map(Number);
  return left[0] - right[0] || left[1] - right[1] || left[2] - right[2];
}

export function readRelease(raw, installed) {
  const tag = raw?.tag_name;
  const version = typeof tag === 'string' && tag.startsWith('v') ? tag.slice(1) : '';
  if (!versionPattern.test(version) || !versionPattern.test(installed) || raw.draft || raw.prerelease) {
    throw new Error('Invalid release metadata.');
  }
  if (compare(version, installed) <= 0) return null;
  const name = `Smashcapes-${tag}-android-arm64.apk`;
  const url = `${repository}/download/${tag}/${name}`;
  const asset = Array.isArray(raw.assets) && raw.assets.find(item => item?.name === name && item.state === 'uploaded');
  if (!asset || asset.browser_download_url !== url || !/^sha256:[a-f0-9]{64}$/.test(asset.digest) ||
      !Number.isSafeInteger(asset.size) || asset.size < 1 || asset.size > 250_000_000) {
    throw new Error('The Android release is missing a verifiable APK.');
  }
  const body = typeof raw.body === 'string' ? raw.body.replace(/\r\n/g, '\n') : '';
  const minimum = minimumMarker.exec(body)?.[1];
  const required = !!minimum && versionPattern.test(minimum) && compare(minimum, version) <= 0 && compare(installed, minimum) < 0;
  return { version, required, notes: body.replace(minimumMarker, '').trim(), url, size: asset.size, digest: asset.digest,
    page: `${repository}/tag/${tag}` };
}

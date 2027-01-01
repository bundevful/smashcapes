import assert from 'node:assert/strict';
import test from 'node:test';
import { readRelease } from '../shared/releases.mjs';

function release(tag = 'v1.10.0', body = 'New tier lists') {
  const name = `Smashcapes-${tag}-android-arm64.apk`;
  return { tag_name: tag, body, assets: [{
    name, state: 'uploaded', size: 32_000_000, digest: 'sha256:' + 'b'.repeat(64),
    browser_download_url: `https://github.com/bundevful/smashcapes/releases/download/${tag}/${name}`,
  }] };
}

test('offers only newer stable releases and compares numeric version components', () => {
  assert.equal(readRelease(release(), '1.9.9').required, false);
  assert.equal(readRelease(release(), '1.10.0'), null);
  assert.equal(readRelease(release(), '2.0.0'), null);
  assert.throws(() => readRelease(release('v1.2.0-rc.1'), '1.1.0'));
  assert.throws(() => readRelease({ ...release(), draft: true }, '1.1.0'));
});

test('only blocks versions below the declared minimum and hides the marker from notes', () => {
  const raw = release('v1.10.0', 'New tier lists\r\n<!-- smashcapes:min-version=1.2.0 -->');
  const update = readRelease(raw, '1.1.0');
  assert.equal(update.required, true);
  assert.equal(update.notes, 'New tier lists');
  assert.equal(readRelease(raw, '1.2.0').required, false);
  assert.equal(readRelease(release('v1.3.0', '<!-- smashcapes:min-version=2.0.0 -->'), '1.1.0').required, false);
});

test('rejects missing checksums, incorrect APK paths and incomplete uploads', () => {
  for (const fields of [{ digest: null }, { browser_download_url: 'https://example.org/evil.apk' }, { state: 'new' }, { size: 0 }]) {
    const raw = release();
    Object.assign(raw.assets[0], fields);
    assert.throws(() => readRelease(raw, '1.1.0'));
  }
});

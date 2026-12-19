import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { setImmediate } from 'node:timers/promises';
import test from 'node:test';

const cacheUrl = new URL('../mobile/query-cache.ts', import.meta.url);
const resolver = registerHooks({ resolve(specifier, context, nextResolve) {
  return nextResolve(context.parentURL === cacheUrl.href && specifier === './cache-storage'
    ? './cache-storage.ts' : specifier, context);
} });
const { createQueryCache } = await import(cacheUrl.href).finally(() => resolver.deregister());

test('refresh invalidates only matching requests and keeps the replacement request deduplicated', async () => {
  const calls = [];
  const request = createQueryCache('test', (query, variables) => new Promise(resolve => {
    calls.push({ query, variables, resolve });
  }));
  const profile = 'query Profile { player { id } }';
  const event = 'query Event { event { id } }';

  try {
    const stale = request(profile, { id: '1' });
    const otherProfile = request(profile, { id: '2' });
    const originalEvent = request(event, {});
    await setImmediate();
    await request.invalidate({ Profile: { id: '1' } });
    const fresh = request(profile, { id: '1' });
    const joinedEvent = request(event, {});
    await setImmediate();
    assert.equal(calls.length, 4);

    calls[0].resolve('stale');
    await stale;
    const joinedProfile = request(profile, { id: '1' });
    await setImmediate();
    assert.equal(calls.length, 4);

    calls[1].resolve('other player');
    calls[2].resolve('event');
    calls[3].resolve('fresh');
    assert.deepEqual(await Promise.all([fresh, joinedProfile, originalEvent, joinedEvent, otherProfile]),
      ['fresh', 'fresh', 'event', 'event', 'other player']);
    assert.equal(await request(profile, { id: '1' }), 'fresh');
    assert.equal(await request(profile, { id: '2' }), 'other player');
    assert.equal(await request(event, {}), 'event');
    assert.equal(calls.length, 4);
  } finally {
    await request.close();
  }
});

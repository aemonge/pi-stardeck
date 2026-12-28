import assert from 'node:assert/strict';
import test from 'node:test';

import {
  lazyPackagesConfigured,
  lazyPackagesStatus,
  reduceLazyPackages,
} from '../src/lazy-packages.ts';

test('configured reads a non-empty lazyPackages list and nothing else', () => {
  assert.equal(lazyPackagesConfigured({ lazyPackages: ['pi-lazy-packages'] }), true);
  assert.equal(lazyPackagesConfigured({ lazyPackages: [] }), false);
  assert.equal(lazyPackagesConfigured({ lazyPackages: 'pi-lazy-packages' }), false);
  assert.equal(lazyPackagesConfigured({}), false);
  assert.equal(lazyPackagesConfigured(undefined), false);
});

test('status vocabulary: loading, N failed, everything else is silence', () => {
  assert.equal(lazyPackagesStatus('loading a, b, c…'), 'loading');
  assert.equal(lazyPackagesStatus('2 failed'), 'errors');
  assert.equal(lazyPackagesStatus('0 failed'), undefined);
  assert.equal(lazyPackagesStatus('ready'), undefined);
  assert.equal(lazyPackagesStatus(undefined), undefined);
});

test('session_start resets: configured loads, unconfigured stays silent', () => {
  assert.equal(
    reduceLazyPackages('loaded', { type: 'session_start', configured: true }),
    'loading',
  );
  assert.equal(
    reduceLazyPackages('errors', { type: 'session_start', configured: false }),
    undefined,
  );
});

test('resources_discover turns loading into loaded and leaves the rest alone', () => {
  assert.equal(reduceLazyPackages('loading', { type: 'resources_discover' }), 'loaded');
  assert.equal(
    reduceLazyPackages(undefined, { type: 'resources_discover' }),
    undefined,
  );
  assert.equal(reduceLazyPackages('errors', { type: 'resources_discover' }), 'errors');
});

test('status events: errors stick, loading wins, silence keeps the state', () => {
  assert.equal(
    reduceLazyPackages('loading', { type: 'status', text: '1 failed' }),
    'errors',
  );
  assert.equal(
    reduceLazyPackages('loaded', { type: 'status', text: undefined }),
    'loaded',
  );
  assert.equal(
    reduceLazyPackages('loaded', { type: 'status', text: 'loading x' }),
    'loading',
  );
  assert.equal(
    reduceLazyPackages('loading', { type: 'status', text: '0 failed' }),
    'loading',
  );
  assert.equal(
    reduceLazyPackages(undefined, { type: 'status', text: 'loading x' }),
    'loading',
  );
});

test('a reload replays green then blue', () => {
  const start = reduceLazyPackages(undefined, {
    type: 'session_start',
    configured: true,
  });
  const loaded = reduceLazyPackages(start, { type: 'resources_discover' });
  const again = reduceLazyPackages(loaded, { type: 'session_start', configured: true });
  assert.deepEqual([start, loaded, again], ['loading', 'loaded', 'loading']);
});

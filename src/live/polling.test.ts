import assert from 'node:assert/strict';
import test from 'node:test';
import { POLL_MS, QUIET_POLL_MS, WAITING_POLL_MS, pollDelay } from './polling.ts';

const NOW = 1_800_000_000;
const market = (more: Partial<{ version: 1 | 2; finalized: boolean; state: 'open' | 'paused' | 'proposed' | 'final'; closesAt: number }> = {}) =>
  ({ version: 2 as const, finalized: false, state: 'open' as const, closesAt: NOW + 3600, ...more });
const final = (version: 1 | 2 = 2) => market({ version, finalized: true, state: 'final', closesAt: NOW - 86_400 });

test('the lists are read every 20 s while a market is open for trading', () => {
  assert.equal(pollDelay(false, [final(1), market()], 0, NOW, false), POLL_MS);
  // A paused market can resume, and its quotes still move.
  assert.equal(pollDelay(false, [market({ state: 'paused' })], 0, NOW, false), POLL_MS);
  // Before the first answer the page keeps the short wait.
  assert.equal(pollDelay(false, undefined, 0, NOW, false), POLL_MS);
});

test('a market that only waits for its result is read every two minutes', () => {
  assert.equal(pollDelay(false, [final(), market({ closesAt: NOW - 60 })], 0, NOW, false), WAITING_POLL_MS);
  assert.equal(pollDelay(false, [market({ state: 'proposed' })], 0, NOW, false), WAITING_POLL_MS);
});

test('with every market final the lists are read every five minutes', () => {
  assert.equal(pollDelay(false, [final(1), final(2)], 0, NOW, false), QUIET_POLL_MS);
  assert.equal(pollDelay(false, [], 0, NOW, false), QUIET_POLL_MS);
});

test('an open v1 market counts only while the page sells on v1', () => {
  const open = market({ version: 1 });
  assert.equal(pollDelay(false, [open], 0, NOW, true), POLL_MS);
  assert.equal(pollDelay(false, [open], 0, NOW, false), WAITING_POLL_MS);
});

test('after a failed read the wait doubles, up to five minutes', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 9].map(failures => pollDelay(true, [market()], failures, NOW, false)), [40_000, 80_000, 160_000, 300_000, 300_000, 300_000]);
  // A first failure counted late still waits longer than a healthy poll.
  assert.equal(pollDelay(true, undefined, 0, NOW, false), 40_000);
});

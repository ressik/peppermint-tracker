import test from 'node:test';
import assert from 'node:assert/strict';
import { accessCommand, readAccess } from '../src/lib/giftAccess.ts';

test('legacy tags use the scan result and support both manual actions', async () => {
  const old = { unlockAt: 1700000000000 };
  assert.equal(await readAccess(old, async () => 'open'), true);
  assert.equal(await readAccess(old, async () => 'locked'), false);
  assert.equal(await readAccess(old, async () => 'missing'), undefined);
  const lock = accessCommand(old, 'lock');
  assert.deepEqual(lock, { action: 'schedule', unlockAt: null });
  assert.equal(await readAccess(lock), false);
  const unlock = accessCommand(lock, 'unlock');
  assert.deepEqual(unlock, { action: 'schedule', unlockAt: 1 });
  assert.equal(await readAccess(unlock), true);
});

test('explicit server state takes priority and missing state is never reported as locked', async () => {
  assert.equal(await readAccess({}), undefined);
  for (const unlocked of [true, false]) {
    const state = { unlocked, unlockAt: 123 };
    assert.equal(await readAccess(state), unlocked);
    for (const action of ['lock', 'unlock'])
      assert.deepEqual(accessCommand(state, action), { action });
  }
});

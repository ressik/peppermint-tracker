import test from 'node:test';
import assert from 'node:assert/strict';
import { getFirestore } from 'firebase-admin/firestore';
import { qrGifts } from './index.js';

const parent = (email) => ({
  uid: email,
  token: { email, email_verified: true, firebase: { sign_in_provider: 'google.com' } },
});
const first = parent('first@example.com');
const second = parent('second@example.com');
const run = (data, auth) => qrGifts.run({ data, auth });
const denied = { code: 'permission-denied' };

function setup(t, household) {
  const previous = process.env.QR_GIFT_PARENT_EMAILS;
  process.env.QR_GIFT_PARENT_EMAILS = 'first@example.com, Second@example.com';
  t.after(() => {
    if (previous === undefined) delete process.env.QR_GIFT_PARENT_EMAILS;
    else process.env.QR_GIFT_PARENT_EMAILS = previous;
  });
  const db = getFirestore();
  const docs = new Map();
  if (household) docs.set('qrGifts/household', household);
  const snapshot = (path) => ({ data: () => structuredClone(docs.get(path)) });
  t.mock.method(db, 'doc', (path) => ({ path, get: async () => snapshot(path) }));
  t.mock.method(db, 'runTransaction', (fn) =>
    fn({
      get: async (ref) => snapshot(ref.path),
      set: (ref, data) => docs.set(ref.path, structuredClone(data)),
      delete: (ref) => docs.delete(ref.path),
    }),
  );
  let time = 100000;
  t.mock.method(Date, 'now', () => time);
  return (value) => {
    time = value;
  };
}

test('Anonymous scans only reveal the current recipient while manually unlocked', async (t) => {
  const clock = setup(t);
  const change = (action, revision, fields) => run({ action, revision, ...fields }, first);
  const gift = { recipient: 'Macy', description: 'Private details' };
  const {
    gifts: [printed],
  } = await change('add', 0, gift);
  const { code } = printed;
  assert.match(code, /^[0-9a-f]{32}$/);
  const scan = () => run({ action: 'scan', code });
  assert.deepEqual(await scan(), { status: 'locked' });
  assert.deepEqual(await run({ action: 'scan', code: '1' }), { status: 'missing' });
  await assert.rejects(change('delete', 0, { code }), { code: 'aborted' });
  await change('edit', 1, { ...gift, code, recipient: 'Kayla' });
  await assert.rejects(run({ action: 'unlock', revision: 2 }), denied);
  await assert.rejects(change('schedule', 2, { unlockAt: 1 }), { code: 'invalid-argument' });
  clock(101000);
  assert.deepEqual(await scan(), { status: 'locked' });
  assert.equal((await change('unlock', 2)).unlocked, true);
  assert.deepEqual(await scan(), { status: 'open', recipient: 'Kayla' });
  await assert.rejects(change('lock', 2), { code: 'aborted' });
  assert.equal((await change('lock', 3)).unlocked, false);
  assert.deepEqual(await scan(), { status: 'locked' });
  await change('delete', 4, { code });
  assert.deepEqual(await scan(), { status: 'missing' });
});

test('Workshop access requires an approved, verified Google account', async (t) => {
  setup(t);
  const list = (auth) => run({ action: 'list' }, auth);
  assert.deepEqual(await run({ action: 'authMode' }), { google: true });
  await assert.rejects(list(), denied);
  await assert.rejects(list(parent('other@example.com')), denied);
  await assert.rejects(list({ ...first, token: { ...first.token, email_verified: false } }), denied);
  await assert.rejects(list({
    ...first,
    token: { ...first.token, firebase: { sign_in_provider: 'password' } },
  }), denied);
  await assert.rejects(run({ action: 'login', password: 'old-password' }, { uid: 'anonymous' }), denied);
  await list(first);
  await list(second);
});

test('Both parents can manage a previously printed tag using its original code', async (t) => {
  const code = '1234567890abcdef1234567890abcdef';
  const gift = { code, number: 7, recipient: 'Macy', description: 'Private details' };
  setup(t, { gifts: [gift], next: 8, unlocked: true, revision: 12 });
  for (const auth of [first, second]) {
    assert.deepEqual(await run({ action: 'list' }, auth), {
      gifts: [gift], unlocked: true, revision: 12,
    });
  }
  await run({ action: 'edit', revision: 12, ...gift, recipient: 'Kayla' }, second);
  assert.deepEqual((await run({ action: 'list' }, first)).gifts, [{ ...gift, recipient: 'Kayla' }]);
  assert.deepEqual(await run({ action: 'scan', code }), { status: 'open', recipient: 'Kayla' });
});

test('Legacy schedules stay locked even after the old deadline', async (t) => {
  const code = 'a'.repeat(32);
  const clock = setup(t, { gifts: [{ code, recipient: 'Kim' }], revision: 1, unlockAt: 101000 });
  const { unlocked } = await run({ action: 'list' }, first);
  assert.equal(unlocked, false);
  clock(102000);
  assert.deepEqual(await run({ action: 'scan', code }), { status: 'locked' });
  await run({ action: 'unlock', revision: 1 }, first);
  assert.deepEqual(await run({ action: 'scan', code }), { status: 'open', recipient: 'Kim' });
});

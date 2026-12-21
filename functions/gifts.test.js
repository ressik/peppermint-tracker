import test from 'node:test';
import assert from 'node:assert/strict';
import { getFirestore } from 'firebase-admin/firestore';
import { moderate, qrGifts } from './index.js';

const password = 'test-only-parent-password';
const run = (data, uid) => qrGifts.run({ data, auth: uid ? { uid } : undefined });
const denied = { code: 'permission-denied' };

function setup(t) {
  process.env.MODERATION_PASSWORD = password;
  const db = getFirestore();
  const docs = new Map();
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

test('Anonymous scans only reveal the current recipient at the server deadline', async (t) => {
  const clock = setup(t);
  const { token } = await run({ action: 'login', password }, 'parent');
  const change = (action, revision, fields) => run({ action, revision, token, ...fields }, 'parent');
  const gift = { recipient: 'Macy', description: 'Private details' };
  const {
    gifts: [first],
  } = await change('add', 0, gift);
  const { code } = first;
  assert.match(code, /^[0-9a-f]{32}$/);
  const scan = () => run({ action: 'scan', code });
  assert.deepEqual(await scan(), { status: 'locked', remaining: null });
  assert.deepEqual(await run({ action: 'scan', code: '1' }), { status: 'missing' });
  await assert.rejects(change('delete', 0, { code }), { code: 'aborted' });
  await change('edit', 1, { ...gift, code, recipient: 'Kayla' });
  await change('schedule', 2, { unlockAt: 101000 });
  clock(100999);
  assert.deepEqual(await scan(), { status: 'locked', remaining: 1 });
  clock(101000);
  assert.deepEqual(await scan(), { status: 'open', recipient: 'Kayla' });
  await change('schedule', 3, { unlockAt: null });
  assert.deepEqual(await scan(), { status: 'locked', remaining: null });
  await change('delete', 4, { code });
  assert.deepEqual(await scan(), { status: 'missing' });
});

test('Parent access requires a password, matching session, and unexpired token', async (t) => {
  const clock = setup(t);
  const login = () => run({ action: 'login', password }, 'parent');
  await assert.rejects(run({ action: 'list' }), denied);
  await assert.rejects(run({ action: 'list' }, 'parent'), denied);
  for (let i = 0; i < 5; i++)
    await assert.rejects(run({ action: 'login', password: 'wrong' }, 'child'), denied);
  await assert.rejects(login(), { code: 'resource-exhausted' });
  clock(160001);
  const { token } = await login();
  await assert.rejects(run({ action: 'list', token }, 'child'), denied);
  await run({ action: 'logout', token }, 'parent');
  await assert.rejects(run({ action: 'list', token }, 'parent'), denied);
  const next = await login();
  clock(160001 + next.duration);
  await assert.rejects(run({ action: 'delete', token: next.token }, 'parent'), denied);
});

test('The same password opens both dashboards but sessions stay separate', async (t) => {
  setup(t);
  const auth = { uid: 'parent' };
  const gallery = await moderate.run({ auth, data: { action: 'unlock', password } });
  const gifts = await run({ action: 'login', password }, auth.uid);
  await assert.rejects(run({ action: 'list', token: gallery.token }, auth.uid), denied);
  await assert.rejects(moderate.run({ auth, data: { action: 'lock', token: gifts.token } }), denied);
  await run({ action: 'list', token: gifts.token }, auth.uid);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { getFirestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { moderate, cleanupRemoved } from './index.js';

const auth = { uid: 'participant' };
const id = 'A'.repeat(20);
const data = { action: 'delete', kind: 'photos', id };
const root = 'seasons/2026/';
const denied = { code: 'permission-denied' };
const password = 'test-only-secret-value';

function setup(t, photo = { isSteal: false }) {
  process.env.MODERATION_PASSWORD = password;
  let state;
  const writes = [];
  const tx = {
    get: async ref => ({ data: () => ref.path.startsWith(root + 'photos/') ? photo : state, exists: true, get: () => 'author' }),
    set: (_, value, options) => { state = options?.merge ? { ...state, ...value } : value; },
    update: (ref, fields) => writes.push([ref.path, fields]),
    delete: ref => {
      if (ref.path === root + 'settings/moderation') state = undefined;
      else writes.push(ref.path);
    },
    create: (ref, value) => writes.push([ref.path, value]),
  };
  t.mock.method(getFirestore(), 'runTransaction', fn => fn(tx));
  return writes;
}

const unlock = () => moderate.run({ auth, data: { action: 'unlock', password } });
const remove = token => moderate.run({ auth, data: { ...data, token } });

test('Only the unlocked tab can delete, for five minutes without renewal', async (t) => {
  const writes = setup(t);
  let now = 1000000;
  t.mock.method(Date, 'now', () => now);
  await assert.rejects(moderate.run({ data }), denied);
  await assert.rejects(remove('fake'), denied);
  const { token, duration } = await unlock();
  assert.equal(duration, 300000);
  await assert.rejects(remove('fake'), denied);
  await assert.rejects(moderate.run({ auth: { uid: 'other' }, data: { ...data, token } }), denied);
  await assert.rejects(moderate.run({ auth, data: { ...data, token, kind: 'devices' } }), { code: 'invalid-argument' });
  await assert.rejects(moderate.run({ auth, data: { ...data, token, id: '../settings/owner' } }), { code: 'invalid-argument' });
  assert.deepEqual(writes, []);
  now += 299999;
  for (const kind of ['photos', 'comments']) {
    await moderate.run({ auth, data: { ...data, token, kind } });
    assert.deepEqual(writes.splice(0), [
      root + kind + '/' + id, [root + 'removed/' + kind + '_' + id, { uid: 'author' }],
    ]);
  }
  now++;
  await assert.rejects(remove(token), denied);
});

test('New unlock and manual lock both revoke existing access', async t => {
  setup(t);
  const old = await unlock();
  const { token } = await unlock();
  await assert.rejects(remove(old.token), denied);
  await moderate.run({ auth, data: { action: 'lock', token } });
  await assert.rejects(remove(token), denied);
});

test('A short configured secret fails before comparison and 16 characters work', async t => {
  setup(t);
  const attempt = password => moderate.run({ auth, data: { action: 'unlock', password } });
  process.env.MODERATION_PASSWORD = password.slice(0, 15);
  await assert.rejects(attempt(password.slice(0, 15)), { code: 'failed-precondition' });
  process.env.MODERATION_PASSWORD = password.slice(0, 16);
  assert.equal((await attempt(password.slice(0, 16))).duration, 300000);
});

test('Five wrong passwords trigger a cooldown', async t => {
  setup(t);
  for (let i = 0; i < 5; i++) {
    await assert.rejects(moderate.run({ auth, data: { action: 'unlock', password: 'wrong' } }), denied);
  }
  await assert.rejects(unlock(), { code: 'resource-exhausted' });
});

test('Photo cleanup removes both sizes, reactions and comments. Comment cleanup keeps replies', async t => {
  const files = [], queries = [], removed = [], markers = [];
  t.mock.method(getStorage(), 'bucket', () => ({
    file: path => ({ delete: async opts => {
      assert.equal(opts.ignoreNotFound, true);
      files.push(path);
    } }),
  }));
  const db = getFirestore();
  t.mock.method(db, 'collection', path => ({
    where(field, op, value) {
      queries.push([path, field, op, value]);
      let empty = false;
      return { limit: () => ({ get: async () => {
        if (empty) return { empty };
        empty = true;
        return { docs: [{ ref: path, id, get: () => 'author' }] };
      } }) };
    },
  }));
  t.mock.method(db, 'batch', () => ({
    delete: ref => removed.push(ref),
    set: ref => markers.push(ref.path),
    commit: async () => {},
  }));
  const run = kind => cleanupRemoved.run({ params: { key: kind + '_' + id }, data: { get: () => 'author' } });
  await run('comments');
  assert.deepEqual(queries.splice(0), [[root + 'commentReactions', 'commentId', '==', id]]);
  assert.deepEqual(files, []);
  await run('photos');
  assert.deepEqual(files, ['photo.jpg','thumb.jpg'].map(f => root + 'photos/author/' + id + '/' + f));
  assert.deepEqual(queries, ['photoReactions', 'comments'].map(k => [root + k, 'photoId', '==', id]));
  assert.deepEqual(removed, ['commentReactions', 'photoReactions', 'comments'].map(k => root + k));
  assert.deepEqual(markers, [root + 'removed/comments_' + id]);
});

test('Admin edits caption, type and location and clears coordinates for fun posts', async t => {
  t.mock.method(Date, 'now', () => Date.parse('2026-12-23T12:00:00Z'));
  const writes = setup(t);
  const { token } = await unlock();
  const location = { isSteal: true, address: '1 Test St, West Jordan, UT 84081',
    latitude: 40.6, longitude: -112 };
  const edit = changes => moderate.run({ auth, data: {
    action: 'edit', token, id, ...location, ...changes,
  } });
  await edit({ uid: 'different', createdAt: 1, caption: 'changed' });
  const correction = { address: '2 Test St, West Jordan, UT 84081', latitude: 40.61 };
  await edit(correction);
  await edit({ isSteal: false });
  const path = root + 'photos/' + id;
  assert.deepEqual(writes, [
    [path, { ...location, caption: 'changed' }],
    [path, { ...location, ...correction }],
    [path, { isSteal: false, address: '', latitude: null, longitude: null }],
  ]);
});

test('Invalid locations and expired or missing admin access cannot edit posts', async t => {
  const writes = setup(t);
  let now = 100000;
  t.mock.method(Date, 'now', () => now);
  const { token } = await unlock();
  const edit = changes => moderate.run({ auth, data: {
    action: 'edit', token, id, isSteal: true, address: 'Test', latitude: 40, longitude: -112, ...changes,
  } });
  for (const changes of [{ id: '../settings' }, { address: ' ' }, { address: 'A'.repeat(301) },
    { isSteal: 'false' }, { latitude: null }, { latitude: 91 }, { longitude: -181 }, { longitude: NaN }]) {
    await assert.rejects(edit(changes), { code: 'invalid-argument' });
  }
  await assert.rejects(edit({ token: undefined }), denied);
  now += 300000;
  await assert.rejects(edit({}), denied);
  assert.deepEqual(writes, []);
});

test('Caption-only edits preserve location and require an active admin session', async t => {
  const writes = setup(t);
  let now = 100000;
  t.mock.method(Date, 'now', () => now);
  const { token } = await unlock();
  const edit = caption => moderate.run({ auth, data: { action: 'edit', token, id, caption } });
  for (const invalid of [null, 42, {}, 'a'.repeat(2001)]) {
    await assert.rejects(edit(invalid), { code: 'invalid-argument' });
  }
  await edit('  Praeters for the win with some help  ');
  await edit('a'.repeat(2000));
  await edit('');
  now += 300000;
  await assert.rejects(edit('expired'), denied);
  const path = root + 'photos/' + id;
  assert.deepEqual(writes, [
    [path, { caption: 'Praeters for the win with some help' }],
    [path, { caption: 'a'.repeat(2000) }],
    [path, { caption: '' }],
  ]);
});

test('The cutoff blocks new steals but preserves captions and existing steal corrections', async t => {
  const cutoff = Date.parse('2026-12-24T17:00:00Z');
  let now = cutoff - 1;
  t.mock.method(Date, 'now', () => now);
  const photo = { isSteal: false };
  const writes = setup(t, photo);
  const { token } = await unlock();
  const edit = changes => moderate.run({ auth, data: { action: 'edit', token, id, ...changes } });
  const steal = { isSteal: true, address: '1 Test St', latitude: 40, longitude: -112 };
  await edit(steal);
  now = cutoff;
  await assert.rejects(edit(steal), { code: 'failed-precondition' });
  now++;
  await assert.rejects(edit({ ...steal, caption: 'Late' }), { code: 'failed-precondition' });
  await edit({ caption: 'Fun' });
  photo.isSteal = true;
  await edit(steal);
  assert.deepEqual(writes.map(([, fields]) => fields), [steal, { caption: 'Fun' }, steal]);
});

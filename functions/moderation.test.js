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

function setup(t) {
  process.env.MODERATION_PASSWORD = password;
  let state;
  const writes = [];
  const tx = {
    get: async () => ({ data: () => state, exists: true, get: () => 'author' }),
    set: (_, value, options) => { state = options?.merge ? { ...state, ...value } : value; },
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

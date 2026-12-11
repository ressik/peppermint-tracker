import test from 'node:test';
import assert from 'node:assert/strict';
import { getFirestore } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { newPeppermintMessage, newPeppermintPhoto } from './index.js';

for (const [trigger, path] of [[newPeppermintPhoto, '/'], [newPeppermintMessage, '/chat']]) {
  test('Private notification to other devices for ' + path, async t => {
    const batches = [];
    const expired = [];
    const docs = Array.from({length: 502}, (_, i) => ({
      id: String(i),
      get: () => 'device-' + i,
      ref: {delete: async () => expired.push(i)},
    }));
    t.mock.method(getFirestore(), 'collection', name => {
      assert.equal(name, 'seasons/2026/devices');
      return {get: async () => ({docs})};
    });
    t.mock.method(getMessaging(), 'sendEachForMulticast', async ({tokens, data}) => {
      batches.push(tokens.length);
      assert.equal(data.path, path);
      assert(!tokens.includes('device-0'));
      assert(!JSON.stringify(data).includes('private message'));
      return {responses: tokens.map(token => token === 'device-3'
        ? {success: false, error: {code: 'messaging/registration-token-not-registered'}}
        : {success: true})};
    });
    await trigger.run({id: 'test', data: {get: key => key === 'uid' ? '0' : 'private message'}});
    assert.deepEqual(batches, [500, 1]);
    assert.deepEqual(expired, [3]);
  });
}

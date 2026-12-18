import test from 'node:test';
import assert from 'node:assert/strict';
import { streetAddress, lookupAddress, suggestFromPin } from '../src/lib/postLocation.ts';

const suffix = ', West Jordan, UT 84081';

test('full street survives editing and the city appears once', async t => {
  const street = '1234 W 9000 S';
  assert.equal(streetAddress(street + suffix), street);
  t.mock.method(globalThis, 'fetch', async () => Response.json([{ lat: '40', lon: '-112' }]));
  for (const ending of ['', suffix, ', West Jordan, Utah 84081']) {
    assert.equal((await lookupAddress(street + ending)).location.address, street + suffix);
  }
});

test('a house number alone cannot create a new pin', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', () => assert.fail('unexpected lookup'));
  await assert.rejects(lookupAddress('1234' + suffix), /street name/);
  assert.equal(fetch.mock.callCount(), 0);
});

test('pin lookup rejects different numbers, missing streets and other cities', async t => {
  const address = { house_number: '1234', road: 'Test St', city: 'West Jordan', postcode: '84081' };
  t.mock.method(globalThis, 'fetch', async () => Response.json({ address }));
  const suggest = () => suggestFromPin('1234' + suffix, 40, -112);
  assert.equal(await suggest(), '1234 Test St' + suffix);
  address.house_number = '1236';
  assert.equal(await suggest(), null);
  address.house_number = '1234';
  address.city = 'Other';
  assert.equal(await suggest(), null);
  address.city = 'West Jordan';
  delete address.road;
  assert.equal(await suggest(), null);
});

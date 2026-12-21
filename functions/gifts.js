import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { getFirestore } from 'firebase-admin/firestore';
import { defineSecret } from 'firebase-functions/params';
import { HttpsError, onCall } from 'firebase-functions/v2/https';

const password = defineSecret('QR_GIFTS_PASSWORD');
const digest = (value) => createHash('sha256').update(value).digest();
const denied = () => new HttpsError('permission-denied', 'Parent sign-in required.');
const invalid = () => new HttpsError('invalid-argument', 'Check the gift details or date.');
const duration = 30 * 60 * 1000;

function field(value, max) {
  if (typeof value !== 'string' || !value.trim() || value.length > max) throw invalid();
  return value.trim();
}

// One household. Firestore rules deny all browser access to these documents.
export const qrGifts = onCall({ maxInstances: 3, secrets: [password] }, async ({ data, auth }) => {
  const db = getFirestore();
  const list = db.doc('qrGifts/household');
  const { action, code } = data ?? {};
  if (action === 'scan') {
    if (typeof code !== 'string' || !/^[0-9a-f]{32}$/.test(code)) return { status: 'missing' };
    const state = (await list.get()).data();
    const gift = state?.gifts.find((item) => item.code === code);
    if (!gift) return { status: 'missing' };
    const now = Date.now();
    if (!state.unlockAt || now < state.unlockAt) {
      return { status: 'locked', remaining: state.unlockAt ? state.unlockAt - now : null };
    }
    return { status: 'open', recipient: gift.recipient };
  }

  if (!auth?.uid) throw denied();
  const session = db.doc('qrGiftSessions/' + auth.uid);
  const attempts = db.doc('qrGifts/attempts');
  const result = await db.runTransaction(async (tx) => {
    const now = Date.now();
    let login = {};
    if (action === 'login') {
      const limits = (await tx.get(attempts)).data() ?? {};
      if (now < limits.retryAt) throw new HttpsError('resource-exhausted', 'Wait one minute.');
      const secret = password.value();
      if (!secret || secret.length < 16)
        throw new HttpsError('failed-precondition', 'Configure the parent password.');
      if (
        typeof data.password !== 'string' ||
        data.password.length > 1024 ||
        !timingSafeEqual(digest(secret), digest(data.password))
      ) {
        const count = now - limits.last < 60000 ? limits.count + 1 : 1;
        tx.set(attempts, { count, last: now, retryAt: count >= 5 ? now + 60000 : 0 });
        return null;
      }
      login = { token: randomBytes(32).toString('hex'), duration };
    } else {
      const saved = (await tx.get(session)).data();
      if (
        !(saved?.expires > now) ||
        typeof data.token !== 'string' ||
        digest(data.token).toString('hex') !== saved.hash
      )
        throw denied();
      if (action === 'logout') {
        tx.delete(session);
        return true;
      }
    }

    const state = (await tx.get(list)).data() ?? { gifts: [], next: 1, unlockAt: null, revision: 0 };
    if (action === 'login') {
      tx.delete(attempts);
      tx.set(session, { hash: digest(login.token).toString('hex'), expires: now + duration });
    } else if (action !== 'list') {
      if (state.revision !== data.revision) throw new HttpsError('aborted', 'Refresh the gift list.');
      if (action === 'schedule') {
        const time = data.unlockAt;
        if (time !== null && (!Number.isSafeInteger(time) || time <= 0 || time > 8640000000000000))
          throw invalid();
        state.unlockAt = time;
      } else if (action === 'add' || action === 'edit' || action === 'delete') {
        const index = state.gifts.findIndex((item) => item.code === code);
        if (action !== 'add' && index < 0) throw invalid();
        if (action === 'delete') state.gifts.splice(index, 1);
        else {
          const fields = {
            recipient: field(data.recipient, 60),
            description: field(data.description, 160),
          };
          if (action === 'edit') Object.assign(state.gifts[index], fields);
          else {
            if (state.gifts.length >= 500) throw new HttpsError('out-of-range', 'Gift list full.');
            state.gifts.unshift({
              ...fields,
              code: randomBytes(16).toString('hex'),
              number: state.next++,
            });
          }
        }
      } else throw invalid();
      state.revision++;
      tx.set(list, state);
    }
    return { ...login, gifts: state.gifts, unlockAt: state.unlockAt, revision: state.revision };
  });
  if (!result) throw denied();
  return result;
});

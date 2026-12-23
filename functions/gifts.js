import { randomBytes } from 'node:crypto';
import { getFirestore } from 'firebase-admin/firestore';
import { defineString } from 'firebase-functions/params';
import { HttpsError, onCall } from 'firebase-functions/v2/https';

const parentEmails = defineString('QR_GIFT_PARENT_EMAILS');
const denied = () => new HttpsError('permission-denied', 'Parent sign-in required.');
const invalid = () => new HttpsError('invalid-argument', 'Check the gift details.');

function field(value, max) {
  if (typeof value !== 'string' || !value.trim() || value.length > max) throw invalid();
  return value.trim();
}

// One household. Firestore rules deny all browser access to these documents.
export const qrGifts = onCall({ maxInstances: 3 }, async ({ data, auth }) => {
  const { action, code } = data ?? {};
  if (action === 'authMode') return { google: true };
  const db = getFirestore();
  const list = db.doc('qrGifts/household');
  if (action === 'scan') {
    if (typeof code !== 'string' || !/^[0-9a-f]{32}$/.test(code)) return { status: 'missing' };
    const state = (await list.get()).data();
    const gift = state?.gifts.find((item) => item.code === code);
    if (!gift) return { status: 'missing' };
    // Legacy schedules have no manual unlock flag and stay locked.
    if (state.unlocked !== true) return { status: 'locked' };
    return { status: 'open', recipient: gift.recipient };
  }

  const token = auth?.token;
  if (
    token?.firebase?.sign_in_provider !== 'google.com' ||
    token.email_verified !== true ||
    typeof token.email !== 'string' ||
    !token.email
  ) throw denied();
  const allowed = (parentEmails.value() ?? '').toLowerCase().split(',').map((email) => email.trim());
  if (!allowed.includes(token.email.toLowerCase())) throw denied();

  return db.runTransaction(async (tx) => {
    const state = (await tx.get(list)).data() ?? { gifts: [], next: 1, unlocked: false, revision: 0 };
    if (action !== 'list') {
      if (state.revision !== data.revision) throw new HttpsError('aborted', 'Refresh the gift list.');
      if (action === 'unlock' || action === 'lock') {
        state.unlocked = action === 'unlock';
        delete state.unlockAt;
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
    return { gifts: state.gifts, unlocked: state.unlocked === true, revision: state.revision };
  });
});

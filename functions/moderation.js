import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { adminPassword as password } from './adminPassword.js';
import { getFirestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { onDocumentCreated } from 'firebase-functions/v2/firestore';

import { gameEnded } from './gameTime.js';

const season = 'seasons/2026';
const denied = () => new HttpsError('permission-denied', 'Owner sign-in required.');

const digest = value => createHash('sha256').update(value).digest();
const duration = 5 * 60 * 1000;

export const moderate = onCall({ maxInstances: 2, secrets: [password] }, async ({ auth, data }) => {
  if (!auth?.uid) throw denied();
  const db = getFirestore();
  const session = db.doc(season + '/settings/moderation');
  const result = await db.runTransaction(async (tx) => {
    const state = (await tx.get(session)).data() ?? {};
    const now = Date.now();
    if (data?.action === 'unlock') {
      if (now < state.retryAt) {
        throw new HttpsError('resource-exhausted', 'Please wait a minute before trying again.');
      }
      const secret = password.value();
      if (!secret || secret.length < 16) {
        throw new HttpsError('failed-precondition', 'Configure a longer admin password.');
      }
      if (typeof data.password !== 'string' || data.password.length > 1024 ||
          !timingSafeEqual(digest(data.password), digest(secret))) {
        const failures = now - state.lastFailure < 60000 ? state.failures + 1 : 1;
        tx.set(session, { failures, lastFailure: now, retryAt: failures >= 5 ? now + 60000 : 0 },
          { merge: true });
        return false; // Commit the failed attempt before rejecting the request.
      }
      const token = randomBytes(32).toString('hex');
      tx.set(session, { uid: auth.uid, hash: digest(token).toString('hex'), expires: now + duration });
      return { token, duration };
    }

    if (state.uid !== auth.uid || !(state.expires > now) || typeof data?.token !== 'string' ||
        digest(data.token).toString('hex') !== state.hash) throw denied();
    if (data.action === 'lock') {
      tx.delete(session);
      return true;
    }
    const { action, kind, id } = data ?? {};
    if (typeof id !== 'string' || !/^[a-zA-Z0-9]{20}$/.test(id)) {
      throw new HttpsError('invalid-argument', 'Invalid post or comment ID.');
    }
    if (action === 'edit') {
      const changes = {};
      if ('caption' in data) {
        if (typeof data.caption !== 'string' || data.caption.length > 2000) {
          throw new HttpsError('invalid-argument', 'Invalid caption.');
        }
        changes.caption = data.caption.trim();
      }
      if ('isSteal' in data || !('caption' in data)) {
        const { isSteal, address, latitude, longitude } = data;
        if (typeof isSteal !== 'boolean' || (isSteal && (
          typeof address !== 'string' || !address.trim() || address.length > 300 ||
          !Number.isFinite(latitude) || Math.abs(latitude) > 90 ||
          !Number.isFinite(longitude) || Math.abs(longitude) > 180
        ))) {
          throw new HttpsError('invalid-argument', 'Invalid post type or location.');
        }
        Object.assign(changes, isSteal
          ? { isSteal, address: address.trim(), latitude, longitude }
          : { isSteal, address: '', latitude: null, longitude: null });
      }
      const target = db.doc(season + '/photos/' + id);
      const post = await tx.get(target);
      if (!post.exists) throw new HttpsError('not-found', 'Post removed.');
      if (changes.isSteal && !post.data().isSteal && gameEnded()) {
        throw new HttpsError('failed-precondition', 'The heist has ended. Fun posts cannot become steals.');
      }
      tx.update(target, changes);
      return true;
    }
    if (action !== 'delete' || !['photos', 'comments'].includes(kind)) {
      throw new HttpsError('invalid-argument', 'Invalid deletion target.');
    }
    const target = db.doc(`${season}/${kind}/${id}`);
    const item = await tx.get(target);
    if (item.exists) {
      tx.delete(target);
      // Reserve the ID permanently so old replies and cleanup cannot affect a new post.
      tx.create(db.doc(`${season}/removed/${kind}_${id}`), { uid: item.get('uid') });
    }
    return true;
  });
  if (!result) throw denied();
  return result;
});

// Process small batches so retries can safely resume after a partial cleanup.
async function removeRelated(db, kind, field, id) {
  const query = db.collection(season + '/' + kind).where(field, '==', id).limit(100);
  while (true) {
    const page = await query.get();
    if (page.empty) return;
    const batch = db.batch();
    for (const row of page.docs) {
      batch.delete(row.ref);
      if (kind === 'comments') {
        // Each removed comment triggers its own reaction cleanup.
        batch.set(db.doc(season + '/removed/comments_' + row.id), { uid: row.get('uid') });
      }
    }
    await batch.commit();
  }
}

export const cleanupRemoved = onDocumentCreated(
  { document: season + '/removed/{key}', retry: true, maxInstances: 2 },
  async ({ params, data }) => {
    const [kind, id] = params.key.split('_');
    const db = getFirestore();
    if (kind === 'comments') {
      return removeRelated(db, 'commentReactions', 'commentId', id);
    }
    if (kind !== 'photos') return;
    const bucket = getStorage().bucket();
    const prefix = [season, 'photos', data.get('uid'), id].join('/');
    await Promise.all([
      bucket.file(prefix + '/photo.jpg').delete({ ignoreNotFound: true }),
      bucket.file(prefix + '/thumb.jpg').delete({ ignoreNotFound: true }),
      removeRelated(db, 'photoReactions', 'photoId', id),
      removeRelated(db, 'comments', 'photoId', id),
    ]);
  },
);

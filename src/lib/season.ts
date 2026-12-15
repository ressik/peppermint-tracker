import { getAuth, signInAnonymously, connectAuthEmulator } from 'firebase/auth';
import {
  collection,
  connectFirestoreEmulator,
  doc,
  getFirestore,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { connectStorageEmulator, getStorage } from 'firebase/storage';
import { useEffect, useState } from 'react';
import { app } from './firebase';
import type { Photo, Comment, PhotoReaction, CommentReaction } from './types';

export const season = 'seasons/2026';
export const db = getFirestore(app);
export const storage = getStorage(app);
const auth = getAuth(app);

export const emulate = process.env.NEXT_PUBLIC_FIREBASE_EMULATORS === 'true';
if (emulate && typeof window !== 'undefined') {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8180);
  connectStorageEmulator(storage, '127.0.0.1', 9199);
}

// Capture the restored session before any feed creates a new anonymous user.
let restoredSession: Promise<boolean> | undefined;
export function hadSessionOnArrival() {
  restoredSession ??= auth.authStateReady().then(() => !!auth.currentUser);
  return restoredSession;
}

// Multiple components may mount before Firebase restores the browser session.
let signingIn: Promise<string> | undefined;
export async function identity() {
  await hadSessionOnArrival();
  if (auth.currentUser) return auth.currentUser.uid;
  signingIn ??= signInAnonymously(auth)
    .then((result) => result.user.uid)
    .finally(() => {
      signingIn = undefined;
    });
  return signingIn;
}

type Feeds = {
  photos: Photo;
  comments: Comment;
  photoReactions: PhotoReaction;
  commentReactions: CommentReaction;
};

export function records(name: keyof Feeds | 'devices') {
  return collection(db, season, name);
}

export function useFeed<K extends keyof Feeds>(
  name: K,
  count = 0,
  filter?: { field: string; ids: string[] },
) {
  type Row = Feeds[K];
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const field = filter?.field;
  const key = filter?.ids.join(',');
  useEffect(() => {
    if (key === '') return;
    let active = true;
    const stops: Array<() => void> = [];
    const fail = (reason: unknown) => {
      if (!active) return;
      console.error('Could not load ' + name, reason);
      setError(true);
      setLoading(false);
    };
    identity()
      .then(() => {
        if (!active) return;
        const ids = key?.split(',') ?? [];
        // Firestore allows at most 30 operands in an "in" query.
        const groups = Math.max(1, Math.ceil(ids.length / 30));
        const results = new Map<number, Row[]>();
        for (let i = 0; i < groups; i++) {
          const constraints = field
            ? [where(field, 'in', ids.slice(i * 30, i * 30 + 30))]
            : [orderBy('createdAt', 'desc')];
          const feed = query(records(name), ...constraints, ...(count ? [limit(count)] : []));
          stops.push(
            onSnapshot(
              feed,
              (snapshot) => {
                if (!active) return;
                results.set(
                  i,
                  snapshot.docs.map((item) => {
                    const data = item.data({ serverTimestamps: 'estimate' });
                    return {
                      ...data,
                      id: item.id,
                      createdAt: data.createdAt.toDate().toISOString(),
                    } as Row;
                  }),
                );
                if (results.size === groups) {
                  const next = Array.from(results.values()).flat();
                  if (field) next.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
                  // Photos arrive newest first. The gallery requests one extra row,
                  // so the oldest visible post is only the season opener on the last page.
                  if (name === 'photos' && !field && (!count || next.length < count)) {
                    const first = next.at(-1);
                    if (first && 'isSteal' in first && first.isSteal) {
                      next[next.length - 1] = { ...first, isStartingPoint: true };
                    }
                  }
                  setRows(next);
                  setLoading(false);
                  setError(false);
                }
              },
              fail,
            ),
          );
        }
      })
      .catch(fail);
    return () => {
      active = false;
      stops.forEach((stop) => stop());
    };
  }, [name, count, field, key]);
  return { rows: key !== '' ? rows : [], loading, error };
}

export async function postComment(data: {
  name: string;
  comment: string;
  photoId: string;
  replyTo: string | null;
}) {
  await setDoc(doc(records('comments')), {
    ...data,
    uid: await identity(),
    createdAt: serverTimestamp(),
  });
}

export async function toggleReaction(
  field: 'commentId' | 'photoId',
  id: string,
  emoji: string,
  userName: string | null,
) {
  try {
    const uid = await identity();
    const name = {
      commentId: 'commentReactions',
      photoId: 'photoReactions',
    } as const;
    const target = doc(records(name[field]), id + '_' + uid + '_' + emoji);
    await runTransaction(db, async (transaction) => {
      if ((await transaction.get(target)).exists()) transaction.delete(target);
      // A removal should stay removed if another tap already deleted it.
      else if (userName !== null)
        transaction.set(target, {
          uid,
          userName,
          [field]: id,
          emoji,
          createdAt: serverTimestamp(),
        });
    });
  } catch {
    alert('Could not update your reaction. Please try again.');
  }
}

export function isMine(row: { uid: string }) {
  return row.uid === auth.currentUser?.uid;
}

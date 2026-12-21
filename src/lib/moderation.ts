import { doc, getDocFromServer } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { functions } from './functions';
import { identity, records } from './season';

type Request =
  | { action: 'unlock'; password: string }
  | { action: 'lock'; token: string }
  | ({ action: 'edit'; token: string; id: string; caption?: string } &
      ({ isSteal?: never } | { isSteal: boolean; address: string; latitude: number | null; longitude: number | null }))
  | { action: 'delete'; token: string; kind: 'photos' | 'comments'; id: string };

export async function moderate(request: Request) {
  await identity();
  const call = httpsCallable<Request, true | { token: string; duration: number }>(functions, 'moderate');
  const result = await call(request);
  // Older deployments accept combined edits but silently discard the caption.
  if (request.action === 'edit' && request.caption !== undefined && request.isSteal !== undefined) {
    const post = await getDocFromServer(doc(records('photos'), request.id));
    if (post.data()?.caption !== request.caption) {
      throw new Error('The location may have changed, but the caption did not save. Check the Firebase moderate deployment.');
    }
  }
  return result.data;
}

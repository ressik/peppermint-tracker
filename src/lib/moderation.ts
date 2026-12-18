import { doc, getDocFromServer } from 'firebase/firestore';
import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'firebase/functions';
import { app } from './firebase';
import { emulate, identity, records } from './season';

const functions = getFunctions(app);
if (emulate && typeof window !== 'undefined') {
  connectFunctionsEmulator(functions, '127.0.0.1', 5001);
}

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

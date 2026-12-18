import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'firebase/functions';
import { app } from './firebase';
import { emulate, identity } from './season';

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
  return (await call(request)).data;
}

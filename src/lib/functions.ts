import { connectFunctionsEmulator, getFunctions } from 'firebase/functions';
import { app } from './firebase';
import { emulate } from './season';

export const functions = getFunctions(app);
if (emulate && typeof window !== 'undefined') {
  connectFunctionsEmulator(functions, '127.0.0.1', 5001);
}

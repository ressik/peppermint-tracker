import { useSyncExternalStore } from 'react';
import { endTime, gameEnded } from '../../functions/gameTime.js';

function subscribe(update: () => void) {
  let timeout: number;
  function check() {
    const remaining = endTime - Date.now();
    if (remaining <= 0) update();
    else timeout = window.setTimeout(check, Math.min(remaining, 2 ** 31 - 1));
  }
  check();
  return () => window.clearTimeout(timeout);
}

export function useGameEnded() {
  return useSyncExternalStore(subscribe, gameEnded, () => false);
}

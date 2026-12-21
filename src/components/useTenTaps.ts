import { useRef } from 'react';

export function useTenTaps(onComplete: () => void) {
  const taps = useRef(0);
  const lastTap = useRef(0);

  return function tap() {
    const now = performance.now();
    taps.current = now - lastTap.current > 2500 ? 1 : taps.current + 1;
    lastTap.current = now;
    if (taps.current === 10) {
      taps.current = 0;
      onComplete();
    }
  };
}

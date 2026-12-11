import { useEffect } from 'react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { getFCMToken, onMessageListener } from './firebase';
import { emulate, identity, records } from './season';

export function useNotifications(enabled = true) {
  useEffect(() => {
    if (!enabled || emulate || !('Notification' in window)) return;
    let active = true;
    let stop: (() => void) | undefined;
    async function start() {
      const token = await getFCMToken();
      if (!token || !active) return;
      const uid = await identity();
      if (!active) return;
      await setDoc(doc(records('devices'), uid), { token, updatedAt: serverTimestamp() });
      if (!active) return;
      stop = await onMessageListener(({ data }) => {
        if (!active || document.visibilityState !== 'visible' || !document.hasFocus()) return;
        void navigator.serviceWorker.ready.then((registration) =>
          registration.showNotification(data?.title || 'Peppermint Tracker', {
            body: data?.body,
            icon: '/icon-192.png',
            tag: data?.eventId,
            data,
          }),
        );
      });
      if (!active) stop?.();
    }
    start().catch(() => console.warn('Notifications unavailable.'));
    return () => {
      active = false;
      stop?.();
    };
  }, [enabled]);
}

'use client';

import { useEffect, useRef } from 'react';
import { Candy } from 'lucide-react';
import { hadSessionOnArrival, season } from '@/lib/season';

const seenKey = `peppermint-announcement:${season}`;
// Increment when replacing the announcement. New visitors start at the current version.
const version = 1;

function markSeen() {
  try {
    localStorage.setItem(seenKey, String(version));
  } catch {
    // Storage may be disabled. The dialog can still close.
  }
}

export default function RuleAnnouncement() {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    let active = true;
    hadSessionOnArrival().then((returning) => {
      if (!active) return;
      const seen = localStorage.getItem(seenKey);
      if (seen === null && !returning &&
          !localStorage.getItem('peppermint-gallery-layout') &&
          !localStorage.getItem('peppermint-personal-name') &&
          !localStorage.getItem(`peppermint-family-name:${season}`)) {
        markSeen();
        return;
      }
      if (Number(seen) < version) dialog.current?.showModal();
    }).catch(() => {
      // Skip the announcement if we can't establish visit history.
    });

    function syncDismissal(event: StorageEvent) {
      if (event.key === seenKey && Number(event.newValue) >= version) dialog.current?.close();
    }
    window.addEventListener('storage', syncDismissal);
    return () => {
      active = false;
      window.removeEventListener('storage', syncDismissal);
    };
  }, []);

  return (
    <dialog ref={dialog} onClose={markSeen} aria-labelledby="rule-title"
      className="card-christmas m-auto w-[90%] max-w-md p-6 text-center text-white shadow-2xl backdrop:bg-black/70 sm:p-8">
      <Candy aria-hidden="true" className="mx-auto mb-3 text-[#ffdb98]" size={36} />
      <h2 id="rule-title" className="text-2xl font-semibold">Caught stealing Peppermint?</h2>
      <p className="mt-3 text-white/90">
        We’ve cut the wait from 12 hours to <strong className="text-[#ffdb98]">6 hours</strong> before
        you can try to steal him from the same person again. Already waiting? Count from when you were caught.
      </p>
      <p className="mt-3 text-white/90">
        If someone else steals Peppermint first, you can try at their house right away.
      </p>
      <form method="dialog" className="mt-6">
        <button className="rounded-full bg-[#ffdb98] px-8 py-2.5 font-semibold text-[#0c192e] hover:bg-white">
          Got it!
        </button>
      </form>
    </dialog>
  );
}

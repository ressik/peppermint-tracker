'use client';

import { useGameEnded } from '@/lib/useGameEnded';
import { useEffect, useRef } from 'react';
import { season } from '@/lib/season';

const seenKey = `peppermint-announcement:${season}`;
// Increment when replacing the announcement.
const version = 3;

function markSeen() {
  try {
    localStorage.setItem(seenKey, String(version));
  } catch {
    // Storage may be disabled. The dialog can still close.
  }
}

export default function RuleAnnouncement() {
  const ended = useGameEnded();
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (!ended) return;
    try {
      if (Number(localStorage.getItem(seenKey)) >= version) return;
    } catch {
      // Show the greeting even if storage is disabled.
    }
    dialog.current?.showModal();

    function syncDismissal(event: StorageEvent) {
      if (event.key === seenKey && Number(event.newValue) >= version) dialog.current?.close();
    }
    window.addEventListener('storage', syncDismissal);
    return () => {
      window.removeEventListener('storage', syncDismissal);
    };
  }, [ended]);

  if (!ended) return null;

  return (
    <dialog ref={dialog} onClose={markSeen} aria-labelledby="rule-title"
      className="card-christmas m-auto w-[90%] max-w-md p-6 text-center text-white shadow-2xl backdrop:bg-black/70 sm:p-8">
      <h2 id="rule-title" className="text-2xl font-semibold">
        <span aria-hidden="true" className="mb-3 block text-4xl">🎄</span>
        Congratulations to the Hoffmans and the Blocks!
      </h2>
      <p className="mt-3 text-white/90">We hope everyone had fun playing!</p>
      <p className="mt-3 font-semibold text-[#ffdb98]">Merry Christmas from the Wilhelms!</p>
      <form method="dialog" className="mt-6">
        <button className="rounded-full bg-[#ffdb98] px-8 py-2.5 font-semibold text-[#0c192e] hover:bg-white">
          Got it!
        </button>
      </form>
    </dialog>
  );
}

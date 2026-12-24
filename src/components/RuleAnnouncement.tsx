'use client';

import { useGameEnded } from '@/lib/useGameEnded';
import { useEffect, useRef } from 'react';
import { hadSessionOnArrival, season } from '@/lib/season';

const seenKey = `peppermint-announcement:${season}`;
// Increment when replacing the announcement. New visitors start at the current version.
const version = 2;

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
    if (ended) return;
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
  }, [ended]);

  if (ended) return null;

  return (
    <dialog ref={dialog} onClose={markSeen} aria-labelledby="rule-title"
      className="card-christmas m-auto w-[90%] max-w-md p-6 text-center text-white shadow-2xl backdrop:bg-black/70 sm:p-8">
      <h2 id="rule-title" className="text-2xl font-semibold">
        <span aria-hidden="true" className="mb-3 block text-4xl">🚑</span>
        Peppermint Is Feeling a Little Deflated
      </h2>
      <p className="mt-3 text-white/90">
        Poor Peppermint has suffered a broken electrical cord and is currently unable to inflate.
        He’s resting comfortably (and very flat) while awaiting his replacement tomorrow.
      </p>
      <p className="mt-3 text-white/90">
        Our medical team will get the new Peppermint tagged and game-ready as soon as possible!
      </p>
      <p className="mt-3 text-white/90">
        In the meantime, <strong className="text-[#ffdb98]">Peppermint is still fair game for stealing!</strong>{' '}
        Just be gentle with our little patient. ❤️
      </p>
      <p className="mt-3 italic">Prognosis: A full recovery is expected.</p>
      <form method="dialog" className="mt-6">
        <button className="rounded-full bg-[#ffdb98] px-8 py-2.5 font-semibold text-[#0c192e] hover:bg-white">
          Got it!
        </button>
      </form>
    </dialog>
  );
}

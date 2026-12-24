'use client';

import { useSyncExternalStore } from 'react';
import { Timer } from 'lucide-react';

import { deadline, endTime } from '../../functions/gameTime.js';

function secondsLeft() {
  return Math.max(0, Math.ceil((endTime - Date.now()) / 1000));
}

function subscribe(update: () => void) {
  let timeout: number;
  function tick() {
    update();
    const remaining = endTime - Date.now();
    if (remaining > 0) {
      timeout = window.setTimeout(tick, remaining % 1000 || 1000);
    }
  }
  tick();
  return () => window.clearTimeout(timeout);
}

function formatTime(seconds: number) {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor(seconds / 3600) % 24;
  const minutes = Math.floor(seconds / 60) % 60;
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${days ? days + 'd ' : ''}${pad(hours)}h ${pad(minutes)}m ${pad(seconds % 60)}s`;
}

export default function GameCountdown() {
  const seconds = useSyncExternalStore(subscribe, secondsLeft, () => null);
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1 border-b border-white/10 bg-[#162c49] px-4 py-3">
      <span className="flex flex-wrap justify-center items-center gap-2 text-sm font-semibold">
        <Timer size={18} className="text-(--coral)" aria-hidden="true" />
        {seconds === 0 ? 'The Holiday Heist has ended' : 'Heist ends'}{' '}
        <time dateTime={deadline} className="text-(--muted)">Dec 24 · 10 AM MST</time>
      </span>
      {seconds !== 0 && (
        <span role="timer" aria-label="Time remaining" className="text-xl font-bold tabular-nums text-[#ffdb98]">
          {seconds === null ? '––h ––m ––s' : formatTime(seconds)}
        </span>
      )}
    </div>
  );
}

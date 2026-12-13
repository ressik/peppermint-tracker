'use client';

import { useEffect, useState } from 'react';
import { useFeed } from '@/lib/season';

const formatSeconds = (totalSeconds: number): string => {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
};

export default function LeaderboardPage() {
  const { rows: photos, loading: isLoading, error } = useFeed('photos');
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const stealsData = photos.filter((photo) => photo.isSteal && !photo.isStartingPoint).reverse();
  const currentHolder = stealsData.at(-1)?.uploaderName;

  // Count occurrences of each uploader
  const counts: Record<string, number> = Object.create(null);
  stealsData.forEach((photo) => {
    const name = photo.uploaderName;
    counts[name] = (counts[name] || 0) + 1;
  });

  // Convert to array and sort by count, then alphabetically for ties
  const sorted = Object.entries(counts)
    .map(([name, steals]) => ({ name, steals }))
    .sort((a, b) => {
      if (b.steals !== a.steals) {
        return b.steals - a.steals;
      }
      return a.name.localeCompare(b.name);
    });

  // Assign ranks with ties getting the same rank
  const ranks = new Map<number, number>();
  const entries = sorted.map((entry, index) => {
    if (!ranks.has(entry.steals)) ranks.set(entry.steals, index + 1);
    return {...entry, rank: ranks.get(entry.steals)!};
  });

  // Calculate time held for each steal period
  const timeByPerson: Record<string, number> = Object.create(null);

  stealsData.forEach((steal, index) => {
    const stealTime = new Date(steal.createdAt).getTime();
    const nextStealTime =
      index < stealsData.length - 1 ? new Date(stealsData[index + 1].createdAt).getTime() : now; // Current holder gets time until now

    const secondsHeld = Math.floor((nextStealTime - stealTime) / 1000);

    timeByPerson[steal.uploaderName] = (timeByPerson[steal.uploaderName] || 0) + secondsHeld;
  });

  // Convert to array and sort by total time held
  const timeHeldEntries = Object.entries(timeByPerson)
    .map(([name, totalSeconds]) => ({
      name,
      totalSeconds,
      isCurrentHolder: name === currentHolder,
      formattedTime: formatSeconds(totalSeconds),
    }))
    .sort((a, b) => b.totalSeconds - a.totalSeconds);

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      {/* Header */}
      <div className="page-head">
        <p className="text-white/70 text-sm uppercase tracking-widest mb-3">Season Rankings</p>
        <h1 className="text-4xl font-light text-white mb-8">Leaderboard</h1>
      </div>

      {/* Leaderboard */}
      {error ? (
        <p role="alert">Could not load the leaderboard.</p>
      ) : isLoading ? (
        <div className="empty">
          <p className="text-white/60 text-sm">Loading...</p>
        </div>
      ) : entries.length === 0 ? (
        <div className="empty">
          <p className="text-white/60 text-sm">No steals recorded yet</p>
        </div>
      ) : (
        <>
          <div className="space-y-2 mb-16">
            {entries.map((entry) => (
              <div
                key={entry.name}
                className="flex items-center justify-between px-5 py-4 rounded-lg bg-white/5 hover:bg-white/10 transition-all"
              >
                <div className="flex items-center gap-4">
                  <span
                    className={`w-6 text-sm ${
                      entry.rank === 1
                        ? 'text-[#ffd700]'
                        : entry.rank === 2
                          ? 'text-[#c0c0c0]'
                          : entry.rank === 3
                            ? 'text-[#cd7f32]'
                            : 'text-white/40'
                    }`}
                  >
                    {entry.rank}
                  </span>
                  <span className="text-white/90">{entry.name}</span>
                </div>
                <span className="text-white/70 text-sm">
                  {entry.steals} {entry.steals === 1 ? 'steal' : 'steals'}
                </span>
              </div>
            ))}
          </div>

          {/* Time Held Table */}
          <div className="mt-8">
            <div className="text-center mb-8">
              <h2 className="text-2xl font-light text-white mb-2">Total Time Held</h2>
            </div>

            <div className="space-y-2">
              {timeHeldEntries.map((entry) => (
                <div
                  key={entry.name}
                  className={`flex items-center justify-between gap-3 px-5 py-4 rounded-lg transition-colors ${
                    entry.isCurrentHolder
                      ? 'bg-[#ffdb98]/10 ring-1 ring-inset ring-[#ffdb98]/35'
                      : 'bg-white/5 hover:bg-white/10'
                  }`}
                >
                  <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-white/90">
                    <span className="wrap-anywhere">{entry.name}</span>
                    {entry.isCurrentHolder && (
                      <span className="text-xs font-medium text-[#ffdb98]">Current holder</span>
                    )}
                  </span>
                  <span className="text-white/70 text-sm font-mono">{entry.formattedTime}</span>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

import Image from 'next/image';
import Link from 'next/link';
import { Trophy } from 'lucide-react';

export const metadata = { title: 'Prizes | Peppermint Tracker' };

const prizes = [
  {
    title: 'Most Steals',
    image: '/prize-most-steals.webp',
    alt: 'Peppermint holds a gold trophy beneath photos of snowy neighborhood homes.',
    description: (
      <p>
        The family with the most documented steals wins <strong className="text-[#ffdb98]">$25</strong>. If families tie, the prize goes to the tied family that held Peppermint for the longest total time.
      </p>
    ),
  },
  {
    title: 'Christmas Eve Holder',
    image: '/prize-christmas-eve.webp',
    alt: 'Peppermint on a snowy porch beside a golden clock showing ten o’clock.',
    description: (
      <p>
        The family holding Peppermint when the game ends on December 24th at 10:00 am also wins <strong className="text-[#ffdb98]">$25</strong>.
      </p>
    ),
  },
];

export default function PrizesPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
      <div className="page-head">
        <p>Bloomfield Heights Holiday Heist</p>
        <h1>Prizes</h1>
      </div>
      <div className="grid gap-6 md:grid-cols-2">
        {prizes.map((prize) => (
          <article key={prize.title} className="card-christmas overflow-hidden">
            <Image
              src={prize.image}
              alt={prize.alt}
              width={1080}
              height={720}
              sizes="(min-width: 1024px) 476px, (min-width: 768px) 47vw, 100vw"
              className="w-full h-auto"
            />
            <div className="p-6 leading-relaxed text-white/85 sm:p-7">
              <h2 className="mb-3 text-3xl text-white">{prize.title}</h2>
              {prize.description}
            </div>
          </article>
        ))}
      </div>
      <div className="mt-6 text-center">
        <Link href="/leaderboard" className="inline-flex items-center gap-2 py-2 font-semibold text-[#ffdb98] hover:underline">
          <Trophy size={20} aria-hidden="true" />
          View leaderboard
        </Link>
      </div>
    </div>
  );
}

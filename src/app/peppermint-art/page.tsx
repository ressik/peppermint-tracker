import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { funPostArt } from '@/lib/funPostArt';

export const metadata: Metadata = { title: 'Peppermint illustrations' };

export default function PeppermintArtPage() {
  return (
    <section className="wrap py-10" aria-labelledby="peppermint-art-title">
      <Link href="/#gallery-title" className="text-sm text-[#ffdb98] underline underline-offset-4">
        Back to recent sightings
      </Link>
      <h1 id="peppermint-art-title" className="mt-4 mb-6 text-3xl sm:text-4xl">
        Peppermint illustrations
      </h1>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">
        {funPostArt.map(({ activity, src }) => (
          <li key={src} className="overflow-hidden rounded-xl">
            <Image src={src} alt={`Peppermint ${activity.toLowerCase()}`} width={384} height={384}
              className="aspect-square w-full" unoptimized />
          </li>
        ))}
      </ul>
    </section>
  );
}

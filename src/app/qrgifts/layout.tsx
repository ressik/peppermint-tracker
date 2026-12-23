import Link from 'next/link';
import { Snowflake, LockKeyhole } from 'lucide-react';
import './gifts.css';

export const metadata = {
  title: 'Christmas Gifts | Peppermint Pals',
  description: 'Scan a gift tag to see who it’s for once a parent unlocks it.',
  robots: { index: false, follow: false },
  referrer: 'no-referrer' as const,
};

export default function GiftsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="gifts">
      <header>
        <Link href="/qrgifts">
          <Snowflake /> Peppermint Pals
        </Link>
      </header>
      {children}
      <Link className="parents" href="/qrgifts/admin">
        <LockKeyhole size={15} /> Parents
      </Link>
    </div>
  );
}

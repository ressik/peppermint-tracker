'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BookOpen, Images, MapPinned, MessageCircle, Trophy } from 'lucide-react';

const links = [
  { href: '/', label: 'Gallery', Icon: Images },
  { href: '/map', label: 'Timeline', Icon: MapPinned },
  { href: '/leaderboard', label: 'Leaderboard', Icon: Trophy },
  { href: '/rules', label: 'Rules', Icon: BookOpen },
  { href: '/chat', label: 'Chat', Icon: MessageCircle },
];

export default function Navigation() {
  const path = usePathname();
  return (
    <header className="mast">
      <div className="wrap">
        <Link href="/" className="brand">
          <span aria-hidden="true" />
          Peppermint Tracker
        </Link>
        <nav aria-label="Main">
          {links.map(({ href, label, Icon }) => (
            <Link key={href} href={href} aria-current={path === href ? 'page' : undefined}>
              <Icon size={18} aria-hidden="true" />
              {label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}

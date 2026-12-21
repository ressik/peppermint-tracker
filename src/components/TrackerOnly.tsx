'use client';

import { usePathname } from 'next/navigation';

export default function TrackerOnly({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  return path === '/qrgifts' || path.startsWith('/qrgifts/') ? null : children;
}

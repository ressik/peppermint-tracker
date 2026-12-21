import type { Metadata } from 'next';
import '@fontsource-variable/geist';
import '@fontsource-variable/fraunces';
import '@fontsource-variable/fraunces/wght-italic.css';
import './globals.css';
import TrackerOnly from '@/components/TrackerOnly';
import Navigation from '@/components/Navigation';
import RuleAnnouncement from '@/components/RuleAnnouncement';

export const viewport = { themeColor: '#0c192e' };

export const metadata: Metadata = {
  title: 'Peppermint Tracker | The Great Penguin Heist',
  description:
    'Track the adventures of Peppermint the inflatable penguin as neighbors steal and display this festive friend!',
  manifest: '/manifest.json',

  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Peppermint',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased min-h-screen">
        <TrackerOnly>
          <Navigation />
          <RuleAnnouncement />
        </TrackerOnly>
        <main>{children}</main>
        <TrackerOnly>
          <footer className="wrap">
            Bloomfield Heights <span>✦</span> Holiday Heist 2026
          </footer>
        </TrackerOnly>
      </body>
    </html>
  );
}

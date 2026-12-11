import type { Metadata } from 'next';
import '@fontsource-variable/geist';
import '@fontsource-variable/fraunces';
import '@fontsource-variable/fraunces/wght-italic.css';
import './globals.css';
import Navigation from '@/components/Navigation';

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
  icons: {
    icon: [
      { url: '/icon-96.png', sizes: '96x96', type: 'image/png' },
      { url: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    shortcut: [{ url: '/icon-192.png' }],
    apple: [{ url: '/icon-192.png', sizes: '192x192', type: 'image/png' }],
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
        <Navigation />
        <main>{children}</main>
        <footer className="wrap">
          Bloomfield Heights <span>✦</span> Holiday Heist 2026
        </footer>
      </body>
    </html>
  );
}

import type { ReactNode } from 'react';
import { Caveat, Manrope } from 'next/font/google';
import { Toaster } from 'sonner';

import './globals.css';
import 'leaflet/dist/leaflet.css';

const manrope = Manrope({
  subsets: ['latin'],
  variable: '--font-manrope',
  display: 'swap',
});

/** Handwritten line above each hero heading. */
const caveat = Caveat({
  subsets: ['latin'],
  weight: '700',
  variable: '--font-caveat',
  display: 'swap',
});

export const metadata = {
  title: {
    default: 'Tripzo — flights, buses, taxis and stays in Nepal',
    template: '%s · Tripzo',
  },
  description:
    'Search domestic flights, bus and jeep seats, airport taxis and hotel rooms across Nepal, and keep every booking in one account.',
};

export const viewport = { themeColor: '#08214C' };

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en" className={`${manrope.variable} ${caveat.variable}`} data-scroll-behavior="smooth">
      <body className="min-h-screen bg-paper font-sans text-ink antialiased">
        {children}
        <Toaster
          position="top-center"
          closeButton
          toastOptions={{
            style: { background: 'var(--color-white)', color: 'var(--color-navy)', borderColor: 'var(--color-leaf)' },
          }}
        />
      </body>
    </html>
  );
}

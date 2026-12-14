import type { ReactNode } from 'react';
import { Manrope } from 'next/font/google';
import { Toaster } from 'sonner';

import './globals.css';

const manrope = Manrope({
  subsets: ['latin'],
  variable: '--font-manrope',
  display: 'swap',
});

export const metadata = {
  title: {
    default: 'Tripzo — flights, buses, taxis and stays in Nepal',
    template: '%s · Tripzo',
  },
  description:
    'Search domestic flights, bus and jeep seats, airport taxis and hotel rooms across Nepal, and keep every booking in one account.',
  icons: { icon: '/icon.png' },
};

export const viewport = { themeColor: '#012438' };

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en" className={manrope.variable} data-scroll-behavior="smooth">
      <body className="min-h-screen bg-[#F7F9FB] font-sans text-[#17202A] antialiased">
        {children}
        <Toaster position="top-center" richColors closeButton />
      </body>
    </html>
  );
}

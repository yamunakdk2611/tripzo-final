import type { ReactNode } from 'react';
import { Manrope } from 'next/font/google';
import { Toaster } from 'sonner';

import './globals.css';

const manrope = Manrope({ subsets: ['latin'], variable: '--font-manrope', display: 'swap' });

export const metadata = {
  title: { default: 'Tripzo — flights, stays and taxis in Nepal', template: '%s · Tripzo' },
  description:
    'Search Nepal flight schedules, reserve hotel rooms and book airport taxis in one place.',
  icons: { icon: '/favicon.svg' },
};

export const viewport = { themeColor: '#12326B' };

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en" className={manrope.variable} data-scroll-behavior="smooth">
      <body className="min-h-screen bg-[#F4F8FD] font-sans text-[#020522] antialiased">
        {children}
        <Toaster position="top-center" richColors closeButton />
      </body>
    </html>
  );
}

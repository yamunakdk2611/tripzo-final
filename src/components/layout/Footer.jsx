import Link from 'next/link';

import { Container } from '@/components/common/Container';
import { Logo } from '@/components/layout/Logo';
import { NewsletterSignup } from '@/features/content/components/NewsletterSignup';

const COLUMNS = [
  {
    title: 'Travel',
    links: [
      { href: '/flights', label: 'Flights' },
      { href: '/buses', label: 'Buses & jeeps' },
      { href: '/taxi', label: 'Airport taxi' },
      { href: '/stays', label: 'Hotels & stays' },
    ],
  },
  {
    title: 'Your trip',
    links: [
      { href: '/find-booking', label: 'Find a booking' },
      { href: '/account', label: 'My account' },
      { href: '/planner', label: 'Trip planner' },
    ],
  },
];

export function Footer() {
  return (
    <div className="no-print mt-auto">
      <Container className="py-10 sm:py-14">
        <NewsletterSignup />
      </Container>
      {/* Hills that lead into the footer, in two flat tones. */}
      <svg aria-hidden="true" viewBox="0 0 1440 120" preserveAspectRatio="none" className="-mb-1 block h-14 w-full sm:h-24">
        <path
          className="fill-haze"
          d="M0 78C70 60 120 66 180 48s90-30 140-12 90 34 160 20 110-46 180-34 100 44 170 38 120-40 190-46 110 36 170 40 90-26 140-30 80 14 110 22V120H0Z"
        />
        <path
          className="fill-navy"
          d="M0 92C90 104 150 72 240 74s130 32 220 22 140-36 230-26 120 34 210 24 130-42 220-34 130 40 200 36 90-20 120-26V120H0Z"
        />
      </svg>
      <footer className="relative bg-navy text-haze">
        <Container className="grid gap-8 pb-10 pt-8 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr] lg:gap-0">
          <div>
            <span className="text-white">
              <Logo />
            </span>
            <p className="mt-4 max-w-md text-base leading-relaxed">
              Domestic flights, bus and jeep seats, airport taxis and hotel rooms across Nepal, searched and booked in one place.
            </p>
          </div>
          {COLUMNS.map((column) => (
            <nav key={column.title} aria-label={column.title} className="lg:border-l lg:border-white/15 lg:pl-8">
              <p className="text-sm font-bold uppercase tracking-wide text-white">{column.title}</p>
              <ul className="mt-2 text-base">
                {column.links.map((link) => (
                  <li key={link.href}>
                    <Link href={link.href} className="inline-block py-2 hover:text-white">
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </Container>
        <div className="border-t border-white/10">
          <Container className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 py-3 text-xs text-line">
            <span>© {new Date().getFullYear()} Tripzo. All rights reserved.</span>
            <Link href="/admin" className="inline-block py-2 hover:text-white">
              Staff sign in
            </Link>
          </Container>
        </div>
      </footer>
    </div>
  );
}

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

const TRAVEL_INFO = [
  { href: 'https://ntb.gov.np/', label: 'Nepal Tourism Board' },
  { href: 'https://caanepal.gov.np/', label: 'CAAN' },
  { href: 'https://immigration.gov.np/', label: 'Department of Immigration' },
];

export function Footer() {
  return (
    <footer className="no-print mt-auto bg-[#012438] text-[#C3DCEB]">
      <Container className="pt-12">
        <NewsletterSignup />
      </Container>
      <Container className="grid gap-10 py-12 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1.6fr]">
        <div>
          <span className="text-white">
            <Logo />
          </span>
          <p className="mt-4 max-w-xs text-sm leading-relaxed">
            Domestic flights, bus and jeep seats, airport taxis and hotel rooms across Nepal, searched and booked in one place.
          </p>
        </div>
        {COLUMNS.map((column) => (
          <nav key={column.title} aria-label={column.title}>
            <p className="text-sm font-extrabold text-white">{column.title}</p>
            <ul className="mt-2 text-sm">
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
        <div className="text-sm leading-relaxed">
          <p className="font-extrabold text-white">Good to know</p>
          <p className="mt-3">
            Flight and bus payments use the eSewa and Khalti test environments, so no real money moves, and a flight
            confirmation is not an airline-issued ticket. Hotel and taxi bookings are paid in cash on arrival.
          </p>
          <p className="mt-3">
            Official information:{' '}
            {TRAVEL_INFO.map((link, index) => (
              <span key={link.href}>
                {index ? ' · ' : ''}
                <a href={link.href} target="_blank" rel="noopener noreferrer" className="underline decoration-white/30 underline-offset-2 hover:text-white">
                  {link.label}
                </a>
              </span>
            ))}
          </p>
        </div>
      </Container>
      <div className="border-t border-white/10">
        <Container className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 py-3 text-xs text-[#E2E8F0]">
          <span>© {new Date().getFullYear()} Tripzo. All rights reserved.</span>
          <Link href="/admin" className="inline-block py-2 hover:text-white">
            Staff sign in
          </Link>
        </Container>
      </div>
    </footer>
  );
}

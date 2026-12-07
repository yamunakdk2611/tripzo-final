import Link from 'next/link';

import { Container } from '@/components/common/Container';
import { Logo } from '@/components/layout/Logo';

const EXPLORE = [
  { href: '/flights', label: 'Flights' },
  { href: '/stays', label: 'Stays' },
  { href: '/taxi', label: 'Airport taxi' },
  { href: '/find-booking', label: 'Find a booking' },
];

export function Footer() {
  return (
    <footer className="no-print mt-auto bg-[#020522] text-[#BED6E9]">
      <Container className="grid gap-10 py-12 md:grid-cols-[1.4fr_1fr_1.6fr]">
        <div>
          <span className="text-white">
            <Logo />
          </span>
          <p className="mt-4 max-w-xs text-sm leading-relaxed">
            Flights between Nepal’s airports, hotel rooms and airport taxis, searched and booked in one place.
          </p>
        </div>
        <nav aria-label="Footer">
          <p className="text-sm font-extrabold text-white">Explore</p>
          <ul className="mt-3 space-y-2 text-sm">
            {EXPLORE.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className="hover:text-white">
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="text-sm leading-relaxed">
          <p className="font-extrabold text-white">Good to know</p>
          <p className="mt-3">
            Flight payments are a demo simulation: no money is charged and a confirmation is not an airline ticket. Hotel
            and taxi bookings are paid in cash on arrival.
          </p>
        </div>
      </Container>
      <div className="border-t border-white/10 py-5 text-center text-xs text-[#BED6E9]/70">
        © {new Date().getFullYear()} Tripzo ·{' '}
        <Link href="/admin" className="hover:text-white">
          Staff sign in
        </Link>
      </div>
    </footer>
  );
}

'use client';

import { Menu, User, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';

import { Logo } from '@/components/layout/Logo';
import { buttonVariants } from '@/components/ui/button-variants';
import { useCustomer } from '@/features/account/components/CustomerProvider';
import { cn } from '@/lib/utils';

const LINKS = [
  { href: '/flights', label: 'Flights' },
  { href: '/hotels', label: 'Hotels & stays' },
  { href: '/taxi', label: 'Airport taxi' },
  { href: '/buses', label: 'Buses' },
  { href: '/planner', label: 'Trip planner' },
];

export function Navbar() {
  const pathname = usePathname();
  const { customer, loading } = useCustomer();
  const [open, setOpen] = useState(false);
  const accountLabel = customer ? customer.fullName.split(' ')[0] : 'Sign in';

  const linkClass = (href) =>
    cn(
      'rounded-lg px-3 py-2 text-sm font-bold transition-colors',
      pathname.startsWith(href) ? 'bg-white/15 text-white' : 'text-[#BED6E9] hover:bg-white/10 hover:text-white',
    );

  return (
    <header className="no-print sticky top-0 z-40 bg-[#12326B] text-white shadow-[0_1px_0_rgba(190,214,233,0.15)]">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link href="/" aria-label="Tripzo home" onClick={() => setOpen(false)}>
          <Logo />
        </Link>

        <nav aria-label="Main" className="hidden items-center gap-1 lg:flex">
          {LINKS.map((link) => (
            <Link key={link.href} href={link.href} className={linkClass(link.href)}>
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="hidden items-center gap-2 lg:flex">
          <Link href="/find-booking" className={cn(linkClass('/find-booking'), 'whitespace-nowrap')}>
            Find booking
          </Link>
          <Link href="/account" className={buttonVariants({ variant: 'accent', size: 'sm' })}>
            <User aria-hidden="true" />
            {loading ? 'Account' : accountLabel}
          </Link>
        </div>

        <button
          type="button"
          className="inline-flex size-10 items-center justify-center rounded-lg text-white hover:bg-white/10 lg:hidden"
          aria-expanded={open}
          aria-controls="mobile-menu"
          aria-label={open ? 'Close menu' : 'Open menu'}
          onClick={() => setOpen((value) => !value)}
        >
          {open ? <X className="size-6" /> : <Menu className="size-6" />}
        </button>
      </div>

      {open ? (
        <nav id="mobile-menu" aria-label="Mobile" className="border-t border-white/10 px-4 pb-5 pt-3 lg:hidden">
          <ul className="space-y-1">
            {[...LINKS, { href: '/find-booking', label: 'Find booking' }, { href: '/account', label: customer ? `Account (${accountLabel})` : 'Sign in or register' }].map((link) => (
              <li key={link.href}>
                <Link href={link.href} onClick={() => setOpen(false)} className={cn(linkClass(link.href), 'block py-3 text-base')}>
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}
    </header>
  );
}

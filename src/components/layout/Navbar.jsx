'use client';

import { Menu, User, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';

import { Logo } from '@/components/layout/Logo';
import { buttonVariants } from '@/components/ui/button-variants';
import { useCustomer } from '@/features/account/components/CustomerProvider';
import { cn } from '@/lib/utils';

const LINKS = [
  { href: '/flights', label: 'Flights' },
  { href: '/buses', label: 'Buses & Jeeps' },
  { href: '/taxi', label: 'Taxi' },
  { href: '/stays', label: 'Hotels' },
  { href: '/planner', label: 'Trip planner' },
];

export function Navbar() {
  const pathname = usePathname();
  const { customer, loading } = useCustomer();
  // The menu belongs to the page it was opened on, so navigating closes it.
  const [openOn, setOpenOn] = useState(null);
  const open = openOn === pathname;
  const close = () => setOpenOn(null);
  const accountLabel = customer ? customer.fullName.split(' ')[0] : 'Sign in';

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setOpenOn(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const isCurrent = (href) => (href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`));

  return (
    <header className="no-print sticky top-0 z-40 border-b border-[#E2E8F0]/60 bg-white/95 text-[#012438] backdrop-blur supports-[backdrop-filter]:bg-white/85">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:h-18">
        <Link href="/" aria-label="Tripzo home" onClick={close} className="rounded-lg">
          <Logo />
        </Link>

        <nav aria-label="Main" className="hidden items-center gap-1 lg:flex">
          {LINKS.map((link) => {
            const current = isCurrent(link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={current ? 'page' : undefined}
                className={cn(
                  'relative rounded-lg px-3 py-2 text-sm font-semibold transition-colors',
                  'after:absolute after:inset-x-3 after:-bottom-0.5 after:h-0.5 after:rounded-full after:transition-colors',
                  current ? 'font-extrabold text-[#012438] after:bg-tz-accent' : 'text-[#012438]/70 after:bg-transparent hover:text-[#012438]',
                )}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>

        <div className="hidden items-center gap-1.5 lg:flex">
          <Link
            href="/find-booking"
            aria-current={isCurrent('/find-booking') ? 'page' : undefined}
            className="whitespace-nowrap rounded-lg px-3 py-2 text-sm font-semibold text-[#012438]/70 hover:text-[#012438]"
          >
            Find booking
          </Link>
          <Link href="/account" className={buttonVariants({ variant: 'ghost', size: 'sm' })} aria-current={isCurrent('/account') ? 'page' : undefined}>
            <User aria-hidden="true" />
            {loading ? 'Account' : accountLabel}
          </Link>
          <Link href="/#book" className={buttonVariants({ variant: 'accent', size: 'sm', className: 'px-5' })}>
            Book a trip
          </Link>
        </div>

        <button
          type="button"
          className="inline-flex size-11 items-center justify-center rounded-xl text-[#012438] hover:bg-[#E8F4FD] lg:hidden"
          aria-expanded={open}
          aria-controls="mobile-menu"
          aria-label={open ? 'Close menu' : 'Open menu'}
          onClick={() => setOpenOn(open ? null : pathname)}
        >
          {open ? <X className="size-6" /> : <Menu className="size-6" />}
        </button>
      </div>

      {open ? (
        <nav id="mobile-menu" aria-label="Mobile" className="border-t border-[#E2E8F0]/60 bg-white px-4 pb-5 pt-3 shadow-[0_24px_40px_-30px_rgba(1,36,56,0.6)] lg:hidden">
          <ul className="space-y-1">
            {[{ href: '/', label: 'Home' }, ...LINKS, { href: '/find-booking', label: 'Find booking' }, { href: '/account', label: customer ? `Account (${accountLabel})` : 'Sign in or register' }].map((link) => {
              const current = isCurrent(link.href);
              return (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    onClick={close}
                    aria-current={current ? 'page' : undefined}
                    className={cn(
                      'block rounded-xl px-3 py-3 text-base font-semibold',
                      current ? 'bg-[#E8F4FD] font-extrabold text-[#012438]' : 'text-[#012438]/75 hover:bg-[#E8F4FD]',
                    )}
                  >
                    {link.label}
                  </Link>
                </li>
              );
            })}
          </ul>
          <Link href="/#book" onClick={close} className={buttonVariants({ variant: 'accent', className: 'mt-4 w-full' })}>
            Book a trip
          </Link>
        </nav>
      ) : null}
    </header>
  );
}

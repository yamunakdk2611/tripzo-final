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
  const accountHref = customer?.role === 'driver' ? '/driver' : '/account';
  const accountText = loading ? 'Account' : customer?.role === 'driver' ? 'Driver dashboard' : accountLabel;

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
    <header className="no-print sticky top-0 z-40 border-b border-line bg-white text-navy">
      <div className="mx-auto flex h-14 w-full max-w-[100rem] items-center gap-4 px-4">
        <Link href="/" aria-label="Tripzo home" onClick={close} className="rounded-lg lg:flex lg:h-full lg:items-center lg:border-r lg:border-line lg:pr-5">
          <Logo />
        </Link>

        <nav aria-label="Main" className="hidden items-center lg:flex">
          {LINKS.map((link) => {
            const current = isCurrent(link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={current ? 'page' : undefined}
                className={cn(
                  'whitespace-nowrap rounded-lg px-2.5 py-2 text-base transition-colors xl:px-3',
                  current ? 'font-bold text-leaf-strong' : 'font-medium text-ink hover:text-leaf-strong',
                )}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>

        <div className="ml-auto hidden items-center gap-2 lg:flex">
          <Link
            href="/find-booking"
            aria-current={isCurrent('/find-booking') ? 'page' : undefined}
            className="inline-flex h-10 items-center whitespace-nowrap rounded-full bg-azure px-5 text-base font-medium text-white transition-colors hover:bg-navy"
          >
            Find booking
          </Link>
          <Link href={accountHref} className={buttonVariants({ variant: 'ghost', className: 'h-10 px-3 text-base font-medium text-ink/70' })} aria-current={isCurrent(accountHref) ? 'page' : undefined}>
            <User aria-hidden="true" />
            {accountText}
          </Link>
          <Link href="/#book" className={buttonVariants({ variant: 'accent', className: 'h-10 px-4 text-base font-medium' })}>
            Book a trip
          </Link>
        </div>

        <button
          type="button"
          className="ml-auto inline-flex size-11 items-center justify-center rounded-xl text-navy hover:bg-mist lg:hidden"
          aria-expanded={open}
          aria-controls="mobile-menu"
          aria-label={open ? 'Close menu' : 'Open menu'}
          onClick={() => setOpenOn(open ? null : pathname)}
        >
          {open ? <X className="size-6" /> : <Menu className="size-6" />}
        </button>
      </div>

      {open ? (
        <nav id="mobile-menu" aria-label="Mobile" className="border-t border-line/60 bg-white px-4 pb-5 pt-3 shadow-sm lg:hidden">
          <ul className="space-y-1">
            {[{ href: '/', label: 'Home' }, ...LINKS, { href: '/find-booking', label: 'Find booking' }, { href: accountHref, label: customer?.role === 'driver' ? 'Driver dashboard' : customer ? `Account (${accountLabel})` : 'Sign in or register' }].map((link) => {
              const current = isCurrent(link.href);
              return (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    onClick={close}
                    aria-current={current ? 'page' : undefined}
                    className={cn(
                      'block rounded-xl px-3 py-3 text-base font-semibold',
                      current ? 'bg-mist font-bold text-navy' : 'text-navy/75 hover:bg-mist',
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

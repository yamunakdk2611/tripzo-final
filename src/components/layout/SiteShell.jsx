'use client';

import { usePathname } from 'next/navigation';

const ACCENTS = [
  ['/flights', 'flights'],
  ['/stays', 'hotels'],
  ['/taxi', 'taxi'],
  ['/buses', 'buses'],
];

/** Wraps the public site: the smaller type scale plus the accent colour of the section being viewed. */
export function SiteShell({ children }) {
  const pathname = usePathname();
  const accent = ACCENTS.find(([prefix]) => pathname === prefix || pathname.startsWith(`${prefix}/`))?.[1];

  return (
    <div className="site-type flex min-h-screen flex-col" data-accent={accent}>
      {children}
    </div>
  );
}

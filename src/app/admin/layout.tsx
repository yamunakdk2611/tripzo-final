import type { ReactNode } from 'react';

export const metadata = {
  title: { default: 'Admin', template: '%s · Tripzo admin' },
  robots: { index: false, follow: false },
};

export default function AdminRootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return children;
}

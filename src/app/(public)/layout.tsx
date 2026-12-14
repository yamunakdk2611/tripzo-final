import type { ReactNode } from 'react';

import { CustomerProvider } from '@/features/account/components/CustomerProvider';
import { Footer } from '@/components/layout/Footer';
import { Navbar } from '@/components/layout/Navbar';
import { SiteShell } from '@/components/layout/SiteShell';

export default function SiteLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <CustomerProvider>
      <SiteShell>
        <Navbar />
        <main className="flex-1">{children}</main>
        <Footer />
      </SiteShell>
    </CustomerProvider>
  );
}

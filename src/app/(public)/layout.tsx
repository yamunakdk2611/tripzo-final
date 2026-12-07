import type { ReactNode } from 'react';

import { CustomerProvider } from '@/features/account/components/CustomerProvider';
import { Footer } from '@/components/layout/Footer';
import { Navbar } from '@/components/layout/Navbar';

export default function SiteLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <CustomerProvider>
      <div className="flex min-h-screen flex-col">
        <Navbar />
        <main className="flex-1">{children}</main>
        <Footer />
      </div>
    </CustomerProvider>
  );
}

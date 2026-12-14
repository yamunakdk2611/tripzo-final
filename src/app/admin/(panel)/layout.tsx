import type { ReactNode } from 'react';
import { redirect } from 'next/navigation';

import { AdminShell } from '@/features/admin/components/AdminShell';
import { getAdminSession } from '@/lib/server/session';

export const dynamic = 'force-dynamic';

/** Every admin page passes through this server-side check before anything renders. */
export default async function PanelLayout({ children }: Readonly<{ children: ReactNode }>) {
  const session = await getAdminSession();

  if (session.status === 'anonymous') redirect('/admin/login');

  if (session.status === 'unavailable') {
    const authConfig = session.reason === 'auth-config';
    return (
      <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center px-6">
        <h1 className="text-2xl font-extrabold text-[#012438]">
          {authConfig ? 'Admin sign-in is not configured' : 'Tripzo cannot reach MySQL'}
        </h1>
        <p className="mt-2 text-[#17202A]/70">
          {authConfig ? 'Set ADMIN_JWT_SECRET (32+ characters) in ' : 'Check the MySQL connection settings in '}
          <code className="rounded bg-[#E8F4FD] px-1.5 py-0.5 text-sm">.env.local</code>, restart the server, then reload this page.
        </p>
      </main>
    );
  }

  return <AdminShell admin={session.admin}>{children}</AdminShell>;
}

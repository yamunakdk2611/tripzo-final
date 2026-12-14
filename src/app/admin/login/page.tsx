import { redirect } from 'next/navigation';

import AdminLoginPage from '@/features/admin/components/AdminLoginPage';
import { getAdminSession } from '@/lib/server/session';

export const metadata = { title: 'Sign in' };

export default async function Page() {
  const session = await getAdminSession();
  if (session.status === 'ok') redirect('/admin');
  return <AdminLoginPage />;
}

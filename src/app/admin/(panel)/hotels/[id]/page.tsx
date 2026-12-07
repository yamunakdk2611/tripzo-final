import { notFound } from 'next/navigation';

import HotelAdminPage from '@/features/admin/components/HotelAdminPage';

export const metadata = { title: 'Hotel rooms & content' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();
  return <HotelAdminPage hotelId={id} />;
}

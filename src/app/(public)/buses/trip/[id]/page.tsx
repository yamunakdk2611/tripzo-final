import { notFound } from 'next/navigation';

import BusTripPage from '@/features/buses/components/BusTripPage';

export const metadata = { title: 'Choose seats' };

export default async function Page({ params, searchParams }: PageProps<'/buses/trip/[id]'>) {
  const { id } = await params;
  const { passengers, date } = await searchParams;
  if (!/^\d{1,18}$/.test(id) || Number(id) < 1) notFound();
  return <BusTripPage scheduleId={Number(id)} passengers={Number(passengers) || 1} date={String(date || '')} />;
}

import { notFound } from 'next/navigation';

import StayBookingPage from '@/features/stays/components/StayBookingPage';
import { isBookingReference, normalizeReference } from '@/lib/references';

export const metadata = { title: 'Hotel reservation' };

export default async function Page({ params }: PageProps<'/stays/booking/[reference]'>) {
  const { reference } = await params;
  if (!isBookingReference('hotel', reference)) notFound();
  return <StayBookingPage reference={normalizeReference(reference)} />;
}

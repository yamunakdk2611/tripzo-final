import { notFound } from 'next/navigation';

import BusBookingPage from '@/features/buses/components/BusBookingPage';
import { isBookingReference, normalizeReference } from '@/lib/references';

export const metadata = { title: 'Bus ticket' };

export default async function Page({ params }: PageProps<'/buses/booking/[reference]'>) {
  const { reference } = await params;
  if (!isBookingReference('bus', reference)) notFound();
  return <BusBookingPage reference={normalizeReference(reference)} />;
}

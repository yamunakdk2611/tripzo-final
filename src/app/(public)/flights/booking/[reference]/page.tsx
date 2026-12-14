import { notFound } from 'next/navigation';

import BookingStatusPage from '@/features/flights/components/BookingStatusPage';
import { isBookingReference, normalizeReference } from '@/lib/references';

export const metadata = { title: 'Flight booking' };

export default async function Page({ params }: PageProps<'/flights/booking/[reference]'>) {
  const { reference } = await params;
  if (!isBookingReference('flight', reference)) notFound();
  return <BookingStatusPage reference={normalizeReference(reference)} />;
}

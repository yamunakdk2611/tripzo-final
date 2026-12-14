import { notFound } from 'next/navigation';

import TaxiBookingPage from '@/features/taxi/components/TaxiBookingPage';
import { isBookingReference, normalizeReference } from '@/lib/references';

export const metadata = { title: 'Taxi booking' };

export default async function Page({ params }: PageProps<'/taxi/booking/[reference]'>) {
  const { reference } = await params;
  if (!isBookingReference('taxi', reference)) notFound();
  return <TaxiBookingPage reference={normalizeReference(reference)} />;
}

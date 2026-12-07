import TaxiBookingPage from '@/features/taxi/components/TaxiBookingPage';

export const metadata = { title: 'Taxi booking' };

export default async function Page({ params }: { params: Promise<{ reference: string }> }) {
  const { reference } = await params;
  return <TaxiBookingPage reference={reference} />;
}

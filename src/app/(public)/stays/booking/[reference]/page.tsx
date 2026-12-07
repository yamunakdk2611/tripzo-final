import StayBookingPage from '@/features/stays/components/StayBookingPage';

export const metadata = { title: 'Hotel reservation' };

export default async function Page({ params }: { params: Promise<{ reference: string }> }) {
  const { reference } = await params;
  return <StayBookingPage reference={reference} />;
}

import HotelDetailPage from '@/features/stays/components/HotelDetailPage';

export const metadata = { title: 'Hotel' };

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <HotelDetailPage slug={slug} />;
}

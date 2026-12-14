import { notFound } from 'next/navigation';

import HotelDetailPage from '@/features/stays/components/HotelDetailPage';

export const metadata = { title: 'Hotel' };

export default async function Page({ params }: PageProps<'/stays/[slug]'>) {
  const { slug } = await params;
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(slug) || slug.length > 180) notFound();
  return <HotelDetailPage slug={slug} />;
}

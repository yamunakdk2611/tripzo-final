'use client';

import Link from 'next/link';

import { buttonVariants } from '@/components/ui/button-variants';
import { HomeSection } from '@/features/home/components/HomeSection';
import { HotelCard } from '@/features/stays/components/HotelCard';
import { staysService } from '@/features/stays/services/stays';
import { useRequest } from '@/hooks/useRequest';

/** The best-rated hotels listed on Tripzo. Hidden when none are listed. */
export function FeaturedHotels() {
  const { data } = useRequest(() => staysService.hotels(), []);
  const hotels = [...(data || [])].sort((a, b) => Number(b.rating || 0) - Number(a.rating || 0)).slice(0, 3);
  if (!hotels.length) return null;

  return (
    <HomeSection
      id="hotels-title"
      eyebrow="Places to stay"
      title="Featured hotels"
      description="Hotels listed on Tripzo, with rooms you can reserve for your dates."
      action={
        <Link href="/stays" className={buttonVariants({ variant: 'outline' })}>
          See all stays
        </Link>
      }
    >
      <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {hotels.map((hotel) => (
          <HotelCard key={hotel.id} hotel={hotel} />
        ))}
      </div>
    </HomeSection>
  );
}

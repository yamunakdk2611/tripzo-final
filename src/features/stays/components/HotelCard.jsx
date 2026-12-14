import { MapPin, Star } from 'lucide-react';
import Link from 'next/link';

import { RatingStars } from '@/components/common/RatingStars';
import { RemoteImage } from '@/components/common/RemoteImage';
import { buttonVariants } from '@/components/ui/button-variants';
import { formatMoney } from '@/lib/format';

export function HotelCard({ hotel, search }) {
  const href = `/stays/${hotel.slug || hotel.id}${search ? `?${search}` : ''}`;
  const room = hotel.rooms?.[0];
  const rating = hotel.rating ? Number(hotel.rating) : null;

  return (
    <Link
      href={href}
      className="group flex h-full flex-col overflow-hidden rounded-3xl bg-white shadow-[0_20px_50px_-36px_rgba(1,36,56,0.6)] ring-1 ring-[#E2E8F0] transition hover:-translate-y-0.5 hover:ring-[#0193E8]"
    >
      <span className="relative block">
        <RemoteImage src={hotel.imageUrl} alt={hotel.name} className="h-48 w-full" />
        {rating ? (
          <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-lg bg-white/95 px-2 py-1 text-xs font-extrabold text-[#012438] shadow-sm">
            <Star className="size-3 fill-tz-accent text-tz-accent" aria-hidden="true" />
            {rating.toFixed(1)}
            <span className="sr-only"> guest rating</span>
          </span>
        ) : null}
      </span>
      <span className="flex flex-1 flex-col p-5">
        <span className="flex items-start justify-between gap-3">
          <span className="text-lg font-extrabold leading-snug text-[#012438] group-hover:underline">{hotel.name}</span>
          {hotel.starRating ? <RatingStars value={hotel.starRating} className="mt-1.5 shrink-0" starClassName="size-3" /> : null}
        </span>
        <span className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-[#17202A]/60">
          <MapPin className="size-4 text-[#0193E8]" aria-hidden="true" />
          {hotel.city}
        </span>
        {hotel.amenities?.length ? (
          <span className="mt-3 flex flex-wrap gap-1.5">
            {hotel.amenities.slice(0, 3).map((amenity) => (
              <span key={amenity.id} className="rounded-full bg-[#E8F4FD] px-2.5 py-1 text-xs font-semibold text-[#012438]">
                {amenity.name}
              </span>
            ))}
          </span>
        ) : null}
        {hotel.description ? <span className="mt-3 line-clamp-2 text-sm leading-relaxed text-[#17202A]/65">{hotel.description}</span> : null}
        <span className="mt-auto flex items-end justify-between gap-3 pt-5">
          {room ? (
            <span className="text-sm text-[#17202A]/60">
              <span className="block text-xl font-extrabold text-[#012438]">{formatMoney(hotel.startingPrice, room.currency)}</span>
              per night
            </span>
          ) : (
            <span className="text-sm font-semibold text-[#17202A]/55">No rooms listed yet</span>
          )}
          <span className={buttonVariants({ size: 'sm', className: 'group-hover:bg-[#023A5C]' })}>View stay</span>
        </span>
      </span>
    </Link>
  );
}

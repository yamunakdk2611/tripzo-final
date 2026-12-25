import { MapPin, Star } from 'lucide-react';
import Link from 'next/link';

import { RatingStars } from '@/components/common/RatingStars';
import { RemoteImage } from '@/components/common/RemoteImage';
import { buttonVariants } from '@/components/ui/button-variants';
import { formatMoney } from '@/lib/format';

export function HotelCard({ hotel, search }) {
  const href = `/stays/${hotel.slug || hotel.id}${search ? `?${search}` : ''}`;
  const room = hotel.rooms?.[0];
  const hasRooms = room || Number(hotel.roomCount) > 0;
  const rating = hotel.rating ? Number(hotel.rating) : null;

  return (
    <Link
      href={href}
      className="group flex h-full flex-col overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-line transition hover:ring-leaf"
    >
      <span className="relative block">
        <RemoteImage src={hotel.imageUrl} alt={hotel.name} className="h-48 w-full" />
        {rating ? (
          <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-lg bg-white/95 px-2 py-1 text-xs font-bold text-navy shadow-sm">
            <Star className="size-3 fill-leaf text-leaf" aria-hidden="true" />
            {rating.toFixed(1)}
            <span className="sr-only"> guest rating</span>
          </span>
        ) : null}
      </span>
      <span className="flex flex-1 flex-col p-4">
        <span className="flex items-start justify-between gap-3">
          <span className="text-xl font-bold leading-snug text-navy group-hover:underline">{hotel.name}</span>
          {hotel.starRating ? <RatingStars value={hotel.starRating} className="mt-1.5 shrink-0" starClassName="size-3" /> : null}
        </span>
        <span className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-ink/60">
          <MapPin className="size-4 text-leaf" aria-hidden="true" />
          {hotel.city}
        </span>
        {hotel.amenities?.length ? (
          <span className="mt-3 flex flex-wrap gap-1.5">
            {hotel.amenities.slice(0, 3).map((amenity, index) => (
              <span key={typeof amenity === 'string' ? amenity : amenity.id || index} className="rounded-full bg-mist px-2.5 py-1 text-xs font-semibold text-navy">
                {typeof amenity === 'string' ? amenity : amenity.name}
              </span>
            ))}
          </span>
        ) : null}
        {hotel.description ? <span className="mt-3 line-clamp-2 text-sm leading-relaxed text-ink/65">{hotel.description}</span> : null}
        <span className="mt-auto flex items-end justify-between gap-3 pt-4">
          <span className="flex w-full items-end justify-between gap-3 border-t border-line pt-3">
          {hasRooms ? (
            <span className="text-sm text-ink/60">
              <span className="block text-xl font-bold text-leaf-strong">{formatMoney(hotel.startingPrice, room?.currency || hotel.currency)}</span>
              per night
            </span>
          ) : (
            <span className="text-sm font-semibold text-ink/55">No rooms listed yet</span>
          )}
          <span className={buttonVariants({ variant: 'outline', size: 'sm', className: 'group-hover:bg-mist' })}>View stay</span>
          </span>
        </span>
      </span>
    </Link>
  );
}

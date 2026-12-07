import { MapPin, Star } from 'lucide-react';
import Link from 'next/link';

import { RemoteImage } from '@/components/common/RemoteImage';
import { formatMoney } from '@/lib/format';

export function HotelCard({ hotel, search }) {
  const href = `/stays/${hotel.slug || hotel.id}${search ? `?${search}` : ''}`;
  const room = hotel.rooms?.[0];
  const rating = hotel.rating ? Number(hotel.rating) : null;

  return (
    <Link
      href={href}
      className="group flex flex-col overflow-hidden rounded-3xl bg-white ring-1 ring-[#BED6E9] transition hover:-translate-y-0.5 hover:shadow-[0_24px_50px_-28px_rgba(1,36,56,0.6)]"
    >
      <RemoteImage src={hotel.imageUrl} alt={`${hotel.name}`} className="h-48 w-full" />
      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-lg font-extrabold leading-snug text-[#12326B] group-hover:underline">{hotel.name}</h3>
          {rating ? (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#12326B] px-2 py-1 text-xs font-bold text-white">
              <Star className="size-3 fill-[#F47C52] text-[#F47C52]" aria-hidden="true" />
              {rating.toFixed(1)}
            </span>
          ) : null}
        </div>
        <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-[#020522]/65">
          <MapPin className="size-4 text-[#1F5FBF]" aria-hidden="true" />
          {hotel.city}
          {hotel.starRating ? ` · ${hotel.starRating}-star` : ''}
        </p>
        {hotel.amenities?.length ? (
          <ul className="mt-3 flex flex-wrap gap-1.5">
            {hotel.amenities.slice(0, 3).map((amenity) => (
              <li key={amenity.id} className="rounded-full bg-[#EEF4F9] px-2.5 py-1 text-xs font-semibold text-[#12326B]">
                {amenity.name}
              </li>
            ))}
          </ul>
        ) : null}
        <div className="mt-auto pt-5">
          {room ? (
            <p className="text-sm text-[#020522]/65">
              from <span className="text-xl font-extrabold text-[#12326B]">{formatMoney(hotel.startingPrice, room.currency)}</span> / night
            </p>
          ) : (
            <p className="text-sm font-semibold text-[#020522]/55">No rooms listed yet</p>
          )}
        </div>
      </div>
    </Link>
  );
}

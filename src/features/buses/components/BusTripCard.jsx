import { ArrowRight, Bus, CarFront, Clock, MapPin } from 'lucide-react';
import Link from 'next/link';

import { buttonVariants } from '@/components/ui/button-variants';
import { formatDuration, formatMoney, pluralize } from '@/lib/format';
import { cn } from '@/lib/utils';

export const timeOf = (dateTime) => String(dateTime || '').slice(11, 16);

/** Arrival date note when the bus arrives on a later day than it leaves. */
export function nextDayNote(departureAt, arrivalAt) {
  const from = String(departureAt || '').slice(0, 10);
  const to = String(arrivalAt || '').slice(0, 10);
  if (!from || !to || from === to) return null;
  const days = Math.round((new Date(`${to}T00:00:00Z`) - new Date(`${from}T00:00:00Z`)) / 86400000);
  return days > 0 ? `+${days}` : null;
}

export function VehicleBadge({ category }) {
  const Icon = category === 'jeep' ? CarFront : Bus;
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-tz-accent/10 px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wide text-tz-accent-strong">
      <Icon className="size-3.5" aria-hidden="true" /> {category === 'jeep' ? 'Jeep' : 'Bus'}
    </span>
  );
}

export function StopList({ trip, className }) {
  const stops = trip.stops || [];
  if (!stops.length) return null;
  return (
    <ol className={cn('space-y-1.5 text-sm', className)}>
      {stops.map((stop) => (
        <li key={`${stop.name}-${stop.minutesFromDeparture}`} className="flex items-start gap-2">
          <MapPin className="mt-0.5 size-3.5 shrink-0 text-tz-accent" aria-hidden="true" />
          <span className="min-w-0 flex-1 font-semibold text-[#012438]">{stop.name}</span>
          <span className="shrink-0 text-xs text-[#17202A]/60">
            {stop.type === 'rest' ? 'Rest stop' : stop.type === 'boarding' ? 'Pickup' : stop.type === 'dropping' ? 'Drop-off' : 'Pickup & drop-off'}
            {stop.minutesFromDeparture !== null ? ` · ${formatDuration(stop.minutesFromDeparture)} in` : ''}
          </span>
        </li>
      ))}
    </ol>
  );
}

/** One departure in the search results. */
export function BusTripCard({ trip, passengers }) {
  const arrivesLater = nextDayNote(trip.departureAt, trip.arrivalAt);
  const lowSeats = trip.availableSeats <= 5;

  return (
    <article className="rounded-3xl bg-white p-5 shadow-[0_20px_50px_-36px_rgba(1,36,56,0.6)] ring-1 ring-[#E2E8F0] sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-lg font-extrabold text-[#012438]">{trip.operator}</h3>
            <VehicleBadge category={trip.vehicleCategory} />
          </div>
          <p className="mt-0.5 text-sm text-[#17202A]/65">
            {trip.busType} · {trip.busNumber}
          </p>
        </div>
        <div className="text-right">
          <p className="text-2xl font-extrabold text-[#012438]">{formatMoney(trip.fare, trip.currency)}</p>
          <p className="text-xs font-semibold text-[#17202A]/60">per seat</p>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3">
        <div>
          <p className="text-2xl font-extrabold text-[#012438]">{timeOf(trip.departureAt)}</p>
          <p className="text-sm font-semibold text-[#17202A]/70">{trip.fromCity}</p>
          {trip.boardingPoint ? <p className="text-xs text-[#17202A]/55">{trip.boardingPoint}</p> : null}
        </div>
        <div className="flex flex-col items-center text-xs font-bold text-[#17202A]/55">
          <Clock className="size-4" aria-hidden="true" />
          <span className="mt-1 whitespace-nowrap">{formatDuration(trip.durationMinutes)}</span>
          {trip.distanceKm ? <span className="whitespace-nowrap">{trip.distanceKm} km</span> : null}
        </div>
        <div className="text-right">
          <p className="text-2xl font-extrabold text-[#012438]">
            {timeOf(trip.arrivalAt)}
            {arrivesLater ? <sup className="ml-0.5 text-xs text-tz-accent-strong">{arrivesLater}</sup> : null}
          </p>
          <p className="text-sm font-semibold text-[#17202A]/70">{trip.toCity}</p>
          {trip.droppingPoint ? <p className="text-xs text-[#17202A]/55">{trip.droppingPoint}</p> : null}
        </div>
      </div>

      {trip.amenities.length ? (
        <ul aria-label="Amenities" className="mt-4 flex flex-wrap gap-1.5">
          {trip.amenities.map((amenity) => (
            <li key={amenity} className="rounded-full bg-[#F7F9FB] px-2.5 py-1 text-xs font-semibold text-[#17202A]/75 ring-1 ring-[#E2E8F0]">
              {amenity}
            </li>
          ))}
        </ul>
      ) : null}

      {trip.stops?.length || trip.luggagePolicy || trip.cancellationPolicy ? (
        <details className="group mt-4 rounded-2xl bg-[#F7F9FB] px-4 py-3 ring-1 ring-[#E2E8F0]">
          <summary className="cursor-pointer text-sm font-bold text-[#012438]">Stops, luggage and cancellation</summary>
          <div className="mt-3 space-y-4">
            <StopList trip={trip} />
            {trip.luggagePolicy ? (
              <p className="text-sm text-[#17202A]/75">
                <span className="font-bold text-[#012438]">Luggage: </span>
                {trip.luggagePolicy}
              </p>
            ) : null}
            {trip.cancellationPolicy ? (
              <p className="text-sm text-[#17202A]/75">
                <span className="font-bold text-[#012438]">Cancellation: </span>
                {trip.cancellationPolicy}
              </p>
            ) : null}
          </div>
        </details>
      ) : null}

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] pt-4">
        <p className={cn('text-sm font-bold', lowSeats ? 'text-amber-700' : 'text-emerald-700')}>
          {pluralize(trip.availableSeats, 'seat')} left of {trip.totalSeats}
        </p>
        <Link href={`/buses/trip/${trip.id}?passengers=${passengers}`} className={buttonVariants({ variant: 'accent' })}>
          Select seats <ArrowRight aria-hidden="true" />
        </Link>
      </div>
    </article>
  );
}

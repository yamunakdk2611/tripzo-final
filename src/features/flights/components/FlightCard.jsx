import { Plane } from 'lucide-react';

import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/ui/button';
import { formatDuration, formatMoney } from '@/lib/format';

function stopsLabel(stops) {
  if (typeof stops !== 'number') return 'Direct schedule';
  if (stops === 0) return 'Non-stop';
  return `${stops} stop${stops > 1 ? 's' : ''}`;
}

export function FlightCard({ flight, passengers, onSelect }) {
  const bookable = flight.price !== null && flight.price !== undefined && flight.fareId;
  const total = Number(flight.price) * passengers;

  return (
    <article className="rounded-3xl bg-white p-5 shadow-[0_16px_40px_-30px_rgba(1,36,56,0.6)] ring-1 ring-[#BED6E9] sm:p-6">
      <div className="grid gap-5 md:grid-cols-[1fr_auto] md:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <p className="font-extrabold text-[#12326B]">{flight.airline}</p>
            {flight.flightNumber ? <p className="text-sm font-semibold text-[#020522]/60">{flight.flightNumber}</p> : null}
            {flight.fareStatus === 'unverified' ? (
              <StatusBadge status={flight.fareStatus} label="Fare not yet verified" />
            ) : null}
          </div>

          <div className="mt-4 grid grid-cols-[auto_1fr_auto] items-center gap-4">
            <div>
              <p className="text-3xl font-extrabold tracking-tight text-[#12326B]">{flight.dep}</p>
              <p className="text-sm font-semibold text-[#020522]/70">
                {flight.fromCity ? `${flight.fromCity} (${flight.fromCode})` : flight.fromCode}
              </p>
            </div>
            <div className="flex flex-col items-center gap-1 text-xs font-semibold text-[#020522]/60">
              <span>{formatDuration(flight.mins)}</span>
              <span className="relative block h-px w-full bg-[#BED6E9]">
                <Plane
                  className="absolute left-1/2 top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rotate-45 bg-white text-[#F47C52]"
                  aria-hidden="true"
                />
              </span>
              <span>{stopsLabel(flight.stops)}</span>
            </div>
            <div className="text-right">
              <p className="text-3xl font-extrabold tracking-tight text-[#12326B]">{flight.arr}</p>
              <p className="text-sm font-semibold text-[#020522]/70">
                {flight.toCity ? `${flight.toCity} (${flight.toCode})` : flight.toCode}
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-4 border-t border-dashed border-[#BED6E9] pt-4 md:flex-col md:items-end md:border-l md:border-t-0 md:pl-6 md:pt-0">
          {bookable ? (
            <div className="md:text-right">
              <p className="text-2xl font-extrabold text-[#12326B]">{formatMoney(flight.price, flight.currency)}</p>
              <p className="text-xs font-semibold text-[#020522]/60">
                Per adult
              </p>
              {passengers > 1 ? (
                <p className="text-xs font-semibold text-[#020522]/60">
                  {formatMoney(total, flight.currency)} for {passengers}
                </p>
              ) : null}
            </div>
          ) : (
            <p className="max-w-40 text-sm font-semibold text-[#020522]/60 md:text-right">No bookable fare for this date yet</p>
          )}
          <Button variant="accent" disabled={!bookable} onClick={() => onSelect(flight)}>
            Select
          </Button>
        </div>
      </div>
    </article>
  );
}

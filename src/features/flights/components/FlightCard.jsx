'use client';

import { BadgeCheck, CalendarDays, ChevronDown, Info, Luggage, Plane } from 'lucide-react';
import { useId, useState } from 'react';

import { Button } from '@/components/ui/button';
import { AirlineMark } from '@/features/flights/components/AirlineMark';
import { CABIN_LABELS, baggageLabel, dayOffsetLabel, scheduleValidity } from '@/features/flights/lib/display';
import { formatDate, formatDateTime, formatDuration, formatMoney, pluralize } from '@/lib/format';
import { cn } from '@/lib/utils';

function hostname(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

/** Where the schedule came from: an official source checked on a date, or admin entry. Never live airline status. */
export function ScheduleSource({ schedule, className }) {
  if (schedule.verified) {
    return (
      <p className={cn('flex items-start gap-1.5 text-xs text-[#17202A]/65', className)}>
        <BadgeCheck className="mt-px size-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
        <span>
          Published schedule from {schedule.dataSource}, checked {formatDate(schedule.checkedOn)} ·{' '}
          <a href={schedule.sourceUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-[#0274B8] underline underline-offset-2">
            {hostname(schedule.sourceUrl)}
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        </span>
      </p>
    );
  }
  return (
    <p className={cn('flex items-start gap-1.5 text-xs text-[#17202A]/65', className)}>
      <Info className="mt-px size-3.5 shrink-0" aria-hidden="true" />
      <span>Schedule entered by {schedule.dataSource || 'Tripzo'}; not checked against a published timetable.</span>
    </p>
  );
}

function FareStatus({ fare }) {
  if (fare.bookable) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700 ring-1 ring-inset ring-emerald-600/25">
        Verified fare{fare.verifiedAt ? ` · checked ${formatDate(fare.verifiedAt)}` : ''}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800 ring-1 ring-inset ring-amber-600/30">
      Estimated fare · not bookable
    </span>
  );
}

function FareRow({ fare, onSelect }) {
  return (
    <li className="rounded-2xl bg-[#F7F9FB] p-4 ring-1 ring-[#E2E8F0]">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-extrabold text-[#012438]">
            {CABIN_LABELS[fare.cabinClass]} · {fare.fareType}
          </p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            <FareStatus fare={fare} />
            {fare.refundable === null ? null : (
              <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-[#012438] ring-1 ring-inset ring-[#E2E8F0]">
                {fare.refundable ? 'Refundable' : 'Non-refundable'}
              </span>
            )}
          </div>
        </div>
        <div className="text-right">
          <p className="text-xl font-extrabold text-[#012438]">{formatMoney(fare.price, fare.currency)}</p>
          <p className="text-[11px] font-semibold text-[#17202A]/55">per adult, one way</p>
        </div>
      </div>

      <ul className="mt-3 space-y-1 text-xs text-[#17202A]/75">
        <li className="flex items-center gap-1.5">
          <Luggage className="size-3.5 shrink-0 text-[#0193E8]" aria-hidden="true" /> {baggageLabel(fare.baggageKg, fare.cabinBaggageKg)}
        </li>
        <li>
          <span className="font-bold text-[#012438]">Cancellation: </span>
          {fare.cancellationPolicy || 'Not stated for this fare. Ask the airline before you book.'}
        </li>
        {fare.bookingConditions ? (
          <li>
            <span className="font-bold text-[#012438]">Conditions: </span>
            {fare.bookingConditions}
          </li>
        ) : null}
        {fare.validUntil ? <li>Price valid until {formatDateTime(fare.validUntil)}</li> : null}
        {fare.source ? <li>Price source: {fare.source}</li> : null}
      </ul>

      <div className="mt-3 flex justify-end">
        {fare.bookable ? (
          <Button variant="accent" onClick={() => onSelect(fare)}>
            Select this fare
          </Button>
        ) : (
          <p className="text-xs font-semibold text-amber-800">Shown for reference only. Tripzo hasn’t verified this price, so it can’t be booked.</p>
        )}
      </div>
    </li>
  );
}

/** One scheduled flight with its fares. A flight without a verified fare is listed but can't be booked. */
export function FlightCard({ flight, highlight, onSelect }) {
  const [open, setOpen] = useState(false);
  const faresId = useId();
  const offset = dayOffsetLabel(flight.arrivalDayOffset);

  return (
    <article className="overflow-hidden rounded-3xl bg-white shadow-[0_20px_50px_-36px_rgba(1,36,56,0.6)] ring-1 ring-[#E2E8F0]">
      {highlight ? <p className="bg-[#E8F4FD] px-5 py-1.5 text-xs font-extrabold text-[#0274B8]">{highlight}</p> : null}
      <div className="grid gap-4 p-5 sm:p-6 md:grid-cols-[minmax(0,1fr)_12rem] md:items-center">
        <div className="min-w-0 space-y-4">
          <div className="flex items-center gap-3">
            <AirlineMark name={flight.airline} code={flight.airlineCode} logo={flight.airlineLogo} />
            <div className="min-w-0">
              <h3 className="truncate font-extrabold text-[#012438]">{flight.airline}</h3>
              <p className="text-xs font-semibold text-[#17202A]/60">
                {flight.flightNumber}
                {flight.aircraft ? ` · ${flight.aircraft}` : ''}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3">
            <div>
              <p className="text-2xl font-extrabold text-[#012438]">{flight.dep}</p>
              <p className="text-xs font-bold text-[#17202A]/60">
                {flight.fromCode} · {flight.fromCity}
              </p>
            </div>
            <div className="text-center">
              <p className="text-xs font-bold text-[#17202A]/60">{formatDuration(flight.mins)}</p>
              <div className="relative my-1 h-px bg-[#CBD5E1]" aria-hidden="true">
                <Plane className="absolute left-1/2 top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rotate-45 bg-white text-[#0193E8]" />
              </div>
              <p className="text-xs font-bold text-emerald-700">{flight.stops ? pluralize(flight.stops, 'stop') : 'Non-stop'}</p>
            </div>
            <div className="text-right">
              <p className="text-2xl font-extrabold text-[#012438]">
                {flight.arr}
                {offset ? (
                  <sup className="ml-0.5 text-xs text-tz-accent">
                    {offset}
                    <span className="sr-only"> day</span>
                  </sup>
                ) : null}
              </p>
              <p className="text-xs font-bold text-[#17202A]/60">
                {flight.toCode} · {flight.toCity}
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="flex items-start gap-1.5 text-xs text-[#17202A]/65">
              <CalendarDays className="mt-px size-3.5 shrink-0" aria-hidden="true" />
              <span>
                {scheduleValidity(flight)} · times are local to each airport
                {offset ? `; arrives ${formatDate(flight.arrivalDate)}` : ''}
              </span>
            </p>
            <ScheduleSource schedule={flight.schedule} />
          </div>
        </div>

        <div className="flex flex-col gap-2 border-t border-[#E2E8F0] pt-4 md:border-l md:border-t-0 md:pl-5 md:pt-0 md:text-right">
          {flight.lowestFare ? (
            <>
              <p className="text-xs font-bold text-[#17202A]/55">From</p>
              <p className="-mt-1.5 text-2xl font-extrabold text-[#012438]">{formatMoney(flight.lowestFare.price, flight.lowestFare.currency)}</p>
              <p className="-mt-1.5 text-[11px] font-semibold text-[#17202A]/55">per adult</p>
            </>
          ) : (
            <p className="text-sm font-bold text-[#17202A]/65">{flight.fares.length ? 'Estimated fares only' : 'No fare available'}</p>
          )}
          {flight.seatsAvailable !== null ? (
            <p className="text-[11px] font-semibold text-[#17202A]/55">
              {flight.seatsAvailable ? `${pluralize(flight.seatsAvailable, 'seat')} left in Tripzo’s demo allocation` : 'Tripzo’s demo allocation is full'}
            </p>
          ) : null}
          {flight.fares.length ? (
            <Button variant={flight.lowestFare ? 'default' : 'outline'} onClick={() => setOpen((value) => !value)} aria-expanded={open} aria-controls={faresId}>
              {open ? 'Hide fares' : `View ${pluralize(flight.fares.length, 'fare')}`}
              <ChevronDown className={cn('transition', open && 'rotate-180')} aria-hidden="true" />
            </Button>
          ) : (
            <p className="text-xs text-[#17202A]/60">Schedule only. Tripzo has no price for this flight, so it can’t be booked.</p>
          )}
        </div>
      </div>

      {open ? (
        <ul id={faresId} className="space-y-3 border-t border-[#E2E8F0] p-5 sm:p-6" aria-label={`Fares for ${flight.flightNumber}`}>
          {flight.fares.map((fare) => (
            <FareRow key={fare.id} fare={fare} onSelect={(chosen) => onSelect(flight, chosen)} />
          ))}
        </ul>
      ) : null}
    </article>
  );
}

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
      <p className={cn('flex items-start gap-1.5 text-xs text-ink/65', className)}>
        <BadgeCheck className="mt-px size-3.5 shrink-0 text-leaf-strong" aria-hidden="true" />
        <span>
          Published schedule from {schedule.dataSource}, checked {formatDate(schedule.checkedOn)} ·{' '}
          <a href={schedule.sourceUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-leaf-strong underline underline-offset-2">
            {hostname(schedule.sourceUrl)}
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        </span>
      </p>
    );
  }
  return (
    <p className={cn('flex items-start gap-1.5 text-xs text-ink/65', className)}>
      <Info className="mt-px size-3.5 shrink-0" aria-hidden="true" />
      <span>Schedule entered by {schedule.dataSource || 'Tripzo'}; not checked against a published timetable.</span>
    </p>
  );
}

function FareStatus({ fare }) {
  if (fare.bookable) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-mist px-2 py-0.5 text-[11px] font-bold text-leaf-strong ring-1 ring-inset ring-leaf/40">
        Verified fare{fare.verifiedAt ? ` · checked ${formatDate(fare.verifiedAt)}` : ''}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-mist px-2 py-0.5 text-[11px] font-bold text-navy ring-1 ring-inset ring-leaf/40">
      Estimated fare · not bookable
    </span>
  );
}

function FareRow({ fare, onSelect }) {
  return (
    <li className="rounded-2xl bg-paper p-4 ring-1 ring-line">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-bold text-navy">
            {CABIN_LABELS[fare.cabinClass]} · {fare.fareType}
          </p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            <FareStatus fare={fare} />
            {fare.refundable === null ? null : (
              <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-navy ring-1 ring-inset ring-line">
                {fare.refundable ? 'Refundable' : 'Non-refundable'}
              </span>
            )}
          </div>
        </div>
        <div className="text-right">
          <p className="text-xl font-bold text-navy">{formatMoney(fare.price, fare.currency)}</p>
          <p className="text-[11px] font-semibold text-ink/55">per adult, one way</p>
        </div>
      </div>

      <ul className="mt-3 space-y-1 text-xs text-ink/75">
        <li className="flex items-center gap-1.5">
          <Luggage className="size-3.5 shrink-0 text-leaf" aria-hidden="true" /> {baggageLabel(fare.baggageKg, fare.cabinBaggageKg)}
        </li>
        <li>
          <span className="font-bold text-navy">Cancellation: </span>
          {fare.cancellationPolicy || 'Not stated for this fare. Ask the airline before you book.'}
        </li>
        {fare.bookingConditions ? (
          <li>
            <span className="font-bold text-navy">Conditions: </span>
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
          <p className="text-xs font-semibold text-navy">Shown for reference only. Tripzo hasn’t verified this price, so it can’t be booked.</p>
        )}
      </div>
    </li>
  );
}

/** One bookable scheduled flight, with its actual local times and fare choices. */
function timeOffsetLabel(difference) {
  if (difference === 0) return 'At the requested time';
  const total = Math.abs(difference);
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  const duration = [
    hours ? `${hours} hour${hours === 1 ? '' : 's'}` : '',
    minutes ? `${minutes} minute${minutes === 1 ? '' : 's'}` : '',
  ].filter(Boolean).join(' ');
  return `${duration} ${difference < 0 ? 'earlier' : 'later'} than requested`;
}

export function FlightCard({ flight, highlight, onSelect }) {
  const [open, setOpen] = useState(false);
  const faresId = useId();
  const offset = dayOffsetLabel(flight.arrivalDayOffset);
  const timeDifference = flight.departureTimeDifferenceMinutes;
  const timeDifferenceLabel = typeof timeDifference === 'number' ? timeOffsetLabel(timeDifference) : null;

  return (
    <article className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-line">
      {highlight ? <p className="bg-mist px-5 py-1.5 text-xs font-bold text-leaf-strong">{highlight}</p> : null}
      <div className="grid gap-4 p-5 sm:p-6 md:grid-cols-[minmax(0,1fr)_12rem] md:items-center">
        <div className="min-w-0 space-y-4">
          <div className="flex items-center gap-3">
            <AirlineMark name={flight.airline} code={flight.airlineCode} logo={flight.airlineLogo} />
            <div className="min-w-0">
              <h3 className="truncate font-bold text-navy">{flight.airline}</h3>
              <p className="text-xs font-semibold text-ink/60">
                {flight.flightNumber}
                {flight.aircraft ? ` · ${flight.aircraft}` : ''}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3">
            <div>
              <p className="text-2xl font-bold text-navy">{flight.dep}</p>
              <p className="text-xs font-bold text-ink/60">
                {flight.fromCode} · {flight.fromCity}
              </p>
              {timeDifferenceLabel ? <p className="mt-1 text-xs font-semibold text-leaf-strong">{timeDifferenceLabel}</p> : null}
            </div>
            <div className="text-center">
              <p className="text-xs font-bold text-ink/60">{formatDuration(flight.mins)}</p>
              <div className="relative my-1 h-px bg-line" aria-hidden="true">
                <Plane className="absolute left-1/2 top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rotate-45 bg-white text-leaf" />
              </div>
              <p className="text-xs font-bold text-leaf-strong">{flight.stops ? pluralize(flight.stops, 'stop') : 'Non-stop'}</p>
            </div>
            <div className="text-right">
              <p className="text-2xl font-bold text-navy">
                {flight.arr}
                {offset ? (
                  <sup className="ml-0.5 text-xs text-leaf">
                    {offset}
                    <span className="sr-only"> day</span>
                  </sup>
                ) : null}
              </p>
              <p className="text-xs font-bold text-ink/60">
                {flight.toCode} · {flight.toCity}
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="flex items-start gap-1.5 text-xs text-ink/65">
              <CalendarDays className="mt-px size-3.5 shrink-0" aria-hidden="true" />
              <span>
                {scheduleValidity(flight)} · times are local to each airport
                {offset ? `; arrives ${formatDate(flight.arrivalDate)}` : ''}
              </span>
            </p>
            <ScheduleSource schedule={flight.schedule} />
          </div>
        </div>

        <div className="flex flex-col gap-2 border-t border-line pt-4 md:border-l md:border-t-0 md:pl-5 md:pt-0 md:text-right">
          {flight.lowestFare ? (
            <>
              <p className="text-xs font-bold text-ink/55">From</p>
              <p className="-mt-1.5 text-2xl font-bold text-navy">{formatMoney(flight.lowestFare.price, flight.lowestFare.currency)}</p>
              <p className="-mt-1.5 text-[11px] font-semibold text-ink/55">per adult</p>
            </>
          ) : (
            <p className="text-sm font-bold text-ink/65">{flight.fares.length ? 'Estimated fares only' : 'No fare available'}</p>
          )}
          {flight.seatsAvailable !== null ? (
            <p className="text-[11px] font-semibold text-ink/55">
              {flight.seatsAvailable ? `${pluralize(flight.seatsAvailable, 'seat')} left in Tripzo’s demo allocation` : 'Tripzo’s demo allocation is full'}
            </p>
          ) : null}
          {flight.fares.length ? (
            <Button variant={flight.lowestFare ? 'default' : 'outline'} onClick={() => setOpen((value) => !value)} aria-expanded={open} aria-controls={faresId}>
              {open ? 'Hide fares' : `View ${pluralize(flight.fares.length, 'fare')}`}
              <ChevronDown className={cn('transition', open && 'rotate-180')} aria-hidden="true" />
            </Button>
          ) : (
            <p className="text-xs text-ink/60">Schedule only. Tripzo has no price for this flight, so it can’t be booked.</p>
          )}
        </div>
      </div>

      {open ? (
        <ul id={faresId} className="space-y-3 border-t border-line p-5 sm:p-6" aria-label={`Fares for ${flight.flightNumber}`}>
          {flight.fares.map((fare) => (
            <FareRow key={fare.id} fare={fare} onSelect={(chosen) => onSelect(flight, chosen)} />
          ))}
        </ul>
      ) : null}
    </article>
  );
}

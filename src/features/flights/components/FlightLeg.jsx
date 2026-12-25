import { Luggage, Plane } from 'lucide-react';

import { AirlineMark } from '@/features/flights/components/AirlineMark';
import { CABIN_LABELS, baggageLabel, dayOffsetLabel } from '@/features/flights/lib/display';
import { formatDate, formatDuration } from '@/lib/format';

/** One shape for a leg, whether it comes from checkout (an offer) or from a saved booking. */
export function legFromOffer(offer) {
  return {
    airline: offer.airline,
    airlineCode: offer.airlineCode,
    airlineLogo: offer.airlineLogo,
    flightNumber: offer.flightNumber,
    aircraft: offer.aircraft,
    fromCode: offer.fromCode,
    fromCity: offer.fromCity,
    fromAirport: offer.fromAirport,
    toCode: offer.toCode,
    toCity: offer.toCity,
    toAirport: offer.toAirport,
    date: offer.travelDate,
    arrivalDate: offer.arrivalDate,
    departureTime: offer.dep,
    arrivalTime: offer.arr,
    arrivalDayOffset: offer.arrivalDayOffset,
    minutes: offer.mins,
    cabinClass: offer.fare.cabinClass,
    fareType: offer.fare.fareType,
    refundable: offer.fare.refundable,
    baggageKg: offer.fare.baggageKg,
    cabinBaggageKg: offer.fare.cabinBaggageKg,
    cancellationPolicy: offer.fare.cancellationPolicy,
    bookingConditions: offer.fare.bookingConditions,
  };
}

/** A flight leg: airline, flight number, airports, local times, duration, fare class and baggage. */
export function FlightLeg({ label, leg, showRules = false }) {
  const offset = dayOffsetLabel(leg.arrivalDayOffset);
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <AirlineMark name={leg.airline} code={leg.airlineCode} logo={leg.airlineLogo} className="size-10" />
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-wide text-leaf-strong">{label}</p>
          <p className="font-bold text-navy">
            {leg.airline} {leg.flightNumber}
          </p>
          <p className="text-xs text-ink/60">
            {formatDate(leg.date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}
            {leg.aircraft ? ` · ${leg.aircraft}` : ''}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3">
        <div className="min-w-0">
          <p className="text-xl font-bold text-navy">{leg.departureTime}</p>
          <p className="text-sm font-bold text-navy">
            {leg.fromCode} · {leg.fromCity}
          </p>
          <p className="truncate text-xs text-ink/60">{leg.fromAirport}</p>
        </div>
        <div className="text-center text-xs font-bold text-ink/60">
          <Plane className="mx-auto size-4 rotate-45 text-leaf" aria-hidden="true" />
          {formatDuration(leg.minutes)}
          <span className="block text-leaf-strong">Non-stop</span>
        </div>
        <div className="min-w-0 text-right">
          <p className="text-xl font-bold text-navy">
            {leg.arrivalTime}
            {offset ? <sup className="ml-0.5 text-xs text-leaf">{offset}</sup> : null}
          </p>
          <p className="text-sm font-bold text-navy">
            {leg.toCode} · {leg.toCity}
          </p>
          <p className="truncate text-xs text-ink/60">{leg.toAirport}</p>
        </div>
      </div>
      {offset ? <p className="text-xs text-ink/60">Arrives {formatDate(leg.arrivalDate)}. Times are local to each airport.</p> : null}

      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink/70">
        <span className="font-bold text-navy">
          {CABIN_LABELS[leg.cabinClass] || 'Cabin not stated'}
          {leg.fareType ? ` · ${leg.fareType}` : ''}
        </span>
        <span className="inline-flex items-center gap-1">
          <Luggage className="size-3.5 text-leaf" aria-hidden="true" /> {baggageLabel(leg.baggageKg, leg.cabinBaggageKg)}
        </span>
        {leg.refundable === null || leg.refundable === undefined ? null : <span>{leg.refundable ? 'Refundable' : 'Non-refundable'}</span>}
      </p>

      {showRules ? (
        <div className="space-y-1 rounded-2xl bg-paper p-3 text-xs text-ink/75 ring-1 ring-line">
          <p>
            <span className="font-bold text-navy">Cancellation and refunds: </span>
            {leg.cancellationPolicy || 'Not stated for this fare.'}
          </p>
          {leg.bookingConditions ? (
            <p>
              <span className="font-bold text-navy">Conditions: </span>
              {leg.bookingConditions}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

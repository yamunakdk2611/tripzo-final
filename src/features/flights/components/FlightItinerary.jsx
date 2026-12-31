import { Plane } from 'lucide-react';

import { StatusBadge } from '@/components/common/StatusBadge';
import { Logo } from '@/components/layout/Logo';
import { GATEWAYS } from '@/features/checkout/gateways';
import { FlightLeg } from '@/features/flights/components/FlightLeg';
import { CABIN_LABELS, PASSENGER_LABELS } from '@/features/flights/lib/display';
import { formatDateTime, formatMoney } from '@/lib/format';

const DOCUMENT_LABELS = {
  passport: 'Passport',
  citizenship: 'Citizenship',
  national_id: 'National ID',
  other: 'ID',
};

function paymentText(booking) {
  if (booking.paymentStatus === 'SIMULATED_SUCCESS') {
    if (booking.paymentProvider === 'demo' || !booking.paymentProvider)
      return 'Paid · demo payment, no money moved';
    return `Paid `;
  }
  if (booking.paymentStatus === 'REFUND_PENDING')
    return 'Paid · refund waiting for approval';
  if (booking.paymentStatus === 'REFUNDED')
    return 'Refunded · demo payment, no money moved';
  if (booking.paymentStatus === 'PENDING')
    return `Waiting for ${GATEWAYS[booking.paymentProvider]?.name || 'payment'}`;
  if (booking.paymentStatus === 'FAILED') return 'Last attempt failed or was cancelled';
  return 'Not paid';
}

function Line({ label, children }) {
  return (
    <div>
      <dt className="text-xs font-bold text-ink/55">{label}</dt>
      <dd className="mt-1 break-words font-bold text-navy">{children}</dd>
    </div>
  );
}

/** Printable Tripzo itinerary. It is never an airline ticket, and only a CONFIRMED booking shows as confirmed. */
export function FlightItinerary({ booking }) {
  const confirmed = booking.status === 'CONFIRMED' || booking.status === 'COMPLETED';
  const legs = [
    booking.outbound ? { label: 'Outbound', leg: booking.outbound } : null,
    booking.inbound ? { label: 'Return', leg: booking.inbound } : null,
  ].filter(Boolean);

  return (
    <article className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-line print:shadow-none">
      <div
        className={
          confirmed
            ? 'bg-mist px-6 py-2.5 text-center text-sm font-bold text-leaf-strong'
            : 'bg-mist px-6 py-2.5 text-center text-sm font-bold text-navy'
        }>
        {confirmed
          ? 'Confirmed Tripzo demo itinerary · not an airline ticket, no airline seat is reserved'
          : booking.status === 'CANCELLED'
            ? 'Cancelled · this itinerary is no longer valid'
            : 'Not confirmed · this itinerary is confirmed only after payment'}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-6 py-4 sm:px-8">
        <Logo />
        <p className="inline-flex items-center gap-2 text-sm font-bold text-navy">
          <Plane className="size-4 text-leaf" aria-hidden="true" /> Flight itinerary
        </p>
      </div>

      <div className="space-y-6 p-6 sm:p-8 print:space-y-4 print:p-6">
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[max-content_1fr_1fr_1fr] lg:gap-x-6 print:grid-cols-[max-content_1fr_1fr_1fr] print:gap-x-6">
          <Line label="Booking reference">
            <span className="font-mono text-sm">{booking.reference}</span>
          </Line>
          <Line label="Itinerary number">
            {booking.itineraryNumber ? (
              <span className="font-mono text-sm">{booking.itineraryNumber}</span>
            ) : (
              'Issued after payment'
            )}
          </Line>
          <Line label="Booking status">
            <StatusBadge status={booking.status} />
          </Line>
          <Line label="Payment">{paymentText(booking)}</Line>
        </dl>

        <div className="space-y-5">
          {legs.map(({ label, leg }, index) => (
            <div
              key={label}
              className={index ? 'border-t border-dashed border-line pt-5' : undefined}>
              <FlightLeg label={label} leg={leg} showRules />
            </div>
          ))}
        </div>

        <div>
          <h3 className="text-sm font-bold text-navy">Passengers</h3>
          <ul className="mt-2 divide-y divide-line rounded-2xl ring-1 ring-line">
            {booking.passengers.map((passenger, index) => (
              <li
                key={index}
                className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-3 text-sm">
                <span className="font-bold text-navy">{passenger.name}</span>
                <span className="text-ink/65">
                  {PASSENGER_LABELS[passenger.type]}
                  {passenger.nationality ? ` · ${passenger.nationality}` : ''}
                  {passenger.documentNumber
                    ? ` · ${DOCUMENT_LABELS[passenger.documentType] || 'ID'} ${passenger.documentNumber}`
                    : ''}
                  {passenger.documentCountry ? ` (${passenger.documentCountry})` : ''}
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="grid gap-6 md:grid-cols-2 print:grid-cols-2">
          <div>
            <h3 className="text-sm font-bold text-navy">Fare breakdown</h3>
            <dl className="mt-2 space-y-1.5 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-ink/65">
                  Fares ({CABIN_LABELS[booking.cabinClass] || booking.cabinClass})
                </dt>
                <dd className="font-bold text-navy">
                  {formatMoney(booking.baseAmount, booking.currency)}
                </dd>
              </div>
              {booking.addonsAmount ? (
                <div className="flex justify-between gap-4">
                  <dt className="text-ink/65">Extras</dt>
                  <dd className="font-bold text-navy">
                    {formatMoney(booking.addonsAmount, booking.currency)}
                  </dd>
                </div>
              ) : null}
              {booking.discount ? (
                <div className="flex justify-between gap-4">
                  <dt className="text-ink/65">Discount</dt>
                  <dd className="font-bold text-navy">
                    -{formatMoney(booking.discount, booking.currency)}
                  </dd>
                </div>
              ) : null}
              {booking.tax ? (
                <div className="flex justify-between gap-4">
                  <dt className="text-ink/65">Tax</dt>
                  <dd className="font-bold text-navy">
                    {formatMoney(booking.tax, booking.currency)}
                  </dd>
                </div>
              ) : null}
              {booking.serviceFee ? (
                <div className="flex justify-between gap-4">
                  <dt className="text-ink/65">Service fee</dt>
                  <dd className="font-bold text-navy">
                    {formatMoney(booking.serviceFee, booking.currency)}
                  </dd>
                </div>
              ) : null}
              <div className="flex justify-between gap-4 border-t border-line pt-2">
                <dt className="font-bold text-navy">Total</dt>
                <dd className="text-lg font-bold text-navy">
                  {formatMoney(booking.totalAmount, booking.currency)}
                </dd>
              </div>
            </dl>
          </div>
          <dl className="space-y-3 text-sm">
            <Line label="Contact">
              {booking.contactEmail}
              <span className="block font-semibold text-ink/65">
                {booking.contactPhone}
              </span>
            </Line>
            <Line label="Booked">{formatDateTime(booking.createdAt)}</Line>
            {booking.confirmedAt ? (
              <Line label="Confirmed">{formatDateTime(booking.confirmedAt)}</Line>
            ) : null}
          </dl>
        </div>

        <p className="rounded-2xl bg-paper p-4 text-xs leading-relaxed text-ink/70 ring-1 ring-line">
          Tripzo is a booking demo. This itinerary is not an airline e-ticket or boarding
          pass, no actual airline seat assignment is provided, and the itinerary number is
          not an airline PNR. Times come from the schedule in Tripzo’s database and are
          local to each airport; check the flight with the airline before you travel.
        </p>
      </div>
    </article>
  );
}

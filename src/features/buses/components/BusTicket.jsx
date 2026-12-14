import { Bus } from 'lucide-react';

import { StatusBadge } from '@/components/common/StatusBadge';
import { Logo } from '@/components/layout/Logo';
import { GATEWAYS } from '@/features/checkout/gateways';
import { nextDayNote, timeOf } from '@/features/buses/components/BusTripCard';
import { formatDate, formatDateTime, formatDuration, formatMoney } from '@/lib/format';

const GENDERS = { male: 'Male', female: 'Female', other: 'Other' };

function paymentLabel(booking) {
  if (booking.paymentStatus === 'PAID') {
    if (booking.paymentProvider === 'demo') return 'Paid · demo';
    const gateway = GATEWAYS[booking.paymentProvider]?.name;
    return gateway ? `Paid · ${gateway} test` : 'Paid';
  }
  return undefined;
}

function Line({ label, children }) {
  return (
    <div>
      <dt className="text-xs font-bold text-[#17202A]/55">{label}</dt>
      <dd className="mt-1 font-extrabold text-[#012438]">{children}</dd>
    </div>
  );
}

/** Printable bus ticket. Only a CONFIRMED booking is shown as valid for travel. */
export function BusTicket({ booking }) {
  const { trip } = booking;
  const confirmed = booking.status === 'CONFIRMED' || booking.status === 'COMPLETED';
  const arrivesLater = nextDayNote(trip.departureAt, trip.arrivalAt);

  return (
    <article className="overflow-hidden rounded-3xl bg-white shadow-[0_28px_70px_-32px_rgba(1,36,56,0.6)] ring-1 ring-[#E2E8F0] print:shadow-none">
      <div className={confirmed ? 'bg-emerald-50 px-6 py-2.5 text-center text-sm font-bold text-emerald-800' : 'bg-amber-100 px-6 py-2.5 text-center text-sm font-bold text-amber-900'}>
        {confirmed
          ? 'Confirmed Tripzo booking · show this ticket and photo ID when boarding'
          : 'Not valid for travel · the ticket is confirmed only after payment'}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] px-6 py-4 sm:px-8">
        <Logo />
        <p className="inline-flex items-center gap-2 text-sm font-extrabold text-[#012438]">
          <Bus className="size-4 text-tz-accent" aria-hidden="true" /> {trip.vehicleCategory === 'jeep' ? 'Jeep ticket' : 'Bus ticket'}
        </p>
      </div>

      <div className="grid md:grid-cols-[1fr_17rem]">
        <div className="p-6 sm:p-8">
          <p className="text-sm font-semibold text-[#17202A]/60">
            {trip.operator} · {trip.busType} · {trip.busNumber}
          </p>

          <div className="mt-4 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 sm:gap-4">
            <div>
              <p className="text-2xl font-extrabold tracking-tight text-[#012438] sm:text-3xl">{trip.fromCity}</p>
              <p className="mt-1 break-words text-sm font-semibold text-[#17202A]/65">{booking.boardingPoint || 'Boarding point'}</p>
              <p className="mt-3 text-xl font-extrabold text-[#012438] sm:text-2xl">{timeOf(trip.departureAt)}</p>
            </div>
            <span className="text-center text-xs font-bold text-[#17202A]/55">{formatDuration(trip.durationMinutes)}</span>
            <div className="text-right">
              <p className="text-2xl font-extrabold tracking-tight text-[#012438] sm:text-3xl">{trip.toCity}</p>
              <p className="mt-1 break-words text-sm font-semibold text-[#17202A]/65">{booking.droppingPoint || 'Dropping point'}</p>
              <p className="mt-3 text-xl font-extrabold text-[#012438] sm:text-2xl">
                {timeOf(trip.arrivalAt)}
                {arrivesLater ? <sup className="ml-0.5 text-xs">{arrivesLater}</sup> : null}
              </p>
            </div>
          </div>

          <dl className="mt-8 grid gap-6 border-t border-[#E2E8F0] pt-6 sm:grid-cols-2">
            <Line label="Travel date">{formatDate(trip.departureAt.slice(0, 10))}</Line>
            <Line label="Contact">
              {booking.contactName}
              <span className="block text-sm font-semibold text-[#17202A]/65">{booking.contactPhone}</span>
            </Line>
          </dl>

          <table className="mt-6 w-full text-left text-sm">
            <caption className="sr-only">Passengers and seats</caption>
            <thead className="text-xs font-bold text-[#17202A]/55">
              <tr>
                <th scope="col" className="py-2">Seat</th>
                <th scope="col" className="py-2">Passenger</th>
                <th scope="col" className="py-2 text-right">Age</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] font-bold text-[#012438]">
              {booking.passengers.map((passenger) => (
                <tr key={passenger.seat}>
                  <td className="py-2 font-mono">{passenger.seat}</td>
                  <td className="py-2">
                    {passenger.fullName}
                    {passenger.gender ? <span className="font-semibold text-[#17202A]/55"> · {GENDERS[passenger.gender]}</span> : null}
                  </td>
                  <td className="py-2 text-right">{passenger.age}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="border-t-2 border-dashed border-[#E2E8F0] bg-[#F7F9FB] p-6 sm:p-8 md:border-l-2 md:border-t-0">
          <dl className="space-y-5">
            <Line label="Booking reference">
              <span className="break-all font-mono text-sm">{booking.bookingReference}</span>
            </Line>
            <div>
              <dt className="text-xs font-bold text-[#17202A]/55">Status</dt>
              <dd className="mt-1 flex flex-wrap gap-1.5">
                <StatusBadge status={booking.status} />
                <StatusBadge status={booking.paymentStatus} label={paymentLabel(booking)} />
              </dd>
            </div>
            <div>
              <dt className="text-xs font-bold text-[#17202A]/55">Fare</dt>
              <dd className="mt-1 space-y-1 text-sm font-semibold text-[#17202A]/75">
                <p className="flex justify-between gap-3">
                  <span>Seats × {booking.seatCount}</span> {formatMoney(booking.subtotal, booking.currency)}
                </p>
                {booking.discount ? (
                  <p className="flex justify-between gap-3">
                    <span>Discount</span> −{formatMoney(booking.discount, booking.currency)}
                  </p>
                ) : null}
                {booking.tax ? (
                  <p className="flex justify-between gap-3">
                    <span>Tax</span> {formatMoney(booking.tax, booking.currency)}
                  </p>
                ) : null}
                {booking.serviceFee ? (
                  <p className="flex justify-between gap-3">
                    <span>Service fee</span> {formatMoney(booking.serviceFee, booking.currency)}
                  </p>
                ) : null}
                <p className="flex justify-between gap-3 border-t border-[#E2E8F0] pt-1 text-base font-extrabold text-[#012438]">
                  <span>Total</span> {formatMoney(booking.totalAmount, booking.currency)}
                </p>
              </dd>
            </div>
            <Line label="Booked on">{formatDateTime(booking.createdAt)}</Line>
          </dl>
        </div>
      </div>

      <div className="space-y-1.5 border-t border-[#E2E8F0] px-6 py-4 text-xs leading-relaxed text-[#17202A]/65 sm:px-8">
        <p>Be at the boarding point at least 15 minutes before departure. Schedules are set by the operator and can change; confirm with {trip.operator}{trip.operatorPhone ? ` (${trip.operatorPhone})` : ''} before you travel.</p>
        {trip.luggagePolicy ? <p>Luggage: {trip.luggagePolicy}</p> : null}
        {trip.cancellationPolicy ? <p>Cancellation: {trip.cancellationPolicy}</p> : null}
        <p>Payments on Tripzo run in the eSewa and Khalti test environments; no real money moves.</p>
      </div>
    </article>
  );
}

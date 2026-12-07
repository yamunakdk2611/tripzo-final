import { StatusBadge } from '@/components/common/StatusBadge';
import { formatDate, formatMoney } from '@/lib/format';

/** Ticket-style summary of a demo booking. The "demo" strip is always visible. */
export function BoardingPass({ booking, cityByCode = {} }) {
  const notch = 'absolute size-6 rounded-full bg-[#F4F8FD]';

  return (
    <div className="overflow-hidden rounded-3xl bg-white shadow-[0_28px_70px_-32px_rgba(1,36,56,0.6)] ring-1 ring-[#BED6E9]">
      <div className="bg-amber-100 px-6 py-2.5 text-center text-sm font-bold text-amber-900">
        Demo booking · not an airline ticket · no payment is taken
      </div>

      <div className="grid md:grid-cols-[1fr_17rem]">
        <div className="p-6 sm:p-8">
          <p className="text-sm font-semibold text-[#020522]/60">
            {booking.airline || 'Airline'} {booking.flightNumber}
          </p>

          <div className="mt-4 grid grid-cols-[1fr_auto_1fr] items-center gap-4">
            <div>
              <p className="text-5xl font-extrabold tracking-tight text-[#12326B]">{booking.fromCode}</p>
              <p className="mt-1 text-sm font-semibold text-[#020522]/65">{cityByCode[booking.fromCode] || 'Departure'}</p>
              <p className="mt-3 text-2xl font-extrabold text-[#12326B]">{booking.departureTime || '—'}</p>
            </div>
            <svg viewBox="0 0 24 24" className="size-8 rotate-90 text-[#F47C52]" fill="currentColor" aria-hidden="true">
              <path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z" />
            </svg>
            <div className="text-right">
              <p className="text-5xl font-extrabold tracking-tight text-[#12326B]">{booking.toCode}</p>
              <p className="mt-1 text-sm font-semibold text-[#020522]/65">{cityByCode[booking.toCode] || 'Arrival'}</p>
              <p className="mt-3 text-2xl font-extrabold text-[#12326B]">{booking.arrivalTime || '—'}</p>
            </div>
          </div>

          <dl className="mt-8 grid gap-6 border-t border-[#BED6E9] pt-6 sm:grid-cols-2">
            <div>
              <dt className="text-xs font-bold text-[#020522]/55">Travel date</dt>
              <dd className="mt-1 font-extrabold text-[#12326B]">{formatDate(booking.travelDate)}</dd>
            </div>
            <div>
              <dt className="text-xs font-bold text-[#020522]/55">Passengers</dt>
              <dd className="mt-1 space-y-0.5 font-extrabold text-[#12326B]">
                {booking.passengers.map((passenger, index) => (
                  <p key={`${passenger.name}-${index}`}>{passenger.name}</p>
                ))}
              </dd>
            </div>
          </dl>
        </div>

        <div className="relative border-t-2 border-dashed border-[#BED6E9] bg-[#F4F8FD] p-6 sm:p-8 md:border-l-2 md:border-t-0">
          <span aria-hidden="true" className={`${notch} -left-3 -top-3`} />
          <span aria-hidden="true" className={`${notch} -right-3 -top-3 md:-bottom-3 md:-left-3 md:right-auto md:top-auto`} />
          <dl className="space-y-5">
            <div>
              <dt className="text-xs font-bold text-[#020522]/55">Booking reference</dt>
              <dd className="mt-1 break-all font-mono text-sm font-bold text-[#12326B]">{booking.reference}</dd>
            </div>
            <div>
              <dt className="text-xs font-bold text-[#020522]/55">Status</dt>
              <dd className="mt-1">
                <StatusBadge status={booking.status} />
              </dd>
            </div>
            <div>
              <dt className="text-xs font-bold text-[#020522]/55">Payment</dt>
              <dd className="mt-1">
                <StatusBadge status={booking.paymentStatus || 'PENDING'} />
              </dd>
            </div>
            <div>
              <dt className="text-xs font-bold text-[#020522]/55">Total</dt>
              <dd className="mt-1 text-2xl font-extrabold text-[#12326B]">{formatMoney(booking.totalAmount, booking.currency)}</dd>
            </div>
          </dl>
        </div>
      </div>
    </div>
  );
}

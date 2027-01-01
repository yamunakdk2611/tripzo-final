'use client';

import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { toast } from 'sonner';

import { Container } from '@/components/common/Container';
import { DetailRow } from '@/components/common/DetailRow';
import { LoadingState, Notice, RequestErrorState } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { buttonVariants } from '@/components/ui/button-variants';
import { AuthPanel } from '@/features/account/components/AuthForms';
import { useCustomer } from '@/features/account/components/CustomerProvider';
import { BookingSteps } from '@/features/flights/components/BookingSteps';
import { FlightLeg, legFromOffer } from '@/features/flights/components/FlightLeg';
import { FlightPassengerForm, passengerTypes } from '@/features/flights/components/FlightPassengerForm';
import { FLIGHT_STEPS, PASSENGER_LABELS, partyLabel } from '@/features/flights/lib/display';
import { flightsService } from '@/features/flights/services/flights';
import { useRequest } from '@/hooks/useRequest';
import { formatDate, formatMoney } from '@/lib/format';
import { priceTotals, travellerFare } from '@/lib/pricing';
import { ApiError, errorMessage } from '@/services/api';

const STAGE_INDEX = { passengers: 1, review: 2 };
const DOCUMENT_LABELS = { passport: 'Passport', citizenship: 'Citizenship', national_id: 'National ID', other: 'ID' };

/** The price the API will charge, previewed with the same fee rates. The server recalculates it when booking. */
function priceBreakdown(legs, types, pricing) {
  const lines = [];
  for (const leg of legs) {
    for (const type of ['ADULT', 'CHILD', 'INFANT']) {
      const count = types.filter((item) => item === type).length;
      if (!count) continue;
      const each = travellerFare(leg.price, type, pricing);
      lines.push({ key: `${leg.id}-${type}`, label: `${leg.fromCode} → ${leg.toCode} · ${count} × ${PASSENGER_LABELS[type].toLowerCase()}`, amount: each * count });
    }
  }
  const subtotal = lines.reduce((sum, line) => sum + line.amount, 0);
  return { lines, totals: priceTotals(subtotal, pricing) };
}

function TripSummary({ checkout, party }) {
  const legs = [checkout.outbound, checkout.inbound].filter(Boolean);
  const { lines, totals } = priceBreakdown(legs, passengerTypes(party), checkout.pricing);
  const currency = checkout.outbound.currency;
  return (
    <aside className="space-y-4 rounded-2xl bg-white p-5 ring-1 ring-line sm:p-6 lg:sticky lg:top-24" aria-label="Trip and price">
      <p className="text-sm font-bold text-ink/65">{partyLabel(party)}</p>
      <dl className="divide-y divide-line">
        {lines.map((line) => (
          <DetailRow key={line.key} label={line.label}>
            {formatMoney(line.amount, currency)}
          </DetailRow>
        ))}
        {totals.discount ? <DetailRow label="Discount">−{formatMoney(totals.discount, currency)}</DetailRow> : null}
        {totals.tax ? <DetailRow label="Tax">{formatMoney(totals.tax, currency)}</DetailRow> : null}
        {totals.serviceFee ? <DetailRow label="Service fee">{formatMoney(totals.serviceFee, currency)}</DetailRow> : null}
      </dl>
      <div className="flex items-baseline justify-between border-t border-line pt-4">
        <span className="font-bold text-ink/70">Total</span>
        <span className="text-2xl font-bold text-navy">{formatMoney(totals.total, currency)}</span>
      </div>
      <p className="text-xs text-ink/55">
        Child and infant prices follow Tripzo’s fare rates. The server re-checks the fare and recalculates the total when you book.
      </p>
    </aside>
  );
}

export default function FlightCheckoutPage({ outbound, inbound, party, search }) {
  const router = useRouter();
  const { customer, loading: customerLoading, refresh } = useCustomer();
  const seatsNeeded = party.adults + party.children;
  const checkoutRequest = useRequest(
    () => flightsService.checkout(outbound, inbound, seatsNeeded),
    [outbound.flightId, outbound.fareId, outbound.date, inbound?.flightId, inbound?.fareId, inbound?.date, seatsNeeded],
  );
  const [stage, setStage] = useState('passengers');
  const [details, setDetails] = useState(null);
  const [booking, setBooking] = useState(false);
  const idempotencyKey = useRef(null);

  const checkout = checkoutRequest.data;
  const legs = checkout ? [checkout.outbound, checkout.inbound].filter(Boolean) : [];
  const international = legs.some((leg) => leg.scope === 'international');
  const lastDate = legs.at(-1)?.travelDate;
  const fromCode = checkout?.outbound.fromCode ?? search.from;
  const toCode = checkout?.outbound.toCode ?? search.to;
  const searchAgain = `/flights?${new URLSearchParams({
    trip: inbound ? 'round_trip' : 'one_way',
    from: fromCode,
    to: toCode,
    date: outbound.date,
    ...(search.departureTime ? { time: search.departureTime } : {}),
    ...(inbound ? { return: inbound.date } : {}),
    adults: String(party.adults),
    children: String(party.children),
    infants: String(party.infants),
  })}`;

  function goTo(next) {
    if (next !== 'review') idempotencyKey.current = null;
    setStage(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function confirm() {
    // One key per reviewed booking: a retry after a dropped connection can't create a second booking.
    idempotencyKey.current ??= crypto.randomUUID();
    setBooking(true);
    const leg = (offer) => ({ flightId: String(offer.id), fareId: String(offer.fareId), date: offer.travelDate, from: offer.fromCode, to: offer.toCode });
    try {
      const created = await flightsService.createBooking(
        {
          source: 'database',
          tripType: checkout.inbound ? 'round_trip' : 'one_way',
          cabinClass: checkout.outbound.cabinClass,
          outbound: leg(checkout.outbound),
          ...(checkout.inbound ? { inbound: leg(checkout.inbound) } : {}),
          passengers: details.passengers,
          contact: { email: details.contactEmail, phone: details.contactPhone },
        },
        idempotencyKey.current,
      );
      toast.success('Booking saved. Pay within 30 minutes to confirm it.');
      router.push(`/flights/booking/${created.reference}`);
    } catch (bookError) {
      setBooking(false);
      toast.error(errorMessage(bookError));
      if (bookError instanceof ApiError && bookError.status === 401) {
        refresh();
      } else if (bookError instanceof ApiError && bookError.status === 409) {
        checkoutRequest.reload();
      } else if (bookError instanceof ApiError && bookError.status === 400) {
        goTo('passengers');
      }
    }
  }

  return (
    <Container className="py-8 sm:py-12">
      <Link href={searchAgain} className="inline-flex items-center gap-1.5 text-sm font-bold text-leaf">
        <ArrowLeft className="size-4" aria-hidden="true" /> Back to search
      </Link>
      <h1 className="mt-4 text-2xl font-bold tracking-tight text-navy sm:text-3xl">Book your flight</h1>
      {fromCode && toCode ? (
        <p className="mt-1 text-sm font-semibold text-ink/65">
          {fromCode} → {toCode} · {formatDate(checkout?.outbound.travelDate ?? outbound.date)}
        </p>
      ) : null}
      <BookingSteps steps={FLIGHT_STEPS} current={STAGE_INDEX[stage]} className="mt-5 max-w-2xl" />

      {checkoutRequest.loading ? <LoadingState rows={3} className="mt-6" label="Checking the flight and fare" /> : null}
      {checkoutRequest.error ? (
        <RequestErrorState
          className="mt-6"
          error={checkoutRequest.error}
          onRetry={checkoutRequest.reload}
          notFoundTitle="This flight or fare is no longer available"
          notFoundDescription="It may have left, been cancelled, or its fare may have expired. Search again to see current flights."
          notFoundAction={
            <Link href={searchAgain} className={buttonVariants({ variant: 'default' })}>
              Search again
            </Link>
          }
        />
      ) : null}

      {checkout ? (
        <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="min-w-0 space-y-6">
            <section className="space-y-5 rounded-2xl bg-white p-5 ring-1 ring-line sm:p-6" aria-label="Your flights">
              {legs.map((offer, index) => (
                <div key={offer.id} className={index ? 'border-t border-line pt-5' : undefined}>
                  <FlightLeg label={index ? 'Return' : 'Outbound'} leg={legFromOffer(offer)} showRules={stage === 'review'} />
                </div>
              ))}
            </section>

            <Notice tone="warn" title="A demo reservation, not an airline ticket">
              Tripzo is not connected to airline reservation systems. No airline seat is held and no official e-ticket is issued. After successful test
              payment, you receive a Tripzo booking confirmation and itinerary; actual airline seat assignments are not provided.
            </Notice>

            {stage === 'passengers' ? (
              <FlightPassengerForm
                party={party}
                travelDate={checkout.outbound.travelDate}
                lastDate={lastDate}
                international={international}
                customer={customer}
                defaultValues={details}
                onBack={() => router.push(searchAgain)}
                onSubmit={(values) => {
                  setDetails(values);
                  goTo('review');
                }}
              />
            ) : null}

            {stage === 'review' && details ? (
              <section className="space-y-5 rounded-2xl bg-white p-5 ring-1 ring-line sm:p-6" aria-labelledby="review-title">
                <h2 id="review-title" className="text-lg font-bold text-navy">
                  Check your booking
                </h2>
                <dl className="divide-y divide-line">
                  <DetailRow label="Contact">
                    {details.contactEmail}
                    <span className="block font-semibold text-ink/65">{details.contactPhone}</span>
                  </DetailRow>
                  {details.passengers.map((passenger, index) => (
                    <DetailRow key={index} label={PASSENGER_LABELS[passenger.type]}>
                      {passenger.firstName} {passenger.lastName}
                      <span className="block font-semibold text-ink/65">
                        Born {formatDate(passenger.dateOfBirth)} · {passenger.nationality}
                        {passenger.documentNumber ? ` · ${DOCUMENT_LABELS[passenger.documentType] || 'ID'} ending ${passenger.documentNumber.slice(-3)}` : ''}
                      </span>
                    </DetailRow>
                  ))}
                </dl>

                <Notice tone="warn" title="A demo reservation, not an airline ticket">
                  Tripzo isn’t connected to airline reservation systems. No airline seat is held and no e-ticket is issued; you’ll get a Tripzo itinerary
                  after a successful test payment. Actual airline seat assignments are not provided.
                </Notice>
                <Notice tone="info">
                  Confirming saves the booking and temporarily reserves this date’s demo seat allocation for 30 minutes. The countdown starts after you
                  confirm. The booking is confirmed only after eSewa verifies successful payment. Failed, cancelled, or expired payments release the allocation.
                </Notice>

                {customerLoading ? <LoadingState rows={1} /> : null}
                {!customerLoading && !customer ? (
                  <div className="space-y-4">
                    <Notice title="Sign in to finish booking">
                      Searching is open to everyone, but bookings are saved to your account so only you can see and pay for them. Your details stay filled
                      in while you sign in.
                    </Notice>
                    <AuthPanel />
                  </div>
                ) : null}

                <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
                  <Button variant="outline" onClick={() => goTo('passengers')} disabled={booking}>
                    Edit passengers
                  </Button>
                  <Button variant="accent" size="lg" onClick={confirm} loading={booking} disabled={!customer}>
                    Confirm and pay
                  </Button>
                </div>
              </section>
            ) : null}
          </div>

          <TripSummary checkout={checkout} party={party} />
        </div>
      ) : null}
    </Container>
  );
}

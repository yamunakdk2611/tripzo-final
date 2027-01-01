'use client';

import { ArrowLeft, Clock, MapPin } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { toast } from 'sonner';

import { Container } from '@/components/common/Container';
import { DetailRow } from '@/components/common/DetailRow';
import { Field, Select } from '@/components/common/form';
import { LoadingState, Notice, RequestErrorState } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { buttonVariants } from '@/components/ui/button-variants';
import { AuthPanel } from '@/features/account/components/AuthForms';
import { useCustomer } from '@/features/account/components/CustomerProvider';
import { BusPassengerForm } from '@/features/buses/components/BusPassengerForm';
import { StopList, VehicleBadge, nextDayNote, timeOf } from '@/features/buses/components/BusTripCard';
import { SeatMap } from '@/features/buses/components/SeatMap';
import { BUS_STEPS, MAX_BUS_PASSENGERS } from '@/features/buses/constants';
import { busesService } from '@/features/buses/services/buses';
import { BookingSteps } from '@/features/flights/components/BookingSteps';
import { useRequest } from '@/hooks/useRequest';
import { formatDate, formatDuration, formatMoney, nowTimeInNepal, pluralize, todayInNepal } from '@/lib/format';
import { DEFAULT_PRICING, priceTotals } from '@/lib/pricing';
import { ApiError, errorMessage } from '@/services/api';

const STAGE_INDEX = { seats: 0, details: 1, review: 2 };

function TripSummary({ trip, seats, boarding, dropping, pricing }) {
  const totals = priceTotals(trip.fare * seats.length, pricing);
  return (
    <aside className="space-y-4 rounded-2xl bg-white p-5 ring-1 ring-line sm:p-6 lg:sticky lg:top-24">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <p className="font-bold text-navy">{trip.operator}</p>
          <VehicleBadge category={trip.vehicleCategory} />
        </div>
        <p className="text-sm text-ink/65">
          {trip.busType} · {trip.busNumber}
        </p>
      </div>
      <dl className="divide-y divide-line">
        <DetailRow label="Route">
          {trip.fromCity} → {trip.toCity}
        </DetailRow>
        <DetailRow label="Departs">
          {formatDate(trip.departureAt.slice(0, 10))}, {timeOf(trip.departureAt)}
        </DetailRow>
        <DetailRow label="Arrives">
          {timeOf(trip.arrivalAt)}
          {nextDayNote(trip.departureAt, trip.arrivalAt) ? ` (${formatDate(trip.arrivalAt.slice(0, 10))})` : ''}
        </DetailRow>
        {boarding ? <DetailRow label="Boarding">{boarding}</DetailRow> : null}
        {dropping ? <DetailRow label="Dropping">{dropping}</DetailRow> : null}
        <DetailRow label="Seats">{seats.length ? seats.join(', ') : '—'}</DetailRow>
        <DetailRow label={`Fare × ${seats.length}`}>{formatMoney(totals.subtotal, trip.currency)}</DetailRow>
        {totals.discount ? <DetailRow label="Discount">−{formatMoney(totals.discount, trip.currency)}</DetailRow> : null}
        {totals.tax ? <DetailRow label="Tax">{formatMoney(totals.tax, trip.currency)}</DetailRow> : null}
        {totals.serviceFee ? <DetailRow label="Service fee">{formatMoney(totals.serviceFee, trip.currency)}</DetailRow> : null}
      </dl>
      <div className="flex items-baseline justify-between border-t border-line pt-4">
        <span className="font-bold text-ink/70">Total</span>
        <span className="text-2xl font-bold text-navy">{formatMoney(totals.total, trip.currency)}</span>
      </div>
      <p className="text-xs text-ink/55">The server recalculates the total when you book.</p>
    </aside>
  );
}

export default function BusTripPage({ scheduleId, passengers: wanted, date }) {
  const router = useRouter();
  const { customer, loading: customerLoading, refresh } = useCustomer();
  const schedule = useRequest(() => busesService.schedule(scheduleId, date || undefined), [scheduleId, date]);
  const pricingRequest = useRequest(() => busesService.pricing(), []);
  const pricing = pricingRequest.data || DEFAULT_PRICING.bus;

  const [stage, setStage] = useState('seats');
  const [seats, setSeats] = useState([]);
  const [points, setPoints] = useState({ boarding: '', dropping: '' });
  const [details, setDetails] = useState(null);
  const [booking, setBooking] = useState(false);
  const idempotencyKey = useRef(null);

  const trip = schedule.data;
  const target = Math.min(MAX_BUS_PASSENGERS, Math.max(1, wanted));
  const boarding = points.boarding || trip?.points.boarding[0] || '';
  const dropping = points.dropping || trip?.points.dropping.at(-1) || '';
  const departed = trip && trip.departureAt <= `${todayInNepal()} ${nowTimeInNepal()}`;
  const bookable = trip && trip.scheduleStatus === 'scheduled' && !departed;

  function goTo(next) {
    if (next !== 'review') idempotencyKey.current = null;
    setStage(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function continueToDetails() {
    if (seats.length !== target) return toast.error(`Choose exactly ${target} ${target === 1 ? 'seat' : 'seats'} to match your passenger count.`);
    if (boarding && boarding === dropping) return toast.error('Choose different boarding and dropping points.');
    goTo('details');
  }

  async function confirm() {
    // One key per reviewed booking: a retry after a dropped connection can't create a second booking.
    idempotencyKey.current ??= crypto.randomUUID();
    setBooking(true);
    try {
      const created = await busesService.book(
        {
          scheduleId: trip.id,
          travelDate: trip.departureAt.slice(0, 10),
          contactName: details.contactName,
          contactEmail: details.contactEmail,
          contactPhone: details.contactPhone,
          boardingPoint: boarding || undefined,
          droppingPoint: dropping || undefined,
          passengers: details.passengers.map((passenger) => ({ ...passenger, gender: passenger.gender || null })),
        },
        idempotencyKey.current,
      );
      toast.success('Seats held for 30 minutes. Pay now to confirm your ticket.');
      router.push(`/buses/booking/${created.bookingReference}`);
    } catch (bookError) {
      setBooking(false);
      toast.error(errorMessage(bookError));
      if (bookError instanceof ApiError && bookError.status === 401) {
        refresh();
        goTo('details');
      } else if (bookError instanceof ApiError && bookError.status === 409) {
        setSeats([]);
        schedule.reload();
        goTo('seats');
      }
    }
  }

  return (
    <Container className="py-8 sm:py-12">
      <Link href="/buses" className="no-print inline-flex items-center gap-1.5 text-sm font-bold text-leaf">
        <ArrowLeft className="size-4" aria-hidden="true" /> Back to search
      </Link>

      {schedule.loading ? <LoadingState rows={3} className="mt-6" label="Loading seat plan" /> : null}
      {schedule.error ? (
        <RequestErrorState
          className="mt-6"
          error={schedule.error}
          onRetry={schedule.reload}
          notFoundTitle="This departure isn’t available"
          notFoundDescription="It may have been cancelled or removed. Search again to see current departures."
          notFoundAction={<Link href="/buses" className={buttonVariants({ variant: 'default' })}>Search buses</Link>}
        />
      ) : null}

      {trip ? (
        <>
          <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-navy sm:text-3xl">
                {trip.fromCity} → {trip.toCity}
              </h1>
              <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink/65">
                <span>{formatDate(trip.departureAt.slice(0, 10))}</span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="size-3.5" aria-hidden="true" /> {timeOf(trip.departureAt)} – {timeOf(trip.arrivalAt)} ({formatDuration(trip.durationMinutes)})
                </span>
                <span>{pluralize(trip.availableSeats, 'seat')} free</span>
              </p>
            </div>
          </div>
          {bookable ? <BookingSteps steps={BUS_STEPS} current={STAGE_INDEX[stage]} className="no-print mt-5 max-w-2xl" /> : null}

          {!bookable ? (
            <Notice tone="warn" title="This departure can’t be booked" className="mt-6">
              {departed ? 'It has already left.' : 'It has been cancelled or completed.'}{' '}
              <Link href="/buses" className="font-bold underline">
                Search other departures
              </Link>
            </Notice>
          ) : (
            <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
              <div className="min-w-0 space-y-6">
                {stage === 'seats' ? (
                  <>
                    <section className="rounded-2xl bg-white p-5 ring-1 ring-line sm:p-6" aria-labelledby="seat-title">
                      <h2 id="seat-title" className="text-lg font-bold text-navy">
                        Choose {pluralize(target, 'seat')}
                      </h2>
                      <p className="mb-5 mt-1 text-sm text-ink/65">
                        You can pick up to {MAX_BUS_PASSENGERS} seats. Selected {seats.length} of {target}.
                      </p>
                      <SeatMap
                        layout={trip.layout}
                        reservedSeats={trip.reservedSeats}
                        occupiedSeats={trip.occupiedSeats}
                        selected={seats}
                        maxSeats={target}
                        onChange={setSeats}
                      />
                    </section>

                    {trip.points.boarding.length || trip.points.dropping.length ? (
                      <section className="rounded-2xl bg-white p-5 ring-1 ring-line sm:p-6" aria-labelledby="points-title">
                        <h2 id="points-title" className="text-lg font-bold text-navy">
                          Boarding and dropping
                        </h2>
                        <p className="mt-1 text-sm text-ink/65">The fare is the same wherever you get on or off.</p>
                        <div className="mt-4 grid gap-4 sm:grid-cols-2">
                          <Field label="Boarding point">
                            <Select value={boarding} onChange={(event) => setPoints((value) => ({ ...value, boarding: event.target.value }))}>
                              {trip.points.boarding.map((name) => (
                                <option key={name} value={name}>
                                  {name}
                                </option>
                              ))}
                            </Select>
                          </Field>
                          <Field label="Dropping point">
                            <Select value={dropping} onChange={(event) => setPoints((value) => ({ ...value, dropping: event.target.value }))}>
                              {trip.points.dropping.map((name) => (
                                <option key={name} value={name}>
                                  {name}
                                </option>
                              ))}
                            </Select>
                          </Field>
                        </div>
                        {trip.stops.length ? (
                          <details className="mt-4">
                            <summary className="cursor-pointer text-sm font-bold text-navy">
                              <MapPin className="mr-1 inline size-4 text-leaf" aria-hidden="true" />
                              All stops on this route
                            </summary>
                            <StopList trip={trip} className="mt-3" />
                          </details>
                        ) : null}
                      </section>
                    ) : null}

                    <div className="flex justify-end">
                      <Button variant="accent" size="lg" onClick={continueToDetails} disabled={seats.length !== target}>
                        Continue with {pluralize(target, 'seat')}
                      </Button>
                    </div>
                  </>
                ) : null}

                {stage === 'details' ? (
                  customerLoading ? (
                    <LoadingState rows={2} />
                  ) : customer ? (
                    <BusPassengerForm
                      seats={seats}
                      customer={customer}
                      defaultValues={details}
                      onBack={() => goTo('seats')}
                      onSubmit={(values) => {
                        setDetails(values);
                        goTo('review');
                      }}
                    />
                  ) : (
                    <div className="space-y-4">
                      <Notice title="Sign in to book">
                        Searching is open to everyone, but tickets are saved to your account. Your seats ({seats.join(', ')}) stay selected while you sign in.
                      </Notice>
                      <AuthPanel />
                    </div>
                  )
                ) : null}

                {stage === 'review' && details ? (
                  <section className="space-y-5 rounded-2xl bg-white p-5 ring-1 ring-line sm:p-6" aria-labelledby="review-title">
                    <h2 id="review-title" className="text-lg font-bold text-navy">
                      Check your booking
                    </h2>
                    <dl className="divide-y divide-line">
                      <DetailRow label="Contact">
                        {details.contactName}
                        <span className="block font-semibold text-ink/65">
                          {details.contactPhone} · {details.contactEmail}
                        </span>
                      </DetailRow>
                      {details.passengers.map((passenger) => (
                        <DetailRow key={passenger.seat} label={`Seat ${passenger.seat}`}>
                          {passenger.fullName}, {passenger.age}
                        </DetailRow>
                      ))}
                    </dl>
                    {trip.cancellationPolicy || trip.luggagePolicy ? (
                      <div className="space-y-2 rounded-2xl bg-paper p-4 text-sm text-ink/75 ring-1 ring-line">
                        {trip.luggagePolicy ? (
                          <p>
                            <span className="font-bold text-navy">Luggage: </span>
                            {trip.luggagePolicy}
                          </p>
                        ) : null}
                        {trip.cancellationPolicy ? (
                          <p>
                            <span className="font-bold text-navy">Cancellation: </span>
                            {trip.cancellationPolicy}
                          </p>
                        ) : null}
                      </div>
                    ) : null}
                    <Notice tone="info">
                      Confirming saves the booking and temporarily reserves the selected seats for 30 minutes. The countdown starts after confirmation.
                      Failed, cancelled, or expired payment releases the temporary allocation. The ticket is confirmed only after eSewa verifies payment.
                      Unpaid bookings can be cancelled online; once paid, contact Tripzo support to cancel.
                    </Notice>
                    <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
                      <Button variant="outline" onClick={() => goTo('details')} disabled={booking}>
                        Edit passengers
                      </Button>
                      <Button variant="accent" size="lg" onClick={confirm} loading={booking}>
                        Hold seats and pay
                      </Button>
                    </div>
                  </section>
                ) : null}
              </div>

              <TripSummary trip={trip} seats={seats} boarding={boarding} dropping={dropping} pricing={pricing} />
            </div>
          )}
        </>
      ) : null}
    </Container>
  );
}

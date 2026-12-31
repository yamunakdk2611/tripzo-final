'use client';

import { Phone, Printer } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';

import { Container } from '@/components/common/Container';
import { DetailRow } from '@/components/common/DetailRow';
import { ConfirmDialog } from '@/components/common/Modal';
import { StatusBadge } from '@/components/common/StatusBadge';
import { LoadingState, Notice, RequestErrorState } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { buttonVariants } from '@/components/ui/button-variants';
import { TaxiMap } from '@/features/taxi/components/TaxiMap';
import { useCustomer } from '@/features/account/components/CustomerProvider';
import { SignInToView } from '@/features/account/components/SignInToView';
import { PaymentPanel } from '@/features/checkout/components/PaymentPanel';
import { useGatewayReturn } from '@/features/checkout/hooks/useGatewayReturn';
import { checkoutActions } from '@/features/checkout/services/checkout';
import { taxiService } from '@/features/taxi/services/taxi';
import { useRequest } from '@/hooks/useRequest';
import { formatDate, formatMoney, formatTime } from '@/lib/format';
import { errorMessage } from '@/services/api';

export default function TaxiBookingPage({ reference }) {
  const { customer, loading: customerLoading } = useCustomer();
  const { data, error, loading, reload } = useRequest(() => taxiService.booking(reference), [reference, customer?.id], {
    enabled: Boolean(customer),
  });
  const [updated, setUpdated] = useState(null);
  const [pollError, setPollError] = useState(null);
  const [confirming, setConfirming] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const paymentActions = useMemo(() => checkoutActions('taxi', reference), [reference]);
  const verifying = useGatewayReturn(paymentActions.verify, setUpdated);
  const booking = updated || data;

  useEffect(() => {
    if (!booking || ['COMPLETED', 'CANCELLED', 'NO_DRIVER_FOUND'].includes(booking.status)) return undefined;
    const interval = window.setInterval(async () => {
      try {
        setUpdated(await taxiService.booking(reference));
        setPollError(null);
      } catch (pollErrorValue) {
        setPollError(errorMessage(pollErrorValue));
      }
    }, 5000);
    return () => window.clearInterval(interval);
  }, [booking, reference]);

  async function cancel() {
    setCancelling(true);
    try {
      setUpdated(await taxiService.cancel(reference));
      toast.success('Taxi booking cancelled');
      setConfirming(false);
    } catch (cancelError) {
      toast.error(errorMessage(cancelError));
    } finally {
      setCancelling(false);
    }
  }

  async function searchAgain() {
    setRetrying(true);
    try {
      setUpdated(await taxiService.retry(reference));
      toast.success('Searching for a driver again');
    } catch (retryError) {
      toast.error(errorMessage(retryError));
    } finally {
      setRetrying(false);
    }
  }

  return (
    <Container className="max-w-3xl py-10 sm:py-14">
      <h1 className="text-3xl font-bold tracking-tight text-navy">Your taxi booking</h1>

      <div className="mt-8 space-y-6">
        {customerLoading || (customer && loading && !booking) ? <LoadingState rows={2} /> : null}
        {!customerLoading && !customer ? <SignInToView what="ride" /> : null}
        {error && !booking ? (
          <RequestErrorState
            error={error}
            onRetry={reload}
            notFoundTitle="We couldn’t find this taxi booking"
            notFoundDescription="Check the reference, and make sure you’re signed in to the account that booked it."
            notFoundAction={<Link href="/find-booking" className={buttonVariants({ variant: 'default' })}>Find a booking</Link>}
          />
        ) : null}

        {booking && customer ? (
          <>
            {verifying ? <Notice tone="info">Checking your payment with {verifying}…</Notice> : null}
            {pollError ? <Notice tone="warn">Live status could not be refreshed: {pollError}</Notice> : null}
            <section className="rounded-2xl bg-white p-6 ring-1 ring-line sm:p-8">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <p className="text-xl font-bold text-navy">
                  {booking.pickupLocation} → {booking.destination}
                </p>
                <StatusBadge status={booking.status} />
              </div>
              <dl className="mt-4 divide-y divide-line">
                <DetailRow label="Reference"><span className="break-all font-mono">{booking.bookingReference}</span></DetailRow>
                <DetailRow label="Name">{booking.customerName}</DetailRow>
                <DetailRow label="Pickup">{formatDate(booking.pickupDate)} at {formatTime(booking.pickupTime)}</DetailRow>
                <DetailRow label="Passengers">{booking.passengers}</DetailRow>
                <DetailRow label="Fare">{formatMoney(booking.totalAmount, booking.currency)}</DetailRow>
                <DetailRow label="Payment">
                  {booking.paymentMethod === 'cash' ? 'Cash to driver' : 'Online'} · <StatusBadge status={booking.paymentStatus} />
                </DetailRow>
                {booking.driver ? (
                  <DetailRow label="Driver">
                    {booking.driver.name}
                    {booking.driver.vehicleNumber ? ` · ${booking.driver.vehicleNumber}` : ''}
                    {booking.driver.phone ? (
                      <a href={`tel:${booking.driver.phone}`} className="mt-1 flex min-h-10 items-center justify-end gap-1.5 text-leaf underline">
                        <Phone className="size-3.5" aria-hidden="true" /> {booking.driver.phone}
                      </a>
                    ) : null}
                  </DetailRow>
                ) : null}
              </dl>
            </section>

            {booking.paymentMethod === 'online' && ['REQUESTED', 'PENDING'].includes(booking.status) && booking.paymentStatus !== 'PAID' ? (
              <PaymentPanel booking={booking} actions={paymentActions} onUpdated={setUpdated} />
            ) : null}
            {booking.paymentMethod === 'online' && booking.paymentStatus === 'PAID' && booking.status === 'REQUESTED' ? (
              <Notice tone="info">Payment received. Your driver search will begin when your scheduled pickup is near.</Notice>
            ) : null}

            {booking.pickup && booking.dropoff ? (
              <section className="rounded-2xl bg-white p-4 ring-1 ring-line sm:p-6" aria-label="Taxi route and driver map">
                <h2 className="mb-3 text-lg font-bold text-navy">Ride map</h2>
                <p className="mb-3 text-sm text-ink/65">
                  {booking.distanceKm ? `${booking.distanceKm} km` : 'Distance unavailable'}
                  {booking.estimatedMinutes ? ` · about ${booking.estimatedMinutes} minutes` : ''}
                </p>
                <TaxiMap
                  pickup={booking.pickup}
                  dropoff={booking.dropoff}
                  driverLocation={booking.driverLocation}
                  routePolyline={booking.routePolyline}
                />
                {booking.driverLocation && booking.driverLocation.ageSeconds > 60 ? (
                  <p className="mt-2 text-sm text-ink/60">Last driver location update was {Math.floor(booking.driverLocation.ageSeconds / 60)} minutes ago.</p>
                ) : null}
              </section>
            ) : null}

            {booking.status === 'NO_DRIVER_FOUND' ? (
              <Notice title="No driver found">No driver was free for this ride. Search again, or cancel the booking.</Notice>
            ) : !booking.driver && booking.canCancel ? (
              <Notice title="Driver not assigned yet">A driver is assigned before pickup. Check this page again — the details appear here.</Notice>
            ) : null}

            <div className="no-print flex flex-wrap gap-3">
              <Button variant="outline" onClick={() => window.print()}>
                <Printer /> Print
              </Button>
              {booking.status === 'NO_DRIVER_FOUND' ? (
                <Button onClick={searchAgain} loading={retrying}>
                  Search again
                </Button>
              ) : null}
              {booking.canCancel ? (
                <Button variant="outline" onClick={() => setConfirming(true)}>
                  Cancel booking
                </Button>
              ) : null}
              <Link href="/taxi" className={buttonVariants({ variant: 'ghost' })}>
                Book another taxi
              </Link>
            </div>
          </>
        ) : null}
      </div>

      <ConfirmDialog
        open={confirming}
        title="Cancel this taxi booking?"
        message="The pickup is cancelled and the driver is released. This can’t be undone."
        confirmLabel="Cancel booking"
        danger
        loading={cancelling}
        onConfirm={cancel}
        onClose={() => setConfirming(false)}
      />
    </Container>
  );
}

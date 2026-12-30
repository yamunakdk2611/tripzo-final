'use client';

import { Copy, Loader2, Printer } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';

import { Container } from '@/components/common/Container';
import { LoadingState, Notice, RequestErrorState } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { buttonVariants } from '@/components/ui/button-variants';
import { CancelBookingDialog } from '@/features/account/components/CancelBookingDialog';
import { AuthPanel } from '@/features/account/components/AuthForms';
import { useCustomer } from '@/features/account/components/CustomerProvider';
import { PaymentPanel } from '@/features/checkout/components/PaymentPanel';
import { useGatewayReturn } from '@/features/checkout/hooks/useGatewayReturn';
import { checkoutActions } from '@/features/checkout/services/checkout';
import { BookingSteps } from '@/features/flights/components/BookingSteps';
import { FlightItinerary } from '@/features/flights/components/FlightItinerary';
import { FLIGHT_STEPS } from '@/features/flights/lib/display';
import { flightsService } from '@/features/flights/services/flights';
import { useRequest } from '@/hooks/useRequest';

/** Minutes and seconds left on the unpaid hold, counted down from the server's figure. */
function useHoldCountdown(seconds) {
  const [elapsed, setElapsed] = useState({ from: seconds, value: 0 });
  useEffect(() => {
    if (!seconds) return undefined;
    const started = Date.now();
    const timer = setInterval(() => setElapsed({ from: seconds, value: Math.floor((Date.now() - started) / 1000) }), 1000);
    return () => clearInterval(timer);
  }, [seconds]);
  return Math.max(0, seconds - (elapsed.from === seconds ? elapsed.value : 0));
}

export default function BookingStatusPage({ reference }) {
  const { customer, loading: customerLoading } = useCustomer();
  const { data, error, loading, reload } = useRequest(() => flightsService.getBooking(reference), [reference, customer?.id], {
    enabled: Boolean(customer),
  });
  const [updated, setUpdated] = useState(null);
  const paymentActions = useMemo(() => checkoutActions('flight', reference), [reference]);
  const verifying = useGatewayReturn(paymentActions.verify, setUpdated);
  const [cancelling, setCancelling] = useState(false);
  const booking = updated || data;
  const holdLeft = useHoldCountdown(booking?.holdExpiresInSeconds ?? 0);

  const awaitingPayment = booking?.status === 'PENDING_PAYMENT' && booking.paymentStatus !== 'SIMULATED_SUCCESS';
  const confirmed = booking?.status === 'CONFIRMED' || booking?.status === 'COMPLETED';
  const paymentReleased = ['FAILED', 'CANCELLED'].includes(booking?.paymentStatus);

  async function copyReference() {
    try {
      await navigator.clipboard.writeText(reference);
      toast.success('Reference copied');
    } catch {
      toast.error('Could not copy. Select the reference and copy it manually.');
    }
  }

  return (
    <Container className="max-w-4xl py-10 sm:py-14 print:py-0">
      <h1 className="no-print text-3xl font-bold tracking-tight text-navy">{confirmed ? 'Your flight itinerary' : 'Your flight booking'}</h1>
      {booking && booking.status !== 'CANCELLED' ? (
        <BookingSteps steps={FLIGHT_STEPS} current={confirmed ? 4 : 3} className="no-print mt-5 max-w-2xl" />
      ) : null}

      <div className="mt-8 space-y-6 print:mt-0">
        {verifying ? (
          <Notice tone="info">
            <p className="flex items-center gap-2 font-bold" role="status">
              <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Checking your payment with {verifying}…
            </p>
          </Notice>
        ) : null}

        {customerLoading || (customer && loading) ? <LoadingState rows={2} /> : null}

        {!customerLoading && !customer ? (
          <div className="space-y-4">
            <Notice title="Sign in to see this booking">Flight bookings are kept in the account that made them.</Notice>
            <AuthPanel />
          </div>
        ) : null}

        {error ? (
          <RequestErrorState
            error={error}
            onRetry={reload}
            notFoundTitle="We couldn’t find this flight booking"
            notFoundDescription="Check the reference, and make sure you’re signed in to the account that booked it."
            notFoundAction={
              <Link href="/account" className={buttonVariants({ variant: 'default' })}>
                My bookings
              </Link>
            }
          />
        ) : null}

        {booking && customer ? (
          <>
            {awaitingPayment && !verifying ? (
              <>
                {paymentReleased ? (
                  <Notice tone="warn" title="This payment attempt did not complete">
                    The temporary demo seat allocation has been released. You can retry payment while seats remain; the booking is confirmed only after
                    eSewa verifies a successful payment.
                  </Notice>
                ) : holdLeft > 0 ? (
                  <Notice tone="info" title="Booking saved, payment needed">
                    Your place in Tripzo’s demo allocation is held for{' '}
                    <span className="font-bold tabular-nums">
                      {Math.floor(holdLeft / 60)}:{String(holdLeft % 60).padStart(2, '0')}
                    </span>{' '}
                    more. The booking is confirmed only after the payment succeeds.
                  </Notice>
                ) : (
                  <Notice tone="warn" title="Your 30-minute demo allocation has expired">
                    The temporary allocation has been released. You can retry payment while seats remain; the booking is confirmed only after eSewa
                    verifies a successful payment.
                  </Notice>
                )}
                <PaymentPanel booking={booking} actions={paymentActions} onUpdated={setUpdated} />
              </>
            ) : null}

            {booking.status === 'CANCELLED' ? <Notice tone="danger">This booking was cancelled.</Notice> : null}

            <FlightItinerary booking={booking} />

            <div className="no-print flex flex-wrap gap-3">
              <Button variant="outline" onClick={copyReference}>
                <Copy /> Copy reference
              </Button>
              <Button variant="outline" onClick={() => window.print()}>
                <Printer /> Print or save as PDF
              </Button>
              {['PENDING_PAYMENT', 'CONFIRMED'].includes(booking.status) ? (
                <Button variant="outline" onClick={() => setCancelling(true)}>
                  Cancel booking
                </Button>
              ) : null}
              <Link href="/account" className={buttonVariants({ variant: 'ghost' })}>
                My bookings
              </Link>
              <Link href="/flights" className={buttonVariants({ variant: 'ghost' })}>
                Book another flight
              </Link>
            </div>
          </>
        ) : null}
      </div>

      <CancelBookingDialog
        open={cancelling}
        service="flight"
        reference={reference}
        onClose={() => setCancelling(false)}
        onCancelled={() => {
          setCancelling(false);
          setUpdated(null);
          reload();
        }}
      />
    </Container>
  );
}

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
import { useCustomer } from '@/features/account/components/CustomerProvider';
import { SignInToView } from '@/features/account/components/SignInToView';
import { BusTicket } from '@/features/buses/components/BusTicket';
import { BUS_STEPS } from '@/features/buses/constants';
import { busesService } from '@/features/buses/services/buses';
import { PaymentPanel } from '@/features/checkout/components/PaymentPanel';
import { useGatewayReturn } from '@/features/checkout/hooks/useGatewayReturn';
import { checkoutActions } from '@/features/checkout/services/checkout';
import { BookingSteps } from '@/features/flights/components/BookingSteps';
import { useRequest } from '@/hooks/useRequest';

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

export default function BusBookingPage({ reference }) {
  const { customer, loading: customerLoading } = useCustomer();
  const { data, error, loading, reload } = useRequest(() => busesService.booking(reference), [reference, customer?.id], {
    enabled: Boolean(customer),
  });
  const [updated, setUpdated] = useState(null);
  const [confirming, setConfirming] = useState(false);
  const paymentActions = useMemo(() => checkoutActions('bus', reference), [reference]);
  // The payment check needs only the reference, so it runs even before the session has loaded.
  const verifying = useGatewayReturn(paymentActions.verify, setUpdated);
  const booking = updated || data;
  const holdLeft = useHoldCountdown(booking?.holdExpiresInSeconds ?? 0);

  const awaitingPayment = booking?.status === 'PENDING' && booking.paymentStatus !== 'PAID';
  const paymentReleased = ['FAILED', 'CANCELLED'].includes(booking?.attemptPaymentStatus);
  const step = booking?.status === 'CONFIRMED' || booking?.status === 'COMPLETED' ? 4 : 3;

  async function copyReference() {
    try {
      await navigator.clipboard.writeText(reference);
      toast.success('Reference copied');
    } catch {
      toast.error('Could not copy. Select the reference and copy it manually.');
    }
  }

  return (
    <Container className="max-w-4xl py-10 sm:py-14">
      <h1 className="text-3xl font-bold tracking-tight text-navy">Your bus ticket</h1>
      {booking && booking.status !== 'CANCELLED' ? <BookingSteps steps={BUS_STEPS} current={step} className="no-print mt-5 max-w-2xl" /> : null}

      <div className="mt-8 space-y-6">
        {verifying ? (
          <Notice tone="info">
            <p className="flex items-center gap-2 font-bold" role="status">
              <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Checking your payment with {verifying}…
            </p>
          </Notice>
        ) : null}

        {customerLoading || (customer && loading) ? <LoadingState rows={2} /> : null}

        {!customerLoading && !customer ? <SignInToView what="ticket" /> : null}

        {error ? (
          <RequestErrorState
            error={error}
            onRetry={reload}
            notFoundTitle="We couldn’t find this bus ticket"
            notFoundDescription="Check the reference, and make sure you’re signed in to the account that booked it."
            notFoundAction={<Link href="/account" className={buttonVariants({ variant: 'default' })}>My bookings</Link>}
          />
        ) : null}

        {booking && customer ? (
          <>
            {awaitingPayment && !verifying ? (
              <>
                {paymentReleased ? (
                  <Notice tone="warn" title="This payment attempt did not complete">
                    Your temporary seat allocation was released. You can retry while these seats remain available; the ticket is confirmed only after
                    eSewa verifies successful payment.
                  </Notice>
                ) : holdLeft > 0 ? (
                  <Notice tone="info" title="Seats temporarily held">
                    Pay within{' '}
                    <span className="font-bold tabular-nums">
                      {Math.floor(holdLeft / 60)}:{String(holdLeft % 60).padStart(2, '0')}
                    </span>{' '}
                    to keep these seats in Tripzo’s allocation. The ticket is confirmed only after payment succeeds.
                  </Notice>
                ) : booking.holdExpired ? (
                  <Notice tone="warn" title="Your 30-minute seat hold has expired">
                    The temporary allocation was released. Payment can proceed only if the selected seats are still available and the backend revalidates
                    them successfully.
                  </Notice>
                ) : null}
                <PaymentPanel booking={booking} actions={paymentActions} onUpdated={setUpdated} />
              </>
            ) : null}

            {booking.status === 'CANCELLED' ? <Notice tone="danger">This booking was cancelled and its seats were released.</Notice> : null}

            <BusTicket booking={booking} />

            <div className="no-print flex flex-wrap gap-3">
              <Button variant="outline" onClick={copyReference}>
                <Copy /> Copy reference
              </Button>
              <Button variant="outline" onClick={() => window.print()}>
                <Printer /> Print or save as PDF
              </Button>
              {['PENDING', 'CONFIRMED'].includes(booking.status) ? (
                <Button variant="outline" onClick={() => setConfirming(true)}>
                  Cancel booking
                </Button>
              ) : null}
              <Link href="/buses" className={buttonVariants({ variant: 'ghost' })}>
                Book another bus
              </Link>
            </div>
          </>
        ) : null}
      </div>

      <CancelBookingDialog
        open={confirming}
        service="bus"
        reference={reference}
        onClose={() => setConfirming(false)}
        onCancelled={() => {
          setConfirming(false);
          setUpdated(null);
          reload();
        }}
      />
    </Container>
  );
}

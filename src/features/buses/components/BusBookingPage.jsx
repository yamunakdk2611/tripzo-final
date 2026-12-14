'use client';

import { Copy, Loader2, Printer } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';

import { Container } from '@/components/common/Container';
import { ConfirmDialog } from '@/components/common/Modal';
import { LoadingState, Notice, RequestErrorState } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { buttonVariants } from '@/components/ui/button-variants';
import { AuthPanel } from '@/features/account/components/AuthForms';
import { useCustomer } from '@/features/account/components/CustomerProvider';
import { BusTicket } from '@/features/buses/components/BusTicket';
import { BUS_STEPS } from '@/features/buses/constants';
import { busesService } from '@/features/buses/services/buses';
import { PaymentPanel } from '@/features/checkout/components/PaymentPanel';
import { useGatewayReturn } from '@/features/checkout/hooks/useGatewayReturn';
import { checkoutActions } from '@/features/checkout/services/checkout';
import { BookingSteps } from '@/features/flights/components/BookingSteps';
import { useRequest } from '@/hooks/useRequest';
import { errorMessage } from '@/services/api';

export default function BusBookingPage({ reference }) {
  const { customer, loading: customerLoading } = useCustomer();
  const { data, error, loading, reload } = useRequest(() => busesService.booking(reference), [reference, customer?.id], {
    enabled: Boolean(customer),
  });
  const [updated, setUpdated] = useState(null);
  const [confirming, setConfirming] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const paymentActions = useMemo(() => checkoutActions('bus', reference), [reference]);
  // The payment check needs only the reference, so it runs even before the session has loaded.
  const verifying = useGatewayReturn(paymentActions.verify, setUpdated);
  const booking = updated || data;

  const awaitingPayment = booking?.status === 'PENDING' && booking.paymentStatus !== 'PAID';
  const step = booking?.status === 'CONFIRMED' || booking?.status === 'COMPLETED' ? 4 : 3;

  async function copyReference() {
    try {
      await navigator.clipboard.writeText(reference);
      toast.success('Reference copied');
    } catch {
      toast.error('Could not copy. Select the reference and copy it manually.');
    }
  }

  async function cancel() {
    setCancelling(true);
    try {
      setUpdated(await busesService.cancel(reference));
      toast.success('Bus booking cancelled. The seats are released.');
      setConfirming(false);
    } catch (cancelError) {
      toast.error(errorMessage(cancelError));
    } finally {
      setCancelling(false);
    }
  }

  return (
    <Container className="max-w-4xl py-10 sm:py-14">
      <h1 className="text-3xl font-extrabold tracking-tight text-[#012438]">Your bus ticket</h1>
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

        {!customerLoading && !customer ? (
          <div className="space-y-4">
            <Notice title="Sign in to see this ticket">Bus tickets are kept in the account that booked them.</Notice>
            <AuthPanel />
          </div>
        ) : null}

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
                {booking.holdExpired ? (
                  <Notice tone="warn" title="Your seat hold has expired">
                    You can still pay if nobody else has taken these seats. If they’re gone, the payment is refused and you can book again.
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
              {awaitingPayment ? (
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

      <ConfirmDialog
        open={confirming}
        title="Cancel this bus booking?"
        message="Your seats are released for other travellers. This can’t be undone."
        confirmLabel="Cancel booking"
        danger
        loading={cancelling}
        onConfirm={cancel}
        onClose={() => setConfirming(false)}
      />
    </Container>
  );
}

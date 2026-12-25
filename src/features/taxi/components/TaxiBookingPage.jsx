'use client';

import { Phone, Printer } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';

import { Container } from '@/components/common/Container';
import { DetailRow } from '@/components/common/DetailRow';
import { ConfirmDialog } from '@/components/common/Modal';
import { StatusBadge } from '@/components/common/StatusBadge';
import { LoadingState, Notice, RequestErrorState } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { buttonVariants } from '@/components/ui/button-variants';
import { useCustomer } from '@/features/account/components/CustomerProvider';
import { SignInToView } from '@/features/account/components/SignInToView';
import { taxiService } from '@/features/taxi/services/taxi';
import { useRequest } from '@/hooks/useRequest';
import { formatDate, formatMoney, formatTime } from '@/lib/format';
import { errorMessage } from '@/services/api';

export default function TaxiBookingPage({ reference }) {
  const { customer, loading: customerLoading } = useCustomer();
  const { data, error, loading, reload } = useRequest(() => taxiService.booking(reference), [reference, customer?.id], {
    enabled: Boolean(customer),
  });
  const [confirming, setConfirming] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [retrying, setRetrying] = useState(false);

  async function cancel() {
    setCancelling(true);
    try {
      await taxiService.cancel(reference);
      toast.success('Taxi booking cancelled');
      setConfirming(false);
      reload();
    } catch (cancelError) {
      toast.error(errorMessage(cancelError));
    } finally {
      setCancelling(false);
    }
  }

  async function searchAgain() {
    setRetrying(true);
    try {
      await taxiService.retry(reference);
      toast.success('Searching for a driver again');
      reload();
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
        {customerLoading || loading ? <LoadingState rows={2} /> : null}
        {!customerLoading && !customer ? <SignInToView what="ride" /> : null}
        {error ? (
          <RequestErrorState
            error={error}
            onRetry={reload}
            notFoundTitle="We couldn’t find this taxi booking"
            notFoundDescription="Check the reference, and make sure you’re signed in to the account that booked it."
            notFoundAction={<Link href="/find-booking" className={buttonVariants({ variant: 'default' })}>Find a booking</Link>}
          />
        ) : null}

        {data && customer ? (
          <>
            <section className="rounded-2xl bg-white p-6 ring-1 ring-line sm:p-8">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <p className="text-xl font-bold text-navy">
                  {data.pickupLocation} → {data.destination}
                </p>
                <StatusBadge status={data.status} />
              </div>
              <dl className="mt-4 divide-y divide-line">
                <DetailRow label="Reference"><span className="break-all font-mono">{data.bookingReference}</span></DetailRow>
                <DetailRow label="Name">{data.customerName}</DetailRow>
                <DetailRow label="Pickup">{formatDate(data.pickupDate)} at {formatTime(data.pickupTime)}</DetailRow>
                <DetailRow label="Passengers">{data.passengers}</DetailRow>
                <DetailRow label="Fare">{formatMoney(data.totalAmount, data.currency)}</DetailRow>
                <DetailRow label="Payment">
                  {data.paymentMethod === 'cash' ? 'Cash to driver' : 'Online'} · <StatusBadge status={data.paymentStatus} />
                </DetailRow>
                {data.driver ? (
                  <DetailRow label="Driver">
                    {data.driver.name}
                    {data.driver.vehicleNumber ? ` · ${data.driver.vehicleNumber}` : ''}
                    {data.driver.phone ? (
                      <a href={`tel:${data.driver.phone}`} className="mt-1 flex min-h-10 items-center justify-end gap-1.5 text-leaf underline">
                        <Phone className="size-3.5" aria-hidden="true" /> {data.driver.phone}
                      </a>
                    ) : null}
                  </DetailRow>
                ) : null}
              </dl>
            </section>

            {data.status === 'NO_DRIVER_FOUND' ? (
              <Notice title="No driver found">No driver was free for this ride. Search again, or cancel the booking.</Notice>
            ) : !data.driver && data.canCancel ? (
              <Notice title="Driver not assigned yet">A driver is assigned before pickup. Check this page again — the details appear here.</Notice>
            ) : null}

            <div className="no-print flex flex-wrap gap-3">
              <Button variant="outline" onClick={() => window.print()}>
                <Printer /> Print
              </Button>
              {data.status === 'NO_DRIVER_FOUND' ? (
                <Button onClick={searchAgain} loading={retrying}>
                  Search again
                </Button>
              ) : null}
              {data.canCancel ? (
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

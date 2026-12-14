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
import { taxiService } from '@/features/taxi/services/taxi';
import { useRequest } from '@/hooks/useRequest';
import { formatDate, formatMoney, formatTime, todayInNepal } from '@/lib/format';
import { errorMessage } from '@/services/api';

export default function TaxiBookingPage({ reference }) {
  const { data, error, loading, reload } = useRequest(() => taxiService.booking(reference), [reference]);
  const [confirming, setConfirming] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  const cancellable = ['PENDING', 'CONFIRMED'].includes(data?.status) && data.pickupDate > todayInNepal();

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

  return (
    <Container className="max-w-3xl py-10 sm:py-14">
      <h1 className="text-3xl font-extrabold tracking-tight text-[#012438]">Your taxi booking</h1>

      <div className="mt-8 space-y-6">
        {loading ? <LoadingState rows={2} /> : null}
        {error ? (
          <RequestErrorState
            error={error}
            onRetry={reload}
            notFoundTitle="We couldn’t find this taxi booking"
            notFoundDescription="Check the reference on your confirmation and try again."
            notFoundAction={<Link href="/find-booking" className={buttonVariants({ variant: 'default' })}>Find a booking</Link>}
          />
        ) : null}

        {data ? (
          <>
            <section className="rounded-3xl bg-white p-6 ring-1 ring-[#E2E8F0] sm:p-8">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <p className="text-xl font-extrabold text-[#012438]">
                  {data.pickupLocation} → {data.destination}
                </p>
                <StatusBadge status={data.status} />
              </div>
              <dl className="mt-4 divide-y divide-[#E2E8F0]">
                <DetailRow label="Reference"><span className="break-all font-mono">{data.bookingReference}</span></DetailRow>
                <DetailRow label="Name">{data.customerName}</DetailRow>
                <DetailRow label="Pickup">{formatDate(data.pickupDate)} at {formatTime(data.pickupTime)}</DetailRow>
                <DetailRow label="Passengers">{data.passengers}</DetailRow>
                <DetailRow label="Fare">{formatMoney(data.fare, data.currency)}</DetailRow>
                <DetailRow label="Payment">
                  Cash to driver · <StatusBadge status={data.paymentStatus} />
                </DetailRow>
                {data.driverName ? (
                  <DetailRow label="Driver">
                    {data.driverName}
                    {data.vehicleNumber ? ` · ${data.vehicleNumber}` : ''}
                    {data.driverPhone ? (
                      <a href={`tel:${data.driverPhone}`} className="mt-1 flex min-h-10 items-center justify-end gap-1.5 text-[#0193E8] underline">
                        <Phone className="size-3.5" aria-hidden="true" /> {data.driverPhone}
                      </a>
                    ) : null}
                  </DetailRow>
                ) : null}
              </dl>
            </section>

            {!data.driverName && data.status !== 'CANCELLED' ? (
              <Notice title="Driver not assigned yet">A driver is assigned before pickup. Check this page again — the details appear here.</Notice>
            ) : null}

            <div className="no-print flex flex-wrap gap-3">
              <Button variant="outline" onClick={() => window.print()}>
                <Printer /> Print
              </Button>
              {cancellable ? (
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

'use client';

import { Printer } from 'lucide-react';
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
import { staysService } from '@/features/stays/services/stays';
import { useRequest } from '@/hooks/useRequest';
import { formatDate, formatMoney, pluralize, todayInNepal } from '@/lib/format';
import { errorMessage } from '@/services/api';

export default function StayBookingPage({ reference }) {
  const { data, error, loading, reload } = useRequest(() => staysService.reservation(reference), [reference]);
  const [confirming, setConfirming] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  const cancellable = data?.status === 'CONFIRMED' && data.checkIn > todayInNepal();

  async function cancel() {
    setCancelling(true);
    try {
      await staysService.cancel(reference);
      toast.success('Reservation cancelled');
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
      <h1 className="text-3xl font-extrabold tracking-tight text-[#012438]">Your hotel reservation</h1>

      <div className="mt-8 space-y-6">
        {loading ? <LoadingState rows={2} /> : null}
        {error ? (
          <RequestErrorState
            error={error}
            onRetry={reload}
            notFoundTitle="We couldn’t find this hotel reservation"
            notFoundDescription="Check the reference on your confirmation and try again."
            notFoundAction={<Link href="/find-booking" className={buttonVariants({ variant: 'default' })}>Find a booking</Link>}
          />
        ) : null}

        {data ? (
          <>
            <section className="rounded-3xl bg-white p-6 ring-1 ring-[#E2E8F0] sm:p-8">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xl font-extrabold text-[#012438]">{data.hotelName}</p>
                  <p className="text-sm font-semibold text-[#17202A]/60">
                    {data.roomName} · {data.roomType}
                  </p>
                </div>
                <StatusBadge status={data.status} />
              </div>
              <dl className="mt-4 divide-y divide-[#E2E8F0]">
                <DetailRow label="Reference"><span className="break-all font-mono">{data.bookingReference}</span></DetailRow>
                <DetailRow label="Guest">{data.guestName}</DetailRow>
                <DetailRow label="Check-in">{formatDate(data.checkIn)}</DetailRow>
                <DetailRow label="Check-out">{formatDate(data.checkOut)}</DetailRow>
                <DetailRow label="Stay">
                  {pluralize(data.nights, 'night')} · {pluralize(data.rooms, 'room')} · {pluralize(data.guests, 'guest')}
                </DetailRow>
                <DetailRow label="Total">{formatMoney(data.totalAmount, data.currency)}</DetailRow>
                <DetailRow label="Payment">
                  Pay at hotel (cash) · <StatusBadge status={data.paymentStatus} />
                </DetailRow>
              </dl>
            </section>

            <Notice title="Keep this reference">
              You can find this reservation any time with the reference above. Pay the total at the hotel when you arrive.
            </Notice>

            <div className="no-print flex flex-wrap gap-3">
              <Button variant="outline" onClick={() => window.print()}>
                <Printer /> Print
              </Button>
              {cancellable ? (
                <Button variant="outline" onClick={() => setConfirming(true)}>
                  Cancel reservation
                </Button>
              ) : null}
              <Link href="/stays" className={buttonVariants({ variant: 'ghost' })}>
                Browse more stays
              </Link>
            </div>
          </>
        ) : null}
      </div>

      <ConfirmDialog
        open={confirming}
        title="Cancel this reservation?"
        message="The room is released straight away. This can’t be undone."
        confirmLabel="Cancel reservation"
        danger
        loading={cancelling}
        onConfirm={cancel}
        onClose={() => setConfirming(false)}
      />
    </Container>
  );
}

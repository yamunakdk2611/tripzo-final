'use client';

import { Printer } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { Container } from '@/components/common/Container';
import { DetailRow } from '@/components/common/DetailRow';
import { StatusBadge } from '@/components/common/StatusBadge';
import { LoadingState, Notice, RequestErrorState } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { buttonVariants } from '@/components/ui/button-variants';
import { CancelBookingDialog } from '@/features/account/components/CancelBookingDialog';
import { useCustomer } from '@/features/account/components/CustomerProvider';
import { SignInToView } from '@/features/account/components/SignInToView';
import { staysService } from '@/features/stays/services/stays';
import { useRequest } from '@/hooks/useRequest';
import { formatDate, formatMoney, pluralize, todayInNepal } from '@/lib/format';

export default function StayBookingPage({ reference }) {
  const { customer, loading: customerLoading } = useCustomer();
  const { data, error, loading, reload } = useRequest(() => staysService.reservation(reference), [reference, customer?.id], {
    enabled: Boolean(customer),
  });
  const [confirming, setConfirming] = useState(false);

  const cancellable = ['PENDING', 'CONFIRMED'].includes(data?.status) && data.checkIn >= todayInNepal();

  return (
    <Container className="max-w-3xl py-10 sm:py-14">
      <h1 className="text-3xl font-bold tracking-tight text-navy">Your hotel reservation</h1>

      <div className="mt-8 space-y-6">
        {customerLoading || loading ? <LoadingState rows={2} /> : null}
        {!customerLoading && !customer ? <SignInToView what="reservation" /> : null}
        {error ? (
          <RequestErrorState
            error={error}
            onRetry={reload}
            notFoundTitle="We couldn’t find this hotel reservation"
            notFoundDescription="Check the reference, and make sure you’re signed in to the account that booked it."
            notFoundAction={<Link href="/find-booking" className={buttonVariants({ variant: 'default' })}>Find a booking</Link>}
          />
        ) : null}

        {data && customer ? (
          <>
            <section className="rounded-2xl bg-white p-6 ring-1 ring-line sm:p-8">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xl font-bold text-navy">{data.hotelName}</p>
                  <p className="text-sm font-semibold text-ink/60">
                    {data.roomName} · {data.roomType}
                  </p>
                </div>
                <StatusBadge status={data.status} />
              </div>
              <dl className="mt-4 divide-y divide-line">
                <DetailRow label="Reference"><span className="break-all font-mono">{data.bookingReference}</span></DetailRow>
                <DetailRow label="Guest">{data.guestName}</DetailRow>
                <DetailRow label="Check-in">{formatDate(data.checkIn)}{data.checkInTime ? `, from ${data.checkInTime}` : ''}</DetailRow>
                <DetailRow label="Check-out">{formatDate(data.checkOut)}{data.checkOutTime ? `, by ${data.checkOutTime}` : ''}</DetailRow>
                <DetailRow label="Stay">
                  {pluralize(data.nights, 'night')} · {pluralize(data.rooms, 'room')} · {pluralize(data.guests, 'guest')}
                </DetailRow>
                <DetailRow label="Total">{formatMoney(data.totalAmount, data.currency)}</DetailRow>
                <DetailRow label="Payment">
                  Pay at hotel (cash) · <StatusBadge status={data.paymentStatus} />
                </DetailRow>
              </dl>
              {data.cancellationPolicy ? (
                <p className="whitespace-pre-line border-t border-line pt-3 text-sm leading-relaxed text-ink/75">
                  <span className="font-bold text-navy">Cancellation: </span>
                  {data.cancellationPolicy}
                </p>
              ) : null}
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

      <CancelBookingDialog
        open={confirming}
        service="hotel"
        reference={reference}
        onClose={() => setConfirming(false)}
        onCancelled={() => {
          setConfirming(false);
          reload();
        }}
      />
    </Container>
  );
}

'use client';

import { BedDouble, Car } from 'lucide-react';
import Link from 'next/link';
import { toast } from 'sonner';

import { Container } from '@/components/common/Container';
import { StatusBadge } from '@/components/common/StatusBadge';
import { EmptyState, ErrorState, LoadingState, Notice } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { buttonVariants } from '@/components/ui/button-variants';
import { AuthPanel } from '@/features/account/components/AuthForms';
import { useCustomer } from '@/features/account/components/CustomerProvider';
import { accountService } from '@/features/account/services/account';
import { useRequest } from '@/hooks/useRequest';
import { formatDate, formatMoney } from '@/lib/format';
import { errorMessage } from '@/services/api';

function BookingRow({ booking }) {
  const isHotel = booking.bookingType === 'hotel';
  const Icon = isHotel ? BedDouble : Car;
  const href = `${isHotel ? '/stays' : '/taxi'}/booking/${booking.bookingReference}`;

  return (
    <li>
      <Link href={href} className="flex flex-wrap items-center gap-4 rounded-2xl bg-white p-4 ring-1 ring-[#BED6E9] transition hover:ring-[#1F5FBF]">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#EEF4F9] text-[#1F5FBF]">
          <Icon className="size-5" aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-extrabold text-[#12326B]">{booking.title}</span>
          <span className="block text-sm text-[#020522]/65">
            {booking.subtitle} · {formatDate(booking.startDate)}
            {isHotel && booking.endDate ? ` → ${formatDate(booking.endDate)}` : ''}
          </span>
        </span>
        <span className="text-right">
          <span className="block font-extrabold text-[#12326B]">{formatMoney(booking.amount, booking.currency)}</span>
          <StatusBadge status={booking.status} />
        </span>
      </Link>
    </li>
  );
}

function Bookings() {
  const { data, error, loading, reload } = useRequest(() => accountService.bookings(), []);

  if (loading) return <LoadingState rows={2} />;
  if (error) return <ErrorState message={errorMessage(error)} onRetry={reload} />;
  if (!data.length) {
    return (
      <EmptyState
        title="No bookings yet"
        description="Hotel and taxi bookings you make while signed in show up here."
        action={<Link href="/stays" className={buttonVariants({ variant: 'default' })}>Browse stays</Link>}
      />
    );
  }
  return (
    <ul className="space-y-3">
      {data.map((booking) => (
        <BookingRow key={booking.bookingReference} booking={booking} />
      ))}
    </ul>
  );
}

export default function AccountPage() {
  const { customer, loading, signOut } = useCustomer();

  return (
    <Container className="max-w-3xl py-10 sm:py-14">
      {loading ? <LoadingState rows={2} /> : null}

      {!loading && !customer ? (
        <>
          <h1 className="mb-2 text-center text-3xl font-extrabold tracking-tight text-[#12326B]">Your Tripzo account</h1>
          <p className="mb-8 text-center text-[#020522]/70">Sign in to keep your hotel and taxi bookings in one place.</p>
          <AuthPanel />
        </>
      ) : null}

      {customer ? (
        <>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="text-3xl font-extrabold tracking-tight text-[#12326B]">Hello, {customer.fullName.split(' ')[0]}</h1>
              <p className="mt-1 text-[#020522]/70">{customer.email}</p>
            </div>
            <Button
              variant="outline"
              onClick={async () => {
                await signOut();
                toast.success('Signed out');
              }}
            >
              Sign out
            </Button>
          </div>

          <h2 className="mb-4 mt-10 text-lg font-extrabold text-[#12326B]">My bookings</h2>
          <Bookings />
          <Notice className="mt-6">
            Flight demo bookings aren’t tied to accounts. Open one any time with its reference on the{' '}
            <Link href="/find-booking" className="font-bold underline">
              Find booking
            </Link>{' '}
            page.
          </Notice>
        </>
      ) : null}
    </Container>
  );
}

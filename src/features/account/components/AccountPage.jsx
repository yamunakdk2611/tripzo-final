'use client';

import { BedDouble, Bus, Car, Plane } from 'lucide-react';
import Link from 'next/link';
import { useEffect } from 'react';
import { toast } from 'sonner';

import { Container } from '@/components/common/Container';
import { StatusBadge } from '@/components/common/StatusBadge';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { buttonVariants } from '@/components/ui/button-variants';
import { AuthPanel } from '@/features/account/components/AuthForms';
import { useCustomer } from '@/features/account/components/CustomerProvider';
import { accountService } from '@/features/account/services/account';
import { SavedPlansList } from '@/features/planner/components/SavedPlansList';
import { useRequest } from '@/hooks/useRequest';
import { formatDate, formatMoney } from '@/lib/format';
import { BOOKING_REFERENCES } from '@/lib/references';
import { errorMessage } from '@/services/api';

const BOOKING_ICONS = { flight: Plane, hotel: BedDouble, taxi: Car, bus: Bus };

function BookingRow({ booking }) {
  const isHotel = booking.bookingType === 'hotel';
  const Icon = BOOKING_ICONS[booking.bookingType] || Car;
  const href = `${BOOKING_REFERENCES[booking.bookingType].basePath}/${booking.bookingReference}`;

  return (
    <li>
      <Link href={href} className="flex flex-wrap items-center gap-4 rounded-2xl bg-white p-4 ring-1 ring-[#E2E8F0] transition hover:ring-[#0193E8]">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#E8F4FD] text-[#0193E8]">
          <Icon className="size-5" aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-extrabold text-[#012438]">{booking.title}</span>
          <span className="block text-sm text-[#17202A]/65">
            {booking.subtitle} · {formatDate(booking.startDate)}
            {isHotel && booking.endDate ? ` → ${formatDate(booking.endDate)}` : ''}
          </span>
        </span>
        <span className="text-right">
          <span className="block font-extrabold text-[#012438]">{formatMoney(booking.amount, booking.currency)}</span>
          <StatusBadge status={booking.status} />
        </span>
      </Link>
    </li>
  );
}

function Bookings() {
  const { refresh } = useCustomer();
  const { data, error, loading, reload } = useRequest(() => accountService.bookings(), []);
  const sessionExpired = error?.status === 401;

  useEffect(() => {
    if (sessionExpired) {
      toast.error('Your session has expired. Please sign in again.', { id: 'session-expired' });
      refresh();
    }
  }, [sessionExpired, refresh]);

  if (loading || sessionExpired) return <LoadingState rows={2} />;
  if (error) return <ErrorState message={errorMessage(error)} onRetry={reload} />;
  if (!data.length) {
    return (
      <EmptyState
        title="No bookings yet"
        description="Flight, bus, hotel and taxi bookings you make while signed in show up here."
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
          <h1 className="mb-2 text-center text-3xl font-extrabold tracking-tight text-[#012438]">Your Tripzo account</h1>
          <p className="mb-8 text-center text-[#17202A]/70">Sign in to see your flight, bus, hotel and taxi bookings in one place.</p>
          <AuthPanel />
        </>
      ) : null}

      {customer ? (
        <>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="text-3xl font-extrabold tracking-tight text-[#012438]">Hello, {customer.fullName.split(' ')[0]}</h1>
              <p className="mt-1 text-[#17202A]/70">{customer.email}</p>
            </div>
            <Button
              variant="outline"
              onClick={async () => {
                await signOut();
                toast.success('Signed out successfully.');
              }}
            >
              Sign out
            </Button>
          </div>

          <h2 className="mb-4 mt-10 text-lg font-extrabold text-[#012438]">My bookings</h2>
          <Bookings />

          <h2 className="mb-4 mt-10 text-lg font-extrabold text-[#012438]">My trip plans</h2>
          <SavedPlansList
            emptyAction={
              <Link href="/planner" className={buttonVariants({ variant: 'default' })}>
                Plan a trip
              </Link>
            }
          />
        </>
      ) : null}
    </Container>
  );
}

'use client';

import Link from 'next/link';

import { StatusBadge } from '@/components/common/StatusBadge';
import { ErrorState, LoadingState, Notice } from '@/components/common/states';
import { adminService } from '@/features/admin/services/admin';
import { useRequest } from '@/hooks/useRequest';
import { formatDateTime, formatMoney } from '@/lib/format';
import { errorMessage } from '@/services/api';

const STATS = [
  { key: 'scheduledFlights', label: 'Scheduled flights', href: '/admin/flights' },
  { key: 'totalBookings', label: 'Flight bookings', href: '/admin/bookings' },
  { key: 'confirmedBookings', label: 'Confirmed bookings', href: '/admin/bookings' },
  { key: 'pendingPayments', label: 'Pending payments', href: '/admin/payments' },
  { key: 'totalHotels', label: 'Hotels', href: '/admin/hotels' },
  { key: 'totalRooms', label: 'Rooms', href: '/admin/hotels' },
  { key: 'activeUsers', label: 'Active users', href: '/admin/users' },
  { key: 'revenue', label: 'Demo payment total', href: '/admin/payments', money: true },
];

function Panel({ title, empty, children, isEmpty }) {
  return (
    <section className="min-w-0 rounded-2xl bg-white p-5 ring-1 ring-[#E2E8F0]">
      <h2 className="font-extrabold text-[#012438]">{title}</h2>
      {isEmpty ? <p className="mt-3 text-sm text-[#17202A]/55">{empty}</p> : <ul className="mt-3 divide-y divide-[#E2E8F0]/60">{children}</ul>}
    </section>
  );
}

export default function AdminDashboard() {
  const { data, error, loading, reload } = useRequest(() => adminService.dashboard(), []);

  return (
    <div>
      <h1 className="text-2xl font-extrabold tracking-tight text-[#012438]">Dashboard</h1>
      <p className="mt-1 text-sm text-[#17202A]/65">A snapshot of flights, bookings and inventory.</p>

      <div className="mt-6 space-y-6">
        {loading ? <LoadingState rows={3} /> : null}
        {error ? <ErrorState message={errorMessage(error)} onRetry={reload} /> : null}

        {data ? (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {STATS.map((stat) => (
                <Link key={stat.key} href={stat.href} className="rounded-2xl bg-white p-5 ring-1 ring-[#E2E8F0] transition hover:ring-[#0193E8]">
                  <p className="text-sm font-semibold text-[#17202A]/65">{stat.label}</p>
                  <p className="mt-2 text-3xl font-extrabold tracking-tight text-[#012438]">
                    {stat.money ? formatMoney(data[stat.key], data.currency) : Number(data[stat.key] ?? 0).toLocaleString('en-IN')}
                  </p>
                </Link>
              ))}
            </div>
            <Notice>Payment totals come from simulated demo payments. No real money has been processed.</Notice>

            <div className="grid gap-6 lg:grid-cols-2">
              <Panel title="Recent bookings" empty="No bookings yet." isEmpty={!data.recentBookings.length}>
                {data.recentBookings.map((booking) => (
                  <li key={booking.reference} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 py-3 text-sm">
                    <span className="min-w-0 break-all font-mono text-xs font-bold text-[#012438]">{booking.reference}</span>
                    <span className="flex shrink-0 items-center gap-3">
                      <span className="font-bold">{formatMoney(booking.totalAmount, booking.currency)}</span>
                      <StatusBadge status={booking.status} />
                    </span>
                  </li>
                ))}
              </Panel>

              <Panel title="Upcoming flights" empty="No upcoming scheduled flights." isEmpty={!data.upcomingFlights.length}>
                {data.upcomingFlights.map((flight) => (
                  <li key={flight.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-3 text-sm">
                    <span className="font-bold text-[#012438]">
                      {flight.flightNumber} · {flight.fromCode} → {flight.toCode}
                    </span>
                    <span className="text-[#17202A]/65">{formatDateTime(flight.departureAt)}</span>
                  </li>
                ))}
              </Panel>

              <Panel title="Most booked routes" empty="No bookings to rank yet." isEmpty={!data.popularRoutes.length}>
                {data.popularRoutes.map((route) => (
                  <li key={`${route.fromCode}-${route.toCode}`} className="flex items-center justify-between py-3 text-sm">
                    <span className="font-bold text-[#012438]">
                      {route.fromCode} → {route.toCode}
                    </span>
                    <span className="text-[#17202A]/65">{route.bookings} bookings</span>
                  </li>
                ))}
              </Panel>

              <Panel title="Newest users" empty="No users yet." isEmpty={!data.recentUsers.length}>
                {data.recentUsers.map((user) => (
                  <li key={user.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                    <span className="min-w-0">
                      <span className="block truncate font-bold text-[#012438]">{user.fullName}</span>
                      <span className="block truncate text-xs text-[#17202A]/60">{user.email}</span>
                    </span>
                    <StatusBadge status={user.role} />
                  </li>
                ))}
              </Panel>
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}

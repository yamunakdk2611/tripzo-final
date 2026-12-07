'use client';

import { Car, Clock, Route as RouteIcon, Users } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';

import { Container } from '@/components/common/Container';
import { PageHeader } from '@/components/common/PageHeader';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/states';
import { useCustomer } from '@/features/account/components/CustomerProvider';
import { TaxiBookingForm } from '@/features/taxi/components/TaxiBookingForm';
import { taxiService } from '@/features/taxi/services/taxi';
import { useRequest } from '@/hooks/useRequest';
import { formatMoney } from '@/lib/format';
import { cn } from '@/lib/utils';
import { errorMessage } from '@/services/api';

function TaxiContent() {
  const router = useRouter();
  const params = useSearchParams();
  const { customer } = useCustomer();
  const { data, error, loading, reload } = useRequest(() => taxiService.routes(), []);
  const [selectedSlug, setSelectedSlug] = useState(params.get('route') || '');

  const routes = data || [];
  const selected = routes.find((route) => route.slug === selectedSlug) || null;

  return (
    <>
      <PageHeader title="Airport taxi" description="Fixed fares on set routes. Pick a route, choose a pickup time and the car is booked." />

      <Container className="grid gap-8 py-10 lg:grid-cols-[1.3fr_1fr]">
        <section aria-label="Taxi routes">
          <h2 className="text-lg font-extrabold text-[#12326B]">1. Choose a route</h2>
          <div className="mt-4 space-y-3">
            {loading ? <LoadingState rows={3} /> : null}
            {error ? <ErrorState message={errorMessage(error)} onRetry={reload} /> : null}
            {!loading && !error && routes.length === 0 ? (
              <EmptyState icon={Car} title="No taxi routes yet" description="Routes appear here once they are added in the admin area." />
            ) : null}
            {routes.map((route) => {
              const active = route.slug === selected?.slug;
              return (
                <button
                  key={route.id}
                  type="button"
                  onClick={() => setSelectedSlug(route.slug)}
                  aria-pressed={active}
                  className={cn(
                    'w-full rounded-3xl bg-white p-5 text-left ring-1 transition',
                    active ? 'ring-2 ring-[#F47C52]' : 'ring-[#BED6E9] hover:ring-[#1F5FBF]',
                  )}
                >
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="font-extrabold text-[#12326B]">
                        {route.pickupLocation} → {route.destination}
                      </p>
                      {route.description ? <p className="mt-1 text-sm text-[#020522]/65">{route.description}</p> : null}
                    </div>
                    <p className="shrink-0 text-xl font-extrabold text-[#12326B]">{formatMoney(route.fare, route.currency)}</p>
                  </div>
                  <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm font-semibold text-[#020522]/70">
                    <li className="inline-flex items-center gap-1.5"><Car className="size-4 text-[#1F5FBF]" aria-hidden="true" />{route.vehicleType}</li>
                    <li className="inline-flex items-center gap-1.5"><Users className="size-4 text-[#1F5FBF]" aria-hidden="true" />Up to {route.maxPassengers}</li>
                    <li className="inline-flex items-center gap-1.5"><Clock className="size-4 text-[#1F5FBF]" aria-hidden="true" />~{route.estimatedMinutes} min</li>
                    {route.estimatedDistanceKm ? (
                      <li className="inline-flex items-center gap-1.5"><RouteIcon className="size-4 text-[#1F5FBF]" aria-hidden="true" />{route.estimatedDistanceKm} km</li>
                    ) : null}
                  </ul>
                </button>
              );
            })}
          </div>
        </section>

        <section aria-label="Booking details" className="lg:sticky lg:top-24 lg:self-start">
          <h2 className="text-lg font-extrabold text-[#12326B]">2. Pickup details</h2>
          <div className="mt-4 rounded-3xl bg-white p-5 shadow-[0_24px_60px_-34px_rgba(1,36,56,0.6)] ring-1 ring-[#BED6E9] sm:p-6">
            {selected ? (
              <TaxiBookingForm
                key={selected.id}
                route={selected}
                customer={customer}
                onBooked={(reference) => router.push(`/taxi/booking/${reference}`)}
              />
            ) : (
              <p className="py-6 text-center text-sm font-semibold text-[#020522]/60">Select a route to enter your pickup details.</p>
            )}
          </div>
        </section>
      </Container>
    </>
  );
}

export default function TaxiPage() {
  return (
    <Suspense fallback={<Container className="py-10"><LoadingState /></Container>}>
      <TaxiContent />
    </Suspense>
  );
}

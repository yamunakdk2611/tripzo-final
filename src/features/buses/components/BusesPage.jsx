'use client';

import { Armchair, Bus, ClipboardList, CreditCard, MapPinned, Search, ShieldCheck, Ticket } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense } from 'react';

import { Container } from '@/components/common/Container';
import { FeatureStrip } from '@/components/common/FeatureStrip';
import { PhotoCredit } from '@/components/common/PhotoCredit';
import { HowItWorks } from '@/components/common/HowItWorks';
import { EmptyState, ErrorState, LoadingState, Notice } from '@/components/common/states';
import { BusSearchForm, busQuery, busQueryString } from '@/features/buses/components/BusSearchForm';
import { BusTripCard } from '@/features/buses/components/BusTripCard';
import { busesService } from '@/features/buses/services/buses';
import { useRequest } from '@/hooks/useRequest';
import { formatDate, pluralize } from '@/lib/format';
import { PHOTOS } from '@/lib/photo-credits';
import { errorMessage } from '@/services/api';

const FEATURES = [
  { icon: MapPinned, title: 'Listed routes', text: 'Departures added by Tripzo from operator timetables' },
  { icon: Armchair, title: 'Pick your seat', text: 'Seats are checked again the moment you book' },
  { icon: ShieldCheck, title: 'Held for you', text: 'Chosen seats are held for 30 minutes while you pay' },
  { icon: CreditCard, title: 'eSewa & Khalti', text: 'Test payments only; no real money moves' },
];

const STEPS = [
  { icon: Search, title: 'Search', text: 'Choose your cities, travel date and number of passengers.' },
  { icon: Armchair, title: 'Choose seats', text: 'Pick seats on the seat plan and where you get on and off.' },
  { icon: ClipboardList, title: 'Add passengers', text: 'Sign in and enter each traveller’s name and age.' },
  { icon: Ticket, title: 'Pay and print', text: 'Pay, then print or save your ticket.' },
];

function Results({ query }) {
  const { data, error, loading, reload } = useRequest(
    () => busesService.search(query),
    [query.from, query.to, query.date, query.passengers, query.category],
  );

  if (loading) return <LoadingState rows={3} label="Finding buses" />;
  if (error) return <ErrorState message={errorMessage(error)} onRetry={reload} />;
  if (!data.length) {
    return (
      <EmptyState
        icon={Bus}
        title="No departures with enough free seats"
        description={`Nothing from ${query.from} to ${query.to} on ${formatDate(query.date)} for ${pluralize(query.passengers, 'passenger')}. Try another date.`}
      />
    );
  }
  return (
    <div className="space-y-4">
      <p className="text-sm font-semibold text-[#17202A]/65" role="status">
        {pluralize(data.length, 'departure')} · {query.from} → {query.to} · {formatDate(query.date)}
      </p>
      {data.map((trip) => (
        <BusTripCard key={trip.id} trip={trip} passengers={query.passengers} />
      ))}
    </div>
  );
}

function BusesContent() {
  const router = useRouter();
  const params = useSearchParams();
  const cities = useRequest(() => busesService.cities(), []);
  const defaults = Object.fromEntries(params.entries());
  const query = busQuery(defaults);

  const search = (values) => router.replace(`/buses?${busQueryString(values)}`, { scroll: false });

  return (
    <>
      <section className="relative isolate overflow-hidden bg-[#012438] text-white">
        <Image src={PHOTOS.busesHero.src} alt="" fill priority sizes="100vw" className="-z-20 object-cover" />
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-[linear-gradient(100deg,rgba(1,36,56,0.94)_0%,rgba(1,36,56,0.75)_55%,rgba(1,36,56,0.35)_100%)]" />
        <Container className="pb-40 pt-20 sm:pt-28 lg:pb-48 lg:pt-32">
          <p className="inline-flex items-center gap-2 rounded-full bg-white/12 px-3 py-1.5 text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#C3DCEB]">
            <Bus className="size-3" aria-hidden="true" /> Buses & jeeps
          </p>
          <h1 className="mt-5 max-w-2xl text-3xl font-extrabold leading-[1.05] tracking-tight sm:text-4xl lg:text-5xl">Travel Nepal by road</h1>
          <p className="mt-5 max-w-xl text-sm leading-relaxed text-[#C3DCEB] sm:text-base">
            Pick a seat on intercity buses and jeeps listed on Tripzo, then pay in the eSewa or Khalti test environment.
          </p>
        </Container>
        <PhotoCredit credit={PHOTOS.busesHero.credit} sourceUrl={PHOTOS.busesHero.sourceUrl} className="absolute right-4 top-3 text-white/70" />
      </section>

      <Container className="relative z-10 -mt-28">
        <div className="rounded-3xl bg-white p-4 shadow-[0_30px_70px_-34px_rgba(1,36,56,0.6)] ring-1 ring-[#E2E8F0]/60 sm:p-5">
          {cities.loading ? <LoadingState rows={1} label="Loading routes" /> : null}
          {cities.error ? <ErrorState message={errorMessage(cities.error)} onRetry={cities.reload} /> : null}
          {cities.data ? (
            <BusSearchForm
              key={`${defaults.from || ''}-${defaults.to || ''}`}
              cities={cities.data}
              defaultValues={query || defaults}
              onSearch={search}
            />
          ) : null}
        </div>
      </Container>

      <Container className="py-10 sm:py-14">
        {cities.data && !cities.data.length ? (
          <Notice title="No bus routes are open for booking yet">
            Tripzo only shows departures its team has added from operator timetables, and none are scheduled right now. Please check back
            later, or{' '}
            <Link href="/flights" className="font-bold underline">
              search flights
            </Link>{' '}
            instead.
          </Notice>
        ) : null}
        {query && cities.data?.length ? <Results query={query} /> : null}
        {!query && cities.data?.length ? (
          <EmptyState icon={Search} title="Search for a bus" description="Choose your cities and date above to see departures and free seats." />
        ) : null}
      </Container>

      <Container className="pb-14">
        <FeatureStrip items={FEATURES} />
        <HowItWorks title="How bus booking works" steps={STEPS} />
        <p className="text-center text-sm text-[#17202A]/65">
          Already booked?{' '}
          <Link href="/account" className="font-bold text-[#0193E8] underline">
            See your tickets
          </Link>
        </p>
      </Container>
    </>
  );
}

export default function BusesPage() {
  return (
    <Suspense fallback={<LoadingState rows={3} className="p-10" />}>
      <BusesContent />
    </Suspense>
  );
}

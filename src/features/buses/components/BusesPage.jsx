'use client';

import { Armchair, Bus, CreditCard, MapPinned, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense } from 'react';

import { Container } from '@/components/common/Container';
import { HeroPanel, PageHero } from '@/components/common/PageHero';
import { WhyTripzo } from '@/components/common/WhyTripzo';
import { EmptyState, ErrorState, LoadingState, Notice } from '@/components/common/states';
import { PageBanner } from '@/features/content/components/PageBanner';
import {
  BusSearchForm,
  busQuery,
  busQueryString,
} from '@/features/buses/components/BusSearchForm';
import { BusTripCard } from '@/features/buses/components/BusTripCard';
import { busesService } from '@/features/buses/services/buses';
import { useRequest } from '@/hooks/useRequest';
import { formatDate, pluralize } from '@/lib/format';
import { PHOTOS } from '@/lib/photo-credits';
import { errorMessage } from '@/services/api';

const FEATURES = [
  {
    icon: MapPinned,
    title: 'Listed routes',
    text: 'Departures added by Tripzo from operator timetables',
  },
  {
    icon: Armchair,
    title: 'Pick your seat',
    text: 'Seats are checked again the moment you book',
  },
  {
    icon: ShieldCheck,
    title: 'Held for you',
    text: 'Chosen seats are held for 30 minutes while you pay',
  },
  {
    icon: CreditCard,
    title: 'eSewa & Khalti',
    text: 'Test payments only; no real money moves',
  },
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
      <p className="text-sm font-semibold text-ink/65" role="status">
        {pluralize(data.length, 'departure')} · {query.from} → {query.to} ·{' '}
        {formatDate(query.date)}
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

  const search = (values) =>
    router.replace(`/buses?${busQueryString(values)}`, { scroll: false });

  return (
    <>
      <PageHero
        photo={PHOTOS.busesHero}
        eyebrow="Buses & jeeps"
        title="Travel Nepal by road"
        description="Pick a seat on intercity buses and jeeps listed on Tripzo, then pay in the eSewa or Khalti test environment."
      >
        <HeroPanel features={FEATURES}>
          {cities.loading ? <LoadingState rows={1} label="Loading routes" /> : null}
          {cities.error ? (
            <ErrorState message={errorMessage(cities.error)} onRetry={cities.reload} />
          ) : null}
          {cities.data ? (
            <BusSearchForm
              key={`${defaults.from || ''}-${defaults.to || ''}`}
              cities={cities.data}
              defaultValues={query || defaults}
              onSearch={search}
            />
          ) : null}
        </HeroPanel>
      </PageHero>
      {cities.data ? (
        <Container className={query || !cities.data.length ? 'pt-10 sm:pt-12' : 'hidden'}>
          {!cities.data.length ? (
            <Notice title="No bus routes are open for booking yet">
              Tripzo only shows departures its team has added from operator timetables, and none are scheduled right now. Please check
              back later, or{' '}
              <Link href="/flights" className="font-bold underline">
                search flights
              </Link>{' '}
              instead.
            </Notice>
          ) : query ? (
            <Results query={query} />
          ) : null}
        </Container>
      ) : null}

      <PageBanner pageKey="buses" />

      <WhyTripzo />

      <Container className="pt-8">
        <p className="text-center text-sm text-ink/65">
          Already booked?{' '}
          <Link href="/account" className="font-bold text-leaf underline">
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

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
import { BusTripCard, timeOf } from '@/features/buses/components/BusTripCard';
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

function Results({ query, onSelectDate }) {
  const { data, error, loading, reload } = useRequest(
    () => busesService.search(query),
    [query.from, query.to, query.date, query.passengers, query.category, query.departureTime],
  );
  const suggestions = useRequest(
    () => busesService.suggestions(query),
    [query.from, query.to, query.date, query.passengers, query.category, query.departureTime],
    { enabled: !loading && !error && Array.isArray(data) && data.length === 0 },
  );

  if (loading) return <LoadingState rows={3} label="Finding buses" />;
  if (error) return <ErrorState message={errorMessage(error)} onRetry={reload} />;
  if (!data.length) {
    return (
      <div className="space-y-4">
        <EmptyState
          icon={Bus}
          title={query.departureTime ? 'No available service at your selected time' : 'No departures with enough free seats'}
          description={`No bookable departure from ${query.from} to ${query.to} on ${formatDate(query.date)} for ${pluralize(query.passengers, 'passenger')}${query.departureTime ? ` near ${query.departureTime}` : ''}.`}
        />
        <section aria-label="Nearby departure dates" className="rounded-2xl bg-white p-5 ring-1 ring-line sm:p-6">
          <h3 className="font-bold text-navy">Next available departures</h3>
          {suggestions.loading ? <p className="mt-2 text-sm text-ink/65">Checking nearby dates…</p> : null}
          {suggestions.error ? <p className="mt-2 text-sm text-ink/65">Could not load nearby dates. Try another date.</p> : null}
          {suggestions.data?.length ? (
            <div className="mt-3 flex flex-wrap gap-2">
              {suggestions.data.map((item) => (
                <button key={item.date} type="button" onClick={() => onSelectDate(item.date)} className="min-h-11 rounded-xl border border-line px-3 py-2 text-left text-sm font-semibold text-navy hover:border-leaf hover:bg-mist focus-visible:outline focus-visible:outline-2 focus-visible:outline-leaf">
                  <span className="block">{formatDate(item.date)}</span>
                  <span className="block text-xs font-medium text-ink/60">{item.departures.map((trip) => timeOf(trip.departureAt)).join(' · ')}</span>
                </button>
              ))}
            </div>
          ) : null}
          {!suggestions.loading && !suggestions.error && suggestions.data?.length === 0 ? <p className="mt-2 text-sm text-ink/65">No departures were found in the next 30 days.</p> : null}
        </section>
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <p className="text-sm font-semibold text-ink/65" role="status">
        {pluralize(data.length, 'departure')} · {query.from} → {query.to} ·{' '}
        {formatDate(query.date)}
      </p>
      {query.departureTime && !data.some((trip) => trip.departureTimeDifferenceMinutes === 0) ? (
        <p className="rounded-xl bg-mist px-4 py-3 text-sm font-medium text-ink/75" role="status">
          No available service at {query.departureTime}. Other available departure times for this route and date are shown below; each card shows its actual departure time.
        </p>
      ) : null}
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
  const selectSuggestedDate = (date) => {
    if (query) search({ ...query, date });
  };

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
            <Results query={query} onSelectDate={selectSuggestedDate} />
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

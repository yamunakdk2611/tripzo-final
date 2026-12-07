'use client';

import { Plane } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';

import { Container } from '@/components/common/Container';
import { Modal } from '@/components/common/Modal';
import { PageHeader } from '@/components/common/PageHeader';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/states';
import { useCustomer } from '@/features/account/components/CustomerProvider';
import { FlightCard } from '@/features/flights/components/FlightCard';
import { FlightSearchForm } from '@/features/flights/components/FlightSearchForm';
import { PassengerForm } from '@/features/flights/components/PassengerForm';
import { useAirports } from '@/features/flights/hooks/useAirports';
import { useFlightSearch } from '@/features/flights/hooks/useFlightSearch';
import { formatDate, pluralize, todayInNepal } from '@/lib/format';
import { errorMessage } from '@/services/api';

const isValidQuery = ({ from, to, date }) =>
  /^[A-Z]{3}$/.test(from) && /^[A-Z]{3}$/.test(to) && from !== to && /^\d{4}-\d{2}-\d{2}$/.test(date) && date >= todayInNepal();

function FlightsContent() {
  const router = useRouter();
  const params = useSearchParams();
  const { customer } = useCustomer();
  const { airports, loading: airportsLoading, error: airportsError, reload } = useAirports();
  const { query, schedules, search } = useFlightSearch();
  const [selected, setSelected] = useState(null);
  const autoSearched = useRef(false);

  const initial = useMemo(
    () => ({
      from: (params.get('from') || '').toUpperCase(),
      to: (params.get('to') || '').toUpperCase(),
      date: params.get('date') || '',
      passengers: Math.min(6, Math.max(1, Number(params.get('passengers')) || 1)),
    }),
    [params],
  );

  useEffect(() => {
    if (!autoSearched.current && !airportsLoading && isValidQuery(initial)) {
      autoSearched.current = true;
      search(initial);
    }
  }, [airportsLoading, initial, search]);

  const searching = schedules.status === 'loading';
  const passengers = query?.passengers || 1;

  return (
    <>
      <PageHeader title="Find a flight in Nepal" description="Schedules and fares come straight from Tripzo’s database, checked again when you book.">
        {airportsLoading ? <LoadingState rows={1} /> : null}
        {airportsError ? <ErrorState message={errorMessage(airportsError)} onRetry={reload} /> : null}
        {!airportsLoading && !airportsError ? (
          <FlightSearchForm airports={airports} defaultValues={initial} searching={searching} onSearch={search} />
        ) : null}
      </PageHeader>

      <Container className="space-y-5 py-10">
        {schedules.status === 'idle' ? (
          <EmptyState icon={Plane} title="Where to?" description="Choose two airports and a date to see the scheduled flights and fares on that day." />
        ) : null}

        {searching ? <LoadingState rows={3} label="Searching flights" /> : null}
        {schedules.status === 'error' ? <ErrorState message={errorMessage(schedules.error)} onRetry={() => search(query)} /> : null}

        {schedules.status === 'done' ? (
          <>
            <h2 className="text-lg font-extrabold text-[#12326B]">
              {pluralize(schedules.items.length, 'flight')} · {query.from} → {query.to} · {formatDate(query.date)}
            </h2>
            {schedules.items.length === 0 ? (
              <EmptyState title="No scheduled flights on this date" description="Try a different route or date to search the schedules in Tripzo's database." />
            ) : (
              schedules.items.map((flight) => (
                <FlightCard key={`${flight.id}-${flight.fareId}`} flight={flight} passengers={passengers} onSelect={setSelected} />
              ))
            )}

          </>
        ) : null}
      </Container>

      <Modal open={Boolean(selected)} onClose={() => setSelected(null)} title="Passenger details" description="Enter every traveller exactly as shown on their ID." size="lg">
        {selected ? (
          <PassengerForm flight={selected} query={query} customer={customer} onBooked={(reference) => router.push(`/flights/booking/${reference}`)} />
        ) : null}
      </Modal>
    </>
  );
}

export default function FlightsPage() {
  return (
    <Suspense fallback={<Container className="py-10"><LoadingState /></Container>}>
      <FlightsContent />
    </Suspense>
  );
}

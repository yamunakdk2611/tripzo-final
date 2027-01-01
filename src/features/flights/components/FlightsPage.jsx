'use client';

import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  MapPinned,
  Plane,
  RefreshCcw,
  ShieldCheck,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { Carousel } from '@/components/common/Carousel';
import { Container } from '@/components/common/Container';
import { HeroPanel, PageHero } from '@/components/common/PageHero';
import { WhyTripzo } from '@/components/common/WhyTripzo';
import { SectionHeading } from '@/components/common/SectionHeading';
import { EmptyState, ErrorState, LoadingState, Notice } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { PageBanner } from '@/features/content/components/PageBanner';
import { AirlineMark } from '@/features/flights/components/AirlineMark';
import { BookingSteps } from '@/features/flights/components/BookingSteps';
import { FlightResults } from '@/features/flights/components/FlightResults';
import { FlightSearchForm } from '@/features/flights/components/FlightSearchForm';
import { useAirports } from '@/features/flights/hooks/useAirports';
import { useFlightSearch } from '@/features/flights/hooks/useFlightSearch';
import { CABIN_LABELS, FLIGHT_STEPS, partyFromParams, partyLabel } from '@/features/flights/lib/display';
import { formatDate, formatMoney, isIsoDate, pluralize, todayInNepal } from '@/lib/format';
import { PHOTOS } from '@/lib/photo-credits';
import { errorMessage } from '@/services/api';

const isValidQuery = ({ from, to, date, tripType, returnDate, departureTime }) =>
  /^[A-Z]{3}$/.test(from) &&
  /^[A-Z]{3}$/.test(to) &&
  from !== to &&
  isIsoDate(date) &&
  date >= todayInNepal() &&
  (tripType === 'one_way' || (isIsoDate(returnDate) && returnDate >= date)) &&
  (!departureTime || /^([01]\d|2[0-3]):[0-5]\d$/.test(departureTime));

const FEATURES = [
  { icon: MapPinned, title: 'Domestic & international', text: 'Routes between the airports in Tripzo’s database' },
  { icon: BadgeCheck, title: 'Sourced schedules', text: 'Each flight shows where its timetable came from' },
  { icon: RefreshCcw, title: 'Verified fares only', text: 'Estimated prices are shown but can’t be booked' },
  { icon: ShieldCheck, title: 'eSewa & Khalti', text: 'Test payments only; not an airline ticket' },
];

function DestinationCard({ airport, from }) {
  const query = new URLSearchParams({ ...(from && from !== airport.iata_code ? { from } : {}), to: airport.iata_code });

  return (
    <Link
      href={`/flights?${query}`}
      className="group flex h-full flex-col overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-line transition hover:ring-leaf"
    >
      <span className="relative flex h-28 items-end overflow-hidden bg-navy p-4 text-white">
        <span className="absolute left-4 top-4 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide">
          {airport.country_code}
        </span>
        <span className="text-4xl font-bold tracking-tight">{airport.iata_code}</span>
      </span>
      <span className="flex flex-1 flex-col p-4">
        <span className="text-xl font-bold text-navy">Fly to {airport.city}</span>
        <span className="mb-4 mt-1 text-base leading-snug text-ink/60">{airport.airport_name}</span>
        <span className="mt-auto flex items-center justify-between gap-3 border-t border-line pt-3 text-base font-bold text-leaf-strong">
          Search flights
          <span className="flex size-9 items-center justify-center rounded-full bg-navy text-white transition group-hover:bg-leaf">
            <ArrowRight className="size-4" aria-hidden="true" />
          </span>
        </span>
      </span>
    </Link>
  );
}

function SelectedOutbound({ selection, onChange }) {
  const { flight, fare } = selection;
  return (
    <div className="flex flex-wrap items-center gap-4 rounded-2xl bg-white p-4 ring-2 ring-leaf sm:p-5">
      <AirlineMark name={flight.airline} code={flight.airlineCode} logo={flight.airlineLogo} />
      <div className="min-w-0 flex-1">
        <p className="text-xs font-bold uppercase tracking-wide text-leaf-strong">Outbound chosen</p>
        <p className="font-bold text-navy">
          {flight.fromCode} → {flight.toCode} · {formatDate(flight.travelDate)} · {flight.dep}–{flight.arr}
        </p>
        <p className="text-sm text-ink/65">
          {flight.airline} {flight.flightNumber} · {CABIN_LABELS[fare.cabinClass]} {fare.fareType} · {formatMoney(fare.price, fare.currency)} per adult
        </p>
      </div>
      <Button variant="outline" onClick={onChange}>
        <ArrowLeft /> Change
      </Button>
    </div>
  );
}

function FlightsContent() {
  const router = useRouter();
  const params = useSearchParams();
  const { airports, loading: airportsLoading, error: airportsError, reload } = useAirports();
  const outboundSearch = useFlightSearch();
  const returnSearch = useFlightSearch();
  const [outbound, setOutbound] = useState(null);
  const autoSearched = useRef(false);
  const returnHeading = useRef(null);

  const initial = useMemo(() => {
    const from = (params.get('from') || '').toUpperCase();
    const to = (params.get('to') || '').toUpperCase();
    const known = (code) => airports.find((airport) => airport.iata_code === code);
    const international = [from, to].some((code) => known(code) && known(code).country_code !== 'NP');
    return {
      tripType: params.get('trip') === 'round_trip' ? 'round_trip' : 'one_way',
      scope: params.get('scope') === 'international' || international ? 'international' : 'domestic',
      from,
      to,
      date: params.get('date') || '',
      departureTime: params.get('time') || '',
      departureMode: params.get('time') ? 'specific' : 'any',
      returnDate: params.get('return') || '',
      ...partyFromParams(params),
    };
  }, [params, airports]);

  const query = outboundSearch.query;
  const { search: searchOutbound } = outboundSearch;

  useEffect(() => {
    if (!autoSearched.current && !airportsLoading && isValidQuery(initial)) {
      autoSearched.current = true;
      searchOutbound({ ...initial, seatsNeeded: initial.adults + initial.children });
    }
  }, [airportsLoading, initial, searchOutbound]);

  const runSearch = useCallback(
    (values) => {
      autoSearched.current = true;
      const departureTime = values.departureMode === 'specific' ? values.departureTime : '';
      const queryString = new URLSearchParams({
        trip: values.tripType,
        scope: values.scope,
        from: values.from,
        to: values.to,
        date: values.date,
        ...(departureTime ? { time: departureTime } : {}),
        ...(values.tripType === 'round_trip' ? { return: values.returnDate } : {}),
        adults: String(values.adults),
        children: String(values.children),
        infants: String(values.infants),
      });
      router.replace(`/flights?${queryString}`, { scroll: false });
      setOutbound(null);
      searchOutbound({ ...values, departureTime, seatsNeeded: values.adults + values.children });
    },
    [router, searchOutbound],
  );

  function goToCheckout(out, back) {
    const checkout = new URLSearchParams({
      outFlight: String(out.flight.id),
      outFare: String(out.fare.id),
      outDate: out.flight.travelDate,
      from: out.flight.fromCode,
      to: out.flight.toCode,
      ...(query.departureTime ? { time: query.departureTime } : {}),
      ...(back ? { retFlight: String(back.flight.id), retFare: String(back.fare.id), retDate: back.flight.travelDate } : {}),
      adults: String(query.adults),
      children: String(query.children),
      infants: String(query.infants),
    });
    router.push(`/flights/checkout?${checkout}`);
  }

  function chooseOutbound(flight, fare) {
    if (query.tripType !== 'round_trip') return goToCheckout({ flight, fare });
    setOutbound({ flight, fare });
    returnSearch.search({
      from: query.to,
      to: query.from,
      date: query.returnDate,
      cabinClass: fare.cabinClass,
      seatsNeeded: query.adults + query.children,
    });
    requestAnimationFrame(() => returnHeading.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }

  // A return flight must leave after the outbound one lands.
  const outboundLands = outbound ? Date.parse(outbound.flight.departsAt) + outbound.flight.mins * 60000 : 0;
  const returnFlights = returnSearch.schedules.items.filter((flight) => Date.parse(flight.departsAt) > outboundLands);
  const searching = outboundSearch.schedules.status === 'loading';
  const outboundItems = outboundSearch.schedules.items;

  return (
    <>
      <PageHero
        photo={PHOTOS.flightsHero}
        eyebrow="One way & round trip"
        title="Find Your Next Flight"
        description="Schedules come from published timetables or Tripzo’s admins, and only verified fares can be booked."
        note="Tripzo doesn’t see live airline seat availability, and a booking here is a demo reservation, not an airline ticket."
      >
        <HeroPanel features={FEATURES}>
          {airportsLoading ? <LoadingState rows={1} /> : null}
          {airportsError ? <ErrorState message={errorMessage(airportsError)} onRetry={reload} /> : null}
          {!airportsLoading && !airportsError ? (
            <FlightSearchForm
              key={`${initial.from}-${initial.to}-${initial.tripType}`}
              airports={airports}
              defaultValues={initial}
              searching={searching}
              onSearch={runSearch}
            />
          ) : null}
        </HeroPanel>
      </PageHero>

      <PageBanner pageKey="flights" />

      {outboundSearch.schedules.status !== 'idle' ? (
        <Container as="section" aria-label="Search results" className="space-y-5 pt-12">
          <BookingSteps steps={FLIGHT_STEPS} current={0} className="max-w-2xl" />
          <Notice tone="info" title="A demo reservation, not an airline ticket">
            Tripzo is not connected to airline reservation systems. No airline seat is held and no official e-ticket is issued. A successful test payment
            gives you a Tripzo booking confirmation and itinerary; actual airline seat assignments are not provided.
          </Notice>
          {searching ? <LoadingState rows={3} label="Searching flights" /> : null}
          {outboundSearch.schedules.status === 'error' ? (
            <ErrorState message={errorMessage(outboundSearch.schedules.error)} onRetry={() => searchOutbound(query)} />
          ) : null}

          {outboundSearch.schedules.status === 'done' ? (
            <>
              <SectionHeading
                title={`${query.tripType === 'round_trip' ? '1. Outbound: ' : ''}${query.from} → ${query.to}`}
                description={`${pluralize(outboundItems.length, 'flight')} on ${formatDate(query.date)} · ${partyLabel(query)}`}
              />
              {outbound ? (
                <SelectedOutbound selection={outbound} onChange={() => setOutbound(null)} />
              ) : outboundItems.length === 0 ? (
                <EmptyState
                  icon={Plane}
                  title="No bookable flights on this date"
                  description="Try another date or route. Tripzo lists flights with an available published fare and seats in its allocation."
                />
              ) : (
                <FlightResults
                  key={`${query.from}-${query.to}-${query.date}-${query.departureTime || 'any'}`}
                  flights={outboundItems}
                  departureTime={query.departureTime}
                  onSelect={chooseOutbound}
                />
              )}
            </>
          ) : null}

          {outbound ? (
            <div className="space-y-5 pt-6">
              <h2 ref={returnHeading} className="scroll-mt-24 text-2xl font-bold tracking-tight text-navy">
                2. Return: {query.to} → {query.from}
              </h2>
              <p className="-mt-3 text-sm text-ink/65">
                {formatDate(query.returnDate)} · {CABIN_LABELS[outbound.fare.cabinClass]} fares, to match your outbound flight
              </p>
              {returnSearch.schedules.status === 'loading' ? <LoadingState rows={2} label="Searching return flights" /> : null}
              {returnSearch.schedules.status === 'error' ? (
                <ErrorState message={errorMessage(returnSearch.schedules.error)} onRetry={() => returnSearch.search(returnSearch.query)} />
              ) : null}
              {returnSearch.schedules.status === 'done' ? (
                returnFlights.length ? (
                  <FlightResults
                    key={`return-${outbound.flight.id}-${outbound.fare.id}`}
                    flights={returnFlights}
                    lockedCabin={outbound.fare.cabinClass}
                    onSelect={(flight, fare) => goToCheckout(outbound, { flight, fare })}
                  />
                ) : (
                  <Notice tone="warn" title="No return flights on this date">
                    Nothing in Tripzo’s schedules flies {query.to} → {query.from} on {formatDate(query.returnDate)} after your outbound flight lands. Change the
                    return date and search again, or book one way.
                  </Notice>
                )
              ) : null}
            </div>
          ) : null}
        </Container>
      ) : null}

      {airports.length ? (
        <Container as="section" aria-labelledby="flight-destinations-title" className="pt-12 sm:pt-14">
          <SectionHeading
            title={<span id="flight-destinations-title">Popular Flight Destinations</span>}
            description="Airports you can fly to with Tripzo. Pick one to start a search."
          />
          <Carousel
            label="Flight destinations"
            className="mt-6"
            itemClassName="w-[78%] min-[480px]:w-[calc(50%-0.625rem)] md:w-[calc(33.333%-0.834rem)] lg:w-[calc(25%-0.9375rem)]"
          >
            {airports.map((airport) => (
              <DestinationCard key={airport.iata_code} airport={airport} from={initial.from} />
            ))}
          </Carousel>
        </Container>
      ) : null}

      <WhyTripzo />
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

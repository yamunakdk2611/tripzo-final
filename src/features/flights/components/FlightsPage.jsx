'use client';

import { ArrowLeft, ArrowRight, BadgeCheck, ClipboardList, CreditCard, MapPinned, Plane, RefreshCcw, Search, ShieldCheck } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { Carousel } from '@/components/common/Carousel';
import { Container } from '@/components/common/Container';
import { FeatureStrip } from '@/components/common/FeatureStrip';
import { HowItWorks } from '@/components/common/HowItWorks';
import { SectionHeading } from '@/components/common/SectionHeading';
import { EmptyState, ErrorState, LoadingState, Notice } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { AirlineMark } from '@/features/flights/components/AirlineMark';
import { BookingSteps } from '@/features/flights/components/BookingSteps';
import { FlightResults } from '@/features/flights/components/FlightResults';
import { FlightSearchForm } from '@/features/flights/components/FlightSearchForm';
import { useAirports } from '@/features/flights/hooks/useAirports';
import { useFlightSearch } from '@/features/flights/hooks/useFlightSearch';
import { CABIN_LABELS, FLIGHT_STEPS, partyFromParams, partyLabel } from '@/features/flights/lib/display';
import { formatDate, formatMoney, isIsoDate, pluralize, todayInNepal } from '@/lib/format';
import { errorMessage } from '@/services/api';

const isValidQuery = ({ from, to, date, tripType, returnDate }) =>
  /^[A-Z]{3}$/.test(from) &&
  /^[A-Z]{3}$/.test(to) &&
  from !== to &&
  isIsoDate(date) &&
  date >= todayInNepal() &&
  (tripType === 'one_way' || (isIsoDate(returnDate) && returnDate >= date));

const FEATURES = [
  { icon: MapPinned, title: 'Domestic & international', text: 'Routes between the airports in Tripzo’s database' },
  { icon: BadgeCheck, title: 'Sourced schedules', text: 'Each flight shows where its timetable came from' },
  { icon: RefreshCcw, title: 'Verified fares only', text: 'Estimated prices are shown but can’t be booked' },
  { icon: ShieldCheck, title: 'eSewa & Khalti', text: 'Test payments only; not an airline ticket' },
];

const STEPS = [
  { icon: Search, title: 'Search', text: 'Choose one way or round trip, the airports, dates and travellers.' },
  { icon: Plane, title: 'Pick a fare', text: 'Compare cabins, baggage and cancellation rules for each flight.' },
  { icon: ClipboardList, title: 'Passengers', text: 'Enter each traveller as on their ID or passport, then review.' },
  { icon: CreditCard, title: 'Pay', text: 'Sign in and pay in the eSewa or Khalti test environment for your itinerary.' },
];

function DestinationCard({ airport, from }) {
  const query = new URLSearchParams({ ...(from && from !== airport.iata_code ? { from } : {}), to: airport.iata_code });

  return (
    <Link
      href={`/flights?${query}`}
      className="group flex h-full flex-col overflow-hidden rounded-3xl bg-white shadow-[0_20px_50px_-36px_rgba(1,36,56,0.6)] ring-1 ring-[#E2E8F0] transition hover:-translate-y-0.5 hover:ring-[#0193E8]"
    >
      <span className="relative flex h-36 items-end overflow-hidden bg-[linear-gradient(150deg,#012438_0%,#0193E8_100%)] p-4 text-white">
        <Plane aria-hidden="true" className="absolute -right-4 -top-3 size-28 rotate-12 text-white/10" strokeWidth={1.4} />
        <span className="absolute left-4 top-4 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wide">
          {airport.country_code}
        </span>
        <span className="text-4xl font-extrabold tracking-tight">{airport.iata_code}</span>
      </span>
      <span className="flex flex-1 flex-col p-4">
        <span className="text-base font-extrabold text-[#012438]">Fly to {airport.city}</span>
        <span className="mt-1 text-sm leading-snug text-[#17202A]/60">{airport.airport_name}</span>
        <span className="mt-auto flex items-center justify-between gap-3 pt-4 text-sm font-extrabold text-[#0193E8]">
          Search flights
          <span className="flex size-9 items-center justify-center rounded-full bg-[#012438] text-white transition group-hover:bg-tz-accent">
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
    <div className="flex flex-wrap items-center gap-4 rounded-3xl bg-white p-4 ring-2 ring-[#0193E8] sm:p-5">
      <AirlineMark name={flight.airline} code={flight.airlineCode} logo={flight.airlineLogo} />
      <div className="min-w-0 flex-1">
        <p className="text-xs font-extrabold uppercase tracking-wide text-[#0274B8]">Outbound chosen</p>
        <p className="font-extrabold text-[#012438]">
          {flight.fromCode} → {flight.toCode} · {formatDate(flight.travelDate)} · {flight.dep}–{flight.arr}
        </p>
        <p className="text-sm text-[#17202A]/65">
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
      returnDate: params.get('return') || '',
      ...partyFromParams(params),
    };
  }, [params, airports]);

  const query = outboundSearch.query;
  const { search: searchOutbound } = outboundSearch;

  useEffect(() => {
    if (!autoSearched.current && !airportsLoading && isValidQuery(initial)) {
      autoSearched.current = true;
      searchOutbound(initial);
    }
  }, [airportsLoading, initial, searchOutbound]);

  const runSearch = useCallback(
    (values) => {
      autoSearched.current = true;
      const queryString = new URLSearchParams({
        trip: values.tripType,
        scope: values.scope,
        from: values.from,
        to: values.to,
        date: values.date,
        ...(values.tripType === 'round_trip' ? { return: values.returnDate } : {}),
        adults: String(values.adults),
        children: String(values.children),
        infants: String(values.infants),
      });
      router.replace(`/flights?${queryString}`, { scroll: false });
      setOutbound(null);
      searchOutbound(values);
    },
    [router, searchOutbound],
  );

  function goToCheckout(out, back) {
    const checkout = new URLSearchParams({
      outFlight: String(out.flight.id),
      outFare: String(out.fare.id),
      outDate: out.flight.travelDate,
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
    returnSearch.search({ from: query.to, to: query.from, date: query.returnDate, cabinClass: fare.cabinClass });
    requestAnimationFrame(() => returnHeading.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }

  // A return flight must leave after the outbound one lands.
  const outboundLands = outbound ? Date.parse(outbound.flight.departsAt) + outbound.flight.mins * 60000 : 0;
  const returnFlights = returnSearch.schedules.items.filter((flight) => Date.parse(flight.departsAt) > outboundLands);
  const searching = outboundSearch.schedules.status === 'loading';
  const outboundItems = outboundSearch.schedules.items;

  return (
    <>
      <section className="relative isolate overflow-hidden bg-[#012438] text-white">
        <Image src="/images/flights/hero.jpg" alt="" fill priority sizes="100vw" className="-z-20 object-cover object-[70%_40%]" />
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-[linear-gradient(100deg,rgba(1,36,56,0.92)_0%,rgba(1,36,56,0.7)_50%,rgba(1,36,56,0.2)_100%)]" />
        <Container className="pb-64 pt-24 sm:pt-32 lg:pb-72 lg:pt-40">
          <p className="inline-flex items-center gap-2 rounded-full bg-white/12 px-3 py-1.5 text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#C3DCEB]">
            <Plane className="size-3" aria-hidden="true" /> One way &amp; round trip
          </p>
          <h1 className="mt-5 max-w-2xl text-3xl font-extrabold leading-[1.05] tracking-tight sm:text-4xl lg:text-5xl">Find Your Next Flight</h1>
          <p className="mt-5 max-w-xl text-sm leading-relaxed text-[#C3DCEB] sm:text-base">
            Schedules come from published timetables or Tripzo’s admins, and only verified fares can be booked. Tripzo doesn’t see live airline seat
            availability, and a booking here is a demo reservation, not an airline ticket.
          </p>
        </Container>
      </section>

      <Container className="relative z-10 -mt-52 lg:-mt-60">
        {airportsLoading ? <LoadingState rows={1} className="rounded-3xl bg-white p-4" /> : null}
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
        <FeatureStrip items={FEATURES} className="mt-6" />
      </Container>

      {outboundSearch.schedules.status !== 'idle' ? (
        <Container as="section" aria-label="Search results" className="space-y-5 pt-12">
          <BookingSteps steps={FLIGHT_STEPS} current={0} className="max-w-2xl" />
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
                <EmptyState icon={Plane} title="No scheduled flights on this date" description="Try another date or route. Tripzo lists only schedules stored in its database." />
              ) : (
                <FlightResults key={`${query.from}-${query.to}-${query.date}`} flights={outboundItems} onSelect={chooseOutbound} />
              )}
            </>
          ) : null}

          {outbound ? (
            <div className="space-y-5 pt-6">
              <h2 ref={returnHeading} className="scroll-mt-24 text-2xl font-extrabold tracking-tight text-[#012438]">
                2. Return: {query.to} → {query.from}
              </h2>
              <p className="-mt-3 text-sm text-[#17202A]/65">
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
        <Container as="section" aria-labelledby="flight-destinations-title" className="pt-16 sm:pt-20">
          <SectionHeading
            title={<span id="flight-destinations-title">Popular Flight Destinations</span>}
            description="Airports you can fly to with Tripzo. Pick one to start a search."
          />
          <Carousel
            label="Flight destinations"
            className="mt-8"
            itemClassName="w-[78%] min-[480px]:w-[calc(50%-0.625rem)] md:w-[calc(33.333%-0.834rem)] lg:w-[calc(25%-0.9375rem)]"
          >
            {airports.map((airport) => (
              <DestinationCard key={airport.iata_code} airport={airport} from={initial.from} />
            ))}
          </Carousel>
        </Container>
      ) : null}

      <Container>
        <HowItWorks title="How It Works" description="From search to a printable itinerary in four steps." steps={STEPS} />
      </Container>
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

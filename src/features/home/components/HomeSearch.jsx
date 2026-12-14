'use client';

import { BedDouble, Bus, Car, Plane, Search } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';

import { Field, Input, Select } from '@/components/common/form';
import { ErrorState, LoadingState } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { BusSearchForm, busQueryString } from '@/features/buses/components/BusSearchForm';
import { busesService } from '@/features/buses/services/buses';
import { airportLabel, useAirports } from '@/features/flights/hooks/useAirports';
import { staysService } from '@/features/stays/services/stays';
import { taxiService } from '@/features/taxi/services/taxi';
import { useRequest } from '@/hooks/useRequest';
import { addDays, pluralize, todayInNepal } from '@/lib/format';
import { errorMessage } from '@/services/api';

const TABS = [
  { id: 'flights', label: 'Flights', icon: Plane },
  { id: 'bus', label: 'Buses & Jeeps', shortLabel: 'Buses', icon: Bus },
  { id: 'taxi', label: 'Taxi', icon: Car },
  { id: 'stays', label: 'Hotels', icon: BedDouble },
];

/** Shown instead of a search form when nothing of that kind can be booked. */
function NothingListed({ href, linkLabel, children }) {
  return (
    <p className="text-sm text-[#17202A]/70">
      {children}{' '}
      <Link href={href} className="font-bold text-[#0274B8] underline">
        {linkLabel}
      </Link>
    </p>
  );
}

function FlightsTab() {
  const router = useRouter();
  const { airports, loading, error: airportsError, reload } = useAirports();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [date, setDate] = useState(todayInNepal());
  const [passengers, setPassengers] = useState(1);
  const [error, setError] = useState('');

  function submit(event) {
    event.preventDefault();
    if (!from || !to) return setError('Choose both airports.');
    if (from === to) return setError('Departure and destination must differ.');
    if (!date || date < todayInNepal()) return setError('Pick today or a later date.');
    router.push(`/flights?${new URLSearchParams({ from, to, date, passengers: String(passengers) })}`);
  }

  const options = airports.map((airport) => (
    <option key={airport.iata_code} value={airport.iata_code}>
      {airportLabel(airport)}
    </option>
  ));

  return (
    <>
    <form onSubmit={submit} noValidate className="grid gap-4 md:grid-cols-2 lg:grid-cols-[1fr_1fr_10.5rem_9rem_auto] lg:items-start">
      <Field label="From">
        <Select value={from} onChange={(event) => { setFrom(event.target.value); setError(''); }} disabled={loading || Boolean(airportsError)}>
          <option value="">{loading ? 'Loading airports…' : airportsError ? 'Airports unavailable' : 'Select airport'}</option>
          {options}
        </Select>
      </Field>
      <Field label="To">
        <Select value={to} onChange={(event) => { setTo(event.target.value); setError(''); }} disabled={loading || Boolean(airportsError)}>
          <option value="">{loading ? 'Loading airports…' : airportsError ? 'Airports unavailable' : 'Select airport'}</option>
          {options}
        </Select>
      </Field>
      <Field label="Date">
        <Input type="date" min={todayInNepal()} value={date} onChange={(event) => { setDate(event.target.value); setError(''); }} />
      </Field>
      <Field label="Passengers">
        <Select value={passengers} onChange={(event) => setPassengers(Number(event.target.value))}>
          {[1, 2, 3, 4, 5, 6].map((count) => (
            <option key={count} value={count}>{pluralize(count, 'adult')}</option>
          ))}
        </Select>
      </Field>
      <Button type="submit" size="lg" className="h-12 md:col-span-2 lg:col-span-1 lg:mt-6.5">
        <Search /> Search flights
      </Button>
      {error ? <p role="alert" className="text-sm font-semibold text-red-600 md:col-span-2 lg:col-span-5">{error}</p> : null}
    </form>
    {airportsError ? <ErrorState message={errorMessage(airportsError)} onRetry={reload} /> : null}
  </>
  );
}

function StaysTab() {
  const router = useRouter();
  const { data, error, loading, reload } = useRequest(() => staysService.hotels(), []);
  const cities = useMemo(() => [...new Set((data || []).map((hotel) => hotel.city))].sort(), [data]);
  const today = todayInNepal();
  const [city, setCity] = useState('');
  const [checkIn, setCheckIn] = useState(today);
  const [checkOut, setCheckOut] = useState(addDays(today, 1));
  const [guests, setGuests] = useState(2);
  const [dateError, setDateError] = useState('');

  if (!loading && !error && !data.length) {
    return <NothingListed href="/stays" linkLabel="See hotels">No hotels are listed on Tripzo yet.</NothingListed>;
  }

  function submit(event) {
    event.preventDefault();
    if (!checkIn || checkIn < today) return setDateError('Check-in must be today or later.');
    if (!checkOut || checkOut <= checkIn) return setDateError('Check-out must be after check-in.');
    const query = new URLSearchParams({ ...(city ? { city } : {}), checkIn, checkOut, guests: String(guests) });
    router.push(`/stays?${query}`);
  }

  return (
    <>
    <form onSubmit={submit} noValidate className="grid gap-4 md:grid-cols-2 lg:grid-cols-[1.2fr_1fr_1fr_8rem_auto] lg:items-start">
      <Field label="City">
        <Select value={city} onChange={(event) => setCity(event.target.value)} disabled={loading || Boolean(error)}>
          <option value="">All cities</option>
          {cities.map((name) => (
            <option key={name} value={name}>{name}</option>
          ))}
        </Select>
      </Field>
      <Field label="Check-in">
        <Input type="date" min={today} value={checkIn} onChange={(event) => { setDateError(''); setCheckIn(event.target.value); if (event.target.value && checkOut <= event.target.value) setCheckOut(addDays(event.target.value, 1)); }} />
      </Field>
      <Field label="Check-out">
        <Input type="date" min={addDays(checkIn || today, 1)} value={checkOut} onChange={(event) => { setDateError(''); setCheckOut(event.target.value); }} />
      </Field>
      <Field label="Guests">
        <Select value={guests} onChange={(event) => setGuests(Number(event.target.value))}>
          {[1, 2, 3, 4, 5, 6].map((count) => (
            <option key={count} value={count}>{count}</option>
          ))}
        </Select>
      </Field>
      <Button type="submit" size="lg" className="h-12 md:col-span-2 lg:col-span-1 lg:mt-6.5">
        <Search /> Find stays
      </Button>
      {dateError ? <p role="alert" className="text-sm font-semibold text-red-600 md:col-span-2 lg:col-span-5">{dateError}</p> : null}
    </form>
    {error ? <ErrorState message={errorMessage(error)} onRetry={reload} /> : null}
    </>
  );
}

function TaxiTab() {
  const router = useRouter();
  const { data, error, loading, reload } = useRequest(() => taxiService.routes(), []);
  const [slug, setSlug] = useState('');

  if (!loading && !error && !data.length) {
    return <NothingListed href="/taxi" linkLabel="See taxi travel">No taxi routes are open for booking yet.</NothingListed>;
  }

  function submit(event) {
    event.preventDefault();
    router.push(slug ? `/taxi?route=${encodeURIComponent(slug)}` : '/taxi');
  }

  return (
    <>
    <form onSubmit={submit} className="grid gap-4 md:grid-cols-[1fr_auto] md:items-start">
      <Field label="Route">
        <Select value={slug} onChange={(event) => setSlug(event.target.value)} disabled={loading || Boolean(error)}>
          <option value="">{loading ? 'Loading routes…' : error ? 'Routes unavailable' : 'See all routes'}</option>
          {(data || []).map((route) => (
            <option key={route.id} value={route.slug}>
              {route.pickupLocation} → {route.destination}
            </option>
          ))}
        </Select>
      </Field>
      <Button type="submit" size="lg" className="h-12 md:mt-6.5">
        <Search /> Book a taxi
      </Button>
    </form>
    {error ? <ErrorState message={errorMessage(error)} onRetry={reload} /> : null}
    </>
  );
}

function BusTab() {
  const router = useRouter();
  const { data, error, loading, reload } = useRequest(() => busesService.cities(), []);
  if (loading) return <LoadingState rows={1} label="Loading bus routes" />;
  if (error) return <ErrorState message={errorMessage(error)} onRetry={reload} />;
  if (!data.length) {
    return (
      <NothingListed href="/buses" linkLabel="See bus travel">
        No bus or jeep departures are open for booking right now. Routes appear here as soon as operators’ departures are added.
      </NothingListed>
    );
  }
  return <BusSearchForm cities={data} onSearch={(query) => router.push(`/buses?${busQueryString(query)}`)} />;
}

export function HomeSearch({ className }) {
  return (
    <Tabs
      defaultValue="flights"
      className={className}
    >
      <div className="rounded-3xl bg-white p-4 text-[#17202A] shadow-[0_30px_70px_-34px_rgba(1,36,56,0.6)] ring-1 ring-[#E2E8F0]/60 sm:p-6">
        <TabsList aria-label="What are you booking?" className="mb-5 grid grid-cols-4 sm:inline-flex">
          {TABS.map(({ id, label, shortLabel, icon: Icon }) => (
            <TabsTrigger key={id} value={id} className="flex-col gap-1 px-1 text-xs sm:flex-row sm:gap-2 sm:px-4 sm:text-sm">
              <Icon aria-hidden="true" />
              {shortLabel ? (
                <>
                  <span className="sm:hidden">{shortLabel}</span>
                  <span className="hidden sm:inline">{label}</span>
                </>
              ) : (
                label
              )}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="flights"><FlightsTab /></TabsContent>
        <TabsContent value="bus"><BusTab /></TabsContent>
        <TabsContent value="taxi"><TaxiTab /></TabsContent>
        <TabsContent value="stays"><StaysTab /></TabsContent>
      </div>
    </Tabs>
  );
}

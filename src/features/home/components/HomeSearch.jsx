'use client';

import { BedDouble, Car, Plane, Search } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';

import { Field, Input, Select } from '@/components/common/form';
import { ErrorState } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { airportLabel, useAirports } from '@/features/flights/hooks/useAirports';
import { staysService } from '@/features/stays/services/stays';
import { taxiService } from '@/features/taxi/services/taxi';
import { useRequest } from '@/hooks/useRequest';
import { addDays, todayInNepal } from '@/lib/format';
import { cn } from '@/lib/utils';
import { errorMessage } from '@/services/api';

const TABS = [
  { id: 'flights', label: 'Flights', icon: Plane },
  { id: 'stays', label: 'Stays', icon: BedDouble },
  { id: 'taxi', label: 'Airport taxi', icon: Car },
];

function FlightsTab() {
  const router = useRouter();
  const { airports, loading, error: airportsError, reload } = useAirports();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [date, setDate] = useState(todayInNepal());
  const [error, setError] = useState('');

  function submit(event) {
    event.preventDefault();
    if (!from || !to) return setError('Choose both airports.');
    if (from === to) return setError('Departure and destination must differ.');
    if (!date || date < todayInNepal()) return setError('Pick today or a later date.');
    router.push(`/flights?${new URLSearchParams({ from, to, date })}`);
  }

  const options = airports.map((airport) => (
    <option key={airport.iata_code} value={airport.iata_code}>
      {airportLabel(airport)}
    </option>
  ));

  return (
    <>
    <form onSubmit={submit} noValidate className="grid gap-4 md:grid-cols-2 lg:grid-cols-[1fr_1fr_11rem_auto] lg:items-start">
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
      <Button type="submit" variant="accent" size="lg" className="lg:mt-6.5 lg:h-12">
        <Search /> Search flights
      </Button>
      {error ? <p role="alert" className="text-sm font-semibold text-red-600 md:col-span-2 lg:col-span-4">{error}</p> : null}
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

  function submit(event) {
    event.preventDefault();
    const query = new URLSearchParams({ ...(city ? { city } : {}), checkIn, checkOut, guests: String(guests) });
    router.push(`/stays?${query}`);
  }

  return (
    <>
    <form onSubmit={submit} className="grid gap-4 md:grid-cols-2 lg:grid-cols-[1.2fr_1fr_1fr_8rem_auto] lg:items-start">
      <Field label="City">
        <Select value={city} onChange={(event) => setCity(event.target.value)} disabled={loading || Boolean(error)}>
          <option value="">All cities</option>
          {cities.map((name) => (
            <option key={name} value={name}>{name}</option>
          ))}
        </Select>
      </Field>
      <Field label="Check-in">
        <Input type="date" min={today} value={checkIn} onChange={(event) => { setCheckIn(event.target.value); if (checkOut <= event.target.value) setCheckOut(addDays(event.target.value, 1)); }} />
      </Field>
      <Field label="Check-out">
        <Input type="date" min={addDays(checkIn || today, 1)} value={checkOut} onChange={(event) => setCheckOut(event.target.value)} />
      </Field>
      <Field label="Guests">
        <Select value={guests} onChange={(event) => setGuests(Number(event.target.value))}>
          {[1, 2, 3, 4, 5, 6].map((count) => (
            <option key={count} value={count}>{count}</option>
          ))}
        </Select>
      </Field>
      <Button type="submit" variant="accent" size="lg" className="lg:mt-6.5 lg:h-12">
        <Search /> Find stays
      </Button>
    </form>
    {error ? <ErrorState message={errorMessage(error)} onRetry={reload} /> : null}
    </>
  );
}

function TaxiTab() {
  const router = useRouter();
  const { data, error, loading, reload } = useRequest(() => taxiService.routes(), []);
  const [slug, setSlug] = useState('');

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
      <Button type="submit" variant="accent" size="lg" className="md:mt-6.5 md:h-12">
        <Search /> Book a taxi
      </Button>
    </form>
    {error ? <ErrorState message={errorMessage(error)} onRetry={reload} /> : null}
    </>
  );
}

export function HomeSearch() {
  const [tab, setTab] = useState('flights');

  return (
    <div className="rounded-3xl bg-white p-4 text-[#020522] shadow-[0_30px_70px_-30px_rgba(2,5,34,0.75)] sm:p-6">
      <div role="tablist" aria-label="What are you booking?" className="mb-5 flex gap-1 rounded-2xl bg-[#EEF4F9] p-1 sm:inline-flex">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={cn(
              'flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition sm:flex-none',
              tab === id ? 'bg-[#12326B] text-white shadow-sm' : 'text-[#12326B]/70 hover:text-[#12326B]',
            )}
          >
            <Icon className="size-4" aria-hidden="true" />
            {label}
          </button>
        ))}
      </div>
      {tab === 'flights' ? <FlightsTab /> : null}
      {tab === 'stays' ? <StaysTab /> : null}
      {tab === 'taxi' ? <TaxiTab /> : null}
    </div>
  );
}

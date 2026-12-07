'use client';

import { BedDouble, Search } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useMemo, useState } from 'react';

import { Field, Input, Select } from '@/components/common/form';
import { Container } from '@/components/common/Container';
import { PageHeader } from '@/components/common/PageHeader';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { HotelCard } from '@/features/stays/components/HotelCard';
import { staysService } from '@/features/stays/services/stays';
import { useRequest } from '@/hooks/useRequest';
import { addDays, pluralize, todayInNepal } from '@/lib/format';
import { errorMessage } from '@/services/api';

function StaysContent() {
  const params = useSearchParams();
  const router = useRouter();
  const { data, error, loading, reload } = useRequest(() => staysService.hotels(), []);

  const today = todayInNepal();
  const [city, setCity] = useState(params.get('city') || '');
  const [checkIn, setCheckIn] = useState(params.get('checkIn') || today);
  const [checkOut, setCheckOut] = useState(params.get('checkOut') || addDays(today, 1));
  const [guests, setGuests] = useState(Number(params.get('guests')) || 2);
  const [sort, setSort] = useState('rating');

  const hotels = useMemo(() => data || [], [data]);
  const cities = useMemo(() => [...new Set(hotels.map((hotel) => hotel.city))].sort(), [hotels]);
  const datesValid = checkIn >= today && checkOut > checkIn;

  const visible = useMemo(() => {
    const list = hotels.filter(
      (hotel) =>
        (!city || hotel.city.toLowerCase() === city.toLowerCase()) &&
        (hotel.rooms || []).some((room) => Number(room.capacity) >= guests),
    );
    return [...list].sort((a, b) =>
      sort === 'price' ? a.startingPrice - b.startingPrice : Number(b.rating || 0) - Number(a.rating || 0),
    );
  }, [hotels, city, guests, sort]);

  const carryOver = datesValid ? new URLSearchParams({ checkIn, checkOut, guests: String(guests) }).toString() : '';

  function onCheckIn(value) {
    setCheckIn(value);
    if (value && checkOut <= value) setCheckOut(addDays(value, 1));
  }

  return (
    <>
      <PageHeader title="Find a place to stay" description="Hotels listed by their owners, with prices and room availability checked for your dates.">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            router.replace(`/stays?${new URLSearchParams({ ...(city ? { city } : {}), checkIn, checkOut, guests: String(guests) })}`);
          }}
          className="grid gap-4 rounded-3xl bg-white p-4 text-[#020522] shadow-[0_24px_60px_-28px_rgba(1,36,56,0.7)] sm:p-6 md:grid-cols-2 lg:grid-cols-[1.2fr_1fr_1fr_8rem_auto] lg:items-start"
        >
          <Field label="City">
            <Select value={city} onChange={(event) => setCity(event.target.value)}>
              <option value="">All cities</option>
              {cities.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Check-in">
            <Input type="date" min={today} value={checkIn} onChange={(event) => onCheckIn(event.target.value)} />
          </Field>
          <Field label="Check-out" error={checkOut <= checkIn ? 'Must be after check-in' : undefined}>
            <Input type="date" min={addDays(checkIn || today, 1)} value={checkOut} onChange={(event) => setCheckOut(event.target.value)} />
          </Field>
          <Field label="Guests">
            <Select value={guests} onChange={(event) => setGuests(Number(event.target.value))}>
              {[1, 2, 3, 4, 5, 6, 8, 10].map((count) => (
                <option key={count} value={count}>
                  {count}
                </option>
              ))}
            </Select>
          </Field>
          <Button type="submit" variant="accent" className="h-12 lg:mt-6.5">
            <Search /> Update
          </Button>
        </form>
      </PageHeader>

      <Container className="py-10">
        {loading ? <LoadingState rows={3} /> : null}
        {error ? <ErrorState message={errorMessage(error)} onRetry={reload} /> : null}

        {!loading && !error ? (
          <>
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-extrabold text-[#12326B]">
                {pluralize(visible.length, 'stay')}
                {city ? ` in ${city}` : ''}
              </h2>
              <label className="flex items-center gap-2 text-sm font-bold text-[#12326B]">
                Sort by
                <Select value={sort} onChange={(event) => setSort(event.target.value)} className="h-10 w-44">
                  <option value="rating">Guest rating</option>
                  <option value="price">Lowest price</option>
                </Select>
              </label>
            </div>
            {visible.length === 0 ? (
              <EmptyState
                icon={BedDouble}
                title={hotels.length === 0 ? 'No hotels listed yet' : 'No stays match these filters'}
                description={hotels.length === 0 ? 'Hotels appear here as soon as they are added in the admin area.' : 'Try another city or fewer guests.'}
              />
            ) : (
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {visible.map((hotel) => (
                  <HotelCard key={hotel.id} hotel={hotel} search={carryOver} />
                ))}
              </div>
            )}
          </>
        ) : null}
      </Container>
    </>
  );
}

export default function StaysPage() {
  return (
    <Suspense fallback={<Container className="py-10"><LoadingState /></Container>}>
      <StaysContent />
    </Suspense>
  );
}

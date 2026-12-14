'use client';

import { BedDouble, BellRing, CalendarCheck, ChevronRight, ConciergeBell, KeyRound, Search, ShieldCheck, Wallet } from 'lucide-react';
import Image from 'next/image';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useMemo, useRef, useState } from 'react';

import { Container } from '@/components/common/Container';
import { FeatureStrip } from '@/components/common/FeatureStrip';
import { Field, Input, Select } from '@/components/common/form';
import { HowItWorks } from '@/components/common/HowItWorks';
import { SectionHeading } from '@/components/common/SectionHeading';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { HotelCard } from '@/features/stays/components/HotelCard';
import { staysService } from '@/features/stays/services/stays';
import { useRequest } from '@/hooks/useRequest';
import { addDays, pluralize, todayInNepal } from '@/lib/format';
import { errorMessage } from '@/services/api';

const FEATURES = [
  { icon: CalendarCheck, title: 'Live availability', text: 'Rooms checked for your exact dates' },
  { icon: Wallet, title: 'Pay at the hotel', text: 'Reserve now, pay in cash on arrival' },
  { icon: BellRing, title: 'Instant reference', text: 'Your reservation number right away' },
  { icon: ShieldCheck, title: 'Prices re-checked', text: 'The server confirms every rate' },
];

const STEPS = [
  { icon: Search, title: 'Search stays', text: 'Choose a city, your dates and the number of guests.' },
  { icon: BedDouble, title: 'Compare rooms', text: 'See the rooms free for your dates and their nightly rates.' },
  { icon: ConciergeBell, title: 'Reserve', text: 'Enter the guest details and get a reservation number.' },
  { icon: KeyRound, title: 'Check in', text: 'Show your reference at the hotel and pay on arrival.' },
];

const segment = 'rounded-2xl px-4 py-2 transition focus-within:bg-[#E8F4FD] hover:bg-[#F7F9FB] lg:rounded-full';
const bare = 'h-8 border-0 bg-transparent px-0 shadow-none focus:ring-0 disabled:bg-transparent';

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
  const resultsRef = useRef(null);

  const hotels = useMemo(() => data || [], [data]);
  const cities = useMemo(() => [...new Set(hotels.map((hotel) => hotel.city))].sort(), [hotels]);
  const datesValid = checkIn >= today && checkOut > checkIn;

  const visible = useMemo(() => {
    const list = hotels.filter(
      (hotel) =>
        (!city || hotel.city.toLowerCase() === city.toLowerCase()) &&
        (hotel.rooms || []).some((room) => Number(room.capacity) * Math.max(1, Number(room.totalRooms) || 1) >= guests),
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

  function showCity(name) {
    setCity(name);
    router.replace(`/stays?${new URLSearchParams({ ...(name ? { city: name } : {}), checkIn, checkOut, guests: String(guests) })}`, { scroll: false });
    requestAnimationFrame(() => resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }

  const listTitle = `${sort === 'price' ? 'Best-Value Stays' : 'Top-Rated Stays'}${city ? ` in ${city}` : ''}`;

  return (
    <>
      <section className="relative isolate overflow-hidden bg-[#012438] text-white">
        <Image src="/images/stays/hero.png" alt="" fill priority sizes="100vw" className="-z-20 object-cover object-[50%_60%]" />
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,rgba(1,36,56,0.55)_0%,rgba(1,36,56,0.55)_60%,rgba(1,36,56,0.75)_100%)]" />
        <Container className="flex flex-col items-center pb-36 pt-14 text-center sm:pt-20 lg:pb-40 lg:pt-24">
          <h1 className="max-w-3xl text-balance text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-5xl lg:text-6xl">Find Your Favourite Place to Stay</h1>
          <p className="mt-5 max-w-xl text-base leading-relaxed text-[#C3DCEB] sm:text-lg">
            Hotels listed by their owners, with prices and room availability checked for your dates.
          </p>
        </Container>
      </section>

      <Container className="relative z-10 -mt-24">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (!datesValid) return;
            router.replace(`/stays?${new URLSearchParams({ ...(city ? { city } : {}), checkIn, checkOut, guests: String(guests) })}`, { scroll: false });
            resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }}
          noValidate
          aria-label="Search stays"
          className="grid gap-1 rounded-3xl bg-white p-2 text-[#17202A] shadow-[0_30px_70px_-34px_rgba(1,36,56,0.75)] ring-1 ring-[#E2E8F0]/60 sm:grid-cols-2 lg:grid-cols-[1.3fr_1fr_1fr_0.8fr_auto] lg:items-center lg:rounded-full lg:p-2.5 lg:pl-4"
        >
          <Field label="Where are you going?" className={segment}>
            <Select value={city} onChange={(event) => setCity(event.target.value)} disabled={loading || Boolean(error)} className={`${bare} bg-[position:right_0.25rem_center] pr-8`}>
              <option value="">All cities</option>
              {cities.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Check-in" className={segment} error={checkIn < today ? 'Must be today or later' : undefined}>
            <Input type="date" min={today} value={checkIn} onChange={(event) => onCheckIn(event.target.value)} className={bare} />
          </Field>
          <Field label="Check-out" className={segment} error={checkOut <= checkIn ? 'Must be after check-in' : undefined}>
            <Input type="date" min={addDays(checkIn || today, 1)} value={checkOut} onChange={(event) => setCheckOut(event.target.value)} className={bare} />
          </Field>
          <Field label="Guests" className={segment}>
            <Select value={guests} onChange={(event) => setGuests(Number(event.target.value))} className={`${bare} bg-[position:right_0.25rem_center] pr-8`}>
              {[1, 2, 3, 4, 5, 6, 8, 10].map((count) => (
                <option key={count} value={count}>
                  {pluralize(count, 'guest')}
                </option>
              ))}
            </Select>
          </Field>
          <Button type="submit" variant="accent" className="m-1 h-12 sm:col-span-2 lg:col-span-1 lg:size-13 lg:rounded-full lg:px-0" disabled={!datesValid}>
            <Search />
            <span className="lg:sr-only">Search stays</span>
          </Button>
        </form>
        <FeatureStrip items={FEATURES} className="mt-6" />
      </Container>

      <Container as="section" aria-labelledby="stays-results-title" className="scroll-mt-20 pt-14 sm:pt-16" ref={resultsRef}>
        {loading ? <LoadingState rows={3} /> : null}
        {error ? <ErrorState message={errorMessage(error)} onRetry={reload} /> : null}

        {!loading && !error ? (
          <>
            <SectionHeading
              title={<span id="stays-results-title">{listTitle}</span>}
              description={`${pluralize(visible.length, 'stay')} for ${pluralize(guests, 'guest')}`}
              action={
                <label className="flex items-center gap-2 text-sm font-bold text-[#012438]">
                  Sort by
                  <Select value={sort} onChange={(event) => setSort(event.target.value)} className="h-10 w-44">
                    <option value="rating">Guest rating</option>
                    <option value="price">Lowest price</option>
                  </Select>
                </label>
              }
            />
            {visible.length === 0 ? (
              <EmptyState
                className="mt-8"
                icon={BedDouble}
                title={hotels.length === 0 ? 'No hotels listed yet' : 'No stays match these filters'}
                description={hotels.length === 0 ? 'Hotels appear here as soon as they are added in the admin area.' : 'Try another city or fewer guests.'}
              />
            ) : (
              <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {visible.map((hotel) => (
                  <HotelCard key={hotel.id} hotel={hotel} search={carryOver} />
                ))}
              </div>
            )}
          </>
        ) : null}
      </Container>

      {cities.length ? (
        <Container as="section" aria-labelledby="stays-cities-title" className="pt-16 sm:pt-20">
          <SectionHeading title={<span id="stays-cities-title">Explore Stays by City</span>} align="center" />
          <div className="mt-10 grid items-center gap-8 lg:grid-cols-[1.1fr_1fr_0.9fr] lg:gap-10">
            <div className="relative aspect-[16/10] overflow-hidden rounded-[2rem] shadow-[0_30px_60px_-36px_rgba(1,36,56,0.7)] lg:aspect-[4/3]">
              <Image src="/images/stays/escape.png" alt="A guest relaxing beside an infinity pool facing the sea" fill sizes="(min-width: 1024px) 420px, 100vw" className="object-cover" />
            </div>
            <div>
              <h3 className="text-3xl font-extrabold leading-tight tracking-tight text-[#012438] sm:text-4xl">More Than a Stay.</h3>
              <p className="mt-4 leading-relaxed text-[#17202A]/70">
                Tripzo lists hotels in {pluralize(cities.length, 'city', 'cities')}. Choose one to see its stays and the rooms free for your dates.
              </p>
              <Button variant="default" className="mt-6" onClick={() => showCity('')}>
                Browse all stays
              </Button>
            </div>
            <ul className="space-y-3">
              {cities.slice(0, 4).map((name) => {
                const count = hotels.filter((hotel) => hotel.city === name).length;
                return (
                  <li key={name}>
                    <button
                      type="button"
                      onClick={() => showCity(name)}
                      className="flex w-full items-center gap-3 rounded-2xl bg-white p-3 text-left ring-1 ring-[#E2E8F0] transition hover:ring-[#0193E8]"
                    >
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#E8F4FD] text-[#0193E8]">
                        <BedDouble className="size-5" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-extrabold text-[#012438]">{name}</span>
                        <span className="block text-xs text-[#17202A]/60">{pluralize(count, 'stay')}</span>
                      </span>
                      <ChevronRight className="size-4 text-[#012438]/50" aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </Container>
      ) : null}

      <Container>
        <HowItWorks title="How It Works" description="From search to check-in in four steps." steps={STEPS} />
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

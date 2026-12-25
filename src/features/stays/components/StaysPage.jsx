'use client';

import {
  BedDouble,
  BellRing,
  CalendarCheck,
  ChevronRight,
  Search,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import Image from 'next/image';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useMemo, useRef, useState } from 'react';

import { Container } from '@/components/common/Container';
import { HeroPanel, PageHero } from '@/components/common/PageHero';
import { PhotoCredit } from '@/components/common/PhotoCredit';
import { Field, Input, Select } from '@/components/common/form';
import { WhyTripzo } from '@/components/common/WhyTripzo';
import { SectionHeading } from '@/components/common/SectionHeading';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { PageBanner } from '@/features/content/components/PageBanner';
import { HotelCard } from '@/features/stays/components/HotelCard';
import { staysService } from '@/features/stays/services/stays';
import { useRequest } from '@/hooks/useRequest';
import { addDays, pluralize, todayInNepal } from '@/lib/format';
import { PHOTOS } from '@/lib/photo-credits';
import { errorMessage } from '@/services/api';

const FEATURES = [
  {
    icon: CalendarCheck,
    title: 'Live availability',
    text: 'Rooms checked for your exact dates',
  },
  {
    icon: Wallet,
    title: 'Pay at the hotel',
    text: 'Reserve now, pay in cash on arrival',
  },
  {
    icon: BellRing,
    title: 'Instant reference',
    text: 'Your reservation number right away',
  },
  {
    icon: ShieldCheck,
    title: 'Prices re-checked',
    text: 'The server confirms every rate',
  },
];

function StaysContent() {
  const params = useSearchParams();
  const router = useRouter();
  const today = todayInNepal();
  const [city, setCity] = useState(params.get('city') || '');
  const [checkIn, setCheckIn] = useState(params.get('checkIn') || today);
  const [checkOut, setCheckOut] = useState(params.get('checkOut') || addDays(today, 1));
  const [guests, setGuests] = useState(Number(params.get('guests')) || 2);
  const [sort, setSort] = useState('rating');
  const resultsRef = useRef(null);
  const searchQuery = {
    city: city || undefined,
    checkIn,
    checkOut,
    guests,
  };
  const { data, error, loading, reload } = useRequest(
    () => staysService.hotels(searchQuery),
    [city, checkIn, checkOut, guests],
  );

  const hotels = useMemo(() => data || [], [data]);
  const cities = useMemo(
    () => [...new Set(hotels.map((hotel) => hotel.city))].sort(),
    [hotels],
  );
  const datesValid = checkIn >= today && checkOut > checkIn;

  const visible = useMemo(() => {
    const list = hotels.filter(
      (hotel) =>
        (!city || hotel.city.toLowerCase() === city.toLowerCase()) && hotel.available,
    );
    return [...list].sort((a, b) =>
      sort === 'price'
        ? a.startingPrice - b.startingPrice
        : Number(b.rating || 0) - Number(a.rating || 0),
    );
  }, [hotels, city, sort]);

  const carryOver = datesValid
    ? new URLSearchParams({ checkIn, checkOut, guests: String(guests) }).toString()
    : '';

  function onCheckIn(value) {
    setCheckIn(value);
    if (value && checkOut <= value) setCheckOut(addDays(value, 1));
  }

  function showCity(name) {
    setCity(name);
    router.replace(
      `/stays?${new URLSearchParams({ ...(name ? { city: name } : {}), checkIn, checkOut, guests: String(guests) })}`,
      { scroll: false },
    );
    requestAnimationFrame(() =>
      resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
    );
  }

  const listTitle = `${sort === 'price' ? 'Best-Value Stays' : 'Top-Rated Stays'}${city ? ` in ${city}` : ''}`;

  return (
    <>
      <PageHero
        photo={PHOTOS.staysHero}
        eyebrow="Hotels & lodges"
        title="Find Your Favourite Place to Stay"
        description="Hotels listed by their owners, with prices and room availability checked for your dates."
      >
        <HeroPanel features={FEATURES}>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (!datesValid) return;
              router.replace(
                `/stays?${new URLSearchParams({ ...(city ? { city } : {}), checkIn, checkOut, guests: String(guests) })}`,
                { scroll: false },
              );
              resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
            noValidate
            aria-label="Search stays"
          >
            <div className="search-row grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr_auto]">
              <Field label="Where are you going?" className="col-span-2 sm:col-span-1">
                <Select
                  value={city}
                  onChange={(event) => setCity(event.target.value)}
                  disabled={loading || Boolean(error)}>
                  <option value="">All cities</option>
                  {cities.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field
                label="Check-in"
             
                error={checkIn < today ? 'Must be today or later' : undefined}>
                <Input
                  type="date"
                  min={today}
                  value={checkIn}
                  onChange={(event) => onCheckIn(event.target.value)}
                />
              </Field>
              <Field
                label="Check-out"
             
                error={checkOut <= checkIn ? 'Must be after check-in' : undefined}>
                <Input
                  type="date"
                  min={addDays(checkIn || today, 1)}
                  value={checkOut}
                  onChange={(event) => setCheckOut(event.target.value)}
                />
              </Field>
              <Field label="Guests" className="col-span-2 sm:col-span-1">
                <Select
                  value={guests}
                  onChange={(event) => setGuests(Number(event.target.value))}>
                  {[1, 2, 3, 4, 5, 6, 8, 10].map((count) => (
                    <option key={count} value={count}>
                      {pluralize(count, 'guest')}
                    </option>
                  ))}
                </Select>
              </Field>
              <div className="search-cell col-span-2 flex p-2.5 lg:col-span-1">
                <Button type="submit" variant="accent" size="lg" className="w-full" disabled={!datesValid}>
                  <Search /> Search stays
                </Button>
            </div>
            </div>
          </form>
        </HeroPanel>
      </PageHero>

      <PageBanner pageKey="hotels" />

      <Container
        as="section"
        aria-labelledby="stays-results-title"
        className="scroll-mt-14 pt-12 sm:pt-14"
        ref={resultsRef}>
        {loading ? <LoadingState rows={3} /> : null}
        {error ? <ErrorState message={errorMessage(error)} onRetry={reload} /> : null}

        {!loading && !error ? (
          <>
            <SectionHeading
              title={<span id="stays-results-title">{listTitle}</span>}
              description={`${pluralize(visible.length, 'stay')} for ${pluralize(guests, 'guest')}`}
              action={
                <label className="flex items-center gap-2 text-sm font-bold text-navy">
                  Sort by
                  <Select
                    value={sort}
                    onChange={(event) => setSort(event.target.value)}
                    className="h-10 w-44">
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
                title={
                  hotels.length === 0
                    ? 'No hotels listed yet'
                    : 'No stays match these filters'
                }
                description={
                  hotels.length === 0
                    ? 'Hotels appear here as soon as they are added in the admin area.'
                    : 'Try another city or fewer guests.'
                }
              />
            ) : (
              <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {visible.map((hotel) => (
                  <HotelCard key={hotel.id} hotel={hotel} search={carryOver} />
                ))}
              </div>
            )}
          </>
        ) : null}
      </Container>

      {cities.length ? (
        <Container
          as="section"
          aria-labelledby="stays-cities-title"
          className="pt-12 sm:pt-14">
          <div className="grid items-center gap-6 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-line sm:p-6 lg:grid-cols-[1.2fr_1fr_0.9fr] lg:gap-10">
            <div className="relative aspect-[16/10] overflow-hidden rounded-xl">
              <Image
                src={PHOTOS.staysEscape.src}
                alt={PHOTOS.staysEscape.alt}
                fill
                sizes="(min-width: 1024px) 520px, 100vw"
                className="object-cover"
              />
              <PhotoCredit
                credit={PHOTOS.staysEscape.credit}
                sourceUrl={PHOTOS.staysEscape.sourceUrl}
                className="absolute bottom-0 right-0 rounded-tl-lg bg-navy px-2.5 py-1.5 text-white"
              />
            </div>
            <div>
              <h2 id="stays-cities-title" className="text-3xl font-bold leading-tight tracking-tight text-navy sm:text-4xl">
                More Than a Stay.
              </h2>
              <p className="mt-4 leading-relaxed text-ink/70">
                Tripzo lists hotels in {pluralize(cities.length, 'city', 'cities')}.
                Choose one to see its stays and the rooms free for your dates.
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
                      className="flex w-full items-center gap-3 rounded-2xl bg-white p-3 text-left ring-1 ring-line transition hover:ring-leaf">
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-mist text-leaf">
                        <BedDouble className="size-5" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-bold text-navy">
                          {name}
                        </span>
                        <span className="block text-xs text-ink/60">
                          {pluralize(count, 'stay')}
                        </span>
                      </span>
                      <ChevronRight
                        className="size-4 text-navy/50"
                        aria-hidden="true"
                      />
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </Container>
      ) : null}

      <WhyTripzo />
    </>
  );
}

export default function StaysPage() {
  return (
    <Suspense
      fallback={
        <Container className="py-10">
          <LoadingState />
        </Container>
      }>
      <StaysContent />
    </Suspense>
  );
}

'use client';

import { Banknote, Car, CarFront, Clock, MapPin, Route as RouteIcon, Search, UserCheck, Users } from 'lucide-react';
import Image from 'next/image';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useMemo, useRef, useState } from 'react';

import { Container } from '@/components/common/Container';
import { FeatureStrip } from '@/components/common/FeatureStrip';
import { Field, Select } from '@/components/common/form';
import { HowItWorks } from '@/components/common/HowItWorks';
import { SectionHeading } from '@/components/common/SectionHeading';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { useCustomer } from '@/features/account/components/CustomerProvider';
import { Testimonials } from '@/features/content/components/Testimonials';
import { TaxiBookingForm } from '@/features/taxi/components/TaxiBookingForm';
import { taxiService } from '@/features/taxi/services/taxi';
import { useRequest } from '@/hooks/useRequest';
import { formatMoney } from '@/lib/format';
import { cn } from '@/lib/utils';
import { errorMessage } from '@/services/api';

const FEATURES = [
  { icon: Banknote, title: 'Fixed fares', text: 'The price is set before you book' },
  { icon: RouteIcon, title: 'Set routes', text: 'Airport transfers on listed routes' },
  { icon: UserCheck, title: 'Driver details', text: 'Shown once a driver is assigned' },
  { icon: Car, title: 'Pay in cash', text: 'Pay the driver at the end of the ride' },
];

const STEPS = [
  { icon: MapPin, title: 'Choose a route', text: 'Pick where you start and where you are going.' },
  { icon: Clock, title: 'Set a pickup time', text: 'Choose the date, time and number of passengers.' },
  { icon: CarFront, title: 'Ride and pay', text: 'Meet your driver and pay the fixed fare in cash.' },
];

function FareFinder({ routes, disabled, onFound }) {
  const pickups = useMemo(() => [...new Set(routes.map((route) => route.pickupLocation))].sort(), [routes]);
  const [pickup, setPickup] = useState('');
  const [destination, setDestination] = useState('');
  const [error, setError] = useState('');
  const destinations = routes.filter((route) => route.pickupLocation === pickup).map((route) => route.destination);

  function submit(event) {
    event.preventDefault();
    if (!pickup || !destination) return setError('Choose a pickup and a drop-off.');
    const route = routes.find((item) => item.pickupLocation === pickup && item.destination === destination);
    if (!route) return setError('There is no route between these places.');
    onFound(route.slug);
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      aria-label="Find a fare"
      className="grid gap-3 rounded-3xl bg-white p-4 shadow-[0_30px_70px_-34px_rgba(1,36,56,0.6)] ring-1 ring-[#E2E8F0]/60 sm:grid-cols-2 sm:p-5 lg:grid-cols-[1fr_1fr_auto] lg:items-start"
    >
      <Field label="Pickup location">
        <Select
          value={pickup}
          disabled={disabled}
          onChange={(event) => {
            setPickup(event.target.value);
            setDestination('');
            setError('');
          }}
        >
          <option value="">Select pickup</option>
          {pickups.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Drop-off location">
        <Select
          value={destination}
          disabled={disabled || !pickup}
          onChange={(event) => {
            setDestination(event.target.value);
            setError('');
          }}
        >
          <option value="">Select drop-off</option>
          {destinations.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </Select>
      </Field>
      <Button type="submit" variant="accent" className="h-12 sm:col-span-2 lg:col-span-1 lg:mt-6.5" disabled={disabled}>
        <Search /> Get fare
      </Button>
      {error ? (
        <p role="alert" className="text-sm font-semibold text-red-600 sm:col-span-2 lg:col-span-3">
          {error}
        </p>
      ) : null}
    </form>
  );
}

const LARGE_VEHICLE = /suv|van|jeep|xl|hiace|bus/i;

/** Larger vehicle types get the SUV photo; everything else the sedan. */
function vehicleImage(vehicleType) {
  return LARGE_VEHICLE.test(String(vehicleType || '')) ? '/images/taxi/vehicle-suv.png' : '/images/taxi/vehicle-sedan.png';
}

function HeroArt() {
  return (
    <div className="relative mx-auto aspect-[118/77] w-full max-w-xl overflow-hidden rounded-[2rem] bg-[#FBF5EE]">
      <Image src="/images/taxi/hero.png" alt="A taxi and a rider on a city street" fill priority sizes="(min-width: 1024px) 560px, 100vw" className="object-cover" />
    </div>
  );
}

function RouteCard({ route, active, onSelect }) {
  return (
    <article
      className={cn(
        'flex h-full flex-col overflow-hidden rounded-3xl bg-white shadow-[0_20px_50px_-36px_rgba(1,36,56,0.6)] ring-1 transition',
        active ? 'ring-2 ring-tz-accent' : 'ring-[#E2E8F0] hover:ring-[#0193E8]',
      )}
    >
      <div className="relative h-36 bg-white">
        <Image src={vehicleImage(route.vehicleType)} alt="" fill sizes="(min-width: 1024px) 340px, (min-width: 640px) 50vw, 100vw" className="object-contain p-3" />
      </div>
      <div className="flex flex-1 flex-col p-5">
        <h3 className="font-extrabold leading-snug text-[#012438]">
          {route.pickupLocation} → {route.destination}
        </h3>
        {route.description ? <p className="mt-1 text-sm text-[#17202A]/65">{route.description}</p> : null}
        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm font-semibold text-[#17202A]/65">
          <li className="inline-flex items-center gap-1.5"><Car className="size-4 text-[#0193E8]" aria-hidden="true" />{route.vehicleType}</li>
          <li className="inline-flex items-center gap-1.5"><Users className="size-4 text-[#0193E8]" aria-hidden="true" />Up to {route.maxPassengers}</li>
          <li className="inline-flex items-center gap-1.5"><Clock className="size-4 text-[#0193E8]" aria-hidden="true" />~{route.estimatedMinutes} min</li>
          {route.estimatedDistanceKm ? (
            <li className="inline-flex items-center gap-1.5"><RouteIcon className="size-4 text-[#0193E8]" aria-hidden="true" />{route.estimatedDistanceKm} km</li>
          ) : null}
        </ul>
        <div className="mt-auto flex items-end justify-between gap-3 pt-5">
          <p className="text-sm text-[#17202A]/60">
            Fixed fare
            <span className="block text-xl font-extrabold text-[#012438]">{formatMoney(route.fare, route.currency)}</span>
          </p>
          <Button variant={active ? 'default' : 'accent'} size="sm" className="h-10 px-5" aria-pressed={active} onClick={() => onSelect(route.slug)}>
            {active ? 'Selected' : 'Book'}
          </Button>
        </div>
      </div>
    </article>
  );
}

function TaxiContent() {
  const router = useRouter();
  const params = useSearchParams();
  const { customer } = useCustomer();
  const { data, error, loading, reload } = useRequest(() => taxiService.routes(), []);
  const [selectedSlug, setSelectedSlug] = useState(params.get('route') || '');
  const formRef = useRef(null);

  const routes = data || [];
  const selected = routes.find((route) => route.slug === selectedSlug) || null;

  function selectRoute(slug) {
    setSelectedSlug(slug);
    router.replace(`/taxi?route=${encodeURIComponent(slug)}`, { scroll: false });
    requestAnimationFrame(() => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }

  return (
    <>
      <section className="relative overflow-hidden bg-[linear-gradient(180deg,#EAF4FC_0%,#F7F9FB_100%)]">
        <Container className="grid items-center gap-10 pb-14 pt-10 sm:pt-14 lg:grid-cols-[1.15fr_1fr] lg:pb-16 lg:pt-16">
          <div>
            <h1 className="text-4xl font-extrabold leading-[1.05] tracking-tight text-[#012438] sm:text-5xl lg:text-6xl">
              Airport Taxi Rides at <span className="text-tz-accent-strong">Fixed Fares</span>
            </h1>
            <p className="mt-5 max-w-lg text-base leading-relaxed text-[#17202A]/70 sm:text-lg">
              Pick a route, choose a pickup time and the car is booked. You see the fare before you book and pay the driver in cash.
            </p>
            <div className="mt-8">
              {error ? <ErrorState message={errorMessage(error)} onRetry={reload} /> : <FareFinder routes={routes} disabled={loading || routes.length === 0} onFound={selectRoute} />}
            </div>
          </div>
          <HeroArt />
        </Container>
      </section>

      <Container>
        <FeatureStrip items={FEATURES} />
      </Container>

      <Container as="section" aria-labelledby="taxi-routes-title" className="pt-16 sm:pt-20">
        <SectionHeading title={<span id="taxi-routes-title">Choose Your Ride</span>} description="Every route has a fixed fare, vehicle and seat count." align="center" />
        <div className="mt-8">
          {loading ? <LoadingState rows={2} /> : null}
          {!loading && !error && routes.length === 0 ? (
            <EmptyState icon={Car} title="No taxi routes yet" description="Routes appear here once they are added in the admin area." />
          ) : null}
          {routes.length ? (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {routes.map((route) => (
                <RouteCard key={route.id} route={route} active={route.slug === selected?.slug} onSelect={selectRoute} />
              ))}
            </div>
          ) : null}
        </div>
      </Container>

      {routes.length ? (
        <Container as="section" ref={formRef} aria-labelledby="taxi-booking-title" className="scroll-mt-20 pt-16 sm:pt-20">
          <div className="grid gap-6 rounded-[2rem] bg-white p-5 shadow-[0_30px_70px_-40px_rgba(1,36,56,0.6)] ring-1 ring-[#E2E8F0] sm:p-8 lg:grid-cols-[0.8fr_1.2fr] lg:gap-10">
            <div>
              <h2 id="taxi-booking-title" className="text-2xl font-extrabold tracking-tight text-[#012438]">
                Pickup details
              </h2>
              {selected ? (
                <div className="mt-4 rounded-2xl bg-[#E8F4FD] p-4">
                  <p className="font-extrabold text-[#012438]">
                    {selected.pickupLocation} → {selected.destination}
                  </p>
                  <p className="mt-1 text-sm text-[#17202A]/65">
                    {selected.vehicleType} · up to {selected.maxPassengers} passengers · ~{selected.estimatedMinutes} min
                  </p>
                  <p className="mt-3 text-2xl font-extrabold text-[#012438]">{formatMoney(selected.fare, selected.currency)}</p>
                </div>
              ) : (
                <p className="mt-3 text-sm leading-relaxed text-[#17202A]/65">Choose a ride above, or find a fare at the top of the page.</p>
              )}
            </div>
            <div>
              {selected ? (
                <TaxiBookingForm
                  key={selected.id}
                  route={selected}
                  customer={customer}
                  onBooked={(reference) => router.push(`/taxi/booking/${reference}`)}
                />
              ) : (
                <p className="flex h-full min-h-32 items-center justify-center rounded-2xl border border-dashed border-[#E2E8F0] p-6 text-center text-sm font-semibold text-[#17202A]/60">
                  Select a route to enter your pickup details.
                </p>
              )}
            </div>
          </div>
        </Container>
      ) : null}

      <Container>
        <HowItWorks title="How It Works" description="Three steps from route to ride." steps={STEPS} />
      </Container>

      <Container className="-mt-4 pb-4">
        <Testimonials service="taxi" variant="quote" title="Why Ride With Us" description="What riders say about Tripzo airport taxis." />
      </Container>
    </>
  );
}

export default function TaxiPage() {
  return (
    <Suspense fallback={<Container className="py-10"><LoadingState /></Container>}>
      <TaxiContent />
    </Suspense>
  );
}

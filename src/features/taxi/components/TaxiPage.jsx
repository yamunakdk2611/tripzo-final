'use client';

import { Banknote, Car, Clock, Route as RouteIcon, Search, UserCheck, Users } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useMemo, useRef, useState } from 'react';

import { Container } from '@/components/common/Container';
import { HeroPanel, PageHero } from '@/components/common/PageHero';
import { Field, Select } from '@/components/common/form';
import { WhyTripzo } from '@/components/common/WhyTripzo';
import { SectionHeading } from '@/components/common/SectionHeading';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { AuthPanel } from '@/features/account/components/AuthForms';
import { useCustomer } from '@/features/account/components/CustomerProvider';
import { PageBanner } from '@/features/content/components/PageBanner';
import { TaxiBookingForm } from '@/features/taxi/components/TaxiBookingForm';
import { OnDemandTaxiForm } from '@/features/taxi/components/OnDemandTaxiForm';
import { taxiService } from '@/features/taxi/services/taxi';
import { useRequest } from '@/hooks/useRequest';
import { formatMoney } from '@/lib/format';
import { PHOTOS } from '@/lib/photo-credits';
import { cn } from '@/lib/utils';
import { errorMessage } from '@/services/api';

const FEATURES = [
  { icon: Banknote, title: 'Fixed fares', text: 'The price is set before you book' },
  { icon: RouteIcon, title: 'Set routes', text: 'Airport transfers on listed routes' },
  { icon: UserCheck, title: 'Driver details', text: 'Shown once a driver is assigned' },
  { icon: Car, title: 'Flexible payment', text: 'Pay the driver in cash or pay online' },
];

const locationKey = (value) => String(value || '').trim().replace(/\s+/g, ' ').toLowerCase();

function FareFinder({ routes, disabled, onFound }) {
  const pickups = useMemo(
    () => {
      const unique = new Map();
      routes.forEach((route) => {
        const label = String(route.pickupLocation || '').trim().replace(/\s+/g, ' ');
        if (label && !unique.has(locationKey(label))) unique.set(locationKey(label), label);
      });
      return [...unique.values()].sort((a, b) => a.localeCompare(b));
    },
    [routes],
  );
  const [pickup, setPickup] = useState('');
  const [destination, setDestination] = useState('');
  const [error, setError] = useState('');
  const destinations = [...new Map(routes
    .filter((route) => locationKey(route.pickupLocation) === locationKey(pickup))
    .map((route) => String(route.destination || '').trim().replace(/\s+/g, ' '))
    .filter(Boolean)
    .map((name) => [locationKey(name), name])).values()].sort((a, b) => a.localeCompare(b));

  function submit(event) {
    event.preventDefault();
    if (!pickup || !destination) return setError('Choose a pickup and a drop-off.');
    const route = routes.find(
      (item) => locationKey(item.pickupLocation) === locationKey(pickup) && locationKey(item.destination) === locationKey(destination),
    );
    if (!route) return setError('There is no route between these places.');
    onFound(route.slug);
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      aria-label="Find a fare"
    >
      <div className="search-row sm:grid-cols-2 lg:grid-cols-[1fr_1fr_auto]">
        <Field label="Pickup location">
          <Select
            value={pickup}
            disabled={disabled}
            onChange={(event) => {
              setPickup(event.target.value);
              setDestination('');
              setError('');
            }}>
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
            }}>
            <option value="">Select drop-off</option>
            {destinations.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </Select>
        </Field>
        <div className="search-cell flex p-2.5 sm:col-span-2 lg:col-span-1">
          <Button type="submit" variant="accent" size="lg" className="w-full" disabled={disabled}>
            <Search /> Get fare
          </Button>
        </div>
      </div>
      {error ? (
        <p
          role="alert"
          className="mt-3 text-sm font-semibold">
          {error}
        </p>
      ) : null}
    </form>
  );
}

function RouteCard({ route, active, onSelect }) {
  return (
    <article
      className={cn(
        'flex h-full flex-col overflow-hidden rounded-2xl bg-white shadow-sm ring-1 transition',
        active ? 'ring-2 ring-leaf' : 'ring-line hover:ring-leaf',
      )}>
      <div className="flex flex-1 flex-col p-5">
        <h3 className="text-xl font-bold leading-snug text-navy">
          {route.pickupLocation} → {route.destination}
        </h3>
        {route.description ? (
          <p className="mt-1 text-sm text-ink/65">{route.description}</p>
        ) : null}
        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm font-semibold text-ink/65">
          <li className="inline-flex items-center gap-1.5">
            <Car className="size-4 text-leaf" aria-hidden="true" />
            {route.vehicleType}
          </li>
          <li className="inline-flex items-center gap-1.5">
            <Users className="size-4 text-leaf" aria-hidden="true" />
            Up to {route.maxPassengers}
          </li>
          <li className="inline-flex items-center gap-1.5">
            <Clock className="size-4 text-leaf" aria-hidden="true" />~
            {route.estimatedMinutes} min
          </li>
          {route.estimatedDistanceKm ? (
            <li className="inline-flex items-center gap-1.5">
              <RouteIcon className="size-4 text-leaf" aria-hidden="true" />
              {route.estimatedDistanceKm} km
            </li>
          ) : null}
        </ul>
        <div className="mt-5 flex items-end justify-between gap-3 border-t border-line pt-3">
          <p className="text-sm text-ink/60">
            Fixed fare
            <span className="block text-xl font-bold text-leaf-strong">
              {formatMoney(route.fare, route.currency)}
            </span>
          </p>
          <Button
            variant={active ? 'default' : 'accent'}
            size="sm"
            className="h-10 px-5"
            aria-pressed={active}
            onClick={() => onSelect(route.slug)}>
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
  const [onDemand, setOnDemand] = useState(false);
  const formRef = useRef(null);

  const routes = data || [];
  const selected = routes.find((route) => route.slug === selectedSlug) || null;

  function selectRoute(slug) {
    setSelectedSlug(slug);
    router.replace(`/taxi?route=${encodeURIComponent(slug)}`, { scroll: false });
    requestAnimationFrame(() =>
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
    );
  }

  return (
    <>
      <PageHero
        photo={PHOTOS.taxiHero}
        eyebrow="Airport taxi"
        title="Airport Taxi Rides at Fixed Fares"
        description="Pick a route, choose a pickup time and vehicle, then pay your way: cash to the driver or online."
      >
        <HeroPanel features={FEATURES}>
          {error ? (
            <ErrorState message={errorMessage(error)} onRetry={reload} />
          ) : (
            <FareFinder routes={routes} disabled={loading || routes.length === 0} onFound={selectRoute} />
          )}
        </HeroPanel>
      </PageHero>

      <PageBanner pageKey="airport-taxi" />

      <Container className="pt-8">
        <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-line sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><h2 className="text-2xl font-bold text-navy">Need a different pickup or destination?</h2><p className="mt-1 text-sm text-ink/65">Search Nepal locations, get a routed distance estimate and request an available taxi.</p></div>
            <Button variant={onDemand ? 'default' : 'outline'} onClick={() => setOnDemand((value) => !value)}>{onDemand ? 'Hide location booking' : 'Choose any locations'}</Button>
          </div>
          {onDemand ? <div className="mt-5 max-w-xl">{!customer ? <AuthPanel /> : <OnDemandTaxiForm customer={customer} onBooked={(reference) => router.push(`/taxi/booking/${reference}`)} />}</div> : null}
        </div>
      </Container>

      <Container
        as="section"
        aria-labelledby="taxi-routes-title"
        className="pt-12 sm:pt-14">
        <SectionHeading
          title={<span id="taxi-routes-title">Choose Your Ride</span>}
          description="Every route has a fixed fare, vehicle and seat count."
        />
        <div className="mt-6">
          {loading ? <LoadingState rows={2} /> : null}
          {!loading && !error && routes.length === 0 ? (
            <EmptyState
              icon={Car}
              title="No taxi routes yet"
              description="Routes appear here once they are added in the admin area."
            />
          ) : null}
          {routes.length ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {routes.map((route) => (
                <RouteCard
                  key={route.id}
                  route={route}
                  active={route.slug === selected?.slug}
                  onSelect={selectRoute}
                />
              ))}
            </div>
          ) : null}
        </div>
      </Container>

      {routes.length ? (
        <Container
          as="section"
          ref={formRef}
          aria-labelledby="taxi-booking-title"
          className="scroll-mt-14 pt-12 sm:pt-14">
          <div className="grid gap-6 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-line sm:p-8 lg:grid-cols-[0.8fr_1.2fr] lg:gap-10">
            <div>
              <h2
                id="taxi-booking-title"
                className="text-3xl font-bold tracking-tight text-navy sm:text-4xl">
                Pickup details
              </h2>
              {selected ? (
                <div className="mt-4 rounded-2xl bg-mist p-4">
                  <p className="font-bold text-navy">
                    {selected.pickupLocation} → {selected.destination}
                  </p>
                  <p className="mt-1 text-sm text-ink/65">
                    {selected.vehicleType} · up to {selected.maxPassengers} passengers · ~
                    {selected.estimatedMinutes} min
                  </p>
                  <p className="mt-3 text-2xl font-bold text-navy">
                    {formatMoney(selected.fare, selected.currency)}
                  </p>
                </div>
              ) : (
                <p className="mt-3 text-sm leading-relaxed text-ink/65">
                  Choose a ride above, or find a fare at the top of the page.
                </p>
              )}
            </div>
            <div>
              {selected && !customer ? (
                <>
                  <p className="mb-4 text-center text-sm font-semibold text-ink/70">Sign in to book this ride. It’s kept in your account.</p>
                  <AuthPanel />
                </>
              ) : selected ? (
                <TaxiBookingForm
                  key={selected.id}
                  route={selected}
                  customer={customer}
                  onBooked={(reference) => router.push(`/taxi/booking/${reference}`)}
                />
              ) : (
                <p className="flex h-full min-h-32 items-center justify-center rounded-2xl border border-dashed border-line p-6 text-center text-sm font-semibold text-ink/60">
                  Select a route to enter your pickup details.
                </p>
              )}
            </div>
          </div>
        </Container>
      ) : null}

      <WhyTripzo />

      {/* <Container className="-mt-4 pb-4">
        <Testimonials service="taxi" variant="quote" title="Why Ride With Us" description="What riders say about Tripzo airport taxis." />
      </Container> */}
    </>
  );
}

export default function TaxiPage() {
  return (
    <Suspense
      fallback={
        <Container className="py-10">
          <LoadingState />
        </Container>
      }>
      <TaxiContent />
    </Suspense>
  );
}

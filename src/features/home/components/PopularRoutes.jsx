'use client';

import { ArrowRight, Bus, Plane } from 'lucide-react';
import Link from 'next/link';

import { contentService } from '@/features/content/services/content';
import { HomeSection } from '@/features/home/components/HomeSection';
import { useRequest } from '@/hooks/useRequest';
import { formatDate, formatMoney, pluralize } from '@/lib/format';

function RouteLink({ icon: Icon, href, from, to, detail }) {
  return (
    <li>
      <Link
        href={href}
        className="group flex items-center gap-4 px-3 py-2.5 transition hover:bg-mist sm:px-4"
      >
        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-mist text-leaf group-hover:bg-white">
          <Icon className="size-5" aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1 sm:grid sm:grid-cols-2 sm:items-center sm:gap-4">
          <span className="block truncate text-lg font-bold text-navy">
            {from} <span aria-hidden="true">→</span>
            <span className="sr-only">to</span> {to}
          </span>
          <span className="mt-0.5 block text-sm text-ink/70 sm:mt-0">{detail}</span>
        </span>
        <span className="flex shrink-0 items-center gap-2 text-base font-bold text-navy">
          <span aria-hidden="true" className="hidden sm:inline">
            Search
          </span>
          <ArrowRight className="size-4 text-leaf transition group-hover:translate-x-0.5" aria-hidden="true" />
        </span>
      </Link>
    </li>
  );
}

function RouteGroup({ title, children }) {
  return (
    <div>
      <h3 className="text-lg font-bold text-navy">{title}</h3>
      <ul className="mt-2 divide-y divide-line overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-line">{children}</ul>
    </div>
  );
}

/** Routes that have bookable departures in the database, busiest first. Hidden when there are none. */
export function PopularRoutes() {
  const { data } = useRequest(() => contentService.popularRoutes(), []);
  const flights = data?.flights || [];
  const buses = data?.buses || [];
  if (!flights.length && !buses.length) return null;

  return (
    <HomeSection
      id="routes-title"
      title="Popular routes"
      description="Routes with the most upcoming departures listed on Tripzo."
    >
      <div className="mt-5 space-y-6">
        {flights.length ? (
          <RouteGroup title="Flights">
            {flights.map((route) => (
              <RouteLink
                key={`${route.fromCode}-${route.toCode}`}
                icon={Plane}
                href={`/flights?${new URLSearchParams({ from: route.fromCode, to: route.toCode })}`}
                from={route.fromCity}
                to={route.toCity}
                detail={`${route.fromCode} → ${route.toCode} · ${pluralize(route.schedules, 'scheduled flight')} · ${pluralize(route.airlines, 'airline')}`}
              />
            ))}
          </RouteGroup>
        ) : null}
        {buses.length ? (
          <RouteGroup title="Buses & jeeps">
            {buses.map((route) => (
              <RouteLink
                key={`${route.fromCity}-${route.toCity}`}
                icon={Bus}
                href={`/buses?${new URLSearchParams({ from: route.fromCity, to: route.toCity, date: route.nextDate, passengers: '1' })}`}
                from={route.fromCity}
                to={route.toCity}
                detail={[
                  pluralize(route.departures, 'departure'),
                  `next ${formatDate(route.nextDate)}`,
                  route.fromFare !== null ? `from ${formatMoney(route.fromFare, route.currency)} a seat` : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              />
            ))}
          </RouteGroup>
        ) : null}
      </div>
    </HomeSection>
  );
}

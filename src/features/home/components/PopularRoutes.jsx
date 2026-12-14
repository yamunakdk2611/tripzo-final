'use client';

import { ArrowRight, Bus, Plane } from 'lucide-react';
import Link from 'next/link';

import { contentService } from '@/features/content/services/content';
import { HomeSection } from '@/features/home/components/HomeSection';
import { useRequest } from '@/hooks/useRequest';
import { formatDate, formatMoney, pluralize } from '@/lib/format';

function RouteLink({ href, from, to, detail }) {
  return (
    <li>
      <Link
        href={href}
        className="group flex items-center gap-3 rounded-2xl bg-white px-4 py-3.5 ring-1 ring-[#E2E8F0] transition hover:ring-[#0193E8]"
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate font-extrabold text-[#012438]">
            {from} <span aria-hidden="true">→</span>
            <span className="sr-only">to</span> {to}
          </span>
          <span className="mt-0.5 block text-xs font-semibold text-[#17202A]/60">{detail}</span>
        </span>
        <ArrowRight className="size-4 shrink-0 text-[#0193E8] transition group-hover:translate-x-0.5" aria-hidden="true" />
      </Link>
    </li>
  );
}

function RouteGroup({ icon: Icon, title, children }) {
  return (
    <div className="rounded-3xl bg-[#F7F9FB] p-4 ring-1 ring-[#E2E8F0] sm:p-5">
      <h3 className="flex items-center gap-2 text-base font-extrabold text-[#012438]">
        <span className="flex size-9 items-center justify-center rounded-full bg-white text-[#0193E8] ring-1 ring-[#E2E8F0]">
          <Icon className="size-4" aria-hidden="true" />
        </span>
        {title}
      </h3>
      <ul className="mt-4 space-y-2.5">{children}</ul>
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
      eyebrow="Open for booking"
      title="Popular routes"
      description="Routes with the most upcoming departures listed on Tripzo."
    >
      <div className={flights.length && buses.length ? 'mt-8 grid gap-5 lg:grid-cols-2' : 'mt-8 max-w-2xl'}>
        {flights.length ? (
          <RouteGroup icon={Plane} title="Flights">
            {flights.map((route) => (
              <RouteLink
                key={`${route.fromCode}-${route.toCode}`}
                href={`/flights?${new URLSearchParams({ from: route.fromCode, to: route.toCode })}`}
                from={route.fromCity}
                to={route.toCity}
                detail={`${route.fromCode} → ${route.toCode} · ${pluralize(route.schedules, 'scheduled flight')} · ${pluralize(route.airlines, 'airline')}`}
              />
            ))}
          </RouteGroup>
        ) : null}
        {buses.length ? (
          <RouteGroup icon={Bus} title="Buses & jeeps">
            {buses.map((route) => (
              <RouteLink
                key={`${route.fromCity}-${route.toCity}`}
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

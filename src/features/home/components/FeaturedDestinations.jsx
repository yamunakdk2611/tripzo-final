'use client';

import { BedDouble, Bus, CalendarDays, MapPin, Plane } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';

import { Carousel } from '@/components/common/Carousel';
// import { PhotoCredit } from '@/components/common/PhotoCredit';
import { RemoteImage } from '@/components/common/RemoteImage';
import { ErrorState, LoadingState } from '@/components/common/states';
import { contentService } from '@/features/content/services/content';
import { HomeSection } from '@/features/home/components/HomeSection';
import { useRequest } from '@/hooks/useRequest';
import { pluralize } from '@/lib/format';
import { errorMessage } from '@/services/api';

const SEASONS_SOURCE = 'https://ntb.gov.np/en/plan-your-trip/about-nepal/climate';

function hostname(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

function DestinationImage({ image, name }) {
  if (image?.url?.startsWith('/')) {
    return (
      <Image
        src={image.url}
        alt={image.alt || name}
        fill
        sizes="(min-width: 1024px) 340px, (min-width: 480px) 50vw, 82vw"
        className="object-cover transition duration-500 group-hover:scale-105"
      />
    );
  }
  return (
    <RemoteImage
      src={image?.url}
      alt={image?.alt || name}
      className="absolute inset-0 size-full"
    />
  );
}

/** Only what Tripzo can book there right now, from live inventory. */
function bookableLinks(destination) {
  const links = [];
  if (destination.airport?.schedules) {
    links.push({
      href: `/flights?${new URLSearchParams({ to: destination.airport.code })}`,
      icon: Plane,
      label: `Flights to ${destination.airport.code}`,
    });
  }
  if (destination.hotels?.count) {
    links.push({
      href: `/stays?${new URLSearchParams({ city: destination.hotels.city })}`,
      icon: BedDouble,
      label: pluralize(destination.hotels.count, 'stay'),
    });
  }
  if (destination.buses?.departures) {
    links.push({ href: '/buses', icon: Bus, label: 'Buses & jeeps' });
  }
  return links;
}

function DestinationCard({ destination }) {
  const links = bookableLinks(destination);

  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-line">
      <div className="relative aspect-[4/3] shrink-0 overflow-hidden bg-mist">
        <DestinationImage image={destination.image} name={destination.name} />
        <h3 className="absolute inset-x-0 bottom-0 bg-navy/80 px-4 py-2.5 text-xl font-bold leading-tight text-white">
          {destination.name}
        </h3>
      </div>
      <div className="flex flex-1 flex-col p-4">
        {destination.region ? (
          <p className="mb-2 flex items-center gap-1 text-sm text-ink/65">
            <MapPin className="size-3.5 text-leaf" aria-hidden="true" />{' '}
            {destination.region}
          </p>
        ) : null}
        <p className="text-sm leading-relaxed text-ink/70">{destination.summary}</p>
        {destination.sourceUrl ? (
          <p className="mt-2 text-xs font-semibold text-ink/65">
            {/* Source:{' '}
            <a
              href={destination.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-leaf-strong underline underline-offset-2 hover:text-navy">
              {hostname(destination.sourceUrl)}
              <span className="sr-only"> (opens in a new tab)</span>
            </a> */}
          </p>
        ) : null}
        {destination.bestTime ? (
          <p className="mt-3 flex items-start gap-1.5 text-xs font-bold text-navy">
            <CalendarDays
              className="mt-px size-3.5 shrink-0 text-leaf"
              aria-hidden="true"
            />
            <span>
              <span className="sr-only">Best time to visit: </span>
              {destination.bestTime}
            </span>
          </p>
        ) : null}
        <div className="mt-auto pt-4">
          <div className="border-t border-line pt-3">
            {links.length ? (
              <ul
                className="flex flex-wrap gap-1.5"
                aria-label={`Book for ${destination.name}`}>
                {links.map(({ href, icon: Icon, label }) => (
                  <li key={href}>
                    <Link
                      href={href}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-mist px-3 text-xs font-bold text-navy transition hover:bg-navy hover:text-white">
                      <Icon className="size-3.5" aria-hidden="true" /> {label}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs font-semibold text-ink/65"></p>
            )}
            {/* {destination.image ? (
              <PhotoCredit
                credit={destination.image.credit}
                // sourceUrl={destination.image.sourceUrl}
                className="mt-3 text-ink/65"
              />
            ) : null} */}
          </div>
        </div>
      </div>
    </article>
  );
}

/** Destinations from the admin area. The section hides itself when there are none. */
export function FeaturedDestinations() {
  const { data, error, loading, reload } = useRequest(
    () => contentService.destinations(),
    [],
  );

  if (!loading && !error && !data?.length) return null;

  return (
    <HomeSection
      id="destinations-title"
      title="Popular destinations in Nepal"
      description={
        <>
          From temple squares to Himalayan trails. Each card shows only what you can book
          there on Tripzo right now. The Nepal Tourism Board names spring and autumn as{' '}
          <a
            href={SEASONS_SOURCE}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-leaf-strong underline underline-offset-2 hover:text-navy">
            the best times to visit
            <span className="sr-only"> (Nepal Tourism Board, opens in a new tab)</span>
          </a>
          .
        </>
      }>
      {loading ? (
        <LoadingState rows={1} className="mt-8" label="Loading destinations" />
      ) : null}
      {error ? (
        <ErrorState className="mt-8" message={errorMessage(error)} onRetry={reload} />
      ) : null}
      {data?.length ? (
        <Carousel
          label="Popular destinations in Nepal"
          className="mt-6"
          itemClassName="w-[82%] min-[480px]:w-[calc(50%-0.625rem)] lg:w-[calc(25%-0.9375rem)]">
          {data.map((destination) => (
            <DestinationCard key={destination.slug} destination={destination} />
          ))}
        </Carousel>
      ) : null}
    </HomeSection>
  );
}

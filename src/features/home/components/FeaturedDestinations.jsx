'use client';

import { BedDouble, Bus, CalendarDays, MapPin, Plane } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';

import { Carousel } from '@/components/common/Carousel';
import { PhotoCredit } from '@/components/common/PhotoCredit';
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
    return <Image src={image.url} alt={image.alt || name} fill sizes="(min-width: 1024px) 270px, (min-width: 480px) 50vw, 82vw" className="object-cover transition duration-500 group-hover:scale-105" />;
  }
  return <RemoteImage src={image?.url} alt={image?.alt || name} className="absolute inset-0 size-full" />;
}

/** Only what Tripzo can book there right now, from live inventory. */
function bookableLinks(destination) {
  const links = [];
  if (destination.airport?.schedules) {
    links.push({ href: `/flights?${new URLSearchParams({ to: destination.airport.code })}`, icon: Plane, label: `Flights to ${destination.airport.code}` });
  }
  if (destination.hotels?.count) {
    links.push({ href: `/stays?${new URLSearchParams({ city: destination.hotels.city })}`, icon: BedDouble, label: pluralize(destination.hotels.count, 'stay') });
  }
  if (destination.buses?.departures) {
    links.push({ href: '/buses', icon: Bus, label: 'Buses & jeeps' });
  }
  return links;
}

function DestinationCard({ destination }) {
  const links = bookableLinks(destination);

  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-3xl bg-white shadow-[0_20px_50px_-36px_rgba(1,36,56,0.6)] ring-1 ring-[#E2E8F0]">
      <div className="relative aspect-[4/3] overflow-hidden bg-[#E8F4FD]">
        <DestinationImage image={destination.image} name={destination.name} />
        <div aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(180deg,rgba(1,36,56,0)_45%,rgba(1,36,56,0.82)_100%)]" />
        <div className="absolute inset-x-4 bottom-3 text-white">
          <h3 className="text-xl font-extrabold leading-tight">{destination.name}</h3>
          {destination.region ? (
            <p className="mt-0.5 flex items-center gap-1 text-xs font-semibold text-white/85">
              <MapPin className="size-3.5" aria-hidden="true" /> {destination.region}
            </p>
          ) : null}
        </div>
      </div>
      <div className="flex flex-1 flex-col p-4">
        <p className="text-sm leading-relaxed text-[#17202A]/70">{destination.summary}</p>
        {destination.sourceUrl ? (
          <p className="mt-2 text-xs font-semibold text-[#17202A]/65">
            Source:{' '}
            <a href={destination.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-[#0274B8] underline underline-offset-2 hover:text-[#012438]">
              {hostname(destination.sourceUrl)}
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          </p>
        ) : null}
        {destination.bestTime ? (
          <p className="mt-3 flex items-start gap-1.5 text-xs font-bold text-[#012438]">
            <CalendarDays className="mt-px size-3.5 shrink-0 text-[#0193E8]" aria-hidden="true" />
            <span>
              <span className="sr-only">Best time to visit: </span>
              {destination.bestTime}
            </span>
          </p>
        ) : null}
        <div className="mt-auto pt-4">
          {links.length ? (
            <ul className="flex flex-wrap gap-1.5" aria-label={`Book for ${destination.name}`}>
              {links.map(({ href, icon: Icon, label }) => (
                <li key={href}>
                  <Link href={href} className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[#E8F4FD] px-3 text-xs font-extrabold text-[#012438] transition hover:bg-[#012438] hover:text-white">
                    <Icon className="size-3.5" aria-hidden="true" /> {label}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs font-semibold text-[#17202A]/65">Nothing bookable here on Tripzo yet.</p>
          )}
          {destination.image ? <PhotoCredit credit={destination.image.credit} sourceUrl={destination.image.sourceUrl} className="mt-3 text-[#17202A]/65" /> : null}
        </div>
      </div>
    </article>
  );
}

/** Destinations from the admin area. The section hides itself when there are none. */
export function FeaturedDestinations() {
  const { data, error, loading, reload } = useRequest(() => contentService.destinations(), []);

  if (!loading && !error && !data?.length) return null;

  return (
    <HomeSection
      id="destinations-title"
      eyebrow="Explore Nepal"
      title="Popular destinations"
      description={
        <>
          From temple squares to Himalayan trails. Each card shows only what you can book there on Tripzo right now. The Nepal Tourism
          Board names spring and autumn as{' '}
          <a href={SEASONS_SOURCE} target="_blank" rel="noopener noreferrer" className="font-semibold text-[#0274B8] underline underline-offset-2 hover:text-[#012438]">
            the best times to visit
            <span className="sr-only"> (Nepal Tourism Board, opens in a new tab)</span>
          </a>
          .
        </>
      }
    >
      {loading ? <LoadingState rows={1} className="mt-8" label="Loading destinations" /> : null}
      {error ? <ErrorState className="mt-8" message={errorMessage(error)} onRetry={reload} /> : null}
      {data?.length ? (
        <Carousel
          label="Popular destinations in Nepal"
          className="mt-8"
          itemClassName="w-[82%] min-[480px]:w-[calc(50%-0.625rem)] lg:w-[calc(25%-0.9375rem)]"
        >
          {data.map((destination) => (
            <DestinationCard key={destination.slug} destination={destination} />
          ))}
        </Carousel>
      ) : null}
    </HomeSection>
  );
}

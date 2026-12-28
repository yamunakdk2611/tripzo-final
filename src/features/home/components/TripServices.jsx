import { BedDouble, Bus, CarTaxiFront, Plane } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';

// import { PhotoCredit } from '@/components/common/PhotoCredit';
import { buttonVariants } from '@/components/ui/button-variants';
import { PHOTOS } from '@/lib/photo-credits';

const SERVICES = [
  {
    href: '/flights',
    icon: Plane,
    title: 'Flights',
    text: 'Domestic schedules between Nepal’s airports, with seats and fares checked when you book.',
    note: 'Test payments',
    cta: 'Search flights',
    photo: PHOTOS.flightsHero,
  },
  {
    href: '/buses',
    icon: Bus,
    title: 'Buses & Jeeps',
    text: 'Intercity buses and jeeps with a seat plan and your choice of boarding and dropping points.',
    note: 'Pick your seat',
    cta: 'Find a bus or jeep',
    photo: PHOTOS.busesHero,
  },
  {
    href: '/taxi',
    icon: CarTaxiFront,
    title: 'Taxi',
    text: 'Fixed fares on set routes, with the driver’s details shown once a driver is assigned.',
    note: 'Pay the driver in cash',
    cta: 'Book a taxi',
    photo: PHOTOS.taxiCard,
  },
  {
    href: '/stays',
    icon: BedDouble,
    title: 'Hotels',
    text: 'Rooms with availability for your dates, from hotels listed on Tripzo.',
    note: 'Pay at the hotel',
    cta: 'Find a stay',
    photo: PHOTOS.staysHero,
  },
];

function ServiceCard({ service }) {
  const { href, icon: Icon, title, text, note, cta, photo } = service;

  return (
    <li className="group relative flex flex-col overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-line transition hover:ring-leaf">
      <div className="relative aspect-[2/1] sm:aspect-[16/9] overflow-hidden bg-mist">
        <Image
          src={photo.src}
          alt=""
          fill
          sizes="(min-width: 1024px) 340px, (min-width: 640px) 50vw, 100vw"
          className="object-cover transition duration-500 group-hover:scale-105"
          style={photo.position ? { objectPosition: photo.position } : undefined}
        />
      </div>
      <div className="flex flex-1 flex-col p-4">
        <h3 className="flex items-center gap-2 text-xl font-bold text-navy">
          <Icon className="size-5 shrink-0 text-leaf" aria-hidden="true" />
          {/* The link covers the whole card; the photo credit sits above it. */}
          <Link href={href} className="after:absolute after:inset-0 after:rounded-2xl">
            {title}
          </Link>
        </h3>
        <p className="mb-4 mt-2 text-base leading-relaxed text-ink/70">{text}</p>
        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
          <p className="text-sm font-bold text-leaf-strong">{note}</p>
          <span
            aria-hidden="true"
            className={buttonVariants({
              variant: 'outline',
              size: 'sm',
              className: 'group-hover:bg-mist',
            })}>
            {cta}
          </span>
        </div>
        {/* <PhotoCredit credit={photo.credit} sourceUrl={photo.sourceUrl} className="relative z-10 mt-3 w-fit text-ink/65" /> */}
      </div>
    </li>
  );
}

/** The four bookable services. */
export function TripServices() {
  return (
    <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {SERVICES.map((service) => (
        <ServiceCard key={service.href} service={service} />
      ))}
    </ul>
  );
}

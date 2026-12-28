import { Database, RefreshCw, ShieldCheck, UserRound } from 'lucide-react';
import Image from 'next/image';

import { Container } from '@/components/common/Container';
// import { PhotoCredit } from '@/components/common/PhotoCredit';
import { PHOTOS } from '@/lib/photo-credits';

const REASONS = [
  {
    icon: Database,
    title: 'Real listings only',
    text: 'Schedules, fares, rooms and seats come from our database. When there are none, we say so.',
  },
  {
    icon: RefreshCw,
    title: 'Checked when you book',
    text: 'Prices and availability are checked again on our server the moment you book.',
  },
  {
    icon: ShieldCheck,
    title: 'Verified payments',
    text: 'A booking is marked paid only after eSewa or Khalti confirms it to our server.',
  },
  {
    icon: UserRound,
    title: 'One account',
    text: 'Flights, buses, taxis and stays sit together under My bookings.',
  },
];

/** Why book here: a full-width Nepal photo with the heading over it and the four reasons on white cards. */
export function WhyTripzo() {
  const photo = PHOTOS.whyTripzo;

  return (
    <section
      aria-labelledby="why-title"
      className="relative isolate mt-12 bg-navy py-12 sm:mt-16 sm:py-16">
      <Image
        src={photo.src}
        alt={photo.alt}
        fill
        sizes="(min-width: 1024px) 100vw, 250vw"
        className="-z-10 object-cover"
        style={photo.position ? { objectPosition: photo.position } : undefined}
      />
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-navy/60" />
      <Container>
        <div className="text-center text-white">
          <h2
            id="why-title"
            className="text-balance text-3xl font-bold tracking-tight sm:text-4xl">
            Why choose Tripzo?
          </h2>
          <p className="mt-2 text-lg">Travel across Nepal with bookings you can check.</p>
        </div>
        <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {REASONS.map(({ icon: Icon, title, text }) => (
            <li key={title} className="rounded-2xl bg-white p-5 shadow-sm sm:p-6">
              <span className="flex size-12 items-center justify-center rounded-2xl bg-leaf text-white">
                <Icon className="size-6" aria-hidden="true" />
              </span>
              <h3 className="mt-4 text-xl font-bold text-navy">{title}</h3>
              <p className="mt-1.5 text-base leading-relaxed text-ink/75">{text}</p>
            </li>
          ))}
        </ul>
      </Container>
      {/* <PhotoCredit credit={photo.credit} sourceUrl={photo.sourceUrl} className="absolute bottom-0 right-0 rounded-tl-lg bg-navy px-2.5 py-1.5 text-white" /> */}
    </section>
  );
}

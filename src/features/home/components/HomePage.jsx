import {
  ArrowRight,
  CreditCard,
  Database,
  ExternalLink,
  RefreshCw,
  Search,
  ShieldCheck,
  Ticket,
  UserRound,
} from 'lucide-react';
import Image from 'next/image';

import { Container } from '@/components/common/Container';
import { HowItWorks } from '@/components/common/HowItWorks';
import { PhotoCredit } from '@/components/common/PhotoCredit';
import { Testimonials } from '@/features/content/components/Testimonials';
import { FeaturedDestinations } from '@/features/home/components/FeaturedDestinations';
import { FeaturedHotels } from '@/features/home/components/FeaturedHotels';
import { HomeSearch } from '@/features/home/components/HomeSearch';
import { HomeSection } from '@/features/home/components/HomeSection';
import { PopularRoutes } from '@/features/home/components/PopularRoutes';
import { TripServices } from '@/features/home/components/TripServices';
import { PHOTOS } from '@/lib/photo-credits';

const REASONS = [
  { icon: Database, title: 'Real listings only', text: 'Schedules, fares, rooms and seats come from our database. When there are none, we say so.' },
  { icon: RefreshCw, title: 'Checked when you book', text: 'Prices and availability are checked again on our server the moment you book.' },
  { icon: ShieldCheck, title: 'Verified payments', text: 'A booking is marked paid only after eSewa or Khalti confirms it to our server.' },
  { icon: UserRound, title: 'One account', text: 'Flights, buses, taxis and stays sit together under My bookings.' },
];

const STEPS = [
  { icon: Search, title: 'Search', text: 'Choose a service, your route or city, and your dates.' },
  { icon: Ticket, title: 'Choose', text: 'Pick a flight, a bus seat, a taxi route or a hotel room.' },
  { icon: CreditCard, title: 'Pay or reserve', text: 'Pay online in test mode, or reserve and pay in cash where shown.' },
  { icon: ArrowRight, title: 'Travel', text: 'Keep your booking reference and ticket, and find them anytime in your account.' },
];

const OFFICIAL_LINKS = [
  { href: 'https://ntb.gov.np/', title: 'Nepal Tourism Board', text: 'Nepal’s national tourism organisation.' },
  { href: 'https://caanepal.gov.np/', title: 'Civil Aviation Authority of Nepal', text: 'Airports and civil aviation in Nepal.' },
  { href: 'https://immigration.gov.np/', title: 'Department of Immigration', text: 'Visas and entry rules for visitors.' },
];

function Hero() {
  return (
    <section className="relative isolate overflow-hidden bg-[#012438] text-white">
      <Image src={PHOTOS.homeHero.src} alt={PHOTOS.homeHero.alt} fill priority sizes="100vw" className="-z-20 object-cover object-[center_35%]" />
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,rgba(1,36,56,0.55)_0%,rgba(1,36,56,0.35)_40%,rgba(1,36,56,0.85)_100%)] sm:bg-[linear-gradient(100deg,rgba(1,36,56,0.9)_0%,rgba(1,36,56,0.6)_50%,rgba(1,36,56,0.2)_100%)]"
      />
      <Container className="pb-40 pt-16 sm:pb-44 sm:pt-24 lg:pb-52 lg:pt-28">
        <p className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1.5 text-[11px] font-extrabold uppercase tracking-[0.14em] text-white backdrop-blur-sm">
          Travel across Nepal
        </p>
        <h1 className="mt-5 max-w-3xl text-balance text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-5xl lg:text-6xl">
          Discover Nepal, one booking at a time
        </h1>
        <p className="mt-5 max-w-xl text-base leading-relaxed text-white/85 sm:text-lg">
          Search domestic flights, bus and jeep seats, airport taxis and hotel rooms listed on Tripzo, and keep every booking in one account.
        </p>
        <p className="mt-6 max-w-xl text-xs font-semibold text-white/70">
          Online payments run in the eSewa and Khalti test environments, so no real money moves.
        </p>
      </Container>
      <PhotoCredit credit={PHOTOS.homeHero.credit} sourceUrl={PHOTOS.homeHero.sourceUrl} className="absolute right-4 top-3 text-white/70" />
    </section>
  );
}

export default function HomePage() {
  return (
    <>
      <Hero />

      <Container id="book" className="relative z-10 -mt-28 scroll-mt-24 sm:-mt-32">
        <HomeSearch />
      </Container>

      <HomeSection
        id="services-title"
        eyebrow="Book with Tripzo"
        title="Everything for the trip"
        description="Four ways to get around and somewhere to stay, all under one account."
      >
        <TripServices />
      </HomeSection>

      <FeaturedDestinations />
      <PopularRoutes />
      <FeaturedHotels />

      <HomeSection id="why-title" eyebrow="Why Tripzo" title="Booking you can check">
        <ul className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {REASONS.map(({ icon: Icon, title, text }) => (
            <li key={title} className="rounded-3xl bg-white p-5 ring-1 ring-[#E2E8F0]">
              <span className="flex size-11 items-center justify-center rounded-full bg-tz-accent/12 text-tz-accent-strong">
                <Icon className="size-5" aria-hidden="true" />
              </span>
              <h3 className="mt-4 text-base font-extrabold text-[#012438]">{title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[#17202A]/65">{text}</p>
            </li>
          ))}
        </ul>
      </HomeSection>

      <Container>
        <HowItWorks title="How booking works" description="The same four steps for every service." steps={STEPS} className="pb-0 sm:pb-0" />
      </Container>

      <HomeSection
        id="info-title"
        eyebrow="Before you go"
        title="Official travel information"
        description="Check visas, permits and flight notices with official sources. Tripzo isn’t affiliated with these organisations."
      >
        <ul className="mt-8 grid gap-4 md:grid-cols-3">
          {OFFICIAL_LINKS.map((link) => (
            <li key={link.href}>
              <a
                href={link.href}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex h-full items-start justify-between gap-3 rounded-2xl bg-white p-5 ring-1 ring-[#E2E8F0] transition hover:ring-[#0193E8]"
              >
                <span>
                  <span className="block font-extrabold text-[#012438] group-hover:underline">{link.title}</span>
                  <span className="mt-1 block text-sm text-[#17202A]/65">{link.text}</span>
                  <span className="mt-2 block text-xs font-semibold text-[#0193E8]">{new URL(link.href).hostname}</span>
                </span>
                <ExternalLink className="mt-0.5 size-4 shrink-0 text-[#0193E8]" aria-hidden="true" />
                <span className="sr-only">(opens in a new tab)</span>
              </a>
            </li>
          ))}
        </ul>
      </HomeSection>

      <Container className="pb-16 sm:pb-20">
        <Testimonials hideWhenEmpty title="What travellers say" description="Reviews from people who booked with Tripzo." />
      </Container>
    </>
  );
}

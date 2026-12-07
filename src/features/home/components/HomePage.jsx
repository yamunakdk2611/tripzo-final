import { ArrowRight, BedDouble, Bus, Car, Plane, Route } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';

import { Container } from '@/components/common/Container';
import { HomeSearch } from '@/features/home/components/HomeSearch';

const STEPS = [
  { title: 'Search', text: 'Pick airports and a date, a city and your stay dates, or a taxi route.' },
  { title: 'Choose', text: 'Compare real schedules, room rates and fixed taxi fares.' },
  { title: 'Add details', text: 'Enter passenger or guest details. The server re-checks every price.' },
  { title: 'Confirm', text: 'Keep your reference. Flights use a demo payment; hotels and taxis are paid in cash.' },
];

export default function HomePage() {
  return (
    <>
      <section className="relative isolate overflow-hidden bg-[#020522] text-white">
        <Image src="/images/hero.jpg" alt="" fill priority sizes="100vw" className="-z-20 object-cover object-[65%_25%]" />
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-[linear-gradient(90deg,rgba(2,5,34,0.9)_0%,rgba(2,5,34,0.6)_50%,rgba(2,5,34,0.15)_100%)]" />
        <Container className="pb-44 pt-20 sm:pt-28 lg:pb-52">
          <h1 className="max-w-3xl text-5xl font-extrabold leading-[1.02] tracking-tight sm:text-7xl">Fly, stay and ride across Nepal.</h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-[#BED6E9]">
            Search flight schedules between Nepal’s airports, reserve hotel rooms by the night and book an airport taxi — all in one
            place.
          </p>
        </Container>
      </section>

      <Container className="relative z-10 -mt-32">
        <HomeSearch />
      </Container>

      <Container className="py-20">
        <h2 className="max-w-xl text-3xl font-extrabold tracking-tight text-[#12326B] sm:text-4xl">Everything for the journey, in one booking flow</h2>
        <div className="mt-10 grid gap-5 lg:grid-cols-[1.4fr_1fr]">
          <Link href="/flights" className="group relative flex min-h-72 flex-col justify-between overflow-hidden rounded-3xl bg-[#12326B] p-8 text-white lg:row-span-2">
            <div>
              <Plane className="size-8 text-[#F47C52]" aria-hidden="true" />
              <h3 className="mt-5 text-2xl font-extrabold">Flights between Nepal’s airports</h3>
              <p className="mt-3 max-w-md leading-relaxed text-[#BED6E9]">
                Search schedules and fares already stored in Tripzo’s database.
              </p>
            </div>
            <span className="mt-8 inline-flex items-center gap-2 font-bold">
              Search flights <ArrowRight className="size-4 transition group-hover:translate-x-1" aria-hidden="true" />
            </span>
          </Link>
          <Link href="/stays" className="group rounded-3xl bg-white p-7 ring-1 ring-[#BED6E9] transition hover:ring-[#1F5FBF]">
            <BedDouble className="size-7 text-[#1F5FBF]" aria-hidden="true" />
            <h3 className="mt-4 text-xl font-extrabold text-[#12326B]">Stays</h3>
            <p className="mt-2 leading-relaxed text-[#020522]/70">Rooms with live availability for your dates. Reserve now, pay at the hotel.</p>
          </Link>
          <Link href="/taxi" className="group rounded-3xl bg-white p-7 ring-1 ring-[#BED6E9] transition hover:ring-[#1F5FBF]">
            <Car className="size-7 text-[#1F5FBF]" aria-hidden="true" />
            <h3 className="mt-4 text-xl font-extrabold text-[#12326B]">Airport taxi</h3>
            <p className="mt-2 leading-relaxed text-[#020522]/70">Fixed fares on set routes, with the driver’s details shown once assigned.</p>
          </Link>
        </div>
      </Container>

      <section className="bg-[#EEF4F9] py-20">
        <Container>
          <h2 className="text-3xl font-extrabold tracking-tight text-[#12326B]">How booking works</h2>
          <ol className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((step, index) => (
              <li key={step.title} className="rounded-3xl bg-white p-6 ring-1 ring-[#BED6E9]">
                <span className="flex size-9 items-center justify-center rounded-full bg-[#12326B] text-sm font-extrabold text-white">{index + 1}</span>
                <h3 className="mt-4 text-lg font-extrabold text-[#12326B]">{step.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#020522]/70">{step.text}</p>
              </li>
            ))}
          </ol>
        </Container>
      </section>

      <Container className="py-20">
        <h2 className="text-2xl font-extrabold tracking-tight text-[#12326B]">On the way</h2>
        <div className="mt-6 grid gap-5 sm:grid-cols-2">
          {[
            { href: '/buses', icon: Bus, title: 'Bus tickets', text: 'Waiting on bus operator inventory.' },
            { href: '/planner', icon: Route, title: 'Trip planner', text: 'Waiting on an itinerary provider.' },
          ].map(({ href, icon: Icon, title, text }) => (
            <Link key={href} href={href} className="flex items-center gap-4 rounded-3xl border border-dashed border-[#BED6E9] bg-white/60 p-6 transition hover:bg-white">
              <Icon className="size-7 text-[#1F5FBF]" aria-hidden="true" />
              <span>
                <span className="block font-extrabold text-[#12326B]">{title}</span>
                <span className="block text-sm text-[#020522]/65">{text}</span>
              </span>
            </Link>
          ))}
        </div>
      </Container>
    </>
  );
}

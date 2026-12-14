import {
  ArrowLeftRight,
  ArrowRight,
  BedDouble,
  Bus,
  CalendarDays,
  CarTaxiFront,
  ChevronDown,
  ChevronRight,
  Flag,
  Plane,
  RefreshCw,
  ShieldCheck,
  UserRound,
  Users,
} from 'lucide-react';
import Link from 'next/link';

function FlightPreview() {
  return (
    <>
      <span className="flex items-center justify-between gap-2 text-sm font-extrabold text-[#012438]">
        <span>From</span>
        <ArrowLeftRight className="size-4 text-[#012438]/45" />
        <span>To</span>
        <span className="text-xs font-semibold text-[#17202A]/55">One-way</span>
      </span>
      <span className="mt-3 flex flex-wrap gap-2">
        <Chip icon={CalendarDays}>Travel date</Chip>
        <Chip>Passengers</Chip>
      </span>
    </>
  );
}

function BusPreview() {
  return (
    <span className="flex items-center gap-4">
      <span className="grid shrink-0 grid-cols-[repeat(2,0.75rem)_0.375rem_repeat(2,0.75rem)] gap-1">
        {Array.from({ length: 16 }, (_, i) => {
          const col = i % 4;
          return (
            <span key={i} className="contents">
              {col === 2 && <span />}
              <span
                className={
                  i === 6
                    ? 'size-3 rounded-[3px] bg-[#0193E8]'
                    : 'size-3 rounded-[3px] border border-[#0193E8]/40 bg-[#E8F4FD]'
                }
              />
            </span>
          );
        })}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-extrabold text-[#012438]">Select seat</span>
        <span className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-1.5 text-xs font-semibold text-[#17202A]/65 ring-1 ring-[#E2E8F0]">
          Boarding point
          <ChevronDown className="size-3.5" />
        </span>
      </span>
    </span>
  );
}

function TaxiPreview() {
  return (
    <>
      <span className="relative flex flex-col gap-3 pl-5 text-sm font-semibold text-[#012438]">
        <span className="absolute bottom-2 left-[5px] top-2 border-l border-dashed border-[#012438]/30" />
        <span className="relative">
          <span className="absolute -left-5 top-1 size-2.5 rounded-full border-2 border-[#0193E8] bg-white" />
          Pickup
        </span>
        <span className="relative">
          <span className="absolute -left-5 top-1 size-2.5 rounded-full bg-[#F47C52]" />
          Drop-off
        </span>
      </span>
      <span className="mt-3 flex flex-wrap gap-2">
        <Chip tone="green">Fixed fare</Chip>
      </span>
    </>
  );
}

function HotelPreview() {
  return (
    <>
      <span className="grid grid-cols-2 gap-2">
        <span className="rounded-lg bg-white px-2.5 py-1.5 ring-1 ring-[#E2E8F0]">
          <span className="block text-[10px] font-extrabold uppercase tracking-wider text-[#17202A]/45">Check-in</span>
          <span className="text-xs font-semibold text-[#012438]">Add date</span>
        </span>
        <span className="rounded-lg bg-white px-2.5 py-1.5 ring-1 ring-[#E2E8F0]">
          <span className="block text-[10px] font-extrabold uppercase tracking-wider text-[#17202A]/45">Check-out</span>
          <span className="text-xs font-semibold text-[#012438]">Add date</span>
        </span>
      </span>
      <span className="mt-3 flex flex-wrap gap-2">
        <Chip icon={Users}>Guests &amp; rooms</Chip>
      </span>
    </>
  );
}

function Chip({ icon: Icon, tone = 'neutral', children }) {
  const tones = {
    neutral: 'bg-white text-[#17202A]/65 ring-1 ring-[#E2E8F0]',
    green: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200',
  };
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-semibold ${tones[tone]}`}>
      {Icon && <Icon className="size-3.5" />}
      {children}
    </span>
  );
}

const SERVICES = [
  {
    href: '/flights',
    icon: Plane,
    title: 'Flights',
    text: 'Domestic schedules between Nepal’s airports, with seats and fares checked when you book.',
    note: 'Test payments',
    cta: 'Search flights',
    preview: FlightPreview,
  },
  {
    href: '/buses',
    icon: Bus,
    title: 'Buses & Jeeps',
    text: 'Intercity buses and jeeps with a seat plan and your choice of boarding and dropping points.',
    note: 'Pick your seat',
    cta: 'Find a bus or jeep',
    preview: BusPreview,
  },
  {
    href: '/taxi',
    icon: CarTaxiFront,
    title: 'Taxi',
    text: 'Fixed fares on set routes, with the driver’s details shown once a driver is assigned.',
    note: 'Pay the driver in cash',
    cta: 'Book a taxi',
    preview: TaxiPreview,
  },
  {
    href: '/stays',
    icon: BedDouble,
    title: 'Hotels',
    text: 'Rooms with availability for your dates, from hotels listed on Tripzo.',
    note: 'Pay at the hotel',
    cta: 'Find a stay',
    preview: HotelPreview,
  },
];

const PROMISES = [
  { icon: UserRound, text: 'Every booking under one account' },
  { icon: RefreshCw, text: 'Seats and prices checked when you book' },
  { icon: ShieldCheck, text: 'Online payments in test mode only' },
];

function JourneyLine() {
  return (
    <div aria-hidden="true" className="relative mt-10 hidden lg:block">
      <div className="absolute left-[12.5%] right-0 top-1/2 border-t-2 border-dashed border-[#0193E8]/25" />
      <div className="relative grid grid-cols-4 gap-6">
        {SERVICES.map(({ href, icon: Icon }, index) => (
          <div key={href} className="flex items-center justify-center">
            <span className="flex size-11 items-center justify-center rounded-full bg-white text-[#0193E8] shadow-sm ring-1 ring-[#E2E8F0]">
              <Icon className="size-5" />
            </span>
            {index === SERVICES.length - 1 && (
              <span className="absolute right-0 flex size-9 items-center justify-center rounded-full bg-[#0193E8] text-white">
                <Flag className="size-4" />
              </span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function ServiceCard({ service, index, isLast }) {
  const { href, icon: Icon, title, text, note, cta, preview: Preview } = service;
  const step = String(index + 1).padStart(2, '0');

  return (
    <li className="relative">
      <Link
        href={href}
        className="group flex h-full flex-col rounded-3xl bg-white p-5 shadow-[0_20px_50px_-36px_rgba(1,36,56,0.6)] ring-1 ring-[#E2E8F0] transition hover:-translate-y-0.5 hover:ring-[#0193E8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0193E8] sm:p-6"
      >
        <span className="flex items-start justify-between gap-3">
          <Icon className="size-6 text-[#0193E8]" aria-hidden="true" />
          <span className="rounded-full bg-[#F7F9FB] px-2.5 py-1 text-[11px] font-extrabold text-[#012438]/70 ring-1 ring-[#E2E8F0]">
            {note}
          </span>
        </span>

        <span className="mt-4 text-xs font-extrabold uppercase tracking-[0.12em] text-[#17202A]/50">
          {step} · {title}
        </span>
        <span className="mt-1 text-xl font-extrabold text-[#012438]">{title}</span>
        <span className="mt-2 text-sm leading-relaxed text-[#17202A]/65">{text}</span>

        <span aria-hidden="true" className="mt-5 block rounded-2xl bg-[#F7F9FB] p-3.5 ring-1 ring-[#E2E8F0]">
          <Preview />
        </span>

        <span className="mt-auto pt-5">
          <span className="flex items-center justify-center gap-1.5 rounded-xl bg-[#0193E8] px-4 py-2.5 text-sm font-extrabold text-white transition group-hover:bg-[#012438]">
            {cta}
            <ArrowRight className="size-4 transition group-hover:translate-x-0.5" aria-hidden="true" />
          </span>
        </span>
      </Link>

      {!isLast && (
        <ChevronRight
          aria-hidden="true"
          className="absolute -right-[1.15rem] top-1/2 hidden size-5 -translate-y-1/2 text-[#012438]/30 lg:block"
        />
      )}
    </li>
  );
}

/** The four bookable services, laid out as the legs of one trip. */
export function TripServices() {
  return (
    <>
      <JourneyLine />

      <ol className="mt-8 grid gap-5 sm:grid-cols-2 lg:mt-6 lg:grid-cols-4 lg:gap-6">
        {SERVICES.map((service, index) => (
          <ServiceCard key={service.href} service={service} index={index} isLast={index === SERVICES.length - 1} />
        ))}
      </ol>

      <ul className="mx-auto mt-8 flex w-fit max-w-full flex-col items-start gap-3 rounded-2xl bg-white px-5 py-3.5 text-sm font-semibold text-[#012438]/80 ring-1 ring-[#E2E8F0] sm:flex-row sm:flex-wrap sm:items-center sm:justify-center sm:gap-x-6 sm:rounded-full">
        {PROMISES.map(({ icon: Icon, text }) => (
          <li key={text} className="flex items-center gap-2">
            <Icon className="size-4 shrink-0 text-[#0193E8]" aria-hidden="true" />
            {text}
          </li>
        ))}
      </ul>
    </>
  );
}

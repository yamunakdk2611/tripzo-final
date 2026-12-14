import {
  BedDouble,
  Bus,
  CalendarDays,
  Car,
  Clock,
  Footprints,
  Info,
  Lightbulb,
  MapPin,
  Plane,
  Route,
  Ship,
  Sparkles,
  Ticket,
  TriangleAlert,
  Users,
  Utensils,
  Wallet,
} from 'lucide-react';
import Link from 'next/link';

import { Notice } from '@/components/common/states';
import { addDays, formatDate, formatMoney } from '@/lib/format';
import { ACTIVITY_TIMES, BUDGET_LINES, TRAVEL_MODES, TRAVEL_STYLES } from '@/lib/planner';
import { cn } from '@/lib/utils';

const MODE_ICONS = { bus: Bus, tourist_bus: Bus, jeep: Car, private_vehicle: Car, taxi: Car, flight: Plane, walk: Footprints, trek: Footprints, boat: Ship, none: MapPin };

const estimate = (amount, currency) => (amount === null || amount === undefined ? null : `≈ ${formatMoney(amount, currency)}`);
const hours = (value) => (value === null || value === undefined ? null : value < 1 ? `≈ ${Math.round(value * 60)} min` : `≈ ${Math.round(value * 10) / 10} h`);
const duration = (minutes) => (minutes ? `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}m` : null);

export function EstimateTag({ className }) {
  return (
    <span className={cn('inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-900', className)}>
      Estimate
    </span>
  );
}

export function TripzoTag({ className }) {
  return (
    <span className={cn('inline-flex items-center rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-emerald-800', className)}>
      Bookable on Tripzo
    </span>
  );
}

function Section({ icon: Icon, title, tag, children, className }) {
  return (
    <section className={cn('rounded-3xl bg-white p-5 ring-1 ring-[#E2E8F0] sm:p-6', className)}>
      <h3 className="flex flex-wrap items-center gap-2 text-base font-extrabold text-[#012438]">
        <Icon className="size-4.5 text-[#0193E8]" aria-hidden="true" /> {title} {tag}
      </h3>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function DayCard({ day, date, currency, hotel }) {
  const ModeIcon = MODE_ICONS[day.travel?.mode] || MapPin;
  return (
    <li className="relative pl-10 sm:pl-12">
      <span aria-hidden="true" className="absolute left-0 top-0 flex size-8 items-center justify-center rounded-full bg-[#012438] text-xs font-extrabold text-white sm:size-9">
        {day.day}
      </span>
      <article className="rounded-3xl bg-white p-5 ring-1 ring-[#E2E8F0] sm:p-6">
        <p className="text-xs font-bold uppercase tracking-wider text-[#0193E8]">
          Day {day.day}
          {date ? ` · ${formatDate(date, { weekday: 'short', day: 'numeric', month: 'short' })}` : ''}
        </p>
        <h4 className="mt-1 text-lg font-extrabold text-[#012438]">{day.title}</h4>
        {day.overnight ? (
          <p className="mt-1 flex items-center gap-1.5 text-sm text-[#17202A]/65">
            <MapPin className="size-3.5" aria-hidden="true" /> Night in {day.overnight}
          </p>
        ) : null}

        {day.travel && day.travel.mode !== 'none' ? (
          <div className="mt-4 rounded-2xl bg-[#F4F8FD] p-4 text-sm">
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-bold text-[#012438]">
              <ModeIcon className="size-4 text-[#0193E8]" aria-hidden="true" />
              {TRAVEL_MODES[day.travel.mode] || day.travel.mode}: {day.travel.from} → {day.travel.to}
              {[hours(day.travel.hours), day.travel.distanceKm ? `≈ ${Math.round(day.travel.distanceKm)} km` : null].filter(Boolean).length ? (
                <span className="font-semibold text-[#17202A]/60">
                  · {[hours(day.travel.hours), day.travel.distanceKm ? `≈ ${Math.round(day.travel.distanceKm)} km` : null].filter(Boolean).join(' · ')}
                </span>
              ) : null}
            </p>
            {day.travel.notes ? <p className="mt-1 text-[#17202A]/70">{day.travel.notes}</p> : null}
          </div>
        ) : null}

        {day.activities.length ? (
          <ul className="mt-4 space-y-3">
            {day.activities.map((activity, index) => (
              <li key={index} className="grid gap-1 sm:grid-cols-[6.5rem_1fr] sm:gap-3">
                <span className="text-xs font-extrabold uppercase tracking-wider text-[#17202A]/50 sm:pt-0.5">{ACTIVITY_TIMES[activity.time] || activity.time}</span>
                <span>
                  <span className="block font-bold text-[#012438]">{activity.title}</span>
                  {activity.details ? <span className="mt-0.5 block text-sm leading-relaxed text-[#17202A]/75">{activity.details}</span> : null}
                </span>
              </li>
            ))}
          </ul>
        ) : null}

        {(day.stay || day.meals?.notes) ? (
          <div className="mt-4 grid gap-3 border-t border-dashed border-[#CBD5E1] pt-4 text-sm sm:grid-cols-2">
            {day.stay ? (
              <p className="flex gap-2">
                <BedDouble className="mt-0.5 size-4 shrink-0 text-[#0193E8]" aria-hidden="true" />
                <span>
                  {hotel ? (
                    <>
                      <Link href={hotel.href} className="font-bold text-[#0193E8] underline">
                        {hotel.name}
                      </Link>{' '}
                      <TripzoTag className="ml-1 align-middle" />
                      {hotel.pricePerNight ? (
                        <span className="block text-[#17202A]/65">From {formatMoney(hotel.pricePerNight, hotel.currency)} a night on Tripzo</span>
                      ) : null}
                    </>
                  ) : (
                    <span className="font-semibold text-[#012438]">{day.stay.suggestion}</span>
                  )}
                  {!hotel && day.stay.costPerNight ? (
                    <span className="block text-[#17202A]/65">{estimate(day.stay.costPerNight, currency)} a night</span>
                  ) : null}
                </span>
              </p>
            ) : null}
            {day.meals?.notes ? (
              <p className="flex gap-2">
                <Utensils className="mt-0.5 size-4 shrink-0 text-[#0193E8]" aria-hidden="true" />
                <span>
                  <span className="text-[#012438]">{day.meals.notes}</span>
                  {day.meals.costPerPerson ? (
                    <span className="block text-[#17202A]/65">{estimate(day.meals.costPerPerson, currency)} a person</span>
                  ) : null}
                </span>
              </p>
            ) : null}
          </div>
        ) : null}
      </article>
    </li>
  );
}

function BudgetCard({ plan, totals }) {
  const { currency } = totals;
  return (
    <Section icon={Wallet} title="Estimated budget" tag={<EstimateTag />}>
      <dl className="space-y-2 text-sm">
        {BUDGET_LINES.map((line) => (
          <div key={line.key} className="flex justify-between gap-4">
            <dt className="text-[#17202A]/70">{line.label}</dt>
            <dd className="font-bold tabular-nums text-[#012438]">{formatMoney(plan.budget[line.key], currency)}</dd>
          </div>
        ))}
        <div className="flex items-baseline justify-between gap-4 border-t border-[#E2E8F0] pt-2">
          <dt className="font-extrabold text-[#012438]">Total</dt>
          <dd className="text-xl font-extrabold tabular-nums text-[#012438]">{estimate(totals.estimatedTotal, currency)}</dd>
        </div>
        <div className="flex justify-between gap-4 text-xs text-[#17202A]/60">
          <dt>Per person</dt>
          <dd className="tabular-nums">{estimate(totals.perPerson, currency)}</dd>
        </div>
      </dl>
      {totals.budget !== null ? (
        <p
          className={cn(
            'mt-4 rounded-2xl px-3 py-2 text-sm font-bold',
            totals.withinBudget ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-900',
          )}
        >
          {totals.withinBudget
            ? `Within your budget of ${formatMoney(totals.budget, currency)}`
            : `Over your budget of ${formatMoney(totals.budget, currency)} by ≈ ${formatMoney(totals.estimatedTotal - totals.budget, currency)}`}
        </p>
      ) : null}
      {plan.budget.notes ? <p className="mt-3 text-sm leading-relaxed text-[#17202A]/75">{plan.budget.notes}</p> : null}
    </Section>
  );
}

function BookableOnTripzo({ inventory, origin, destination }) {
  const empty = !inventory.hotels.length && !inventory.buses.length && !inventory.flights.length && !inventory.taxis.length;
  return (
    <Section icon={Ticket} title="Bookable on Tripzo" tag={<span className="text-xs font-semibold text-[#17202A]/55">live from Tripzo’s database</span>}>
      {empty ? (
        <p className="text-sm leading-relaxed text-[#17202A]/70">
          Tripzo doesn’t list hotels, buses, flights or taxis for {origin} → {destination} yet, so every cost in this plan is an AI estimate. Book
          with local operators, or check back as Tripzo adds routes.
        </p>
      ) : (
        <ul className="space-y-3 text-sm">
          {inventory.flights.map((flight) => (
            <li key={flight.ref}>
              <Link href={flight.href} className="group flex items-start gap-3 rounded-2xl p-2 -m-2 hover:bg-[#F4F8FD]">
                <Plane className="mt-0.5 size-4 shrink-0 text-[#0193E8]" aria-hidden="true" />
                <span>
                  <span className="block font-bold text-[#012438] group-hover:underline">
                    Flights {flight.fromCity} → {flight.toCity}
                  </span>
                  <span className="block text-[#17202A]/65">
                    From {formatMoney(flight.lowestPublishedFare, flight.currency)} · {flight.schedules} schedule{flight.schedules === 1 ? '' : 's'}
                  </span>
                </span>
              </Link>
            </li>
          ))}
          {inventory.buses.map((bus) => (
            <li key={bus.ref}>
              <Link href={bus.href} className="group flex items-start gap-3 rounded-2xl p-2 -m-2 hover:bg-[#F4F8FD]">
                <Bus className="mt-0.5 size-4 shrink-0 text-[#0193E8]" aria-hidden="true" />
                <span>
                  <span className="block font-bold text-[#012438] group-hover:underline">
                    Bus {bus.fromCity} → {bus.toCity}
                  </span>
                  <span className="block text-[#17202A]/65">
                    {bus.fromFare !== null ? `From ${formatMoney(bus.fromFare, bus.currency)} · ` : ''}next {formatDate(bus.nextDate)}
                    {bus.typicalMinutes ? ` · ${duration(bus.typicalMinutes)}` : ''}
                  </span>
                </span>
              </Link>
            </li>
          ))}
          {inventory.hotels.map((hotel) => (
            <li key={hotel.id}>
              <Link href={hotel.href} className="group flex items-start gap-3 rounded-2xl p-2 -m-2 hover:bg-[#F4F8FD]">
                <BedDouble className="mt-0.5 size-4 shrink-0 text-[#0193E8]" aria-hidden="true" />
                <span>
                  <span className="block font-bold text-[#012438] group-hover:underline">{hotel.name}</span>
                  <span className="block text-[#17202A]/65">
                    {hotel.city}
                    {hotel.pricePerNight ? ` · from ${formatMoney(hotel.pricePerNight, hotel.currency)} a night` : ''}
                    {hotel.availableForDates === false ? ' · full on your dates' : ''}
                  </span>
                </span>
              </Link>
            </li>
          ))}
          {inventory.taxis.map((taxi) => (
            <li key={taxi.ref}>
              <Link href={taxi.href} className="group flex items-start gap-3 rounded-2xl p-2 -m-2 hover:bg-[#F4F8FD]">
                <Car className="mt-0.5 size-4 shrink-0 text-[#0193E8]" aria-hidden="true" />
                <span>
                  <span className="block font-bold text-[#012438] group-hover:underline">
                    Taxi {taxi.pickupLocation} → {taxi.destination}
                  </span>
                  <span className="block text-[#17202A]/65">
                    {formatMoney(taxi.fare, taxi.currency)} · {taxi.vehicleType}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

/** Which Tripzo item a transport option points at, if the AI linked one that Tripzo still lists. */
function inventoryItem(inventory, ref) {
  if (!ref) return null;
  return [...inventory.buses, ...inventory.flights, ...inventory.taxis].find((item) => item.ref === ref) || null;
}

/** A generated or saved plan. Every AI figure is labelled as an estimate; Tripzo items link to live inventory. */
export function PlanView({ plan, preferences, inventory, totals, startDate, model, actions }) {
  const currency = totals.currency;
  const hotels = new Map(inventory.hotels.map((hotel) => [hotel.id, hotel]));
  const style = TRAVEL_STYLES.find((option) => option.value === preferences?.style);

  return (
    <div className="space-y-6">
      <header className="rounded-3xl bg-[linear-gradient(160deg,#012438_0%,#023A5C_100%)] p-6 text-white sm:p-8">
        <p className="inline-flex items-center gap-2 rounded-full bg-white/12 px-3 py-1 text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#C3DCEB]">
          <Sparkles className="size-3" aria-hidden="true" /> AI-generated plan
        </p>
        <h2 className="mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl">{plan.title}</h2>
        <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm text-[#C3DCEB]">
          <li className="flex items-center gap-1.5">
            <Route className="size-4" aria-hidden="true" /> {plan.origin} → {plan.destination}
          </li>
          <li className="flex items-center gap-1.5">
            <CalendarDays className="size-4" aria-hidden="true" />
            {plan.days.length} day{plan.days.length === 1 ? '' : 's'}
            {startDate ? ` · ${formatDate(startDate)} – ${formatDate(addDays(startDate, plan.days.length - 1))}` : ''}
          </li>
          {preferences?.travelers ? (
            <li className="flex items-center gap-1.5">
              <Users className="size-4" aria-hidden="true" /> {preferences.travelers} traveller{preferences.travelers === 1 ? '' : 's'}
            </li>
          ) : null}
          {style ? (
            <li className="flex items-center gap-1.5">
              <Wallet className="size-4" aria-hidden="true" /> {style.label}
            </li>
          ) : null}
        </ul>
        {plan.summary ? <p className="mt-4 max-w-3xl text-sm leading-relaxed text-white/90 sm:text-base">{plan.summary}</p> : null}
        {actions ? <div className="no-print mt-6 flex flex-wrap gap-3">{actions}</div> : null}
      </header>

      <Notice tone="warn">
        Written by {model ? 'Claude (Anthropic)' : 'an AI model'}. Prices, travel times, permits and conditions are <strong>estimates</strong>, not
        quotes: check them before you travel. Only items marked <strong>Bookable on Tripzo</strong> come from Tripzo’s own listings.
      </Notice>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-6">
          {plan.bestTimeNote ? (
            <Notice title="When to go">{plan.bestTimeNote}</Notice>
          ) : null}

          <section aria-labelledby="plan-days">
            <h3 id="plan-days" className="mb-4 text-lg font-extrabold text-[#012438]">
              Day by day
            </h3>
            <ol className="space-y-4">
              {plan.days.map((day, index) => (
                <DayCard
                  key={day.day}
                  day={day}
                  date={startDate ? addDays(startDate, index) : null}
                  currency={currency}
                  hotel={day.stay?.tripzoHotelId ? hotels.get(day.stay.tripzoHotelId) : null}
                />
              ))}
            </ol>
          </section>

          {plan.transportOptions.length ? (
            <Section icon={Route} title="Getting there" tag={<EstimateTag />}>
              <ul className="grid gap-3 sm:grid-cols-2">
                {plan.transportOptions.map((option, index) => {
                  const Icon = MODE_ICONS[option.mode] || Route;
                  const item = inventoryItem(inventory, option.tripzoRef);
                  return (
                    <li key={index} className="rounded-2xl bg-[#F4F8FD] p-4 text-sm">
                      <p className="flex items-center gap-2 font-bold text-[#012438]">
                        <Icon className="size-4 text-[#0193E8]" aria-hidden="true" /> {TRAVEL_MODES[option.mode] || option.mode}
                        {item ? <TripzoTag /> : null}
                      </p>
                      <p className="mt-1 font-semibold text-[#012438]">{option.route}</p>
                      <p className="mt-1 flex flex-wrap gap-x-3 text-[#17202A]/65">
                        {option.hours !== null ? (
                          <span className="inline-flex items-center gap-1">
                            <Clock className="size-3.5" aria-hidden="true" /> {hours(option.hours)}
                          </span>
                        ) : null}
                        {option.costPerPerson !== null ? <span>{estimate(option.costPerPerson, currency)} a person</span> : null}
                      </p>
                      {option.notes ? <p className="mt-2 text-[#17202A]/75">{option.notes}</p> : null}
                      {item ? (
                        <Link href={item.href} className="mt-2 inline-block font-bold text-[#0193E8] underline">
                          See it on Tripzo
                        </Link>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </Section>
          ) : null}

          {plan.permits.length || plan.restrictions.length ? (
            <Section icon={TriangleAlert} title="Permits and restrictions" tag={<EstimateTag />}>
              {plan.permits.length ? (
                <ul className="space-y-3 text-sm">
                  {plan.permits.map((permit, index) => (
                    <li key={index}>
                      <p className="flex flex-wrap justify-between gap-2 font-bold text-[#012438]">
                        <span>{permit.name}</span>
                        {permit.cost !== null ? <span className="tabular-nums">{estimate(permit.cost, currency)}</span> : null}
                      </p>
                      {permit.notes ? <p className="text-[#17202A]/75">{permit.notes}</p> : null}
                    </li>
                  ))}
                </ul>
              ) : null}
              {plan.restrictions.length ? (
                <ul className={cn('list-disc space-y-1.5 pl-5 text-sm text-[#17202A]/80', plan.permits.length && 'mt-4')}>
                  {plan.restrictions.map((item, index) => (
                    <li key={index}>{item}</li>
                  ))}
                </ul>
              ) : null}
            </Section>
          ) : null}

          {plan.tips.length ? (
            <Section icon={Lightbulb} title="Travel tips">
              <ul className="list-disc space-y-1.5 pl-5 text-sm text-[#17202A]/80">
                {plan.tips.map((tip, index) => (
                  <li key={index}>{tip}</li>
                ))}
              </ul>
            </Section>
          ) : null}

          {plan.assumptions.length ? (
            <Section icon={Info} title="What the planner assumed">
              <ul className="list-disc space-y-1.5 pl-5 text-sm text-[#17202A]/80">
                {plan.assumptions.map((item, index) => (
                  <li key={index}>{item}</li>
                ))}
              </ul>
            </Section>
          ) : null}
        </div>

        <aside className="space-y-6 lg:sticky lg:top-24 lg:self-start">
          <BudgetCard plan={plan} totals={totals} />
          <BookableOnTripzo inventory={inventory} origin={plan.origin} destination={plan.destination} />
        </aside>
      </div>
    </div>
  );
}

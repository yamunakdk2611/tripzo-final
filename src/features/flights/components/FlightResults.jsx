'use client';

import { ChevronDown, Plane, SlidersHorizontal } from 'lucide-react';
import { useId, useMemo, useState } from 'react';

import { EmptyState } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { FlightCard } from '@/features/flights/components/FlightCard';
import { CABIN_LABELS } from '@/features/flights/lib/display';
import { formatDuration, formatMoney } from '@/lib/format';
import { cn } from '@/lib/utils';

const PAGE_SIZE = 5;

const DURATIONS = [
  { id: 'lt60', label: 'Under 1 hour', test: (mins) => mins < 60 },
  { id: '60-120', label: '1 to 2 hours', test: (mins) => mins >= 60 && mins < 120 },
  { id: '120-240', label: '2 to 4 hours', test: (mins) => mins >= 120 && mins < 240 },
  { id: 'gte240', label: '4 hours or more', test: (mins) => mins >= 240 },
];

const SORTS = [
  { id: 'cheapest', label: 'Cheapest' },
  { id: 'best', label: 'Best' },
  { id: 'quickest', label: 'Quickest' },
];

const isBookable = (flight) => Boolean(flight.lowestFare);
const minutes = (flight) => (Number(flight.mins) > 0 ? Number(flight.mins) : Infinity);
const price = (flight) => (isBookable(flight) ? flight.lowestFare.price : Infinity);

/** The flight with only the fares in the chosen cabins, and its cheapest bookable fare among them. */
function inCabins(flight, cabins) {
  if (!cabins.length) return flight;
  const fares = flight.fares.filter((fare) => cabins.includes(fare.cabinClass));
  const cheapest = fares.filter((fare) => fare.bookable).sort((a, b) => a.price - b.price)[0];
  return { ...flight, fares, lowestFare: cheapest ? { id: cheapest.id, price: cheapest.price, currency: cheapest.currency } : null };
}

/** Splits the fares in the results into up to three bands so the filter only offers prices that exist. */
function priceBands(flights) {
  const prices = [...new Set(flights.filter(isBookable).map(price))].sort((a, b) => a - b);
  if (!prices.length) return [];
  const currency = flights.find(isBookable).lowestFare.currency;
  if (prices.length < 3) {
    return [{ id: 'all', label: `Up to ${formatMoney(prices.at(-1), currency)}`, test: () => true }];
  }
  const low = prices[Math.floor(prices.length / 3)];
  const high = prices[Math.floor((prices.length * 2) / 3)];
  return [
    { id: 'low', label: `Under ${formatMoney(low, currency)}`, test: (value) => value < low },
    { id: 'mid', label: `${formatMoney(low, currency)} – ${formatMoney(high, currency)}`, test: (value) => value >= low && value < high },
    { id: 'high', label: `${formatMoney(high, currency)} and above`, test: (value) => value >= high },
  ];
}

function sortFlights(flights, sort) {
  const bookable = flights.filter(isBookable);
  const cheapest = Math.min(...bookable.map(price)) || 1;
  const quickest = Math.min(...bookable.map(minutes).filter(Number.isFinite)) || 1;
  const score = (flight) => price(flight) / cheapest + (Number.isFinite(minutes(flight)) ? minutes(flight) / quickest : 2);
  const key = { cheapest: price, quickest: minutes, best: score }[sort];
  return [...flights].sort((a, b) => {
    if (isBookable(a) !== isBookable(b)) return isBookable(a) ? -1 : 1;
    return key(a) - key(b) || price(a) - price(b) || String(a.departsAt).localeCompare(String(b.departsAt));
  });
}

function toggle(list, value) {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

function FilterGroup({ title, children }) {
  const id = useId();
  return (
    <div className="border-t border-[#E2E8F0] pt-4 first:border-t-0 first:pt-0">
      <fieldset aria-labelledby={id}>
        <legend id={id} className="mb-2.5 text-xs font-extrabold uppercase tracking-wide text-[#012438]">
          {title}
        </legend>
        <div className="space-y-1">{children}</div>
      </fieldset>
    </div>
  );
}

function CheckOption({ label, hint, checked, onChange }) {
  return (
    <label className="flex min-h-9 cursor-pointer items-center gap-2.5 rounded-lg px-1.5 text-sm text-[#17202A]/80 hover:bg-[#F7F9FB]">
      <input type="checkbox" checked={checked} onChange={onChange} className="size-4 shrink-0 rounded accent-[#0193E8]" />
      <span className="min-w-0 flex-1 truncate font-semibold">{label}</span>
      {hint ? <span className="shrink-0 text-xs font-semibold text-[#17202A]/50">{hint}</span> : null}
    </label>
  );
}

/**
 * Search results with client-side filters (cabin, airline, duration, price band), sort tabs and
 * "load more". Everything is derived from the flights the API returned for this search.
 * `lockedCabin` restricts a return search to the cabin chosen for the outbound flight.
 */
export function FlightResults({ flights: allFlights, onSelect, lockedCabin = null }) {
  const [sort, setSort] = useState('cheapest');
  const [cabins, setCabins] = useState([]);
  const [airlines, setAirlines] = useState([]);
  const [durations, setDurations] = useState([]);
  const [bands, setBands] = useState([]);
  const [visible, setVisible] = useState(PAGE_SIZE);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const cabinOptions = useMemo(() => {
    const present = new Set(allFlights.flatMap((flight) => flight.fares.map((fare) => fare.cabinClass)));
    return Object.keys(CABIN_LABELS).filter((cabin) => present.has(cabin));
  }, [allFlights]);
  const flights = useMemo(() => {
    const chosen = lockedCabin ? [lockedCabin] : cabins;
    return (
      allFlights
        .map((flight) => inCabins(flight, chosen))
        // With a cabin chosen, a flight priced only in other cabins drops out; a schedule with no fares stays.
        .filter((flight, index) => !chosen.length || flight.fares.length || !allFlights[index].fares.length)
    );
  }, [allFlights, cabins, lockedCabin]);

  const airlineOptions = useMemo(() => {
    const byName = new Map();
    for (const flight of flights) {
      const entry = byName.get(flight.airline) || { name: flight.airline, count: 0, from: Infinity, currency: null };
      entry.count += 1;
      if (isBookable(flight) && price(flight) < entry.from) {
        entry.from = price(flight);
        entry.currency = flight.lowestFare.currency;
      }
      byName.set(flight.airline, entry);
    }
    return [...byName.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [flights]);

  const durationOptions = useMemo(
    () =>
      DURATIONS.map((bucket) => ({ ...bucket, count: flights.filter((flight) => bucket.test(minutes(flight))).length })).filter(
        (bucket) => bucket.count > 0,
      ),
    [flights],
  );

  const bandOptions = useMemo(() => priceBands(flights), [flights]);

  const filtered = useMemo(
    () =>
      flights.filter((flight) => {
        if (airlines.length && !airlines.includes(flight.airline)) return false;
        if (durations.length && !DURATIONS.some((bucket) => durations.includes(bucket.id) && bucket.test(minutes(flight)))) return false;
        if (bands.length) {
          if (!isBookable(flight)) return false;
          if (!bandOptions.some((band) => bands.includes(band.id) && band.test(price(flight)))) return false;
        }
        return true;
      }),
    [flights, airlines, durations, bands, bandOptions],
  );

  const sorted = useMemo(() => sortFlights(filtered, sort), [filtered, sort]);
  const leaders = useMemo(
    () => Object.fromEntries(SORTS.map(({ id }) => [id, sortFlights(filtered, id).find(isBookable) || null])),
    [filtered],
  );

  const activeFilters = cabins.length + airlines.length + durations.length + bands.length;
  const shown = sorted.slice(0, visible);
  const change = (setter) => (value) => {
    setter(value);
    setVisible(PAGE_SIZE);
  };
  const clearFilters = () => {
    setCabins([]);
    setAirlines([]);
    setDurations([]);
    setBands([]);
    setVisible(PAGE_SIZE);
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[16rem_minmax(0,1fr)] lg:items-start">
      <aside aria-label="Filters" className="rounded-2xl bg-white ring-1 ring-[#E2E8F0] lg:sticky lg:top-24">
        <p className="hidden items-center gap-2 px-4 py-3.5 text-sm font-extrabold text-[#012438] lg:flex">
          <SlidersHorizontal className="size-4" aria-hidden="true" />
          Filter by:
          {activeFilters ? <span className="rounded-full bg-tz-accent px-2 py-0.5 text-[11px] text-white">{activeFilters}</span> : null}
        </p>
        <button
          type="button"
          className="flex min-h-12 w-full items-center justify-between gap-3 rounded-2xl px-4 py-3 text-left lg:hidden"
          aria-expanded={filtersOpen}
          aria-controls="flight-filters"
          onClick={() => setFiltersOpen((open) => !open)}
        >
          <span className="inline-flex items-center gap-2 text-sm font-extrabold text-[#012438]">
            <SlidersHorizontal className="size-4" aria-hidden="true" />
            Filter by:
            {activeFilters ? <span className="rounded-full bg-tz-accent px-2 py-0.5 text-[11px] text-white">{activeFilters}</span> : null}
          </span>
          <ChevronDown className={cn('size-4 text-[#012438] transition', filtersOpen && 'rotate-180')} aria-hidden="true" />
        </button>

        <div id="flight-filters" className={cn('space-y-4 px-4 pb-4', !filtersOpen && 'max-lg:hidden')}>
          {cabinOptions.length && !lockedCabin ? (
            <FilterGroup title="Cabin">
              {cabinOptions.map((cabin) => (
                <CheckOption key={cabin} label={CABIN_LABELS[cabin]} checked={cabins.includes(cabin)} onChange={() => change(setCabins)(toggle(cabins, cabin))} />
              ))}
            </FilterGroup>
          ) : null}

          <FilterGroup title="Airlines">
            {airlineOptions.map((option) => (
              <CheckOption
                key={option.name}
                label={option.name}
                hint={Number.isFinite(option.from) ? formatMoney(option.from, option.currency) : `${option.count}`}
                checked={airlines.includes(option.name)}
                onChange={() => change(setAirlines)(toggle(airlines, option.name))}
              />
            ))}
          </FilterGroup>

          {durationOptions.length ? (
            <FilterGroup title="Duration">
              {durationOptions.map((bucket) => (
                <CheckOption
                  key={bucket.id}
                  label={bucket.label}
                  hint={String(bucket.count)}
                  checked={durations.includes(bucket.id)}
                  onChange={() => change(setDurations)(toggle(durations, bucket.id))}
                />
              ))}
            </FilterGroup>
          ) : null}

          {bandOptions.length > 1 ? (
            <FilterGroup title="Price range">
              {bandOptions.map((band) => (
                <CheckOption
                  key={band.id}
                  label={band.label}
                  checked={bands.includes(band.id)}
                  onChange={() => change(setBands)(toggle(bands, band.id))}
                />
              ))}
            </FilterGroup>
          ) : null}

          {activeFilters ? (
            <Button variant="ghost" size="sm" className="w-full" onClick={clearFilters}>
              Clear filters
            </Button>
          ) : null}
        </div>
      </aside>

      <div className="min-w-0 space-y-4">
        <div role="group" aria-label="Sort results" className="grid grid-cols-3 gap-1 rounded-2xl bg-white p-1 ring-1 ring-[#E2E8F0]">
          {SORTS.map(({ id, label }) => {
            const leader = leaders[id];
            const active = sort === id;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={active}
                onClick={() => change(setSort)(id)}
                className={cn(
                  'min-h-14 rounded-xl px-2 py-2 text-center outline-none transition focus-visible:ring-4 focus-visible:ring-[#0193E8]/25 sm:px-4 sm:text-left',
                  active ? 'bg-[#012438] text-white' : 'text-[#012438] hover:bg-[#F7F9FB]',
                )}
              >
                <span className="block text-sm font-extrabold">{label}</span>
                <span className={cn('block truncate text-xs font-semibold', active ? 'text-[#C3DCEB]' : 'text-[#17202A]/55')}>
                  {leader ? (
                    <>
                      {formatMoney(leader.lowestFare.price, leader.lowestFare.currency)}
                      <span className="max-sm:hidden"> · {formatDuration(leader.mins)}</span>
                    </>
                  ) : (
                    'No bookable fares'
                  )}
                </span>
              </button>
            );
          })}
        </div>

        <p className="text-xs font-semibold text-[#17202A]/60" aria-live="polite">
          Showing {Math.min(visible, sorted.length)} of {sorted.length}
          {sorted.length !== flights.length ? ` (${flights.length} before filters)` : ''}
        </p>

        {sorted.length === 0 ? (
          <EmptyState
            icon={Plane}
            title="No flights match these filters"
            description="Clear a filter to see more of this day's flights."
            action={
              <Button variant="outline" onClick={clearFilters}>
                Clear filters
              </Button>
            }
          />
        ) : (
          <ul className="space-y-3">
            {shown.map((flight, index) => (
              <li key={flight.id}>
                <FlightCard
                  flight={flight}
                  highlight={index === 0 && isBookable(flight) ? SORTS.find((item) => item.id === sort).label : null}
                  onSelect={onSelect}
                />
              </li>
            ))}
          </ul>
        )}

        {sorted.length > visible ? (
          <div className="flex justify-center pt-2">
            <Button variant="outline" onClick={() => setVisible((count) => count + PAGE_SIZE)}>
              Load more results
            </Button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

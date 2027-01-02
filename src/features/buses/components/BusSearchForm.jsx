'use client';

import { Search } from 'lucide-react';
import { useMemo, useState } from 'react';

import { Field, Input, Select } from '@/components/common/form';
import { Button } from '@/components/ui/button';
import { MAX_BUS_PASSENGERS } from '@/features/buses/constants';
import { todayInNepal } from '@/lib/format';


/** Valid query from URL/form values, or null. Cities must be a pair that has buses. */
export function busQuery(values) {
  const query = {
    from: String(values.from || '').trim(),
    to: String(values.to || '').trim(),
    date: String(values.date || ''),
    passengers: Math.min(MAX_BUS_PASSENGERS, Math.max(1, Number(values.passengers) || 1)),
    category: ['bus', 'jeep'].includes(values.category) ? values.category : '',
    departureTime: /^([01]\d|2[0-3]):[0-5]\d$/.test(String(values.departureTime || values.time || '')) ? String(values.departureTime || values.time) : '',
  };
  const valid =
    query.from && query.to && query.from.toLowerCase() !== query.to.toLowerCase() && /^\d{4}-\d{2}-\d{2}$/.test(query.date) && query.date >= todayInNepal();
  return valid ? query : null;
}

export function busQueryString(query) {
  const params = new URLSearchParams({ from: query.from, to: query.to, date: query.date, passengers: String(query.passengers) });
  if (query.category) params.set('category', query.category);
  if (query.departureTime) params.set('time', query.departureTime);
  return params.toString();
}

const cityKey = (value) => String(value || '').trim().replace(/\s+/g, ' ').toLowerCase();
const cityLabel = (value) => String(value || '').trim().replace(/\s+/g, ' ');

/** Saved admin routes are offered as locations; dated search results still require an active scheduled departure. */
export function BusSearchForm({ cities, defaultValues = {}, searching = false, onSearch, className }) {
  const [values, setValues] = useState({
    from: defaultValues.from || '',
    to: defaultValues.to || '',
    date: defaultValues.date || todayInNepal(),
    passengers: String(defaultValues.passengers || 1),
    category: defaultValues.category || '',
    departureTime: defaultValues.departureTime || '',
  });
  const [error, setError] = useState('');

  const origins = useMemo(() => {
    const unique = new Map();
    cities.forEach((pair) => {
      const label = cityLabel(pair.fromCity);
      if (label && !unique.has(cityKey(label))) unique.set(cityKey(label), label);
    });
    return [...unique.values()].sort((a, b) => a.localeCompare(b));
  }, [cities]);
  const destinations = useMemo(
    () => {
      const unique = new Map();
      cities.filter((pair) => cityKey(pair.fromCity) === cityKey(values.from)).forEach((pair) => {
        const label = cityLabel(pair.toCity);
        if (label && !unique.has(cityKey(label))) unique.set(cityKey(label), label);
      });
      return [...unique.values()].sort((a, b) => a.localeCompare(b));
    },
    [cities, values.from],
  );

  const set = (name) => (event) => {
    setError('');
    const value = event.target.value;
    setValues((current) => ({ ...current, [name]: value, ...(name === 'from' ? { to: '' } : {}) }));
  };

  function submit(event) {
    event.preventDefault();
    if (!values.from || !values.to) return setError('Choose where you leave from and where you are going.');
    const query = busQuery(values);
    if (!query) return setError('Choose today or a later travel date.');
    onSearch(query);
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      aria-label="Search buses"
      className={className}
    >
      <div className="search-row grid-cols-2 lg:grid-cols-[1.3fr_1.3fr_1fr_0.8fr_0.9fr_1fr_auto]">
        <Field label="From" className="col-span-2 sm:col-span-1">
          <Select value={values.from} onChange={set('from')} disabled={!origins.length}>
            <option value="">{origins.length ? 'Leaving from' : 'No routes yet'}</option>
            {origins.map((city) => (
              <option key={city} value={city}>
                {city}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="To" className="col-span-2 sm:col-span-1">
          <Select value={values.to} onChange={set('to')} disabled={!values.from}>
            <option value="">Going to</option>
            {destinations.map((city) => (
              <option key={city} value={city}>
                {city}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Travel date">
          <Input type="date" min={todayInNepal()} value={values.date} onChange={set('date')} />
        </Field>
        <Field label="Passengers">
          <Select value={values.passengers} onChange={set('passengers')}>
            {Array.from({ length: MAX_BUS_PASSENGERS }, (_, index) => index + 1).map((count) => (
              <option key={count} value={count}>
                {count}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Departure time" hint="Any time if blank">
          <Input type="time" value={values.departureTime} onChange={set('departureTime')} />
        </Field>
        <Field label="Vehicle" className="col-span-2 sm:col-span-1">
          <Select value={values.category} onChange={set('category')}>
            <option value="">Bus or jeep</option>
            <option value="bus">Bus</option>
            <option value="jeep">Jeep</option>
          </Select>
        </Field>
        <div className="search-cell col-span-2 flex p-2.5 sm:col-span-1">
          <Button type="submit" size="lg" variant="accent" className="w-full" loading={searching}>
            <Search /> Search
          </Button>
      </div>
      </div>
      {error ? (
        <p role="alert" className="mt-3 text-sm font-semibold">
          {error}
        </p>
      ) : null}
    </form>
  );
}

'use client';

import { Search } from 'lucide-react';
import { useMemo, useState } from 'react';

import { Field, Input, Select } from '@/components/common/form';
import { Button } from '@/components/ui/button';
import { MAX_BUS_PASSENGERS } from '@/features/buses/constants';
import { todayInNepal } from '@/lib/format';
import { cn } from '@/lib/utils';


/** Valid query from URL/form values, or null. Cities must be a pair that has buses. */
export function busQuery(values) {
  const query = {
    from: String(values.from || '').trim(),
    to: String(values.to || '').trim(),
    date: String(values.date || ''),
    passengers: Math.min(MAX_BUS_PASSENGERS, Math.max(1, Number(values.passengers) || 1)),
    category: ['bus', 'jeep'].includes(values.category) ? values.category : '',
  };
  const valid =
    query.from && query.to && query.from.toLowerCase() !== query.to.toLowerCase() && /^\d{4}-\d{2}-\d{2}$/.test(query.date) && query.date >= todayInNepal();
  return valid ? query : null;
}

export function busQueryString(query) {
  const params = new URLSearchParams({ from: query.from, to: query.to, date: query.date, passengers: String(query.passengers) });
  if (query.category) params.set('category', query.category);
  return params.toString();
}

/** Search by city pair. Only pairs that have upcoming departures are offered. */
export function BusSearchForm({ cities, defaultValues = {}, searching = false, onSearch, className }) {
  const [values, setValues] = useState({
    from: defaultValues.from || '',
    to: defaultValues.to || '',
    date: defaultValues.date || todayInNepal(),
    passengers: String(defaultValues.passengers || 1),
    category: defaultValues.category || '',
  });
  const [error, setError] = useState('');

  const origins = useMemo(() => [...new Set(cities.map((pair) => pair.fromCity))].sort(), [cities]);
  const destinations = useMemo(
    () => [...new Set(cities.filter((pair) => pair.fromCity === values.from).map((pair) => pair.toCity))].sort(),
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
      className={cn('grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_0.9fr_0.7fr_0.7fr_auto] lg:items-start', className)}
    >
      <Field label="From">
        <Select value={values.from} onChange={set('from')} disabled={!origins.length}>
          <option value="">{origins.length ? 'Leaving from' : 'No routes yet'}</option>
          {origins.map((city) => (
            <option key={city} value={city}>
              {city}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="To">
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
      <Field label="Vehicle">
        <Select value={values.category} onChange={set('category')}>
          <option value="">Bus or jeep</option>
          <option value="bus">Bus</option>
          <option value="jeep">Jeep</option>
        </Select>
      </Field>
      <Button type="submit" size="lg" className="h-12 lg:mt-6.5" loading={searching}>
        <Search /> Search
      </Button>
      {error ? (
        <p role="alert" className="text-sm font-semibold text-red-600 sm:col-span-2 lg:col-span-6">
          {error}
        </p>
      ) : null}
    </form>
  );
}

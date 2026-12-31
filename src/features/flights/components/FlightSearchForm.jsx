'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeftRight, Search } from 'lucide-react';
import { useEffect } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';

import { ErrorState } from '@/components/common/states';
import { Field, Input, Select } from '@/components/common/form';
import { Button } from '@/components/ui/button';
import { MAX_SEATED } from '@/features/flights/lib/display';
import { airportLabel } from '@/features/flights/hooks/useAirports';
import { cn } from '@/lib/utils';
import { todayInNepal } from '@/lib/format';
import { useRequest } from '@/hooks/useRequest';
import { flightsService } from '@/features/flights/services/flights';
import { errorMessage } from '@/services/api';

const NEPAL = 'NP';

const schema = z
  .object({
    tripType: z.enum(['one_way', 'round_trip']),
    scope: z.enum(['domestic', 'international']),
    departureMode: z.enum(['any', 'specific']),
    departureTime: z.string(),
    from: z.string().min(1, 'Choose where you fly from'),
    to: z.string().min(1, 'Choose your destination'),
    date: z
      .string()
      .min(1, 'Pick a departure date')
      .refine((value) => value >= todayInNepal(), 'Pick today or a later date'),
    returnDate: z.string(),
    adults: z.number().int().min(1).max(MAX_SEATED),
    children: z.number().int().min(0).max(MAX_SEATED - 1),
    infants: z.number().int().min(0).max(MAX_SEATED),
  })
  .refine((values) => values.from !== values.to, { path: ['to'], message: 'Departure and destination must differ' })
  .refine((values) => values.departureMode === 'any' || /^([01]\d|2[0-3]):[0-5]\d$/.test(values.departureTime), {
    path: ['departureTime'],
    message: 'Enter a time or choose Any Time',
  })
  .refine((values) => values.tripType === 'one_way' || values.returnDate, { path: ['returnDate'], message: 'Pick a return date' })
  .refine((values) => values.tripType === 'one_way' || !values.returnDate || values.returnDate >= values.date, {
    path: ['returnDate'],
    message: 'Return on or after departure',
  })
  .refine((values) => values.adults + values.children <= MAX_SEATED, { path: ['children'], message: `Up to ${MAX_SEATED} seated passengers` })
  .refine((values) => values.infants <= values.adults, { path: ['infants'], message: 'One infant per adult' });

function range(from, to) {
  return Array.from({ length: to - from + 1 }, (_, index) => from + index);
}

function Segmented({ legend, name, value, options, onChange }) {
  return (
    <fieldset className="min-w-0">
      <legend className="sr-only">{legend}</legend>
      <div className="flex flex-wrap gap-x-5">
        {options.map((option) => (
          <label
            key={option.value}
            className={cn(
              'flex min-h-9 cursor-pointer items-center gap-2 text-base text-white',
              value === option.value ? 'font-bold' : 'font-medium',
            )}
          >
            <input type="radio" name={name} value={option.value} checked={value === option.value} onChange={() => onChange(option.value)} className="size-4 shrink-0 cursor-pointer appearance-none rounded-full border-2 border-white checked:border-[5px] focus-visible:outline-white" />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Airports offered for each end of the trip. Domestic = both in Nepal; international = the two in different countries. */
function airportChoices(airports, routes, scope, from) {
  const code = (value) => String(value || '').trim().toUpperCase();
  const country = (value) => String(value || '').trim().toUpperCase();
  const matching = routes.filter((route) => scope === 'domestic'
    ? country(route.fromCountry) === NEPAL && country(route.toCountry) === NEPAL
    : country(route.fromCountry) !== country(route.toCountry));
  const airportByCode = new Map(airports.map((airport) => [code(airport.iata_code), airport]));
  const origins = [...new Set(matching.map((route) => code(route.fromCode)))].map((iata) => airportByCode.get(iata)).filter(Boolean);
  const selectedFrom = code(from);
  const destinationCodes = matching.filter((route) => !selectedFrom || code(route.fromCode) === selectedFrom).map((route) => code(route.toCode));
  const destinations = [...new Set(destinationCodes)].map((code) => airportByCode.get(code)).filter(Boolean);
  return { origins, destinations };
}

export function FlightSearchForm({ airports, defaultValues, searching, onSearch }) {
  const {
    control,
    register,
    handleSubmit,
    getValues,
    setValue,
    formState: { errors },
  } = useForm({ resolver: zodResolver(schema), defaultValues });
  const [tripType, scope, from, to, date, departureMode] = useWatch({ control, name: ['tripType', 'scope', 'from', 'to', 'date', 'departureMode'] });
  const routeRequest = useRequest(() => flightsService.routes(date || undefined), [date]);
  const routes = routeRequest.data || [];
  const { origins, destinations } = airportChoices(airports, routes, scope, from);
  const hasInternational = airports.some((airport) => airport.country_code !== NEPAL);

  useEffect(() => {
    if (routeRequest.loading || routeRequest.error) return;
    if (from && !origins.some((airport) => airport.iata_code === from)) {
      setValue('from', '');
      setValue('to', '');
    } else if (to && from && !destinations.some((airport) => airport.iata_code === to)) {
      setValue('to', '');
    }
  }, [destinations, from, origins, routeRequest.error, routeRequest.loading, setValue, to]);

  function swap() {
    const values = getValues();
    setValue('from', values.to);
    setValue('to', values.from);
  }

  function changeScope(next) {
    setValue('scope', next);
    setValue('from', '');
    setValue('to', '');
  }

  const option = (airport) => (
    <option key={airport.iata_code} value={airport.iata_code}>
      {airportLabel(airport)}
      {airport.country_code !== NEPAL ? ` · ${airport.country_code}` : ''}
    </option>
  );

  return (
    <form
      onSubmit={handleSubmit(onSearch)}
      noValidate
    >
      <div className="mb-2 flex flex-wrap items-center gap-x-8">
        <Segmented
          legend="Trip type"
          name="tripType"
          value={tripType}
          onChange={(value) => setValue('tripType', value)}
          options={[
            { value: 'one_way', label: 'One way' },
            { value: 'round_trip', label: 'Round trip' },
          ]}
        />
        {hasInternational ? (
          <Segmented
            legend="Domestic or international"
            name="scope"
            value={scope}
            onChange={changeScope}
            options={[
              { value: 'domestic', label: 'Within Nepal' },
              { value: 'international', label: 'International' },
            ]}
          />
        ) : null}
        <Segmented
          legend="Departure time preference"
          name="departureMode"
          value={departureMode}
          onChange={(value) => setValue('departureMode', value, { shouldValidate: true })}
          options={[
            { value: 'any', label: 'Any Time' },
            { value: 'specific', label: 'Near a time' },
          ]}
        />
      </div>

      {routeRequest.error ? <ErrorState className="mb-4" message={errorMessage(routeRequest.error)} onRetry={routeRequest.reload} /> : null}
      <div
        className={cn(
          'search-row grid-cols-2',
          tripType === 'round_trip'
            ? 'md:grid-cols-6 xl:grid-cols-[2.8fr_1fr_1fr_1.2fr_0.85fr_0.9fr_0.95fr_auto]'
            : 'md:grid-cols-5 xl:grid-cols-[3fr_1.05fr_1.25fr_0.85fr_0.9fr_0.95fr_auto]',
        )}
      >
        <div className="swap-pair relative col-span-full grid gap-px sm:grid-cols-2 xl:col-span-1">
          <Field label="From" error={errors.from?.message}>
            <Select
              invalid={!!errors.from}
              disabled={routeRequest.loading || !origins.length}
              {...register('from', { onChange: () => setValue('to', '') })}
            >
              <option value="">{routeRequest.loading ? 'Loading routes' : origins.length ? 'Select airport' : 'No routes for this date'}</option>
              {origins.map(option)}
            </Select>
          </Field>

          <Button
            type="button"
            variant="light"
            size="icon"
            className="absolute right-3 top-1/2 z-10 size-9 -translate-y-1/2 rounded-full max-sm:[&_svg]:rotate-90 sm:left-1/2 sm:right-auto sm:-translate-x-1/2"
            onClick={swap}
            aria-label="Swap departure and destination"
          >
            <ArrowLeftRight />
          </Button>

          <Field label="To" error={errors.to?.message}>
            <Select invalid={!!errors.to} disabled={!from || routeRequest.loading || !destinations.length} {...register('to')}>
              <option value="">{routeRequest.loading ? 'Loading routes' : 'Select airport'}</option>
              {destinations.map(option)}
            </Select>
          </Field>
        </div>

        <Field label="Departure" error={errors.date?.message}>
          <Input type="date" min={todayInNepal()} invalid={!!errors.date} {...register('date')} />
        </Field>
        {tripType === 'round_trip' ? (
          <Field label="Return" error={errors.returnDate?.message}>
            <Input type="date" min={date || todayInNepal()} invalid={!!errors.returnDate} {...register('returnDate')} />
          </Field>
        ) : null}
        <Field label="Time at departure airport" error={errors.departureTime?.message}>
          <Input
            type="time"
            step="60"
            disabled={departureMode === 'any'}
            invalid={!!errors.departureTime}
            {...register('departureTime')}
          />
        </Field>
        <Field label="Adults (12+)" className={tripType === 'round_trip' ? 'max-md:col-span-2' : undefined} error={errors.adults?.message}>
          <Select {...register('adults', { valueAsNumber: true })}>
            {range(1, MAX_SEATED).map((count) => (
              <option key={count} value={count}>
                {count}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Children (2–11)" error={errors.children?.message}>
          <Select invalid={!!errors.children} {...register('children', { valueAsNumber: true })}>
            {range(0, MAX_SEATED - 1).map((count) => (
              <option key={count} value={count}>
                {count}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Infants (under 2)" error={errors.infants?.message}>
          <Select invalid={!!errors.infants} {...register('infants', { valueAsNumber: true })}>
            {range(0, MAX_SEATED).map((count) => (
              <option key={count} value={count}>
                {count}
              </option>
            ))}
          </Select>
        </Field>
        <div className="search-cell col-span-full flex p-2.5 xl:col-span-1">
          <Button type="submit" size="lg" variant="accent" className="w-full" loading={searching}>
            <Search />
            Search flights
          </Button>
        </div>
      </div>
      <p className="mt-3 text-sm text-haze">Infants sit on an adult’s lap. Ages count on the day of travel.</p>
    </form>
  );
}

'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeftRight, Search } from 'lucide-react';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';

import { Field, Input, Select } from '@/components/common/form';
import { Button } from '@/components/ui/button';
import { MAX_SEATED } from '@/features/flights/lib/display';
import { airportLabel } from '@/features/flights/hooks/useAirports';
import { cn } from '@/lib/utils';
import { todayInNepal } from '@/lib/format';

const NEPAL = 'NP';

const schema = z
  .object({
    tripType: z.enum(['one_way', 'round_trip']),
    scope: z.enum(['domestic', 'international']),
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
      <div className="inline-flex rounded-full bg-[#F1F5F9] p-1">
        {options.map((option) => (
          <label
            key={option.value}
            className={cn(
              'cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-extrabold transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[#0193E8] sm:px-4 sm:text-sm',
              value === option.value ? 'bg-white text-[#012438] shadow-sm' : 'text-[#17202A]/60 hover:text-[#012438]',
            )}
          >
            <input type="radio" name={name} value={option.value} checked={value === option.value} onChange={() => onChange(option.value)} className="sr-only" />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Airports offered for each end of the trip. Domestic = both in Nepal; international = the two in different countries. */
function airportChoices(airports, scope, from) {
  if (scope === 'domestic') {
    const nepal = airports.filter((airport) => airport.country_code === NEPAL);
    return { origins: nepal, destinations: nepal };
  }
  const origin = airports.find((airport) => airport.iata_code === from);
  return {
    origins: airports,
    destinations: origin ? airports.filter((airport) => airport.country_code !== origin.country_code) : airports,
  };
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
  const [tripType, scope, from, date] = useWatch({ control, name: ['tripType', 'scope', 'from', 'date'] });
  const { origins, destinations } = airportChoices(airports, scope, from);
  const hasInternational = airports.some((airport) => airport.country_code !== NEPAL);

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
      className="rounded-3xl bg-white p-4 text-[#17202A] shadow-[0_30px_70px_-34px_rgba(1,36,56,0.75)] ring-1 ring-[#E2E8F0]/60 sm:p-6"
    >
      <div className="mb-4 flex flex-wrap items-center gap-3">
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
      </div>

      <div className="grid gap-4 md:grid-cols-[1fr_auto_1fr]">
        <Field label="From" error={errors.from?.message}>
          <Select invalid={!!errors.from} {...register('from')}>
            <option value="">Select airport</option>
            {origins.map(option)}
          </Select>
        </Field>

        <div className="flex justify-center md:pt-7">
          <Button type="button" variant="outline" size="icon" onClick={swap} aria-label="Swap departure and destination">
            <ArrowLeftRight />
          </Button>
        </div>

        <Field label="To" error={errors.to?.message}>
          <Select invalid={!!errors.to} {...register('to')}>
            <option value="">Select airport</option>
            {destinations.map(option)}
          </Select>
        </Field>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_0.8fr_0.8fr_0.8fr_auto] lg:items-start">
        <Field label="Departure" error={errors.date?.message}>
          <Input type="date" min={todayInNepal()} invalid={!!errors.date} {...register('date')} />
        </Field>
        {tripType === 'round_trip' ? (
          <Field label="Return" error={errors.returnDate?.message}>
            <Input type="date" min={date || todayInNepal()} invalid={!!errors.returnDate} {...register('returnDate')} />
          </Field>
        ) : (
          <div className="hidden lg:block" aria-hidden="true" />
        )}
        <Field label="Adults (12+)" error={errors.adults?.message}>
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
        <Button type="submit" size="lg" className="h-12 sm:col-span-2 lg:col-span-1 lg:mt-6.5" loading={searching}>
          <Search />
          Search flights
        </Button>
      </div>
      <p className="mt-3 text-xs text-[#17202A]/60">Infants sit on an adult’s lap. Ages count on the day of travel.</p>
    </form>
  );
}

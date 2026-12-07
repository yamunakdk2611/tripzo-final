'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeftRight, Search } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import { Field, Select, Input } from '@/components/common/form';
import { Button } from '@/components/ui/button';
import { airportLabel } from '@/features/flights/hooks/useAirports';
import { pluralize, todayInNepal } from '@/lib/format';

const schema = z
  .object({
    from: z.string().min(1, 'Choose where you fly from'),
    to: z.string().min(1, 'Choose your destination'),
    date: z
      .string()
      .min(1, 'Pick a travel date')
      .refine((value) => value >= todayInNepal(), 'Pick today or a later date'),
    passengers: z.number({ invalid_type_error: 'Choose passengers' }).int().min(1).max(6),
  })
  .refine((values) => values.from !== values.to, {
    path: ['to'],
    message: 'Departure and destination must differ',
  });

export function FlightSearchForm({ airports, defaultValues, searching, onSearch }) {
  const {
    register,
    handleSubmit,
    getValues,
    setValue,
    formState: { errors },
  } = useForm({ resolver: zodResolver(schema), defaultValues });

  function swap() {
    const { from, to } = getValues();
    setValue('from', to);
    setValue('to', from);
  }

  return (
    <form
      onSubmit={handleSubmit(onSearch)}
      noValidate
      className="rounded-3xl bg-white p-4 text-[#020522] shadow-[0_24px_60px_-28px_rgba(1,36,56,0.7)] sm:p-6"
    >
      <div className="grid gap-4 lg:grid-cols-[1fr_auto_1fr_11rem_8rem] lg:items-start">
        <Field label="From" error={errors.from?.message}>
          <Select invalid={!!errors.from} {...register('from')}>
            <option value="">Select airport</option>
            {airports.map((airport) => (
              <option key={airport.iata_code} value={airport.iata_code}>
                {airportLabel(airport)}
              </option>
            ))}
          </Select>
        </Field>

        <div className="flex justify-center lg:pt-7">
          <Button type="button" variant="outline" size="icon" onClick={swap} aria-label="Swap departure and destination">
            <ArrowLeftRight />
          </Button>
        </div>

        <Field label="To" error={errors.to?.message}>
          <Select invalid={!!errors.to} {...register('to')}>
            <option value="">Select airport</option>
            {airports.map((airport) => (
              <option key={airport.iata_code} value={airport.iata_code}>
                {airportLabel(airport)}
              </option>
            ))}
          </Select>
        </Field>

        <Field label="Date" error={errors.date?.message}>
          <Input type="date" min={todayInNepal()} invalid={!!errors.date} {...register('date')} />
        </Field>

        <Field label="Passengers" error={errors.passengers?.message}>
          <Select {...register('passengers', { valueAsNumber: true })}>
            {[1, 2, 3, 4, 5, 6].map((count) => (
              <option key={count} value={count}>
                {pluralize(count, 'adult')}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      <Button type="submit" variant="accent" size="lg" className="mt-5 w-full sm:w-auto" loading={searching}>
        <Search />
        Search flights
      </Button>
    </form>
  );
}

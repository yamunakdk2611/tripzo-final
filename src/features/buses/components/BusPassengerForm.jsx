'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import { Field, Input, Select } from '@/components/common/form';
import { Button } from '@/components/ui/button';

const PHONE = /^\+?[0-9 ()-]{7,20}$/;

const schema = z.object({
  contactName: z.string().trim().min(2, 'Enter the contact name').max(180, 'Use 180 characters or fewer'),
  contactEmail: z.string().trim().email('Enter a valid email').max(254),
  contactPhone: z.string().trim().regex(PHONE, 'Enter a valid phone number, e.g. 98XXXXXXXX'),
  passengers: z.array(
    z.object({
      seat: z.string(),
      fullName: z.string().trim().min(2, 'Enter the full name').max(180, 'Use 180 characters or fewer'),
      age: z.number({ invalid_type_error: 'Enter an age' }).int('Use whole years').min(0, 'Enter a valid age').max(120, 'Enter a valid age'),
      gender: z.enum(['', 'male', 'female', 'other']),
    }),
  ),
});

/** Contact details plus one block per chosen seat. Values come back cleaned for the API. */
export function BusPassengerForm({ seats, customer, defaultValues, onBack, onSubmit }) {
  const previous = new Map((defaultValues?.passengers || []).map((passenger) => [passenger.seat, passenger]));
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      contactName: defaultValues?.contactName ?? customer.fullName ?? '',
      contactEmail: defaultValues?.contactEmail ?? customer.email ?? '',
      contactPhone: defaultValues?.contactPhone ?? '',
      passengers: seats.map((seat, index) => ({
        seat,
        fullName: previous.get(seat)?.fullName ?? (index === 0 ? customer.fullName ?? '' : ''),
        age: previous.get(seat)?.age ?? undefined,
        gender: previous.get(seat)?.gender ?? '',
      })),
    },
  });

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-6">
      <fieldset className="rounded-3xl bg-white p-5 ring-1 ring-[#E2E8F0] sm:p-6">
        <legend className="sr-only">Contact details</legend>
        <h2 className="text-lg font-extrabold text-[#012438]">Contact details</h2>
        <p className="mt-1 text-sm text-[#17202A]/65">We show these on the ticket so the operator can reach you.</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="Full name" error={errors.contactName?.message}>
            <Input autoComplete="name" invalid={!!errors.contactName} {...register('contactName')} />
          </Field>
          <Field label="Mobile number" error={errors.contactPhone?.message}>
            <Input type="tel" autoComplete="tel" inputMode="tel" placeholder="98XXXXXXXX" invalid={!!errors.contactPhone} {...register('contactPhone')} />
          </Field>
          <Field label="Email" error={errors.contactEmail?.message} className="sm:col-span-2">
            <Input type="email" autoComplete="email" invalid={!!errors.contactEmail} {...register('contactEmail')} />
          </Field>
        </div>
      </fieldset>

      {seats.map((seat, index) => {
        const fieldErrors = errors.passengers?.[index];
        return (
          <fieldset key={seat} className="rounded-3xl bg-white p-5 ring-1 ring-[#E2E8F0] sm:p-6">
            <legend className="sr-only">Passenger in seat {seat}</legend>
            <h2 className="flex items-center gap-2 text-lg font-extrabold text-[#012438]">
              Passenger {index + 1}
              <span className="rounded-full bg-tz-accent/10 px-2.5 py-0.5 text-xs font-extrabold text-tz-accent-strong">Seat {seat}</span>
            </h2>
            <input type="hidden" {...register(`passengers.${index}.seat`)} />
            <div className="mt-4 grid gap-4 sm:grid-cols-[2fr_1fr_1fr]">
              <Field label="Full name" error={fieldErrors?.fullName?.message}>
                <Input autoComplete="off" invalid={!!fieldErrors?.fullName} {...register(`passengers.${index}.fullName`)} />
              </Field>
              <Field label="Age" error={fieldErrors?.age?.message}>
                <Input type="number" inputMode="numeric" min={0} max={120} invalid={!!fieldErrors?.age} {...register(`passengers.${index}.age`, { valueAsNumber: true })} />
              </Field>
              <Field label="Gender (optional)">
                <Select {...register(`passengers.${index}.gender`)}>
                  <option value="">Prefer not to say</option>
                  <option value="female">Female</option>
                  <option value="male">Male</option>
                  <option value="other">Other</option>
                </Select>
              </Field>
            </div>
          </fieldset>
        );
      })}

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
        <Button type="button" variant="outline" onClick={onBack}>
          Change seats
        </Button>
        <Button type="submit" variant="accent" size="lg">
          Review booking
        </Button>
      </div>
    </form>
  );
}

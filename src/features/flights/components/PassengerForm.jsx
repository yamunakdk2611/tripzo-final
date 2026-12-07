'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';

import { Field, Input } from '@/components/common/form';
import { Notice } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { flightsService } from '@/features/flights/services/flights';
import { formatMoney } from '@/lib/format';
import { errorMessage } from '@/services/api';

const passengerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(3, 'Enter the full name')
    .refine((value) => value.split(/\s+/).length >= 2, 'Enter first and last name as on the ID'),
  email: z.string().trim().email('Enter a valid email'),
  phone: z.string().trim().regex(/^\+?[0-9 ()-]{7,20}$/, 'Enter a valid phone number'),
  doc: z.string().trim().min(5, 'Enter a passport or citizenship number').max(40, 'Too long'),
});

const schema = z.object({ passengers: z.array(passengerSchema).min(1) });

/** Mounted fresh each time the dialog opens, so the idempotency key is unique per attempt. */
export function PassengerForm({ flight, query, customer, onBooked }) {
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const [submitError, setSubmitError] = useState('');

  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      passengers: Array.from({ length: query.passengers }, (_, index) => ({
        name: index === 0 ? customer?.fullName || '' : '',
        email: index === 0 ? customer?.email || '' : '',
        phone: '',
        doc: '',
      })),
    },
  });
  const { fields } = useFieldArray({ control, name: 'passengers' });

  const total = Number(flight.price) * query.passengers;

  async function onSubmit(values) {
    setSubmitError('');
    try {
      const booking = await flightsService.createBooking(
        {
          source: 'database',
          from: query.from,
          to: query.to,
          date: query.date,
          flightId: String(flight.id),
          fareId: String(flight.fareId),
          passengers: values.passengers,
        },
        idempotencyKey,
      );
      toast.success('Demo booking created. Complete the demo payment to confirm it.');
      onBooked(booking.reference);
    } catch (error) {
      const message = errorMessage(error);
      setSubmitError(message);
      toast.error(message);
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-6">
      <div className="rounded-2xl bg-[#EEF4F9] p-4 text-sm">
        <p className="font-extrabold text-[#12326B]">
          {flight.airline} {flight.flightNumber} · {flight.fromCode} → {flight.toCode}
        </p>
        <p className="mt-1 text-[#020522]/70">
          {flight.dep} – {flight.arr} · estimated total {formatMoney(total, flight.currency)}. The server re-checks the fare and
          calculates the final amount.
        </p>
      </div>

      {fields.map((field, index) => {
        const fieldErrors = errors.passengers?.[index] || {};
        return (
          <fieldset key={field.id} className="space-y-4">
            <legend className="mb-3 text-sm font-extrabold text-[#12326B]">Passenger {index + 1} (adult)</legend>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Full name" error={fieldErrors.name?.message} className="sm:col-span-2">
                <Input autoComplete="name" invalid={!!fieldErrors.name} {...register(`passengers.${index}.name`)} />
              </Field>
              <Field label="Email" error={fieldErrors.email?.message}>
                <Input type="email" autoComplete="email" invalid={!!fieldErrors.email} {...register(`passengers.${index}.email`)} />
              </Field>
              <Field label="Phone" error={fieldErrors.phone?.message}>
                <Input type="tel" autoComplete="tel" placeholder="+977 98…" invalid={!!fieldErrors.phone} {...register(`passengers.${index}.phone`)} />
              </Field>
              <Field label="Passport or citizenship number" error={fieldErrors.doc?.message} className="sm:col-span-2">
                <Input invalid={!!fieldErrors.doc} {...register(`passengers.${index}.doc`)} />
              </Field>
            </div>
          </fieldset>
        );
      })}

      <Notice tone="warn" title="This is a demo booking">
        Contact and ID details are checked but not stored. No payment is taken and the confirmation is not an airline ticket.
      </Notice>

      {submitError ? <Notice tone="danger">{submitError}</Notice> : null}

      <Button type="submit" variant="accent" size="lg" className="w-full" loading={isSubmitting}>
        Create demo booking
      </Button>
    </form>
  );
}

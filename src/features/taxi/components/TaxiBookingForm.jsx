'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';

import { Field, Input, Select } from '@/components/common/form';
import { LoadingState, Notice } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { taxiService } from '@/features/taxi/services/taxi';
import { useRequest } from '@/hooks/useRequest';
import { formatMoney, nowTimeInNepal, pluralize, todayInNepal } from '@/lib/format';
import { errorMessage } from '@/services/api';

const schema = z
  .object({
    vehicleTypeId: z.number().int(),
    pickupDate: z.string().min(1, 'Pick a date').refine((value) => value >= todayInNepal(), 'Pick today or a later date'),
    pickupTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Pick a pickup time'),
    passengers: z.number().int().min(1),
    contactPhone: z.string().trim().regex(/^\+?[0-9 ()-]{7,20}$/, 'Enter a valid phone number'),
    pickupNote: z.string().trim().max(500, 'Use 500 characters or fewer'),
    paymentMethod: z.enum(['cash', 'online']),
  })
  .refine((values) => values.pickupDate !== todayInNepal() || values.pickupTime > nowTimeInNepal(), {
    path: ['pickupTime'],
    message: 'Pick a time later than now',
  });

function RideForm({ route, options, customer, onBooked }) {
  const [submitError, setSubmitError] = useState('');
  // Stays true after success so the button can't create a second booking while the page changes.
  const [booked, setBooked] = useState(false);
  // Reused when the same details are retried, so a lost response can't create two rides.
  const [attempt, setAttempt] = useState({ payload: '', key: '' });
  const {
    register,
    handleSubmit,
    control,
    getValues,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      vehicleTypeId: options[0].vehicleTypeId,
      pickupDate: todayInNepal(),
      pickupTime: '',
      passengers: 1,
      contactPhone: customer.phone || '',
      pickupNote: '',
      paymentMethod: 'cash',
    },
  });
  const vehicleTypeId = useWatch({ control, name: 'vehicleTypeId' });
  const paymentMethod = useWatch({ control, name: 'paymentMethod' });
  const vehicle = options.find((option) => option.vehicleTypeId === vehicleTypeId) || options[0];

  async function onSubmit({ pickupNote, ...values }) {
    setSubmitError('');
    const payload = { routeId: route.id, ...values, ...(pickupNote ? { pickupNote } : {}), when: 'later' };
    const fingerprint = JSON.stringify(payload);
    const key = attempt.payload === fingerprint ? attempt.key : crypto.randomUUID();
    setAttempt({ payload: fingerprint, key });
    try {
      const booking = await taxiService.request(payload, key);
      toast.success(payload.paymentMethod === 'online' ? 'Taxi request created. Continue to online payment.' : 'Taxi booked. Pay the driver in cash.');
      setBooked(true);
      onBooked(booking.bookingReference);
    } catch (error) {
      const message = errorMessage(error);
      setSubmitError(message);
      toast.error(message);
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
      <Field
        label="Vehicle"
        error={errors.vehicleTypeId?.message}
        hint={[vehicle.description, vehicle.luggageCapacity ? `Space for ${pluralize(vehicle.luggageCapacity, 'bag')}` : null].filter(Boolean).join(' · ')}
      >
        <Select
          {...register('vehicleTypeId', {
            valueAsNumber: true,
            // A smaller vehicle can't keep a larger group than the passenger list now offers.
            onChange: (event) => {
              const next = options.find((option) => option.vehicleTypeId === Number(event.target.value));
              if (next && getValues('passengers') > next.passengerCapacity) setValue('passengers', next.passengerCapacity);
            },
          })}
        >
          {options.map((option) => (
            <option key={option.vehicleTypeId} value={option.vehicleTypeId}>
              {option.name} · up to {option.passengerCapacity} · {formatMoney(option.total, option.currency)}
            </option>
          ))}
        </Select>
      </Field>
      <div className="grid gap-4 min-[420px]:grid-cols-2">
        <Field label="Pickup date" error={errors.pickupDate?.message}>
          <Input type="date" min={todayInNepal()} invalid={!!errors.pickupDate} {...register('pickupDate')} />
        </Field>
        <Field label="Pickup time" error={errors.pickupTime?.message} hint="At least 15 minutes from now.">
          <Input type="time" invalid={!!errors.pickupTime} {...register('pickupTime')} />
        </Field>
      </div>
      <Field label="Passengers" error={errors.passengers?.message}>
        <Select {...register('passengers', { valueAsNumber: true })}>
          {Array.from({ length: vehicle.passengerCapacity }, (_, index) => index + 1).map((count) => (
            <option key={count} value={count}>
              {count}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Phone" error={errors.contactPhone?.message} hint="The driver will call this number.">
        <Input type="tel" autoComplete="tel" placeholder="+977 98…" invalid={!!errors.contactPhone} {...register('contactPhone')} />
      </Field>
      <Field label="Payment method">
        <Select {...register('paymentMethod')}>
          <option value="cash">Cash to the driver</option>
          <option value="online">Pay online with eSewa or Khalti</option>
        </Select>
      </Field>
      <Field label="Note for the driver (optional)" error={errors.pickupNote?.message}>
        <Input maxLength={500} placeholder="Terminal, landmark or flight number" invalid={!!errors.pickupNote} {...register('pickupNote')} />
      </Field>

      <p className="flex items-baseline justify-between gap-4 border-t border-line pt-4 text-sm text-ink/70">
        {paymentMethod === 'online' ? 'Total, paid online after the request' : 'Total, paid to the driver in cash'}
        <span className="text-2xl font-bold text-navy">{formatMoney(vehicle.total, vehicle.currency)}</span>
      </p>
      {submitError ? <Notice tone="danger">{submitError}</Notice> : null}

      <Button type="submit" variant="accent" size="lg" className="w-full" loading={isSubmitting || booked}>
        Book this taxi
      </Button>
    </form>
  );
}

/** Loads the vehicles and exact totals for a route, then takes the pickup details. */
export function TaxiBookingForm({ route, customer, onBooked }) {
  const { data, error, loading, reload } = useRequest(() => taxiService.quote({ routeId: route.id }), [route.id]);

  if (loading) return <LoadingState rows={2} label="Getting the fare" />;
  if (error || !data.options.length) {
    return (
      <Notice tone="warn" title="This route can’t be booked online yet">
        <p>{error ? errorMessage(error) : 'No vehicle is available for this route.'}</p>
        <Button variant="outline" size="sm" className="mt-3" onClick={reload}>
          Check again
        </Button>
      </Notice>
    );
  }
  return <RideForm route={route} options={data.options} customer={customer} onBooked={onBooked} />;
}

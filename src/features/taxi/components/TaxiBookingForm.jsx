'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';

import { Field, Input, Select } from '@/components/common/form';
import { Notice } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { taxiService } from '@/features/taxi/services/taxi';
import { formatMoney, nowTimeInNepal, todayInNepal } from '@/lib/format';
import { errorMessage } from '@/services/api';

function buildSchema(maxPassengers) {
  return z
    .object({
      pickupDate: z.string().min(1, 'Pick a date').refine((value) => value >= todayInNepal(), 'Pick today or a later date'),
      pickupTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Pick a pickup time'),
      passengers: z.number().int().min(1).max(maxPassengers, `This vehicle seats up to ${maxPassengers}`),
      customerName: z.string().trim().min(2, 'Enter your name').max(180, 'Use 180 characters or fewer'),
      customerPhone: z.string().trim().regex(/^\+?[0-9 ()-]{7,20}$/, 'Enter a valid phone number'),
    })
    .refine((values) => values.pickupDate !== todayInNepal() || values.pickupTime > nowTimeInNepal(), {
      path: ['pickupTime'],
      message: 'Pick a time later than now',
    });
}

export function TaxiBookingForm({ route, customer, onBooked }) {
  const [submitError, setSubmitError] = useState('');
  // Stays true after success so the button can't create a second booking while the page changes.
  const [booked, setBooked] = useState(false);
  const schema = useMemo(() => buildSchema(route.maxPassengers), [route.maxPassengers]);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      pickupDate: todayInNepal(),
      pickupTime: '',
      passengers: 1,
      customerName: customer?.fullName || '',
      customerPhone: '',
    },
  });

  async function onSubmit(values) {
    setSubmitError('');
    try {
      const booking = await taxiService.book({ routeId: route.id, ...values, paymentMethod: 'cash' });
      toast.success('Taxi booked. Pay the driver in cash.');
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
      <div className="rounded-2xl bg-[#E8F4FD] p-4">
        <p className="font-extrabold text-[#012438]">
          {route.pickupLocation} → {route.destination}
        </p>
        <p className="mt-1 text-2xl font-extrabold text-[#012438]">{formatMoney(route.fare, route.currency)}</p>
        <p className="text-xs font-semibold text-[#17202A]/60">Fixed fare for the whole vehicle · {route.vehicleType}</p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Pickup date" error={errors.pickupDate?.message}>
          <Input type="date" min={todayInNepal()} invalid={!!errors.pickupDate} {...register('pickupDate')} />
        </Field>
        <Field label="Pickup time" error={errors.pickupTime?.message}>
          <Input type="time" invalid={!!errors.pickupTime} {...register('pickupTime')} />
        </Field>
      </div>
      <Field label="Passengers" error={errors.passengers?.message}>
        <Select {...register('passengers', { valueAsNumber: true })}>
          {Array.from({ length: route.maxPassengers }, (_, index) => index + 1).map((count) => (
            <option key={count} value={count}>
              {count}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Your name" error={errors.customerName?.message}>
        <Input autoComplete="name" invalid={!!errors.customerName} {...register('customerName')} />
      </Field>
      <Field label="Phone" error={errors.customerPhone?.message} hint="The driver will call this number.">
        <Input type="tel" autoComplete="tel" placeholder="+977 98…" invalid={!!errors.customerPhone} {...register('customerPhone')} />
      </Field>

      <Notice>Pay the driver in cash. Online payment isn’t available yet.</Notice>
      {submitError ? <Notice tone="danger">{submitError}</Notice> : null}

      <Button type="submit" variant="accent" size="lg" className="w-full" loading={isSubmitting || booked}>
        Book this taxi
      </Button>
    </form>
  );
}

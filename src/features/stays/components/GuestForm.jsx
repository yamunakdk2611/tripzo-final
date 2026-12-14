'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';

import { Field, Input } from '@/components/common/form';
import { Notice } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { staysService } from '@/features/stays/services/stays';
import { formatDate, formatMoney, pluralize } from '@/lib/format';
import { errorMessage } from '@/services/api';

const schema = z.object({
  guestName: z.string().trim().min(2, 'Enter the guest name').max(180, 'Use 180 characters or fewer'),
  guestEmail: z.string().trim().email('Enter a valid email'),
  guestPhone: z.string().trim().regex(/^\+?[0-9 ()-]{7,20}$/, 'Enter a valid phone number'),
});

export function GuestForm({ hotel, room, stay, customer, onReserved }) {
  const [submitError, setSubmitError] = useState('');
  // Stays true after success so the button can't create a second booking while the page changes.
  const [booked, setBooked] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { guestName: customer?.fullName || '', guestEmail: customer?.email || '', guestPhone: '' },
  });

  async function onSubmit(values) {
    setSubmitError('');
    try {
      const reservation = await staysService.reserve({
        hotelId: hotel.id,
        roomId: room.id,
        ...values,
        checkIn: stay.checkIn,
        checkOut: stay.checkOut,
        guests: stay.guests,
        rooms: stay.rooms,
        paymentMethod: 'cash',
      });
      toast.success('Reservation confirmed. Pay at the hotel.');
      setBooked(true);
      onReserved(reservation.bookingReference);
    } catch (error) {
      const message = errorMessage(error);
      setSubmitError(message);
      toast.error(message);
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
      <div className="rounded-2xl bg-[#E8F4FD] p-4 text-sm">
        <p className="font-extrabold text-[#012438]">
          {hotel.name} · {room.roomName}
        </p>
        <p className="mt-1 text-[#17202A]/70">
          {formatDate(stay.checkIn)} → {formatDate(stay.checkOut)} · {pluralize(room.nights, 'night')} ·{' '}
          {pluralize(stay.rooms, 'room')} · {pluralize(stay.guests, 'guest')}
        </p>
        <p className="mt-2 text-base font-extrabold text-[#012438]">{formatMoney(room.totalPrice, room.currency)}</p>
      </div>

      <Field label="Guest name" error={errors.guestName?.message}>
        <Input autoComplete="name" invalid={!!errors.guestName} {...register('guestName')} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Email" error={errors.guestEmail?.message}>
          <Input type="email" autoComplete="email" invalid={!!errors.guestEmail} {...register('guestEmail')} />
        </Field>
        <Field label="Phone" error={errors.guestPhone?.message}>
          <Input type="tel" autoComplete="tel" placeholder="+977 98…" invalid={!!errors.guestPhone} {...register('guestPhone')} />
        </Field>
      </div>

      <Notice title="Pay at the hotel">
        Online payment isn’t available. Your room is held and you pay in cash when you arrive. The total is calculated by the server
        from the hotel’s current rate.
      </Notice>
      {submitError ? <Notice tone="danger">{submitError}</Notice> : null}

      <Button type="submit" variant="accent" size="lg" className="w-full" loading={isSubmitting || booked}>
        Reserve room
      </Button>
    </form>
  );
}

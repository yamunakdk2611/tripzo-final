'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Search } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import { Container } from '@/components/common/Container';
import { Field, Input } from '@/components/common/form';
import { Button } from '@/components/ui/button';
import { bookingPath } from '@/lib/references';

const schema = z.object({
  reference: z
    .string()
    .trim()
    .min(1, 'Enter your booking reference')
    .refine((value) => bookingPath(value) !== null, {
      message:
        'That isn’t a Tripzo reference. Flights look like TZ-DEMO-…, hotels HTL-…, taxis TAX-… and buses BUS-…, followed by letters A–F and digits.',
    }),
});

export default function FindBookingPage() {
  const router = useRouter();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting, isSubmitSuccessful },
  } = useForm({ resolver: zodResolver(schema), defaultValues: { reference: '' } });

  function onSubmit({ reference }) {
    router.push(bookingPath(reference));
  }

  return (
    <Container className="max-w-xl py-14 sm:py-20">
      <h1 className="text-3xl font-extrabold tracking-tight text-[#012438]">Find your booking</h1>
      <p className="mt-2 text-[#17202A]/70">Enter the reference from your confirmation. It works for flights, hotels, taxis and buses. Flight itineraries and bus tickets open only after you sign in to the account that booked them.</p>
      <form onSubmit={handleSubmit(onSubmit)} className="mt-8 space-y-4" noValidate>
        <Field label="Booking reference" error={errors.reference?.message}>
          <Input
            placeholder="TZ-DEMO-…, HTL-…, TAX-… or BUS-…"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            invalid={!!errors.reference}
            {...register('reference')}
          />
        </Field>
        <Button type="submit" variant="accent" size="lg" className="w-full sm:w-auto" loading={isSubmitting || isSubmitSuccessful}>
          <Search /> Find booking
        </Button>
      </form>
    </Container>
  );
}

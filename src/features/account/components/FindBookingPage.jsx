'use client';

import { Search } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Container } from '@/components/common/Container';
import { Field, Input } from '@/components/common/form';
import { Notice } from '@/components/common/states';
import { Button } from '@/components/ui/button';

const PREFIXES = [
  { prefix: 'TZ-DEMO-', base: '/flights/booking' },
  { prefix: 'HTL-', base: '/stays/booking' },
  { prefix: 'TAX-', base: '/taxi/booking' },
];

export default function FindBookingPage() {
  const router = useRouter();
  const [value, setValue] = useState('');
  const [error, setError] = useState('');

  function onSubmit(event) {
    event.preventDefault();
    const reference = value.trim().toUpperCase();
    const match = PREFIXES.find((item) => reference.startsWith(item.prefix));
    if (!match) {
      setError('That doesn’t look like a Tripzo reference. Flight references start with TZ-DEMO-, hotel with HTL- and taxi with TAX-.');
      return;
    }
    router.push(`${match.base}/${encodeURIComponent(reference)}`);
  }

  return (
    <Container className="max-w-xl py-14 sm:py-20">
      <h1 className="text-3xl font-extrabold tracking-tight text-[#12326B]">Find your booking</h1>
      <p className="mt-2 text-[#020522]/70">Enter the reference from your confirmation. It works for flights, hotels and taxis.</p>
      <form onSubmit={onSubmit} className="mt-8 space-y-4" noValidate>
        <Field label="Booking reference">
          <Input
            value={value}
            onChange={(event) => {
              setValue(event.target.value);
              setError('');
            }}
            placeholder="TZ-DEMO-…, HTL-… or TAX-…"
            autoComplete="off"
            invalid={!!error}
          />
        </Field>
        {error ? <Notice tone="danger">{error}</Notice> : null}
        <Button type="submit" variant="accent" size="lg" disabled={!value.trim()}>
          <Search /> Find booking
        </Button>
      </form>
    </Container>
  );
}

'use client';

import { Check, Copy, Printer } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';

import { Container } from '@/components/common/Container';
import { ErrorState, LoadingState, Notice } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { buttonVariants } from '@/components/ui/button-variants';
import { BoardingPass } from '@/features/flights/components/BoardingPass';
import { useAirports } from '@/features/flights/hooks/useAirports';
import { flightsService } from '@/features/flights/services/flights';
import { useRequest } from '@/hooks/useRequest';
import { errorMessage } from '@/services/api';

export default function BookingStatusPage({ reference }) {
  const { data, error, loading, reload } = useRequest(() => flightsService.getBooking(reference), [reference]);
  const { airports } = useAirports();
  const [paid, setPaid] = useState(null);
  const [paying, setPaying] = useState(false);
  const booking = paid || data;

  const cityByCode = useMemo(
    () => Object.fromEntries(airports.map((airport) => [airport.iata_code, airport.city])),
    [airports],
  );

  async function completePayment() {
    setPaying(true);
    try {
      setPaid(await flightsService.payDemo(reference));
      toast.success('Demo payment recorded. Your demo booking is confirmed.');
    } catch (paymentError) {
      toast.error(errorMessage(paymentError));
    } finally {
      setPaying(false);
    }
  }

  async function copyReference() {
    try {
      await navigator.clipboard.writeText(reference);
      toast.success('Reference copied');
    } catch {
      toast.error('Could not copy. Select the reference and copy it manually.');
    }
  }

  return (
    <Container className="max-w-4xl py-10 sm:py-14">
      <h1 className="text-3xl font-extrabold tracking-tight text-[#12326B]">Your flight booking</h1>

      <div className="mt-8 space-y-6">
        {loading ? <LoadingState rows={2} /> : null}
        {error ? <ErrorState message={errorMessage(error)} onRetry={error.status === 404 ? undefined : reload} /> : null}

        {booking ? (
          <>
            <BoardingPass booking={booking} cityByCode={cityByCode} />

            {booking.status === 'PENDING_PAYMENT' ? (
              <Notice tone="info" title="One step left">
                <p>
                  This booking is saved but not confirmed. The payment step is a simulation — it records a demo payment in
                  Tripzo’s database and charges nothing.
                </p>
                <Button variant="accent" className="mt-4" onClick={completePayment} loading={paying}>
                  Complete demo payment
                </Button>
              </Notice>
            ) : null}

            {booking.status === 'CONFIRMED' ? (
              <Notice tone="info" title="Demo booking confirmed">
                <p className="flex items-start gap-2">
                  <Check className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-hidden="true" />
                  The booking and the simulated payment are saved. No airline ticket has been issued — contact the airline to
                  buy a real ticket.
                </p>
              </Notice>
            ) : null}

            {booking.status === 'CANCELLED' ? <Notice tone="danger">This demo booking was cancelled.</Notice> : null}

            <div className="no-print flex flex-wrap gap-3">
              <Button variant="outline" onClick={copyReference}>
                <Copy /> Copy reference
              </Button>
              <Button variant="outline" onClick={() => window.print()}>
                <Printer /> Print or save as PDF
              </Button>
              <Link href="/flights" className={buttonVariants({ variant: 'ghost' })}>
                Search more flights
              </Link>
            </div>
          </>
        ) : null}
      </div>
    </Container>
  );
}

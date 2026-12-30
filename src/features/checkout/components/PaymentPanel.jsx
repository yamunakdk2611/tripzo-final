'use client';

import {
  Ban,
  CheckCircle2,
  CreditCard,
  FlaskConical,
  RefreshCcw,
  ShieldCheck,
  Wallet,
  XCircle,
} from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { ErrorState, LoadingState, Notice } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { GATEWAYS, REFUND_MESSAGE, submitEsewaForm } from '@/features/checkout/gateways';
import { useRequest } from '@/hooks/useRequest';
import { formatMoney } from '@/lib/format';
import { cn } from '@/lib/utils';
import { errorMessage } from '@/services/api';

const SIMULATED = {
  name: 'Tripzo payment simulation',
  blurb: 'Approve, decline or cancel a test payment',
  dot: 'bg-navy',
};

const OUTCOME_MESSAGES = {
  paid: ['success', 'Simulated payment approved. Your booking is confirmed.'],
  failed: [
    'error',
    'The simulated payment was declined. Nothing was charged; you can try again.',
  ],
  cancelled: ['info', 'Payment cancelled. Your booking is still waiting for payment.'],
};

/** The simulated gateway screen: the customer decides the outcome. No money is involved. */
function SimulatedGateway({ attempt, busy, onAnswer }) {
  return (
    <div
      className="mt-5 rounded-2xl border-2 border-dashed border-navy/30 bg-paper p-5"
      role="dialog"
      aria-labelledby="simulated-title">
      <p
        id="simulated-title"
        className="inline-flex items-center gap-2 font-bold text-navy">
        <FlaskConical className="size-5 text-leaf" aria-hidden="true" /> Simulated payment
        gateway
      </p>
      <p className="mt-1 text-sm text-ink/70">
        This screen stands in for a bank or wallet. Choose what happens.{' '}
        <strong>No real money moves</strong> whichever you pick.
      </p>
      <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-xs font-bold text-ink/55">Amount</dt>
          <dd className="text-xl font-bold text-navy">
            {formatMoney(attempt.amount, attempt.currency)}
          </dd>
        </div>
        <div>
          <dt className="text-xs font-bold text-ink/55">Transaction reference</dt>
          <dd className="break-all font-mono font-semibold text-navy">
            {attempt.transactionReference}
          </dd>
        </div>
      </dl>
      <div className="mt-5 grid gap-3 sm:grid-cols-3">
        <Button
          variant="accent"
          onClick={() => onAnswer('success')}
          loading={busy === 'success'}
          disabled={Boolean(busy)}>
          <CheckCircle2 aria-hidden="true" /> Approve
        </Button>
        <Button
          variant="outline"
          onClick={() => onAnswer('failure')}
          loading={busy === 'failure'}
          disabled={Boolean(busy)}>
          <XCircle aria-hidden="true" /> Decline
        </Button>
        <Button
          variant="ghost"
          onClick={() => onAnswer('cancel')}
          loading={busy === 'cancel'}
          disabled={Boolean(busy)}>
          <Ban aria-hidden="true" /> Cancel
        </Button>
      </div>
    </div>
  );
}

/**
 * Pay for a booking with the built-in simulation, or with eSewa/Khalti in sandbox mode when they are set up.
 * `actions` holds the service's API calls: { methods, start(provider), verify(payload), simulate(outcome, reference) }.
 */
export function PaymentPanel({
  booking,
  actions,
  onUpdated,
  amount = booking.totalAmount,
}) {
  const {
    data: methods,
    error,
    loading,
    reload,
  } = useRequest(() => actions.methods(), []);
  const [choice, setChoice] = useState(null);
  const [busy, setBusy] = useState(null);
  const [attempt, setAttempt] = useState(null);

  const nprBooking = booking.currency === 'NPR';
  const gateways =
    methods && nprBooking ? Object.keys(GATEWAYS).filter((key) => methods[key]) : [];
  const available = methods ? ['simulated', ...gateways] : [];
  const provider = choice && available.includes(choice) ? choice : available[0] || null;
  const pendingGateway =
    booking.paymentStatus === 'PENDING' && GATEWAYS[booking.paymentProvider]
      ? booking.paymentProvider
      : null;
  const describe = (key) => (key === 'simulated' ? SIMULATED : GATEWAYS[key]);

  async function pay() {
    setBusy('pay');
    try {
      const checkout = await actions.start(provider);
      if (checkout.method === 'simulated') {
        setAttempt(checkout);
        setBusy(null);
        return;
      }
      if (checkout.method === 'form') {
        submitEsewaForm(checkout.action, checkout.fields);
      } else if (/^https:\/\//.test(checkout.url)) {
        window.location.assign(checkout.url);
      } else {
        throw new Error('The payment page address is invalid.');
      }
    } catch (payError) {
      toast.error(errorMessage(payError));
      setBusy(null);
    }
  }

  async function answer(outcome) {
    setBusy(outcome);
    try {
      const result = await actions.simulate(outcome, attempt.transactionReference);
      const [kind, message] = OUTCOME_MESSAGES[result.outcome] || OUTCOME_MESSAGES.failed;
      toast[kind](message);
      setAttempt(null);
      onUpdated(result.booking);
    } catch (answerError) {
      toast.error(errorMessage(answerError));
      setAttempt(null);
    } finally {
      setBusy(null);
    }
  }

  async function checkStatus() {
    setBusy('check');
    try {
      const result = await actions.verify({ provider: pendingGateway });
      onUpdated(result.booking);
      if (result.outcome === 'paid' && result.booking.status === 'CANCELLED')
        toast.warning(REFUND_MESSAGE);
      else if (result.outcome === 'paid')
        toast.success('Payment received. Your booking is confirmed.');
      else if (result.outcome === 'pending')
        toast.info(`${GATEWAYS[pendingGateway].name} is still processing this payment.`);
      else toast.error('That payment did not go through. You can try again.');
    } catch (checkError) {
      toast.error(errorMessage(checkError));
    } finally {
      setBusy(null);
    }
  }

  return (
    <section
      aria-labelledby="payment-title"
      className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-line sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2
            id="payment-title"
            className="inline-flex items-center gap-2 text-lg font-bold text-navy">
            <CreditCard className="size-5 text-leaf" aria-hidden="true" /> Choose how to
            pay
          </h2>
          <p className="mt-1 text-sm text-ink/65">
            This booking is saved but not confirmed until the payment succeeds.
          </p>
        </div>
        <p className="sm:text-right">
          <span className="block text-xs font-bold text-ink/55">Amount due</span>
          <span className="text-2xl font-bold text-navy">
            {formatMoney(amount, booking.currency)}
          </span>
        </p>
      </div>

      <div className="mt-5">
        {loading ? <LoadingState rows={1} label="Loading payment methods" /> : null}
        {error ? <ErrorState message={errorMessage(error)} onRetry={reload} /> : null}

        {methods && !attempt ? (
          <>
            <fieldset>
              <legend className="sr-only">Payment method</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                {available.map((key) => {
                  const method = describe(key);
                  const checked = provider === key;
                  return (
                    <label
                      key={key}
                      className={cn(
                        'flex cursor-pointer items-center gap-3 rounded-2xl p-4 ring-1 transition has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-leaf/25',
                        checked
                          ? 'bg-mist ring-2 ring-leaf'
                          : 'bg-white ring-line hover:ring-leaf/50',
                      )}>
                      <input
                        type="radio"
                        name="payment-provider"
                        value={key}
                        checked={checked}
                        onChange={() => setChoice(key)}
                        className="size-4 shrink-0 accent-leaf"
                      />
                      <span
                        className={cn(
                          'flex size-10 shrink-0 items-center justify-center rounded-xl text-white',
                          method.dot,
                        )}>
                        {key === 'simulated' ? (
                          <FlaskConical className="size-5" aria-hidden="true" />
                        ) : (
                          <Wallet className="size-5" aria-hidden="true" />
                        )}
                      </span>
                      <span className="min-w-0">
                        <span className="block font-bold text-navy">{method.name}</span>
                        <span className="block text-xs text-ink/60">
                          {method.blurb} · test mode
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            <Notice tone="warn" title="Test payments only" className="mt-4">
              {/* <p>
                {provider === 'simulated'
                  ? 'Tripzo is a booking simulation. The payment is recorded in Tripzo’s database with a transaction reference, but no money is charged.'
                  : `You’ll be sent to the ${GATEWAYS[provider]?.name} sandbox. No real money moves. ${GATEWAYS[provider]?.testLogin || ''}`}
              </p> */}
            </Notice>

            <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              {pendingGateway ? (
                <Button
                  variant="ghost"
                  onClick={checkStatus}
                  loading={busy === 'check'}
                  disabled={Boolean(busy)}>
                  <RefreshCcw aria-hidden="true" /> Already paid? Check{' '}
                  {GATEWAYS[pendingGateway].name}
                </Button>
              ) : (
                <span className="inline-flex items-center gap-2 text-xs font-semibold text-ink/55">
                  <ShieldCheck className="size-4 text-leaf-strong" aria-hidden="true" />{' '}
                  The server records and checks every payment.
                </span>
              )}
              {provider ? (
                <Button
                  variant="accent"
                  size="lg"
                  onClick={pay}
                  loading={busy === 'pay'}
                  disabled={Boolean(busy)}>
                  Pay {formatMoney(amount, booking.currency)}
                  {provider === 'simulated'
                    ? ' (simulated)'
                    : ` with ${GATEWAYS[provider].name}`}
                </Button>
              ) : null}
            </div>
          </>
        ) : null}

        {attempt ? (
          <SimulatedGateway attempt={attempt} busy={busy} onAnswer={answer} />
        ) : null}
      </div>
    </section>
  );
}

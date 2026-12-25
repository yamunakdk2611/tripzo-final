'use client';

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { toast } from 'sonner';

import { GATEWAYS, REFUND_MESSAGE, gatewayReturn } from '@/features/checkout/gateways';
import { errorMessage } from '@/services/api';

const noSubscription = () => () => {};

/**
 * When the page loads on a return from eSewa or Khalti, asks the server to verify the payment once.
 * Returns the gateway name while that check runs, or null.
 */
export function useGatewayReturn(verify, onVerified) {
  const [handled, setHandled] = useState(false);
  const started = useRef(false);
  const search = useSyncExternalStore(noSubscription, () => window.location.search, () => '');
  const pending = useMemo(() => gatewayReturn(search), [search]);

  useEffect(() => {
    if (!pending || started.current) return;
    started.current = true;
    const name = GATEWAYS[pending.provider].name;
    verify(pending)
      .then((result) => {
        onVerified(result.booking);
        if (result.outcome === 'paid' && result.booking.status === 'CANCELLED') toast.warning(REFUND_MESSAGE);
        else if (result.outcome === 'paid') toast.success(`${name} test payment received. Your booking is confirmed.`);
        else if (result.outcome === 'pending') toast.info(`${name} is still processing this payment. Check again in a minute.`);
        else toast.error(`The ${name} payment was cancelled or failed. Nothing was charged; you can try again.`);
      })
      .catch((verifyError) => toast.error(errorMessage(verifyError)))
      .finally(() => {
        // The gateway's parameters (including the payer's phone for Khalti) shouldn't stay in the address bar or history.
        window.history.replaceState(null, '', window.location.pathname);
        setHandled(true);
      });
    // verify/onVerified are recreated each render; the check must run once per page load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending]);

  return pending && !handled ? GATEWAYS[pending.provider].name : null;
}

'use client';

import { useState } from 'react';
import { toast } from 'sonner';

import { Modal } from '@/components/common/Modal';
import { ErrorState, LoadingState } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { accountService } from '@/features/account/services/account';
import { useRequest } from '@/hooks/useRequest';
import { formatMoney } from '@/lib/format';
import { errorMessage } from '@/services/api';

function CancelBooking({ service, reference, onCancelled, onClose }) {
  const { data, error, loading, reload } = useRequest(() => accountService.cancellationPreview(service, reference), [service, reference]);
  const [cancelling, setCancelling] = useState(false);

  async function cancel() {
    setCancelling(true);
    try {
      // The server refuses if the refund changed since the preview, so the customer never gets a surprise.
      await accountService.cancel(service, reference, { expectedRefund: data.refundAmount });
      toast.success('Booking cancelled');
      onCancelled();
    } catch (cancelError) {
      toast.error(errorMessage(cancelError));
      reload();
    } finally {
      setCancelling(false);
    }
  }

  if (loading) return <LoadingState rows={1} label="Checking the cancellation policy" />;
  if (error) return <ErrorState message={errorMessage(error)} onRetry={reload} />;

  return (
    <div className="text-sm leading-relaxed text-ink/75">
      {data.cancellable ? (
        <>
          <p>This can’t be undone.{data.paid ? ` ${data.policyNote}` : ' Nothing has been paid, so there is nothing to refund.'}</p>
          {data.paid ? <p className="mt-3 font-bold text-navy">Refund: {formatMoney(data.refundAmount, data.currency)}</p> : null}
        </>
      ) : (
        <p>{data.blockedReason}</p>
      )}
      <div className="mt-6 flex justify-end gap-3">
        <Button variant="outline" onClick={onClose} disabled={cancelling}>
          {data.cancellable ? 'Keep it' : 'Close'}
        </Button>
        {data.cancellable ? (
          <Button variant="danger" onClick={cancel} loading={cancelling}>
            Cancel booking
          </Button>
        ) : null}
      </div>
    </div>
  );
}

/** Shows what cancelling a hotel or bus booking would refund, then cancels it. */
export function CancelBookingDialog({ open, onClose, ...props }) {
  return (
    <Modal open={open} onClose={onClose} title="Cancel this booking?" size="sm">
      <CancelBooking onClose={onClose} {...props} />
    </Modal>
  );
}

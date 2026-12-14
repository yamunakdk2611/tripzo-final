'use client';

import { ArrowLeft, Pencil, Printer, RotateCcw, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';

import { Container } from '@/components/common/Container';
import { ConfirmDialog } from '@/components/common/Modal';
import { LoadingState, Notice, RequestErrorState } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { buttonVariants } from '@/components/ui/button-variants';
import { AuthPanel } from '@/features/account/components/AuthForms';
import { useCustomer } from '@/features/account/components/CustomerProvider';
import { PlanEditor } from '@/features/planner/components/PlanEditor';
import { PlanView } from '@/features/planner/components/PlanView';
import { PREFILL_KEY, writeSession } from '@/features/planner/lib/storage';
import { plannerService } from '@/features/planner/services/planner';
import { useRequest } from '@/hooks/useRequest';
import { formatDate } from '@/lib/format';
import { errorMessage } from '@/services/api';

export default function SavedPlanPage({ id }) {
  const router = useRouter();
  const { customer, loading: customerLoading } = useCustomer();
  const { data, error, loading, reload } = useRequest(() => plannerService.get(id), [id, customer?.id], { enabled: Boolean(customer) });
  const [updated, setUpdated] = useState(null);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const saved = updated || data;

  async function saveEdits(changes) {
    setSaving(true);
    try {
      const result = await plannerService.update(id, changes);
      setUpdated(result);
      setEditing(false);
      toast.success('Plan updated');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (saveError) {
      toast.error(errorMessage(saveError, 'We couldn’t save your changes. Please try again.'));
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    setDeleting(true);
    try {
      await plannerService.remove(id);
      toast.success('Plan deleted');
      router.push('/planner');
    } catch (deleteError) {
      toast.error(errorMessage(deleteError, 'We couldn’t delete this plan. Please try again.'));
      setDeleting(false);
    }
  }

  function planSimilar() {
    writeSession(PREFILL_KEY, saved.preferences);
    router.push('/planner');
  }

  return (
    <Container className="max-w-6xl py-10 sm:py-14">
      <Link href="/planner" className="no-print inline-flex items-center gap-1.5 text-sm font-bold text-[#0193E8] hover:underline">
        <ArrowLeft className="size-4" aria-hidden="true" /> Trip planner
      </Link>

      <div className="mt-6 space-y-6">
        {customerLoading || (customer && loading) ? <LoadingState rows={3} label="Loading your trip plan" /> : null}

        {!customerLoading && !customer ? (
          <>
            <h1 className="text-3xl font-extrabold tracking-tight text-[#012438]">Your trip plan</h1>
            <Notice title="Sign in to see this plan">Saved trip plans are kept in the account that saved them.</Notice>
            <AuthPanel />
          </>
        ) : null}

        {error ? (
          <RequestErrorState
            error={error}
            onRetry={reload}
            notFoundTitle="We couldn’t find this trip plan"
            notFoundDescription="It may have been deleted, or it was saved by a different account."
            notFoundAction={
              <Link href="/planner" className={buttonVariants({ variant: 'default' })}>
                Plan a trip
              </Link>
            }
          />
        ) : null}

        {saved && customer ? (
          <>
            <h1 className="sr-only">{saved.title}</h1>
            {editing ? (
              <PlanEditor saved={saved} saving={saving} onSave={saveEdits} onCancel={() => setEditing(false)} />
            ) : (
              <>
                <PlanView
                  plan={saved.plan}
                  preferences={saved.preferences}
                  inventory={saved.inventory}
                  totals={saved.totals}
                  startDate={saved.startDate}
                  model={saved.model}
                  actions={
                    <>
                      <Button variant="accent" onClick={() => setEditing(true)}>
                        <Pencil /> Edit plan
                      </Button>
                      <Button variant="light" onClick={() => window.print()}>
                        <Printer /> Print
                      </Button>
                      <Button variant="light" onClick={planSimilar}>
                        <RotateCcw /> Plan a similar trip
                      </Button>
                    </>
                  }
                />
                <div className="no-print flex flex-wrap items-center justify-between gap-3 text-sm text-[#17202A]/60">
                  <p>
                    Saved {formatDate(saved.createdAt)}
                    {saved.updatedAt !== saved.createdAt ? ` · last changed ${formatDate(saved.updatedAt)}` : ''}
                  </p>
                  <Button variant="ghost" size="sm" className="text-red-700 hover:bg-red-50" onClick={() => setConfirmDelete(true)}>
                    <Trash2 /> Delete plan
                  </Button>
                </div>
              </>
            )}
          </>
        ) : null}
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title="Delete this trip plan?"
        message="The plan is removed from your account. This can’t be undone."
        confirmLabel="Delete plan"
        danger
        loading={deleting}
        onConfirm={remove}
        onClose={() => setConfirmDelete(false)}
      />
    </Container>
  );
}

'use client';

import { BookmarkPlus, Loader2, RotateCcw, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';

import { Container } from '@/components/common/Container';
import { PageHero } from '@/components/common/PageHero';
import { Modal } from '@/components/common/Modal';
import { ErrorState, LoadingState, Notice } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { buttonVariants } from '@/components/ui/button-variants';
import { AuthPanel } from '@/features/account/components/AuthForms';
import { useCustomer } from '@/features/account/components/CustomerProvider';
import { PageBanner } from '@/features/content/components/PageBanner';
import { PlannerForm } from '@/features/planner/components/PlannerForm';
import { PlanView } from '@/features/planner/components/PlanView';
import { SavedPlansList } from '@/features/planner/components/SavedPlansList';
import { EMPTY_PLANNER_FORM, formValuesFrom } from '@/features/planner/lib/schema';
import { DRAFT_KEY, PREFILL_KEY, readSession, writeSession } from '@/features/planner/lib/storage';
import { plannerService } from '@/features/planner/services/planner';
import { useRequest } from '@/hooks/useRequest';
import { PHOTOS } from '@/lib/photo-credits';
import { errorMessage } from '@/services/api';

function toRequest(values) {
  return {
    ...values,
    days: values.days === '' ? '' : Number(values.days),
    travelers: values.travelers === '' ? '' : Number(values.travelers),
    budget: values.budget === '' ? '' : Number(values.budget),
  };
}

function Generating({ onCancel }) {
  return (
    <div role="status" aria-live="polite" className="rounded-2xl bg-white p-6 ring-1 ring-line sm:p-8">
      <p className="flex items-center gap-3 text-lg font-bold text-navy">
        <Loader2 className="size-5 animate-spin text-leaf" aria-hidden="true" /> Planning your trip…
      </p>
      <p className="mt-2 text-sm text-ink/70">
        Tripzo is checking its own hotels, buses, flights and taxis for your route, then Claude writes the day-by-day plan. This usually takes
        under a minute.
      </p>
      <LoadingState rows={3} className="mt-6" label="Planning your trip" />
      <Button variant="outline" size="sm" className="mt-6" onClick={onCancel}>
        <X /> Cancel
      </Button>
    </div>
  );
}

export default function PlannerPage() {
  const router = useRouter();
  const { customer } = useCustomer();
  const status = useRequest(() => plannerService.status(), []);
  const [formDefaults, setFormDefaults] = useState(EMPTY_PLANNER_FORM);
  const [formKey, setFormKey] = useState(0);
  const [result, setResult] = useState(null);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState(null);
  const [lastRequest, setLastRequest] = useState(null);
  const [saving, setSaving] = useState(false);
  const [signInToSave, setSignInToSave] = useState(false);
  const controller = useRef(null);
  const resultRef = useRef(null);
  const formRef = useRef(null);

  // Restore an unsaved plan (after a reload or signing in) or a "plan a similar trip" hand-off from a saved plan.
  useEffect(() => {
    const prefill = readSession(PREFILL_KEY);
    const draft = readSession(DRAFT_KEY);
    writeSession(PREFILL_KEY, null);
    if (!prefill && !draft) return;
    const timer = setTimeout(() => {
      if (prefill) {
        setFormDefaults(formValuesFrom(prefill));
        setFormKey((key) => key + 1);
      } else if (draft?.plan) {
        setResult(draft);
        setFormDefaults(formValuesFrom(draft.preferences));
        setFormKey((key) => key + 1);
      }
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  async function generate(values) {
    const request = toRequest(values);
    controller.current?.abort();
    controller.current = new AbortController();
    setLastRequest(request);
    setGenerating(true);
    setError(null);
    setResult(null);
    try {
      const generated = await plannerService.generate(request, controller.current.signal);
      setResult(generated);
      writeSession(DRAFT_KEY, generated);
      setFormDefaults(formValuesFrom({ ...generated.preferences, request: values.request }));
      setFormKey((key) => key + 1);
      toast.success('Your trip plan is ready');
      requestAnimationFrame(() => resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    } catch (requestError) {
      if (requestError?.name === 'AbortError') return;
      setError(requestError);
    } finally {
      setGenerating(false);
    }
  }

  function cancel() {
    controller.current?.abort();
    setGenerating(false);
    toast('Planning cancelled');
  }

  async function save() {
    if (!result) return;
    if (!customer) {
      setSignInToSave(true);
      return;
    }
    setSaving(true);
    try {
      const saved = await plannerService.save({
        title: result.plan.title,
        startDate: result.preferences.startDate,
        preferences: result.preferences,
        plan: result.plan,
        model: result.model,
        generatedAt: result.generatedAt,
      });
      writeSession(DRAFT_KEY, null);
      toast.success('Plan saved to your account');
      router.push(`/planner/${saved.id}`);
    } catch (saveError) {
      if (saveError?.status === 401) setSignInToSave(true);
      else toast.error(errorMessage(saveError, 'We couldn’t save this plan. Please try again.'));
    } finally {
      setSaving(false);
    }
  }

  // Signing in from the "save" dialog carries straight on with the save.
  useEffect(() => {
    if (!signInToSave || !customer) return undefined;
    const timer = setTimeout(() => {
      setSignInToSave(false);
      save();
    }, 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once when the customer signs in with the dialog open
  }, [customer, signInToSave]);

  function startOver() {
    writeSession(DRAFT_KEY, null);
    setResult(null);
    setError(null);
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  const unavailable = status.data && !status.data.available;

  return (
    <>
      <PageHero
        photo={PHOTOS.plannerHero}
        eyebrow="Trip planner"
        title="Plan a trip around Nepal"
        description="Tell us where you want to go, for how long and on what budget. You’ll get a day-by-day plan with estimated costs, plus anything Tripzo can book for you on the way."
        overlap
      />

      <Container className="relative z-10 -mt-20 lg:-mt-28">
        <div ref={formRef} className="scroll-mt-24 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-line/60 sm:p-6">
          {status.loading ? <LoadingState rows={1} label="Checking the planner" /> : null}
          {status.error ? <ErrorState message={errorMessage(status.error)} onRetry={status.reload} /> : null}
          {unavailable ? (
            <Notice tone="warn" title="The trip planner isn’t available yet" className="mb-5">
              This Tripzo server hasn’t been connected to its AI provider, so it can’t write itineraries right now. You can still{' '}
              <Link href="/flights" className="font-bold underline">
                search flights
              </Link>
              ,{' '}
              <Link href="/buses" className="font-bold underline">
                buses
              </Link>{' '}
              and{' '}
              <Link href="/stays" className="font-bold underline">
                stays
              </Link>
              .
            </Notice>
          ) : null}
          {status.data ? (
            <PlannerForm key={formKey} defaultValues={formDefaults} disabled={unavailable || generating} generating={generating} onSubmit={generate} />
          ) : null}
        </div>
      </Container>

      <PageBanner pageKey="trip-planner" />

      <Container className="py-10 sm:py-14">
        <div ref={resultRef} className="scroll-mt-24 space-y-6">
          {generating ? <Generating onCancel={cancel} /> : null}

          {error && !generating ? (
            <div role="alert" className="rounded-2xl border border-leaf/40 bg-mist p-6">
              <p className="font-bold text-navy">{error.status === 422 || error.status === 400 ? 'We need a bit more detail' : 'We couldn’t plan this trip'}</p>
              <p className="mt-1 text-sm text-navy">{errorMessage(error)}</p>
              <div className="mt-4 flex flex-wrap gap-3">
                {error.status !== 400 && error.status !== 422 && lastRequest ? (
                  <Button variant="outline" size="sm" onClick={() => generate(lastRequest)}>
                    <RotateCcw /> Try again
                  </Button>
                ) : null}
                <Button variant="ghost" size="sm" onClick={() => formRef.current?.scrollIntoView({ behavior: 'smooth' })}>
                  Edit the request
                </Button>
              </div>
            </div>
          ) : null}

          {result && !generating ? (
            <PlanView
              plan={result.plan}
              preferences={result.preferences}
              inventory={result.inventory}
              totals={result.totals}
              startDate={result.preferences.startDate}
              model={result.model}
              actions={
                <>
                  <Button variant="accent" onClick={save} loading={saving}>
                    <BookmarkPlus /> {customer ? 'Save to my account' : 'Sign in to save'}
                  </Button>
                  <Button variant="light" onClick={startOver}>
                    <RotateCcw /> Adjust and plan again
                  </Button>
                </>
              }
            />
          ) : null}

          {!result && !generating && !error && status.data?.available ? (
            <div className="grid gap-4 sm:grid-cols-3">
              {[
                ['Describe it your way', 'Write the trip as you’d tell a friend, or fill in the details. Fields you fill in win over the description.'],
                ['Grounded in Tripzo', 'Hotels, buses, flights and taxis that Tripzo can book are checked live and linked from the plan.'],
                ['Honest estimates', 'Every cost and travel time from the AI is marked as an estimate. Save the plan to your account to edit it later.'],
              ].map(([title, text]) => (
                <div key={title} className="rounded-2xl bg-white p-5 ring-1 ring-line">
                  <p className="font-bold text-navy">{title}</p>
                  <p className="mt-1 text-sm leading-relaxed text-ink/70">{text}</p>
                </div>
              ))}
            </div>
          ) : null}
        </div>

        {customer ? (
          <section className="mt-12" aria-labelledby="saved-plans">
            <h2 id="saved-plans" className="mb-4 text-lg font-bold text-navy">
              Your saved plans
            </h2>
            <SavedPlansList />
          </section>
        ) : (
          <p className="mt-12 text-center text-sm text-ink/65">
            Saved a plan before?{' '}
            <Link href="/account" className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
              Sign in to see it
            </Link>
          </p>
        )}
      </Container>

      <Modal open={signInToSave} onClose={() => setSignInToSave(false)} title="Sign in to save your plan" description="Plans are saved to your Tripzo account so you can edit them and come back later. This plan stays on this page while you sign in.">
        <AuthPanel />
      </Modal>
    </>
  );
}

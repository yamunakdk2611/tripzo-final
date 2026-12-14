'use client';

import { CalendarDays, Map as MapIcon } from 'lucide-react';
import Link from 'next/link';

import { EmptyState, ErrorState, LoadingState } from '@/components/common/states';
import { plannerService } from '@/features/planner/services/planner';
import { useRequest } from '@/hooks/useRequest';
import { formatDate, formatMoney } from '@/lib/format';
import { errorMessage } from '@/services/api';

/** The signed-in traveller's saved trip plans, newest change first. */
export function SavedPlansList({ emptyAction = null }) {
  const { data, error, loading, reload } = useRequest(() => plannerService.list(), []);

  if (loading) return <LoadingState rows={2} label="Loading your trip plans" />;
  if (error) return <ErrorState message={errorMessage(error)} onRetry={reload} />;
  if (!data.length) {
    return (
      <EmptyState
        icon={MapIcon}
        title="No saved trip plans yet"
        description="Plans you save from the trip planner appear here, so you can edit them and come back later."
        action={emptyAction}
      />
    );
  }

  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {data.map((plan) => (
        <li key={plan.id}>
          <Link
            href={`/planner/${plan.id}`}
            className="flex h-full flex-col rounded-2xl bg-white p-4 ring-1 ring-[#E2E8F0] transition hover:ring-[#0193E8] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0193E8]/25"
          >
            <span className="font-extrabold text-[#012438]">{plan.title}</span>
            <span className="mt-1 text-sm text-[#17202A]/65">
              {plan.origin} → {plan.destination} · {plan.days} day{plan.days === 1 ? '' : 's'}
            </span>
            <span className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
              <span className="inline-flex items-center gap-1.5 text-[#17202A]/65">
                <CalendarDays className="size-3.5" aria-hidden="true" />
                {plan.startDate ? formatDate(plan.startDate) : 'No dates set'}
              </span>
              {plan.estimatedTotal !== null ? (
                <span className="font-bold text-[#012438]">≈ {formatMoney(plan.estimatedTotal, plan.currency)}</span>
              ) : null}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

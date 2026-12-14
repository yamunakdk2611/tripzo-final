import { Inbox, SearchX, TriangleAlert } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { errorMessage } from '@/services/api';

export function LoadingState({ label = 'Loading…', rows = 3, className }) {
  return (
    <div className={cn('space-y-3', className)} role="status" aria-live="polite">
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="h-24 animate-pulse rounded-2xl bg-[#E2E8F0]" />
      ))}
    </div>
  );
}

export function ErrorState({ message, onRetry, className }) {
  return (
    <div role="alert" className={cn('rounded-2xl border border-red-200 bg-red-50 p-6', className)}>
      <div className="flex items-start gap-3">
        <TriangleAlert className="mt-0.5 size-5 shrink-0 text-red-600" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="font-bold text-red-800">We couldn’t load this</p>
          <p className="mt-1 text-sm text-red-700">{message}</p>
          {onRetry ? (
            <Button variant="outline" size="sm" className="mt-4" onClick={onRetry}>
              Try again
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function EmptyState({ title, description, action, icon: Icon = Inbox, className }) {
  return (
    <div className={cn('rounded-2xl border border-dashed border-[#E2E8F0] bg-white p-10 text-center', className)}>
      <Icon className="mx-auto size-8 text-[#0193E8]" aria-hidden="true" />
      <p className="mt-3 text-lg font-extrabold text-[#012438]">{title}</p>
      {description ? <p className="mx-auto mt-1 max-w-md text-sm text-[#17202A]/65">{description}</p> : null}
      {action ? <div className="mt-5 flex justify-center">{action}</div> : null}
    </div>
  );
}

/** A failed request: "not found" (404) gets an empty state with a way forward, anything else can be retried. */
export function RequestErrorState({ error, onRetry, notFoundTitle, notFoundDescription, notFoundAction, className }) {
  if (error?.status === 404) {
    return (
      <EmptyState
        icon={SearchX}
        title={notFoundTitle}
        description={notFoundDescription}
        action={notFoundAction}
        className={className}
      />
    );
  }
  return <ErrorState message={errorMessage(error)} onRetry={onRetry} className={className} />;
}

export function Notice({ tone = 'info', title, children, className }) {
  const tones = {
    info: 'border-[#E2E8F0] bg-[#E8F4FD] text-[#012438]',
    warn: 'border-amber-300 bg-amber-50 text-amber-900',
    danger: 'border-red-200 bg-red-50 text-red-800',
  };
  return (
    <div className={cn('rounded-2xl border p-4 text-sm leading-relaxed', tones[tone], className)}>
      {title ? <p className="font-extrabold">{title}</p> : null}
      <div className={title ? 'mt-1' : undefined}>{children}</div>
    </div>
  );
}

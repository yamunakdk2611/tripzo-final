import { Check } from 'lucide-react';

import { cn } from '@/lib/utils';

const STEPS = ['Flight', 'Passengers', 'Payment', 'Confirmed'];

/** Where the traveller is in a booking flow (flight steps by default). `current` is 0-based; past steps show a tick. */
export function BookingSteps({ current, className, steps = STEPS }) {
  return (
    <ol aria-label="Booking progress" className={cn('flex items-center gap-1.5 sm:gap-2', className)}>
      {steps.map((label, index) => {
        const done = index < current;
        const active = index === current;
        return (
          <li key={label} aria-current={active ? 'step' : undefined} className={cn('flex items-center gap-1.5 sm:gap-2', active ? 'flex-auto' : 'min-w-0 flex-1')}>
            <span
              className={cn(
                'flex size-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold',
                done && 'bg-navy text-white',
                active && 'bg-leaf text-white',
                !done && !active && 'bg-mist text-navy/55',
              )}
            >
              {done ? <Check className="size-3.5" aria-hidden="true" /> : index + 1}
            </span>
            <span className={cn('whitespace-nowrap text-xs font-bold', active ? 'text-navy' : 'text-ink/55', !active && 'max-sm:sr-only')}>
              {label}
              {done ? <span className="sr-only"> (done)</span> : null}
            </span>
            {index < steps.length - 1 ? <span aria-hidden="true" className={cn('h-px min-w-3 flex-1', done ? 'bg-navy' : 'bg-line')} /> : null}
          </li>
        );
      })}
    </ol>
  );
}

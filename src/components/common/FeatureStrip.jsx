import { cn } from '@/lib/utils';

/** A row of short facts inside a hero panel: icon, title, one line of text. */
export function FeatureStrip({ items, className }) {
  return (
    <ul className={cn('grid gap-3', items.length === 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2 lg:grid-cols-4', className)}>
      {items.map(({ icon: Icon, title, text }) => (
        <li key={title} className="flex items-center gap-3 rounded-2xl border border-white/20 p-2.5 sm:p-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-navy-soft text-white sm:size-12">
            <Icon className="size-5" aria-hidden="true" />
          </span>
          <span className="min-w-0">
            <span className="block text-base font-bold text-white">{title}</span>
            {text ? <span className="mt-0.5 block text-sm leading-snug text-haze">{text}</span> : null}
          </span>
        </li>
      ))}
    </ul>
  );
}

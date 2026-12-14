import { cn } from '@/lib/utils';

/** A row of short facts under a hero: icon, title, one line of text. */
export function FeatureStrip({ items, className }) {
  return (
    <ul
      className={cn(
        'grid grid-cols-1 gap-x-6 gap-y-5 rounded-3xl bg-white p-5 shadow-[0_18px_50px_-34px_rgba(1,36,56,0.55)] ring-1 ring-[#E2E8F0] min-[420px]:grid-cols-2 sm:p-6 lg:grid-cols-4',
        className,
      )}
    >
      {items.map(({ icon: Icon, title, text }) => (
        <li key={title} className="flex items-start gap-3">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-[#E8F4FD] text-[#0193E8]">
            <Icon className="size-5" aria-hidden="true" />
          </span>
          <span className="min-w-0">
            <span className="block text-sm font-extrabold text-[#012438]">{title}</span>
            {text ? <span className="mt-0.5 block text-[12px] leading-snug text-[#17202A]/60">{text}</span> : null}
          </span>
        </li>
      ))}
    </ul>
  );
}

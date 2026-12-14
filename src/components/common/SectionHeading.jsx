import { cn } from '@/lib/utils';

export function SectionHeading({ eyebrow, title, description, action, align = 'left', as: Tag = 'h2', className }) {
  const centered = align === 'center';

  return (
    <div className={cn('flex flex-wrap items-end justify-between gap-4', centered && 'justify-center text-center', className)}>
      <div className={cn('min-w-0', centered ? 'max-w-2xl' : 'max-w-3xl')}>
        {eyebrow ? <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-tz-accent-strong">{eyebrow}</p> : null}
        <Tag className={cn('text-2xl font-extrabold tracking-tight text-[#012438] sm:text-3xl', eyebrow && 'mt-2')}>{title}</Tag>
        {description ? <p className="mt-2 text-base leading-relaxed text-[#17202A]/65">{description}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

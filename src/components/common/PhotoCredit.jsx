import { cn } from '@/lib/utils';

/** "Photo: author · licence", linked to the source page when there is one. */
export function PhotoCredit({ credit, sourceUrl, className }) {
  if (!credit) return null;
  return (
    <p className={cn('text-[11px] leading-tight', className)}>
      Photo:{' '}
      {sourceUrl ? (
        <a
          href={sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="underline decoration-current/40 underline-offset-2 hover:decoration-current">
          {credit}
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      ) : (
        credit
      )}
    </p>
  );
}

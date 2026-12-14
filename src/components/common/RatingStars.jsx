import { Star } from 'lucide-react';

import { cn } from '@/lib/utils';

export function RatingStars({ value, max = 5, className, starClassName = 'size-3.5' }) {
  const rating = Number(value);
  if (!rating) return null;
  const filled = Math.round(Math.min(max, Math.max(0, rating)));

  return (
    <span className={cn('inline-flex items-center gap-0.5', className)} role="img" aria-label={`Rated ${rating.toFixed(1)} out of ${max}`}>
      {Array.from({ length: max }, (_, index) => (
        <Star
          key={index}
          aria-hidden="true"
          className={cn(starClassName, index < filled ? 'fill-tz-accent text-tz-accent' : 'fill-transparent text-[#C3DCEB]')}
        />
      ))}
    </span>
  );
}

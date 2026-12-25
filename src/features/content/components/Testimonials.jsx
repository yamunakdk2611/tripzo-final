'use client';

import { Quote } from 'lucide-react';

import { Carousel } from '@/components/common/Carousel';
import { RatingStars } from '@/components/common/RatingStars';
import { RemoteImage } from '@/components/common/RemoteImage';
import { SectionHeading } from '@/components/common/SectionHeading';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/states';
import { contentService } from '@/features/content/services/content';
import { useRequest } from '@/hooks/useRequest';
import { cn } from '@/lib/utils';
import { errorMessage } from '@/services/api';

function initials(name) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('');
}

function TestimonialCard({ testimonial, variant }) {
  const author = (
    <span className="flex min-w-0 items-center gap-3">
      {testimonial.avatarUrl ? (
        <RemoteImage src={testimonial.avatarUrl} alt="" className="size-11 shrink-0 rounded-full" />
      ) : (
        <span aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-full bg-navy text-sm font-bold text-white">
          {initials(testimonial.authorName)}
        </span>
      )}
      <span className="min-w-0">
        <span className="block truncate font-bold text-navy">{testimonial.authorName}</span>
        {testimonial.authorLocation ? <span className="block truncate text-xs text-ink/55">{testimonial.authorLocation}</span> : null}
      </span>
    </span>
  );

  if (variant === 'quote') {
    return (
      <figure className="flex h-full flex-col rounded-2xl bg-white p-6 shadow-sm ring-1 ring-line">
        <Quote className="size-6 text-leaf" aria-hidden="true" />
        <blockquote className="mt-3 flex-1 leading-relaxed text-ink/80">“{testimonial.quote}”</blockquote>
        <figcaption className="mt-5 flex items-center justify-between gap-3">
          {author}
          <RatingStars value={testimonial.rating} className="shrink-0" />
        </figcaption>
      </figure>
    );
  }

  return (
    <figure className="flex h-full flex-col rounded-2xl bg-white p-6 shadow-sm ring-1 ring-line">
      <figcaption className="flex items-start justify-between gap-3">
        {author}
      </figcaption>
      <RatingStars value={testimonial.rating} className="mt-3" />
      <blockquote className="mt-3 flex-1 leading-relaxed text-ink/75">{testimonial.quote}</blockquote>
    </figure>
  );
}

/** Published traveller quotes from the admin area. `variant="quote"` is the compact quote-first card.
 * `hideWhenEmpty` drops the whole section, heading included, when nothing is published. */
export function Testimonials({ service, title, description, variant = 'card', hideWhenEmpty = false, className }) {
  const { data, error, loading, reload } = useRequest(() => contentService.testimonials(service), [service]);
  const items = data || [];
  if (hideWhenEmpty && (loading || error || !items.length)) return null;

  return (
    <section aria-label={typeof title === 'string' ? title : undefined} className={cn('pt-12 sm:pt-14', className)}>
      <SectionHeading title={title} description={description} align="center" />
      <div className="mt-8">
        {loading ? <LoadingState rows={1} label="Loading reviews" /> : null}
        {error ? <ErrorState message={errorMessage(error)} onRetry={reload} /> : null}
        {!loading && !error && items.length === 0 ? (
          <EmptyState title="No reviews yet" description="Traveller reviews appear here once they are published in the admin area." />
        ) : null}
        {items.length ? (
          <Carousel label={typeof title === 'string' ? title : 'Traveller reviews'} itemClassName="w-[85%] min-[560px]:w-[calc(50%-0.625rem)] lg:w-[calc(33.333%-0.834rem)]">
            {items.map((testimonial) => (
              <TestimonialCard key={testimonial.id} testimonial={testimonial} variant={variant} />
            ))}
          </Carousel>
        ) : null}
      </div>
    </section>
  );
}

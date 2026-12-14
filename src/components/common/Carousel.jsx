'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Children, useCallback, useEffect, useRef, useState } from 'react';

import { cn } from '@/lib/utils';

/** Horizontally scrolling row with snap points, side arrows and page dots. Swipe works natively on touch. */
export function Carousel({ label, children, itemClassName, className }) {
  const trackRef = useRef(null);
  const [pages, setPages] = useState(1);
  const [page, setPage] = useState(0);

  const measure = useCallback(() => {
    const track = trackRef.current;
    if (!track) return;
    const maxScroll = track.scrollWidth - track.clientWidth;
    const total = maxScroll > 1 ? Math.ceil(track.scrollWidth / track.clientWidth - 0.05) : 1;
    setPages(total);
    setPage(maxScroll > 1 ? Math.round((track.scrollLeft / maxScroll) * (total - 1)) : 0);
  }, []);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return undefined;
    // ResizeObserver fires once on observe, which gives the first measurement.
    const observer = new ResizeObserver(measure);
    observer.observe(track);
    return () => observer.disconnect();
  }, [measure]);

  function goTo(index) {
    const track = trackRef.current;
    if (!track || pages < 2) return;
    const maxScroll = track.scrollWidth - track.clientWidth;
    track.scrollTo({ left: (maxScroll * index) / (pages - 1), behavior: 'smooth' });
  }

  const arrowClass =
    'absolute top-1/2 z-10 hidden size-11 -translate-y-1/2 items-center justify-center rounded-full bg-white text-[#012438] shadow-[0_10px_30px_-12px_rgba(1,36,56,0.6)] ring-1 ring-[#E2E8F0] transition hover:bg-[#E8F4FD] disabled:opacity-0 sm:flex';

  return (
    <div role="region" aria-roledescription="carousel" aria-label={label} className={cn('relative', className)}>
      <ul
        ref={trackRef}
        onScroll={measure}
        className="-mx-4 -mb-12 -mt-2 flex snap-x snap-mandatory scroll-px-4 gap-5 overflow-x-auto scroll-smooth px-4 pb-16 pt-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {Children.toArray(children).map((child, index) => (
          <li key={child.key ?? index} className={cn('shrink-0 snap-start', itemClassName)}>
            {child}
          </li>
        ))}
      </ul>

      {pages > 1 ? (
        <>
          <button type="button" aria-label="Previous" className={cn(arrowClass, '-left-3 lg:-left-5')} disabled={page === 0} onClick={() => goTo(page - 1)}>
            <ChevronLeft className="size-5" aria-hidden="true" />
          </button>
          <button type="button" aria-label="Next" className={cn(arrowClass, '-right-3 lg:-right-5')} disabled={page === pages - 1} onClick={() => goTo(page + 1)}>
            <ChevronRight className="size-5" aria-hidden="true" />
          </button>
          <div className="relative mt-3 flex justify-center gap-1">
            {Array.from({ length: pages }, (_, index) => (
              <button
                key={index}
                type="button"
                aria-label={`Show group ${index + 1} of ${pages}`}
                aria-current={index === page ? 'true' : undefined}
                onClick={() => goTo(index)}
                className="flex h-8 items-center px-1"
              >
                <span className={cn('block h-2 rounded-full transition-all', index === page ? 'w-6 bg-tz-accent' : 'w-2 bg-[#E2E8F0]')} />
              </button>
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}

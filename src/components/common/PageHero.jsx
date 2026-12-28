import Image from 'next/image';

import { Container } from '@/components/common/Container';
import { FeatureStrip } from '@/components/common/FeatureStrip';
// import { PhotoCredit } from '@/components/common/PhotoCredit';
import { cn } from '@/lib/utils';

/** Opens a main page: a full-width photo with the heading on the left and the search panel (`children`) over its lower half.
 *  `overlap` leaves room for a taller card that is pulled up over the hero's lower edge instead. */
export function PageHero({
  photo,
  eyebrow,
  title,
  description,
  note,
  overlap = false,
  children,
}) {
  return (
    <section className="relative isolate bg-navy text-white">
      <Image
        src={photo.src}
        alt={photo.alt}
        fill
        preload
        sizes="(min-width: 1024px) 100vw, 250vw"
        className="-z-10 object-cover"
        style={photo.position ? { objectPosition: photo.position } : undefined}
      />
      {/* One flat tint keeps the white text readable on any photo. */}
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 bg-navy/50 sm:bg-navy/35"
      />
      <Container className={cn('pt-10 sm:pt-14', overlap ? 'pb-32 lg:pb-40' : 'pb-12')}>
        <div className="max-w-2xl text-shadow-md sm:px-3">
          {eyebrow ? (
            <p className="font-script text-3xl font-bold leading-none text-gold sm:text-[2.5rem]">
              {eyebrow}
            </p>
          ) : null}
          <h1 className="mt-1.5 text-balance text-4xl font-bold leading-[1.1] tracking-tight sm:text-[2.8125rem]">
            {title}
          </h1>
          <p className="mt-4 max-w-xl text-lg leading-relaxed sm:text-xl">
            {description}
          </p>
          {note ? (
            <p className="mt-3 max-w-xl text-sm font-medium leading-relaxed">{note}</p>
          ) : null}
        </div>
        {children ? <div className="mt-8 sm:mt-12">{children}</div> : null}
      </Container>
      {/* <PhotoCredit credit={photo.credit} sourceUrl={photo.sourceUrl} className={cn('absolute right-0 bg-navy px-2.5 py-1.5', overlap ? 'top-0 rounded-bl-lg' : 'bottom-0 rounded-tl-lg')} /> */}
    </section>
  );
}

/** The navy panel a hero's search form sits in, with short facts beneath it. */
export function HeroPanel({ features, className, children }) {
  return (
    <div
      className={cn(
        'hero-panel rounded-2xl border border-white/30 bg-navy/75 p-3 sm:p-4',
        className,
      )}>
      {children}
      {features ? (
        <FeatureStrip items={features} className="mt-4 border-t border-white/25 pt-4" />
      ) : null}
    </div>
  );
}

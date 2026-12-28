import { ArrowRight } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';

// import { PhotoCredit } from '@/components/common/PhotoCredit';

function BannerAction({ href, children, secondary = false }) {
  const external = /^https?:\/\//i.test(href);
  const Action = external ? 'a' : Link;
  const style = secondary
    ? 'text-navy ring-1 ring-inset ring-line hover:bg-mist'
    : 'bg-leaf text-white hover:bg-leaf-strong';

  return (
    <Action
      href={href}
      className={`inline-flex min-h-11 items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold transition-colors ${style}`}>
      {children}
      {!secondary ? <ArrowRight aria-hidden="true" className="size-4" /> : null}
    </Action>
  );
}

export function PageBannerVisual({ banner }) {
  if (!banner) return null;

  return (
    <section
      aria-labelledby={`page-banner-title-${banner.id}`}
      className="grid gap-6 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-line sm:p-6 md:grid-cols-[2fr_3fr] md:gap-8">
      <div className="flex flex-col items-start justify-center pb-2 md:py-6">
        <h2
          id={`page-banner-title-${banner.id}`}
          className="text-balance text-3xl font-bold leading-tight tracking-tight text-navy sm:text-4xl">
          {banner.title}
        </h2>
        {banner.subtitle ? (
          <p className="mt-3 max-w-2xl text-base leading-relaxed text-ink/70 sm:text-lg">
            {banner.subtitle}
          </p>
        ) : null}
        {banner.buttonText && banner.buttonLink ? (
          <div className="mt-6 flex flex-wrap gap-3">
            <BannerAction href={banner.buttonLink}>{banner.buttonText}</BannerAction>
            {banner.secondaryButtonText && banner.secondaryButtonLink ? (
              <BannerAction href={banner.secondaryButtonLink} secondary>
                {banner.secondaryButtonText}
              </BannerAction>
            ) : null}
          </div>
        ) : null}
      </div>
      <div className="relative order-first min-h-52 overflow-hidden rounded-xl sm:min-h-72 lg:min-h-80">
        <Image
          src={banner.backgroundImage}
          alt=""
          fill
          sizes="(min-width: 768px) 50vw, 100vw"
          className="object-cover"
        />
        {banner.foregroundImage ? (
          <Image
            src={banner.foregroundImage}
            alt=""
            fill
            sizes="(min-width: 768px) 50vw, 100vw"
            className="object-contain object-bottom"
          />
        ) : null}
        {/* <PhotoCredit
          credit={banner.backgroundImageCredit}
          sourceUrl={banner.backgroundImageSourceUrl}
          className="absolute bottom-0 right-0 z-10 rounded-tl-lg bg-navy px-2.5 py-1.5 text-white"
        /> */}
      </div>
    </section>
  );
}

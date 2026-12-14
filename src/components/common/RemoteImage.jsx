'use client';

import { ImageOff } from 'lucide-react';
import { useState } from 'react';

import { cn } from '@/lib/utils';

/** Admin-entered image URLs can point anywhere, so this uses a plain <img> with a graceful fallback. */
export function RemoteImage({ src, alt, className }) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div className={cn('flex items-center justify-center bg-[linear-gradient(135deg,#E2E8F0,#E8F4FD)] text-[#0193E8]', className)} role="img" aria-label={alt}>
        <ImageOff className="size-8 opacity-60" aria-hidden="true" />
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} loading="lazy" onError={() => setFailed(true)} className={cn('object-cover', className)} />
  );
}

import Image from 'next/image';

import icon from '@/app/icon.png';

export function Logo({ className = 'size-9' }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <Image src={icon} alt="" width={36} height={36} className={`${className} rounded-full object-cover`} />
      <span className="text-xl font-bold tracking-tight">Tripzo</span>
    </span>
  );
}

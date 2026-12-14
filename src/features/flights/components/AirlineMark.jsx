import { cn } from '@/lib/utils';

/** The airline's logo when the admin added one, otherwise its IATA code. */
export function AirlineMark({ name, code, logo, className }) {
  if (logo) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- admin-supplied logos may be on any https host
      <img src={logo} alt={`${name} logo`} className={cn('size-11 shrink-0 rounded-xl bg-white object-contain p-1 ring-1 ring-[#E2E8F0]', className)} />
    );
  }
  return (
    <span
      aria-hidden="true"
      className={cn('flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#012438] text-sm font-extrabold tracking-wide text-white', className)}
    >
      {code}
    </span>
  );
}

import { cn } from '@/lib/utils';

const inputClass =
  'h-12 w-full rounded-xl border border-[#E2E8F0] bg-white px-4 text-[length:var(--tz-input-text,15px)] font-medium text-[#17202A] placeholder:font-normal placeholder:text-[#17202A]/40 transition focus:border-[#0193E8] focus:outline-none focus:ring-4 focus:ring-[#0193E8]/15 disabled:bg-[#E8F4FD] disabled:text-[#17202A]/50';

export function Input({ className, invalid, ...props }) {
  return (
    <input
      className={cn(inputClass, invalid && 'border-red-500 focus:border-red-500 focus:ring-red-500/15', className)}
      aria-invalid={invalid ? 'true' : undefined}
      {...props}
    />
  );
}

export function Select({ className, invalid, children, ...props }) {
  return (
    <select
      className={cn(inputClass, 'appearance-none bg-[length:1rem] bg-[position:right_1rem_center] bg-no-repeat pr-10', invalid && 'border-red-500', className)}
      style={{
        backgroundImage:
          "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23012438' stroke-width='2.5' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")",
      }}
      aria-invalid={invalid ? 'true' : undefined}
      {...props}
    >
      {children}
    </select>
  );
}

export function Textarea({ className, invalid, ...props }) {
  return (
    <textarea
      className={cn(inputClass, 'h-auto min-h-24 py-3 leading-relaxed', invalid && 'border-red-500', className)}
      aria-invalid={invalid ? 'true' : undefined}
      {...props}
    />
  );
}

/** Label + control + error. The label wraps the control so it is always associated. */
export function Field({ label, error, hint, className, children }) {
  return (
    <label className={cn('block', className)}>
      <span className="mb-1.5 block text-[length:var(--tz-label-text,13px)] font-bold text-[#012438]">{label}</span>
      {children}
      {hint && !error ? <span className="mt-1.5 block text-xs text-[#17202A]/60">{hint}</span> : null}
      {error ? (
        <span role="alert" className="mt-1.5 block text-xs font-semibold text-red-600">
          {error}
        </span>
      ) : null}
    </label>
  );
}

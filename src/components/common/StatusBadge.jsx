import { cn } from '@/lib/utils';

const TONES = {
  good: 'bg-emerald-50 text-emerald-700 ring-emerald-600/25',
  warn: 'bg-amber-50 text-amber-800 ring-amber-600/30',
  bad: 'bg-red-50 text-red-700 ring-red-600/25',
  info: 'bg-sky-50 text-sky-800 ring-sky-600/25',
  neutral: 'bg-slate-100 text-slate-700 ring-slate-500/25',
};

const STATUS_TONE = {
  CONFIRMED: 'good', COMPLETED: 'good', SUCCESS: 'good', SIMULATED_SUCCESS: 'good', PAID: 'good',
  active: 'good', published: 'good', scheduled: 'good', completed: 'good',
  PENDING: 'warn', PENDING_PAYMENT: 'warn', unverified: 'warn',
  DRIVER_ASSIGNED: 'info', DRIVER_ARRIVING: 'info', ON_TRIP: 'info',
  CANCELLED: 'bad', cancelled: 'bad', FAILED: 'bad', expired: 'bad', suspended: 'bad',
  inactive: 'neutral', REFUNDED: 'neutral',
};

const LABELS = {
  PENDING_PAYMENT: 'Awaiting payment',
  SIMULATED_SUCCESS: 'Demo payment done',
  SUCCESS: 'Paid (demo)',
  DRIVER_ASSIGNED: 'Driver assigned',
  DRIVER_ARRIVING: 'Driver arriving',
  ON_TRIP: 'On trip',
};

function humanize(value) {
  const text = String(value).replace(/_/g, ' ').toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function StatusBadge({ status, label, className }) {
  if (!status) return <span className="text-[#020522]/40">—</span>;
  const tone = TONES[STATUS_TONE[status] || 'neutral'];
  return (
    <span className={cn('inline-flex items-center rounded-full px-2.5 py-1 text-xs font-bold ring-1 ring-inset', tone, className)}>
      {label || LABELS[status] || humanize(status)}
    </span>
  );
}

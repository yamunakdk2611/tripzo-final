import { cn } from '@/lib/utils';

const TONES = {
  good: 'bg-emerald-50 text-emerald-700 ring-emerald-600/25',
  warn: 'bg-amber-50 text-amber-800 ring-amber-600/30',
  bad: 'bg-red-50 text-red-700 ring-red-600/25',
  info: 'bg-sky-50 text-sky-800 ring-sky-600/25',
  neutral: 'bg-slate-100 text-slate-700 ring-slate-500/25',
};

const STATUS_TONE = {
  CONFIRMED: 'good', COMPLETED: 'good', SUCCESS: 'good', SIMULATED_SUCCESS: 'good', PAID: 'good', PARTIALLY_PAID: 'warn',
  active: 'good', published: 'good', scheduled: 'good', completed: 'good', approved: 'good', accepted: 'good', online: 'good',
  resolved: 'good',
  PENDING: 'warn', PENDING_PAYMENT: 'warn', unverified: 'warn', REQUESTED: 'warn', REFUND_PENDING: 'warn',
  pending: 'warn', submitted: 'warn', awaiting_user: 'warn', open: 'warn', NO_DRIVER_FOUND: 'warn',
  SEARCHING_DRIVER: 'info', DRIVER_ASSIGNED: 'info', ACCEPTED: 'info', DRIVER_ARRIVING: 'info', ARRIVED: 'info',
  IN_PROGRESS: 'info', ON_TRIP: 'info', in_progress: 'info',
  domestic: 'info', international: 'info',
  CANCELLED: 'bad', cancelled: 'bad', FAILED: 'bad', expired: 'bad', suspended: 'bad', rejected: 'bad',
  inactive: 'neutral', REFUNDED: 'neutral', offline: 'neutral', closed: 'neutral',
};

const LABELS = {
  PENDING_PAYMENT: 'Awaiting payment',
  SIMULATED_SUCCESS: 'Paid (simulated)',
  SUCCESS: 'Paid (simulated)',
  PARTIALLY_PAID: 'Deposit paid',
  REFUND_PENDING: 'Refund pending',
  REQUESTED: 'Requested',
  SEARCHING_DRIVER: 'Finding a driver',
  DRIVER_ASSIGNED: 'Offered to a driver',
  ACCEPTED: 'Driver on the way',
  DRIVER_ARRIVING: 'Driver arriving',
  ARRIVED: 'Driver arrived',
  IN_PROGRESS: 'On trip',
  NO_DRIVER_FOUND: 'No driver found',
  ON_TRIP: 'On trip',
  awaiting_user: 'Waiting for reply',
  in_progress: 'In progress',
};

function humanize(value) {
  const text = String(value).replace(/_/g, ' ').toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function StatusBadge({ status, label, className }) {
  if (!status) return <span className="text-[#17202A]/40">—</span>;
  const tone = TONES[STATUS_TONE[status] || 'neutral'];
  return (
    <span className={cn('inline-flex items-center rounded-full px-2.5 py-1 text-xs font-bold ring-1 ring-inset', tone, className)}>
      {label || LABELS[status] || humanize(status)}
    </span>
  );
}

'use client';

import { Armchair, CircleUserRound } from 'lucide-react';

import { cn } from '@/lib/utils';

const STATE_STYLES = {
  available: 'bg-white text-[#012438] ring-[#94A3B8] hover:bg-[#E8F4FD] hover:ring-[#0193E8]',
  selected: 'bg-tz-accent text-white ring-tz-accent-strong',
  booked: 'cursor-not-allowed bg-slate-200 text-slate-400 ring-slate-300',
  reserved: 'cursor-not-allowed bg-amber-100 text-amber-700 ring-amber-300',
};

const STATE_LABELS = { available: 'available', selected: 'selected', booked: 'booked', reserved: 'reserved by the operator' };

function Seat({ label, state, onToggle }) {
  const unavailable = state === 'booked' || state === 'reserved';
  return (
    <button
      type="button"
      onClick={() => onToggle(label)}
      disabled={unavailable}
      aria-pressed={state === 'selected'}
      aria-label={`Seat ${label}, ${STATE_LABELS[state]}`}
      className={cn(
        'flex size-10 flex-col items-center justify-center rounded-lg text-[10px] font-extrabold ring-1 transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0193E8]/40 sm:size-11',
        STATE_STYLES[state],
      )}
    >
      <Armchair className="size-4" aria-hidden="true" />
      {label}
    </button>
  );
}

function LegendItem({ state, label }) {
  return (
    <li className="flex items-center gap-2">
      <span aria-hidden="true" className={cn('size-4 rounded ring-1', STATE_STYLES[state])} />
      {label}
    </li>
  );
}

/**
 * Bus seat plan seen from above, driver at the front. Seats taken by other bookings or held back
 * by the operator can't be chosen; the server re-checks every seat when the booking is made.
 */
export function SeatMap({ layout, reservedSeats, occupiedSeats, selected, maxSeats, onChange }) {
  const reserved = new Set(reservedSeats);
  const booked = new Set(occupiedSeats);
  const chosen = new Set(selected);

  const stateOf = (seat) => {
    if (booked.has(seat)) return 'booked';
    if (reserved.has(seat)) return 'reserved';
    return chosen.has(seat) ? 'selected' : 'available';
  };

  function toggle(seat) {
    if (chosen.has(seat)) return onChange(selected.filter((item) => item !== seat));
    if (selected.length >= maxSeats) return onChange([...selected.slice(1), seat]);
    return onChange([...selected, seat]);
  }

  const seat = (label) => <Seat key={label} label={label} state={stateOf(label)} onToggle={toggle} />;

  return (
    <div>
      <ul className="mb-4 flex flex-wrap gap-x-4 gap-y-2 text-xs font-semibold text-[#17202A]/70" aria-label="Seat legend">
        <LegendItem state="available" label="Available" />
        <LegendItem state="selected" label="Your seats" />
        <LegendItem state="booked" label="Booked" />
        <LegendItem state="reserved" label="Reserved" />
      </ul>
      <div className="mx-auto w-fit rounded-[2rem] bg-[#F7F9FB] p-4 ring-1 ring-[#E2E8F0] sm:p-5" role="group" aria-label="Seat plan, front of the vehicle at the top">
        <div className="mb-4 flex items-center justify-between border-b border-dashed border-[#CBD5E1] pb-3 text-xs font-bold text-[#17202A]/55">
          <span>Front</span>
          <span className="flex items-center gap-1">
            <CircleUserRound className="size-5" aria-hidden="true" /> Driver
          </span>
        </div>
        <div className="space-y-2">
          {layout.map((row) =>
            row.back ? (
              <div key={row.row} className="flex justify-center gap-2 pt-2">
                {row.back.map(seat)}
              </div>
            ) : (
              <div key={row.row} className="flex items-center gap-2">
                <div className="flex gap-2">{row.left.map(seat)}</div>
                <span aria-hidden="true" className="w-6 text-center text-[10px] font-bold text-[#17202A]/35 sm:w-8">
                  {row.row}
                </span>
                <div className="flex gap-2">{row.right.map(seat)}</div>
              </div>
            ),
          )}
        </div>
      </div>
    </div>
  );
}

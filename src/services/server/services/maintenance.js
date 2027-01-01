import pool from "../db.js";
import { nepalDateTime, todayInNepal } from "../../../lib/format.js";

/*
 * Status changes that only depend on time passing: confirmed trips whose dates are over become COMPLETED, and
 * bus departures that have arrived are marked completed. Run lazily (at most every 10 minutes per server
 * process) when accounts, dashboards or provider portals load, so no scheduler is needed.
 */

const INTERVAL_MS = 10 * 60 * 1000;
let lastRun = 0;
let running = null;

async function completeFinishedTrips() {
  const today = todayInNepal();
  const now = nepalDateTime();
  // A flight booking is complete the day after its last flight; a stay on its check-out day; a bus trip once it arrives.
  await pool.execute(
    "UPDATE bookings SET booking_status = 'COMPLETED' WHERE booking_status = 'CONFIRMED' AND COALESCE(return_date, travel_date) < ?",
    [today],
  );
  await pool.execute("UPDATE hotel_reservations SET status = 'COMPLETED' WHERE status = 'CONFIRMED' AND check_out <= ?", [today]);
  await pool.execute(
    `UPDATE bus_bookings bk JOIN bus_schedules s ON s.id = bk.schedule_id
     SET bk.status = 'COMPLETED' WHERE bk.status = 'CONFIRMED'
       AND TIMESTAMP(bk.travel_date, TIME(s.departure_at))
           + INTERVAL TIMESTAMPDIFF(MINUTE, s.departure_at, s.arrival_at) MINUTE < ?`,
    [now],
  );
  await pool.execute(
    `UPDATE bus_schedules SET schedule_status = 'completed'
     WHERE schedule_status = 'scheduled' AND effective_until IS NOT NULL AND effective_until < ?
       AND TIMESTAMP(effective_until, TIME(departure_at))
           + INTERVAL TIMESTAMPDIFF(MINUTE, departure_at, arrival_at) MINUTE < ?`,
    [today, now],
  );
}

export function runMaintenance({ force = false } = {}) {
  if (running) return running;
  if (!force && Date.now() - lastRun < INTERVAL_MS) return Promise.resolve();
  lastRun = Date.now();
  running = completeFinishedTrips()
    .catch((error) => console.error("Tripzo maintenance step failed", { code: error.code || error.message }))
    .finally(() => {
      running = null;
    });
  return running;
}

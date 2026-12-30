/** Convert a local HH:mm departure time to minutes after midnight. */
export function minuteOfDay(value) {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(value ?? ""));
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

/** A missing allocation has no Tripzo limit; a configured allocation must fit the whole seated party. */
export function hasCapacity(seatsAvailable, seatsNeeded = 1) {
  return seatsAvailable === null || seatsAvailable === undefined || Number(seatsAvailable) >= seatsNeeded;
}

/**
 * Keep flights inside the configured window around a requested local time and rank them by
 * absolute difference. Without a requested time, return all flights in departure order.
 */
export function rankFlightTimes(flights, requestedTime = null, windowMinutes = 120) {
  const target = minuteOfDay(requestedTime);
  const window = Number.isFinite(Number(windowMinutes)) ? Math.max(0, Number(windowMinutes)) : 120;
  const ranked = flights
    .map((flight) => {
      const departure = minuteOfDay(flight.dep);
      if (departure === null) return null;
      const difference = target === null ? null : departure - target;
      return { flight: { ...flight, departureTimeDifferenceMinutes: difference }, departure, difference };
    })
    .filter(Boolean)
    .filter(({ difference }) => difference === null || Math.abs(difference) <= window);

  ranked.sort((left, right) => {
    if (target !== null) {
      const distance = Math.abs(left.difference) - Math.abs(right.difference);
      if (distance) return distance;
    }
    return left.departure - right.departure || Number(left.flight.id) - Number(right.flight.id);
  });

  return ranked.map(({ flight }) => flight);
}

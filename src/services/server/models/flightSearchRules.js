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
 * Rank every flight by distance from a requested local time. Without a requested time, return
 * all flights in departure order.
 */
export function rankFlightTimes(flights, requestedTime = null) {
  const target = minuteOfDay(requestedTime);
  const ranked = flights
    .map((flight) => {
      const departure = minuteOfDay(flight.dep);
      if (departure === null) return null;
      const difference = target === null ? null : departure - target;
      return { flight: { ...flight, departureTimeDifferenceMinutes: difference }, departure, difference };
    })
    .filter(Boolean);

  ranked.sort((left, right) => {
    if (target !== null) {
      const distance = Math.abs(left.difference) - Math.abs(right.difference);
      if (distance) return distance;
    }
    return left.departure - right.departure || Number(left.flight.id) - Number(right.flight.id);
  });

  return ranked.map(({ flight }) => flight);
}

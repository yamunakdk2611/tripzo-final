/** Booking reference formats issued by the API (see Booking.js and travelController.js). */
export const BOOKING_REFERENCES = {
  flight: { prefix: 'TZ-DEMO-', pattern: /^TZ-DEMO-[A-F0-9]{20}$/, basePath: '/flights/booking' },
  hotel: { prefix: 'HTL-', pattern: /^HTL-[A-F0-9]{24}$/, basePath: '/stays/booking' },
  taxi: { prefix: 'TAX-', pattern: /^TAX-[A-F0-9]{24}$/, basePath: '/taxi/booking' },
  bus: { prefix: 'BUS-', pattern: /^BUS-[A-F0-9]{24}$/, basePath: '/buses/booking' },
} as const;

export type BookingKind = keyof typeof BOOKING_REFERENCES;

export function normalizeReference(value: string): string {
  return value.replace(/\s+/g, '').toUpperCase();
}

export function isBookingReference(kind: BookingKind, value: string): boolean {
  return BOOKING_REFERENCES[kind].pattern.test(normalizeReference(value));
}

/** The confirmation page for any valid reference, or null. */
export function bookingPath(value: string): string | null {
  const reference = normalizeReference(value);
  const match = Object.values(BOOKING_REFERENCES).find(({ pattern }) => pattern.test(reference));
  return match ? `${match.basePath}/${reference}` : null;
}

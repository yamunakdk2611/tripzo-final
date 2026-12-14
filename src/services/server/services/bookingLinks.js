/** Customer-facing page for a booking, by service. Used in notifications and support tickets. */
export const BOOKING_LINKS = {
  flight: (reference) => `/flights/booking/${reference}`,
  hotel: (reference) => `/stays/booking/${reference}`,
  taxi: (reference) => `/taxi/booking/${reference}`,
  bus: (reference) => `/buses/booking/${reference}`,
};

export const BOOKING_PATTERNS = {
  flight: /^TZ-DEMO-[A-F0-9]{20}$/,
  hotel: /^HTL-[A-F0-9]{24}$/,
  taxi: /^TAX-[A-F0-9]{24}$/,
  bus: /^BUS-[A-F0-9]{24}$/,
};

/** The service a booking reference belongs to, or null. */
export function serviceOfReference(reference) {
  const value = String(reference || "").trim().toUpperCase();
  return Object.keys(BOOKING_PATTERNS).find((service) => BOOKING_PATTERNS[service].test(value)) || null;
}

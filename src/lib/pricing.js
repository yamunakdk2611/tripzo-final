/**
 * Price maths shared by the API (which is authoritative) and the booking screens (which preview it).
 * Rates come from admin settings; every default is neutral so no charge appears until an admin sets one.
 */

export const PRICED_SERVICES = ['flight', 'hotel', 'taxi', 'bus'];

export const DEFAULT_PRICING = {
  flight: { discountPercent: 0, taxPercent: 0, serviceFee: 0, childFarePercent: 100, infantFarePercent: 100 },
  hotel: { discountPercent: 0, taxPercent: 0, serviceFee: 0 },
  taxi: { discountPercent: 0, taxPercent: 0, serviceFee: 0 },
  bus: { discountPercent: 0, taxPercent: 0, serviceFee: 0 },
};

export const PRICING_LIMITS = {
  discountPercent: { min: 0, max: 100 },
  taxPercent: { min: 0, max: 100 },
  serviceFee: { min: 0, max: 1000000 },
  childFarePercent: { min: 0, max: 100 },
  infantFarePercent: { min: 0, max: 100 },
};

export const roundMoney = (value) => Math.round((Number(value) + Number.EPSILON) * 100) / 100;

/**
 * subtotal → discount → tax on the discounted amount → flat service fee per booking.
 * Returns every line so the UI and the stored booking show the same breakdown.
 */
export function priceTotals(subtotal, pricing = {}) {
  const base = roundMoney(Math.max(0, Number(subtotal) || 0));
  const discount = roundMoney((base * (Number(pricing.discountPercent) || 0)) / 100);
  const taxable = roundMoney(base - discount);
  const tax = roundMoney((taxable * (Number(pricing.taxPercent) || 0)) / 100);
  const serviceFee = roundMoney(Number(pricing.serviceFee) || 0);
  return { subtotal: base, discount, tax, serviceFee, total: roundMoney(taxable + tax + serviceFee) };
}

/** Fare for one traveller of a given type; seat-less infants and children use the admin percentages. */
export function travellerFare(fare, type, pricing = DEFAULT_PRICING.flight) {
  const amount = Number(fare) || 0;
  if (type === 'CHILD') return roundMoney((amount * (pricing.childFarePercent ?? 100)) / 100);
  if (type === 'INFANT') return roundMoney((amount * (pricing.infantFarePercent ?? 100)) / 100);
  return roundMoney(amount);
}

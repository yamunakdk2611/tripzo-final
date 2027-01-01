import { notFound } from 'next/navigation';

import FlightCheckoutPage from '@/features/flights/components/FlightCheckoutPage';
import { MAX_SEATED } from '@/features/flights/lib/display';
import { isIsoDate } from '@/lib/format';

export const metadata = { title: 'Book your flight' };

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? '';
const id = (value: string) => (/^\d{1,18}$/.test(value) && Number(value) > 0 ? value : null);
const count = (value: string, min: number, max: number) => {
  const number = Number(value || min);
  return Number.isInteger(number) && number >= min && number <= max ? number : null;
};

export default async function Page({ searchParams }: PageProps<'/flights/checkout'>) {
  const query = await searchParams;
  const outbound = { flightId: id(one(query.outFlight)), fareId: id(one(query.outFare)), date: one(query.outDate) };
  const hasReturn = Boolean(one(query.retFlight));
  const inbound = hasReturn ? { flightId: id(one(query.retFlight)), fareId: id(one(query.retFare)), date: one(query.retDate) } : null;
  const party = {
    adults: count(one(query.adults), 1, MAX_SEATED),
    children: count(one(query.children), 0, MAX_SEATED - 1),
    infants: count(one(query.infants), 0, MAX_SEATED),
  };
  const search = {
    from: one(query.from).toUpperCase(),
    to: one(query.to).toUpperCase(),
    departureTime: one(query.time),
  };

  const legs = [outbound, inbound].filter((leg) => leg !== null);
  if (legs.some((leg) => !leg.flightId || !leg.fareId || !isIsoDate(leg.date))) notFound();
  if (party.adults === null || party.children === null || party.infants === null) notFound();
  if (party.adults + party.children > MAX_SEATED || party.infants > party.adults) notFound();

  return <FlightCheckoutPage outbound={outbound} inbound={inbound} party={party} search={search} />;
}

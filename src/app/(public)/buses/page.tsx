import { ComingSoon } from '@/components/common/ComingSoon';

export const metadata = { title: 'Buses' };

export default function Page() {
  return (
    <ComingSoon
      title="Bus tickets"
      description="Intercity buses are on the way."
      reason="Tripzo isn’t connected to any bus operator yet, so there are no real routes, seats or fares to show. Rather than display made-up availability, this page stays closed until bus inventory is added."
      alternatives={[
        { href: '/flights', label: 'Search flights' },
        { href: '/taxi', label: 'Book an airport taxi' },
      ]}
    />
  );
}

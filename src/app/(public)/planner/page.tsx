import { ComingSoon } from '@/components/common/ComingSoon';

export const metadata = { title: 'Trip planner' };

export default function Page() {
  return (
    <ComingSoon
      title="Trip planner"
      description="Itineraries built around your dates and budget."
      reason="The planner needs an AI provider and a travel-content source that haven’t been connected to Tripzo yet. Until they are, it can’t produce itineraries you could rely on."
      alternatives={[
        { href: '/flights', label: 'Search flights' },
        { href: '/stays', label: 'Browse stays' },
      ]}
    />
  );
}

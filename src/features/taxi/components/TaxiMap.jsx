'use client';

import dynamic from 'next/dynamic';

const TaxiMapCanvas = dynamic(() => import('./TaxiMapCanvas'), {
  ssr: false,
  loading: () => <div className="h-80 animate-pulse rounded-xl bg-mist" aria-label="Loading map" />,
});

export function TaxiMap(props) {
  return <TaxiMapCanvas {...props} />;
}

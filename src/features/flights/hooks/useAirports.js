'use client';

import { useRequest } from '@/hooks/useRequest';
import { flightsService } from '@/features/flights/services/flights';

export function useAirports() {
  const { data, error, loading, reload } = useRequest(() => flightsService.airports(), []);

  return { airports: data || [], error, loading, reload };
}

export function airportLabel(airport) {
  return `${airport.city} (${airport.iata_code})`;
}

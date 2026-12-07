'use client';

import { useRequest } from '@/hooks/useRequest';
import { flightsService } from '@/features/flights/services/flights';

let cachedAirports = null;

export function useAirports() {
  const { data, error, loading, reload } = useRequest(async () => {
    if (!cachedAirports) cachedAirports = await flightsService.airports();
    return cachedAirports;
  }, []);

  return { airports: data || [], error, loading, reload };
}

export function airportLabel(airport) {
  return `${airport.city} (${airport.iata_code})`;
}

'use client';

import { useCallback, useRef, useState } from 'react';

import { flightsService } from '@/features/flights/services/flights';

const IDLE = { status: 'idle', items: [], error: null };

export function useFlightSearch() {
  const [query, setQuery] = useState(null);
  const [schedules, setSchedules] = useState(IDLE);
  const latest = useRef(0);

  const search = useCallback(async (nextQuery) => {
    const id = ++latest.current;
    setQuery(nextQuery);
    setSchedules({ status: 'loading', items: [], error: null });
    try {
      const items = await flightsService.search(nextQuery);
      if (id === latest.current) setSchedules({ status: 'done', items, error: null });
    } catch (error) {
      if (id === latest.current) setSchedules({ status: 'error', items: [], error });
    }
  }, []);

  return { query, schedules, search };
}

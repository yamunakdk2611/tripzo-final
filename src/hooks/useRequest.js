'use client';

import { useCallback, useEffect, useState } from 'react';

/**
 * Runs an async fetcher and tracks { data, error, loading }.
 * Re-runs when `deps` (primitive values) change or `reload()` is called.
 * Pass { enabled: false } to hold off. While a new request is in flight `data` is null.
 */
export function useRequest(fetcher, deps = [], { enabled = true } = {}) {
  const [tick, setTick] = useState(0);
  const [result, setResult] = useState({ token: null, data: null, error: null });
  const token = `${tick}|${deps.join('|')}`;

  useEffect(() => {
    if (!enabled) return undefined;
    let active = true;
    fetcher()
      .then((data) => active && setResult({ token, data, error: null }))
      .catch((error) => active && setResult({ token, data: null, error }));
    return () => {
      active = false;
    };
    // The fetcher is recreated every render; `token` captures everything that should trigger a refetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, enabled]);

  const settled = result.token === token;
  const reload = useCallback(() => setTick((value) => value + 1), []);

  return {
    data: settled ? result.data : null,
    error: settled ? result.error : null,
    loading: enabled && !settled,
    reload,
  };
}

import { useCallback, useEffect, useState } from 'react';
import { api } from './api';

interface UseFetchResult<T> {
  data: T | null;
  loading: boolean;
  error: Error | null;
  reload: () => void;
}

/**
 * Minimal data-fetching hook. Re-runs when the URL or query string changes; aborts
 * the in-flight request if the component unmounts or deps change underneath it.
 */
export function useFetch<T>(
  path: string,
  query?: Record<string, string | number | boolean | undefined | null>,
): UseFetchResult<T> {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [tick, setTick] = useState(0);

  // Stringify query so the effect dep is stable; saves dancing with deep-equality.
  const queryKey = query ? JSON.stringify(query) : '';

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    api<T>(path, { query, signal: controller.signal })
      .then(res => {
        // Don't update state after the controller has aborted -- the original
        // implementation called setData unconditionally and produced a React
        // warning when the abort fired between fetch resolving and this
        // callback running.
        if (controller.signal.aborted) return;
        setData(res);
      })
      .catch(err => {
        if (controller.signal.aborted) return;
        if (err.name === 'AbortError') return;
        setError(err as Error);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, queryKey, tick]);

  const reload = useCallback(() => setTick(t => t + 1), []);
  return { data, loading, error, reload };
}

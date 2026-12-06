import { useState, useEffect, useCallback, useRef } from 'react';

// In-memory SWR cache + in-flight request deduplication for fast navigation & zero duplicate calls
const responseCache = new Map();
const inflightRequests = new Map();

export function invalidateFetchCache(keyOrPrefix = '') {
  if (!keyOrPrefix) {
    responseCache.clear();
    return;
  }
  for (const key of responseCache.keys()) {
    if (key === keyOrPrefix || key.startsWith(keyOrPrefix)) {
      responseCache.delete(key);
    }
  }
}

export async function prefetchData(key, fetcher, staleTime = 30000) {
  if (!key || typeof fetcher !== 'function') return null;
  const cached = responseCache.get(key);
  if (cached && Date.now() - cached.timestamp < staleTime) {
    return cached.data;
  }
  if (inflightRequests.has(key)) {
    return inflightRequests.get(key);
  }
  const promise = Promise.resolve()
    .then(() => fetcher())
    .then((result) => {
      responseCache.set(key, { data: result, timestamp: Date.now() });
      return result;
    })
    .finally(() => {
      inflightRequests.delete(key);
    });
  inflightRequests.set(key, promise);
  return promise;
}

/**
 * High-speed data fetching hook with SWR caching, in-flight deduplication,
 * AbortController cancellation, and optimistic local mutation.
 */
export function useFetch(key, fetcher, options = {}) {
  const {
    enabled = true,
    staleTime = 30000,
    initialData = null,
    refetchInterval = null,
    onSuccess = null
  } = options;

  const cachedEntry = key ? responseCache.get(key) : null;
  const [data, setData] = useState(() => (cachedEntry ? cachedEntry.data : initialData));
  const [loading, setLoading] = useState(() => Boolean(enabled && key && !cachedEntry));
  const [error, setError] = useState(null);

  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  const execute = useCallback(
    async ({ force = false, silent = false } = {}) => {
      if (!enabled || !key || typeof fetcherRef.current !== 'function') return null;

      const cached = responseCache.get(key);
      const isFresh = cached && Date.now() - cached.timestamp < staleTime;
      if (!force && isFresh) {
        setData(cached.data);
        setLoading(false);
        return cached.data;
      }

      if (!silent && !cached) {
        setLoading(true);
      }
      setError(null);

      try {
        let promise = !force ? inflightRequests.get(key) : null;
        if (!promise) {
          const controller = new AbortController();
          promise = Promise.resolve()
            .then(() => fetcherRef.current({ signal: controller.signal }))
            .then((result) => {
              responseCache.set(key, { data: result, timestamp: Date.now() });
              return result;
            })
            .finally(() => {
              inflightRequests.delete(key);
            });
          inflightRequests.set(key, promise);
        }

        const result = await promise;
        setData(result);
        setLoading(false);
        if (onSuccess) onSuccess(result);
        return result;
      } catch (err) {
        if (err?.name !== 'AbortError') {
          setError(err);
          setLoading(false);
        }
        return null;
      }
    },
    [enabled, key, staleTime]
  );

  useEffect(() => {
    if (enabled && key) {
      execute();
    }
  }, [enabled, key, execute]);

  useEffect(() => {
    if (!enabled || !key || !refetchInterval) return undefined;
    const timer = setInterval(() => {
      execute({ force: true, silent: true });
    }, refetchInterval);
    return () => clearInterval(timer);
  }, [enabled, key, refetchInterval, execute]);

  const mutate = useCallback(
    (updater) => {
      setData((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        if (key) {
          responseCache.set(key, { data: next, timestamp: Date.now() });
        }
        return next;
      });
    },
    [key]
  );

  return {
    data,
    loading,
    error,
    refetch: () => execute({ force: true }),
    mutate
  };
}

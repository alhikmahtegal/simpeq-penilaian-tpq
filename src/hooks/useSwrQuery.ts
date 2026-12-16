import { useCallback, useEffect, useRef, useState } from 'react';
import { CACHE, apiCall, makeCacheKey } from '../services/api';

interface UseSwrOptions {
  freshMs?: number;
  skipBackground?: boolean;
  enabled?: boolean;
}

export function useSwrQuery<T>(
  action: string,
  payload: Record<string, unknown>,
  options: UseSwrOptions = {}
) {
  const { freshMs = 15000, skipBackground = false, enabled = true } = options;
  const serializedPayload = JSON.stringify(payload || {});
  const cacheKey = makeCacheKey(action, payload);

  const [data, setData] = useState<T | null>(() => (enabled ? CACHE.get<T>(cacheKey) : null));
  const [loading, setLoading] = useState<boolean>(() => (enabled ? !CACHE.get(cacheKey) : false));
  const [error, setError] = useState<string>('');
  const seqRef = useRef(0);

  const fetchLatest = useCallback(
    async (force = false) => {
      if (!enabled) return;
      const mySeq = ++seqRef.current;
      const parsedPayload = JSON.parse(serializedPayload) as Record<string, unknown>;
      const cached = CACHE.get<T>(cacheKey);

      if (cached) {
        setData(cached);
        setLoading(false);
        setError('');
        if (!force && (skipBackground || CACHE.isFresh(cacheKey, freshMs))) {
          return;
        }
      } else {
        setData(null);
        setLoading(true);
        setError('');
      }

      try {
        const res = await apiCall<T>(action, parsedPayload, Boolean(cached));
        if (seqRef.current !== mySeq) return;
        setData((prev) => {
          if (prev && JSON.stringify(prev) === JSON.stringify(res)) return prev;
          return res;
        });
        setError('');
      } catch (err) {
        if (seqRef.current !== mySeq) return;
        if (!cached) {
          setError(err instanceof Error ? err.message : String(err));
        }
      } finally {
        if (seqRef.current === mySeq) {
          setLoading(false);
        }
      }
    },
    [action, cacheKey, enabled, freshMs, serializedPayload, skipBackground]
  );

  useEffect(() => {
    void fetchLatest(false);
    return () => {
      seqRef.current += 1;
    };
  }, [fetchLatest]);

  return {
    data,
    loading,
    error,
    refetch: () => fetchLatest(true),
  };
}

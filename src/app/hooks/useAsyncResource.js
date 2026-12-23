import { useCallback, useEffect, useState } from 'react';
import { createResourceLoader } from '../../utils/asyncResource';

export function useAsyncResource(key, load, intervalMs = 0) {
  const [state, setState] = useState(null);
  const [revision, setRevision] = useState(0);
  const current = state?.key === key ? state : null;

  const refresh = useCallback(() => {
    setState({ key, status: 'loading', data: null, error: null });
    setRevision((value) => value + 1);
  }, [key]);

  useEffect(() => {
    const loader = createResourceLoader(
      load,
      (data) => setState({ key, status: 'success', data, error: null }),
      (error) => setState({
        key,
        status: 'error',
        data: null,
        error: error?.message || 'Could not load data. Please try again.',
      }),
    );
    loader.run();
    const timer = intervalMs ? setInterval(() => loader.run(), intervalMs) : null;
    return () => {
      loader.dispose();
      if (timer) clearInterval(timer);
    };
  }, [key, load, intervalMs, revision]);

  return { status: current?.status ?? 'loading', data: current?.data ?? null, error: current?.error ?? null, refresh };
}

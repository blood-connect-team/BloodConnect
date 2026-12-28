import { useCallback, useEffect, useRef, useState } from 'react';
import { createResourceLoader } from '../../utils/asyncResource';

export function useAsyncResource(key, load, intervalMs = 0) {
  const [state, setState] = useState(null);
  const [revision, setRevision] = useState({ id: 0, background: false });
  const loaderRef = useRef(null);
  const current = state?.key === key ? state : null;

  const refresh = useCallback(() => {
    setState({ key, status: 'loading', data: null, error: null });
    setRevision((value) => ({ id: value.id + 1, background: false }));
  }, [key]);
  const revalidate = useCallback(() => {
    loaderRef.current?.run();
  }, []);

  useEffect(() => {
    const loader = createResourceLoader(
      load,
      (data) => setState({ key, status: 'success', data, error: null }),
      (error) => {
        const message = error?.message || 'Could not load data. Please try again.';
        setState((previous) => previous?.key === key && previous.status === 'success'
          ? { ...previous, backgroundError: message }
          : { key, status: 'error', data: null, error: message });
      },
    );
    loaderRef.current = loader;
    loader.run();
    const poll = () => { if (document.visibilityState !== 'hidden') loader.run(); };
    const timer = intervalMs ? setInterval(poll, intervalMs) : null;
    if (intervalMs) document.addEventListener('visibilitychange', poll);
    if (intervalMs) window.addEventListener('focus', poll);
    return () => {
      loader.dispose();
      if (loaderRef.current === loader) loaderRef.current = null;
      if (timer) clearInterval(timer);
      if (intervalMs) document.removeEventListener('visibilitychange', poll);
      if (intervalMs) window.removeEventListener('focus', poll);
    };
  }, [key, load, intervalMs, revision]);

  return { status: current?.status ?? 'loading', data: current?.data ?? null, error: current?.error ?? null,
    backgroundError: current?.backgroundError ?? null, refresh, revalidate };
}

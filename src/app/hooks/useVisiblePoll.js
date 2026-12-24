import { useEffect } from 'react';

export function useVisiblePoll(load, interval = 60000) {
  useEffect(() => {
    const poll = () => { if (document.visibilityState === 'visible') load(); };
    poll();
    const timer = setInterval(poll, interval);
    document.addEventListener('visibilitychange', poll);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', poll); };
  }, [load, interval]);
}

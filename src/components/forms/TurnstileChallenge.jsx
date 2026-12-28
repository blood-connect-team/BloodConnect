import { useEffect, useRef, useState } from 'react';

const SCRIPT_ID = 'cloudflare-turnstile-script';
const SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY;
const LOAD_TIMEOUT = 15000;

export function TurnstileChallenge({ onTokenChange, resetKey }) {
  const containerRef = useRef(null);
  const [status, setStatus] = useState(SITE_KEY ? 'loading' : 'unavailable');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!SITE_KEY || !containerRef.current) return undefined;
    const container = containerRef.current;
    let active = true;
    let widgetId = null;
    let finished = false;
    const fail = () => {
      if (!active || finished) return;
      finished = true;
      clearTimeout(timer);
      onTokenChange('');
      setStatus('error');
      active = false;
    };
    const ready = () => {
      if (!active || finished) return;
      finished = true;
      clearTimeout(timer);
      setStatus('ready');
    };
    const timer = setTimeout(fail, LOAD_TIMEOUT);
    const observer = new MutationObserver(() => {
      if (container.querySelector('iframe')) ready();
    });
    observer.observe(container, { childList: true, subtree: true });
    const renderWidget = () => {
      if (!active || finished || !window.turnstile || widgetId !== null) return;
      try {
        widgetId = window.turnstile.render(container, {
          sitekey: SITE_KEY,
          action: 'blood_request',
          callback: (token) => {
            if (!active) return;
            ready();
            onTokenChange(token);
          },
          'expired-callback': () => {
            if (!active) return;
            onTokenChange('');
            setStatus('expired');
          },
          'error-callback': () => {
            if (!active) return;
            clearTimeout(timer);
            finished = true;
            onTokenChange('');
            setStatus('error');
          },
        });
        if (container.querySelector('iframe')) ready();
      } catch { fail(); }
    };

    let script = document.getElementById(SCRIPT_ID);
    if (attempt && !window.turnstile && script) {
      script.remove();
      script = null;
    }
    if (!script && !window.turnstile) {
      script = document.createElement('script');
      script.id = SCRIPT_ID;
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }
    script?.addEventListener('load', renderWidget);
    script?.addEventListener('error', fail);
    if (window.turnstile) renderWidget();

    return () => {
      active = false;
      clearTimeout(timer);
      observer.disconnect();
      script?.removeEventListener('load', renderWidget);
      script?.removeEventListener('error', fail);
      if (widgetId !== null && window.turnstile) window.turnstile.remove(widgetId);
    };
  }, [onTokenChange, resetKey, attempt]);

  const retry = () => {
    onTokenChange('');
    setStatus('loading');
    setAttempt((value) => value + 1);
  };
  if (!SITE_KEY) {
    return <p role="alert" className="text-sm text-amber-800">Request verification is not configured yet. Please try again later.</p>;
  }
  return (
    <div className="space-y-2">
      <div ref={containerRef} aria-label="Request verification" />
      {status === 'loading' && <p role="status" className="text-sm">Loading request verification…</p>}
      {(status === 'error' || status === 'expired') && <div role="alert" className="text-sm text-red-700">
        <p>{status === 'expired' ? 'Verification expired. Please verify again.' : 'Verification could not load. Check your connection and retry.'}</p>
        <button type="button" onClick={retry} className="font-bold underline">Retry verification</button>
      </div>}
    </div>
  );
}

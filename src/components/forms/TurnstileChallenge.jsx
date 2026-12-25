import { useEffect, useRef, useState } from 'react';

const SCRIPT_ID = 'cloudflare-turnstile-script';
const SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY;

export function TurnstileChallenge({ onTokenChange, resetKey }) {
  const containerRef = useRef(null);
  const widgetId = useRef(null);
  const [status, setStatus] = useState(SITE_KEY ? 'loading' : 'unavailable');

  useEffect(() => {
    if (!SITE_KEY || !containerRef.current) return undefined;
    let active = true;
    let rendered = false;

    const renderWidget = () => {
      if (!active || rendered || !window.turnstile || !containerRef.current) return;
      rendered = true;
      widgetId.current = window.turnstile.render(containerRef.current, {
        sitekey: SITE_KEY,
        action: 'blood_request',
        callback: (token) => {
          onTokenChange(token);
          setStatus('ready');
        },
        'expired-callback': () => onTokenChange(''),
        'error-callback': () => {
          onTokenChange('');
          setStatus('error');
        },
      });
      setStatus('ready');
    };

    let script = document.getElementById(SCRIPT_ID);
    if (!script) {
      script = document.createElement('script');
      script.id = SCRIPT_ID;
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }
    const showLoadError = () => active && setStatus('error');
    script.addEventListener('load', renderWidget);
    script.addEventListener('error', showLoadError);
    if (window.turnstile) renderWidget();

    return () => {
      active = false;
      script.removeEventListener('load', renderWidget);
      script.removeEventListener('error', showLoadError);
      if (widgetId.current !== null && window.turnstile) window.turnstile.remove(widgetId.current);
      widgetId.current = null;
    };
  }, [onTokenChange, resetKey]);

  if (!SITE_KEY) {
    return <p role="alert" className="text-sm text-amber-800">Request verification is not configured yet. Please try again later.</p>;
  }

  return (
    <div className="space-y-2">
      <div ref={containerRef} aria-label="Request verification" />
      {status === 'error' && <p role="alert" className="text-sm text-red-700">Verification could not load. Check your connection and retry.</p>}
    </div>
  );
}

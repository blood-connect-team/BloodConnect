import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { TrustLayout } from '../Policy/TrustLayout';
import { unsubscribeFromEmailAlerts } from '../../services/profile';
import { isValidUnsubscribeToken } from '../../utils/alertPreferences';

export default function Unsubscribe() {
  const [params] = useSearchParams();
  const token = params.get('token')?.trim() ?? '';
  const validFormat = isValidUnsubscribeToken(token);
  const [status, setStatus] = useState(() => (validFormat ? 'loading' : 'invalid'));
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    if (!validFormat) return undefined;
    let active = true;
    unsubscribeFromEmailAlerts(token)
      .then((ok) => { if (active) setStatus(ok ? 'done' : 'invalid'); })
      .catch((error) => {
        if (active) { setErrorMessage(error.message); setStatus('error'); }
      });
    return () => { active = false; };
  }, [token, validFormat]);

  return <TrustLayout active="email">
    <header className="trust-title"><div><h1>Email Preferences</h1>
      <span className="trust-urdu" lang="ur" dir="rtl" aria-hidden="true">ای میل کی ترجیحات</span></div></header>
    <section className="trust-card">
      {status === 'loading' && <div role="status"><h2>Updating email preferences…</h2><p>Please wait a moment.</p></div>}
      {status === 'done' && <div role="status"><h2>You are unsubscribed</h2>
        <p>Donor email alerts have been turned off for your account. Your availability, accepted requests, and dashboard matching are unchanged.</p></div>}
      {status === 'invalid' && <div role="alert"><h2>Invalid unsubscribe link</h2>
        <p>This link is missing or invalid. You can manage email alerts any time from your dashboard.</p></div>}
      {status === 'error' && <div role="alert"><h2>Could not unsubscribe</h2>
        <p>{errorMessage || 'Please try again or update your preferences in the dashboard.'}</p></div>}
      <Link className="trust-action" to="/privacy?section=email">Manage email preferences</Link>
    </section>
  </TrustLayout>;
}

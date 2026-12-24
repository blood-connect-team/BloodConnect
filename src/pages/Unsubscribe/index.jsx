import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Card } from '../../components/common/Card';
import { Logo } from '../../components/common/Logo';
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
      .then((ok) => {
        if (active) setStatus(ok ? 'done' : 'invalid');
      })
      .catch((error) => {
        if (active) {
          setErrorMessage(error.message);
          setStatus('error');
        }
      });
    return () => { active = false; };
  }, [token, validFormat]);

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-[#FFFBFB] px-4 py-12">
      <div className="mx-auto max-w-md">
        <div className="flex justify-center mb-6">
          <Logo variant="compact" />
        </div>
        <Card className="rounded-3xl border-gray-100 p-6 sm:p-8 text-center space-y-4">
          {status === 'loading' && (
            <div role="status" className="space-y-2">
              <h1 className="text-xl font-extrabold text-gray-900">Updating email preferences…</h1>
              <p className="text-sm text-gray-600">Please wait a moment.</p>
            </div>
          )}

          {status === 'done' && (
            <div className="space-y-3">
              <h1 className="text-xl font-extrabold text-gray-900">You are unsubscribed</h1>
              <p className="text-sm text-gray-600">
                Donor email alerts have been turned off for your account. Your availability, accepted requests, and dashboard matching are unchanged.
              </p>
            </div>
          )}

          {status === 'invalid' && (
            <div role="alert" className="space-y-2">
              <h1 className="text-xl font-extrabold text-gray-900">Invalid unsubscribe link</h1>
              <p className="text-sm text-gray-600">
                This link is missing or invalid. You can manage email alerts any time from your dashboard.
              </p>
            </div>
          )}

          {status === 'error' && (
            <div role="alert" className="space-y-2">
              <h1 className="text-xl font-extrabold text-gray-900">Could not unsubscribe</h1>
              <p className="text-sm text-red-700">{errorMessage || 'Please try again or update your preferences in the dashboard.'}</p>
            </div>
          )}

          <div className="flex flex-wrap justify-center gap-4 pt-2 text-sm font-bold text-red-700 underline">
            <Link to="/dashboard">Open dashboard</Link>
            <Link to="/">Home</Link>
          </div>
        </Card>
      </div>
    </div>
  );
}

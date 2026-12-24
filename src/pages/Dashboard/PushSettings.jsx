import { useEffect, useState } from 'react';
import { useToast } from '../../app/providers/toast-context';
import { currentPushSubscription, disablePush, enablePush, hasMyPushSubscription, pushSupported } from '../../services/push';

export function PushSettings() {
  const toast = useToast();
  const [state, setState] = useState(() => pushSupported() ? 'loading' : 'unsupported');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    if (!pushSupported()) return undefined;
    currentPushSubscription().then(async (subscription) => {
      const saved = subscription && await hasMyPushSubscription(subscription.endpoint);
      if (active) setState(saved ? 'enabled' : 'disabled');
    }).catch(() => { if (active) setState('error'); });
    return () => { active = false; };
  }, []);
  const toggle = async () => {
    setBusy(true);
    try {
      if (state === 'enabled') { await disablePush(); setState('disabled'); toast.success('Device notifications disabled.'); }
      else { await enablePush(); setState('enabled'); toast.success('Device notifications enabled.'); }
    } catch (error) { toast.error(error.message); }
    finally { setBusy(false); }
  };
  return (
    <section className="rounded-2xl border border-gray-100 bg-white p-4">
      <h2 className="text-sm font-bold text-gray-900">Device notifications</h2>
      <p className="mt-1 text-xs text-gray-600">Get BloodConnect updates on this device when the app is in the background.</p>
      {state === 'unsupported' ? <p className="mt-2 text-sm">Push is not supported in this browser.</p>
        : state === 'error' ? <p role="alert" className="mt-2 text-sm text-red-700">Could not check notifications. Refresh to retry.</p>
          : <button type="button" disabled={busy || state === 'loading'} onClick={toggle}
            className="mt-3 rounded-lg border border-red-200 px-3 py-2 text-sm font-bold text-red-700 disabled:opacity-50">
            {state === 'enabled' ? 'Disable notifications' : 'Enable notifications'}
          </button>}
    </section>
  );
}

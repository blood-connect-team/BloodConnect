import { useState } from 'react';
import toast from 'react-hot-toast';
import { setEmailPreference } from '../../services/profile';

export function EmailSettings({ userId, enabled, refreshProfile }) {
  const [busy, setBusy] = useState(false);
  const toggle = async () => {
    setBusy(true);
    try { await setEmailPreference(userId, !enabled); await refreshProfile(); toast.success('Email preference saved.'); }
    catch (error) { toast.error(error.message); }
    finally { setBusy(false); }
  };
  return <label className="flex items-center justify-between gap-4 rounded-2xl border border-gray-100 bg-white p-4">
    <span><span className="block text-sm font-bold text-gray-900">Donor email alerts</span>
      <span className="block text-xs text-gray-600">Email preference is separate from availability and device notifications.</span></span>
    <input type="checkbox" role="switch" checked={Boolean(enabled)} disabled={busy} onChange={toggle} className="h-5 w-5 accent-red-600" />
  </label>;
}

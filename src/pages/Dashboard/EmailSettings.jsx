import { useState } from 'react';
import toast from 'react-hot-toast';
import { setEmailPreference, setQuietHours } from '../../services/profile';
import {
  DEFAULT_QUIET_HOURS_END,
  DEFAULT_QUIET_HOURS_START,
  normalizeTimeHHMM,
  validateQuietHours,
} from '../../utils/alertPreferences';

export function EmailSettings({
  userId,
  enabled,
  quietHoursEnabled = false,
  quietHoursStart = DEFAULT_QUIET_HOURS_START,
  quietHoursEnd = DEFAULT_QUIET_HOURS_END,
  refreshProfile,
}) {
  const [busy, setBusy] = useState(false);
  const [qhEnabled, setQhEnabled] = useState(Boolean(quietHoursEnabled));
  const [qhStart, setQhStart] = useState(() => normalizeTimeHHMM(quietHoursStart, DEFAULT_QUIET_HOURS_START));
  const [qhEnd, setQhEnd] = useState(() => normalizeTimeHHMM(quietHoursEnd, DEFAULT_QUIET_HOURS_END));
  const [qhError, setQhError] = useState(null);
  const [qhBusy, setQhBusy] = useState(false);

  const toggle = async () => {
    setBusy(true);
    try {
      await setEmailPreference(userId, !enabled);
      await refreshProfile();
      toast.success('Email preference saved.');
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy(false);
    }
  };

  const toggleQuietHours = async () => {
    const nextEnabled = !qhEnabled;
    if (nextEnabled) {
      const validationError = validateQuietHours({ enabled: true, start: qhStart, end: qhEnd });
      if (validationError) {
        setQhError(validationError);
        document.getElementById('quiet-hours-start')?.focus();
        return;
      }
    }
    setQhError(null);
    setQhBusy(true);
    try {
      await setQuietHours(userId, { enabled: nextEnabled, start: qhStart, end: qhEnd });
      setQhEnabled(nextEnabled);
      await refreshProfile();
      toast.success(nextEnabled ? 'Quiet hours enabled.' : 'Quiet hours disabled.');
    } catch (error) {
      toast.error(error.message);
    } finally {
      setQhBusy(false);
    }
  };

  const saveQuietWindow = async (e) => {
    e.preventDefault();
    const validationError = validateQuietHours({ enabled: qhEnabled, start: qhStart, end: qhEnd });
    if (validationError) {
      setQhError(validationError);
      document.getElementById('quiet-hours-start')?.focus();
      return;
    }
    setQhError(null);
    setQhBusy(true);
    try {
      await setQuietHours(userId, { enabled: qhEnabled, start: qhStart, end: qhEnd });
      await refreshProfile();
      toast.success('Quiet hours saved.');
    } catch (error) {
      toast.error(error.message);
    } finally {
      setQhBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <label className="flex items-center justify-between gap-4 rounded-2xl border border-gray-100 bg-white p-4 cursor-pointer">
        <span>
          <span className="block text-sm font-bold text-gray-900">Donor email alerts</span>
          <span className="block text-xs text-gray-600">Email preference is separate from availability and device notifications.</span>
        </span>
        <input
          type="checkbox"
          role="switch"
          checked={Boolean(enabled)}
          disabled={busy}
          onChange={toggle}
          className="h-5 w-5 accent-red-600 shrink-0"
        />
      </label>

      <section className="rounded-2xl border border-gray-100 bg-white p-4 space-y-3">
        <label className="flex items-center justify-between gap-4 cursor-pointer">
          <span>
            <span className="block text-sm font-bold text-gray-900">Quiet hours (Asia/Karachi)</span>
            <span className="block text-xs text-gray-600">
              Pause High and Normal email alerts during these hours. Critical emergency alerts and your dashboard inbox are not paused.
            </span>
          </span>
          <input
            id="quiet-hours-enabled"
            type="checkbox"
            role="switch"
            checked={qhEnabled}
            disabled={qhBusy || !enabled}
            onChange={toggleQuietHours}
            className="h-5 w-5 accent-red-600 shrink-0"
          />
        </label>

        {qhEnabled && Boolean(enabled) && (
          <form onSubmit={saveQuietWindow} noValidate className="flex flex-col sm:flex-row sm:items-end gap-3 pt-1">
            <div className="flex-1">
              <label htmlFor="quiet-hours-start" className="block text-xs font-semibold text-gray-700 mb-1">
                Start time
              </label>
              <input
                id="quiet-hours-start"
                type="time"
                value={qhStart}
                onChange={(e) => setQhStart(e.target.value)}
                aria-invalid={Boolean(qhError)}
                className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm text-gray-800"
              />
            </div>
            <div className="flex-1">
              <label htmlFor="quiet-hours-end" className="block text-xs font-semibold text-gray-700 mb-1">
                End time
              </label>
              <input
                id="quiet-hours-end"
                type="time"
                value={qhEnd}
                onChange={(e) => setQhEnd(e.target.value)}
                aria-invalid={Boolean(qhError)}
                className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm text-gray-800"
              />
            </div>
            <button
              type="submit"
              disabled={qhBusy}
              className="rounded-xl border border-red-200 px-4 py-2 text-sm font-bold text-red-700 disabled:opacity-50"
            >
              {qhBusy ? 'Saving…' : 'Save hours'}
            </button>
          </form>
        )}
        {qhError && <p role="alert" className="text-xs font-medium text-red-700">{qhError}</p>}
      </section>
    </div>
  );
}

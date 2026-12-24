import { useState } from 'react';
import { useToast } from '../../app/providers/toast-context';
import { REPORT_REASONS, reportRequest } from '../../services/reports';

export function ReportRequest({ userId, requestId }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event) => {
    event.preventDefault();
    if (!reason) { setError('Choose a reason to report.'); return; }
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await reportRequest(userId, requestId, reason, details);
      setSent(true);
      setOpen(false);
      toast.success('Report sent for admin review.');
    } catch (e) {
      if (e.cause?.code === '23505') { setSent(true); setOpen(false); toast.info('You already reported this request.'); }
      else setError(e.message);
    } finally { setBusy(false); }
  };

  if (sent) return <p className="mt-3 text-xs text-gray-600">Report submitted for review.</p>;
  if (!open) return <button type="button" onClick={() => setOpen(true)} className="mt-3 text-xs font-bold text-red-700 underline">Report request</button>;
  return (
    <form onSubmit={submit} className="mt-4 space-y-3 rounded-xl border border-gray-200 p-3">
      <p className="text-sm text-gray-700">Reports go to admins for review. Reporting does not automatically hide a request.</p>
      <label className="block text-sm font-bold" htmlFor={`report-reason-${requestId}`}>Reason</label>
      <select id={`report-reason-${requestId}`} value={reason} onChange={(e) => { setReason(e.target.value); setError(''); }} className="w-full rounded-lg border border-gray-300 p-2 text-sm">
        <option value="">Choose a reason</option>
        {REPORT_REASONS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
      </select>
      <label className="block text-sm font-bold" htmlFor={`report-details-${requestId}`}>Details (optional)</label>
      <textarea id={`report-details-${requestId}`} value={details} onChange={(e) => setDetails(e.target.value)} maxLength={500} className="w-full rounded-lg border border-gray-300 p-2 text-sm" />
      <p className="text-xs text-gray-500">Do not include patient details or phone numbers.</p>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="flex gap-3">
        <button type="submit" disabled={busy} className="rounded-lg bg-red-600 px-3 py-2 text-sm font-bold text-white disabled:opacity-50">Send report</button>
        <button type="button" onClick={() => setOpen(false)} className="text-sm font-bold text-gray-600">Cancel</button>
      </div>
    </form>
  );
}

import { useCallback, useState } from 'react';
import toast from 'react-hot-toast';
import { useAsyncResource } from '../../app/hooks/useAsyncResource';
import { confirmDonation, getMyRequestDonationStatus } from '../../services/requests';
import './confirmations.css';

export function DonationConfirmations({ requestId, unitsNeeded, onChanged }) {
  const load = useCallback(() => getMyRequestDonationStatus(requestId), [requestId]);
  const { data: rows, error, refresh } = useAsyncResource(requestId, load);
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [saved, setSaved] = useState('');

  const confirm = async (responseId, outcome) => {
    const label = outcome === 'donated' ? 'Donated' : 'Did not come';
    if (!window.confirm('Save “' + label + '” for this donor? Confirm with the hospital first. This outcome cannot be changed later.')) return;
    setBusy(true);
    setSaveError('');
    setSaved('');
    try {
      await confirmDonation(responseId, outcome);
      setSaved('Saved outcome: ' + label);
      toast.success('Donation outcome saved.');
      refresh();
      onChanged?.();
    } catch (cause) {
      setSaveError(cause.message || 'Could not save the donation outcome.');
      toast.error(cause.message);
    } finally { setBusy(false); }
  };

  const donated = (rows || []).filter((row) => row.outcome === 'donated').length;
  return <section className="confirmations-card">
    <h2>Confirm Donations</h2>
    <p className="confirmations-count">{donated} confirmed donations / {unitsNeeded} units needed</p>
    <p className="confirmations-note">Verify outcomes with the hospital before recording a donation or marking the request fulfilled.</p>
    {saveError && <p className="confirmations-error" role="alert">{saveError}</p>}
    {saved && <p role="status">{saved}</p>}
    {error ? <p className="confirmations-error" role="alert">{error} <button type="button" onClick={refresh}>Retry</button></p>
      : rows === null ? <p role="status">Loading confirmations…</p>
        : !rows.length ? <p>No accepted donors to confirm yet.</p>
          : <ul>{rows.map((row) => <li key={row.response_id}>
            <strong>{row.full_name || 'Donor'}</strong>
            {row.outcome ? <span className="confirmations-outcome">{row.outcome === 'donated' ? 'Donated' : 'Did not come'}</span>
              : <div className="confirmations-actions">
                <button type="button" disabled={busy} onClick={() => confirm(row.response_id, 'donated')}>Donated</button>
                <button type="button" disabled={busy} onClick={() => confirm(row.response_id, 'did_not_come')}>Did Not Come</button>
              </div>}
          </li>)}</ul>}
  </section>;
}

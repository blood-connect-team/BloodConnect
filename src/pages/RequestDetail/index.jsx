import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useAuth } from '../../app/providers/auth-context';
import { cancelRequest, fulfillRequest, getMyRequest } from '../../services/requests';
import { formatBloodComponent } from '../../services/request-options';
import { hospitalMapLink } from '../../utils/requestForm';
import { RequestContacts } from '../Dashboard/RequestContacts';
import { DonationConfirmations } from './DonationConfirmations';
import { SafetyNotice } from '../../components/common/SafetyNotice';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import NotFound from '../NotFound';
import { ExtendRequest } from './ExtendRequest';
import { EditRequest } from './EditRequest';

const date = (value) => value ? new Date(value).toLocaleString() : 'Not specified';

export default function RequestDetail() {
  const { user } = useAuth();
  const { requestId } = useParams();
  const key = `${user.id}/${requestId}`;
  const [state, setState] = useState({ key: null, request: null, error: null });
  const [retry, setRetry] = useState(0);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const current = state.key === key;

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let active = true;
    getMyRequest(user.id, requestId)
      .then((request) => active && setState({ key, request, error: null }))
      .catch((e) => active && setState({ key, request: null, error: e.message }));
    return () => { active = false; };
  }, [key, user.id, requestId, retry]);

  const refresh = () => { setState({ key: null, request: null, error: null }); setRetry((n) => n + 1); };
  const cancel = async () => {
    if (!window.confirm('Cancel this request? Donors will stop seeing it.')) return;
    setBusy(true);
    try {
      await cancelRequest(requestId);
      toast.success('Request cancelled.');
      refresh();
    } catch (error) { toast.error(error.message); }
    finally { setBusy(false); }
  };
  const fulfill = async () => {
    if (!window.confirm('Mark this request fulfilled? Confirm with the hospital first. Donor contacts will no longer be available in the app.')) return;
    setBusy(true);
    try {
      await fulfillRequest(user.id, requestId);
      toast.success('Request marked fulfilled.');
      refresh();
    } catch (error) { toast.error(error.message); }
    finally { setBusy(false); }
  };

  if (!current) return <p role="status" className="p-6 text-gray-600">Loading your request…</p>;
  if (state.error) return <div role="alert" className="rounded-xl bg-red-50 p-5 text-red-700">{state.error} <Button type="button" variant="ghost" size="sm" onClick={refresh}>Retry</Button></div>;
  if (!state.request) return <NotFound />;
  const request = state.request;
  const active = request.status === 'active' && new Date(request.expires_at).getTime() > now
    && (!request.needed_by || new Date(request.needed_by).getTime() > now);
  const mapLink = request.hospital_pin_confirmed ? hospitalMapLink(request.hospital_latitude, request.hospital_longitude) : null;
  const rows = [
    ['City', request.cities?.name || 'City unavailable'], ['Blood group', request.blood_group],
    ['What is needed', formatBloodComponent(request.blood_component)],
    ['Units needed', request.units_needed], ['Urgency', request.urgency], ['Status', request.status === 'active' && !active ? 'expired' : request.status],
    ['Needed by', date(request.needed_by)], ['Expires', date(request.expires_at)],
    ['Hospital address', request.hospital_address || 'Not specified'],
    ['Your private reference', request.patient_reference || 'Not specified'],
    ['Your contact number', request.contact_phone], ['Notes for donors', request.notes || 'None'],
  ];

  return (
    <Card as="section" className="mx-auto max-w-3xl rounded-3xl border-gray-100 p-5 sm:p-8">
      <Link to="/dashboard/requests" className="text-sm font-bold text-red-700 underline">Back to My requests</Link>
      <h1 className="mt-5 break-words text-2xl font-extrabold text-gray-900">{request.hospital_name}</h1>
      <p className="mt-2 text-sm text-gray-600">This is your request. Your private reference is visible only to you.</p>
      <div className="mt-4"><SafetyNotice /></div>
      <dl className="mt-6 grid gap-4 sm:grid-cols-2">
        {rows.map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="text-xs font-bold uppercase tracking-wide text-gray-500">{label}</dt>
            <dd className="mt-1 break-words whitespace-pre-wrap text-sm capitalize text-gray-900">{value}</dd>
          </div>
        ))}
      </dl>
      {mapLink && <a href={mapLink} target="_blank" rel="noopener noreferrer" className="mt-6 inline-block text-sm font-bold text-red-700 underline">Check hospital location</a>}
      {active && <div className="mt-6"><RequestContacts key={request.id} requestId={request.id} intro="Donors who accepted:" targetUnits={request.units_needed} /></div>}
      {active && <DonationConfirmations requestId={request.id} unitsNeeded={request.units_needed} />}
      {active && <div className="mt-6 flex flex-wrap gap-3">
        <Button type="button" onClick={fulfill} disabled={busy} className="rounded-xl">Mark fulfilled</Button>
        <Button type="button" variant="outline" onClick={cancel} disabled={busy} className="rounded-xl">Cancel request</Button>
      </div>}
      {active && !request.extension_used && <ExtendRequest requestId={request.id} onExtended={refresh} />}
      {active && <EditRequest key={request.id} request={request} onSaved={refresh} />}
    </Card>
  );
}

import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, MapPin, Navigation } from 'lucide-react';
import toast from 'react-hot-toast';
import { Logo } from '../../components/common/Logo';
import { SafetyNotice } from '../../components/common/SafetyNotice';
import { useAuth } from '../../app/providers/auth-context';
import { useAsyncResource } from '../../app/hooks/useAsyncResource';
import { cancelRequest, fulfillRequest, getMyRequest } from '../../services/requests';
import { formatBloodComponent } from '../../services/request-options';
import { hospitalMapLink } from '../../utils/requestForm';
import { EditRequest } from '../RequestDetail/EditRequest';
import { DonationConfirmations } from '../RequestDetail/DonationConfirmations';
import { ExtendRequest } from '../RequestDetail/ExtendRequest';
import NotFound from '../NotFound';
import { DetailsContacts, DetailsProgress } from './DetailsProgress';
import './details.css';

function Urdu({ children }) {
  return <span className="details-urdu" lang="ur" dir="rtl" aria-hidden="true">{children}</span>;
}

function deadline(value) {
  const date = new Date(value);
  return value && Number.isFinite(date.getTime()) ? date.toLocaleString([], {
    day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit',
  }) : 'Not specified';
}

export default function RequestDetails() {
  const { user } = useAuth();
  const { requestId } = useParams();
  const load = useCallback(() => getMyRequest(user.id, requestId), [user.id, requestId]);
  const { data: request, status, error, backgroundError, refresh, revalidate } = useAsyncResource(user.id + '/' + requestId, load, 30000);
  const [busy, setBusy] = useState(false);
  const [confirmationVersion, setConfirmationVersion] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 10000);
    return () => clearInterval(timer);
  }, []);
  const active = request?.status === 'active' && Date.parse(request.expires_at) > now
    && (!request.needed_by || Date.parse(request.needed_by) > now);
  const map = request?.hospital_pin_confirmed ? hospitalMapLink(request.hospital_latitude, request.hospital_longitude) : null;

  const act = async (kind) => {
    const message = kind === 'fulfill'
      ? 'Mark this request fulfilled? Confirm with the hospital first. Donor contacts will no longer be available in the app.'
      : 'Cancel this request? Donors will stop seeing it.';
    if (!window.confirm(message)) return;
    setBusy(true);
    try {
      if (kind === 'fulfill') await fulfillRequest(user.id, requestId);
      else await cancelRequest(requestId);
      toast.success(kind === 'fulfill' ? 'Request marked fulfilled.' : 'Request cancelled.');
      refresh();
    } catch (failure) { toast.error(failure.message); }
    finally { setBusy(false); }
  };

  return <div className="details-screen">
    <header className="details-header"><div className="details-header-inner">
      <Link to="/dashboard/requests" className="details-back" aria-label="Back to My Activity"><ArrowLeft size={20} /></Link>
      <div><h1>Request Details</h1><Urdu>درخواست کی تفصیلات</Urdu></div>
      <div className="details-logo"><Logo variant="compact" /></div>
    </div></header>
    <div className="details-container">
      {backgroundError && <p role="status">Request refresh failed. Status may be out of date. <button type="button" onClick={revalidate}>Retry</button></p>}
      {error ? <div className="details-card" role="alert">{error} <button type="button" onClick={refresh}>Retry</button></div>
        : status === 'loading' ? <p role="status">Loading your request…</p>
          : !request ? <NotFound /> : <div className="details-grid">
            <div className="details-primary">
              <section className="details-card details-summary">
                <div className="details-summary-top">
                  <span className="details-blood-group">{request.blood_group}</span>
                  <div className="details-summary-title"><h2>{request.hospital_name}</h2>
                    <div className="details-badges"><span className="details-pill">{active ? 'Active' : request.status === 'active' ? 'Expired' : request.status}</span>
                      <span className="details-pill">{request.urgency}</span></div>
                  </div>
                  {active && <details className="details-menu"><summary>Manage</summary>
                    <div><a href="#manage-request" onClick={() => { document.getElementById('manage-request').open = true; }}>Edit or cancel request</a></div>
                  </details>}
                </div>
                <dl className="details-facts">
                  {[
                    ['Units Needed', request.units_needed + (request.units_needed === 1 ? ' Unit' : ' Units')],
                    ['Component', formatBloodComponent(request.blood_component)],
                    ['City', request.cities?.name || 'Unavailable'],
                    ['Deadline', deadline(request.needed_by || request.expires_at)],
                  ].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
                </dl>
                {map && <div className="details-location"><MapPin size={19} aria-hidden="true" />
                  <div><strong>Confirmed Location</strong><p>{request.hospital_address || 'Hospital meeting point'}</p></div>
                  <a href={map} target="_blank" rel="noopener noreferrer"><Navigation size={15} /> Directions</a>
                </div>}
              </section>
              {active && <DetailsProgress key={confirmationVersion} requestId={request.id} unitsNeeded={request.units_needed} />}
              <details className="details-card details-private"><summary>Private Reference &amp; Notes <Urdu>نجی حوالہ اور نوٹس</Urdu></summary>
                <p>Visible to you only where indicated.</p>
                <dl><dt>Private patient reference</dt><dd>{request.patient_reference || 'Not specified'}</dd>
                  <dt>Your contact number</dt><dd>{request.contact_phone}</dd>
                  <dt>Notes for donors</dt><dd>{request.notes || 'None'}</dd></dl>
              </details>
              {active && <details id="manage-request" className="details-card details-manage"><summary>Manage request</summary>
                <EditRequest key={request.id} request={request} onSaved={refresh} />
                {!request.extension_used && <ExtendRequest requestId={request.id} onExtended={refresh} />}
                <button type="button" disabled={busy} onClick={() => act('cancel')}>Cancel request</button>
              </details>}
              <Link className="details-track-link" to={`/dashboard/requests/${request.id}`}>Open tracking view</Link>
              <SafetyNotice />
            </div>
            <aside className="details-secondary">
              {active && <DetailsContacts requestId={request.id} />}
              {active && <DonationConfirmations key={request.id} requestId={request.id} unitsNeeded={request.units_needed} onChanged={() => setConfirmationVersion((value) => value + 1)} />}
              {active && <section className="details-card details-complete"><h2>Complete Request</h2>
                <p>Confirm once your required blood units have been received.</p>
                <button type="button" disabled={busy} onClick={() => act('fulfill')}><CheckCircle2 size={19} /> Mark Fulfilled</button>
              </section>}
            </aside>
          </div>}
    </div>
  </div>;
}

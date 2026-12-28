import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { ArrowLeft, HandHeart, Shield } from 'lucide-react';
import toast from 'react-hot-toast';
import { Logo } from '../../components/common/Logo';
import { useAuth } from '../../app/providers/auth-context';
import { useAsyncResource } from '../../app/hooks/useAsyncResource';
import { getMatchingRequests, setMyResponse } from '../../services/requests';
import { formatBloodComponent } from '../../services/request-options';
import { RequestContacts } from '../Dashboard/RequestContacts';
import { HospitalDirections } from '../Dashboard/HospitalDirections';
import { ReportRequest } from '../Dashboard/ReportRequest';
import './incoming.css';

function Urdu({ children }) {
  return <span className="incoming-urdu" lang="ur" dir="rtl" aria-hidden="true">{children}</span>;
}

function remaining(value, now) {
  const minutes = Math.max(0, Math.ceil((Date.parse(value) - now) / 60000));
  if (!Number.isFinite(minutes)) return 'Unavailable';
  const hours = Math.floor(minutes / 60);
  return hours ? `In ${hours}h ${minutes % 60}m` : `In ${minutes}m`;
}

export default function IncomingRequest() {
  const { user } = useAuth();
  const { requestId } = useParams();
  const { state } = useLocation();
  const backTo = state?.fromActivity ? '/dashboard/requests?tab=responses' : '/home';
  const backLabel = state?.fromActivity ? 'Back to Donor Responses' : 'Back to Home';
  const load = useCallback(async () => (await getMatchingRequests()).find((row) => row.id === requestId) || null, [requestId]);
  const { data: request, status, error, refresh } = useAsyncResource(user.id + '/' + requestId, load, 10000);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 10000);
    return () => clearInterval(timer);
  }, []);
  const accepted = request?.my_response === 'accepted';
  const expired = request && Date.parse(request.expires_at) <= now;

  const respond = async () => {
    const message = accepted
      ? 'Withdraw from this request? Future contact access will stop for both parties. Numbers already saved cannot be erased.'
      : 'Confirm you can help with this request? Your name and phone will be shared with the requester, and you can see their contact. The hospital decides donation suitability.';
    if (!window.confirm(message)) return;
    setBusy(true);
    try {
      await setMyResponse(user.id, request.id, accepted ? 'withdrawn' : 'accepted', Boolean(request.my_response));
      toast.success(accepted ? 'You have withdrawn.' : 'Your response was saved.');
      refresh();
    } catch (failure) { toast.error(failure.message); }
    finally { setBusy(false); }
  };

  return <div className="incoming-screen">
    <header className="incoming-header"><div className="incoming-header-inner">
      <Link to={backTo} className="incoming-back" aria-label={backLabel}><ArrowLeft size={20} /></Link>
      <div><h1>Incoming Blood Request</h1><Urdu>خون کی درخواست</Urdu></div>
      <div className="incoming-logo"><Logo variant="compact" /></div>
    </div></header>
    <div className="incoming-container">
      {error ? <div className="incoming-card" role="alert">{error} <button type="button" onClick={refresh}>Retry</button></div>
        : status === 'loading' ? <p role="status">Loading request…</p>
          : !request || expired ? <section className="incoming-card"><h2>Request unavailable</h2>
            <p>This request has closed or is no longer available to your donor account.</p>
            <Link className="incoming-back-link" to={backTo}>{backLabel}</Link></section>
            : <div className="incoming-grid">
              <div className="incoming-primary">
                <section className="incoming-card">
                  <div className="incoming-summary">
                    <span className="incoming-group">{request.blood_group}</span>
                    <div><h2>{request.hospital_name}</h2><p>{request.city || 'City unavailable'}</p></div>
                    <span className="incoming-pill">{request.urgency}</span>
                  </div>
                  <dl className="incoming-facts">
                    {[
                      ['Units Needed', request.units_needed + (request.units_needed === 1 ? ' Unit' : ' Units')],
                      ['Component', formatBloodComponent(request.blood_component)],
                      ['City', request.city || 'Unavailable'],
                      ['Expires', remaining(request.expires_at, now)],
                    ].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
                  </dl>
                  {request.notes && <div className="incoming-notes"><strong>Additional Notes</strong><p>{request.notes}</p></div>}
                </section>
                <aside className="incoming-safety" aria-label="Payment safety">
                  <Shield size={20} aria-hidden="true" />
                  <div><strong>Voluntary &amp; Free Donation</strong>
                    <p>BloodConnect is strictly non-commercial. Never pay or accept money for blood donations. Stop contact and report requests for money.</p>
                    <Urdu>خون کے عطیہ کے لیے کبھی رقم نہ دیں</Urdu>
                  </div>
                </aside>
                {accepted && <section className="incoming-card incoming-shared"><h2>Requester contact</h2>
                  <p>Your contact details are shared for this request while access remains active.</p>
                  <RequestContacts requestId={request.id} intro="Contact the requester to arrange the donation:" />
                  <HospitalDirections requestId={request.id} />
                </section>}
              </div>
              <aside className="incoming-side">
                <section className="incoming-card incoming-actions">
                  <h2>{accepted ? 'Response saved' : 'Ready to Help?'}</h2>
                  <Urdu>{accepted ? 'آپ کا جواب محفوظ ہے' : 'کیا آپ خون دینے کے لیے تیار ہیں؟'}</Urdu>
                  <p>{accepted ? 'You can withdraw if you are no longer able to help.' : 'Confirm your availability to connect directly with the requester.'}</p>
                  <button type="button" className="incoming-accept" disabled={busy} onClick={respond}>
                    <HandHeart size={19} /> {busy ? 'Saving…' : accepted ? 'Withdraw response' : 'I Can Donate'}
                  </button>
                  <div className="incoming-report"><ReportRequest userId={user.id} requestId={request.id} /></div>
                </section>
              </aside>
            </div>}
    </div>
  </div>;
}

import { useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Clock, History, Home, Inbox, UserRound } from 'lucide-react';
import { Logo } from '../../components/common/Logo';
import { useAsyncResource } from '../../app/hooks/useAsyncResource';
import { getMatchingRequests, getMyDonorHistory } from '../../services/requests';
import './activity.css';

function Urdu({ children }) {
  return <span className="activity-urdu" lang="ur" dir="rtl" aria-hidden="true">{children}</span>;
}

function ActivityNav() {
  const links = [
    { to: '/home', label: 'Home', icon: Home },
    { to: '/dashboard/requests', label: 'My Activity', icon: History, current: true },
    { to: '/profile', label: 'Profile', icon: UserRound },
  ];
  return <header className="activity-header">
    <div className="activity-header-inner">
      <Link to="/home" className="activity-logo"><Logo variant="compact" /></Link>
      <nav className="activity-nav" aria-label="Main navigation">
        {links.map(({ to, label, icon: Icon, current }) => <Link key={to} to={to} aria-current={current ? 'page' : undefined}>
          <Icon size={17} aria-hidden="true" /><span>{label}</span>
        </Link>)}
      </nav>
      <Link to="/dashboard/inbox" className="activity-profile" aria-label="Inbox"><Inbox size={19} /></Link>
    </div>
  </header>;
}

function effectiveStatus(request, now) {
  if (request.status !== 'active') return request.status;
  const expiry = Math.min(new Date(request.expires_at).getTime(),
    request.needed_by ? new Date(request.needed_by).getTime() : Infinity);
  return expiry <= now ? 'expired' : 'active';
}

function dateLabel(value) {
  const date = new Date(value);
  return value && Number.isFinite(date.getTime())
    ? date.toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' }) : 'Date unavailable';
}

function titleCase(value) {
  return value ? value[0].toUpperCase() + value.slice(1) : 'Unknown';
}

function RequestCard({ request, status }) {
  const active = status === 'active';
  return <article className={'activity-card ' + (active ? 'activity-card-active' : '')}>
    <div className="activity-card-main">
      <span className="activity-group">{request.blood_group}</span>
      <div className="activity-card-copy">
        <h3>{request.hospital_name}</h3>
        <p>{dateLabel(request.created_at)} · {request.units_needed} {request.units_needed === 1 ? 'Unit' : 'Units'} · {request.cities?.name || 'City unavailable'}</p>
      </div>
      <span className={'activity-pill activity-urgency-' + request.urgency}>{titleCase(request.urgency)}</span>
    </div>
    <div className="activity-card-footer">
      <span className="activity-pill"><Clock size={13} aria-hidden="true" />{active ? 'Active request' : titleCase(status)}</span>
      <Link className="activity-detail" to={`/dashboard/requests/${request.id}/details`}>View Details</Link>
    </div>
  </article>;
}

function ResourceState({ error, loading, empty, retry, children }) {
  if (error) return <div className="activity-state" role="alert">{error} <button type="button" onClick={retry}>Retry</button></div>;
  if (loading) return <p className="activity-state" role="status">Loading activity…</p>;
  if (empty) return <p className="activity-state">{empty}</p>;
  return children;
}

function ActiveResponses({ userId }) {
  const load = useCallback(async () => (await getMatchingRequests()).filter((row) => row.my_response === 'accepted'), []);
  const { data, error, refresh } = useAsyncResource(userId + '/active-responses', load, 10000);
  return <section>
    <div className="activity-section-title"><h2>Active Responses <Urdu>جاری جوابات</Urdu></h2></div>
    <ResourceState error={error} loading={data === null} empty={data?.length === 0 && 'No active responses.'} retry={refresh}>
      <div className="activity-active-list">{data?.map((row) => <article className="activity-card activity-card-active" key={row.id}>
        <div className="activity-card-main"><span className="activity-group">{row.blood_group}</span>
          <div className="activity-card-copy"><h3>{row.hospital_name}</h3><p>{row.city} · Accepted</p></div></div>
        <div className="activity-card-footer"><Link className="activity-detail" to={`/dashboard/incoming/${encodeURIComponent(row.id)}`} state={{ fromActivity: true }}>Manage response</Link></div>
      </article>)}</div>
    </ResourceState>
  </section>;
}

export function MyActivity({ rows, error, refresh, now, userId, hasDonor = false }) {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'responses' ? 'responses' : 'requests';
  const setTab = (value) => {
    const next = new URLSearchParams(params);
    if (value === 'responses') next.set('tab', 'responses');
    else next.delete('tab');
    setParams(next);
  };
  const loadHistory = useCallback(() => getMyDonorHistory(), []);
  const history = useAsyncResource(userId, loadHistory);
  const active = (rows || []).filter((row) => effectiveStatus(row, now) === 'active');
  const past = (rows || []).filter((row) => effectiveStatus(row, now) !== 'active');
  return <div className="activity-screen">
    <ActivityNav />
    <div className="activity-container">
      <div className="activity-title"><h1>My Activity</h1><Urdu>میری سرگرمیاں اور درخواستیں</Urdu></div>
      <div className="activity-tabs" aria-label="Activity views">
        <button type="button" aria-pressed={tab === 'requests'} onClick={() => setTab('requests')}>
          My Requests {rows && <span>{rows.length}</span>}
        </button>
        <button type="button" aria-pressed={tab === 'responses'} onClick={() => setTab('responses')}>
          Donor Responses {history.data && <span>{history.data.length}</span>}
        </button>
      </div>
      {tab === 'requests' ? <div className="activity-content">
        <ResourceState error={error} loading={rows === null} empty={rows?.length === 0 && 'You have not created any requests yet.'} retry={refresh}>
          <section>
            <div className="activity-section-title"><h2>Active Requests <Urdu>جاری درخواستیں</Urdu></h2>
              <span className="activity-active-count">{active.length} Active Now</span>
            </div>
            {active.length ? <div className="activity-active-list">{active.map((request) => <RequestCard key={request.id} request={request} status="active" />)}</div>
              : <p className="activity-state">No active requests.</p>}
          </section>
          <section>
            <div className="activity-section-title"><h2>Past History <Urdu>سابقہ ریکارڈ</Urdu></h2></div>
            {past.length ? <div className="activity-past-grid">{past.map((request) => <RequestCard key={request.id} request={request} status={effectiveStatus(request, now)} />)}</div>
              : <p className="activity-state">No past requests yet.</p>}
          </section>
        </ResourceState>
        <div className="activity-actions"><Link to="/request">New request</Link><button type="button" onClick={refresh}>Refresh requests</button></div>
      </div> : <div className="activity-content">
        {hasDonor && <ActiveResponses userId={userId} />}
        <section>
        <div className="activity-section-title"><h2>Donor Responses <Urdu>عطیہ دہندہ کے جوابات</Urdu></h2></div>
        <ResourceState error={history.error} loading={history.data === null} empty={history.data?.length === 0 && 'You have no response history yet.'} retry={history.refresh}>
          <div className="activity-past-grid">{history.data?.map((row) => <article className="activity-card" key={row.response_id}>
            <div className="activity-card-main"><span className="activity-group">{row.blood_group || '—'}</span>
              <div className="activity-card-copy"><h3>{row.hospital_name || 'Request removed'}</h3>
                <p>{dateLabel(row.responded_at)} · {row.city || 'City unavailable'}</p></div>
            </div>
            <div className="activity-card-footer"><span className="activity-pill">{titleCase(row.response_status)}</span>
              <span className="activity-pill">Request {titleCase(row.request_status)}</span></div>
          </article>)}</div>
        </ResourceState>
        <div className="activity-actions"><button type="button" onClick={history.refresh}>Refresh responses</button></div>
        <p className="activity-note">A response does not confirm a donation. Manage active responses above.</p>
        </section>
      </div>}
    </div>
  </div>;
}

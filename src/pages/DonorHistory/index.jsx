import { useCallback } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Info } from 'lucide-react';
import { useAuth } from '../../app/providers/auth-context';
import { useAsyncResource } from '../../app/hooks/useAsyncResource';
import { Logo } from '../../components/common/Logo';
import { getMyDonorHistory } from '../../services/requests';
import './history.css';

function titleCase(value) {
  return value ? value[0].toUpperCase() + value.slice(1) : 'Unavailable';
}

function dateLabel(value) {
  const date = new Date(value);
  if (!value || !Number.isFinite(date.getTime())) return 'Date unavailable';
  if (date.toDateString() === new Date().toDateString()) {
    return 'Today, ' + date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  }
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

function HistoryCard({ row }) {
  const removed = row.request_status === 'removed';
  const accepted = row.response_status === 'accepted' && row.request_status === 'active';
  return <article className={'history-card' + (accepted ? ' history-card-active' : '') + (removed ? ' history-card-removed' : '')}>
    <div className="history-card-main">
      <span className="history-group">{row.blood_group || '—'}</span>
      <div>
        <h2>{removed ? 'Request No Longer Available' : row.hospital_name || 'Hospital unavailable'}</h2>
        <p>{row.city || 'City unavailable'} · {dateLabel(row.responded_at)}</p>
      </div>
    </div>
    {removed && <p className="history-removed-note">This request was removed by the requester or is no longer available.</p>}
    <div className="history-card-status">
      <span className={'history-pill' + (accepted ? ' history-pill-active' : '')}>Response: {titleCase(row.response_status)}</span>
      <span className={'history-pill' + (removed ? ' history-pill-removed' : '')}>Request: {titleCase(row.request_status)}</span>
    </div>
  </article>;
}

export default function DonorHistory() {
  const { user } = useAuth();
  const load = useCallback(() => getMyDonorHistory(), []);
  const { data, error, refresh } = useAsyncResource(user.id, load);

  return <HistoryView data={data} error={error} refresh={refresh} />;
}

export function HistoryView({ data, error, refresh }) {
  return <div className="history-screen">
    <header className="history-header">
      <div className="history-header-inner">
        <Link to="/dashboard" className="history-back" aria-label="Back to dashboard"><ArrowLeft size={19} /></Link>
        <div className="history-heading">
          <h1>My Response History</h1>
          <span className="history-urdu" lang="ur" dir="rtl" aria-hidden="true">میرے خون کے جوابات</span>
        </div>
        <div className="history-brand"><Logo variant="compact" /></div>
      </div>
    </header>
    <div className="history-content">
      <aside className="history-notice">
        <Info size={17} aria-hidden="true" />
        <p>Responding to a request does not confirm a blood donation.</p>
        <span className="history-urdu" lang="ur" dir="rtl" aria-hidden="true">درخواست کا جواب دینے سے عطیے کی تصدیق نہیں ہوتی</span>
      </aside>
      {error ? <div className="history-state" role="alert"><p>{error}</p><button type="button" onClick={refresh}>Retry</button></div>
        : data === null ? <p className="history-state" role="status">Loading history…</p>
          : data.length === 0 ? <div className="history-state"><h2>No responses yet</h2><p>You have no response history yet.</p></div>
            : <div className="history-grid">{data.map((row) => <HistoryCard key={row.response_id} row={row} />)}</div>}
    </div>
  </div>;
}

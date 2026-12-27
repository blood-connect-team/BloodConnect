import { useCallback, useState } from 'react';
import toast from 'react-hot-toast';
import { LockKeyhole, ShieldCheck } from 'lucide-react';
import { useAsyncResource } from '../../app/hooks/useAsyncResource';
import { useAuth } from '../../app/providers/auth-context';
import { listModerationAuditLogs, listModerationReports, moderateReportedRequest } from '../../services/moderation';
import { AuditLog, ReportCard } from './ModerationViews';
import './admin.css';

const REPORT_FILTERS = [
  { id: 'open', label: 'Open' }, { id: 'reviewed', label: 'Reviewed' },
  { id: 'actioned', label: 'Actioned' }, { id: 'dismissed', label: 'Dismissed' }, { id: 'all', label: 'All' },
];

export default function Admin() {
  const { user } = useAuth();
  const [filter, setFilter] = useState('open');
  const [notes, setNotes] = useState({});
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const [reports, logs] = await Promise.all([listModerationReports(), listModerationAuditLogs(20)]);
    return { reports, logs };
  }, []);
  const { data, error, refresh } = useAsyncResource(user.id, load);
  const reports = data?.reports.filter((item) => filter === 'all' || item.report_status === filter) ?? [];

  const act = async (reportId, action) => {
    if ((action === 'hide_request' || action === 'close_request') &&
      !window.confirm(action === 'hide_request' ? 'Hide this request from donors?' : 'Close this blood request?')) return;
    setBusy(true);
    try {
      await moderateReportedRequest(reportId, action, notes[reportId] ?? '');
      setNotes((previous) => ({ ...previous, [reportId]: '' }));
      toast.success('Moderation action recorded.');
      refresh();
    } catch (cause) { toast.error(cause.message); }
    finally { setBusy(false); }
  };

  return <div className="admin-screen">
    <header className="admin-header"><div className="admin-header-inner">
      <span className="admin-mark"><ShieldCheck size={23} aria-hidden="true" /></span>
      <div><strong>BloodConnect Admin</strong><small>Moderation &amp; Trust Console</small></div>
      <span className="admin-restricted"><LockKeyhole size={14} aria-hidden="true" /> Restricted Admin Access</span>
    </div></header>
    <div className="admin-content">
      <div className="admin-title"><h1>Admin Moderation</h1><span lang="ur" dir="rtl" className="admin-urdu" aria-hidden="true">ایڈمن نگرانی اور رپورٹ شدہ درخواستیں</span></div>
      <aside className="admin-notice"><ShieldCheck size={17} aria-hidden="true" />
        <p>Restricted admin environment. Every moderation action is logged.</p></aside>
      <div className="admin-filters" aria-label="Report status">
        {REPORT_FILTERS.map(({ id, label }) => <button key={id} type="button" aria-pressed={filter === id}
          onClick={() => setFilter(id)}>{label}{data && id !== 'all' ? ' (' + data.reports.filter((r) => r.report_status === id).length + ')' : ''}</button>)}
      </div>
      {error ? <div className="admin-state" role="alert">{error} <button type="button" onClick={refresh}>Retry</button></div>
        : data === null ? <p className="admin-state" role="status">Loading moderation queue…</p>
          : <div className="admin-grid">
            <section className="admin-reports">
              <div className="admin-section-title"><div><h2>Reported Requests</h2>
                <span lang="ur" dir="rtl" className="admin-urdu" aria-hidden="true">رپورٹ شدہ درخواستیں</span></div>
                <small>{reports.length} shown</small></div>
              {reports.length ? reports.map((item) => <ReportCard key={item.report_id} item={item} busy={busy}
                note={notes[item.report_id] ?? ''} onNote={(note) => setNotes((prev) => ({ ...prev, [item.report_id]: note }))}
                onAction={act} />) : <p className="admin-state">No reports in this view.</p>}
            </section>
            <AuditLog logs={data.logs} />
          </div>}
    </div>
  </div>;
}

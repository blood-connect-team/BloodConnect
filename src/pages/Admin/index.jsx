import { useCallback, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { LockKeyhole, ShieldCheck } from 'lucide-react';
import { useAsyncResource } from '../../app/hooks/useAsyncResource';
import { useAuth } from '../../app/providers/auth-context';
import { listModerationAuditLogs, listModerationReports, MODERATION_PAGE_SIZE, moderateReportedRequest } from '../../services/moderation';
import { AuditLog, ReportCard } from './ModerationViews';
import { BloodStoryEditor } from './BloodStoryEditor';
import './admin.css';

const REPORT_FILTERS = [
  { id: 'open', label: 'Open' }, { id: 'reviewed', label: 'Reviewed' },
  { id: 'actioned', label: 'Actioned' }, { id: 'dismissed', label: 'Dismissed' }, { id: 'all', label: 'All' },
];

export default function Admin() {
  const { user } = useAuth();
  const [section, setSection] = useState('moderation');
  const [filter, setFilter] = useState('open');
  const [notes, setNotes] = useState({});
  const [busy, setBusy] = useState(false);
  const [pages, setPages] = useState({ base: null, rows: [], error: '', loading: false });
  const inFlight = useRef(false);
  const load = useCallback(() => listModerationReports(filter === 'all' ? null : filter), [filter]);
  const loadLogs = useCallback(() => listModerationAuditLogs(20), []);
  const queue = useAsyncResource(user.id + '/' + filter, load);
  const logs = useAsyncResource(user.id, loadLogs);
  const base = queue.data;
  const current = pages.base === base ? pages : { rows: [], error: '', loading: false };
  const reports = [...new Map([...(base?.rows ?? []), ...current.rows.flat()].map((row) => [row.report_id, row])).values()];
  const last = current.rows.at(-1) ?? base?.rows;
  const hasMore = last?.length === MODERATION_PAGE_SIZE;
  const loadMore = async () => {
    if (!last?.length || inFlight.current) return;
    inFlight.current = true;
    setPages({ base, rows: current.rows, error: '', loading: true });
    try {
      const next = await listModerationReports(filter === 'all' ? null : filter, last.at(-1));
      setPages({ base, rows: [...current.rows, next.rows], error: '', loading: false });
    } catch (failure) {
      setPages({ base, rows: current.rows, error: failure.message || 'Could not load older reports.', loading: false });
    } finally { inFlight.current = false; }
  };
  const act = async (reportId, action) => {
    if ((action === 'hide_request' || action === 'close_request') &&
      !window.confirm(action === 'hide_request' ? 'Hide this request from donors?' : 'Close this blood request?')) return;
    setBusy(true);
    try {
      await moderateReportedRequest(reportId, action, notes[reportId] ?? '');
      setNotes((previous) => ({ ...previous, [reportId]: '' }));
      toast.success('Moderation action recorded.');
      queue.refresh();
      logs.refresh();
    } catch (cause) { toast.error(cause.message); }
    finally { setBusy(false); }
  };

  return <div className="admin-screen">
    <header className="admin-header"><div className="admin-header-inner">
      <span className="admin-mark"><ShieldCheck size={23} aria-hidden="true" /></span>
      <div><strong>BloodConnect Admin</strong><small>Moderation &amp; Trust Console</small></div>
      <span className="admin-restricted"><LockKeyhole size={14} /> Restricted Admin Access</span>
    </div></header>
    <div className="admin-content">
      <nav className="admin-filters" aria-label="Admin sections">
        <button type="button" aria-pressed={section === 'moderation'} onClick={() => setSection('moderation')}>Moderation</button>
        <button type="button" aria-pressed={section === 'stories'} onClick={() => setSection('stories')}>Blood Stories</button>
      </nav>
      {section === 'stories' ? <BloodStoryEditor /> : <>
      <div className="admin-title"><h1>Admin Moderation</h1><span lang="ur" dir="rtl" className="admin-urdu" aria-hidden="true">ایڈمن نگرانی اور رپورٹ شدہ درخواستیں</span></div>
      <aside className="admin-notice"><ShieldCheck size={17} aria-hidden="true" />
        <p>Restricted admin environment. Every moderation action is logged.</p></aside>
      <div className="admin-filters" aria-label="Report status">
        {REPORT_FILTERS.map(({ id, label }) => <button key={id} type="button" aria-pressed={filter === id}
          onClick={() => setFilter(id)}>{label}</button>)}
      </div>
      {queue.error ? <div className="admin-state" role="alert">{queue.error} <button type="button" onClick={queue.refresh}>Retry</button></div>
        : base === null ? <p className="admin-state" role="status">Loading moderation queue…</p>
          : <div className="admin-grid">
            <section className="admin-reports">
              <div className="admin-section-title"><div><h2>Reported Requests</h2>
                <span lang="ur" dir="rtl" className="admin-urdu" aria-hidden="true">رپورٹ شدہ درخواستیں</span></div>
                <small>{reports.length}{base.total !== null ? ' of ' + base.total : ''} shown</small></div>
              {reports.length ? reports.map((item) => <ReportCard key={item.report_id} item={item} busy={busy}
                note={notes[item.report_id] ?? ''} onNote={(note) => setNotes((prev) => ({ ...prev, [item.report_id]: note }))}
                onAction={act} />) : <p className="admin-state">No reports in this view.</p>}
              {current.error && <p role="alert">{current.error}</p>}
              {hasMore && <button type="button" disabled={current.loading || busy} onClick={loadMore} className="admin-state">
                {current.loading ? 'Loading older reports…' : current.error ? 'Retry older reports' : 'Load older reports'}
              </button>}
            </section>
            {logs.error ? <p role="alert">{logs.error} <button type="button" onClick={logs.refresh}>Retry audit log</button></p>
              : logs.data && <AuditLog logs={logs.data} />}
          </div>}</>}
    </div>
  </div>;
}

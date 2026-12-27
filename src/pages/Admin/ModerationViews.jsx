import { History } from 'lucide-react';
import { MODERATION_ACTIONS } from '../../services/moderation';

function label(value) {
  return value ? value.replaceAll('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : 'Unavailable';
}

function reference(id) {
  return id ? '#' + id.slice(0, 8).toUpperCase() : 'Unavailable';
}

function dateLabel(value) {
  const date = new Date(value);
  return value && Number.isFinite(date.getTime()) ? date.toLocaleString() : 'Date unavailable';
}

export function ReportCard({ item, note, onNote, onAction, busy }) {
  return <article className="admin-report">
    <div className="admin-report-heading">
      <span className="admin-group">{item.blood_group}</span>
      <div><h3>{item.hospital_name}</h3><p>{item.city} · Request {reference(item.request_id)} · {dateLabel(item.report_created_at)}</p></div>
      <span className="admin-pill admin-status">{label(item.report_status)}</span>
    </div>
    <div className="admin-badges">
      <span className={'admin-pill admin-urgency-' + item.urgency}>{label(item.urgency)}</span>
      <span className="admin-pill">Request: {label(item.request_status)}</span>
      <span className="admin-pill">Visibility: {item.is_hidden ? 'Hidden' : 'Visible'}</span>
    </div>
    <div className="admin-reason"><strong>Reason: {label(item.reason)}</strong>
      {item.details && <p>{item.details}</p>}</div>
    <label className="admin-note" htmlFor={'mod-note-' + item.report_id}>Moderation Note (Optional)
      <input id={'mod-note-' + item.report_id} maxLength={500} value={note} onChange={(e) => onNote(e.target.value)}
        placeholder="Add internal moderation note…" />
    </label>
    <div className="admin-actions">{MODERATION_ACTIONS.map(({ id, label: actionLabel }) =>
      <button key={id} type="button" className={'admin-action-' + id}
        disabled={busy || (id === 'hide_request' && item.is_hidden) || (id === 'close_request' && item.request_status !== 'active')}
        onClick={() => onAction(item.report_id, id)}>{id === 'hide_request' && item.is_hidden ? 'Hidden' : actionLabel}</button>)}</div>
  </article>;
}

export function AuditLog({ logs }) {
  return <aside className="admin-audit">
    <div className="admin-audit-title"><div><h2>Recent Audit Log</h2>
      <span className="admin-urdu" lang="ur" dir="rtl" aria-hidden="true">حالیہ نگرانی کا ریکارڈ</span></div><History size={19} aria-hidden="true" /></div>
    {logs.length ? <ul>{logs.map((log) => <li key={log.id}>
      <strong>{label(log.action)} {reference(log.request_id)}</strong>
      <small>{dateLabel(log.created_at)}</small>
      {log.note && <p>{log.note}</p>}
    </li>)}</ul> : <p>No moderation actions recorded yet.</p>}
  </aside>;
}

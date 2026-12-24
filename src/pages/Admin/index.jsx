import { useCallback, useState } from 'react';
import toast from 'react-hot-toast';
import { ShieldAlert } from 'lucide-react';
import { useAsyncResource } from '../../app/hooks/useAsyncResource';
import { useAuth } from '../../app/providers/auth-context';
import { Card } from '../../components/common/Card';
import { UrgencyBadge } from '../../components/common/UrgencyBadge';
import {
  listModerationAuditLogs,
  listModerationReports,
  moderateReportedRequest,
} from '../../services/moderation';

export default function Admin() {
  const { user } = useAuth();
  const [filter, setFilter] = useState('open');
  const [notes, setNotes] = useState({});
  const [busyId, setBusyId] = useState(null);

  const fetchAll = useCallback(async () => {
    const [reports, logs] = await Promise.all([
      listModerationReports(filter === 'all' ? null : filter),
      listModerationAuditLogs(20),
    ]);
    return { reports, logs };
  }, [filter]);

  const { data, error, refresh } = useAsyncResource(`${user.id}/${filter}`, fetchAll);

  const act = async (reportId, action) => {
    setBusyId(reportId);
    try {
      await moderateReportedRequest(reportId, action, notes[reportId] ?? '');
      toast.success('Moderation action recorded.');
      refresh();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <ShieldAlert className="text-red-600" aria-hidden="true" />
          <h1 className="text-2xl font-extrabold text-gray-900">Moderation queue</h1>
        </div>
        <div className="flex items-center gap-2">
          <label htmlFor="mod-status-filter" className="text-xs font-bold text-gray-700">Status</label>
          <select
            id="mod-status-filter"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-800"
          >
            <option value="open">Open</option>
            <option value="reviewed">Reviewed</option>
            <option value="actioned">Actioned</option>
            <option value="dismissed">Dismissed</option>
            <option value="all">All</option>
          </select>
        </div>
      </div>

      {error ? (
        <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}{' '}
          <button type="button" onClick={refresh} className="font-bold underline">Retry</button>
        </div>
      ) : data === null ? (
        <p role="status" className="py-6 text-sm text-gray-600">Loading moderation queue…</p>
      ) : (
        <>
          <Card as="section" className="rounded-3xl border-gray-100 p-5 sm:p-6 space-y-4">
            <h2 className="text-lg font-extrabold text-gray-900">Reported requests</h2>
            {data.reports.length === 0 ? (
              <p className="py-4 text-sm text-gray-600">No reports in this view.</p>
            ) : (
              <ul className="space-y-4">
                {data.reports.map((item) => (
                  <li key={item.report_id} className="rounded-2xl border border-gray-200 p-4 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-gray-900">
                          {item.hospital_name} · {item.blood_group} · {item.city}
                        </p>
                        <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-gray-600">
                          <UrgencyBadge urgency={item.urgency} />
                          <span>Request: {item.request_status}{item.is_hidden ? ' (hidden)' : ''}</span>
                          <span>Report: {item.report_status}</span>
                        </p>
                      </div>
                      <span className="rounded-lg bg-red-50 px-2.5 py-1 text-xs font-bold text-red-700">
                        {item.reason}
                      </span>
                    </div>

                    {item.details && (
                      <p className="whitespace-pre-wrap break-words text-sm text-gray-700">{item.details}</p>
                    )}

                    <div>
                      <label htmlFor={`mod-note-${item.report_id}`} className="block text-xs font-semibold text-gray-700 mb-1">
                        Moderation note (optional)
                      </label>
                      <input
                        id={`mod-note-${item.report_id}`}
                        maxLength={500}
                        value={notes[item.report_id] ?? ''}
                        onChange={(e) => setNotes((prev) => ({ ...prev, [item.report_id]: e.target.value }))}
                        placeholder="Reason for audit log"
                        className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm text-gray-800"
                      />
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={busyId === item.report_id}
                        onClick={() => act(item.report_id, 'mark_reviewed')}
                        className="rounded-xl border border-gray-200 px-3 py-2 text-xs font-bold text-gray-700 disabled:opacity-50"
                      >
                        Mark reviewed
                      </button>
                      <button
                        type="button"
                        disabled={busyId === item.report_id}
                        onClick={() => act(item.report_id, 'dismiss_report')}
                        className="rounded-xl border border-gray-200 px-3 py-2 text-xs font-bold text-gray-700 disabled:opacity-50"
                      >
                        Dismiss
                      </button>
                      <button
                        type="button"
                        disabled={busyId === item.report_id || item.is_hidden}
                        onClick={() => act(item.report_id, 'hide_request')}
                        className="rounded-xl border border-red-200 px-3 py-2 text-xs font-bold text-red-700 disabled:opacity-50"
                      >
                        {item.is_hidden ? 'Hidden' : 'Hide request'}
                      </button>
                      <button
                        type="button"
                        disabled={busyId === item.report_id || item.request_status !== 'active'}
                        onClick={() => act(item.report_id, 'close_request')}
                        className="rounded-xl bg-red-600 px-3 py-2 text-xs font-bold text-white disabled:opacity-50"
                      >
                        Close request
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card as="section" className="rounded-3xl border-gray-100 p-5 sm:p-6 space-y-3">
            <h2 className="text-lg font-extrabold text-gray-900">Recent audit log</h2>
            {data.logs.length === 0 ? (
              <p className="text-sm text-gray-600">No moderation actions recorded yet.</p>
            ) : (
              <ul className="space-y-2 text-xs text-gray-700">
                {data.logs.map((log) => (
                  <li key={log.id} className="rounded-xl border border-gray-100 p-3">
                    <span className="font-bold text-gray-900">{log.action}</span>
                    {log.note ? ` — ${log.note}` : ''}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      )}
    </div>
  );
}

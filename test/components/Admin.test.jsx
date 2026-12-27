import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { AuthContext } from '../../src/app/providers/auth-context';
import Admin from '../../src/pages/Admin';
import { listModerationReports, listModerationAuditLogs, moderateReportedRequest } from '../../src/services/moderation';

vi.mock('../../src/services/moderation', () => ({
  listModerationReports: vi.fn(), listModerationAuditLogs: vi.fn(), moderateReportedRequest: vi.fn(),
  MODERATION_ACTIONS: [
    { id: 'mark_reviewed', label: 'Mark reviewed' }, { id: 'dismiss_report', label: 'Dismiss report' },
    { id: 'hide_request', label: 'Hide request' }, { id: 'close_request', label: 'Close request' },
  ],
}));
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.resetAllMocks(); });
const report = { report_id: 'report-one', request_id: 'request-one', hospital_name: 'Synthetic Hospital',
  city: 'Karachi', blood_group: 'O+', urgency: 'critical', report_status: 'open',
  request_status: 'active', reason: 'duplicate', is_hidden: false, report_created_at: '2026-11-14T12:00:00Z' };

function mount() {
  render(<AuthContext.Provider value={{ user: { id: 'synthetic-admin' } }}><Admin /></AuthContext.Provider>);
}

it('filters real reports and submits a note through the moderation service', async () => {
  vi.mocked(listModerationReports).mockResolvedValue([report, { ...report, report_id: 'two', report_status: 'reviewed' }]);
  vi.mocked(listModerationAuditLogs).mockResolvedValue([]);
  vi.mocked(moderateReportedRequest).mockResolvedValue({});
  mount();
  expect(await screen.findByRole('heading', { name: 'Synthetic Hospital' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Reviewed (1)' }));
  expect(screen.getByText('Reviewed', { selector: '.admin-status' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Open (1)' }));
  fireEvent.change(screen.getByLabelText(/Moderation Note/), { target: { value: 'Checked' } });
  fireEvent.click(screen.getByRole('button', { name: 'Mark reviewed' }));
  expect(moderateReportedRequest).toHaveBeenCalledWith('report-one', 'mark_reviewed', 'Checked');
});

it('shows an error with retry and an empty state', async () => {
  vi.mocked(listModerationReports).mockRejectedValueOnce(new Error('Unavailable')).mockResolvedValueOnce([]);
  vi.mocked(listModerationAuditLogs).mockResolvedValue([]);
  mount();
  expect((await screen.findByRole('alert')).textContent).toContain('Unavailable');
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  expect(await screen.findByText('No reports in this view.')).toBeTruthy();
});

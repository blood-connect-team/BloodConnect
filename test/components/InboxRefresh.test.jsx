import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthContext } from '../../src/app/providers/auth-context';
import Inbox from '../../src/pages/Inbox';
import { getInbox, getUnreadCount } from '../../src/services/inbox';

vi.mock('../../src/services/inbox', () => ({
  getInbox: vi.fn(), getUnreadCount: vi.fn(), markInboxRead: vi.fn(),
  INBOX_PAGE_SIZE: 2, INBOX_TITLES: { accepted: 'A donor accepted your request' },
}));
afterEach(() => { cleanup(); vi.clearAllMocks(); vi.restoreAllMocks(); });

it('keeps loaded pages visible during polling and after a failed refresh', async () => {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
  const item = (id) => ({ id, kind: 'accepted', status: 'read', created_at: '2026-01-01T00:00:00Z' });
  let rejectRefresh;
  vi.mocked(getInbox).mockResolvedValueOnce([item('a'), item('b')])
    .mockResolvedValueOnce([item('c')])
    .mockImplementationOnce(() => new Promise((_, reject) => { rejectRefresh = reject; }));
  vi.mocked(getUnreadCount).mockResolvedValue(0);
  render(<AuthContext.Provider value={{ user: { id: 'synthetic' } }}><MemoryRouter><Inbox /></MemoryRouter></AuthContext.Provider>);
  await screen.findByRole('button', { name: 'Load older notifications' });
  expect(getInbox).toHaveBeenCalledTimes(1);
  expect(getUnreadCount).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole('button', { name: 'Load older notifications' }));
  await waitFor(() => expect(screen.getAllByText('A donor accepted your request')).toHaveLength(3));
  fireEvent(document, new Event('visibilitychange'));
  await waitFor(() => expect(getInbox).toHaveBeenCalledTimes(3));
  expect(screen.getAllByText('A donor accepted your request')).toHaveLength(3);
  await act(async () => rejectRefresh(new Error('Offline')));
  expect(screen.getAllByText('A donor accepted your request')).toHaveLength(3);
  expect(screen.getByRole('button', { name: 'Retry refresh' })).toBeTruthy();
});

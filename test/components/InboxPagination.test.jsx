import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthContext } from '../../src/app/providers/auth-context';
import Inbox from '../../src/pages/Inbox';
import { getInbox, getUnreadCount } from '../../src/services/inbox';

vi.mock('../../src/app/hooks/useVisiblePoll', () => ({ useVisiblePoll: () => {} }));
vi.mock('../../src/services/inbox', () => ({
  getInbox: vi.fn(), getUnreadCount: vi.fn(), markInboxRead: vi.fn(),
  INBOX_PAGE_SIZE: 100,
  INBOX_TITLES: { accepted: 'A donor accepted your request', new_request: 'A matching blood request is available' },
}));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

function mount() {
  render(<AuthContext.Provider value={{ user: { id: 'synthetic-owner' } }}><MemoryRouter><Inbox /></MemoryRouter></AuthContext.Provider>);
}

it('loads older notifications without duplicates and stops on an empty final page', async () => {
  const first = Array.from({ length: 100 }, (_, index) => ({
    id: 'synthetic-' + index, kind: 'accepted', status: 'read', created_at: '2026-01-01T00:00:00Z',
  }));
  vi.mocked(getInbox).mockResolvedValueOnce(first).mockResolvedValueOnce([first[99], { ...first[99], id: 'older' }]);
  vi.mocked(getUnreadCount).mockResolvedValue(0);
  mount();
  fireEvent.click(await screen.findByRole('button', { name: 'Load older notifications' }));
  await waitFor(() => expect(getInbox).toHaveBeenLastCalledWith('synthetic-owner', {
    id: 'synthetic-99', created_at: '2026-01-01T00:00:00Z',
  }));
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Load older notifications' })).toBeNull());
  expect(screen.getAllByText('A donor accepted your request')).toHaveLength(101);
});

it('keeps loaded notifications visible when loading older ones fails', async () => {
  const first = Array.from({ length: 100 }, (_, index) => ({
    id: 'synthetic-' + index, kind: 'accepted', status: 'read', created_at: '2026-01-01T00:00:00Z',
  }));
  vi.mocked(getInbox).mockResolvedValueOnce(first).mockRejectedValueOnce(new Error('Older page failed')).mockResolvedValueOnce([]);
  vi.mocked(getUnreadCount).mockResolvedValue(0);
  mount();
  fireEvent.click(await screen.findByRole('button', { name: 'Load older notifications' }));
  expect((await screen.findByRole('alert')).textContent).toContain('Older page failed');
  expect(screen.getAllByText('A donor accepted your request')).toHaveLength(100);
  fireEvent.click(screen.getByRole('button', { name: 'Retry older notifications' }));
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Retry older notifications' })).toBeNull());
});

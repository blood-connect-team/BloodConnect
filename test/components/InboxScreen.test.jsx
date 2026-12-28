import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthContext } from '../../src/app/providers/auth-context';
import Inbox from '../../src/pages/Inbox';
import { getInbox, getUnreadCount, markInboxRead } from '../../src/services/inbox';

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

it('renders private updates and marks a single notification read', async () => {
  vi.mocked(getInbox).mockResolvedValue([{ id: 'synthetic', kind: 'accepted', status: 'queued',
    created_at: '2026-01-01T00:00:00Z', phone: '+923000000001', patient_reference: 'Private reference' }]);
  vi.mocked(getUnreadCount).mockResolvedValue(1);
  vi.mocked(markInboxRead).mockResolvedValue([]);
  mount();
  expect(await screen.findByText('A donor accepted your request')).toBeTruthy();
  expect(screen.queryByText('+923000000001')).toBeNull();
  expect(screen.queryByText('Private reference')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Mark as Read' }));
  await waitFor(() => expect(markInboxRead).toHaveBeenCalledWith('synthetic-owner', 'synthetic'));
});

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

it('marks all read through the existing service', async () => {
  vi.mocked(getInbox).mockResolvedValue([{ id: 'synthetic', kind: 'accepted', status: 'queued', created_at: '2026-01-01' }]);
  vi.mocked(getUnreadCount).mockResolvedValue(1);
  vi.mocked(markInboxRead).mockResolvedValue([]);
  mount();
  await screen.findByText('A donor accepted your request');
  fireEvent.click(screen.getAllByRole('button', { name: 'Mark All Read' })[0]);
  await waitFor(() => expect(markInboxRead).toHaveBeenCalledWith('synthetic-owner', null));
});

it('shows an empty state and a retryable error', async () => {
  vi.mocked(getInbox).mockResolvedValueOnce([]).mockRejectedValue(new Error('Synthetic failure'));
  vi.mocked(getUnreadCount).mockResolvedValue(0);
  const view = render(<AuthContext.Provider value={{ user: { id: 'synthetic-owner' } }}><MemoryRouter><Inbox /></MemoryRouter></AuthContext.Provider>);
  expect(await screen.findByText('Your inbox is empty.')).toBeTruthy();
  view.unmount();
  mount();
  expect((await screen.findByRole('alert')).textContent).toContain('Synthetic failure');
  expect(screen.getByRole('button', { name: 'Retry' })).toBeTruthy();
});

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
  const urdu = screen.getByText('اطلاعات');
  expect(urdu.getAttribute('lang')).toBe('ur');
  expect(urdu.getAttribute('dir')).toBe('rtl');
  expect(urdu.closest('[aria-hidden="true"]')).toBeNull();
  expect(screen.queryByText('+923000000001')).toBeNull();
  expect(screen.queryByText('Private reference')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Mark as Read' }));
  await waitFor(() => expect(markInboxRead).toHaveBeenCalledWith('synthetic-owner', 'synthetic'));
});

it('renders a matching notification without an optional component label', async () => {
  vi.mocked(getInbox).mockResolvedValue([{ id: 'synthetic', kind: 'new_request', status: 'queued', created_at: '2026-01-01' }]);
  vi.mocked(getUnreadCount).mockResolvedValue(1);
  mount();
  expect(await screen.findByText('A matching blood request is available')).toBeTruthy();
  expect(screen.queryByRole('alert')).toBeNull();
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

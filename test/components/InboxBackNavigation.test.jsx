import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { AuthContext } from '../../src/app/providers/auth-context';
import { InboxLink } from '../../src/components/navigation/InboxLink';
import Inbox from '../../src/pages/Inbox';

vi.mock('../../src/app/hooks/useVisiblePoll', () => ({ useVisiblePoll: () => {} }));
vi.mock('../../src/services/inbox', () => ({
  getInbox: vi.fn().mockResolvedValue([]), getUnreadCount: vi.fn().mockResolvedValue(0),
  markInboxRead: vi.fn(), INBOX_PAGE_SIZE: 100, INBOX_TITLES: {},
}));
afterEach(cleanup);

function Source() {
  const location = useLocation();
  return <><p>{location.pathname}{location.search}{location.hash}</p><InboxLink userId="synthetic" iconOnly /></>;
}

function InboxRoute() {
  const navigate = useNavigate();
  return <><button onClick={() => navigate(-1)}>Browser back</button><Inbox /></>;
}

function mount(entry) {
  render(<AuthContext.Provider value={{ user: { id: 'synthetic' } }}>
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="/dashboard/inbox" element={<InboxRoute />} />
        <Route path="*" element={<Source />} />
      </Routes>
    </MemoryRouter>
  </AuthContext.Provider>);
}

it.each(['/home', '/dashboard/requests?tab=responses#history', '/profile?tab=settings'])(
  'returns to the originating page %s from the inbox arrow', (entry) => {
    mount(entry);
    fireEvent.click(screen.getByRole('link', { name: 'Notifications' }));
    fireEvent.click(screen.getByRole('link', { name: 'Back to previous page' }));
    expect(screen.getByText(entry)).toBeTruthy();
  },
);

it('also preserves the origin for browser back', () => {
  mount('/profile');
  fireEvent.click(screen.getByRole('link', { name: 'Notifications' }));
  fireEvent.click(screen.getByRole('button', { name: 'Browser back' }));
  expect(screen.getByText('/profile')).toBeTruthy();
});

it('falls back to Home for direct inbox visits', () => {
  mount('/dashboard/inbox');
  fireEvent.click(screen.getByRole('link', { name: 'Back to previous page' }));
  expect(screen.getByText('/home')).toBeTruthy();
});

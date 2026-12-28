import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { InboxLink } from '../../src/components/navigation/InboxLink';
import { getUnreadCount } from '../../src/services/inbox';

vi.mock('../../src/services/inbox', () => ({ getUnreadCount: vi.fn() }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

it('opens the inbox from the notification bell and announces unread counts', async () => {
  vi.mocked(getUnreadCount).mockResolvedValue(3);
  render(<MemoryRouter><InboxLink userId="synthetic" iconOnly /></MemoryRouter>);
  const link = await screen.findByRole('link', { name: 'Notifications, 3 unread' });
  expect(link.getAttribute('href')).toBe('/dashboard/inbox');
});

import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthContext } from '../../src/app/providers/auth-context';
import { MyActivity } from '../../src/pages/MyRequests/MyActivity';
import { getMatchingRequests, getMyDonorHistory } from '../../src/services/requests';

vi.mock('../../src/services/requests', () => ({ getMyDonorHistory: vi.fn(), getMatchingRequests: vi.fn() }));
vi.mock('../../src/components/navigation/InboxLink', () => ({ InboxLink: () => <a href="/dashboard/inbox">Inbox</a> }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

const now = Date.now();
const request = (id, status, expires) => ({
  id, status, expires_at: new Date(expires).toISOString(), created_at: new Date(now).toISOString(),
  hospital_name: 'Synthetic Hospital ' + id, blood_group: 'O+', units_needed: 2,
  urgency: 'high', cities: { name: 'Karachi' },
});

function mount(rows, overrides = {}) {
  return render(<MemoryRouter initialEntries={['/dashboard/requests']}><AuthContext.Provider value={{ user: { id: 'synthetic' } }}>
    <MyActivity rows={rows} now={now} userId="synthetic"
      refresh={vi.fn()} error={null} {...overrides} /></AuthContext.Provider></MemoryRouter>);
}

it('opens Profile settings and Inbox from Screen 08 navigation', () => {
  vi.mocked(getMyDonorHistory).mockResolvedValue([]);
  mount([]);
  const urdu = screen.getByText('میری سرگرمیاں اور درخواستیں');
  expect(urdu.getAttribute('lang')).toBe('ur');
  expect(urdu.getAttribute('dir')).toBe('rtl');
  expect(urdu.closest('[aria-hidden="true"]')).toBeNull();
  expect(screen.getByRole('link', { name: 'Profile' }).getAttribute('href')).toBe('/profile');
  expect(screen.getByRole('link', { name: 'Inbox' }).getAttribute('href')).toBe('/dashboard/inbox');
  expect(screen.getByRole('link', { name: 'My Activity' }).getAttribute('href')).toBe('/dashboard/requests');
});

it('separates active and effectively expired requests and links to owned details', async () => {
  vi.mocked(getMyDonorHistory).mockResolvedValue([]);
  mount([request('active', 'active', now + 100000), request('expired', 'active', now - 1000)]);
  expect(screen.getByText('1 Active Now')).toBeTruthy();
  expect(screen.getByText('Expired')).toBeTruthy();
  expect(screen.getAllByRole('link', { name: 'View Details' })[0].getAttribute('href')).toBe('/dashboard/requests/active/details');
  fireEvent.click(screen.getByRole('button', { name: /Donor Responses/ }));
  expect(await screen.findByText('You have no response history yet.')).toBeTruthy();
});

it('shows request errors with retry', () => {
  const refresh = vi.fn();
  vi.mocked(getMyDonorHistory).mockResolvedValue([]);
  mount(null, { error: 'Synthetic failure', refresh });
  expect(screen.getByRole('alert').textContent).toContain('Synthetic failure');
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  expect(refresh).toHaveBeenCalledOnce();
});

it('shows real donor response history without contact details', async () => {
  vi.mocked(getMyDonorHistory).mockResolvedValue([{
    response_id: 'synthetic-response', hospital_name: 'Synthetic Hospital', city: 'Karachi',
    blood_group: 'A+', response_status: 'accepted', request_status: 'active', responded_at: new Date(now).toISOString(),
  }]);
  mount([]);
  fireEvent.click(screen.getByRole('button', { name: /Donor Responses/ }));
  expect(await screen.findByText('Synthetic Hospital')).toBeTruthy();
  expect(screen.getByText('Accepted')).toBeTruthy();
});

it('opens active accepted responses for management from the responses tab', async () => {
  vi.mocked(getMyDonorHistory).mockResolvedValue([]);
  vi.mocked(getMatchingRequests).mockResolvedValue([
    { id: 'accepted', hospital_name: 'Synthetic Hospital', blood_group: 'O+', city: 'Karachi', my_response: 'accepted' },
    { id: 'other', hospital_name: 'Other Hospital', my_response: null },
  ]);
  mount([], { hasDonor: true });
  fireEvent.click(screen.getByRole('button', { name: /Donor Responses/ }));
  expect((await screen.findByRole('link', { name: 'Manage response' })).getAttribute('href')).toBe('/dashboard/incoming/accepted');
  expect(screen.queryByText('Other Hospital')).toBeNull();
});

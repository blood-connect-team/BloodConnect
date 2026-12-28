import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { MyActivity } from '../../src/pages/MyRequests/MyActivity';
import { getMyDonorHistory } from '../../src/services/requests';

vi.mock('../../src/services/requests', () => ({ getMyDonorHistory: vi.fn() }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

const now = Date.now();
const request = (id, status, expires) => ({
  id, status, expires_at: new Date(expires).toISOString(), created_at: new Date(now).toISOString(),
  hospital_name: 'Synthetic Hospital ' + id, blood_group: 'O+', units_needed: 2,
  urgency: 'high', cities: { name: 'Karachi' },
});

function mount(rows, overrides = {}) {
  return render(<MemoryRouter><MyActivity rows={rows} now={now} userId="synthetic"
    refresh={vi.fn()} error={null} {...overrides} /></MemoryRouter>);
}

it('opens Profile settings from both Screen 08 navigation controls', () => {
  vi.mocked(getMyDonorHistory).mockResolvedValue([]);
  mount([]);
  const profiles = screen.getAllByRole('link', { name: 'Profile' });
  expect(profiles).toHaveLength(2);
  expect(profiles.every((link) => link.getAttribute('href') === '/profile')).toBe(true);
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

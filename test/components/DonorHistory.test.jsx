import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthContext } from '../../src/app/providers/auth-context';
import DonorHistory from '../../src/pages/DonorHistory';
import { getMyDonorHistory } from '../../src/services/requests';

vi.mock('../../src/services/requests', () => ({ getMyDonorHistory: vi.fn() }));
afterEach(() => { cleanup(); vi.resetAllMocks(); });

function mount() {
  return render(<MemoryRouter><AuthContext.Provider value={{ user: { id: 'synthetic' } }}>
    <DonorHistory />
  </AuthContext.Provider></MemoryRouter>);
}

it('shows private history statuses and removed requests without contact information', async () => {
  vi.mocked(getMyDonorHistory).mockResolvedValue([
    { response_id: 'one', hospital_name: 'Synthetic Hospital', city: 'Karachi', blood_group: 'O+',
      responded_at: '2026-11-14T12:00:00Z', response_status: 'accepted', request_status: 'active' },
    { response_id: 'two', responded_at: '2026-10-12T12:00:00Z', response_status: 'withdrawn', request_status: 'removed' },
  ]);
  mount();
  expect(screen.getByRole('status').textContent).toContain('Loading');
  expect(await screen.findByRole('heading', { name: 'Synthetic Hospital' })).toBeTruthy();
  expect(screen.getByText('Response: Accepted')).toBeTruthy();
  expect(screen.getByText('Request: Active')).toBeTruthy();
  expect(screen.getByRole('heading', { name: 'Request No Longer Available' })).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Back to dashboard' }).getAttribute('href')).toBe('/dashboard');
});

it('shows an empty state', async () => {
  vi.mocked(getMyDonorHistory).mockResolvedValue([]);
  mount();
  expect(await screen.findByText('You have no response history yet.')).toBeTruthy();
});

it('retries a failed history load', async () => {
  vi.mocked(getMyDonorHistory).mockRejectedValueOnce(new Error('History unavailable')).mockResolvedValueOnce([]);
  mount();
  expect((await screen.findByRole('alert')).textContent).toContain('History unavailable');
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  expect(await screen.findByText('You have no response history yet.')).toBeTruthy();
});

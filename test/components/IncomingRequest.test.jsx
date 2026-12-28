import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthContext } from '../../src/app/providers/auth-context';
import IncomingRequest from '../../src/pages/IncomingRequest';
import { getMatchingRequests, setMyResponse } from '../../src/services/requests';

vi.mock('../../src/services/requests', () => ({ getMatchingRequests: vi.fn(), setMyResponse: vi.fn() }));
vi.mock('../../src/pages/Dashboard/RequestContacts', () => ({ RequestContacts: () => <div>Shared requester contact</div> }));
vi.mock('../../src/pages/Dashboard/HospitalDirections', () => ({ HospitalDirections: () => <div>Directions</div> }));
vi.mock('../../src/pages/Dashboard/ReportRequest', () => ({ ReportRequest: () => <button>Report Request</button> }));
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.clearAllMocks(); });

const request = { id: 'synthetic', blood_group: 'O+', hospital_name: 'Synthetic Hospital', city: 'Karachi',
  units_needed: 2, urgency: 'high', expires_at: '2099-01-01T00:00:00Z', my_response: null };

function mount() {
  render(<AuthContext.Provider value={{ user: { id: 'synthetic-donor' } }}>
    <MemoryRouter initialEntries={['/dashboard/incoming/synthetic']}>
      <Routes><Route path="/dashboard/incoming/:requestId" element={<IncomingRequest />} /></Routes>
    </MemoryRouter>
  </AuthContext.Provider>);
}

it('only reveals contact after consent and a saved acceptance', async () => {
  vi.mocked(getMatchingRequests).mockResolvedValueOnce([request]).mockResolvedValue([{ ...request, my_response: 'accepted' }]);
  vi.mocked(setMyResponse).mockResolvedValue({});
  vi.spyOn(window, 'confirm').mockReturnValue(true);
  mount();
  expect(await screen.findByText('Synthetic Hospital')).toBeTruthy();
  const urdu = screen.getByText('خون کی درخواست');
  expect(urdu.getAttribute('dir')).toBe('rtl');
  expect(urdu.closest('[aria-hidden="true"]')).toBeNull();
  expect(screen.queryByText('Shared requester contact')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'I Can Donate' }));
  await waitFor(() => expect(setMyResponse).toHaveBeenCalledWith('synthetic-donor', 'synthetic', 'accepted', false));
  expect(await screen.findByText('Shared requester contact')).toBeTruthy();
  expect(screen.getByText('Directions')).toBeTruthy();
});

it('shows unavailable when the authorized matching service returns no request', async () => {
  vi.mocked(getMatchingRequests).mockResolvedValue([]);
  mount();
  expect(await screen.findByText('Request unavailable')).toBeTruthy();
  expect(screen.getAllByRole('link', { name: 'Back to Home' }).every((link) => link.getAttribute('href') === '/home')).toBe(true);
  expect(screen.queryByRole('button', { name: 'I Can Donate' })).toBeNull();
});

it('shows retry on service failure', async () => {
  vi.mocked(getMatchingRequests).mockRejectedValue(new Error('Synthetic failure'));
  mount();
  expect((await screen.findByRole('alert')).textContent).toContain('Synthetic failure');
  expect(screen.getByRole('button', { name: 'Retry' })).toBeTruthy();
});

import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthContext } from '../../src/app/providers/auth-context';
import RequestDetails from '../../src/pages/RequestDetails';
import { getMyRequest, fulfillRequest } from '../../src/services/requests';

vi.mock('../../src/services/requests', () => ({
  getMyRequest: vi.fn(), fulfillRequest: vi.fn(), cancelRequest: vi.fn(),
  getMyRequestDonationStatus: vi.fn().mockResolvedValue([]),
}));
vi.mock('../../src/pages/RequestDetails/DetailsProgress', () => ({
  DetailsContacts: () => <div>Shared contacts</div>,
  DetailsProgress: () => <div>Donation progress</div>,
}));
vi.mock('../../src/pages/RequestDetail/EditRequest', () => ({ EditRequest: () => null }));
vi.mock('../../src/pages/RequestDetail/ExtendRequest', () => ({ ExtendRequest: () => null }));
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.clearAllMocks(); });

function mount() {
  return render(<AuthContext.Provider value={{ user: { id: 'synthetic-owner' } }}>
    <MemoryRouter initialEntries={['/dashboard/requests/test/details']}>
      <Routes><Route path="/dashboard/requests/:requestId/details" element={<RequestDetails />} /></Routes>
    </MemoryRouter>
  </AuthContext.Provider>);
}

it('loads owner details and shows management and confirmed location', async () => {
  vi.mocked(getMyRequest).mockResolvedValue({
    id: 'test', hospital_name: 'Synthetic Hospital', blood_group: 'O+', units_needed: 2,
    status: 'active', urgency: 'high', expires_at: '2099-01-01T00:00:00Z',
    hospital_pin_confirmed: true, hospital_latitude: 24.8, hospital_longitude: 67.0,
    patient_reference: 'Synthetic reference', cities: { name: 'Karachi' },
  });
  mount();
  expect(await screen.findByText('Synthetic Hospital')).toBeTruthy();
  expect(getMyRequest).toHaveBeenCalledWith('synthetic-owner', 'test');
  expect(screen.getByRole('link', { name: 'Directions' }).getAttribute('href')).toContain('google.com/maps');
  expect(screen.getByText('Shared contacts')).toBeTruthy();
  vi.spyOn(window, 'confirm').mockReturnValue(false);
  fireEvent.click(screen.getByRole('button', { name: 'Mark Fulfilled' }));
  expect(fulfillRequest).not.toHaveBeenCalled();
  vi.restoreAllMocks();
});

it('shows a retry on failed owner lookup', async () => {
  vi.mocked(getMyRequest).mockRejectedValue(new Error('Synthetic failure'));
  mount();
  expect((await screen.findByRole('alert')).textContent).toContain('Synthetic failure');
  expect(screen.getByRole('button', { name: 'Retry' })).toBeTruthy();
});

it('removes active actions and contacts when a request closes elsewhere', async () => {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
  const active = { id: 'test', hospital_name: 'Synthetic Hospital', blood_group: 'O+', units_needed: 2,
    status: 'active', urgency: 'high', expires_at: '2099-01-01T00:00:00Z', cities: { name: 'Karachi' } };
  vi.mocked(getMyRequest).mockResolvedValueOnce(active).mockRejectedValueOnce(new Error('Offline'))
    .mockResolvedValueOnce({ ...active, status: 'cancelled' });
  mount();
  expect(await screen.findByText('Shared contacts')).toBeTruthy();
  fireEvent.focus(window);
  expect(await screen.findByText(/out of date/)).toBeTruthy();
  expect(screen.getByText('Synthetic Hospital')).toBeTruthy();
  fireEvent.focus(window);
  await waitFor(() => expect(screen.queryByText('Shared contacts')).toBeNull());
  expect(screen.queryByRole('button', { name: 'Mark Fulfilled' })).toBeNull();
});

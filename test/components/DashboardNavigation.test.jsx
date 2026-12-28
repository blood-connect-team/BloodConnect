import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthContext } from '../../src/app/providers/auth-context';
import { Navbar } from '../../src/components/navigation/Navbar';
import Dashboard from '../../src/pages/Dashboard';
import { getMatchingRequests, setMyResponse } from '../../src/services/requests';
import { setAvailability } from '../../src/services/profile';

vi.mock('../../src/services/requests', () => ({
  getMatchingRequests: vi.fn(), setMyResponse: vi.fn(), getMyRequests: vi.fn(),
}));
vi.mock('../../src/services/profile', () => ({ setAvailability: vi.fn() }));
vi.mock('../../src/components/navigation/InboxLink', () => ({ InboxLink: () => null }));
vi.mock('../../src/pages/Dashboard/PushSettings', () => ({ PushSettings: () => null }));
vi.mock('../../src/pages/Dashboard/EmailSettings', () => ({ EmailSettings: () => null }));
vi.mock('../../src/pages/Dashboard/DonationStatus', () => ({ DonationStatus: () => null }));
vi.mock('../../src/pages/Dashboard/RequestContacts', () => ({ RequestContacts: () => <p>Shared contact</p> }));
vi.mock('../../src/pages/Dashboard/HospitalDirections', () => ({ HospitalDirections: () => <p>Open directions</p> }));
vi.mock('../../src/pages/Dashboard/ReportRequest', () => ({ ReportRequest: () => null }));
vi.mock('../../src/pages/MyRequests', () => ({ default: () => <p>My requests</p> }));

const auth = {
  user: { id: 'synthetic-donor' }, profile: { full_name: 'Synthetic Donor' },
  donor: { blood_group: 'O+', available: true, cities: { name: 'Karachi' } },
  refreshProfile: vi.fn(),
};
const request = {
  id: 'synthetic-request', blood_group: 'O+', hospital_name: 'Synthetic Hospital',
  city: 'Karachi', units_needed: 2, urgency: 'high', expires_at: '2099-01-01T00:00:00Z',
};
function mount(children) {
  return render(<AuthContext.Provider value={auth}><MemoryRouter>{children}</MemoryRouter></AuthContext.Provider>);
}
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.clearAllMocks(); });

it('uses the Screen 08 route in both desktop and mobile menus', () => {
  mount(<Navbar />);
  fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
  const links = screen.getAllByRole('link', { name: 'My Activity' });
  expect(links).toHaveLength(2);
  expect(links.every((link) => link.getAttribute('href') === '/dashboard/requests')).toBe(true);
});

it('keeps dashboard availability and donor responses connected to their services', async () => {
  vi.mocked(getMatchingRequests).mockResolvedValueOnce([request])
    .mockResolvedValueOnce([{ ...request, my_response: 'accepted' }])
    .mockResolvedValue([{ ...request, my_response: 'withdrawn' }]);
  vi.mocked(setMyResponse).mockResolvedValue({});
  vi.mocked(setAvailability).mockResolvedValue({});
  vi.spyOn(window, 'confirm').mockReturnValue(true);
  mount(<Dashboard />);
  expect(await screen.findByText('Synthetic Hospital')).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Edit profile' }).getAttribute('href')).toBe('/profile');
  expect(screen.getByRole('link', { name: 'View request details' }).getAttribute('href')).toBe('/dashboard/incoming/synthetic-request');
  fireEvent.click(screen.getByRole('button', { name: 'I can donate' }));
  expect(await screen.findByText('Shared contact')).toBeTruthy();
  expect(screen.getByText('Open directions')).toBeTruthy();
  expect(setMyResponse).toHaveBeenCalledWith('synthetic-donor', 'synthetic-request', 'accepted', false);
  fireEvent.click(screen.getByRole('button', { name: 'Withdraw' }));
  await waitFor(() => expect(setMyResponse).toHaveBeenCalledWith('synthetic-donor', 'synthetic-request', 'withdrawn', true));
  await waitFor(() => expect(screen.queryByText('Shared contact')).toBeNull());
  fireEvent.click(screen.getByRole('switch', { name: /Available for emergencies/ }));
  await waitFor(() => expect(setAvailability).toHaveBeenCalledWith('synthetic-donor', false));
  expect(auth.refreshProfile).toHaveBeenCalled();
});

import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthContext } from '../../src/app/providers/auth-context';
import ProfileSettings from '../../src/pages/ProfileSettings';
import { saveDonor } from '../../src/services/profile';

vi.mock('../../src/services/profile', () => ({
  saveDonor: vi.fn(), setEmailPreference: vi.fn(), setQuietHours: vi.fn(),
  getMyDonorAreaPin: vi.fn(), saveMyDonorAreaPin: vi.fn(),
}));
afterEach(() => { cleanup(); vi.resetAllMocks(); });

const donor = { blood_group: 'O+', city_id: 1, cities: { name: 'Karachi' }, area: 'Gulshan',
  available: true, available_from: null, never_donated: false, last_donation_date: '2025-01-01' };

function mount(value = donor) {
  const refreshProfile = vi.fn();
  render(<MemoryRouter><AuthContext.Provider value={{ user: { id: 'synthetic', email: 'test@example.test' },
    profile: { full_name: 'Test User', phone: '+923000000000' }, donor: value, refreshProfile }}>
    <ProfileSettings />
  </AuthContext.Provider></MemoryRouter>);
  return refreshProfile;
}

it('saves donor settings with existing donor fields intact', async () => {
  const refresh = mount();
  fireEvent.change(screen.getByLabelText(/Neighborhood \/ Area/), { target: { value: 'Clifton' } });
  fireEvent.click(screen.getByRole('switch', { name: /Available for Emergencies/ }));
  fireEvent.submit(document.getElementById('profile-donor-form'));
  await waitFor(() => expect(saveDonor).toHaveBeenCalledWith('synthetic', {
    bloodGroup: 'O+', cityId: 1, area: 'Clifton', available: false, availableFrom: '',
    neverDonated: false, lastDonation: '2025-01-01',
  }));
  await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
});

it('rejects an expired pause without saving', () => {
  mount();
  fireEvent.change(screen.getByLabelText(/Pause Requests Until/), { target: { value: '2000-01-01' } });
  fireEvent.submit(document.getElementById('profile-donor-form'));
  expect(screen.getByRole('alert').textContent).toContain('future');
  expect(saveDonor).not.toHaveBeenCalled();
});

it('offers registration to non-donors without exposing donor controls', () => {
  mount(null);
  expect(screen.getByRole('link', { name: 'Register as donor' }).getAttribute('href')).toBe('/register?next=/profile');
  expect(screen.queryByRole('switch', { name: /Available for Emergencies/ })).toBeNull();
});

import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthContext } from '../../src/app/providers/auth-context';
import Register from '../../src/pages/Register';
import { listCities } from '../../src/services/requests';
import { saveDonor, saveProfile } from '../../src/services/profile';

vi.mock('../../src/services/requests', () => ({ BLOOD_GROUPS: ['O+'], listCities: vi.fn() }));
vi.mock('../../src/services/profile', () => ({ saveProfile: vi.fn(), saveDonor: vi.fn() }));
vi.mock('../../src/pages/Register/DonorAreaPin', () => ({ DonorAreaPin: () => null }));
vi.mock('../../src/pages/Register/DeleteAccount', () => ({ DeleteAccount: () => null }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });
beforeEach(() => {
  vi.mocked(listCities).mockResolvedValue([{ id: 1, name: 'Karachi' }]);
  vi.mocked(saveProfile).mockResolvedValue({});
  vi.mocked(saveDonor).mockResolvedValue({});
});

const profile = { full_name: 'Synthetic Donor', phone: '+923000000001' };
const donor = { profile_id: 'synthetic', blood_group: 'O+', city_id: 1, available: true, never_donated: true };
function mount(overrides = {}) {
  render(<AuthContext.Provider value={{ user: { id: 'synthetic', email: 'donor@example.test' }, profile, donor,
    refreshProfile: vi.fn().mockResolvedValue(), ...overrides }}><MemoryRouter><Register /></MemoryRouter></AuthContext.Provider>);
}

it('existing donor pauses matching through a real donor update instead of silent unenrollment', async () => {
  mount();
  await screen.findByRole('option', { name: 'Karachi' });
  expect(screen.queryByRole('checkbox', { name: /I want to register as a blood donor/ })).toBeNull();
  expect(screen.getByText('You are registered as a donor')).toBeTruthy();
  fireEvent.click(screen.getByRole('switch', { name: /Available for emergencies/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
  await waitFor(() => expect(saveDonor).toHaveBeenCalledWith('synthetic', expect.objectContaining({ available: false })));
});

it('restored legacy draft cannot hide an existing donor availability control', async () => {
  mount({ readRegisterDraft: () => ({ name: profile.full_name, phone: profile.phone, donate: false,
    blood: 'O+', cityId: '1', area: '', available: true, availableFrom: '', history: 'never', lastDonation: '', consent: true }) });
  await screen.findByRole('option', { name: 'Karachi' });
  expect(screen.getByRole('switch', { name: /Available for emergencies/ })).toBeTruthy();
});

it('requester without donor enrollment can still opt into donation', async () => {
  mount({ donor: null });
  const enrollment = screen.getByRole('checkbox', { name: /I want to register as a blood donor/ });
  expect(enrollment.checked).toBe(false);
  fireEvent.click(enrollment);
  expect(await screen.findByLabelText('Blood group')).toBeTruthy();
});

it('selects a blood group and saves it through the existing donor service', async () => {
  mount({ donor: null, readRegisterDraft: () => ({
    name: profile.full_name, phone: profile.phone, donate: true, blood: '', cityId: '1',
    area: '', available: true, availableFrom: '', history: 'unknown', lastDonation: '', consent: true,
  }) });
  await screen.findByRole('option', { name: 'Karachi' });
  fireEvent.click(screen.getByRole('button', { name: 'Register as Donor' }));
  expect(await screen.findByRole('alert', { name: '' })).toBeTruthy();
  const group = screen.getByRole('group', { name: 'Blood group' });
  const option = screen.getByRole('button', { name: 'O+' });
  expect(group.contains(option)).toBe(true);
  fireEvent.click(option);
  expect(option.getAttribute('aria-pressed')).toBe('true');
  fireEvent.click(screen.getByRole('button', { name: 'Register as Donor' }));
  await waitFor(() => expect(saveDonor).toHaveBeenCalledWith('synthetic', expect.objectContaining({ bloodGroup: 'O+' })));
});

it('retains a new registration after donor failure and completes on retry', async () => {
  vi.mocked(saveDonor).mockRejectedValueOnce(new Error('Synthetic donor save failure')).mockResolvedValueOnce({});
  const refreshProfile = vi.fn().mockResolvedValue();
  const clearRegisterDraft = vi.fn();
  mount({ profile: null, donor: null, refreshProfile, clearRegisterDraft,
    readRegisterDraft: () => ({ name: 'Synthetic New Donor', phone: '+923000000001', donate: true,
      blood: 'O+', cityId: '1', area: '', available: true, availableFrom: '', history: 'never', lastDonation: '', consent: true }) });
  await screen.findByRole('option', { name: 'Karachi' });
  fireEvent.click(screen.getByRole('button', { name: 'Complete registration' }));
  await waitFor(() => expect(saveDonor).toHaveBeenCalledTimes(1));
  expect(clearRegisterDraft).not.toHaveBeenCalled();
  expect(screen.getByLabelText('Full name').value).toBe('Synthetic New Donor');
  await waitFor(() => expect(screen.getByRole('button', { name: 'Complete registration' }).disabled).toBe(false));
  fireEvent.click(screen.getByRole('button', { name: 'Complete registration' }));
  await waitFor(() => expect(clearRegisterDraft).toHaveBeenCalledOnce());
  expect(saveProfile).toHaveBeenCalledTimes(2);
  expect(saveDonor).toHaveBeenCalledTimes(2);
  expect(refreshProfile).toHaveBeenCalledOnce();
});

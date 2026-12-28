import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthContext } from '../../src/app/providers/auth-context';
import Landing from '../../src/pages/Landing';
import { getMatchingRequests } from '../../src/services/requests';

vi.mock('../../src/services/requests', () => ({ getMatchingRequests: vi.fn() }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

function renderHome({ user = null, donor = null, path = '/' } = {}) {
  return render(<AuthContext.Provider value={{ user, donor }}><MemoryRouter initialEntries={[path]}><Landing /></MemoryRouter></AuthContext.Provider>);
}

it('keeps both primary actions visible and explains guest request access', () => {
  renderHome();
  expect(screen.getByRole('link', { name: /Need Blood/ }).getAttribute('href')).toBe('/request');
  expect(screen.getByRole('link', { name: /Donate Blood/ }).getAttribute('href')).toBe('/register');
  expect(screen.getByText(/Log in and create a donor profile/)).toBeTruthy();
  expect(getMatchingRequests).not.toHaveBeenCalled();
});

it('shows Urdu action labels without a language switch', () => {
  renderHome();
  expect(screen.queryByRole('button', { name: 'اردو' })).toBeNull();
  expect(screen.getByRole('link', { name: /خون چاہیے/ })).toBeTruthy();
  expect(screen.getByRole('link', { name: /میں خون دینا چاہتا ہوں/ })).toBeTruthy();
  expect(screen.getByText('ایک قطرہ، ایک نئی زندگی')).toBeTruthy();
});

it('keeps mobile Home navigation on the Home route after launch is added', () => {
  renderHome({ path: '/home' });
  expect(screen.getByRole('navigation', { name: 'Mobile quick navigation' }).querySelector('a').getAttribute('href')).toBe('/home');
});

it('opens the requests activity page from mobile navigation', () => {
  renderHome({ user: { id: 'synthetic-user' }, path: '/home' });
  expect(screen.getByRole('link', { name: 'My Activity' }).getAttribute('href')).toBe('/dashboard/requests');
});

it('opens the existing profile from mobile navigation', () => {
  renderHome({ user: { id: 'synthetic-user' }, path: '/home' });
  expect(screen.getByRole('link', { name: 'Profile' }).getAttribute('href')).toBe('/profile');
  expect(screen.getByRole('link', { name: /Donate Blood/ }).getAttribute('href')).toBe('/register');
});

it('takes existing donors to nearby requests', () => {
  getMatchingRequests.mockResolvedValue([]);
  renderHome({ user: { id: 'synthetic-donor' }, donor: { id: 'synthetic-donor' }, path: '/home' });
  expect(screen.getByRole('link', { name: /Donate Blood/ }).getAttribute('href')).toBe('#nearby-title');
});

it('shows only approved request fields from the donor matching service', async () => {
  getMatchingRequests.mockResolvedValue([{ id: 'synthetic-request', blood_group: 'O+', units_needed: 2, hospital_name: 'Synthetic Hospital',
    city: 'Karachi', urgency: 'critical', contact_phone: '+923000000000', patient_reference: 'Private Patient' }]);
  const { container } = renderHome({ user: { id: 'synthetic-donor' }, donor: { id: 'synthetic-donor', cities: { name: 'Karachi' } } });
  expect(screen.getByRole('status').textContent).toContain('Loading nearby requests');
  await waitFor(() => expect(screen.getByText('Synthetic Hospital')).toBeTruthy());
  expect(container.textContent).toContain('O+');
  expect(container.textContent).not.toContain('Private Patient');
  expect(container.textContent).not.toContain('+923000000000');
  expect(screen.getByRole('link', { name: 'View Request' }).getAttribute('href')).toBe('/dashboard/incoming/synthetic-request');
});

it('shows a readable error when matching requests fail', async () => {
  getMatchingRequests.mockRejectedValue(new Error('Synthetic connection error'));
  renderHome({ user: { id: 'synthetic-donor' }, donor: { id: 'synthetic-donor' } });
  await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Synthetic connection error'));
  expect(screen.getByRole('button', { name: 'Retry' })).toBeTruthy();
});

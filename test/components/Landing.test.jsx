import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthContext } from '../../src/app/providers/auth-context';
import Landing from '../../src/pages/Landing';
import { getMatchingRequests } from '../../src/services/requests';

vi.mock('../../src/services/requests', () => ({ getMatchingRequests: vi.fn() }));
vi.mock('../../src/services/bloodStories', () => ({ getFeaturedBloodStories: vi.fn().mockResolvedValue([]) }));
beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
});
afterEach(() => { cleanup(); vi.clearAllMocks(); delete HTMLDialogElement.prototype.showModal; delete HTMLDialogElement.prototype.close; });

function renderHome({ user = null, donor = null, path = '/' } = {}) {
  return render(<AuthContext.Provider value={{ user, donor }}><MemoryRouter initialEntries={[path]}><Landing /></MemoryRouter></AuthContext.Provider>);
}

it('keeps both primary actions visible and explains guest request access', () => {
  renderHome();
  expect(screen.getByRole('link', { name: /Need Blood/ }).getAttribute('href')).toBe('/request');
  fireEvent.click(screen.getByRole('button', { name: /Donate Blood/ }));
  expect(screen.getByRole('dialog', { name: 'Donate Blood' })).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Log in to continue' }).getAttribute('href')).toBe('/login?next=%2Fregister');
  expect(screen.getByText(/Log in and create a donor profile/)).toBeTruthy();
  expect(getMatchingRequests).not.toHaveBeenCalled();
});

it('shows Urdu action labels without a language switch', () => {
  renderHome();
  expect(screen.queryByRole('button', { name: 'اردو' })).toBeNull();
  expect(screen.getByRole('link', { name: /خون چاہیے/ })).toBeTruthy();
  expect(screen.getByRole('button', { name: /میں خون دینا چاہتا ہوں/ })).toBeTruthy();
  for (const label of ['مجھے خون چاہیے', 'میں خون دینا چاہتا ہوں']) {
    const subtitle = screen.getByText(label);
    expect(subtitle.classList.contains('home-action-urdu')).toBe(true);
    expect(subtitle.getAttribute('dir')).toBe('rtl');
    expect(subtitle.previousElementSibling?.tagName).toBe('STRONG');
  }
  expect(screen.getByRole('heading', { name: 'Blood Stories & Awareness' })).toBeTruthy();
});

it('keeps donor registration available from Home', () => {
  renderHome({ user: { id: 'synthetic-user' }, path: '/home' });
  fireEvent.click(screen.getByRole('button', { name: /Donate Blood/ }));
  expect(screen.getByRole('link', { name: 'Register as donor' }).getAttribute('href')).toBe('/register');
});

it('takes existing donors to nearby requests and offers settings when empty', async () => {
  getMatchingRequests.mockResolvedValue([]);
  renderHome({ user: { id: 'synthetic-donor' }, donor: { id: 'synthetic-donor' }, path: '/home' });
  fireEvent.click(screen.getByRole('button', { name: /Donate Blood/ }));
  expect(screen.getByRole('dialog', { name: 'Donate Blood' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Close donation panel' }));
  expect(screen.queryByRole('dialog', { name: 'Donate Blood' })).toBeNull();
  expect((await screen.findByRole('link', { name: 'Review donor settings' })).getAttribute('href')).toBe('/profile?tab=settings');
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

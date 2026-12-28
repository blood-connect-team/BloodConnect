import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthContext } from '../../src/app/providers/auth-context';
import EmergencyRequest from '../../src/pages/EmergencyRequest';
import { createRequest, findSimilarRequest } from '../../src/services/requests';

vi.mock('../../src/lib/dataSource', () => ({ isMockDataMode: true }));
vi.mock('../../src/services/requests', () => ({
  BLOOD_COMPONENTS: [{ id: 'whole_blood', label: 'Whole blood' }],
  BLOOD_GROUPS: ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'],
  URGENCY_LEVELS: [{ id: 'critical', label: 'Critical' }, { id: 'high', label: 'High' }, { id: 'normal', label: 'Normal' }],
  listCities: vi.fn().mockResolvedValue([{ id: 1, name: 'Karachi' }]),
  findSimilarRequest: vi.fn().mockResolvedValue(null),
  createRequest: vi.fn().mockResolvedValue({ id: 'synthetic-request' }),
  countMatchingDonors: vi.fn().mockResolvedValue(2),
}));
vi.mock('react-hot-toast', () => ({ default: { success: vi.fn(), error: vi.fn() } }));

afterEach(() => { cleanup(); vi.clearAllMocks(); vi.restoreAllMocks(); });

async function fillRequest() {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  render(<AuthContext.Provider value={{ user: { id: 'synthetic-user' }, profile: { phone: '0300 0000000' }, donor: null }}>
    <MemoryRouter><EmergencyRequest /></MemoryRouter>
  </AuthContext.Provider>);
  await screen.findByRole('option', { name: 'Karachi' });
  fireEvent.change(screen.getByPlaceholderText('e.g. Jinnah Hospital'), { target: { value: 'Example Hospital' } });
  fireEvent.change(screen.getByLabelText(/City/), { target: { value: '1' } });
  fireEvent.change(screen.getByLabelText(/What is needed/), { target: { value: 'whole_blood' } });
  fireEvent.click(screen.getByRole('radio', { name: 'A+' }));
  fireEvent.click(screen.getByRole('radio', { name: /High/ }));
  fireEvent.click(screen.getByRole('button', { name: /Review request/ }));
}

it('never submits until the valid request is confirmed', async () => {
  await fillRequest();
  expect(screen.getByRole('heading', { name: 'Review Your Request' })).toBeTruthy();
  expect(screen.getByText('Example Hospital')).toBeTruthy();
  expect(screen.getByText('After confirmation, your request will be submitted.')).toBeTruthy();
  expect(screen.queryByText('Your request is submitted.')).toBeNull();
  expect(createRequest).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: /Confirm & Find Donors/ }));
  await screen.findByRole('heading', { name: 'Blood Request Submitted' });
  expect(screen.getByRole('link', { name: /Track Request/ }).getAttribute('href')).toBe('/dashboard/requests/synthetic-request');
  expect(screen.getByRole('link', { name: 'Back to Home' }).getAttribute('href')).toBe('/home');
  expect(screen.getByText('Example Hospital')).toBeTruthy();
  expect(createRequest).toHaveBeenCalledOnce();
  expect(createRequest.mock.calls[0][1]).toMatchObject({ hospital: 'Example Hospital', bloodGroup: 'A+', contactPhone: '+923000000000' });
});

it('keeps an incomplete request in the form', async () => {
  render(<AuthContext.Provider value={{ user: { id: 'synthetic-user' }, profile: null, donor: null }}>
    <MemoryRouter><EmergencyRequest /></MemoryRouter>
  </AuthContext.Provider>);
  await screen.findByRole('option', { name: 'Karachi' });
  fireEvent.click(screen.getByRole('button', { name: /Review request/ }));
  expect(screen.getByText(/Enter a hospital name/)).toBeTruthy();
  expect(screen.queryByRole('heading', { name: 'Review Your Request' })).toBeNull();
  expect(createRequest).not.toHaveBeenCalled();
});

it('returns to the populated form and handles a similar request without creating it', async () => {
  await fillRequest();
  fireEvent.click(screen.getByRole('button', { name: /Edit Details/ }));
  expect(screen.getByPlaceholderText('e.g. Jinnah Hospital').value).toBe('Example Hospital');
  expect(screen.getByRole('radio', { name: 'A+' }).checked).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: /Review request/ }));
  vi.mocked(findSimilarRequest).mockResolvedValueOnce({ id: 'existing', blood_group: 'A+' });
  fireEvent.click(screen.getByRole('button', { name: /Confirm & Find Donors/ }));
  await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/active A\+/));
  expect(createRequest).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Create anyway' }));
  await screen.findByRole('heading', { name: 'Blood Request Submitted' });
  expect(createRequest).toHaveBeenCalledOnce();
});

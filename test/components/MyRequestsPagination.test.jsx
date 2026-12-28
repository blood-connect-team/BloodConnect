import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthContext } from '../../src/app/providers/auth-context';
import MyRequests from '../../src/pages/MyRequests';
import { getMyRequests } from '../../src/services/requests';

vi.mock('../../src/services/requests', () => ({
  MY_REQUESTS_PAGE_SIZE: 100, getMyRequests: vi.fn(), getMyDonorHistory: vi.fn(), getActiveResponses: vi.fn(),
}));
afterEach(() => { cleanup(); vi.clearAllMocks(); });
const row = (index) => ({ id: 'synthetic-' + index, hospital_name: 'Hospital ' + index, blood_group: 'O+',
  units_needed: 1, urgency: 'high', status: 'cancelled', created_at: '2026-01-01T00:00:00Z' });

it('keeps the first page on failure and loads older requests on retry', async () => {
  const first = Array.from({ length: 100 }, (_, index) => row(index));
  vi.mocked(getMyRequests).mockResolvedValueOnce(first).mockRejectedValueOnce(new Error('Offline'))
    .mockResolvedValueOnce([row(100)]);
  render(<AuthContext.Provider value={{ user: { id: 'synthetic' } }}><MemoryRouter><MyRequests /></MemoryRouter></AuthContext.Provider>);
  fireEvent.click(await screen.findByRole('button', { name: 'Load older requests' }));
  expect(await screen.findByRole('alert')).toBeTruthy();
  expect(screen.getByText('Hospital 0')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Retry older requests' }));
  expect(await screen.findByText('Hospital 100')).toBeTruthy();
  expect(getMyRequests).toHaveBeenLastCalledWith('synthetic', first[99]);
});

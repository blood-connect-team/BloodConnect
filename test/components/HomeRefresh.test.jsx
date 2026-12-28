import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthContext } from '../../src/app/providers/auth-context';
import Landing from '../../src/pages/Landing';
import { getMatchingRequests } from '../../src/services/requests';

vi.mock('../../src/services/requests', () => ({ getMatchingRequests: vi.fn() }));
vi.mock('../../src/services/bloodStories', () => ({ getFeaturedBloodStories: vi.fn().mockResolvedValue([]) }));
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.resetAllMocks(); });

it('revalidates on focus, keeps results on failure and removes closed matches', async () => {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
  vi.mocked(getMatchingRequests).mockResolvedValueOnce([])
    .mockResolvedValueOnce([{ id: 'synthetic', hospital_name: 'Synthetic Hospital', blood_group: 'O+', city: 'Karachi', units_needed: 1, urgency: 'high' }])
    .mockRejectedValueOnce(new Error('Offline')).mockResolvedValueOnce([]);
  render(<AuthContext.Provider value={{ user: { id: 'donor' }, donor: { id: 'donor' } }}><MemoryRouter><Landing /></MemoryRouter></AuthContext.Provider>);
  expect(await screen.findByText(/No matching requests/)).toBeTruthy();
  fireEvent.focus(window);
  expect(await screen.findByText('Synthetic Hospital')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Refresh nearby requests' }));
  expect(await screen.findByRole('status')).toBeTruthy();
  expect(screen.getByText('Synthetic Hospital')).toBeTruthy();
  await act(async () => fireEvent.focus(window));
  await waitFor(() => expect(screen.queryByText('Synthetic Hospital')).toBeNull());
});

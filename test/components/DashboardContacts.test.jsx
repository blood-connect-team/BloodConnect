import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { HospitalDirections } from '../../src/pages/Dashboard/HospitalDirections';
import { RequestContacts } from '../../src/pages/Dashboard/RequestContacts';
import { getAcceptedDestination, getRequestContacts } from '../../src/services/requests';

vi.mock('../../src/services/requests', () => ({
  getAcceptedDestination: vi.fn(), getRequestContacts: vi.fn(),
}));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

it('opens the authorized hospital destination and shared contact links', async () => {
  vi.mocked(getAcceptedDestination).mockResolvedValue([{ hospital_name: 'Synthetic Hospital', hospital_latitude: 24.8, hospital_longitude: 67 }]);
  vi.mocked(getRequestContacts).mockResolvedValue([{ party: 'requester', full_name: 'Synthetic Requester', phone: '+923000000002' }]);
  render(<><HospitalDirections requestId="synthetic" /><RequestContacts requestId="synthetic" intro="Shared contact" /></>);
  const directions = await screen.findByRole('link', { name: 'Open directions' });
  expect(new URL(directions.href).searchParams.get('query')).toBe('24.8,67');
  expect(await screen.findByText('Synthetic Requester')).toBeTruthy();
  expect(screen.getByRole('link', { name: '+923000000002' }).getAttribute('href')).toBe('tel:+923000000002');
  expect(getAcceptedDestination).toHaveBeenCalledWith('synthetic');
  expect(getRequestContacts).toHaveBeenCalledWith('synthetic');
});

it('shows unavailable directions and retries contact errors without exposing contacts', async () => {
  vi.mocked(getAcceptedDestination).mockResolvedValue([]);
  vi.mocked(getRequestContacts).mockRejectedValueOnce(new Error('Synthetic failure')).mockResolvedValue([]);
  render(<><HospitalDirections requestId="synthetic" /><RequestContacts requestId="synthetic" intro="Shared contact" /></>);
  expect(await screen.findByText(/Directions are unavailable/)).toBeTruthy();
  expect((await screen.findByRole('alert')).textContent).toContain('Synthetic failure');
  fireEvent.click(screen.getByRole('button', { name: 'Retry contacts' }));
  expect(await screen.findByText(/No shared contacts/)).toBeTruthy();
});

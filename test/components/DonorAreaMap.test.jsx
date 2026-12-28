import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { DonorAreaPin } from '../../src/pages/Register/DonorAreaPin';
import { saveMyDonorAreaPin } from '../../src/services/profile';

vi.mock('../../src/components/maps/AreaMap', () => ({
  default: ({ onSelect }) => <button type="button" onClick={() => onSelect({ latitude: '24.86070', longitude: '67.00110' })}>Select landmark</button>,
}));
vi.mock('../../src/services/profile', () => ({
  getMyDonorAreaPin: vi.fn().mockResolvedValue(null),
  saveMyDonorAreaPin: vi.fn().mockResolvedValue(null),
}));
vi.mock('react-hot-toast', () => ({ default: { success: vi.fn(), error: vi.fn() } }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

it('requires public landmark confirmation before saving a map selection', async () => {
  render(<DonorAreaPin userId="synthetic-donor" />);
  fireEvent.click(await screen.findByRole('button', { name: 'Choose area on map' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Select landmark' }));
  fireEvent.click(screen.getByRole('button', { name: 'Save area pin' }));
  expect(screen.getByRole('alert')).toBeTruthy();
  expect(saveMyDonorAreaPin).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('checkbox'));
  fireEvent.click(screen.getByRole('button', { name: 'Save area pin' }));
  await waitFor(() => expect(saveMyDonorAreaPin).toHaveBeenCalledWith(24.8607, 67.0011, true));
});

it('clears confirmation when a map pin changes', async () => {
  render(<DonorAreaPin userId="synthetic-donor" />);
  fireEvent.click(await screen.findByRole('button', { name: 'Choose area on map' }));
  const select = await screen.findByRole('button', { name: 'Select landmark' });
  fireEvent.click(select);
  fireEvent.click(screen.getByRole('checkbox'));
  fireEvent.click(select);
  expect(screen.getByRole('checkbox').checked).toBe(false);
});

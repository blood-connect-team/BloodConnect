import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { DonationConfirmations } from '../../src/pages/RequestDetail/DonationConfirmations';
import { confirmDonation, getMyRequestDonationStatus } from '../../src/services/requests';

vi.mock('../../src/services/requests', () => ({ confirmDonation: vi.fn(), getMyRequestDonationStatus: vi.fn() }));
vi.mock('react-hot-toast', () => ({ default: { success: vi.fn(), error: vi.fn() } }));
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.resetAllMocks(); });

it('requires confirmation and displays the saved outcome', async () => {
  const row = { response_id: 'synthetic', full_name: 'Synthetic Donor', outcome: null };
  vi.mocked(getMyRequestDonationStatus).mockResolvedValueOnce([row]).mockResolvedValueOnce([{ ...row, outcome: 'donated' }]);
  vi.mocked(confirmDonation).mockResolvedValue({});
  const dialog = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
  const changed = vi.fn();
  render(<DonationConfirmations requestId="synthetic-request" unitsNeeded={2} onChanged={changed} />);
  expect(await screen.findByText('Synthetic Donor')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Donated' }));
  expect(confirmDonation).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Donated' }));
  await waitFor(() => expect(confirmDonation).toHaveBeenCalledWith('synthetic', 'donated'));
  expect(dialog).toHaveBeenCalledTimes(2);
  expect(await screen.findByText('Saved outcome: Donated')).toBeTruthy();
  await waitFor(() => expect(screen.getByText('1 confirmed donations / 2 units needed')).toBeTruthy());
  expect(changed).toHaveBeenCalledOnce();
});

it('keeps a failed save visible and permits retrying', async () => {
  vi.mocked(getMyRequestDonationStatus).mockResolvedValue([{ response_id: 'synthetic', full_name: 'Synthetic Donor' }]);
  vi.mocked(confirmDonation).mockRejectedValue(new Error('Save failed'));
  vi.spyOn(window, 'confirm').mockReturnValue(true);
  render(<DonationConfirmations requestId="synthetic-request" unitsNeeded={1} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Did Not Come' }));
  expect((await screen.findByRole('alert')).textContent).toContain('Save failed');
  expect(screen.getByRole('button', { name: 'Did Not Come' })).toBeTruthy();
});

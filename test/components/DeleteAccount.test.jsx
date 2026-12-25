import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { DeleteAccount } from '../../src/pages/Register/DeleteAccount';
import { deleteMyAccount } from '../../src/services/auth';

vi.mock('../../src/services/auth', () => ({ deleteMyAccount: vi.fn() }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

it('requires explicit confirmation and shows a failed deletion without claiming success', async () => {
  vi.mocked(deleteMyAccount).mockRejectedValue(new Error('Could not delete your account.'));
  render(<MemoryRouter><DeleteAccount /></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: 'Delete my account' }));
  fireEvent.click(screen.getByRole('button', { name: 'Permanently delete account' }));
  expect(screen.getByRole('alert').textContent).toContain('Type DELETE');
  expect(deleteMyAccount).not.toHaveBeenCalled();

  fireEvent.change(screen.getByRole('textbox', { name: 'Type DELETE to confirm' }), { target: { value: 'DELETE' } });
  fireEvent.click(screen.getByRole('button', { name: 'Permanently delete account' }));
  expect((await screen.findByRole('alert')).textContent).toContain('Could not delete your account.');
  expect(deleteMyAccount).toHaveBeenCalledOnce();
  expect(screen.queryByText('Your account was deleted.')).toBeNull();
});

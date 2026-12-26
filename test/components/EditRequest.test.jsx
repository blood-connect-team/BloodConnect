import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { EditRequest } from '../../src/pages/RequestDetail/EditRequest';
import { editRequest } from '../../src/services/requests';

vi.mock('../../src/services/requests', () => ({ editRequest: vi.fn() }));
vi.mock('react-hot-toast', () => ({ default: { success: vi.fn(), error: vi.fn() } }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });
const request = { id: 'synthetic-request', units_needed: 2, needed_by: null, notes: '', contact_phone: '+923000000000' };

it('invalid phone gets its own linked error and focus without submitting', () => {
  render(<EditRequest request={request} onSaved={vi.fn()} />);
  const phone = screen.getByLabelText('Contact number');
  fireEvent.change(phone, { target: { value: '123' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
  expect(document.activeElement).toBe(phone);
  expect(phone.getAttribute('aria-invalid')).toBe('true');
  expect(document.getElementById(phone.getAttribute('aria-describedby')).textContent).toMatch(/mobile number/);
  expect(editRequest).not.toHaveBeenCalled();
});

it('focus follows form order for invalid units then an expired deadline', () => {
  render(<EditRequest request={request} onSaved={vi.fn()} />);
  const units = screen.getByLabelText('Units needed');
  const deadline = screen.getByLabelText('Needed by, optional');
  fireEvent.change(units, { target: { value: '0' } });
  fireEvent.change(deadline, { target: { value: '2000-01-01T12:00' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
  expect(document.activeElement).toBe(units);
  expect(screen.getAllByRole('alert')).toHaveLength(2);
  fireEvent.change(units, { target: { value: '2' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
  expect(document.activeElement).toBe(deadline);
  expect(deadline.getAttribute('aria-describedby')).toBe('edit-deadline-error');
  expect(editRequest).not.toHaveBeenCalled();
});

it('valid form invokes the existing service and keeps server failures readable', async () => {
  vi.mocked(editRequest).mockRejectedValueOnce(new Error('Could not save. Try again.'));
  const onSaved = vi.fn();
  render(<EditRequest request={request} onSaved={onSaved} />);
  fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
  expect((await screen.findByRole('alert')).textContent).toBe('Could not save. Try again.');
  expect(onSaved).not.toHaveBeenCalled();
  vi.mocked(editRequest).mockResolvedValueOnce({});
  fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
  await vi.waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
});

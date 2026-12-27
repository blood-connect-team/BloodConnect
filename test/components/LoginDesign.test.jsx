import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthContext } from '../../src/app/providers/auth-context';
import Login from '../../src/pages/Login';
import { passwordLogin } from '../../src/services/auth';

vi.mock('../../src/services/auth', () => ({
  passwordLogin: vi.fn(), requestPasswordReset: vi.fn(), devLoginEnabled: false,
  devCodeLogin: vi.fn(), sendLoginCode: vi.fn(), verifyLoginCode: vi.fn(), setVerifiedPassword: vi.fn(),
}));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

it('toggles password visibility and keeps the existing login validation', () => {
  render(<MemoryRouter><AuthContext.Provider value={{ loading: false, user: null }}><Login /></AuthContext.Provider></MemoryRouter>);
  const password = screen.getByLabelText('Password');
  expect(password.type).toBe('password');
  fireEvent.click(screen.getByRole('button', { name: 'Show password' }));
  expect(password.type).toBe('text');
  fireEvent.click(screen.getByRole('button', { name: 'Hide password' }));
  fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));
  expect(screen.getByRole('alert').textContent).toContain('valid email');
  expect(passwordLogin).not.toHaveBeenCalled();
  expect(screen.getByRole('link', { name: 'Create Account' }).getAttribute('href')).toContain('mode=signup');
});

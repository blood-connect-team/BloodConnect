import { useState } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthContext } from '../../src/app/providers/auth-context';
import Login from '../../src/pages/Login';
import { passwordLogin } from '../../src/services/auth';

vi.mock('../../src/services/auth', () => ({
  passwordLogin: vi.fn(), requestPasswordReset: vi.fn(), devLoginEnabled: false,
  devCodeLogin: vi.fn(), sendLoginCode: vi.fn(), verifyLoginCode: vi.fn(), setVerifiedPassword: vi.fn(),
}));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

it.each([
  [null, 'Home screen'],
  ['/\\example.test', 'Home screen'],
  ['//example.test', 'Home screen'],
  ['/request', 'Requested page'],
  ['/dashboard', 'Home screen'],
  ['/dashboard/', 'Home screen'],
])('authenticated login handles next=%s without getting stuck', async (next, heading) => {
  render(<AuthContext.Provider value={{ user: { id: 'synthetic-donor' }, profile: { full_name: 'Synthetic' },
    profileError: null, loading: false, refreshProfile: vi.fn() }}>
    <MemoryRouter initialEntries={[next === null ? '/login' : `/login?next=${encodeURIComponent(next)}`]}>
      <Routes><Route path="/login" element={<Login />} />
        <Route path="/home" element={<h1>Home screen</h1>} />
        <Route path="/dashboard" element={<h1>Safe dashboard</h1>} />
        <Route path="/request" element={<h1>Requested page</h1>} />
      </Routes>
    </MemoryRouter>
  </AuthContext.Provider>);
  expect(await screen.findByRole('heading', { name: heading })).toBeTruthy();
});

it('retries profile failures without another password and preserves the next route', async () => {
  let attempts = 0;
  function Harness() {
    const [profileError, setProfileError] = useState('Profile service unavailable.');
    const [profile, setProfile] = useState(null);
    const refreshProfile = async () => {
      attempts++;
      if (attempts === 1) setProfileError('Still unavailable. Please retry.');
      else { setProfile({ full_name: 'Synthetic Donor' }); setProfileError(null); }
    };
    return <AuthContext.Provider value={{ user: { id: 'synthetic-donor' }, profile, profileError, loading: false, refreshProfile }}>
      <MemoryRouter initialEntries={['/login?next=%2Frequest']}>
        <Routes><Route path="/login" element={<Login />} /><Route path="/request" element={<h1>Request destination</h1>} /></Routes>
      </MemoryRouter>
    </AuthContext.Provider>;
  }
  render(<Harness />);
  expect(screen.queryByLabelText('Password')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Retry profile' }));
  expect((await screen.findByRole('alert')).textContent).toContain('Still unavailable');
  fireEvent.click(await screen.findByRole('button', { name: 'Retry profile' }));
  expect(await screen.findByRole('heading', { name: 'Request destination' })).toBeTruthy();
  expect(attempts).toBe(2);
  expect(passwordLogin).not.toHaveBeenCalled();
});

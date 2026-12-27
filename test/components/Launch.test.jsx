import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthContext } from '../../src/app/providers/auth-context';
import Launch from '../../src/pages/Launch';

afterEach(() => { cleanup(); vi.useRealTimers(); });

function renderLaunch(session) {
  return render(<AuthContext.Provider value={{ session, loading: false }}>
    <MemoryRouter initialEntries={['/']}>
      <Routes><Route path="/" element={<Launch />} /><Route path="/home" element={<h1>Home screen</h1>} /></Routes>
    </MemoryRouter>
  </AuthContext.Provider>);
}

it('offers login and signup in English and Urdu when signed out', () => {
  const { container } = renderLaunch(null);
  expect(screen.getByRole('img', { name: 'BloodConnect logo' })).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Log In' }).getAttribute('href')).toBe('/login');
  expect(screen.getByRole('link', { name: 'Sign Up' }).getAttribute('href')).toBe('/login?mode=signup');
  fireEvent.click(screen.getByRole('button', { name: 'اردو' }));
  expect(container.querySelector('.launch').getAttribute('dir')).toBe('rtl');
  expect(screen.getByRole('link', { name: 'لاگ اِن' })).toBeTruthy();
  expect(screen.getByRole('heading', { name: 'ایک قطرہ، ایک نئی زندگی' })).toBeTruthy();
});

it('offers welcome actions when the session is expired', () => {
  renderLaunch({ user: { id: 'synthetic-user' }, expires_at: Math.floor(Date.now() / 1000) - 1 });
  expect(screen.getByRole('link', { name: 'Log In' })).toBeTruthy();
  expect(screen.queryByRole('heading', { name: 'Home screen' })).toBeNull();
});

it('shows a returning splash for 3.5 seconds before Home', () => {
  vi.useFakeTimers();
  renderLaunch({ user: { id: 'synthetic-user' }, expires_at: Math.floor(Date.now() / 1000) + 3600 });
  expect(screen.getByRole('status', { name: 'Opening Home' })).toBeTruthy();
  expect(screen.queryByRole('link', { name: 'Log In' })).toBeNull();
  act(() => vi.advanceTimersByTime(3499));
  expect(screen.queryByRole('heading', { name: 'Home screen' })).toBeNull();
  act(() => vi.advanceTimersByTime(1));
  expect(screen.getByRole('heading', { name: 'Home screen' })).toBeTruthy();
});

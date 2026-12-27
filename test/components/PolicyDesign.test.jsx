import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthContext } from '../../src/app/providers/auth-context';
import Policy from '../../src/pages/Policy';

vi.mock('../../src/services/profile', () => ({ setEmailPreference: vi.fn(), setQuietHours: vi.fn() }));
afterEach(cleanup);

it('links signed-out users to login before changing email preferences', () => {
  render(<MemoryRouter initialEntries={['/privacy?section=email']}><AuthContext.Provider value={{ user: null, loading: false }}>
    <Policy type="privacy" />
  </AuthContext.Provider></MemoryRouter>);
  expect(screen.getByRole('heading', { name: 'Email Preferences' })).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Sign In' }).getAttribute('href')).toContain('/login?next=');
  expect(screen.queryByRole('switch')).toBeNull();
});

it('preserves draft policy text and links to terms', () => {
  render(<MemoryRouter><AuthContext.Provider value={{ user: null }}><Policy type="privacy" /></AuthContext.Provider></MemoryRouter>);
  expect(screen.getByText('Draft · Pending review')).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Read Terms' }).getAttribute('href')).toBe('/terms');
});

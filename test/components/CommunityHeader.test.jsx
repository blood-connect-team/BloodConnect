import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthContext } from '../../src/app/providers/auth-context';
import { CommunityHeader } from '../../src/components/navigation/CommunityHeader';
import { MainLayout } from '../../src/app/layouts/MainLayout';

vi.mock('../../src/components/navigation/InboxLink', () => ({ InboxLink: () => <a href="/dashboard/inbox">Inbox</a> }));
afterEach(cleanup);

it.each([
  ['/home', 'Home'],
  ['/dashboard/requests', 'My Activity'],
  ['/profile', 'Profile'],
])('highlights %s consistently', (path, label) => {
  render(<MemoryRouter initialEntries={[path]}><AuthContext.Provider value={{ user: { id: 'synthetic' } }}>
    <CommunityHeader />
  </AuthContext.Provider></MemoryRouter>);
  expect(screen.getByRole('navigation', { name: 'Main navigation' }).querySelector('[aria-current="page"]').textContent).toBe(label);
  expect(screen.getByRole('link', { name: 'Inbox' })).toBeTruthy();
});

it('renders the shared header on authenticated Home without a second navbar', () => {
  render(<MemoryRouter initialEntries={['/home']}><AuthContext.Provider value={{ user: { id: 'synthetic' } }}>
    <Routes><Route element={<MainLayout />}><Route path="/home" element={<p>Home content</p>} /></Route></Routes>
  </AuthContext.Provider></MemoryRouter>);
  const nav = screen.getByRole('navigation', { name: 'Main navigation' });
  expect(nav.querySelector('[aria-current="page"]').textContent).toBe('Home');
  expect(screen.getByRole('link', { name: 'Inbox' })).toBeTruthy();
});

it('uses the same Home navigation for guests with a login action', () => {
  render(<MemoryRouter initialEntries={['/home']}><AuthContext.Provider value={{ user: null }}>
    <Routes><Route element={<MainLayout />}><Route path="/home" element={<p>Home content</p>} /></Route></Routes>
  </AuthContext.Provider></MemoryRouter>);
  const nav = screen.getByRole('navigation', { name: 'Main navigation' });
  expect(nav.querySelector('[aria-current="page"]').textContent).toBe('Home');
  expect(screen.getByRole('link', { name: 'Log in' }).getAttribute('href')).toBe('/login');
});

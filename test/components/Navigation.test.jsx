import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthContext } from '../../src/app/providers/auth-context';
import { Navbar } from '../../src/components/navigation/Navbar';

vi.mock('../../src/components/navigation/InboxLink', () => ({ InboxLink: () => null }));
afterEach(cleanup);

it('uses the consolidated navigation in desktop and mobile menus', () => {
  render(<AuthContext.Provider value={{ user: { id: 'synthetic' }, donor: {} }}><MemoryRouter><Navbar /></MemoryRouter></AuthContext.Provider>);
  fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
  expect(screen.queryByRole('link', { name: 'Dashboard' })).toBeNull();
  expect(screen.getAllByRole('link', { name: 'My Activity' }).every((link) => link.getAttribute('href') === '/dashboard/requests')).toBe(true);
  expect(screen.getAllByRole('link', { name: 'My Profile' }).every((link) => link.getAttribute('href') === '/profile')).toBe(true);
});

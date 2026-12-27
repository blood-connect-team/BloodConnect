import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { RequestTracking } from '../../src/pages/RequestDetail/RequestTracking';
import { getRequestContacts } from '../../src/services/requests';

vi.mock('../../src/services/requests', () => ({ getRequestContacts: vi.fn() }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

const request = {
  id: '00000000-0000-4000-a000-000000000001', blood_group: 'O+', hospital_name: 'Example Hospital',
  cities: { name: 'Karachi' }, units_needed: 2, urgency: 'high', status: 'active', created_at: '2026-12-01T12:00:00Z',
};

function showTracking(active) {
  return render(<MemoryRouter><RequestTracking request={request} active={active} /></MemoryRouter>);
}

it('shows only accepted donor contacts and updates the timeline', async () => {
  vi.mocked(getRequestContacts).mockResolvedValue([
    { party: 'donor', full_name: 'Test Donor', phone: '+923000000000' },
    { party: 'requester', full_name: 'Other Contact', phone: '+923000000001' },
  ]);
  showTracking(true);
  expect(await screen.findByText('Test Donor')).toBeTruthy();
  expect(screen.queryByText('Other Contact')).toBeNull();
  expect(screen.getByText('1 donor acceptance shared')).toBeTruthy();
  expect(screen.getByRole('link', { name: /Call Donor/ }).getAttribute('href')).toBe('tel:+923000000000');
});

it('does not fetch contacts for a closed request', () => {
  showTracking(false);
  expect(screen.getByText(/Donor contacts are unavailable/)).toBeTruthy();
  expect(getRequestContacts).not.toHaveBeenCalled();
});

import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { DetailsContacts, DetailsProgress } from '../../src/pages/RequestDetails/DetailsProgress';
import { getRequestContacts, getMyRequestDonationStatus } from '../../src/services/requests';

vi.mock('../../src/services/requests', () => ({ getRequestContacts: vi.fn(), getMyRequestDonationStatus: vi.fn() }));
vi.mock('../../src/pages/RequestDetail/DonationConfirmations', () => ({ DonationConfirmations: () => null }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

it('shows only shared donor contacts with call and WhatsApp actions', async () => {
  vi.mocked(getRequestContacts).mockResolvedValue([
    { party: 'donor', full_name: 'Synthetic Donor', phone: '+923000000001' },
    { party: 'requester', full_name: 'Synthetic Requester', phone: '+923000000002' },
  ]);
  render(<DetailsContacts requestId="synthetic" />);
  expect(await screen.findByText('Synthetic Donor')).toBeTruthy();
  expect(screen.queryByText('Synthetic Requester')).toBeNull();
  expect(screen.getByRole('link', { name: 'Call Donor' }).getAttribute('href')).toBe('tel:+923000000001');
  expect(screen.getByRole('link', { name: 'WhatsApp' }).getAttribute('href')).toContain('wa.me/923000000001');
});

it('counts confirmed donations separately from acceptances', async () => {
  vi.mocked(getMyRequestDonationStatus).mockResolvedValue([{ outcome: 'donated' }, { outcome: null }]);
  render(<DetailsProgress requestId="synthetic" unitsNeeded={2} />);
  expect(await screen.findByText('1 / 2 Units')).toBeTruthy();
  expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('1');
  expect(screen.getByText('2 Accepted')).toBeTruthy();
});

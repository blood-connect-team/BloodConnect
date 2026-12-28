import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';

let TurnstileChallenge;
beforeEach(async () => {
  vi.stubEnv('VITE_TURNSTILE_SITE_KEY', 'synthetic-key');
  vi.resetModules();
  ({ TurnstileChallenge } = await import('../../src/components/forms/TurnstileChallenge'));
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  document.getElementById('cloudflare-turnstile-script')?.remove();
  delete window.turnstile;
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

it('offers retry when the provider stalls', () => {
  const onTokenChange = vi.fn();
  render(<TurnstileChallenge onTokenChange={onTokenChange} />);
  act(() => vi.advanceTimersByTime(15000));
  expect(screen.getByRole('alert').textContent).toMatch(/could not load/);
  fireEvent.click(screen.getByRole('button', { name: 'Retry verification' }));
  expect(screen.getByRole('status').textContent).toMatch(/Loading/);
  expect(onTokenChange).toHaveBeenCalledWith('');
});

it('recovers from script errors and clears expired tokens', () => {
  const onTokenChange = vi.fn();
  render(<TurnstileChallenge onTokenChange={onTokenChange} />);
  fireEvent.error(document.getElementById('cloudflare-turnstile-script'));
  expect(screen.getByRole('alert')).toBeTruthy();
  let callbacks;
  window.turnstile = {
    render: (container, options) => {
      callbacks = options;
      container.appendChild(document.createElement('iframe'));
      return 'widget';
    },
    remove: vi.fn(),
  };
  fireEvent.click(screen.getByRole('button', { name: 'Retry verification' }));
  act(() => callbacks.callback('synthetic-token'));
  expect(onTokenChange).toHaveBeenLastCalledWith('synthetic-token');
  act(() => callbacks['expired-callback']());
  expect(onTokenChange).toHaveBeenLastCalledWith('');
  expect(screen.getByRole('alert').textContent).toMatch(/expired/);
});

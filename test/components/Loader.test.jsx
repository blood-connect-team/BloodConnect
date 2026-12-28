import { afterEach, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { Loader } from '../../src/components/common/Loader';
import { Button } from '../../src/components/common/Button';

afterEach(cleanup);

it('announces loading while keeping skeleton shapes decorative', () => {
  const { container } = render(<Loader variant="form" label="Loading form" />);
  expect(screen.getByRole('status', { name: 'Loading form' })).toBeTruthy();
  expect(container.querySelector('[aria-hidden="true"].animate-pulse')).toBeTruthy();
});

it('keeps loading buttons disabled and preserves their text', () => {
  render(<Button isLoading>Saving</Button>);
  const button = screen.getByRole('button', { name: 'Saving' });
  expect(button.disabled).toBe(true);
  expect(button.getAttribute('aria-busy')).toBe('true');
});

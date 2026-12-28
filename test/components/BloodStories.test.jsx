import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { BloodStories } from '../../src/pages/Landing/BloodStories';
import { bloodStories } from '../../src/pages/Landing/storyContent';

afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

it('automatically cycles through sourced stories without visible controls', () => {
  vi.useFakeTimers();
  render(<BloodStories />);
  expect(screen.getByRole('heading', { name: bloodStories[0].title })).toBeTruthy();
  expect(screen.getByRole('link', { name: /Read at The Friday Times/ }).getAttribute('href')).toBe(bloodStories[0].url);
  act(() => vi.advanceTimersByTime(8000));
  expect(screen.getByRole('heading', { name: bloodStories[1].title })).toBeTruthy();
  expect(screen.queryByRole('button')).toBeNull();
  expect(screen.queryByText('BloodConnect awareness')).toBeNull();
  act(() => vi.advanceTimersByTime(8000 * (bloodStories.length - 1)));
  expect(screen.getByRole('heading', { name: bloodStories[0].title })).toBeTruthy();
});

it('shows all stories without rotation for reduced-motion preferences', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  render(<BloodStories />);
  for (const story of bloodStories) expect(screen.getByRole('heading', { name: story.title })).toBeTruthy();
  vi.unstubAllGlobals();
});

it('links every story to an identified publisher', () => {
  for (const story of bloodStories) {
    expect(story.publisher).toBeTruthy();
    expect(new URL(story.url).protocol).toBe('https:');
  }
});

it('falls back gracefully when a publisher image cannot load', () => {
  render(<BloodStories />);
  const image = screen.getByRole('img', { name: bloodStories[0].imageAlt });
  fireEvent.error(image);
  expect(screen.queryByRole('img')).toBeNull();
  expect(screen.getByRole('heading', { name: bloodStories[0].title })).toBeTruthy();
});

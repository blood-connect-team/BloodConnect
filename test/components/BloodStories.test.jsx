import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { BloodStories } from '../../src/pages/Landing/BloodStories';
import { bloodStories } from '../../src/pages/Landing/storyContent';

afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

it('cycles through sourced stories and supports pause and manual navigation', () => {
  vi.useFakeTimers();
  render(<BloodStories />);
  expect(screen.getByRole('heading', { name: bloodStories[0].title })).toBeTruthy();
  expect(screen.getByRole('link', { name: /Read at Royal Free London/ }).getAttribute('href')).toBe(bloodStories[0].url);
  act(() => vi.advanceTimersByTime(8000));
  expect(screen.getByRole('heading', { name: bloodStories[1].title })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Pause slideshow' }));
  act(() => vi.advanceTimersByTime(16000));
  expect(screen.getByRole('heading', { name: bloodStories[1].title })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Previous story' }));
  fireEvent.click(screen.getByRole('button', { name: 'Previous story' }));
  expect(screen.getByRole('heading', { name: bloodStories.at(-1).title })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Play slideshow' }));
  act(() => vi.advanceTimersByTime(8000));
  expect(screen.getByRole('heading', { name: bloodStories[0].title })).toBeTruthy();
});

it('starts paused for reduced-motion preferences', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  render(<BloodStories />);
  expect(screen.getByRole('button', { name: 'Play slideshow' })).toBeTruthy();
  vi.unstubAllGlobals();
});

it('links every story to an identified publisher', () => {
  for (const story of bloodStories) {
    expect(story.publisher).toBeTruthy();
    expect(new URL(story.url).protocol).toBe('https:');
  }
});

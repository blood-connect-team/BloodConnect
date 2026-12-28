import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { PlaceSearch } from '../../src/components/places/PlaceSearch';
import { AreaMapPicker } from '../../src/components/maps/AreaMapPicker';

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
});
afterEach(() => {
  cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals();
  delete HTMLDialogElement.prototype.showModal;
  delete HTMLDialogElement.prototype.close;
});

it('searches aliases and selects a place with the keyboard', () => {
  const select = vi.fn();
  render(<PlaceSearch id="search" value="civil" onChange={vi.fn()} onSelect={select}
    places={[{ id: 'one', name: 'Hospital One', en: 'Civil Hospital' }, { id: 'two', name: 'Hospital Two' }]} />);
  const input = screen.getByRole('combobox');
  fireEvent.focus(input);
  expect(screen.getByRole('option').textContent).toContain('Hospital One');
  fireEvent.keyDown(input, { key: 'ArrowDown' });
  fireEvent.keyDown(input, { key: 'Enter' });
  expect(select).toHaveBeenCalledWith(expect.objectContaining({ id: 'one' }));
});

it('matches Urdu spelling variants and diacritics', () => {
  render(<PlaceSearch id="search" value="گلزَار ہجري" onChange={vi.fn()} onSelect={vi.fn()}
    places={[{ id: 'one', name: 'گلزار ہجری' }]} />);
  fireEvent.focus(screen.getByRole('combobox'));
  expect(screen.getByRole('option').textContent).toBe('گلزار ہجری');
});

it('only requests location on demand and returns rounded coordinates for consent', () => {
  const locate = vi.fn((success) => success({ coords: { latitude: 24.861234, longitude: 67.001234 } }));
  vi.stubGlobal('navigator', { ...navigator, geolocation: { getCurrentPosition: locate } });
  const select = vi.fn();
  render(<AreaMapPicker onSelect={select} />);
  expect(locate).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Use my current location' }));
  expect(locate).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Agree and continue' }));
  expect(select).toHaveBeenCalledWith({ latitude: '24.86', longitude: '67.00', source: 'current' });
});

it('explains denied permission and keeps area search available', () => {
  vi.stubGlobal('navigator', { ...navigator, geolocation: { getCurrentPosition: (_, fail) => fail({ code: 1 }) } });
  render(<AreaMapPicker onSelect={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: 'Use my current location' }));
  fireEvent.click(screen.getByRole('button', { name: 'Agree and continue' }));
  expect(screen.getByRole('status').textContent).toContain('browser settings');
  expect(screen.getByRole('combobox')).toBeTruthy();
});

it('can cancel the location prompt without accessing location', () => {
  const locate = vi.fn();
  vi.stubGlobal('navigator', { ...navigator, geolocation: { getCurrentPosition: locate } });
  render(<AreaMapPicker onSelect={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: 'Use my current location' }));
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(locate).not.toHaveBeenCalled();
});

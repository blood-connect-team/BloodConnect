import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { PlaceSearch } from '../../src/components/places/PlaceSearch';
import { AreaMapPicker } from '../../src/components/maps/AreaMapPicker';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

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

it('only requests location on demand and returns rounded coordinates for consent', () => {
  const locate = vi.fn((success) => success({ coords: { latitude: 24.861234, longitude: 67.001234 } }));
  vi.stubGlobal('navigator', { ...navigator, geolocation: { getCurrentPosition: locate } });
  const select = vi.fn();
  render(<AreaMapPicker onSelect={select} />);
  expect(locate).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Use my current location' }));
  expect(select).toHaveBeenCalledWith({ latitude: '24.86', longitude: '67.00', source: 'current' });
  vi.unstubAllGlobals();
});

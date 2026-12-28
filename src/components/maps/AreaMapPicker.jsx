import { lazy, Suspense, useState } from 'react';
import { PlaceSearch } from '../places/PlaceSearch';
import areas from '../../data/karachiAreas.json';

const AreaMap = lazy(() => import('./AreaMap'));

export function AreaMapPicker({ latitude, longitude, onSelect }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [selectedName, setSelectedName] = useState('');
  const [position, setPosition] = useState(null);
  const [locationStatus, setLocationStatus] = useState('');
  const selectArea = (area) => {
    setQuery(area.name);
    setSelectedName(area.name);
    onSelect({ latitude: String(area.lat), longitude: String(area.lng), source: 'area' });
  };
  const locate = () => {
    if (!navigator.geolocation) { setLocationStatus('Location is unavailable. Search for an area instead.'); return; }
    setLocationStatus('Requesting location permission…');
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      if (coords.latitude < 24.70 || coords.latitude > 25.35 || coords.longitude < 66.75 || coords.longitude > 67.55) {
        setLocationStatus('Your location is outside the Karachi search area. Search for an area instead.');
        return;
      }
      setPosition({ lat: coords.latitude, lng: coords.longitude });
      setQuery('');
      setSelectedName('current');
      onSelect({ latitude: coords.latitude.toFixed(2), longitude: coords.longitude.toFixed(2), source: 'current' });
      setLocationStatus('Approximate current location selected. Confirm before saving.');
    }, () => setLocationStatus('Location could not be accessed. Search for an area instead.'),
    { enableHighAccuracy: false, timeout: 12000, maximumAge: 60000 });
  };
  return <div className="space-y-2">
    <label htmlFor="area-place-search" className="block text-sm font-bold">Search Karachi areas</label>
    <PlaceSearch id="area-place-search" value={query} onChange={(value) => {
      setQuery(value);
      if (selectedName) { setSelectedName(''); onSelect(null); }
    }} onSelect={selectArea} places={areas}
      placeholder="Search area or neighbourhood" className="w-full rounded-lg border border-gray-300 p-2 text-sm" />
    <div className="flex flex-wrap gap-2">
      <button type="button" onClick={locate} className="rounded-lg border border-red-200 px-4 py-2 text-sm font-bold text-red-800">Use my current location</button>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}
        className="rounded-lg border border-red-200 px-4 py-2 text-sm font-bold text-red-800">
        {open ? 'Close map' : 'Choose area on map'}
      </button>
    </div>
    {locationStatus && <p role="status" className="text-sm text-gray-600">{locationStatus}</p>}
    {open && <>
      <p className="text-sm text-gray-600">Map tiles are provided by OpenStreetMap. Choose an approximate area. Opening the map shares the viewed area with OpenStreetMap.</p>
      <Suspense fallback={<p role="status">Loading map…</p>}>
        <AreaMap latitude={latitude} longitude={longitude} currentPosition={position} onSelect={(pin) => {
          setQuery(''); setSelectedName(''); onSelect({ ...pin, source: 'map' });
        }} />
      </Suspense>
    </>}
    <p className="text-xs text-gray-600">Search uses a local <a className="underline" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a> snapshot. Your saved donor coordinates are rounded privately.</p>
  </div>;
}

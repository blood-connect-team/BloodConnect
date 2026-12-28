import { lazy, Suspense, useRef, useState } from 'react';
import { PlaceSearch } from '../places/PlaceSearch';
import areas from '../../data/karachiAreas.json';

const AreaMap = lazy(() => import('./AreaMap'));

function locationErrorMessage(error) {
  if (error?.code === 1) return 'Location permission was denied. Allow location in your browser settings and try again, or search for your area.';
  if (error?.code === 2) return 'Your device could not determine its location. Check device location services and try again, or search for your area.';
  if (error?.code === 3) return 'Location took too long. Try again or search for your area.';
  return 'Location is unavailable right now. Try again or search for your area.';
}

export function AreaMapPicker({ latitude, longitude, onSelect }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [selectedName, setSelectedName] = useState('');
  const [position, setPosition] = useState(null);
  const [locationStatus, setLocationStatus] = useState('');
  const [locating, setLocating] = useState(false);
  const [consentOpen, setConsentOpen] = useState(false);
  const locationAttempt = useRef(0);
  const consentDialog = useRef(null);
  const selectArea = (area) => {
    locationAttempt.current += 1;
    setLocating(false);
    setLocationStatus('');
    setQuery(area.name);
    setSelectedName(area.name);
    onSelect({ latitude: String(area.lat), longitude: String(area.lng), source: 'area' });
  };
  const locate = () => {
    if (window.isSecureContext === false) {
      setLocationStatus('Current location requires a secure connection. Search for your area instead.');
      return;
    }
    if (!navigator.geolocation) { setLocationStatus('Location is unavailable. Search for an area instead.'); return; }
    const attempt = ++locationAttempt.current;
    setLocating(true);
    setLocationStatus('Requesting location permission…');
    const fail = (error) => {
      if (attempt !== locationAttempt.current) return;
      setLocating(false);
      setLocationStatus(locationErrorMessage(error));
    };
    try { navigator.geolocation.getCurrentPosition(({ coords }) => {
      if (attempt !== locationAttempt.current) return;
      setLocating(false);
      if (coords.latitude < 24.70 || coords.latitude > 25.35 || coords.longitude < 66.75 || coords.longitude > 67.55) {
        setLocationStatus('Your location is outside the Karachi search area. Search for an area instead.');
        return;
      }
      setPosition({ lat: coords.latitude, lng: coords.longitude });
      setQuery('');
      setSelectedName('current');
      onSelect({ latitude: coords.latitude.toFixed(2), longitude: coords.longitude.toFixed(2), source: 'current' });
      setLocationStatus('Approximate current location selected. Confirm before saving.');
    }, fail, { enableHighAccuracy: false, timeout: 15000, maximumAge: 60000 }); }
    catch (error) { fail(error); }
  };
  return <div className="area-map-picker min-w-0 space-y-2">
    <label htmlFor="area-place-search" className="block text-sm font-bold">Search Karachi areas</label>
    <PlaceSearch id="area-place-search" value={query} onChange={(value) => {
      setQuery(value);
      locationAttempt.current += 1;
      setLocating(false);
      setLocationStatus('');
      if (selectedName) { setSelectedName(''); onSelect(null); }
    }} onSelect={selectArea} places={areas}
      placeholder="Search area or neighbourhood" className="w-full rounded-lg border border-gray-300 p-2 text-sm" />
    <div className="flex flex-wrap gap-2">
      <button type="button" disabled={locating} onClick={() => setConsentOpen(true)} className="max-w-full rounded-lg border border-red-200 px-4 py-2 text-sm font-bold text-red-800 disabled:opacity-60">{locating ? 'Locating…' : 'Use my current location'}</button>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}
        className="rounded-lg border border-red-200 px-4 py-2 text-sm font-bold text-red-800">
        {open ? 'Close map' : 'Choose area on map'}
      </button>
    </div>
    {consentOpen && <dialog ref={(element) => { consentDialog.current = element; if (element && !element.open) element.showModal(); }} onCancel={() => setConsentOpen(false)} aria-labelledby="location-consent-title"
      className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-gray-200 bg-white p-5 text-gray-900 shadow-xl backdrop:bg-black/40">
      <h2 id="location-consent-title" className="text-lg font-bold">Allow location access?</h2>
      <p className="mt-2 text-sm text-gray-600">We will use your device location to select an approximate area. Only the rounded location is saved privately after you confirm.</p>
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <button type="button" onClick={() => setConsentOpen(false)} className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-bold">Cancel</button>
        <button type="button" onClick={() => { setConsentOpen(false); locate(); }} className="rounded-lg bg-red-700 px-4 py-2 text-sm font-bold text-white">Agree and continue</button>
      </div>
    </dialog>}
    {locationStatus && <p role="status" className="text-sm text-gray-600">{locationStatus}</p>}
    {open && <>
      <p className="text-sm text-gray-600">Choose an approximate area. Opening the map shares the area shown with the map provider.</p>
      <Suspense fallback={<p role="status">Loading map…</p>}>
        <AreaMap latitude={latitude} longitude={longitude} currentPosition={position} onSelect={(pin) => {
          locationAttempt.current += 1; setLocating(false); setLocationStatus('');
          setQuery(''); setSelectedName(''); onSelect({ ...pin, source: 'map' });
        }} />
      </Suspense>
    </>}
    <p className="text-xs text-gray-600">Your saved donor location is approximate and private. <a className="underline" title="© OpenStreetMap contributors" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">Map data credits</a></p>
  </div>;
}

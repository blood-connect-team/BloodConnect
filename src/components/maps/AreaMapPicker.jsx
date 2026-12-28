import { lazy, Suspense, useState } from 'react';

const AreaMap = lazy(() => import('./AreaMap'));

export function AreaMapPicker({ latitude, longitude, onSelect }) {
  const [open, setOpen] = useState(false);
  return <div className="space-y-2">
    <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}
      className="rounded-lg border border-red-200 px-4 py-2 text-sm font-bold text-red-800">
      {open ? 'Close map' : 'Choose area on map'}
    </button>
    {open && <>
      <p className="text-sm text-gray-600">Map tiles are provided by OpenStreetMap. Choose a public landmark, away from your home. Do not share your live location.</p>
      <Suspense fallback={<p role="status">Loading map…</p>}>
        <AreaMap latitude={latitude} longitude={longitude} onSelect={onSelect} />
      </Suspense>
    </>}
  </div>;
}

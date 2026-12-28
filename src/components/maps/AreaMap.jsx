import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import './areaMap.css';

const KARACHI = [24.8607, 67.0011];
const pinIcon = L.divIcon({ className: 'area-map-pin', html: '<span></span>', iconSize: [24, 24], iconAnchor: [12, 12] });

function point(latitude, longitude) {
  if (latitude === '' || longitude === '' || latitude == null || longitude == null) return null;
  const lat = Number(latitude);
  const lng = Number(longitude);
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? [lat, lng] : null;
}

export default function AreaMap({ latitude, longitude, currentPosition, onSelect }) {
  const container = useRef(null);
  const map = useRef(null);
  const marker = useRef(null);
  const currentMarker = useRef(null);
  const select = useRef(onSelect);
  const initial = useRef(point(latitude, longitude));
  const [tileError, setTileError] = useState(false);

  useEffect(() => { select.current = onSelect; }, [onSelect]);
  useEffect(() => {
    const instance = L.map(container.current, { keyboard: true, scrollWheelZoom: false })
      .setView(initial.current || KARACHI, initial.current ? 15 : 12);
    map.current = instance;
    const choose = (location) => select.current({ latitude: location.lat.toFixed(5), longitude: location.lng.toFixed(5) });
    const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a>',
      maxZoom: 19,
    }).addTo(instance);
    tiles.on('tileerror', () => setTileError(true));
    tiles.on('tileload', () => setTileError(false));
    instance.on('click', (event) => choose(event.latlng));
    const resize = new ResizeObserver(() => instance.invalidateSize());
    resize.observe(container.current);
    return () => {
      resize.disconnect();
      instance.remove();
      map.current = null;
      marker.current = null;
    };
  }, []);

  useEffect(() => {
    const instance = map.current;
    const location = point(latitude, longitude);
    if (!instance) return;
    if (!location) {
      marker.current?.remove();
      marker.current = null;
    } else if (marker.current) {
      marker.current.setLatLng(location);
      if (!instance.getBounds().contains(location)) instance.panTo(location);
    } else {
      marker.current = L.marker(location, { icon: pinIcon, draggable: true, keyboard: false })
        .on('dragend', (event) => {
          const position = event.target.getLatLng();
          select.current({ latitude: position.lat.toFixed(5), longitude: position.lng.toFixed(5) });
        }).addTo(instance);
      if (!instance.getBounds().contains(location)) instance.panTo(location);
    }
  }, [latitude, longitude]);

  useEffect(() => {
    const instance = map.current;
    if (!instance || !currentPosition) return;
    const location = [currentPosition.lat, currentPosition.lng];
    currentMarker.current?.remove();
    currentMarker.current = L.circleMarker(location, { radius: 7, color: '#fff', fillColor: '#2563eb', fillOpacity: 1 }).addTo(instance);
    instance.setView(location, 14);
    return () => { currentMarker.current?.remove(); currentMarker.current = null; };
  }, [currentPosition]);

  const selectCenter = () => {
    const center = map.current?.getCenter();
    if (center) onSelect({ latitude: center.lat.toFixed(5), longitude: center.lng.toFixed(5) });
  };
  return <div className="space-y-2">
    <div ref={container} className="area-map" role="region" aria-label="Area map. Use arrow keys to pan, then select the map center." />
    <p className="text-sm text-gray-600">Tap a public landmark or drag the pin. With a keyboard, pan the map and choose its center.</p>
    {tileError && <p role="status" className="text-sm text-amber-800">Some map tiles could not load. Check your connection or enter coordinates manually.</p>}
    <button type="button" onClick={selectCenter} className="rounded-lg border border-red-200 px-4 py-2 text-sm font-bold text-red-800">Select map center</button>
  </div>;
}

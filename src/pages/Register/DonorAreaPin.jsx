import { useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { useAsyncResource } from '../../app/hooks/useAsyncResource';
import { getMyDonorAreaPin, saveMyDonorAreaPin } from '../../services/profile';
import { hospitalMapLink } from '../../utils/requestForm';
import { AreaMapPicker } from '../../components/maps/AreaMapPicker';

function PinForm({ pin, onSaved }) {
  const [latitude, setLatitude] = useState(pin ? String(pin.latitude) : '');
  const [longitude, setLongitude] = useState(pin ? String(pin.longitude) : '');
  const [confirmed, setConfirmed] = useState(false);
  const [source, setSource] = useState('area');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const latitudeInput = useRef(null);
  const longitudeInput = useRef(null);
  const confirmationInput = useRef(null);
  const map = hospitalMapLink(latitude, longitude);

  const save = async (event) => {
    event.preventDefault();
    if (!map || !confirmed) {
      setError('Choose a valid area and confirm your selection.');
      if (!hospitalMapLink(latitude, '0')) latitudeInput.current?.focus();
      else if (!hospitalMapLink('0', longitude)) longitudeInput.current?.focus();
      else confirmationInput.current?.focus();
      return;
    }
    setBusy(true);
    try {
      await saveMyDonorAreaPin(Number(latitude), Number(longitude), true);
      toast.success('Approximate area saved.');
      onSaved();
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await saveMyDonorAreaPin(null, null, false);
      toast.success('Area pin removed.');
      onSaved();
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  };

  const change = (setter, value) => { setter(value); setConfirmed(false); setError(''); };
  return (
    <form onSubmit={save} noValidate className="space-y-3">
      <AreaMapPicker latitude={latitude} longitude={longitude} onSelect={(position) => {
        setLatitude(position?.latitude ?? ''); setLongitude(position?.longitude ?? '');
        setSource(position?.source ?? 'area'); setConfirmed(position?.source === 'current'); setError('');
      }} />
      {map && <p className="text-sm text-gray-600">Area pin selected. Confirm the public landmark before saving.</p>}
      <details><summary className="cursor-pointer text-sm font-bold">Enter coordinates manually</summary>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-bold" htmlFor="area-lat">Latitude
          <input ref={latitudeInput} id="area-lat" inputMode="decimal" value={latitude} onChange={(e) => { setSource('area'); change(setLatitude, e.target.value); }} className="mt-1 block w-full rounded-lg border border-gray-300 p-2 font-normal" />
        </label>
        <label className="text-sm font-bold" htmlFor="area-lng">Longitude
          <input ref={longitudeInput} id="area-lng" inputMode="decimal" value={longitude} onChange={(e) => { setSource('area'); change(setLongitude, e.target.value); }} className="mt-1 block w-full rounded-lg border border-gray-300 p-2 font-normal" />
        </label>
      </div>
      </details>
      {source !== 'current' && <label className="flex items-start gap-2 text-sm" htmlFor="area-confirm">
        <input ref={confirmationInput} id="area-confirm" type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
        {source === 'current' ? 'I consent to saving my rounded current location privately for matching.' : 'I confirm this is a public landmark in my selected city, away from my home.'}
      </label>}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="flex flex-wrap gap-3">
        <button disabled={busy} className="rounded-lg bg-red-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">Save area pin</button>
        {pin && <button type="button" disabled={busy} onClick={remove} className="rounded-lg border px-4 py-2 text-sm font-bold">Remove pin</button>}
      </div>
    </form>
  );
}

export function DonorAreaPin({ userId }) {
  const { status, data, error, refresh } = useAsyncResource(userId, getMyDonorAreaPin);
  return (
    <section id="donor-area-pin" className="mt-5 space-y-3 rounded-2xl border border-gray-100 bg-white p-6">
      <h2 className="text-xl font-bold">Approximate donor area</h2>
      <p className="text-sm text-gray-600">Optional approximate donor area. Search for an area, choose a public landmark, or explicitly consent to your rounded current location. The app stores rounded coordinates privately.</p>
      {status === 'loading' && <p role="status">Loading area pin…</p>}
      {status === 'error' && <p role="alert">{error} <button type="button" onClick={refresh} className="font-bold underline">Retry</button></p>}
      {status === 'success' && <PinForm pin={data} onSaved={refresh} />}
    </section>
  );
}

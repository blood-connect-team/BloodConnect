import { isSupportedCity } from '../../utils/cities';

/** Shared states for the donor/request city selectors. The database supplies all options. */
export function CitySelect({ id, value, onChange, cities, loading, loadError, onRetry, ...props }) {
  const supported = isSupportedCity(value, cities);

  return (
    <>
      <select {...props} id={id} value={supported ? value : ''} onChange={onChange} disabled={loading || Boolean(loadError) || !cities.length}>
        <option value="" disabled>{loading ? 'Loading cities…' : loadError ? 'Cities unavailable' : cities.length ? 'Select city' : 'No supported cities available'}</option>
        {cities.map((city) => <option key={city.id} value={city.id}>{city.name}</option>)}
      </select>
      <p className="mt-2 text-xs text-gray-600">Currently supporting Karachi only.</p>
      {loadError && <p role="alert" className="mt-2 text-xs text-red-700">{loadError} <button type="button" onClick={onRetry} className="font-bold underline">Retry cities</button></p>}
      {!loading && !loadError && value && !supported && <p role="status" className="mt-2 text-xs text-amber-800">Your previous city is not supported. Choose Karachi only if it is your actual city.</p>}
    </>
  );
}

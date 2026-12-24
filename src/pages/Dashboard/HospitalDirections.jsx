import { useCallback } from 'react';
import { useAsyncResource } from '../../app/hooks/useAsyncResource';
import { getAcceptedDestination } from '../../services/requests';
import { hospitalMapLink } from '../../utils/requestForm';

export function HospitalDirections({ requestId }) {
  const load = useCallback(() => getAcceptedDestination(requestId), [requestId]);
  const { data, error, refresh } = useAsyncResource(requestId, load, 10000);
  if (error) return <p role="alert" className="mt-3 text-sm text-red-700">Directions could not be loaded. <button type="button" onClick={refresh} className="underline">Retry</button></p>;
  if (data === null) return <p role="status" className="mt-3 text-sm text-gray-600">Loading directions…</p>;
  const destination = data[0];
  const link = destination && hospitalMapLink(destination.hospital_latitude, destination.hospital_longitude);
  if (!link) return <p className="mt-3 text-sm text-gray-600">Directions are unavailable. Check the hospital details with the requester while contact access is active.</p>;
  return <div className="mt-3 text-sm"><p className="text-gray-700">{destination.hospital_name}</p>
    <a href={link} target="_blank" rel="noopener noreferrer" className="font-bold text-red-700 underline">Open directions</a>
    <p className="text-xs text-gray-500">If Maps does not open, copy the link into your browser.</p></div>;
}

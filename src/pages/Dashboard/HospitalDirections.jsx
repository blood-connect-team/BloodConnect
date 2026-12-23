import { MapPin } from 'lucide-react';
import { hospitalDirectionsLink, hospitalMapLink } from '../../utils/requestForm';

export function HospitalDirections({ request }) {
  const hasPin = Boolean(request.hospital_pin_confirmed
    && hospitalMapLink(request.hospital_latitude, request.hospital_longitude));
  const link = hospitalDirectionsLink({
    confirmed: hasPin,
    latitude: request.hospital_latitude,
    longitude: request.hospital_longitude,
    hospital: request.hospital_name,
    address: request.hospital_address,
    city: request.city,
  });

  return (
    <div className="mt-3 space-y-2 rounded-xl bg-blue-50 p-3 text-sm text-blue-950">
      <p className="font-bold">Hospital directions</p>
      <p>{request.hospital_name} · {request.city}</p>
      {request.hospital_address && <p>{request.hospital_address}</p>}
      {!hasPin && <p>No confirmed map pin is available. Check the hospital location with the requester before travelling.</p>}
      {link ? (
        <a href={link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-bold text-blue-800 underline">
          <MapPin size={15} aria-hidden="true" /> Open directions in Google Maps
        </a>
      ) : <p>Ask the requester for the hospital address.</p>}
      <p className="text-xs">Check the destination in Maps before starting navigation.</p>
    </div>
  );
}

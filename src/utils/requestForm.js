import { BLOOD_GROUPS, URGENCY_LEVELS } from '../services/request-options.js';
import { normalizePhone } from './phone.js';
import { isSupportedCity } from './cities.js';

export function validateRequest(form, cities, now = Date.now()) {
  const errors = {};
  const hospital = form.hospital.trim();
  if (hospital.length < 2 || hospital.length > 120) errors.hospital = 'Enter a hospital name between 2 and 120 characters.';
  if (form.patientReference.length > 60) errors.patientReference = 'Keep this under 60 characters.';
  if (!BLOOD_GROUPS.includes(form.bloodGroup)) errors.bloodGroup = 'Choose the blood group needed.';
  if (!isSupportedCity(form.cityId, cities)) errors.cityId = 'Choose a supported city.';
  if (!URGENCY_LEVELS.some((level) => level.id === form.urgency)) errors.urgency = 'Choose Critical, High or Normal.';
  if (form.address.trim().length > 250) errors.address = 'Keep the hospital address under 250 characters.';
  if (form.neededBy && (!Number.isFinite(Date.parse(form.neededBy)) || Date.parse(form.neededBy) <= now)) errors.neededBy = 'Choose a future date and time.';
  const hasPin = Boolean(form.latitude.trim() || form.longitude.trim());
  if (hasPin) {
    const latitude = Number(form.latitude);
    const longitude = Number(form.longitude);
    if (!form.latitude.trim() || !Number.isFinite(latitude) || latitude < -90 || latitude > 90) errors.latitude = 'Enter a latitude between -90 and 90.';
    if (!form.longitude.trim() || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) errors.longitude = 'Enter a longitude between -180 and 180.';
    if (!form.pinConfirmed) errors.pinConfirmed = 'Check the hospital pin and confirm it before saving.';
  } else if (form.pinConfirmed) errors.pinConfirmed = 'Add the hospital coordinates before confirming.';
  const units = Number(form.units);
  if (!Number.isInteger(units) || units < 1 || units > 10) errors.units = 'Units must be between 1 and 10.';
  const phone = normalizePhone(form.contactPhone);
  if ('error' in phone) errors.contactPhone = phone.error;
  if (form.notes.length > 500) errors.notes = 'Notes must be 500 characters or less.';
  return errors;
}

export function hospitalMapLink(latitude, longitude) {
  if (latitude == null || longitude == null || String(latitude).trim() === '' || String(longitude).trim() === '') return null;
  const lat = Number(latitude);
  const lng = Number(longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${lat},${lng}`)}`;
}

export function hospitalDirectionsLink({ confirmed, latitude, longitude, address, hospital, city }) {
  if (confirmed && hospitalMapLink(latitude, longitude)) {
    return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${Number(latitude)},${Number(longitude)}`)}`;
  }
  const destination = [hospital, address, city].map((part) => part?.trim()).filter(Boolean);
  if (!hospital?.trim() || !city?.trim()) return null;
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination.join(', '))}`;
}

export function isRequestId(value) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(value));
}

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { AlertCircle, Building2, CheckCircle2, Droplet, FileText, MapPin, Phone, Siren, User } from 'lucide-react';
import { useAuth } from '../../app/providers/auth-context';
import { normalizePhone } from '../../utils/phone';
import { hospitalMapLink, validateRequest } from '../../utils/requestForm';
import { CitySelect } from '../../components/forms/CitySelect';
import { BLOOD_GROUPS, URGENCY_LEVELS, countMatchingDonors, createRequest, listCities } from '../../services/requests';

const newKey = () => crypto.randomUUID();

function Field({ id, label, icon: Icon, error, hint, children }) {
  return (
    <div className="min-w-0 space-y-1.5">
      <label htmlFor={id} className="text-sm font-bold text-gray-700">{label}</label>
      <div className="relative">
        {Icon && <Icon size={18} className="absolute left-3.5 top-3.5 text-gray-400 pointer-events-none" aria-hidden="true" />}
        {children}
      </div>
      {hint && !error && <p className="text-xs text-gray-500">{hint}</p>}
      {error && <p id={`${id}-error`} className="text-xs text-red-600 font-medium flex items-center gap-1"><AlertCircle size={12} aria-hidden="true" /> {error}</p>}
    </div>
  );
}

export default function EmergencyRequest() {
  const { user, profile, donor } = useAuth();
  const blank = () => ({
    hospital: '',
    patientReference: '',
    bloodGroup: '',
    urgency: '',
    cityId: donor?.city_id ? String(donor.city_id) : '',
    units: '1',
    contactPhone: profile?.phone ?? '',
    notes: '',
    address: '',
    neededBy: '',
    latitude: '',
    longitude: '',
    pinConfirmed: false,
  });

  const [cities, setCities] = useState([]);
  const [citiesError, setCitiesError] = useState(null);
  const [citiesLoading, setCitiesLoading] = useState(true);
  const [f, setF] = useState(blank);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  // One key per form: a double submit or a retry cannot create a second request.
  const [idempotencyKey, setIdempotencyKey] = useState(newKey);
  const [result, setResult] = useState(null);

  useEffect(() => {
    listCities().then(setCities).catch((error) => setCitiesError(error.message)).finally(() => setCitiesLoading(false));
  }, []);

  const retryCities = () => {
    setCitiesLoading(true);
    setCitiesError(null);
    listCities().then(setCities).catch((error) => setCitiesError(error.message)).finally(() => setCitiesLoading(false));
  };

  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));

  const submit = async (e) => {
    e.preventDefault();
    const errs = validateRequest(f, cities);
    setErrors(errs);
    if (Object.keys(errs).length) {
      document.getElementById(`req-${Object.keys(errs)[0]}`)?.focus();
      return;
    }
    setSubmitting(true);
    try {
      const contactPhone = normalizePhone(f.contactPhone).e164;
      const created = await createRequest(user.id, { ...f, contactPhone }, idempotencyKey);
      let matches = null;
      try {
        matches = await countMatchingDonors(created.id);
      } catch {
        // The request exists; the count is only informative.
      }
      setResult({ id: created.id, expiresAt: created.expires_at, matches, bloodGroup: f.bloodGroup, city: cities.find((c) => String(c.id) === f.cityId)?.name });
      toast.success('Request created.');
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSubmitting(false);
    }
  };

  const startOver = () => {
    setF(blank());
    setErrors({});
    setIdempotencyKey(newKey());
    setResult(null);
  };

  if (result) {
    return (
      <div className="min-h-[calc(100vh-4rem)] bg-[#FFFBFB] px-4 py-10">
        <div className="mx-auto max-w-xl bg-white rounded-3xl border border-gray-100 shadow-sm p-8 text-center space-y-4">
          <CheckCircle2 size={48} className="mx-auto text-green-600" aria-hidden="true" />
          <h1 className="text-2xl font-extrabold text-gray-900">Your request is live</h1>
          <p className="text-gray-600">
            {result.matches === null
              ? 'Matching donors can now see it.'
              : result.matches === 0
                ? `No available ${result.bloodGroup} donors are registered in ${result.city} yet. Your request stays open until ${new Date(result.expiresAt).toLocaleString()}.`
                : `${result.matches} available ${result.bloodGroup} donor${result.matches > 1 ? 's' : ''} in ${result.city} can see your request.`}
          </p>
          <p className="text-sm text-gray-500">When a donor accepts, their name and phone appear on your dashboard. We never show you a list of donors.</p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Link to={`/dashboard/requests/${result.id}`} className="rounded-xl bg-red-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-red-700">View your request</Link>
            <Link to="/dashboard/requests" className="rounded-xl border border-gray-200 px-4 py-2.5 text-sm font-bold text-gray-700">My requests</Link>
            <button type="button" onClick={startOver} className="rounded-xl border border-gray-200 px-4 py-2.5 text-sm font-bold text-gray-700">New request</button>
          </div>
        </div>
      </div>
    );
  }

  const box = (err) => `min-w-0 w-full h-12 pl-11 pr-4 rounded-xl border ${err ? 'border-red-300 bg-red-50' : 'border-gray-200'} focus:outline-none focus:ring-2 focus:ring-red-100 focus:border-red-500 text-sm text-gray-800 bg-white`;
  const aria = (k) => ({ 'aria-invalid': Boolean(errors[k]), 'aria-describedby': errors[k] ? `req-${k}-error` : undefined });

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-[#FFFBFB] px-4 py-10">
      <div className="mx-auto min-w-0 max-w-2xl [overflow-wrap:anywhere]">
        <div className="text-center mb-8">
          <Siren size={40} className="mx-auto text-red-600" aria-hidden="true" />
          <h1 className="mt-3 text-3xl font-extrabold text-gray-900">Request blood</h1>
          <p className="mt-2 text-sm text-gray-600">Only matching, available donors in the selected city see this request. Your phone is shared only with donors who accept.</p>
        </div>

        <form onSubmit={submit} noValidate className="bg-white rounded-3xl border border-gray-100 shadow-sm p-6 sm:p-8 space-y-5">
          <Field id="req-hospital" label="Hospital" icon={Building2} error={errors.hospital}>
            <input id="req-hospital" value={f.hospital} onChange={(e) => set('hospital', e.target.value)} placeholder="e.g. Jinnah Hospital" className={box(errors.hospital)} {...aria('hospital')} />
          </Field>

          <Field id="req-patientReference" label="Private reference (optional)" icon={User} error={errors.patientReference} hint="Only you can see this label, such as Family request 1. Do not enter patient names or medical details.">
            <input id="req-patientReference" value={f.patientReference} onChange={(e) => set('patientReference', e.target.value)} className={box(errors.patientReference)} {...aria('patientReference')} />
          </Field>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <Field id="req-bloodGroup" label="Blood group needed" icon={Droplet} error={errors.bloodGroup}>
              <select id="req-bloodGroup" value={f.bloodGroup} onChange={(e) => set('bloodGroup', e.target.value)} className={box(errors.bloodGroup)} {...aria('bloodGroup')}>
                <option value="" disabled>Select group</option>
                {BLOOD_GROUPS.map((g) => <option key={g} value={g}>{g}</option>)}
              </select>
            </Field>
            <Field id="req-cityId" label="City" icon={MapPin} error={errors.cityId}>
              <CitySelect id="req-cityId" value={f.cityId} onChange={(e) => set('cityId', e.target.value)} cities={cities} loading={citiesLoading} loadError={citiesError} onRetry={retryCities} className={box(errors.cityId)} {...aria('cityId')} />
            </Field>
          </div>

          <fieldset id="req-urgency" tabIndex={-1} aria-describedby={errors.urgency ? 'req-urgency-error' : undefined}>
            <legend className="text-sm font-bold text-gray-700 mb-2">Urgency</legend>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {URGENCY_LEVELS.map((u) => (
                <label key={u.id} className={`cursor-pointer rounded-2xl border p-3 ${f.urgency === u.id ? 'border-red-500 bg-red-50' : 'border-gray-200'}`}>
                  <input type="radio" name="urgency" value={u.id} checked={f.urgency === u.id} onChange={() => set('urgency', u.id)} className="sr-only" />
                  <span className="block text-sm font-bold text-gray-900">{u.label}</span>
                  <span className="block text-xs text-gray-500">{u.hint}</span>
                </label>
              ))}
            </div>
            {errors.urgency && <p id="req-urgency-error" role="alert" className="mt-2 text-xs font-medium text-red-600">{errors.urgency}</p>}
          </fieldset>

          <Field id="req-address" label="Hospital address / directions (optional)" icon={MapPin} error={errors.address}>
            <input id="req-address" value={f.address} onChange={(e) => set('address', e.target.value)} className={box(errors.address)} {...aria('address')} />
          </Field>
          <Field id="req-neededBy" label="Needed by (optional, your local time)" error={errors.neededBy} hint="Choose a future time. An earlier deadline shortens the request’s 48-hour lifetime.">
            <input id="req-neededBy" type="datetime-local" value={f.neededBy} onChange={(e) => set('neededBy', e.target.value)} className={box(errors.neededBy)} {...aria('neededBy')} />
          </Field>
          <fieldset className="space-y-3 rounded-2xl border border-gray-200 p-4">
            <legend className="px-1 text-sm font-bold text-gray-700">Hospital map pin (optional)</legend>
            <p className="text-xs leading-relaxed text-gray-600">Copy the hospital or meeting-point coordinates from your map. Use the hospital location, not a donor’s home or live location.</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field id="req-latitude" label="Latitude" error={errors.latitude}>
                <input id="req-latitude" inputMode="decimal" value={f.latitude} onChange={(e) => setF((p) => ({ ...p, latitude: e.target.value, pinConfirmed: false }))} className={box(errors.latitude)} {...aria('latitude')} />
              </Field>
              <Field id="req-longitude" label="Longitude" error={errors.longitude}>
                <input id="req-longitude" inputMode="decimal" value={f.longitude} onChange={(e) => setF((p) => ({ ...p, longitude: e.target.value, pinConfirmed: false }))} className={box(errors.longitude)} {...aria('longitude')} />
              </Field>
            </div>
            {hospitalMapLink(f.latitude, f.longitude) && <a href={hospitalMapLink(f.latitude, f.longitude)} target="_blank" rel="noopener noreferrer" className="block text-sm font-bold text-red-700 underline">Check hospital pin in Google Maps</a>}
            <label htmlFor="req-pinConfirmed" className="flex items-start gap-2 text-sm text-gray-700">
              <input id="req-pinConfirmed" type="checkbox" checked={f.pinConfirmed} onChange={(e) => set('pinConfirmed', e.target.checked)} aria-describedby={errors.pinConfirmed ? 'req-pinConfirmed-error' : undefined} className="mt-1 accent-red-600" />
              I checked that these coordinates point to the correct hospital / meeting point.
            </label>
            {errors.pinConfirmed && <p id="req-pinConfirmed-error" role="alert" className="text-xs text-red-600">{errors.pinConfirmed}</p>}
          </fieldset>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <Field id="req-units" label="Units needed" icon={Droplet} error={errors.units}>
              <input id="req-units" type="number" min={1} max={10} value={f.units} onChange={(e) => set('units', e.target.value)} className={box(errors.units)} {...aria('units')} />
            </Field>
            <Field id="req-contactPhone" label="Contact phone" icon={Phone} error={errors.contactPhone} hint="Shown only to donors who accept.">
              <input id="req-contactPhone" type="tel" value={f.contactPhone} onChange={(e) => set('contactPhone', e.target.value)} placeholder="0300 1234567" className={box(errors.contactPhone)} {...aria('contactPhone')} />
            </Field>
          </div>

          <Field id="req-notes" label="Notes for donors (optional)" icon={FileText} error={errors.notes} hint={`${f.notes.length}/500. No patient medical details or contact numbers.`}>
            <textarea id="req-notes" rows={3} value={f.notes} onChange={(e) => set('notes', e.target.value)} placeholder="Ward, visiting hours, who to ask for…" className={`${box(errors.notes)} h-auto py-3`} {...aria('notes')} />
          </Field>

          <button type="submit" disabled={submitting || citiesLoading || Boolean(citiesError) || !cities.length} className="w-full py-3.5 rounded-2xl bg-red-600 hover:bg-red-700 disabled:bg-gray-400 text-white font-bold">
            {submitting ? 'Creating request…' : 'Create request'}
          </button>
        </form>
      </div>
    </div>
  );
}

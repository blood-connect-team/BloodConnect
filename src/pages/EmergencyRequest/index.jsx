import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Building2, Droplet, FileText, MapPin, Phone, Siren, User } from 'lucide-react';
import { Field } from '../../components/forms/Field';
import { useAuth } from '../../app/providers/auth-context';
import { normalizePhone } from '../../utils/phone';
import { hospitalMapLink, validateRequest } from '../../utils/requestForm';
import { RequestResult } from './RequestResult';
import { CitySelect } from '../../components/forms/CitySelect';
import { SafetyNotice } from '../../components/common/SafetyNotice';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { TurnstileChallenge } from '../../components/forms/TurnstileChallenge';
import { isMockDataMode } from '../../lib/dataSource';
import { BLOOD_COMPONENTS, BLOOD_GROUPS, URGENCY_LEVELS, countMatchingDonors, createRequest, findSimilarRequest, listCities } from '../../services/requests';

const newKey = () => crypto.randomUUID();

export default function EmergencyRequest() {
  const { user, profile, donor } = useAuth();
  const blank = () => ({
    hospital: '',
    patientReference: '',
    bloodGroup: '',
    bloodComponent: '',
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
  const [similar, setSimilar] = useState(null);
  const inFlight = useRef(false);
  // One key per form: a double submit or a retry cannot create a second request.
  const [idempotencyKey, setIdempotencyKey] = useState(newKey);
  const [result, setResult] = useState(null);
  const [turnstileToken, setTurnstileToken] = useState('');
  const [challengeKey, setChallengeKey] = useState(0);
  const updateTurnstileToken = useCallback((token) => setTurnstileToken(token), []);

  useEffect(() => {
    listCities().then(setCities).catch((error) => setCitiesError(error.message)).finally(() => setCitiesLoading(false));
  }, []);

  const retryCities = () => {
    setCitiesLoading(true);
    setCitiesError(null);
    listCities().then(setCities).catch((error) => setCitiesError(error.message)).finally(() => setCitiesLoading(false));
  };

  const set = (k, v) => {
    if (k === 'bloodGroup' || k === 'cityId') setSimilar(null);
    setF((p) => ({ ...p, [k]: v }));
  };

  const submit = async (e, confirmed = false) => {
    e.preventDefault();
    if (inFlight.current) return;
    const errs = validateRequest(f, cities);
    setErrors(errs);
    if (Object.keys(errs).length) {
      document.getElementById(`req-${Object.keys(errs)[0]}`)?.focus();
      return;
    }
    inFlight.current = true;
    setSubmitting(true);
    try {
      if (!confirmed) {
        const recent = await findSimilarRequest(user.id, f.bloodGroup, f.cityId);
        if (recent && recent.idempotency_key !== idempotencyKey) {
          setSimilar(recent);
          return;
        }
      }
      const contactPhone = normalizePhone(f.contactPhone).e164;
      if (!isMockDataMode && !turnstileToken) {
        toast.error('Complete the request verification first.');
        return;
      }
      const created = await createRequest(user.id, { ...f, contactPhone }, idempotencyKey, turnstileToken);
      let matches = null;
      try {
        matches = await countMatchingDonors(created.id);
      } catch {
        // The request exists; the count is only informative.
      }
      setResult({ id: created.id, matching: matches === null ? { status: 'failed' } : { status: 'counted', count: matches }, channels: [] });
      toast.success('Request created.');
    } catch (error) {
      toast.error(error.message);
    } finally {
      if (!isMockDataMode) {
        setTurnstileToken('');
        setChallengeKey((key) => key + 1);
      }
      inFlight.current = false;
      setSubmitting(false);
    }
  };

  const startOver = () => {
    setF(blank());
    setErrors({});
    setSimilar(null);
    setIdempotencyKey(newKey());
    setResult(null);
  };

  if (result) {
    return <RequestResult result={result} onNewRequest={startOver} />;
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

        <Card as="form" onSubmit={submit} noValidate className="rounded-3xl border-gray-100 p-6 sm:p-8 space-y-5">
          <SafetyNotice />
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

          <Field id="req-bloodComponent" label="What is needed?" icon={Droplet} error={errors.bloodComponent} hint="Shown to donors for context; matching uses blood group only. Ask the hospital if unsure.">
            <select id="req-bloodComponent" value={f.bloodComponent} onChange={(e) => set('bloodComponent', e.target.value)} className={box(errors.bloodComponent)} {...aria('bloodComponent')}>
              <option value="" disabled>Select what is needed</option>
              {BLOOD_COMPONENTS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
            </select>
          </Field>

          <fieldset id="req-urgency" tabIndex={-1} aria-describedby={errors.urgency ? 'req-urgency-error' : undefined}>
            <legend className="text-sm font-bold text-gray-700 mb-2">Urgency</legend>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {URGENCY_LEVELS.map((u) => (
                <label key={u.id} className={`cursor-pointer rounded-2xl border p-3 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-red-700 ${f.urgency === u.id ? 'border-red-500 bg-red-50' : 'border-gray-200'}`}>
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
            <p className="text-sm text-amber-900 rounded-xl bg-amber-50 p-3">
              Automatic email and device alerts need a confirmed hospital pin. Without it, matching donors can still
              find your request in their dashboard and inbox, but automatic alerts will not start.
              Alerts also depend on donor settings and sending limits.
            </p>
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

          {similar && <div role="alert" className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <p>You already have an active {similar.blood_group} request in this city from the last 12 hours.</p>
            <div className="flex flex-wrap gap-4">
              <Link to={`/dashboard/requests/${similar.id}`} className="font-bold underline">View it</Link>
              <button type="button" disabled={submitting} onClick={(e) => submit(e, true)} className="font-bold underline">Create anyway</button>
            </div>
          </div>}
          {!isMockDataMode && <TurnstileChallenge key={challengeKey} onTokenChange={updateTurnstileToken} resetKey={challengeKey} />}
          <Button type="submit" disabled={submitting || citiesLoading || Boolean(citiesError) || !cities.length || (!isMockDataMode && !turnstileToken)} className="w-full h-12 rounded-2xl font-bold">
            {submitting ? 'Creating request…' : 'Create request'}
          </Button>
        </Card>
      </div>
    </div>
  );
}

import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ArrowLeft, ChevronDown, Minus, Plus } from 'lucide-react';
import './request.css';
import { Field } from '../../components/forms/Field';
import { PlaceSearch } from '../../components/places/PlaceSearch';
import hospitals from '../../data/karachiHospitals.json';
import { useAuth } from '../../app/providers/auth-context';
import { normalizePhone } from '../../utils/phone';
import { hospitalMapLink, validateRequest } from '../../utils/requestForm';
import { RequestResult } from './RequestResult';
import { RequestReview } from './RequestReview';
import { CitySelect } from '../../components/forms/CitySelect';
import { SafetyNotice } from '../../components/common/SafetyNotice';
import { Button } from '../../components/common/Button';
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
  const additionalRef = useRef(null);
  // One key per form: a double submit or a retry cannot create a second request.
  const [idempotencyKey, setIdempotencyKey] = useState(newKey);
  const [result, setResult] = useState(null);
  const [reviewing, setReviewing] = useState(false);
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

  const validate = () => {
    const errs = validateRequest(f, cities);
    setErrors(errs);
    if (Object.keys(errs).length) {
      const focusError = () => {
        if (['patientReference', 'address', 'latitude', 'longitude', 'pinConfirmed', 'notes'].some((key) => errs[key]) && additionalRef.current) additionalRef.current.open = true;
        document.getElementById(`req-${Object.keys(errs)[0]}`)?.focus();
      };
      if (reviewing) {
        setReviewing(false);
        requestAnimationFrame(focusError);
      } else focusError();
      return false;
    }
    return true;
  };

  const openReview = (e) => {
    e.preventDefault();
    if (!validate()) return;
    setSimilar(null);
    setReviewing(true);
    window.scrollTo(0, 0);
  };

  const editDetails = () => {
    if (inFlight.current) return;
    setReviewing(false);
    setSimilar(null);
    setTurnstileToken('');
    setChallengeKey((key) => key + 1);
    window.scrollTo(0, 0);
  };

  const submit = async (e, confirmed = false) => {
    e.preventDefault();
    if (inFlight.current || !reviewing || !validate()) return;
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
      setResult({
        id: created.id,
        summary: {
          bloodGroup: f.bloodGroup,
          units: f.units,
          hospital: f.hospital,
          city: cities.find((city) => String(city.id) === String(f.cityId))?.name,
          urgency: f.urgency,
        },
        matching: matches === null ? { status: 'failed' } : { status: 'counted', count: matches },
        channels: [],
      });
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
    setReviewing(false);
  };

  if (result) {
    return <RequestResult result={result} onNewRequest={startOver} />;
  }

  if (reviewing) {
    return <RequestReview form={f} cities={cities} onEdit={editDetails} onConfirm={submit}
      similar={similar} submitting={submitting} turnstileToken={turnstileToken}
      challengeKey={challengeKey} onTokenChange={updateTurnstileToken} />;
  }

  const label = (english, urdu) => <span className="request-label">{english}<span lang="ur" dir="rtl">{urdu}</span></span>;
  const box = (err) => `request-input ${err ? 'request-input-error' : ''}`;
  const aria = (k) => ({ 'aria-invalid': Boolean(errors[k]), 'aria-describedby': errors[k] ? `req-${k}-error` : undefined });

  return (
    <div className="request-screen">
      <header className="request-header">
        <div className="request-header-inner">
          <Link to="/home" className="request-back" aria-label="Back to Home"><ArrowLeft size={22} /></Link>
          <div><h1>Need Blood</h1><span lang="ur" dir="rtl">خون کی ضرورت</span></div>
        </div>
      </header>
      <form className="request-form" onSubmit={openReview} noValidate>
        <div className="request-column request-primary">
          <section className="request-card">
            <fieldset id="req-bloodGroup" tabIndex={-1} aria-describedby={errors.bloodGroup ? 'req-bloodGroup-error' : undefined}>
              <legend>{label('Blood group', 'بلڈ گروپ')}</legend>
              <div className="request-groups">
                {BLOOD_GROUPS.map((g) => <label key={g} className={`request-choice ${f.bloodGroup === g ? 'selected' : ''}`}>
                  <input type="radio" name="bloodGroup" value={g} checked={f.bloodGroup === g} onChange={() => set('bloodGroup', g)} />{g}
                </label>)}
              </div>
              {errors.bloodGroup && <p id="req-bloodGroup-error" role="alert" className="request-error">{errors.bloodGroup}</p>}
            </fieldset>
          </section>
          <section className="request-card">
            <Field id="req-units" label={label('Units needed', 'کتنے یونٹ')} error={errors.units}>
              <div className="request-stepper">
                <button type="button" aria-label="Decrease units" disabled={Number(f.units) <= 1} onClick={() => set('units', String(Number(f.units) - 1))}><Minus size={18} /></button>
                <input id="req-units" type="number" min={1} max={10} value={f.units} onChange={(e) => set('units', e.target.value)} {...aria('units')} />
                <button type="button" aria-label="Increase units" disabled={Number(f.units) >= 10} onClick={() => set('units', String(Number(f.units) + 1))}><Plus size={18} /></button>
              </div>
            </Field>
          </section>
          <section className="request-card request-stack">
            <div className="request-location">
            <Field id="req-hospital" label={label('Hospital', 'ہسپتال')} error={errors.hospital}>
              <PlaceSearch id="req-hospital" value={f.hospital} places={hospitals}
                onChange={(hospital) => setF((previous) => ({ ...previous, hospital, latitude: '', longitude: '', pinConfirmed: false }))}
                onSelect={(hospital) => setF((previous) => ({ ...previous, hospital: hospital.name,
                  latitude: String(hospital.lat), longitude: String(hospital.lng), pinConfirmed: false }))}
                placeholder="e.g. Jinnah Hospital" className={box(errors.hospital)} {...aria('hospital')} />
              <p className="text-xs text-gray-600">Search the Karachi-area <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer" className="underline">© OpenStreetMap contributors</a> directory or enter a hospital manually. Suggestions may be incomplete. Confirm a suggested pin in Additional information.</p>
            </Field>
            <Field id="req-cityId" label={label('City', 'شہر')} error={errors.cityId}>
              <CitySelect id="req-cityId" value={f.cityId} onChange={(e) => set('cityId', e.target.value)} cities={cities} loading={citiesLoading} loadError={citiesError} onRetry={retryCities} className={box(errors.cityId)} {...aria('cityId')} />
            </Field>
            </div>
            <Field id="req-bloodComponent" label={label('What is needed?', 'خون کی قسم')} error={errors.bloodComponent} hint="Ask the hospital if unsure. Matching uses blood group only.">
              <select id="req-bloodComponent" value={f.bloodComponent} onChange={(e) => set('bloodComponent', e.target.value)} className={box(errors.bloodComponent)} {...aria('bloodComponent')}>
                <option value="" disabled>Select what is needed</option>
                {BLOOD_COMPONENTS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
              </select>
            </Field>
            <Field id="req-contactPhone" label={label('Contact phone', 'رابطہ نمبر')} error={errors.contactPhone} hint="Shown only to donors who accept.">
              <input id="req-contactPhone" type="tel" value={f.contactPhone} onChange={(e) => set('contactPhone', e.target.value)} placeholder="0300 1234567" className={box(errors.contactPhone)} {...aria('contactPhone')} />
            </Field>
          </section>
        </div>
        <div className="request-column request-secondary">
          <section className="request-card request-stack">
            <fieldset id="req-urgency" tabIndex={-1} aria-describedby={errors.urgency ? 'req-urgency-error' : undefined}>
              <legend>{label('Urgency', 'فوری ضرورت')}</legend>
              <div className="request-urgencies">
                {URGENCY_LEVELS.map((u) => <label key={u.id} className={`request-urgency ${f.urgency === u.id ? 'selected' : ''}`}>
                  <input type="radio" name="urgency" value={u.id} checked={f.urgency === u.id} onChange={() => set('urgency', u.id)} />
                  <span><strong>{u.label}</strong><small>{u.hint}</small></span>
                </label>)}
              </div>
              {errors.urgency && <p id="req-urgency-error" role="alert" className="request-error">{errors.urgency}</p>}
            </fieldset>
            <Field id="req-neededBy" label={label('Needed by', 'وقت ضرورت')} error={errors.neededBy} hint="Optional, in your local time. An earlier deadline shortens the 48-hour lifetime.">
              <input id="req-neededBy" type="datetime-local" value={f.neededBy} onChange={(e) => set('neededBy', e.target.value)} className={box(errors.neededBy)} {...aria('neededBy')} />
            </Field>
          </section>
          <details ref={additionalRef} className="request-card request-details">
            <summary>{label('Additional information', 'اضافی معلومات')}<ChevronDown size={20} /></summary>
            <div className="request-stack">
              <Field id="req-patientReference" label="Private reference (optional)" error={errors.patientReference} hint="Only you can see this label. Do not enter patient names or medical details.">
                <input id="req-patientReference" value={f.patientReference} onChange={(e) => set('patientReference', e.target.value)} className={box(errors.patientReference)} {...aria('patientReference')} />
              </Field>
              <Field id="req-address" label="Hospital address / directions (optional)" error={errors.address}>
                <input id="req-address" value={f.address} onChange={(e) => set('address', e.target.value)} className={box(errors.address)} {...aria('address')} />
              </Field>
              <fieldset className="request-stack rounded-xl border border-gray-200 p-3">
                <legend className="text-sm font-bold">Hospital map pin (optional)</legend>
                <p className="text-sm text-gray-700">Automatic email and device alerts need a confirmed hospital pin. Without it, matching donors can still find your request in their dashboard and inbox, but automatic alerts will not start. Alerts depend on donor settings and sending limits.</p>
                <p className="text-xs text-gray-600">Use hospital or meeting-point coordinates, never a donor’s home or live location.</p>
                {['latitude', 'longitude'].map((key) => <Field key={key} id={`req-${key}`} label={key === 'latitude' ? 'Latitude' : 'Longitude'} error={errors[key]}>
                  <input id={`req-${key}`} inputMode="decimal" value={f[key]} onChange={(e) => setF((p) => ({ ...p, [key]: e.target.value, pinConfirmed: false }))} className={box(errors[key])} {...aria(key)} />
                </Field>)}
                {hospitalMapLink(f.latitude, f.longitude) && <a href={'https://www.openstreetmap.org/?mlat=' + encodeURIComponent(f.latitude) + '&mlon=' + encodeURIComponent(f.longitude) + '#map=16/' + encodeURIComponent(f.latitude) + '/' + encodeURIComponent(f.longitude)} target="_blank" rel="noopener noreferrer" className="text-sm font-bold text-red-700 underline">Check hospital pin on OpenStreetMap</a>}
                <label className="flex items-start gap-2 text-sm"><input id="req-pinConfirmed" type="checkbox" checked={f.pinConfirmed} onChange={(e) => set('pinConfirmed', e.target.checked)} {...aria('pinConfirmed')} />I checked that these coordinates point to the correct hospital / meeting point.</label>
                {errors.pinConfirmed && <p id="req-pinConfirmed-error" role="alert" className="request-error">{errors.pinConfirmed}</p>}
              </fieldset>
              <Field id="req-notes" label="Notes for donors (optional)" error={errors.notes} hint={`${f.notes.length}/500. No patient medical details or contact numbers.`}>
                <textarea id="req-notes" rows={3} value={f.notes} onChange={(e) => set('notes', e.target.value)} className={box(errors.notes)} {...aria('notes')} />
              </Field>
            </div>
          </details>
          <SafetyNotice />
          <p className="request-help">Only matching, available donors in the selected city see this request. Your phone is shared only with donors who accept.</p>
          <Button type="submit" disabled={citiesLoading || Boolean(citiesError) || !cities.length} className="request-submit">
            Review request
          </Button>
        </div>
      </form>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { AlertCircle, Droplet, Heart, MapPin, Phone, Shield, User } from 'lucide-react';
import { Logo } from '../../components/common/Logo';
import { CitySelect } from '../../components/forms/CitySelect';
import { useAuth } from '../../app/providers/auth-context';
import { normalizePhone } from '../../utils/phone';
import { isSupportedCity } from '../../utils/cities';
import { isFutureDay } from '../../utils/donorAvailability';
import { saveDonor, saveProfile } from '../../services/profile';
import { BLOOD_GROUPS, listCities } from '../../services/requests';
import { DonorAreaPin } from './DonorAreaPin';

const safeNext = (value) => (value && value.startsWith('/') && !value.startsWith('//') ? value : '/dashboard');

function validate(f, cities) {
  const e = {};
  if (!f.name.trim()) e.name = 'Full name is required.';
  else if (f.name.trim().length > 100) e.name = 'Name is too long.';
  const phone = normalizePhone(f.phone);
  if ('error' in phone) e.phone = phone.error;
  if (f.donate) {
    if (!f.blood) e.blood = 'Blood group is required.';
    if (!isSupportedCity(f.cityId, cities)) e.cityId = 'Choose a supported city.';
    if (f.area.length > 100) e.area = 'Area is too long.';
    if (f.history === 'dated' && (!f.lastDonation || f.lastDonation > new Date().toISOString().slice(0, 10))) {
      e.lastDonation = 'Choose a past donation date.';
    }
    if (f.availableFrom && !isFutureDay(f.availableFrom)) e.availableFrom = 'Choose a future date or clear the pause.';
  }
  if (!f.consent) e.consent = 'Please confirm to continue.';
  return e;
}

function Field({ id, label, icon: Icon, error, hint, children }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-sm font-bold text-gray-700">{label}</label>
      <div className="relative">
        {Icon && <Icon size={18} className="absolute left-3.5 top-3.5 text-gray-400 pointer-events-none" aria-hidden="true" />}
        {children}
      </div>
      {hint && !error && <p className="text-xs text-gray-500">{hint}</p>}
      {error && <p id={`${id}-error`} role="alert" className="text-xs text-red-700 font-medium flex items-center gap-1"><AlertCircle size={12} aria-hidden="true" /> {error}</p>}
    </div>
  );
}

export default function Register() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));
  const { user, profile, donor, refreshProfile, readRegisterDraft, writeRegisterDraft, clearRegisterDraft } = useAuth();

  const [cities, setCities] = useState([]);
  const [citiesError, setCitiesError] = useState(null);
  const [citiesLoading, setCitiesLoading] = useState(true);
  const [f, setF] = useState(() => readRegisterDraft?.() ?? ({
    name: profile?.full_name ?? '',
    phone: profile?.phone ?? '',
    donate: donor ? true : !profile,
    blood: donor?.blood_group ?? '',
    cityId: donor?.city_id ? String(donor.city_id) : '',
    area: donor?.area ?? '',
    available: donor?.available ?? true,
    availableFrom: isFutureDay(donor?.available_from) ? donor.available_from : '',
    history: donor?.never_donated ? 'never' : donor?.last_donation_date ? 'dated' : 'unknown',
    lastDonation: donor?.last_donation_date ?? '',
    consent: Boolean(profile),
  }));
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    listCities().then(setCities).catch((error) => setCitiesError(error.message)).finally(() => setCitiesLoading(false));
  }, []);

  const retryCities = () => {
    setCitiesLoading(true);
    setCitiesError(null);
    listCities().then(setCities).catch((error) => setCitiesError(error.message)).finally(() => setCitiesLoading(false));
  };

  const set = (k, v) => {
    const updated = { ...f, [k]: v };
    writeRegisterDraft?.(updated);
    setF(updated);
  };

  const submit = async (e) => {
    e.preventDefault();
    const errs = validate(f, cities);
    setErrors(errs);
    if (Object.keys(errs).length) {
      document.getElementById(`reg-${Object.keys(errs)[0]}`)?.focus();
      return;
    }
    setSubmitting(true);
    try {
      const phone = normalizePhone(f.phone).e164;
      await saveProfile(user.id, { fullName: f.name, phone }, Boolean(profile));
      if (f.donate) {
        await saveDonor(user.id, { bloodGroup: f.blood, cityId: f.cityId, area: f.area, available: f.available,
          availableFrom: f.availableFrom,
          neverDonated: f.history === 'never' ? true : f.history === 'dated' ? false : null,
          lastDonation: f.history === 'dated' ? f.lastDonation : null });
      }
      await refreshProfile();
      clearRegisterDraft?.();
      toast.success(profile ? 'Profile updated.' : 'Welcome to Blood Connect!');
      navigate(next, { replace: true });
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSubmitting(false);
    }
  };

  const box = (err) => `w-full h-12 pl-11 pr-4 rounded-xl border ${err ? 'border-red-300 bg-red-50' : 'border-gray-200'} focus:outline-none focus:ring-2 focus:ring-red-100 focus:border-red-500 text-sm text-gray-800 bg-white`;

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-[#FFFBFB] px-4 py-10">
      <div className="mx-auto max-w-xl">
        <div className="flex flex-col items-center text-center mb-8">
          <Logo variant="compact" />
          <h1 className="mt-4 text-3xl font-extrabold text-gray-900">{profile ? 'Your profile' : 'Complete your profile'}</h1>
          <p className="mt-2 text-gray-600 text-sm">Logged in as <span className="font-semibold">{user?.email}</span></p>
        </div>

        <form onSubmit={submit} noValidate className="bg-white rounded-3xl border border-gray-100 shadow-sm p-6 sm:p-8 space-y-5">
          <Field id="reg-name" label="Full name" icon={User} error={errors.name}>
            <input id="reg-name" autoComplete="name" value={f.name} onChange={(e) => set('name', e.target.value)} className={box(errors.name)} aria-invalid={Boolean(errors.name)} aria-describedby={errors.name ? 'reg-name-error' : undefined} />
          </Field>

          <Field id="reg-phone" label="Mobile number" icon={Phone} error={errors.phone} hint="Pakistani numbers like 0300 1234567 are fine. Shared only with people whose request you accept.">
            <input id="reg-phone" type="tel" autoComplete="tel" value={f.phone} onChange={(e) => set('phone', e.target.value)} placeholder="0300 1234567" className={box(errors.phone)} aria-invalid={Boolean(errors.phone)} aria-describedby={errors.phone ? 'reg-phone-error' : undefined} />
          </Field>

          <label className="flex items-start gap-3 rounded-2xl border border-red-100 bg-red-50/60 p-4 cursor-pointer">
            <input type="checkbox" checked={f.donate} onChange={(e) => set('donate', e.target.checked)} className="mt-1 h-4 w-4 accent-red-600" />
            <span>
              <span className="block text-sm font-bold text-gray-900">I want to register as a blood donor</span>
              <span className="block text-xs text-gray-600">Untick if you only want to request blood for someone.</span>
            </span>
          </label>

          {f.donate && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <Field id="reg-blood" label="Blood group" icon={Droplet} error={errors.blood}>
                  <select id="reg-blood" value={f.blood} onChange={(e) => set('blood', e.target.value)} className={box(errors.blood)} aria-invalid={Boolean(errors.blood)} aria-describedby={errors.blood ? 'reg-blood-error' : undefined}>
                    <option value="" disabled>Select group</option>
                    {BLOOD_GROUPS.map((g) => <option key={g} value={g}>{g}</option>)}
                  </select>
                </Field>
                <Field id="reg-cityId" label="City" icon={MapPin} error={errors.cityId}>
                  <CitySelect id="reg-cityId" value={f.cityId} onChange={(e) => set('cityId', e.target.value)} cities={cities} loading={citiesLoading} loadError={citiesError} onRetry={retryCities} className={box(errors.cityId)} aria-invalid={Boolean(errors.cityId)} aria-describedby={errors.cityId ? 'reg-cityId-error' : undefined} />
                </Field>
              </div>
              <Field id="reg-area" label="Area (optional)" icon={MapPin} error={errors.area} hint="Optional area or nearby landmark. Matching uses your city, not this text.">
                <input id="reg-area" value={f.area} onChange={(e) => set('area', e.target.value)} placeholder="e.g. Gulshan-e-Iqbal" className={box(errors.area)} aria-invalid={Boolean(errors.area)} aria-describedby={errors.area ? 'reg-area-error' : undefined} />
              </Field>
              <Field id="reg-history" label="Donation history" hint="Self-reported information is used only to order alerts. A blood bank decides eligibility.">
                <select id="reg-history" value={f.history} onChange={(e) => set('history', e.target.value)} className="w-full rounded-xl border border-gray-200 p-3">
                  <option value="unknown">Unknown / prefer not to say</option>
                  <option value="never">Never donated</option>
                  <option value="dated">Donated before, date known</option>
                </select>
              </Field>
              {f.history === 'dated' && <Field id="reg-lastDonation" label="Last donation date" error={errors.lastDonation}>
                <input id="reg-lastDonation" type="date" value={f.lastDonation} max={new Date().toISOString().slice(0, 10)}
                  onChange={(e) => set('lastDonation', e.target.value)} className="w-full rounded-xl border border-gray-200 p-3" />
              </Field>}
              <Field id="reg-availableFrom" label="Pause new requests until (optional)" error={errors.availableFrom} hint="Choose when matching may resume. Clear the date to end the pause. Availability must also be on.">
                <input id="reg-availableFrom" type="date" value={f.availableFrom ?? ''}
                  onChange={(e) => set('availableFrom', e.target.value)} className="w-full rounded-xl border border-gray-200 p-3"
                  aria-invalid={Boolean(errors.availableFrom)} aria-describedby={errors.availableFrom ? 'reg-availableFrom-error' : undefined} />
              </Field>
              <label className="flex items-center justify-between rounded-2xl border border-gray-100 p-4 cursor-pointer">
                <span>
                  <span className="block text-sm font-bold text-gray-900">Available for emergencies</span>
                  <span className="block text-xs text-gray-500">Turn off any time to stop seeing new requests.</span>
                </span>
                <input type="checkbox" role="switch" checked={f.available} onChange={(e) => set('available', e.target.checked)} className="h-5 w-5 accent-red-600" />
              </label>
            </div>
          )}

          <div className="rounded-2xl border border-blue-100 bg-blue-50 p-4 flex gap-3">
            <Shield size={20} className="text-blue-600 shrink-0" aria-hidden="true" />
            <label className="text-xs text-blue-900 leading-relaxed flex gap-2 cursor-pointer">
              <input id="reg-consent" type="checkbox" checked={f.consent} onChange={(e) => set('consent', e.target.checked)} aria-invalid={Boolean(errors.consent)} aria-describedby={errors.consent ? 'reg-consent-error' : undefined} className="mt-0.5 h-4 w-4 accent-red-600 shrink-0" />
              <span>
                I agree that my name and phone number are shown <strong>only</strong> to people whose blood request I accept (and to them only for that request). Nobody can browse donors.
                {errors.consent && <span id="reg-consent-error" role="alert" className="block mt-1 text-red-700 font-medium">{errors.consent}</span>}
              </span>
            </label>
          </div>
          <p className="text-xs text-gray-600">
            Read the draft <Link to="/privacy" className="font-bold text-red-700 underline">Privacy</Link> and{' '}
            <Link to="/terms" className="font-bold text-red-700 underline">Terms</Link> pages.
          </p>

          <button type="submit" disabled={submitting || (f.donate && (citiesLoading || Boolean(citiesError) || !cities.length))} className="w-full h-13 py-3.5 rounded-2xl bg-red-600 hover:bg-red-700 disabled:bg-gray-400 text-white font-bold flex items-center justify-center gap-2">
            <Heart size={18} fill="currentColor" aria-hidden="true" />
            {submitting ? 'Saving…' : profile ? 'Save changes' : 'Complete registration'}
          </button>
        </form>
        {donor && <DonorAreaPin key={donor.profile_id} userId={donor.profile_id} />}
      </div>
    </div>
  );
}

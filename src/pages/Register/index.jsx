import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ArrowLeft, Bell, CalendarDays, Heart, MapPin, Phone, Shield, ToggleRight, User } from 'lucide-react';
import { Field } from '../../components/forms/Field';
import { Logo } from '../../components/common/Logo';
import { Button } from '../../components/common/Button';
import './register.css';
import { CitySelect } from '../../components/forms/CitySelect';
import { useAuth } from '../../app/providers/auth-context';
import { normalizePhone } from '../../utils/phone';
import { isSupportedCity } from '../../utils/cities';
import { isFutureDay } from '../../utils/donorAvailability';
import { saveDonor, saveMyDonorAreaPin, saveProfile } from '../../services/profile';
import { AreaMapPicker } from '../../components/maps/AreaMapPicker';
import { BLOOD_GROUPS, listCities } from '../../services/requests';
import { DonorAreaPin } from './DonorAreaPin';
import { DeleteAccount } from './DeleteAccount';
import { safeNext } from '../../utils/safeNext';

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

export default function Register() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));
  const { user, profile, donor, refreshProfile, readRegisterDraft, writeRegisterDraft, clearRegisterDraft } = useAuth();

  const [cities, setCities] = useState([]);
  const [citiesError, setCitiesError] = useState(null);
  const [citiesLoading, setCitiesLoading] = useState(true);
  const [f, setF] = useState(() => {
    const draft = readRegisterDraft?.();
    if (draft) return { ...draft, donate: Boolean(donor) || draft.donate };
    return ({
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
    });
  });
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [areaPin, setAreaPin] = useState(null);
  const [pinConfirmed, setPinConfirmed] = useState(false);

  useEffect(() => {
    listCities().then(setCities).catch((error) => setCitiesError(error.message)).finally(() => setCitiesLoading(false));
  }, []);

  const retryCities = () => {
    setCitiesLoading(true);
    setCitiesError(null);
    listCities().then(setCities).catch((error) => setCitiesError(error.message)).finally(() => setCitiesLoading(false));
  };

  const set = (k, v) => {
    if (k === 'cityId') { setAreaPin(null); setPinConfirmed(false); }
    const updated = { ...f, [k]: v };
    writeRegisterDraft?.(updated);
    setF(updated);
  };

  const submit = async (e) => {
    e.preventDefault();
    const errs = validate(f, cities);
    if (f.donate && areaPin && !pinConfirmed) errs.areaPin = 'Confirm the public landmark or clear the pin.';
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
        if (areaPin && pinConfirmed) {
          try { await saveMyDonorAreaPin(Number(areaPin.latitude), Number(areaPin.longitude), true); }
          catch { toast.error('Your profile was saved, but the area pin could not be saved. Retry in Profile settings.'); }
        }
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


  const box = (err) => `donor-input ${err ? 'donor-input-error' : ''}`;
  const subtitle = (text) => <span className="donor-urdu" lang="ur" dir="rtl" aria-hidden="true">{text}</span>;

  return (
    <div className="donor-screen">
      <header className="donor-header">
        <div className="donor-header-inner">
          <Link to="/home" className="donor-back" aria-label="Back to Home"><ArrowLeft size={20} /></Link>
          <div><h1>{f.donate && !donor ? 'Donor Registration' : profile ? 'Your profile' : 'Complete your profile'}</h1>{f.donate && subtitle('خون دینے والے کی رجسٹریشن')}</div>
          <div className="donor-logo"><Logo variant="compact" /></div>
        </div>
      </header>
      <div className="donor-container">
        <p className="donor-account">Logged in as <strong>{user?.email}</strong></p>
        <form onSubmit={submit} noValidate className="donor-form">
          <div className="donor-fields">
            <section className="donor-card">
              <Field id="reg-name" label="Full name" icon={User} error={errors.name}>
                {subtitle('پورا نام')}
                <input id="reg-name" autoComplete="name" value={f.name} onChange={(e) => set('name', e.target.value)} className={box(errors.name)} aria-invalid={Boolean(errors.name)} aria-describedby={errors.name ? 'reg-name-error' : undefined} />
              </Field>
            </section>
            <section className="donor-card">
              <Field id="reg-phone" label="Mobile number" icon={Phone} error={errors.phone} hint="Pakistani numbers like 0300 1234567 are fine. Shared only after you accept a request.">
                {subtitle('موبائل نمبر')}
                <input id="reg-phone" type="tel" autoComplete="tel" value={f.phone} onChange={(e) => set('phone', e.target.value)} placeholder="0300 1234567" className={box(errors.phone)} aria-invalid={Boolean(errors.phone)} aria-describedby={errors.phone ? 'reg-phone-error' : undefined} />
              </Field>
            </section>
            {donor ? <div className="donor-enrollment"><span><strong>You are registered as a donor</strong><small>Turn off availability to pause new matches. Existing accepted requests stay active.</small></span></div>
              : <label className="donor-enrollment"><input type="checkbox" checked={f.donate} onChange={(e) => set('donate', e.target.checked)} />
                <span>I want to register as a blood donor <small>Optional. Untick if you only want to request blood.</small></span>
              </label>}
            {f.donate && <>
              <section className="donor-card">
                <h2 id="reg-blood-label">Blood group</h2>{subtitle('خون کا گروپ')}
                <div className="donor-groups" role="group" aria-labelledby="reg-blood-label" aria-describedby={errors.blood ? 'reg-blood-error' : undefined}>
                  {BLOOD_GROUPS.map((g, index) => <button key={g} id={index === 0 ? 'reg-blood' : undefined} type="button" aria-pressed={f.blood === g} onClick={() => set('blood', g)}>{g}</button>)}
                </div>
                {errors.blood && <p id="reg-blood-error" role="alert" className="donor-error">{errors.blood}</p>}
              </section>
              <section className="donor-card">
                <h2>City &amp; area</h2>{subtitle('شہر اور علاقہ')}
                <div className="donor-city">
                  <Field id="reg-cityId" label="City" icon={MapPin} error={errors.cityId}>
                    <CitySelect id="reg-cityId" value={f.cityId} onChange={(e) => set('cityId', e.target.value)} cities={cities} loading={citiesLoading} loadError={citiesError} onRetry={retryCities} className={box(errors.cityId)} aria-invalid={Boolean(errors.cityId)} aria-describedby={errors.cityId ? 'reg-cityId-error' : undefined} />
                  </Field>
                  <Field id="reg-area" label="Neighborhood / area (optional)" icon={MapPin} error={errors.area} hint="Matching uses your city, not this text.">
                    <input id="reg-area" value={f.area} onChange={(e) => set('area', e.target.value)} placeholder="e.g. Gulshan-e-Iqbal" className={box(errors.area)} aria-invalid={Boolean(errors.area)} aria-describedby={errors.area ? 'reg-area-error' : undefined} />
                  </Field>
                  {f.cityId && <AreaMapPicker latitude={areaPin?.latitude} longitude={areaPin?.longitude} onSelect={(pin) => {
                    setAreaPin(pin); setPinConfirmed(false); setErrors((previous) => ({ ...previous, areaPin: '' }));
                  }} />}
                  {areaPin && <div className="space-y-2">
                    <label className="flex items-start gap-2 text-sm"><input id="reg-areaPin" type="checkbox" checked={pinConfirmed} onChange={(e) => setPinConfirmed(e.target.checked)} /> {areaPin.source === 'current' ? 'I consent to saving my rounded current location privately for matching.' : 'I confirm this is a public landmark in my selected city, away from my home.'}</label>
                    <button type="button" onClick={() => { setAreaPin(null); setPinConfirmed(false); }} className="text-sm font-bold text-red-700 underline">Clear pin</button>
                    {errors.areaPin && <p role="alert" className="donor-error">{errors.areaPin}</p>}
                  </div>}
                </div>
              </section>
              <section className="donor-card">
                <Field id="reg-history" label="Donation history" hint="Self-reported information is used only to order alerts. A blood bank decides eligibility.">
                  <select id="reg-history" value={f.history} onChange={(e) => set('history', e.target.value)} className="donor-input donor-plain">
                    <option value="unknown">Unknown / prefer not to say</option>
                    <option value="never">Never donated</option>
                    <option value="dated">Donated before, date known</option>
                  </select>
                </Field>
                {f.history === 'dated' && <Field id="reg-lastDonation" label="Last donation date" icon={CalendarDays} error={errors.lastDonation}>
                  {subtitle('آخری بار خون دینے کی تاریخ')}
                  <input id="reg-lastDonation" type="date" value={f.lastDonation} max={new Date().toISOString().slice(0, 10)} onChange={(e) => set('lastDonation', e.target.value)} className={box(errors.lastDonation)} aria-invalid={Boolean(errors.lastDonation)} aria-describedby={errors.lastDonation ? 'reg-lastDonation-error' : undefined} />
                </Field>}
              </section>
            </>}
          </div>
          <aside className="donor-sidebar">
          <section className="donor-intro">
            <div className="donor-intro-title"><span className="donor-intro-icon"><Heart size={21} /></span>
              <div><h2>{donor ? 'Your donor profile' : 'Become a Blood Donor'}</h2>{subtitle('خون دینے والے بنیں')}</div>
            </div>
            <ul>
              <li><Bell size={16} /> Only notified for matching requests</li>
              <li><Shield size={16} /> Contact details stay private until you respond</li>
              <li><ToggleRight size={16} /> Pause or resume availability anytime</li>
            </ul>
          </section>
          <div className="donor-controls">
            {f.donate && <section className="donor-card">
              <label className="donor-availability">
                <span><strong>Available to donate</strong>{subtitle('خون دینے کے لیے دستیاب')}<small>Receive alerts for matching requests</small></span>
                <input type="checkbox" role="switch" aria-label="Available for emergencies" checked={f.available} onChange={(e) => set('available', e.target.checked)} />
              </label>
              <Field id="reg-availableFrom" label="Pause new requests until (optional)" error={errors.availableFrom} hint="Clear the date to end the pause. Availability must also be on.">
                <input id="reg-availableFrom" type="date" value={f.availableFrom ?? ''} onChange={(e) => set('availableFrom', e.target.value)} className="donor-input donor-plain" aria-invalid={Boolean(errors.availableFrom)} aria-describedby={errors.availableFrom ? 'reg-availableFrom-error' : undefined} />
              </Field>
            </section>}
            <section className="donor-card donor-consent">
              <label>
                <input id="reg-consent" type="checkbox" checked={f.consent} onChange={(e) => set('consent', e.target.checked)} aria-invalid={Boolean(errors.consent)} aria-describedby={errors.consent ? 'reg-consent-error' : undefined} />
                <span>I agree that my name and phone number are shown <strong>only</strong> to people whose blood request I accept (and to them only for that request). Nobody can browse donors.</span>
              </label>
              {errors.consent && <p id="reg-consent-error" role="alert" className="donor-error">{errors.consent}</p>}
              <p>Read the draft <Link to="/privacy">Privacy</Link> and <Link to="/terms">Terms</Link> pages.</p>
            </section>
            <Button type="submit" disabled={submitting || (f.donate && (citiesLoading || Boolean(citiesError) || !cities.length))} className="donor-submit">
              {submitting ? 'Saving…' : profile && f.donate && !donor ? 'Register as Donor' : profile ? 'Save changes' : 'Complete registration'}
              {(!profile || (f.donate && !donor)) && subtitle('رجسٹریشن مکمل کریں')}
            </Button>
          </div>
          </aside>
        </form>
        <div className="donor-extra">
          {donor && <DonorAreaPin key={donor.profile_id} userId={donor.profile_id} />}
          <DeleteAccount />
        </div>
      </div>
    </div>
  );
}

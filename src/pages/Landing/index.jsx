import { useCallback, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowRight, Droplet, HeartHandshake, Home, UserRound } from 'lucide-react';
import { useAuth } from '../../app/providers/auth-context';
import { useAsyncResource } from '../../app/hooks/useAsyncResource';
import { getMatchingRequests } from '../../services/requests';
import { UrgencyBadge } from '../../components/common/UrgencyBadge';
import { Logo } from '../../components/common/Logo';
import { cn } from '../../utils/cn';
import './home.css';

const copy = {
  en: { heading: 'How can we help today?', nearby: 'Nearby Blood Requests', need: 'Need Blood', donate: 'Donate Blood',
    needHint: 'Find help for a blood request.', donateHint: 'Help someone nearby.', view: 'View Request',
    guest: 'Log in and create a donor profile to see requests matched to your city and blood group.',
    noDonor: 'Create a donor profile to see matching requests.', loading: 'Loading nearby requests…',
    empty: 'No matching requests in your city right now.', error: 'Could not load requests.', retry: 'Retry',
    disclaimer: 'Donor responses are not guaranteed. Contact your hospital directly for urgent medical care.',
    activity: 'My Activity', profile: 'Profile', home: 'Home' },
  ur: { heading: 'آج ہم آپ کی کیسے مدد کر سکتے ہیں؟', nearby: 'قریبی خون کی درخواستیں', need: 'خون چاہیے', donate: 'خون عطیہ کریں',
    needHint: 'خون کی درخواست کے لیے مدد حاصل کریں۔', donateHint: 'اپنے شہر میں کسی کی مدد کریں۔', view: 'درخواست دیکھیں',
    guest: 'اپنے شہر اور خون کے گروپ سے ملتی درخواستیں دیکھنے کے لیے لاگ اِن کریں اور ڈونر پروفائل بنائیں۔',
    noDonor: 'ملتی درخواستیں دیکھنے کے لیے ڈونر پروفائل بنائیں۔', loading: 'قریبی درخواستیں لوڈ ہو رہی ہیں…',
    empty: 'اس وقت آپ کے شہر میں کوئی ملتی درخواست نہیں ہے۔', error: 'درخواستیں لوڈ نہیں ہو سکیں۔', retry: 'دوبارہ کوشش کریں',
    disclaimer: 'ڈونر کا جواب یقینی نہیں ہے۔ فوری طبی مدد کے لیے براہِ راست ہسپتال سے رابطہ کریں۔',
    activity: 'میری سرگرمی', profile: 'پروفائل', home: 'ہوم' },
};

export default function Landing() {
  const { user, donor } = useAuth();
  const location = useLocation();
  const [language, setLanguage] = useState('en');
  const t = copy[language];
  const load = useCallback(() => donor ? getMatchingRequests() : Promise.resolve([]), [donor]);
  const { data, status, error, refresh } = useAsyncResource(`home-${user?.id ?? 'guest'}-${donor?.id ?? 'none'}`, load);

  return <div className={cn('home-shell min-h-screen bg-[#F7F3F0] text-[#18181B]', language === 'ur' && 'home-urdu')} lang={language} dir={language === 'ur' ? 'rtl' : 'ltr'}>
    <div className="mx-auto grid max-w-6xl gap-8 px-4 pb-28 pt-7 sm:px-8 md:gap-6 md:pb-12 lg:grid-cols-[5fr_7fr] lg:pt-10">
      <section aria-label="Choose how to help">
        <div className="mb-5 flex items-start justify-between gap-3">
          <h1 className="text-2xl font-extrabold text-[#450A0A] sm:text-3xl">{t.heading}</h1>
          <div className="flex shrink-0 rounded-full border border-[#E5E2DF] bg-white p-1 text-xs font-bold" aria-label="Language">
            <button type="button" aria-pressed={language === 'en'} onClick={() => setLanguage('en')} className={cn('min-h-9 min-w-9 rounded-full px-2', language === 'en' && 'bg-[#B91C1C] text-white')}>EN</button>
            <button type="button" aria-pressed={language === 'ur'} onClick={() => setLanguage('ur')} className={cn('min-h-9 min-w-9 rounded-full px-2', language === 'ur' && 'bg-[#B91C1C] text-white')}>اردو</button>
          </div>
        </div>
        <div className="grid gap-3">
          <Link to="/request" className="flex min-h-24 items-center gap-3 rounded-3xl bg-[#B91C1C] p-4 text-white shadow-[0_12px_28px_-6px_#B91C1C55] transition-colors hover:bg-[#991B1B] sm:p-5">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white/15"><Droplet aria-hidden="true" /></span>
            <span className="min-w-0 flex-1"><strong className="block text-lg">{t.need}</strong>{language === 'en' && <span lang="ur" dir="rtl" className="block text-sm">مجھے خون چاہیے</span>}<span className="block text-sm text-red-50">{t.needHint}</span></span>
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white/15"><ArrowRight size={20} className={language === 'ur' ? 'rotate-180' : ''} aria-hidden="true" /></span>
          </Link>
          <Link to="/register" className="flex min-h-24 items-center gap-3 rounded-3xl border border-[#FFB4AB] bg-[#FFEDEA] p-4 text-[#450A0A] shadow-sm transition-colors hover:bg-[#FCE8E5] sm:p-5">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-[#B91C1C]/10"><HeartHandshake aria-hidden="true" /></span>
            <span className="min-w-0 flex-1"><strong className="block text-lg">{t.donate}</strong>{language === 'en' && <span lang="ur" dir="rtl" className="block text-sm">میں خون دینا چاہتا ہوں</span>}<span className="block text-sm text-[#450A0A]/80">{t.donateHint}</span></span>
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#B91C1C]/10"><ArrowRight size={20} className={language === 'ur' ? 'rotate-180' : ''} aria-hidden="true" /></span>
          </Link>
        </div>
      </section>
      <section aria-labelledby="nearby-title">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 id="nearby-title" className="text-2xl font-extrabold text-[#450A0A]">{t.nearby}</h2>
          {donor?.cities?.name && <span className="rounded-full border border-[#E5E2DF] bg-white px-4 py-2 text-sm font-semibold text-[#450A0A]">{donor.cities.name}</span>}
        </div>
        {!user ? <p className="rounded-2xl bg-white p-5">{t.guest}</p> : !donor ? <p className="rounded-2xl bg-white p-5">{t.noDonor}</p> : error ? <div role="alert" className="rounded-2xl bg-white p-5">{t.error} {error} <button type="button" className="font-bold text-red-700 underline" onClick={refresh}>{t.retry}</button></div> : status === 'loading' ? <p role="status" className="rounded-2xl bg-white p-5">{t.loading}</p> : data.length === 0 ? <p className="rounded-2xl bg-white p-5">{t.empty}</p> : <ul className="grid gap-3">{data.slice(0, 6).map((request) => <li key={request.id} className="rounded-2xl border border-[#E5E2DF] bg-white p-4 shadow-sm">
          <div className="flex items-start gap-3"><strong className="grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-[#FFB4AB] bg-[#FFEDEA] text-[#450A0A]">{request.blood_group}</strong><div className="min-w-0 flex-1"><h3 className="font-bold" dir="auto">{request.hospital_name}</h3><p className="mt-1 text-sm text-gray-600" dir="auto">{request.city} · {request.units_needed} {request.units_needed === 1 ? 'unit' : 'units'}</p></div><UrgencyBadge urgency={request.urgency} /></div>
          <div className="mt-3 flex justify-end border-t border-[#E5E2DF] pt-3"><Link to="/dashboard" className="inline-flex min-h-11 items-center rounded-xl bg-[#FFEDEA] px-4 text-sm font-bold text-[#450A0A] hover:bg-[#FCE8E5]">{t.view}</Link></div>
        </li>)}</ul>}
        <p className="mt-5 text-sm text-gray-600">{t.disclaimer}</p>
      </section>
    </div>
    <footer className="hidden border-t border-[#E5E2DF] px-5 py-8 text-gray-600 md:block"><div className="mx-auto flex max-w-6xl items-center justify-between gap-6"><Logo variant="compact" /><p className="text-sm">Connecting people who need blood with voluntary donors.</p></div></footer>
    <nav aria-label="Mobile quick navigation" className="fixed inset-x-4 bottom-4 z-40 flex justify-around rounded-2xl bg-white p-1 shadow-xl md:hidden">
      <Link to={location.pathname} className="flex min-h-14 min-w-24 flex-col items-center justify-center rounded-xl bg-[#B91C1C] px-3 text-xs font-bold text-white"><Home size={20} aria-hidden="true" />{t.home}</Link>
      <Link to="/dashboard" className="flex min-h-14 min-w-24 flex-col items-center justify-center px-3 text-xs text-gray-600"><HeartHandshake size={20} aria-hidden="true" />{t.activity}</Link>
      <Link to="/register" className="flex min-h-14 min-w-24 flex-col items-center justify-center px-3 text-xs text-gray-600"><UserRound size={20} aria-hidden="true" />{t.profile}</Link>
    </nav>
  </div>;
}

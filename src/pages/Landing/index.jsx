import { useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../app/providers/auth-context';
import { useAsyncResource } from '../../app/hooks/useAsyncResource';
import { getMatchingRequests } from '../../services/requests';
import { ArrowRight, Droplet, HeartHandshake, Home, UserRound } from 'lucide-react';
import { Logo } from '../../components/common/Logo';


export default function Landing() {
  const { user, donor } = useAuth();
  const load = useCallback(() => donor ? getMatchingRequests() : Promise.resolve([]), [donor]);
  const { data, status, error, refresh } = useAsyncResource(`home-${user?.id ?? 'guest'}-${donor?.id ?? 'none'}`, load);
  return (
    <div className="bg-[#F7F3F0] text-gray-900">
      <section className="mx-auto max-w-6xl px-5 pt-9 sm:px-8" aria-label="Choose how to help">
        <h1 className="mb-5 text-3xl font-extrabold text-[#450A0A]">How can we help today?</h1>
        <div className="grid gap-4 sm:grid-cols-2">
          <Link to="/request" className="flex min-h-40 flex-col justify-between rounded-3xl bg-gradient-to-br from-[#B91C1C] to-[#450A0A] p-6 text-white shadow-lg"><Droplet size={30} aria-hidden="true" /><span><strong className="block text-2xl">Need Blood</strong><span>Find help for a blood request.</span></span></Link>
          <Link to="/register" className="flex min-h-40 flex-col justify-between rounded-3xl bg-[#FCE8E5] p-6 text-[#450A0A] shadow-sm"><HeartHandshake size={30} aria-hidden="true" /><span><strong className="block text-2xl">Donate Blood</strong><span>Help someone in your city.</span></span></Link>
        </div>
      </section>
      <section className="mx-auto max-w-6xl px-5 py-10 sm:px-8" aria-labelledby="nearby-title">
        <div className="mb-4 flex items-center justify-between gap-4"><h2 id="nearby-title" className="text-2xl font-extrabold">Nearby blood requests</h2>{donor?.cities?.name && <span className="rounded-full bg-white px-3 py-2 text-sm text-[#450A0A]">{donor.cities.name}</span>}</div>
        {!user ? <p className="rounded-2xl bg-white p-5">Log in and create a donor profile to see requests matched to your city and blood group.</p> : !donor ? <p className="rounded-2xl bg-white p-5">Create a donor profile to see matching requests.</p> : error ? <div role="alert" className="rounded-2xl bg-white p-5">Could not load requests. {error} <button type="button" className="font-bold text-red-700 underline" onClick={refresh}>Retry</button></div> : status === 'loading' ? <p role="status" className="rounded-2xl bg-white p-5">Loading nearby requests…</p> : data.length === 0 ? <p className="rounded-2xl bg-white p-5">No matching requests in your city right now.</p> : <ul className="grid gap-4 md:grid-cols-2">{data.slice(0, 6).map((request) => <li key={request.id} className="rounded-2xl bg-white p-5 shadow-sm"><strong className="text-xl text-[#B91C1C]">{request.blood_group}</strong><p className="mt-2 font-bold">{request.hospital_name}</p><p className="text-sm text-gray-600">{request.city} · {request.urgency}</p><Link to="/dashboard" className="mt-3 inline-flex min-h-11 items-center font-bold text-[#B91C1C]">View request <ArrowRight size={16} className="ml-2" aria-hidden="true" /></Link></li>)}</ul>}
      </section>
      <p className="mx-auto max-w-6xl px-5 pb-10 text-sm text-gray-600 sm:px-8">Donor responses are not guaranteed. Contact your hospital directly for urgent medical care.</p>
      <footer className="border-t border-gray-100 bg-gray-50 px-5 py-10 text-gray-600 sm:px-8">
        <div className="mx-auto grid max-w-6xl gap-8 sm:grid-cols-2">
          <div>
            <Logo variant="compact" />
            <p className="mt-4 max-w-md text-sm leading-relaxed">Connecting people who need blood with voluntary donors. Initial launch focus: Karachi.</p>
          </div>
          <nav aria-label="Footer" className="flex flex-wrap items-start gap-x-6 gap-y-3 text-sm">
            <Link to="/" className="hover:text-red-700">Home</Link>
            <Link to="/request" className="hover:text-red-700">Request blood</Link>
            <Link to="/register" className="hover:text-red-700">Become a donor</Link>
            <Link to="/privacy" className="hover:text-red-700">Privacy</Link>
            <Link to="/terms" className="hover:text-red-700">Terms</Link>
          </nav>
        </div>
      </footer>
      <nav aria-label="Mobile quick navigation" className="fixed inset-x-4 bottom-4 z-40 flex justify-around rounded-2xl bg-white p-2 shadow-xl md:hidden">
        <Link to="/" className="flex min-h-12 flex-col items-center justify-center px-3 text-xs font-bold text-[#B91C1C]"><Home size={20} aria-hidden="true" />Home</Link>
        <Link to="/dashboard" className="flex min-h-12 flex-col items-center justify-center px-3 text-xs text-gray-600"><HeartHandshake size={20} aria-hidden="true" />My Activity</Link>
        <Link to="/register" className="flex min-h-12 flex-col items-center justify-center px-3 text-xs text-gray-600"><UserRound size={20} aria-hidden="true" />Profile</Link>
      </nav>
    </div>
  );
}

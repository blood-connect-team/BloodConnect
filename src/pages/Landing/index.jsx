import { useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../app/providers/auth-context';
import { useAsyncResource } from '../../app/hooks/useAsyncResource';
import { getMatchingRequests } from '../../services/requests';
import { ArrowRight, Droplet, HeartHandshake, Home, LayoutDashboard, ShieldCheck, UserRound } from 'lucide-react';
import { Logo } from '../../components/common/Logo';
import { PublicStats } from './PublicStats';
import { Card } from '../../components/common/Card';


const steps = [
  { title: 'Create your account', description: 'Log in and complete your profile. Becoming a donor is optional.' },
  { title: 'Post a blood request', description: 'Add the hospital, city, blood group, urgency and units needed.' },
  { title: 'A donor accepts', description: 'Available donors see requests for their exact blood group in the same city.' },
  { title: 'Arrange the donation', description: 'After acceptance, the requester and donor can view each other’s contact details.' },
];

const features = [
  { icon: Droplet, title: 'Matching requests', description: 'Donors see open requests for their blood group and city. Matching does not confirm medical suitability.' },
  { icon: LayoutDashboard, title: 'Your dashboard', description: 'View your own requests. Donors can also accept matching requests and manage their availability.' },
  { icon: ShieldCheck, title: 'Private contacts', description: 'There is no public donor directory. Contact details are shared with the other person after a donor accepts a request.' },
];

const secondaryLink = 'inline-flex items-center justify-center gap-2 rounded-xl border border-red-200 bg-white px-5 py-3 text-sm font-bold text-red-700 transition-colors hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-red-600';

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
        <h2 id="nearby-title" className="mb-4 text-2xl font-extrabold">Nearby blood requests</h2>
        {!user ? <p className="rounded-2xl bg-white p-5">Log in and create a donor profile to see requests matched to your city and blood group.</p> : !donor ? <p className="rounded-2xl bg-white p-5">Create a donor profile to see matching requests.</p> : error ? <div role="alert" className="rounded-2xl bg-white p-5">Could not load requests. {error} <button type="button" className="font-bold text-red-700 underline" onClick={refresh}>Retry</button></div> : status === 'loading' ? <p role="status" className="rounded-2xl bg-white p-5">Loading nearby requests…</p> : data.length === 0 ? <p className="rounded-2xl bg-white p-5">No matching requests in your city right now.</p> : <ul className="grid gap-4 md:grid-cols-2">{data.slice(0, 6).map((request) => <li key={request.id} className="rounded-2xl bg-white p-5 shadow-sm"><strong className="text-xl text-[#B91C1C]">{request.blood_group}</strong><p className="mt-2 font-bold">{request.hospital_name}</p><p className="text-sm text-gray-600">{request.city} · {request.urgency}</p><Link to="/dashboard" className="mt-3 inline-flex min-h-11 items-center font-bold text-[#B91C1C]">View request <ArrowRight size={16} className="ml-2" aria-hidden="true" /></Link></li>)}</ul>}
      </section>
      <PublicStats />
      <section className="border-y border-gray-100 bg-gray-50 px-5 py-12 sm:px-8 sm:py-16" aria-labelledby="how-it-works">
        <div className="mx-auto max-w-6xl">
          <h2 id="how-it-works" className="text-3xl font-extrabold">How it works</h2>
          <p className="mt-3 text-gray-600">From a blood request to a conversation with a donor.</p>
          <ol className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map(({ title, description }, index) => (
              <Card as="li" key={title} className="border-gray-100 p-5 shadow-none">
                <span className="mb-4 inline-flex h-10 w-10 items-center justify-center rounded-full bg-red-600 font-bold text-white" aria-hidden="true">{index + 1}</span>
                <h3 className="font-bold">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-gray-600">{description}</p>
              </Card>
            ))}
          </ol>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-12 sm:px-8 sm:py-16" aria-labelledby="features">
        <h2 id="features" className="text-3xl font-extrabold">Built around requests and donors</h2>
        <div className="mt-8 grid gap-6 md:grid-cols-3">
          {features.map(({ icon: Icon, title, description }) => (
            <Card key={title} className="border-gray-100 p-6 shadow-none">
              <Icon size={24} className="mb-4 text-red-600" aria-hidden="true" />
              <h3 className="font-bold">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-gray-600">{description}</p>
            </Card>
          ))}
        </div>
      </section>

      <section className="px-5 pb-12 sm:px-8">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 rounded-3xl bg-red-700 p-6 text-white sm:p-10 md:flex-row md:items-center">
          <div>
            <h2 className="text-2xl font-extrabold">Ready to get started?</h2>
            <p className="mt-2 text-red-50">Use your account to request blood or become a donor.</p>
          </div>
          <Link to="/login" className={secondaryLink}>Log in / Sign up <ArrowRight size={16} aria-hidden="true" /></Link>
        </div>
      </section>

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

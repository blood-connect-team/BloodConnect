import { Link } from 'react-router-dom';
import { ArrowRight, Droplet, HeartHandshake, LayoutDashboard, ShieldCheck } from 'lucide-react';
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

const primaryLink = 'inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-red-700 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-red-600';
const secondaryLink = 'inline-flex items-center justify-center gap-2 rounded-xl border border-red-200 bg-white px-5 py-3 text-sm font-bold text-red-700 transition-colors hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-red-600';

export default function Landing() {
  return (
    <div className="bg-white text-gray-900">
      <section className="mx-auto grid max-w-6xl items-center gap-10 px-5 py-12 sm:px-8 sm:py-20 lg:grid-cols-2">
        <div>
          <p className="mb-4 text-sm font-bold uppercase tracking-wide text-red-700">Starting with Karachi</p>
          <h1 className="text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl">
            Connect a blood request with <span className="text-red-600">someone who can help.</span>
          </h1>
          <p className="mt-5 max-w-xl text-base leading-relaxed text-gray-600">
            Request blood for yourself or someone you care about, or register as a voluntary donor.
            Our initial launch is focused on Karachi.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link to="/request" className={primaryLink}>Request blood <ArrowRight size={16} aria-hidden="true" /></Link>
            <Link to="/register" className={secondaryLink}>Become a donor</Link>
          </div>
          <p className="mt-5 text-sm leading-relaxed text-gray-600">
            Donor responses and arrival times are not guaranteed. Contact your hospital directly for urgent medical care.
          </p>
        </div>
        <div className="rounded-3xl border border-red-100 bg-red-50 p-6 sm:p-8">
          <HeartHandshake size={40} className="mb-5 text-red-600" aria-hidden="true" />
          <h2 className="text-2xl font-extrabold">One account. Two ways to help.</h2>
          <div className="mt-6 space-y-5">
            <Card className="border-0 p-5 shadow-none">
              <h3 className="font-bold">Need blood?</h3>
              <p className="mt-2 text-sm leading-relaxed text-gray-600">Create a request and follow it in My requests. You do not need a donor profile.</p>
            </Card>
            <Card className="border-0 p-5 shadow-none">
              <h3 className="font-bold">Want to donate?</h3>
              <p className="mt-2 text-sm leading-relaxed text-gray-600">Add your donor profile to see matching requests. You can still create requests with the same account.</p>
            </Card>
          </div>
        </div>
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
    </div>
  );
}

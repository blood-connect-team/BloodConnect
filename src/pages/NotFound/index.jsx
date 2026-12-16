import { Link } from 'react-router-dom';
import { MapPinOff } from 'lucide-react';

export default function NotFound() {
  const linkClass = 'rounded-xl border border-gray-200 bg-white px-5 py-3 text-sm font-bold text-gray-700 hover:bg-gray-50 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-red-600';

  return (
    <section className="mx-auto flex min-h-[60vh] max-w-2xl flex-col items-center justify-center px-5 py-12 text-center" aria-labelledby="not-found-title">
      <MapPinOff size={44} className="mb-5 text-red-600" aria-hidden="true" />
      <p className="mb-3 text-sm font-bold uppercase tracking-wide text-red-700">404 · Page not found</p>
      <h1 id="not-found-title" className="text-3xl font-extrabold text-gray-900 sm:text-4xl">We could not find this page</h1>
      <p className="mt-4 max-w-md text-base leading-relaxed text-gray-600">The link may be out of date, or the page may have moved. Choose where you would like to go next.</p>
      <nav aria-label="Page recovery" className="mt-8 flex flex-wrap justify-center gap-3">
        <Link to="/" className={linkClass}>Go home</Link>
        <Link to="/register" className={linkClass}>Register as a donor</Link>
        <Link to="/request" className={linkClass}>Request blood</Link>
      </nav>
    </section>
  );
}

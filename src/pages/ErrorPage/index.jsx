import { Link } from 'react-router-dom';
import { CircleAlert, RefreshCw } from 'lucide-react';
import { Button } from '../../components/common/Button';
import { Logo } from '../../components/common/Logo';

/** Keep this fallback independent of Auth and the normal layout, which may have failed. */
export default function ErrorPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-gray-50 px-5 py-12 text-center" aria-labelledby="error-title">
      <Link to="/" reloadDocument className="mb-10 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-red-600"><Logo variant="compact" /></Link>
      <div role="alert" className="flex max-w-lg flex-col items-center">
        <CircleAlert size={44} className="mb-5 text-red-600" aria-hidden="true" />
        <h1 id="error-title" className="text-3xl font-extrabold text-gray-900 sm:text-4xl">Something went wrong</h1>
        <p className="mt-4 text-base leading-relaxed text-gray-600">We could not load this page. Try reloading it, or return to the home page.</p>
      </div>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Button onClick={() => window.location.reload()} className="gap-2 px-5 py-3"><RefreshCw size={16} aria-hidden="true" />Reload page</Button>
        <Link to="/" reloadDocument className="rounded-md border border-gray-200 bg-white px-5 py-3 text-sm font-bold text-gray-700 hover:bg-gray-100 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-red-600">Go home</Link>
      </div>
    </main>
  );
}

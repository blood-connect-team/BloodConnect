import { useCallback } from 'react';
import { useAsyncResource } from '../../app/hooks/useAsyncResource';
import { getPublicStats } from '../../services/statistics';

export function PublicStats() {
  const load = useCallback(() => getPublicStats(), []);
  const { data, error } = useAsyncResource('public-stats', load);
  if (error || !data || data.donor_count < 10 || data.fulfilled_count < 10) return null;
  return <section aria-label="Blood Connect statistics" className="mx-auto grid max-w-6xl gap-4 px-5 py-8 sm:grid-cols-2 sm:px-8">
    <div className="rounded-2xl bg-red-50 p-5"><strong className="text-2xl text-red-700">{data.donor_count}</strong><p>Registered donors</p></div>
    <div className="rounded-2xl bg-red-50 p-5"><strong className="text-2xl text-red-700">{data.fulfilled_count}</strong><p>Fulfilled requests</p></div>
  </section>;
}

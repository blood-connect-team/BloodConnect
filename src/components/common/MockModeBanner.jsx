import { useEffect, useState } from 'react';
import { isMockDataMode } from '../../lib/dataSource';
import { mockStore } from '../../services/mockStore';

export function MockModeBanner() {
  const [snap, setSnap] = useState(() => mockStore.getSnapshot());

  useEffect(() => {
    if (!isMockDataMode) return undefined;
    return mockStore.subscribeState(setSnap);
  }, []);

  if (!isMockDataMode) return null;

  return (
    <div role="region" aria-label="Development mock mode controls" className="border-b border-amber-300 bg-amber-50 px-4 py-2 text-xs text-amber-950">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
        <p className="font-bold">
          DEV MOCK MODE — Synthetic data only. No real network requests or alerts are sent.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1 font-semibold">
            Account:
            <select
              aria-label="Mock account preset"
              value={snap.preset}
              onChange={(e) => mockStore.setPreset(e.target.value)}
              className="rounded border border-amber-300 bg-white px-2 py-1 text-xs"
            >
              <option value="donor">Donor</option>
              <option value="requester">Requester</option>
              <option value="signed_out">Signed out</option>
            </select>
          </label>
          <label className="inline-flex items-center gap-1 font-semibold">
            Scenario:
            <select
              aria-label="Mock data scenario"
              value={snap.scenario}
              onChange={(e) => mockStore.setScenario(e.target.value)}
              className="rounded border border-amber-300 bg-white px-2 py-1 text-xs"
            >
              <option value="success">Success</option>
              <option value="empty">Empty</option>
              <option value="error">Error</option>
            </select>
          </label>
        </div>
      </div>
    </div>
  );
}

import { ShieldAlert } from 'lucide-react';

export function SafetyNotice() {
  return (
    <aside aria-label="Payment safety" className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-left text-sm text-amber-950">
      <ShieldAlert size={20} className="mt-0.5 shrink-0" aria-hidden="true" />
      <p><strong>Payment safety.</strong> Never pay or send money for a blood donation through Blood Connect. If someone asks for money, stop contact and report the request when reporting is available.</p>
    </aside>
  );
}

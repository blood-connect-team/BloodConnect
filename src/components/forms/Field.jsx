import { AlertCircle } from 'lucide-react';
import { cn } from '../../utils/cn';

export function Field({ id, label, icon: Icon, error, hint, children, className }) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <label htmlFor={id} className="text-sm font-bold text-gray-700">{label}</label>
      <div className="relative">
        {Icon && <Icon size={18} className="absolute left-3.5 top-3.5 text-gray-400 pointer-events-none" aria-hidden="true" />}
        {children}
      </div>
      {hint && !error && <p className="text-xs text-gray-500">{hint}</p>}
      {error && <p id={`${id}-error`} role="alert" className="text-xs text-red-700 font-medium flex items-center gap-1"><AlertCircle size={12} aria-hidden="true" /> {error}</p>}
    </div>
  );
}

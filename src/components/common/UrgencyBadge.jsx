import { cn } from '../../utils/cn';

const styles = {
  critical: 'bg-red-100 text-red-700',
  high: 'bg-orange-100 text-orange-700',
  normal: 'bg-yellow-100 text-yellow-800',
};

export function UrgencyBadge({ urgency }) {
  if (!styles[urgency]) return null;
  return <span className={cn('rounded-full px-2 py-0.5 text-xs font-bold capitalize', styles[urgency])}>{urgency}</span>;
}

import { cn } from '../../utils/cn';

export function Card({ as: Component = 'div', className, children, ...props }) {
  return (
    <Component className={cn('rounded-2xl border border-gray-200 bg-white text-gray-950 shadow-sm', className)} {...props}>
      {children}
    </Component>
  );
}

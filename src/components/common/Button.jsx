import { cn } from '../../utils/cn';

export function Button({ className, variant = 'primary', size = 'md', children, isLoading, ...props }) {
  const baseStyles = 'inline-flex items-center justify-center rounded-md font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-red disabled:pointer-events-none disabled:opacity-50';
  
  const variants = {
    primary: 'bg-brand-red text-white hover:bg-red-700 shadow-sm',
    secondary: 'bg-brand-soft-red text-brand-red hover:bg-red-200',
    outline: 'border border-gray-300 bg-transparent hover:bg-gray-100 text-gray-900',
    ghost: 'hover:bg-gray-100 hover:text-gray-900 text-gray-700',
  };

  const sizes = {
    sm: 'h-8 px-3 text-xs',
    md: 'h-10 px-4 py-2 text-sm',
    lg: 'h-12 px-8 text-base',
    icon: 'h-10 w-10',
  };

  return (
    <button
      className={cn(baseStyles, variants[variant], sizes[size], isLoading && 'relative overflow-hidden', className)}
      disabled={isLoading || props.disabled}
      aria-busy={isLoading || undefined}
      {...props}
    >
      {isLoading ? (
        <span aria-hidden="true" className="absolute inset-x-3 bottom-1 h-1 animate-pulse rounded-full bg-current opacity-40 motion-reduce:animate-none" />
      ) : null}
      {children}
    </button>
  );
}

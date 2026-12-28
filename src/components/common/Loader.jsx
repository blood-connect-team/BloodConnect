import { cn } from '../../utils/cn';

export function Loader({ className, variant = 'page', label = 'Loading page' }) {
  const form = variant === 'form';
  return <div role="status" aria-label={label} className={cn('mx-auto w-full p-4', form ? 'max-w-lg' : 'max-w-5xl', className)}>
    <span className="sr-only">{label}…</span>
    <div aria-hidden="true" className="animate-pulse space-y-5 rounded-3xl border border-[#ded9d5] bg-[#faf9f8] p-6 motion-reduce:animate-none">
      <div className="h-7 w-2/5 rounded-lg bg-[#e5dcd7]" />
      <div className="h-4 w-3/5 rounded-md bg-[#eee7e2]" />
      {form ? <>
        {[0, 1].map((row) => <div key={row} className="space-y-2">
          <div className="h-3 w-24 rounded bg-[#e5dcd7]" />
          <div className="h-12 w-full rounded-xl bg-[#eee7e2]" />
        </div>)}
        <div className="h-12 w-full rounded-2xl bg-[#e5dcd7]" />
      </> : <div className="grid gap-4 sm:grid-cols-2">
        {[0, 1, 2, 3].map((row) => <div key={row} className="h-24 rounded-2xl bg-[#eee7e2]" />)}
      </div>}
    </div>
  </div>;
}

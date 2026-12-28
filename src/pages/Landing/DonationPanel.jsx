import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, HeartHandshake, X } from 'lucide-react';
import { UrgencyBadge } from '../../components/common/UrgencyBadge';

export function DonationPanel({ donor, user, data, status, error, refresh, onOpen }) {
  const dialog = useRef(null);
  const [visible, setVisible] = useState(false);
  const close = () => dialog.current?.close();
  const open = () => { dialog.current?.showModal(); setVisible(true); onOpen?.(); };
  return <>
    <button type="button" onClick={open} aria-haspopup="dialog"
      className="flex min-h-24 w-full items-center gap-3 rounded-3xl border border-[#FFB4AB] bg-[#FFEDEA] p-4 text-left text-[#450A0A] shadow-sm transition-colors hover:bg-[#FCE8E5] sm:p-5">
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-[#B91C1C]/10"><HeartHandshake aria-hidden="true" /></span>
      <span className="min-w-0 flex-1"><strong className="block text-lg">Donate Blood</strong><span lang="ur" dir="rtl" className="home-action-urdu text-sm">میں خون دینا چاہتا ہوں</span><span className="block text-sm">Help someone nearby.</span></span>
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#B91C1C]/10"><ArrowRight aria-hidden="true" /></span>
    </button>
    <dialog ref={dialog} onClose={() => setVisible(false)} aria-labelledby="donation-panel-title"
      className="fixed inset-x-0 bottom-0 top-auto m-0 max-h-[85dvh] w-full max-w-none overflow-y-auto rounded-t-3xl border border-[#E5E2DF] bg-[#F7F3F0] p-5 text-[#450A0A] shadow-xl backdrop:bg-black/40 md:inset-0 md:m-auto md:max-w-lg md:rounded-3xl">
      {visible && <><div className="mb-4 flex items-center justify-between gap-3">
        <h2 id="donation-panel-title" className="text-2xl font-extrabold">Donate Blood</h2>
        <button type="button" aria-label="Close donation panel" onClick={close} className="grid h-11 w-11 place-items-center rounded-full bg-white"><X /></button>
      </div>
      {!donor ? <div className="space-y-3">
        <p>Create a donor profile to find matching requests.</p>
        <Link onClick={close} to={user ? '/register' : '/login?next=%2Fregister'} className="inline-flex min-h-11 items-center rounded-xl bg-red-700 px-4 font-bold text-white">{user ? 'Register as donor' : 'Log in to continue'}</Link>
      </div> : <div className="space-y-4">
        <p>Your donor profile · {donor.blood_group ?? 'Blood group not set'} · {donor.cities?.name ?? 'Karachi'}</p>
        <Link onClick={close} to="/profile?tab=settings" className="font-bold text-red-700 underline">Manage donor availability</Link>
        <h3 className="text-lg font-bold">Matching requests</h3>
        {status === 'loading' ? <p role="status">Loading requests…</p> : error ? <p role="alert">{error} <button type="button" onClick={refresh} className="font-bold underline">Retry</button></p>
          : !data?.length ? <p className="rounded-xl bg-white p-4">No matching requests right now. Check your availability or try again later.</p>
            : <ul className="grid gap-3">{data.map((request) => <li key={request.id} className="space-y-2 rounded-xl bg-white p-4">
              <div className="flex items-center justify-between gap-2"><strong>{request.hospital_name}</strong><UrgencyBadge urgency={request.urgency} /></div>
              <p>{request.blood_group} · {request.city} · {request.units_needed} {request.units_needed === 1 ? 'unit' : 'units'}</p>
              <Link onClick={close} to={'/dashboard/incoming/' + encodeURIComponent(request.id)} className="inline-flex min-h-11 items-center font-bold text-red-700 underline">View Request</Link>
            </li>)}</ul>}
      </div>}</>}
    </dialog>
  </>;
}

import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Building2, Clock, Droplet, MapPin, Plus, RefreshCw, UserPlus } from 'lucide-react';
import { useAuth } from '../../app/providers/auth-context';
import { useAsyncResource } from '../../app/hooks/useAsyncResource';
import { setAvailability } from '../../services/profile';
import {
  getMatchingRequests,
  setMyResponse,
} from '../../services/requests';
import { RequestContacts } from './RequestContacts';
import { HospitalDirections } from './HospitalDirections';
import { ReportRequest } from './ReportRequest';
import { PushSettings } from './PushSettings';
import { EmailSettings } from './EmailSettings';
import { DonationStatus } from './DonationStatus';
import { SafetyNotice } from '../../components/common/SafetyNotice';
import { Card } from '../../components/common/Card';
import { UrgencyBadge } from '../../components/common/UrgencyBadge';
import { isFutureDay } from '../../utils/donorAvailability';
import { formatBloodComponent } from '../../services/request-options';
import MyRequests from '../MyRequests';

const formatDate = (iso) =>
  iso ? new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';

function Section({ title, action, children }) {
  return (
    <Card as="section" className="rounded-3xl border-gray-100 p-5 sm:p-6">
      <div className="flex items-center justify-between gap-3 mb-4">
        <h2 className="text-lg font-extrabold text-gray-900">{title}</h2>
        {action}
      </div>
      {children}
    </Card>
  );
}

function Empty({ children }) {
  return <p className="text-sm text-gray-500 py-6 text-center">{children}</p>;
}

export default function Dashboard() {
  const { user, profile, donor, refreshProfile } = useAuth();
  const [busyId, setBusyId] = useState(null);
  const [now, setNow] = useState(() => Date.now());
  const [contactVersion, setContactVersion] = useState(0);
  const [pausePrompt, setPausePrompt] = useState(false);

  const hasDonor = Boolean(donor);
  const fetchAll = useCallback(
    () => hasDonor ? getMatchingRequests() : Promise.resolve([]),
    [hasDonor],
  );

  const { data: matching, status, error, refresh: load } = useAsyncResource(
    `${user.id}/${hasDonor}`, fetchAll, 10000,
  );

  useEffect(() => {
    const clock = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(clock);
  }, []);

  const respond = async (req, status) => {
    const message = status === 'accepted'
      ? 'Confirm you can help with this request? Your name and phone will be shared with the requester, and you can see their contact. Withdrawal or request closure removes future app access, but cannot erase numbers already saved. The hospital decides donation suitability.'
      : 'Withdraw from this request? Future contact access will stop for both sides. Numbers already saved cannot be erased.';
    if (!window.confirm(message)) return;
    setBusyId(req.id);
    try {
      await setMyResponse(user.id, req.id, status, Boolean(req.my_response));
      setPausePrompt(status === 'accepted');
      setContactVersion((version) => version + 1);
      toast.success(status === 'accepted' ? 'Thank you! The requester can now see your contact.' : 'You have withdrawn.');
      load();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusyId(null);
    }
  };

  const toggleAvailable = async () => {
    try {
      await setAvailability(user.id, !donor.available);
      await refreshProfile();
      load();
      toast.success(donor.available ? 'You will not see new requests.'
        : isFutureDay(donor.available_from) ? 'Availability is on. Your date pause remains active.' : 'You are available again.');
    } catch (e) {
      toast.error(e.message);
    }
  };

  const visibleRequests = matching?.filter((req) => new Date(req.expires_at).getTime() > now) ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-gray-900">Hi, {profile?.full_name?.split(' ')[0] || 'there'}</h1>
          <p className="text-sm text-gray-500">
            {donor ? (
              <>Donor · <strong>{donor.blood_group}</strong> · {donor.cities?.name}{donor.area ? `, ${donor.area}` : ''}</>
            ) : (
              'You are not registered as a donor.'
            )}
          </p>
        </div>
        <div className="flex gap-2">
          <Link to="/register" className="inline-flex items-center rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm font-bold text-gray-700">Edit profile</Link>
          <button type="button" onClick={load} disabled={status === 'loading'} className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm font-bold text-gray-700 disabled:text-gray-400">
            <RefreshCw size={14} aria-hidden="true" /> Refresh
          </button>
          <Link to="/request" className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3 py-2 text-sm font-bold text-white hover:bg-red-700">
            <Plus size={14} aria-hidden="true" /> New request
          </Link>
        </div>
      </div>

      <PushSettings />
      {pausePrompt && <div role="status" className="rounded-2xl border border-red-100 bg-red-50 p-4 text-sm text-gray-700">
        <p>You can pause new requests if you need a break. Your existing acceptance will remain active.</p>
        <Link to="/register#reg-availableFrom" className="mt-2 inline-block font-bold text-red-700 underline">Choose a pause date</Link>
        <button type="button" onClick={() => setPausePrompt(false)} className="ml-4 font-bold text-gray-600">Dismiss</button>
      </div>}
      {error && <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>}

      {donor ? (
        <>
        <EmailSettings
          userId={user.id}
          enabled={donor.notify_email}
          quietHoursEnabled={donor.quiet_hours_enabled}
          quietHoursStart={donor.quiet_hours_start}
          quietHoursEnd={donor.quiet_hours_end}
          refreshProfile={refreshProfile}
        />
        <label className="flex items-center justify-between rounded-2xl border border-gray-100 bg-white p-4 cursor-pointer">
          <span>
            <span className="block text-sm font-bold text-gray-900">Available for emergencies</span>
            <span className="block text-xs text-gray-500">{isFutureDay(donor.available_from)
              ? `New matches are paused until ${donor.available_from}. Existing acceptances remain.`
              : 'When off, you are not matched to new requests.'}</span>
          </span>
          <input id="donor-available" type="checkbox" role="switch" checked={donor.available} onChange={toggleAvailable} className="h-5 w-5 accent-red-600" />
        </label>
        <div className="flex flex-wrap gap-4">
          <Link to="/dashboard/history" className="inline-block text-sm font-bold text-red-700 underline">My response history</Link>
          <Link to="/register#donor-area-pin" className="inline-block text-sm font-bold text-red-700 underline">Manage approximate donor area</Link>
          <Link to="/register#reg-availableFrom" className="inline-block text-sm font-bold text-red-700 underline">Set a pause date</Link>
        </div>
        <DonationStatus userId={user.id} />
        </>
      ) : (
        <div className="space-y-3">
          <Link to="/register" className="flex items-center gap-3 rounded-2xl border border-red-100 bg-red-50 p-4">
            <UserPlus className="text-red-600" aria-hidden="true" />
            <span className="text-sm text-gray-800"><strong>Become a donor.</strong> Add your blood group and city to see matching requests.</span>
          </Link>
          <p className="rounded-2xl border border-gray-100 bg-white p-4 text-xs text-gray-600">
            Requester-only accounts do not receive email alerts. Your request updates appear in My Requests below.
          </p>
        </div>
      )}

      {donor && (
        <Section title="Requests that match you">
          <div className="mb-4"><SafetyNotice /></div>
          <p className="mb-4 text-xs text-gray-500">Updates every 10 seconds. These are matching requests, not email or WhatsApp alerts. Accepted requests stay here when you turn availability off.</p>
          {error ? <button type="button" onClick={load} className="text-sm font-bold text-red-700 underline">Retry matching requests</button> : matching === null ? (
            <Empty>Loading…</Empty>
          ) : visibleRequests.length === 0 ? (
            <Empty>No open requests for {donor.blood_group} in {donor.cities?.name} right now.</Empty>
          ) : (
            <ul className="space-y-3">
              {visibleRequests.map((req) => {
                const accepted = req.my_response === 'accepted' || req.my_response === 'donated';
                return (
                  <li key={req.id} className="rounded-2xl border border-gray-100 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="inline-flex items-center gap-1 text-lg font-extrabold text-red-600"><Droplet size={16} aria-hidden="true" /> {req.blood_group}</span>
                          <UrgencyBadge urgency={req.urgency} />
                          <span className="text-xs text-gray-500">{formatBloodComponent(req.blood_component)} · {req.units_needed} unit{req.units_needed > 1 ? 's' : ''}</span>
                        </div>
                        <p className="flex items-center gap-1 text-sm text-gray-700"><Building2 size={14} aria-hidden="true" /> {req.hospital_name}</p>
                        <p className="flex items-center gap-1 text-xs text-gray-500"><MapPin size={12} aria-hidden="true" /> {req.city} · <Clock size={12} aria-hidden="true" /> expires {formatDate(req.expires_at)}</p>
                        <Link to={`/dashboard/incoming/${req.id}`} className="inline-block text-sm font-bold text-red-700 underline">View request details</Link>
                      </div>
                      {accepted ? (
                        <button type="button" disabled={busyId === req.id} onClick={() => respond(req, 'withdrawn')} className="rounded-xl border border-gray-200 px-3 py-2 text-sm font-bold text-gray-700">
                          Withdraw
                        </button>
                      ) : (
                        <button type="button" disabled={busyId === req.id} onClick={() => respond(req, 'accepted')} className="rounded-xl bg-red-600 px-3 py-2 text-sm font-bold text-white hover:bg-red-700 disabled:bg-gray-400">
                          I can donate
                        </button>
                      )}
                    </div>
                    {req.notes && <p className="mt-3 whitespace-pre-wrap break-words text-sm text-gray-600">{req.notes}</p>}
                    {accepted && <RequestContacts key={`${req.id}/${contactVersion}`} requestId={req.id} intro="Contact the requester to arrange the donation:" />}
                    {accepted && <HospitalDirections requestId={req.id} />}
                    <ReportRequest userId={user.id} requestId={req.id} />
                  </li>
                );
              })}
            </ul>
          )}
        </Section>
      )}

      <MyRequests embedded />
    </div>
  );
}

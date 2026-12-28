import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronDown, History, Home, Inbox, Pencil, Settings, UserRound } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../../app/providers/auth-context';
import { Logo } from '../../components/common/Logo';
import { saveDonor } from '../../services/profile';
import { isFutureDay } from '../../utils/donorAvailability';
import { EmailSettings } from '../Dashboard/EmailSettings';
import { PushSettings } from '../Dashboard/PushSettings';
import { DonationStatus } from '../Dashboard/DonationStatus';
import { DeleteAccount } from '../Register/DeleteAccount';
import { DonorAreaPin } from '../Register/DonorAreaPin';
import './profile.css';

function Urdu({ children }) {
  return <span className="profile-urdu" lang="ur" dir="rtl" aria-hidden="true">{children}</span>;
}

function ProfileNav() {
  const links = [
    { to: '/home', label: 'Home', icon: Home },
    { to: '/dashboard/requests', label: 'My Activity', icon: History },
    { to: '/profile', label: 'Profile', icon: UserRound },
  ];
  return <nav className="profile-nav" aria-label="Main navigation">
    {links.map(({ to, label, icon: Icon }) => <Link key={to} to={to} aria-current={label === 'Profile' ? 'page' : undefined}>
      <Icon size={17} aria-hidden="true" />{label}
    </Link>)}
  </nav>;
}

function SettingsPanel({ title, subtitle, children }) {
  return <details className="profile-panel">
    <summary><span><strong>{title}</strong><Urdu>{subtitle}</Urdu></span><ChevronDown size={18} aria-hidden="true" /></summary>
    <div className="profile-panel-body">{children}</div>
  </details>;
}

function DonorSettings({ donor, userId, refreshProfile }) {
  const [available, setAvailable] = useState(donor.available);
  const [pause, setPause] = useState(isFutureDay(donor.available_from) ? donor.available_from : '');
  const [area, setArea] = useState(donor.area || '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async (event) => {
    event.preventDefault();
    if (pause && !isFutureDay(pause)) {
      setError('Choose a future pause date or clear the date.');
      document.getElementById('profile-pause')?.focus();
      return;
    }
    if (area.trim().length > 100) {
      setError('Area is too long.');
      document.getElementById('profile-area')?.focus();
      return;
    }
    setError('');
    setBusy(true);
    try {
      await saveDonor(userId, {
        bloodGroup: donor.blood_group, cityId: donor.city_id, area, available, availableFrom: pause,
        neverDonated: donor.never_donated, lastDonation: donor.last_donation_date,
      });
      await refreshProfile();
      toast.success('Donor settings saved.');
    } catch (cause) { setError(cause.message); }
    finally { setBusy(false); }
  };
  const lastDate = donor.last_donation_date;
  const history = donor.never_donated ? 'Never donated' : lastDate ? 'Last: ' + lastDate : 'Not provided';
  return <>
    <form id="profile-donor-form" className="profile-card profile-donor" onSubmit={save} noValidate>
      <div className="profile-donor-title"><div><h2>Donor Settings</h2><Urdu>عطیہ دہندہ کی ترتیبات</Urdu></div>
        <span className="profile-blood">{donor.blood_group}</span></div>
      <div className="profile-stats">
        <div><small>City &amp; Area</small><strong>{donor.cities?.name || 'City unavailable'}{area ? ' · ' + area : ''}</strong></div>
        <div><small>Donation History</small><strong>{history}</strong><small>Self-reported</small></div>
      </div>
      <label className="profile-availability">
        <span><strong>Available for Emergencies</strong><small>Receive urgent blood alerts near your area</small></span>
        <input type="checkbox" role="switch" checked={available} onChange={(e) => setAvailable(e.target.checked)} />
      </label>
      <label className="profile-field" htmlFor="profile-pause">Pause Requests Until (Optional)
        <input id="profile-pause" type="date" value={pause} onChange={(e) => setPause(e.target.value)} />
      </label>
      <label className="profile-field" htmlFor="profile-area">Neighborhood / Area (Optional)
        <input id="profile-area" value={area} maxLength={100} onChange={(e) => setArea(e.target.value)} />
        <small>Used for your profile. Matching uses your city.</small>
      </label>
      {error && <p role="alert" className="profile-error">{error}</p>}
    </form>
    <div className="profile-side">
      <SettingsPanel title="Notification Settings" subtitle="اطلاعات کی ترتیبات">
        <EmailSettings userId={userId} enabled={donor.notify_email}
          quietHoursEnabled={donor.quiet_hours_enabled} quietHoursStart={donor.quiet_hours_start}
          quietHoursEnd={donor.quiet_hours_end} refreshProfile={refreshProfile} />
      </SettingsPanel>
      <SettingsPanel title="Privacy & Contact Consent" subtitle="رازداری اور رضامندی">
        <p>Your name and phone are shared only with the requester when you accept their request.</p>
        <Link to="/register?next=/profile">Review profile and consent</Link>
        <DonorAreaPin userId={userId} />
        <Link to="/privacy">Privacy policy</Link>
      </SettingsPanel>
      <div className="profile-card profile-save">
        <button type="submit" form="profile-donor-form" disabled={busy}>{busy ? 'Saving…' : 'Save Changes'}</button>
        <details className="profile-delete"><summary>Delete Account</summary><DeleteAccount /></details>
      </div>
    </div>
  </>;
}

export default function ProfileSettings() {
  const { user, profile, donor, refreshProfile } = useAuth();
  const [params, setParams] = useSearchParams();
  const settings = params.get('tab') === 'settings';
  const selectTab = (tab) => {
    const next = new URLSearchParams(params);
    if (tab === 'settings') next.set('tab', 'settings');
    else next.delete('tab');
    setParams(next);
  };
  const initials = (profile?.full_name || '').trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
  return <div className="profile-screen">
    <header className="profile-header"><div className="profile-header-inner">
      <Link to="/home" className="profile-logo"><Logo variant="compact" /></Link>
      <ProfileNav />
      <div className="profile-header-actions"><span className="profile-mode">Donor Mode: {donor ? 'ON' : 'OFF'}</span>
        <Link to="/dashboard/inbox" className="profile-inbox" aria-label="Inbox"><Inbox size={19} /></Link></div>
    </div></header>
    <div className="profile-content">
      <div className="profile-title"><h1>My Profile</h1><Urdu>میرا پروفائل اور ترتیبات</Urdu></div>
      <div className="profile-tabs" aria-label="Profile views">
        <button type="button" aria-pressed={!settings} onClick={() => selectTab('profile')}><UserRound size={17} /> My Profile</button>
        <button type="button" aria-pressed={settings} onClick={() => selectTab('settings')}><Settings size={17} /> Settings</button>
      </div>
      <div hidden={settings} className="profile-overview">
        <div className="profile-main">
          <section className="profile-card profile-identity">
            <span className="profile-avatar">{initials || '—'}</span>
            <div><h2>{profile?.full_name || 'Your profile'}</h2><p>{user.email}</p><small>{profile?.phone}</small></div>
            <Link to="/register?next=/profile" className="profile-edit"><Pencil size={15} aria-hidden="true" /> Edit Profile</Link>
          </section>
          {donor ? <>
            <section className="profile-card">
              <div className="profile-donor-title"><h2>Donor Profile</h2><span className="profile-blood">{donor.blood_group}</span></div>
              <div className="profile-stats">
                <div><small>City &amp; Area</small><strong>{donor.cities?.name || 'City unavailable'}{donor.area ? ' · ' + donor.area : ''}</strong></div>
                <div><small>Availability</small><strong>{donor.available ? 'On' : 'Off'}</strong></div>
              </div>
              <button type="button" className="profile-edit" onClick={() => selectTab('settings')}>Manage settings</button>
            </section>
            <DonationStatus userId={user.id} />
          </> : <section className="profile-card"><h2>Become a blood donor</h2>
            <p>Register to receive matching requests in your city.</p><Link to="/register?next=/profile">Register as donor</Link></section>}
        </div>
      </div>
      <div hidden={!settings} className="profile-settings-panel">
        <div className="profile-grid">
          {donor && <DonorSettings key={user.id} userId={user.id} donor={donor} refreshProfile={refreshProfile} />}
          <div className={donor ? 'profile-device' : 'profile-main'}><PushSettings />
            {!donor && <section className="profile-card"><h2>Privacy &amp; Account</h2>
              <Link to="/privacy">Privacy policy</Link><DeleteAccount /></section>}
          </div>
        </div>
      </div>
    </div>
  </div>;
}

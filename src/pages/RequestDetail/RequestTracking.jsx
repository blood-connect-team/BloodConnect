import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Check, Flag, Headset, Home, HandHeart, Search, Users } from 'lucide-react';
import { Logo } from '../../components/common/Logo';
import { RequestContacts } from '../Dashboard/RequestContacts';
import './tracking.css';

function Subtitle({ children }) {
  return <span className="tracking-urdu" lang="ur" dir="rtl">{children}</span>;
}

function timeText(value) {
  const date = new Date(value);
  return value && Number.isFinite(date.getTime()) ? date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '';
}

function Timeline({ request, active, count }) {
  const matched = active && count > 0;
  const fulfilled = request.status === 'fulfilled';
  const steps = [
    { title: 'Submitted', text: 'Request saved to the network', icon: Check, state: 'done', time: timeText(request.created_at) },
    { title: 'Finding Donors', text: active ? 'Looking for matching available donors' : 'Request is closed to matching', icon: Search, state: active && !matched ? 'current' : 'done' },
    { title: 'Donor Matched', text: matched ? `${count} donor acceptance${count === 1 ? '' : 's'} shared` : active ? 'Awaiting a donor response' : 'No active contacts available', icon: Users, state: matched ? 'current' : 'pending' },
    { title: 'Completed', text: fulfilled ? 'Marked fulfilled by requester' : 'Donation must be confirmed by the hospital', icon: Flag, state: fulfilled ? 'done' : 'pending' },
  ];
  return <section className="tracking-card tracking-timeline">
    <div className="tracking-section-title"><h2>Request Timeline</h2><span>{fulfilled ? 'Fulfilled' : active ? 'Active request' : request.status === 'active' ? 'Expired' : request.status}</span></div>
    <ol>{steps.map(({ title, text, icon: Icon, state, time }) => <li key={title} className={`tracking-step ${state}`}>
      <span className="tracking-step-icon"><Icon size={17} aria-hidden="true" /></span>
      <div className="tracking-step-text"><strong>{title}</strong><p>{text}</p></div>
      <span className="tracking-step-state">{time || (state === 'current' ? 'Active' : state === 'pending' ? 'Pending' : '')}</span>
    </li>)}</ol>
  </section>;
}

export function RequestTracking({ request, active, children }) {
  const [count, setCount] = useState(null);
  const matched = active && count > 0;
  const urgency = request.urgency ? request.urgency[0].toUpperCase() + request.urgency.slice(1) : '';
  return <div className="tracking-screen">
    <header className="tracking-header"><div className="tracking-header-inner">
      <Link className="tracking-back" to="/dashboard/requests" aria-label="Back to My requests"><ArrowLeft size={21} /></Link>
      <div><h1>Track Blood Request</h1><Subtitle>اپنی درخواست کا اسٹیٹس دیکھیں</Subtitle></div>
      <div className="tracking-brand"><Logo variant="compact" /></div>
    </div></header>
    <div className="tracking-grid">
      <div className="tracking-primary">
        <section className="tracking-card tracking-summary" aria-label="Request summary">
          <div className="tracking-summary-top">
            <span className="tracking-group">{request.blood_group}</span>
            <div className="tracking-summary-text"><h2>{request.hospital_name}</h2>
              <p><span title={request.id}>ID: {String(request.id).slice(0, 8).toUpperCase()}</span> · {request.cities?.name || 'City unavailable'} · {request.units_needed} {request.units_needed === 1 ? 'Unit' : 'Units'}</p>
            </div>
            {urgency && <span className="tracking-badge">{urgency}</span>}
          </div>
          <div className="tracking-match-banner">
            <span className="tracking-match-icon"><HandHeart size={20} aria-hidden="true" /></span>
            <div><strong>{matched ? 'Donor Matched' : active ? 'Finding Donors' : 'Request Closed'}</strong>
              <Subtitle>{matched ? 'خون دینے والے کے جوابات مل گئے ہیں' : active ? 'خون دینے والوں کی تلاش جاری ہے' : 'درخواست بند ہو گئی ہے'}</Subtitle>
            </div>
            {matched && <span>{count} accepted</span>}
          </div>
        </section>
        <Timeline request={request} active={active} count={count} />
        {children}
      </div>
      <aside className="tracking-secondary">
        <div className="tracking-section-title"><div><h2>Donor Matches</h2><Subtitle>خون دینے والوں کے جوابات</Subtitle></div>
          {active && count !== null && <span className="tracking-badge">{count} accepted</span>}
        </div>
        {active ? <RequestContacts requestId={request.id} targetUnits={request.units_needed} tracking onCountChange={setCount} />
          : <p className="tracking-empty">Donor contacts are unavailable for closed requests.</p>}
        <details className="tracking-support"><summary><Headset size={18} /> Contact Support</summary>
          <p>For urgent medical care, contact your hospital directly. A public support contact is not available yet.</p>
          <Link to="/privacy">Privacy information</Link>
        </details>
        <Link className="tracking-home" to="/home"><Home size={18} /> Back to Home</Link>
      </aside>
    </div>
  </div>;
}

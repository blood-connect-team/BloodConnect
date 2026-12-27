import { Link } from 'react-router-dom';
import { Check, ScanSearch } from 'lucide-react';
import { Logo } from '../../components/common/Logo';
import { SafetyNotice } from '../../components/common/SafetyNotice';
import { notificationSummary } from '../../utils/notificationResult';
import { URGENCY_LEVELS } from '../../services/request-options';
import './success.css';

export function RequestResult({ result, onNewRequest }) {
  const { summary } = result;
  const urgency = URGENCY_LEVELS.find((level) => level.id === summary?.urgency)?.label;
  const units = Number(summary?.units);
  const unitText = `${units} ${units === 1 ? 'Unit' : 'Units'}`;
  const shortId = String(result.id).slice(0, 8).toUpperCase();
  const messages = notificationSummary(result);

  return (
    <div className="success-screen">
      <header className="success-header">
        <div className="success-header-inner"><Link to="/home" aria-label="BloodConnect Home"><Logo variant="compact" /></Link></div>
      </header>
      <div className="success-main">
        <div className="success-content">
          <div className="success-hero" role="status">
            <span className="success-check"><Check size={34} strokeWidth={2.5} aria-hidden="true" /></span>
            <h1>Blood Request Submitted</h1>
            <p lang="ur" dir="rtl">خون کی درخواست جمع ہو گئی ہے</p>
          </div>
          {summary && <section className="success-card" aria-label="Submitted request summary">
            <div className="success-card-top">
              <span className="success-group">{summary.bloodGroup}</span>
              <div className="success-card-description">
                <h2>{summary.hospital}</h2>
                <p>{summary.city || 'City unavailable'} · {unitText}</p>
              </div>
            </div>
            <div className="success-card-bottom">
              {urgency && <span className="success-urgency">{urgency}</span>}
              <span className="success-id">Request ID <strong title={String(result.id)}>{shortId}</strong></span>
            </div>
          </section>}
          <div className="success-actions">
            <Link className="success-home" to="/home">Back to Home</Link>
            <Link className="success-track" to={`/dashboard/requests/${result.id}`}><ScanSearch size={19} aria-hidden="true" /> Track Request</Link>
          </div>
          <p className="success-status">{messages[0]}</p>
          <details className="success-details">
            <summary>Request and notification details</summary>
            <p>Full request ID: <span className="success-full-id">{result.id}</span></p>
            {messages.slice(1).map((message) => <p key={message}>{message}</p>)}
            <p>When a donor accepts, their name and phone appear on your dashboard. Only donors who accept share their contact details.</p>
            <p>Acceptances count toward the contact target. They do not confirm donated units. The hospital confirms the donation.</p>
            <SafetyNotice />
            <div className="success-extra-actions">
              <Link to="/dashboard/requests">My requests</Link>
              <button type="button" onClick={onNewRequest}>New request</button>
            </div>
          </details>
        </div>
      </div>
    </div>
  );
}

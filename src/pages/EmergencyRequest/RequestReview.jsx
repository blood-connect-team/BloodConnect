import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, BellRing, CheckCircle2, Clock3, FileText, HandHeart, Hospital, MapPin, Pencil } from 'lucide-react';
import { Button } from '../../components/common/Button';
import { SafetyNotice } from '../../components/common/SafetyNotice';
import { TurnstileChallenge } from '../../components/forms/TurnstileChallenge';
import { isMockDataMode } from '../../lib/dataSource';
import { BLOOD_COMPONENTS, URGENCY_LEVELS } from '../../services/requests';
import './review.css';

function Subtitle({ children }) {
  return <span className="review-urdu" lang="ur" dir="rtl">{children}</span>;
}

function Detail({ icon: Icon, title, children, neutral = false }) {
  return (
    <div className="review-detail">
      <span className={`review-icon ${neutral ? 'review-icon-neutral' : ''}`}><Icon size={18} aria-hidden="true" /></span>
      <div className="review-detail-text"><span className="review-label">{title}</span><div>{children}</div></div>
    </div>
  );
}

function deadlineText(value) {
  if (!value) return 'Not specified';
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date)
    : 'Not specified';
}

export function RequestReview({ form, cities, onEdit, onConfirm, similar, submitting, turnstileToken, challengeKey, onTokenChange }) {
  const heading = useRef(null);
  useEffect(() => { heading.current?.focus(); }, []);
  const city = cities.find((item) => String(item.id) === String(form.cityId))?.name ?? 'Not specified';
  const urgency = URGENCY_LEVELS.find((item) => item.id === form.urgency)?.label;
  const component = BLOOD_COMPONENTS.find((item) => item.id === form.bloodComponent)?.label;
  const phoneSuffix = form.contactPhone.replace(/\D/g, '').slice(-4);

  return (
    <div className="review-screen">
      <header className="review-header">
        <div className="review-header-inner">
          <button type="button" className="review-back" onClick={onEdit} disabled={submitting} aria-label="Back to edit details"><ArrowLeft size={21} /></button>
          <div><h1 ref={heading} tabIndex={-1}>Review Your Request</h1><Subtitle>اپنی درخواست کا جائزہ لیں</Subtitle></div>
        </div>
      </header>
      <div className="review-layout">
        <section className="review-card review-summary" aria-label="Request details">
          <div className="review-summary-top">
            <span className="review-group">{form.bloodGroup}</span>
            <div className="review-summary-title">
              <h2>{form.units} {Number(form.units) === 1 ? 'Unit' : 'Units'} Required</h2>
              <span className="review-urgency">{urgency}</span>
            </div>
            <button type="button" className="review-edit" onClick={onEdit} disabled={submitting}><Pencil size={15} aria-hidden="true" /><span>Edit Details<Subtitle>تفصیلات بدلیں</Subtitle></span></button>
          </div>
          <div className="review-details">
            <Detail icon={Hospital} title="Hospital">{form.hospital}</Detail>
            <div className="review-detail-grid">
              <Detail icon={MapPin} title="City / Area">{city}{form.address ? ` — ${form.address}` : ''}</Detail>
              <Detail icon={Clock3} title="Required By">{deadlineText(form.neededBy)}</Detail>
            </div>
            <Detail icon={FileText} title="Additional Information" neutral>
              <span>{component}</span>
              {form.notes && <p className="review-notes">{form.notes}</p>}
              <p className="review-private">Contact phone ending in {phoneSuffix} · shared only with accepting donors</p>
              {form.patientReference && <p className="review-private">Private reference: {form.patientReference}</p>}
              {form.pinConfirmed && <p className="review-private">Hospital map pin confirmed</p>}
            </Detail>
          </div>
        </section>
        <div className="review-side">
          <section className="review-card review-next" aria-labelledby="review-next-title">
            <h2 id="review-next-title">What Happens Next <Subtitle>آگے کیا ہوگا</Subtitle></h2>
            <ul>
              <li><span className="review-icon"><CheckCircle2 size={18} aria-hidden="true" /></span>After confirmation, your request will be submitted.</li>
              <li><span className="review-icon"><BellRing size={18} aria-hidden="true" /></span>Matching donors can be notified.</li>
              <li><span className="review-icon"><HandHeart size={18} aria-hidden="true" /></span>Available donors can respond.</li>
            </ul>
          </section>
          {similar && <div className="review-card review-warning" role="alert">
            <p>You already have an active {similar.blood_group} request in this city from the last 12 hours.</p>
            <Link to={`/dashboard/requests/${similar.id}`}>View existing request</Link>
            <button type="button" disabled={submitting || (!isMockDataMode && !turnstileToken)} onClick={(event) => onConfirm(event, true)}>Create anyway</button>
          </div>}
          {!isMockDataMode && <TurnstileChallenge key={challengeKey} onTokenChange={onTokenChange} resetKey={challengeKey} />}
          <form onSubmit={onConfirm}>
            <Button type="submit" className="review-confirm" disabled={submitting || (!isMockDataMode && !turnstileToken)}>
              <span>{submitting ? 'Creating request…' : 'Confirm & Find Donors'}<Subtitle>تصدیق کریں اور خون دینے والے تلاش کریں</Subtitle></span>
            </Button>
          </form>
          <SafetyNotice />
        </div>
      </div>
    </div>
  );
}

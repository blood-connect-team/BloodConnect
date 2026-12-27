import { useCallback } from 'react';
import { MessageCircle, Phone } from 'lucide-react';
import { useAsyncResource } from '../../app/hooks/useAsyncResource';
import { getRequestContacts, getMyRequestDonationStatus } from '../../services/requests';
import { whatsAppLink } from '../../utils/phone';
import { DonationConfirmations } from '../RequestDetail/DonationConfirmations';

export function DetailsContacts({ requestId }) {
  const load = useCallback(() => getRequestContacts(requestId), [requestId]);
  const { data, error, refresh } = useAsyncResource(requestId, load, 10000);
  const donors = data?.filter((contact) => contact.party === 'donor');
  return <section className="details-contacts">
    <div className="details-section-heading"><div><h2>Accepted Donors</h2><span className="details-urdu" lang="ur" dir="rtl">رضامند خون دینے والے</span></div>
      {donors && <span className="details-pill">{donors.length} Responded</span>}</div>
    {error ? <p role="alert">{error} <button type="button" onClick={refresh}>Retry</button></p>
      : !data ? <p role="status">Loading shared contacts…</p>
        : !donors.length ? <p className="details-empty">No donors have shared contact details yet.</p>
          : donors.map((donor, index) => {
            const phone = whatsAppLink(donor.phone, 'Hi, this is about the Blood Connect request.');
            return <article className="details-card details-contact" key={donor.phone + '-' + index}>
              <div className="details-contact-top">
                <span className="details-initials">{(donor.full_name || 'Donor').split(/\s+/).slice(0, 2).map((part) => part[0]).join('')}</span>
                <div><h3>{donor.full_name || 'Donor'}</h3><p>Contact shared</p></div>
                <span className="details-pill">Accepted</span>
              </div>
              <div className="details-contact-actions">
                {phone && <a href={phone} target="_blank" rel="noopener noreferrer"><MessageCircle size={16} /> WhatsApp</a>}
                {donor.phone && <a href={`tel:${donor.phone}`}><Phone size={16} /> Call Donor</a>}
              </div>
            </article>;
          })}
  </section>;
}

export function DetailsProgress({ requestId, unitsNeeded }) {
  const load = useCallback(() => getMyRequestDonationStatus(requestId), [requestId]);
  const { data, error, refresh } = useAsyncResource(requestId, load, 10000);
  const confirmed = (data || []).filter((row) => row.outcome === 'donated').length;
  const progress = Math.min(100, (confirmed / Math.max(1, unitsNeeded)) * 100);
  return <>
    <section className="details-card details-progress">
      <div className="details-section-heading"><div><h2>Donation Progress</h2><span className="details-urdu" lang="ur" dir="rtl">عطیہ کی تصدیق کی پیش رفت</span></div>
        {data && <span className="details-pill">{confirmed} / {unitsNeeded} Units</span>}</div>
      {error ? <p role="alert">{error} <button type="button" onClick={refresh}>Retry</button></p>
        : !data ? <p role="status">Loading progress…</p> : <>
          <div className="details-progress-bar" role="progressbar" aria-label="Confirmed donation outcomes" aria-valuemin={0} aria-valuemax={unitsNeeded} aria-valuenow={Math.min(confirmed, unitsNeeded)}>
            <span style={{ width: progress + '%' }} />
          </div>
          <div className="details-steps"><span>Request Posted</span><span>{data.length} Accepted</span><span>{confirmed} Confirmed</span></div>
          <p className="details-note">Confirm outcomes only after checking with the hospital.</p>
        </>}
    </section>
    <details className="details-card details-outcomes"><summary>Record donation outcomes</summary>
      <DonationConfirmations requestId={requestId} unitsNeeded={unitsNeeded} onChanged={refresh} />
    </details>
  </>;
}

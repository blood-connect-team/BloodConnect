import { useEffect, useState } from 'react';
import { MessageCircle, Phone } from 'lucide-react';
import { getRequestContacts } from '../../services/requests';
import { whatsAppLink } from '../../utils/phone';
import { contactTarget } from '../../utils/contactTarget';

/** Contact list returned by get_request_contacts: the database decides who sees what. */
export function RequestContacts({ requestId, intro, targetUnits, tracking = false, onCountChange }) {
  const [contacts, setContacts] = useState(null);
  const [error, setError] = useState(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    const refresh = () => getRequestContacts(requestId)
      .then((data) => {
        if (active) {
          setContacts(data);
          setError(null);
          onCountChange?.(data.filter((contact) => contact.party === 'donor').length);
        }
      })
      .catch((e) => { if (active) { setContacts([]); setError(e.message); onCountChange?.(null); } });
    refresh();
    const timer = setInterval(refresh, 10000);
    return () => { active = false; clearInterval(timer); };
  }, [requestId, retry, onCountChange]);

  if (error) return <p role="alert" className="text-xs text-red-600">{error} <button type="button" onClick={() => setRetry((value) => value + 1)} className="font-bold underline">Retry contacts</button></p>;
  if (!contacts) return <p className="text-xs text-gray-500">Loading contacts…</p>;
  if (tracking) {
    const donors = contacts.filter((contact) => contact.party === 'donor');
    if (!donors.length) return <p className="tracking-empty">No donor contacts are shared yet. Contacts appear after a donor accepts this request.</p>;
    return <div className="tracking-contacts">
      {donors.map((contact, index) => {
        const wa = whatsAppLink(contact.phone, 'Hi, this is about the Blood Connect request.');
        const initials = (contact.full_name || 'Donor').trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('');
        return <article className="tracking-contact" key={`${contact.phone}-${index}`}>
          <div className="tracking-contact-person"><span className="tracking-initials">{initials}</span>
            <div><strong>{contact.full_name || 'Donor'}</strong><p>Accepted this request</p></div>
          </div>
          <div className="tracking-contact-actions">
            {wa && <a className="tracking-whatsapp" href={wa} target="_blank" rel="noopener noreferrer"><MessageCircle size={15} /> WhatsApp</a>}
            {contact.phone && <a className="tracking-call" href={`tel:${contact.phone}`}><Phone size={15} /> Call Donor</a>}
          </div>
        </article>;
      })}
    </div>;
  }
  const progress = contactTarget(contacts, targetUnits);
  const target = progress ? (
    <p className="text-sm text-gray-700">
      {progress.accepted} active donor acceptance{progress.accepted === 1 ? '' : 's'} · Contact target: {progress.units}
      <span className="block text-xs text-gray-500">An acceptance does not confirm a donation or a usable unit.</span>
    </p>
  ) : null;

  if (!contacts.length) return <div className="space-y-2">{target}<p className="text-xs text-gray-500">No shared contacts. No donor has accepted, or access has ended.</p></div>;

  return (
    <div className="mt-3 space-y-2">
      {target}
      <p className="text-xs text-gray-500">{intro}</p>
      {contacts.map((c, i) => {
        const wa = whatsAppLink(c.phone, 'Hi, this is about the Blood Connect request.');
        return (
          <div key={`${c.phone}-${i}`} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-gray-50 px-3 py-2">
            <span className="text-sm font-semibold text-gray-800">
              {c.full_name}
              {c.hospital_name && <span className="font-normal text-gray-500"> · {c.hospital_name}</span>}
            </span>
            <span className="flex gap-2">
              <a href={`tel:${c.phone}`} className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-xs font-bold text-gray-700">
                <Phone size={12} aria-hidden="true" /> {c.phone}
              </a>
              {wa && (
                <a href={wa} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-lg bg-green-600 px-2.5 py-1 text-xs font-bold text-white">
                  <MessageCircle size={12} aria-hidden="true" /> WhatsApp
                </a>
              )}
            </span>
          </div>
        );
      })}
    </div>
  );
}

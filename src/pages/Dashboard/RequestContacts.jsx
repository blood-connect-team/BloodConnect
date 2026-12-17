import { useEffect, useState } from 'react';
import { MessageCircle, Phone } from 'lucide-react';
import { getRequestContacts } from '../../services/requests';
import { whatsAppLink } from '../../utils/phone';

/** Contact list returned by get_request_contacts: the database decides who sees what. */
export function RequestContacts({ requestId, intro }) {
  const [contacts, setContacts] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    getRequestContacts(requestId).then(setContacts).catch((e) => setError(e.message));
  }, [requestId]);

  if (error) return <p className="text-xs text-red-600">{error}</p>;
  if (!contacts) return <p className="text-xs text-gray-500">Loading contacts…</p>;
  if (!contacts.length) return <p className="text-xs text-gray-500">No donors have accepted yet.</p>;

  return (
    <div className="mt-3 space-y-2">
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

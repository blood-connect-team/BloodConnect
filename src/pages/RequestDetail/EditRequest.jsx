import { useState } from 'react';
import toast from 'react-hot-toast';
import { editRequest } from '../../services/requests';
import { normalizePhone } from '../../utils/phone';
import { Button } from '../../components/common/Button';

export function EditRequest({ request, onSaved }) {
  const [form, setForm] = useState({
    units: String(request.units_needed),
    neededBy: request.needed_by ? new Date(new Date(request.needed_by).getTime()
      - new Date(request.needed_by).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '',
    notes: request.notes || '', contactPhone: request.contact_phone,
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (name, value) => setForm((current) => ({ ...current, [name]: value }));
  const save = async (event) => {
    event.preventDefault();
    const phone = normalizePhone(form.contactPhone);
    const units = Number(form.units);
    const message = !Number.isInteger(units) || units < 1 || units > 10 ? 'Enter 1 to 10 units.'
      : form.notes.length > 500 ? 'Keep notes under 500 characters.'
        : form.neededBy && Date.parse(form.neededBy) <= Date.now() ? 'Choose a future deadline.'
          : 'error' in phone ? phone.error : '';
    if (message) { setError(message); document.getElementById('edit-units')?.focus(); return; }
    setError(''); setBusy(true);
    try {
      await editRequest(request.id, { ...form, contactPhone: phone.e164 });
      toast.success('Request updated.'); onSaved();
    } catch (cause) { setError(cause.message); toast.error(cause.message); }
    finally { setBusy(false); }
  };
  return <form onSubmit={save} className="mt-6 space-y-4 rounded-2xl border p-4" aria-label="Edit active request">
    <h2 className="font-bold">Edit request</h2>
    <p className="text-sm text-gray-600">Blood group, component and city stay fixed. Cancel and create a new request to change them.</p>
    <label htmlFor="edit-units" className="block text-sm font-bold">Units needed</label>
    <input id="edit-units" type="number" min="1" max="10" value={form.units} onChange={(e) => set('units', e.target.value)} className="w-full rounded-xl border p-2" />
    <label htmlFor="edit-deadline" className="block text-sm font-bold">Needed by, optional</label>
    <input id="edit-deadline" type="datetime-local" value={form.neededBy} onChange={(e) => set('neededBy', e.target.value)} className="w-full rounded-xl border p-2" />
    <label htmlFor="edit-notes" className="block text-sm font-bold">Notes for matching donors, optional</label>
    <textarea id="edit-notes" maxLength="500" value={form.notes} onChange={(e) => set('notes', e.target.value)} className="w-full rounded-xl border p-2" />
    <p className="text-xs text-gray-600">Do not include patient medical details or contact numbers.</p>
    <label htmlFor="edit-phone" className="block text-sm font-bold">Contact number</label>
    <input id="edit-phone" type="tel" value={form.contactPhone} onChange={(e) => set('contactPhone', e.target.value)} className="w-full rounded-xl border p-2" />
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    <Button type="submit" disabled={busy}>Save changes</Button>
  </form>;
}

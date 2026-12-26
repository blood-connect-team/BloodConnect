import { useState } from 'react';
import toast from 'react-hot-toast';
import { editRequest } from '../../services/requests';
import { normalizePhone } from '../../utils/phone';
import { Button } from '../../components/common/Button';
import { Field } from '../../components/forms/Field';

const fieldIds = { units: 'edit-units', neededBy: 'edit-deadline', notes: 'edit-notes', contactPhone: 'edit-phone' };

export function EditRequest({ request, onSaved }) {
  const [form, setForm] = useState({
    units: String(request.units_needed),
    neededBy: request.needed_by ? new Date(new Date(request.needed_by).getTime()
      - new Date(request.needed_by).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '',
    notes: request.notes || '', contactPhone: request.contact_phone,
  });
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (name, value) => setForm((current) => ({ ...current, [name]: value }));
  const save = async (event) => {
    event.preventDefault();
    const phone = normalizePhone(form.contactPhone);
    const units = Number(form.units);
    const errors = {};
    if (!Number.isInteger(units) || units < 1 || units > 10) errors.units = 'Enter 1 to 10 units.';
    if (form.neededBy && (!Number.isFinite(Date.parse(form.neededBy)) || Date.parse(form.neededBy) <= Date.now())) errors.neededBy = 'Choose a future deadline.';
    if (form.notes.length > 500) errors.notes = 'Keep notes to 500 characters or fewer.';
    if ('error' in phone) errors.contactPhone = phone.error;
    setError('');
    setFieldErrors(errors);
    if (Object.keys(errors).length) {
      document.getElementById(fieldIds[Object.keys(errors)[0]])?.focus();
      return;
    }
    setError(''); setBusy(true);
    try {
      await editRequest(request.id, { ...form, contactPhone: phone.e164 });
      toast.success('Request updated.'); onSaved();
    } catch (cause) { setError(cause.message); toast.error(cause.message); }
    finally { setBusy(false); }
  };
  return <form onSubmit={save} noValidate className="mt-6 space-y-4 rounded-2xl border p-4" aria-label="Edit active request">
    <h2 className="font-bold">Edit request</h2>
    <p className="text-sm text-gray-600">Blood group, component and city stay fixed. Cancel and create a new request to change them.</p>
    <Field id="edit-units" label="Units needed" error={fieldErrors.units}>
      <input id="edit-units" type="number" min="1" max="10" value={form.units} onChange={(e) => set('units', e.target.value)} className="w-full rounded-xl border p-2" aria-invalid={Boolean(fieldErrors.units)} aria-describedby={fieldErrors.units ? 'edit-units-error' : undefined} />
    </Field>
    <Field id="edit-deadline" label="Needed by, optional" error={fieldErrors.neededBy}>
      <input id="edit-deadline" type="datetime-local" value={form.neededBy} onChange={(e) => set('neededBy', e.target.value)} className="w-full rounded-xl border p-2" aria-invalid={Boolean(fieldErrors.neededBy)} aria-describedby={fieldErrors.neededBy ? 'edit-deadline-error' : undefined} />
    </Field>
    <Field id="edit-notes" label="Notes for matching donors, optional" error={fieldErrors.notes} hint="Do not include patient medical details or contact numbers.">
      <textarea id="edit-notes" maxLength="500" value={form.notes} onChange={(e) => set('notes', e.target.value)} className="w-full rounded-xl border p-2" aria-invalid={Boolean(fieldErrors.notes)} aria-describedby={fieldErrors.notes ? 'edit-notes-error' : undefined} />
    </Field>
    <Field id="edit-phone" label="Contact number" error={fieldErrors.contactPhone}>
      <input id="edit-phone" type="tel" value={form.contactPhone} onChange={(e) => set('contactPhone', e.target.value)} className="w-full rounded-xl border p-2" aria-invalid={Boolean(fieldErrors.contactPhone)} aria-describedby={fieldErrors.contactPhone ? 'edit-phone-error' : undefined} />
    </Field>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    <Button type="submit" disabled={busy}>Save changes</Button>
  </form>;
}

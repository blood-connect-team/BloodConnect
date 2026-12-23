/** The contact target counts current acceptances, never donated units. */
export function contactTarget(contacts, units) {
  if (!Array.isArray(contacts) || !Number.isInteger(units) || units < 1) return null;
  return { accepted: contacts.filter((contact) => contact.party === 'donor').length, units };
}

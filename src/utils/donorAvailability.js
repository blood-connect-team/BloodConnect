/** Match the database's UTC date boundary for donor pauses. */
export function isFutureDay(value, now = new Date()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value ?? '')) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime())
    && date.toISOString().slice(0, 10) === value
    && value > now.toISOString().slice(0, 10);
}

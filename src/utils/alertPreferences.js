export const QUIET_HOURS_TIMEZONE = 'Asia/Karachi';
export const DEFAULT_QUIET_HOURS_START = '22:00';
export const DEFAULT_QUIET_HOURS_END = '07:00';

const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?$/;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function normalizeTimeHHMM(value, fallback = '') {
  if (typeof value !== 'string') return fallback;
  const match = TIME_PATTERN.exec(value.trim());
  return match ? `${match[1]}:${match[2]}` : fallback;
}

export function validateQuietHours({ enabled, start, end }) {
  if (!enabled) return null;
  const normalizedStart = normalizeTimeHHMM(start);
  const normalizedEnd = normalizeTimeHHMM(end);
  if (!normalizedStart || !normalizedEnd) {
    return 'Enter valid start and end times (HH:MM).';
  }
  if (normalizedStart === normalizedEnd) {
    return 'Quiet hours start and end times must be different.';
  }
  return null;
}

function karachiMinutes(now) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: QUIET_HOURS_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);
  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? '0') % 24;
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
  return hour * 60 + minute;
}

function toMinutes(hhmm) {
  const normalized = normalizeTimeHHMM(hhmm);
  if (!normalized) return null;
  const [h, m] = normalized.split(':').map(Number);
  return h * 60 + m;
}

export function isInQuietHours({ enabled, start, end }, now = new Date()) {
  if (!enabled) return false;
  const startMin = toMinutes(start);
  const endMin = toMinutes(end);
  if (startMin === null || endMin === null || startMin === endMin) return false;
  const currentMin = karachiMinutes(now);
  return startMin < endMin
    ? currentMin >= startMin && currentMin < endMin
    : currentMin >= startMin || currentMin < endMin;
}

export function isValidUnsubscribeToken(token) {
  return typeof token === 'string' && UUID_PATTERN.test(token.trim());
}

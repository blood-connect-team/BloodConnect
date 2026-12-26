const fallback = '/dashboard';
const base = 'https://bloodconnect.invalid';

/** Accept only an internal app destination, including its query and fragment. */
export function safeNext(value) {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//')) return fallback;
  if (Array.from(value).some((character) => character === '\\' || character.charCodeAt(0) <= 32 || character.charCodeAt(0) === 127)) return fallback;
  try {
    const target = new URL(value, base);
    if (target.origin !== base || target.pathname.startsWith('//')) return fallback;
    return `${target.pathname}${target.search}${target.hash}`;
  } catch { return fallback; }
}

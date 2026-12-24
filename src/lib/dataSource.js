/**
 * Mock data mode is strictly a development-only feature (VITE_DATA_SOURCE=mock with import.meta.env.DEV).
 * Production builds always ignore VITE_DATA_SOURCE=mock so live apps can never silently serve fake data.
 */
export function isMockModeEnabled(env = import.meta.env) {
  return Boolean(env?.DEV === true && !env.PROD && env.VITE_DATA_SOURCE === 'mock');
}

export const isMockDataMode = isMockModeEnabled();

if (import.meta.env?.PROD && import.meta.env?.VITE_DATA_SOURCE === 'mock') {
  console.error('VITE_DATA_SOURCE=mock is ignored in production builds.');
}

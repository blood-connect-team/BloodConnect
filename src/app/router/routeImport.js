const chunkFailure = /failed to fetch dynamically imported module|error loading dynamically imported module|importing a module script failed|loading (?:css )?chunk [\w-]+ failed|chunkloaderror/i;

export function isRouteChunkFailure(error) {
  return chunkFailure.test(String(error?.message ?? error ?? ''));
}

/** Reload at most once per route module per browser tab after a stale asset failure. */
export async function importRoute(load, name, browser = typeof window === 'undefined' ? null : window) {
  try {
    return await load();
  } catch (error) {
    if (browser && browser.navigator.onLine !== false && isRouteChunkFailure(error)) {
      try {
        const key = 'bloodconnect:route-reload:' + name;
        if (!browser.sessionStorage.getItem(key)) {
          browser.sessionStorage.setItem(key, '1');
          browser.location.reload();
        }
      } catch {
        // Storage or navigation may be unavailable. The route error page offers manual recovery.
      }
    }
    throw error;
  }
}

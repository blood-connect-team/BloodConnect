const storageKey = 'bloodconnect.registration-draft.v1';
const lifetime = 24 * 60 * 60 * 1000;

function browserStorage() {
  try { return typeof window === 'undefined' ? null : window.sessionStorage; }
  catch { return null; }
}

// Session storage survives reloads in this tab. Never use it as an auth source.
export function createAuthDraft(storage = browserStorage(), now = Date.now) {
  let owner;
  let draft = null;
  const remove = () => { try { storage?.removeItem(storageKey); } catch { /* Memory fallback. */ } };
  return {
    transition(userId) {
      const same = owner !== undefined && owner === userId;
      if (!same) {
        draft = null;
        if (owner === undefined && userId) {
          try {
            const saved = JSON.parse(storage?.getItem(storageKey) ?? 'null');
            if (saved?.version === 1 && saved.owner === userId && saved.expiresAt > now()
              && saved.draft && typeof saved.draft === 'object' && !Array.isArray(saved.draft)) {
              draft = { ...saved.draft, consent: false };
            } else remove();
          } catch { remove(); }
        } else remove();
      }
      owner = userId;
      return same;
    },
    read(userId) { return userId && userId === owner && draft ? { ...draft } : null; },
    write(userId, value) {
      if (!userId || userId !== owner) return;
      draft = { ...value };
      try { storage?.setItem(storageKey, JSON.stringify({ version: 1, owner, expiresAt: now() + lifetime, draft })); }
      catch { /* Keep the in-memory draft when browser storage is unavailable. */ }
    },
    clear() { draft = null; remove(); },
  };
}

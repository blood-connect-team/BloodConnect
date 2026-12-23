// Drafts stay in memory and are discarded on logout or account change.
export function createAuthDraft() {
  let owner;
  let draft = null;
  return {
    transition(userId) {
      const same = owner !== undefined && owner === userId;
      if (!same) draft = null;
      owner = userId;
      return same;
    },
    read(userId) { return userId && userId === owner && draft ? { ...draft } : null; },
    write(userId, value) { if (userId && userId === owner) draft = { ...value }; },
    clear() { draft = null; },
  };
}

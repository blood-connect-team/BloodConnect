// One loader per resource lifetime. Ignore results after disposal and avoid
// overlapping background refreshes.
export function createResourceLoader(load, onSuccess, onError) {
  let active = true;
  let pending = false;

  return {
    async run() {
      if (!active || pending) return;
      pending = true;
      try {
        const data = await load();
        if (active) onSuccess(data);
      } catch (error) {
        if (active) onError(error);
      } finally {
        pending = false;
      }
    },
    dispose() {
      active = false;
    },
  };
}

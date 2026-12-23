// Keep recently displayed event IDs across worker restarts.
function firstSeen(id) {
  return new Promise((resolve) => {
    const request = indexedDB.open('blood-push', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('events');
    request.onerror = () => resolve(true);
    request.onsuccess = () => {
      const db = request.result;
      const transaction = db.transaction('events', 'readwrite');
      const store = transaction.objectStore('events');
      const read = store.get(id);
      let fresh = false;
      read.onsuccess = () => {
        fresh = !read.result;
        if (fresh) store.put(Date.now(), id);
        const cursor = store.openCursor();
        cursor.onsuccess = () => {
          const item = cursor.result;
          if (!item) return;
          if (Date.now() - item.value > 86400000) item.delete();
          item.continue();
        };
      };
      transaction.oncomplete = () => { db.close(); resolve(fresh); };
      transaction.onerror = () => { db.close(); resolve(true); };
    };
  });
}

self.addEventListener('push', (event) => {
  event.waitUntil((async () => {
    let data;
    try { data = event.data?.json(); } catch { return; }
    if (!data || typeof data.id !== 'string' || !/^[0-9a-f-]{36}$/i.test(data.id) || !await firstSeen(data.id)) return;
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const focused = windows.find((client) => client.focused && client.url.startsWith(self.location.origin));
    if (focused) {
      focused.postMessage({ type: 'blood-push', id: data.id });
      return;
    }
    await self.registration.showNotification('BloodConnect', {
      body: 'You have an update. Open BloodConnect to view it.',
      tag: data.id, icon: '/favicon.svg', data: { url: '/dashboard' },
    });
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const client = windows.find((item) => item.url.startsWith(self.location.origin));
    if (client) { await client.navigate('/dashboard'); return client.focus(); }
    return self.clients.openWindow('/dashboard');
  })());
});

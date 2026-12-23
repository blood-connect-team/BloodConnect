import { useEffect, useMemo } from 'react';
import toast, { Toaster } from 'react-hot-toast';
import { ToastContext } from './toast-context';

export function ToastProvider({ children }) {
  const api = useMemo(() => {
    const show = (kind, message, id) => {
      const options = { id: id ?? message, duration: kind === 'error' ? 5000 : 3500 };
      return kind === 'info' ? toast(message, options) : toast[kind](message, options);
    };
    return {
      success: (message, id) => show('success', message, id),
      error: (message, id) => show('error', message, id),
      info: (message, id) => show('info', message, id),
    };
  }, []);
  useEffect(() => {
    const receive = (event) => {
      if (event.data?.type === 'blood-push' && /^[0-9a-f-]{36}$/i.test(event.data.id)) {
        api.info('You have a BloodConnect update.', event.data.id);
      }
    };
    if (!('serviceWorker' in navigator)) return undefined;
    navigator.serviceWorker.addEventListener('message', receive);
    return () => navigator.serviceWorker.removeEventListener('message', receive);
  }, [api]);
  return (
    <ToastContext.Provider value={api}>
      {children}
      <Toaster position="top-right" containerStyle={{ top: 'max(16px, env(safe-area-inset-top))' }}
        toastOptions={{ duration: 4000, style: { background: '#363636', color: '#fff', maxWidth: 'min(360px, calc(100vw - 32px))' } }} />
    </ToastContext.Provider>
  );
}


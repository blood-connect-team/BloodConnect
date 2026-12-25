import { isMockDataMode } from '../lib/dataSource';
import { supabase } from '../lib/supabase';
import { unwrap } from './errors';

export function pushSupported() {
  if (isMockDataMode) return false;
  return typeof window !== 'undefined' && window.isSecureContext && 'serviceWorker' in navigator
    && 'PushManager' in window && 'Notification' in window;
}

export function applicationServerKey(value) {
  if (!/^[A-Za-z0-9_-]{87}$/.test(value ?? '')) throw new Error('Push notifications are not configured.');
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
}

export async function currentPushSubscription() {
  if (!pushSupported()) return null;
  const registration = await navigator.serviceWorker.getRegistration('/');
  return registration?.pushManager.getSubscription() ?? null;
}

export async function hasMyPushSubscription(endpoint) {
  return unwrap(await supabase.rpc('has_my_push_subscription', { p_endpoint: endpoint }), 'Could not check notifications.');
}

export async function enablePush() {
  if (!pushSupported()) throw new Error('This browser does not support push notifications.');
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new Error('Notifications are blocked. Change your browser permissions to enable them.');
  const { data, error } = await supabase.functions.invoke('send-blood-email', { method: 'GET' });
  if (error) throw new Error('Push notifications are not configured.');
  const key = applicationServerKey(data?.publicKey);
  const registration = await navigator.serviceWorker.register('/push-worker.js', { scope: '/' });
  await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.getSubscription()
    ?? await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  const json = subscription.toJSON();
  try {
    unwrap(await supabase.rpc('save_my_push_subscription', {
      p_endpoint: subscription.endpoint, p_p256dh: json.keys.p256dh, p_auth: json.keys.auth,
    }), 'Could not save notifications.');
  } catch (failure) {
    await subscription.unsubscribe();
    throw failure;
  }
  return subscription;
}

export async function disablePush() {
  const subscription = await currentPushSubscription();
  if (!subscription) return;
  try {
    unwrap(await supabase.rpc('remove_my_push_subscription', { p_endpoint: subscription.endpoint }), 'Could not disable notifications.');
  } finally {
    await subscription.unsubscribe();
  }
}

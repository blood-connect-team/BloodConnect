# Device notifications

Signed-in users can enable or disable push on each device from the dashboard.
The browser must support service workers and Web Push in a secure context.
On iPhone and iPad, supported versions require the web app to be added to the
Home Screen first. Browser permission is requested only after the user clicks.

The shared ToastProvider exposes useToast with success, error and info methods.
The service worker shows a background notification or sends a message to the
focused app for a toast. Event IDs prevent repeat display on the device.
Push payloads contain only an event ID. Opening the notification leads to the
dashboard, where normal access controls apply.

Subscriptions and delivery jobs live in private RLS-protected tables.
Owner-scoped RPCs manage subscriptions. The trusted worker claims jobs and
rechecks request state before sending. Expired subscriptions are removed after
404 or 410 responses. Provider acceptance does not guarantee device delivery.
Email and push preferences work independently.

## Deployment

Generate a VAPID key pair using the pinned web-push library. Set
`BLOOD_VAPID_PUBLIC_KEY` and `BLOOD_VAPID_PRIVATE_KEY` in Supabase Edge Function
Secrets. Never commit or share the private key. Deploy the reviewed migrations
and redeploy the `send-blood-email` function. Its existing gateway verification
and signed scheduler wakeup remain enabled.

Changing the VAPID key pair requires users to disable and enable notifications
again. Test with a consenting account and supported device, including the
background, denied-permission and logout cases. Check delivery outcomes without
logging subscription endpoints or keys.

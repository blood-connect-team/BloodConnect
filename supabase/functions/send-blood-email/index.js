/* global Deno */
import { createClient } from 'npm:@supabase/supabase-js@2.119.0';
import nodemailer from 'npm:nodemailer@10.6.8';
import { createEmailStore } from '../_shared/email-delivery.js';
import { authorizedServiceRequest, authorizedWakeup, drainEmailQueue, gatewayJwtForSetup, runPushChannel } from '../_shared/email-worker.js';
import { drainPushQueue } from '../_shared/push-delivery.js';

Deno.serve(async (request) => {
  if (request.method === 'GET') {
    const publicKey = Deno.env.get('BLOOD_VAPID_PUBLIC_KEY');
    return Response.json({ publicKey: publicKey || null }, { status: publicKey ? 200 : 503,
      headers: { 'Access-Control-Allow-Origin': '*' } });
  }
  if (request.method === 'OPTIONS') return new Response(null, { headers: {
    'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  } });
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const serviceAuthorized = await authorizedServiceRequest(request.headers.get('authorization'), serviceKey, request.headers.get('apikey'));
  const timestamp = request.headers.get('x-blood-worker-time');
  const signature = request.headers.get('x-blood-worker-signature');
  let schedulerAuthorized = false;
  if (!serviceAuthorized && request.method === 'POST' && /^\d{10,12}$/.test(timestamp ?? '')
    && /^[a-f0-9]{64}$/.test(signature ?? '')) {
    const verifier = createClient(Deno.env.get('SUPABASE_URL'), serviceKey,
      { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: token } = await verifier.rpc('get_blood_worker_token');
    schedulerAuthorized = await authorizedWakeup(timestamp, signature, token);
  }
  if (request.method !== 'POST' || (!serviceAuthorized && !schedulerAuthorized)) {
    return new Response('Unauthorized', { status: 401 });
  }
  const url = Deno.env.get('SUPABASE_URL');
  if (serviceAuthorized && request.headers.get('x-blood-configure-gateway') === '1') {
    let configuration;
    try { configuration = await request.json(); }
    catch { return new Response('Invalid gateway configuration', { status: 400 }); }
    const anonKey = gatewayJwtForSetup(Deno.env.get('SUPABASE_ANON_KEY'), configuration?.gatewayJwt);
    if (!url || !anonKey) return new Response('A public legacy gateway JWT is required', { status: 400 });
    const client = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { error } = await client.rpc('configure_blood_email_gateway', { p_jwt: anonKey });
    return new Response(error ? 'Gateway setup failed' : 'Gateway configured', { status: error ? 500 : 200 });
  }
  const user = Deno.env.get('BLOOD_GMAIL_USER');
  const password = Deno.env.get('BLOOD_GMAIL_APP_PASSWORD');
  const vapidPublic = Deno.env.get('BLOOD_VAPID_PUBLIC_KEY');
  const vapidPrivate = Deno.env.get('BLOOD_VAPID_PRIVATE_KEY');
  let push = null;
  if (url && vapidPublic && vapidPrivate) {
    push = await runPushChannel(async () => {
      const client = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
      const { default: webpush } = await import('npm:web-push@3.6.7');
      return drainPushQueue(client, (subscription, payload) => webpush.sendNotification(subscription, payload, {
        vapidDetails: { subject: 'https://blood-connect-65z.pages.dev/', publicKey: vapidPublic, privateKey: vapidPrivate },
        TTL: 300, timeout: 15000,
      }));
    });
  }
  if (!url || !user || !password) return Response.json({ push }, {
    status: push && push.status !== 'worker_failed' ? 200 : 503,
  });

  const transport = nodemailer.createTransport({
    host: 'smtp.gmail.com', port: 465, secure: true,
    auth: { user, pass: password.replace(/\s/g, '') },
    tls: { minVersion: 'TLSv1.2' }, disableFileAccess: true, disableUrlAccess: true,
    connectionTimeout: 15000, greetingTimeout: 15000, socketTimeout: 30000,
  });
  try {
    const client = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const counts = await drainEmailQueue(createEmailStore(client), async ({ to, subject, text, idempotencyKey }) => {
      try {
        const info = await transport.sendMail({ from: { name: 'BloodConnect', address: user }, to, subject, text,
          messageId: `<${idempotencyKey}@blood-connect-65z.pages.dev>` });
        return { accepted: info.accepted.length > 0, retryable: false };
      } catch (error) {
        // Retry only explicit temporary SMTP rejections. Network failures may have delivered.
        if (Number.isInteger(error.responseCode) && error.responseCode >= 400 && error.responseCode < 600) {
          return { accepted: false, retryable: error.responseCode < 500 };
        }
        return null;
      }
    });
    return Response.json({ ...counts, push });
  } catch {
    return new Response('Email worker failed', { status: 500 });
  } finally {
    transport.close();
  }
});

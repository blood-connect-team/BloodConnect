import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pushSubscriptionValues } from './pushSubscription.js';

const keys = { p256dh: 'A'.repeat(87), auth: 'B'.repeat(22) };

test('supported push subscriptions retain the exact endpoint and key format', () => {
  for (const host of ['fcm.googleapis.com', 'updates.push.services.mozilla.com', 'web.push.apple.com', 'wns.notify.windows.com']) {
    const endpoint = `https://${host}/synthetic-device`;
    assert.deepEqual(pushSubscriptionValues({ endpoint, keys }), {
      p_endpoint: endpoint, p_p256dh: keys.p256dh, p_auth: keys.auth,
    });
  }
});

test('unsupported services and credentials in URLs are rejected without echoing private values', () => {
  for (const endpoint of ['https://private.example.test/device-secret', 'http://fcm.googleapis.com/private',
    'https://fcm.googleapis.com:8443/private', 'https://user:pass@fcm.googleapis.com/private',
    'https://fcm.googleapis.com.attacker.test/private', 'invalid']) {
    assert.throws(() => pushSubscriptionValues({ endpoint, keys }), (error) => {
      assert.match(error.message, /unsupported notification service/);
      assert.doesNotMatch(error.message, /device-secret|user:pass|attacker/);
      return true;
    });
  }
});

test('missing, padded or malformed device keys produce a safe distinct error', () => {
  for (const badKeys of [undefined, { ...keys, auth: 'PRIVATE_KEY' }, { ...keys, p256dh: keys.p256dh + '=' }]) {
    assert.throws(() => pushSubscriptionValues({ endpoint: 'https://fcm.googleapis.com/synthetic', keys: badKeys }), (error) => {
      assert.match(error.message, /valid device notification keys/);
      assert.doesNotMatch(error.message, /PRIVATE_KEY|synthetic/);
      return true;
    });
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('Pages allows same-origin geolocation while blocking camera and microphone', () => {
  const headers = readFileSync(new URL('../../public/_headers', import.meta.url), 'utf8');
  const policy = headers.match(/^\s*Permissions-Policy:\s*(.+)$/m)?.[1];
  assert.ok(policy);
  const directives = policy.split(',').map((directive) => directive.trim());
  assert.ok(directives.includes('geolocation=(self)'));
  assert.ok(directives.includes('camera=()'));
  assert.ok(directives.includes('microphone=()'));
});

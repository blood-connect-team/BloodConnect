import test from 'node:test';
import assert from 'node:assert/strict';
import { createResourceLoader } from './asyncResource.js';

test('reports empty and data results and retries after failure', async () => {
  const results = [];
  const errors = [];
  const responses = [[], new Error('Offline'), ['request']];
  const loader = createResourceLoader(async () => {
    const next = responses.shift();
    if (next instanceof Error) throw next;
    return next;
  }, (data) => results.push(data), (error) => errors.push(error.message));

  await loader.run();
  await loader.run();
  await loader.run();
  assert.deepEqual(results, [[], ['request']]);
  assert.deepEqual(errors, ['Offline']);
});

test('skips overlapping loads and ignores results after disposal', async () => {
  let resolve;
  let calls = 0;
  const results = [];
  const loader = createResourceLoader(() => {
    calls++;
    return new Promise((done) => { resolve = done; });
  }, (data) => results.push(data), (error) => results.push(error));

  const pending = loader.run();
  await loader.run();
  loader.dispose();
  resolve(['private']);
  await pending;
  await loader.run();
  assert.equal(calls, 1);
  assert.deepEqual(results, []);
});

test('ignores a rejected request after disposal', async () => {
  let reject;
  const errors = [];
  const loader = createResourceLoader(() => new Promise((_, fail) => { reject = fail; }),
    () => assert.fail('unexpected result'), (error) => errors.push(error));
  const pending = loader.run();
  loader.dispose();
  reject(new Error('Offline'));
  await pending;
  assert.deepEqual(errors, []);
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fetchWithRetry } from '../server/retry.mjs';

const refused = () => Promise.reject(Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNREFUSED' } }));
const answer = (status) => () => Promise.resolve({ status });
const run = (steps, options) => {
  const waits = [];
  let calls = 0;
  const fetcher = (url, init) => {
    assert.match(init.headers['User-Agent'], /Pedalya/);
    return steps[Math.min(calls++, steps.length - 1)]();
  };
  const result = fetchWithRetry('https://example.test/x', {}, { fetcher, sleep: async (ms) => waits.push(ms), delayMs: 10, ...options });
  return { result, waits, calls: () => calls };
};

test('reddedilen baglanti artan araliklarla yeniden denenir', async () => {
  const { result, waits } = run([refused, answer(503), answer(200)]);
  assert.equal((await result).status, 200);
  assert.deepEqual(waits, [10, 20]);
});

test('kalici hata hemen doner', async () => {
  const { result, calls } = run([answer(404)]);
  assert.equal((await result).status, 404);
  assert.equal(calls(), 1);
});

test('hep reddedilirse sebebi yazan hata verir', async () => {
  const { result, calls } = run([refused], { attempts: 3 });
  await assert.rejects(result, /ECONNREFUSED/);
  assert.equal(calls(), 3);
});

test('son denemede de gecici durum kodu gelirse yanit doner', async () => {
  const { result } = run([answer(429)], { attempts: 2 });
  assert.equal((await result).status, 429);
});

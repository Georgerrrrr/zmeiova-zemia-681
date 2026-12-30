import test from 'node:test'; import assert from 'node:assert/strict';
globalThis.matchMedia ||= () => ({ matches: false }); globalThis.localStorage ||= { getItem: () => null, setItem() {} };
const { fromLauncher } = await import('../client/js/core/state.js');
test('графиката и езикът от лаунчера важат, а останалото в адреса се пази', () => {
  const S = { quality: 'low', lang: 'bg' };
  assert.equal(fromLauncher('?v=0.3.77-a&gfx=ultra&lang=en', S), 'v=0.3.77-a'); assert.deepEqual(S, { quality: 'ultra', lang: 'en', qualityPicked: true });
  assert.equal(fromLauncher('?gfx=auto', S), ''); assert.equal(S.qualityPicked, undefined); assert.notEqual(S.quality, 'ultra');
  const T = { quality: 'high', lang: 'bg' }; assert.equal(fromLauncher('?v=1&lang=en', T), null, 'стар лаунчер или браузър: нищо не се пипа'); assert.deepEqual(T, { quality: 'high', lang: 'bg' });
  T.qualityPicked = true; fromLauncher('?gfx=', T); assert.deepEqual(T, { quality: 'high', lang: 'bg', qualityPicked: true }, 'неизбирано в лаунчера'); delete T.qualityPicked; fromLauncher('?gfx=<b>&lang=xx', T); assert.deepEqual(T, { quality: 'high', lang: 'bg' });
});

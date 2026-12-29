// Включва начало на род само за този процес, без да пипа данните: START_ON=slav node --import ./tests/starts-on.mjs …
// Така изключеното място се проверява, преди да е излязло при играчите.
import { register } from 'node:module';
const hook = `export async function load(url, ctx, next) {
  const r = await next(url, ctx); if (!url.endsWith('/shared/data/starts.js')) return r;
  let s = String(r.source); for (const k of ${JSON.stringify((process.env.START_ON || '').split(',').filter(Boolean))}) { const t = s.replace(new RegExp('(\\\\b' + k + ': \\\\{[^}]*ready: )false'), '$1true'); if (t === s) throw new Error('няма какво да се включи: ' + k); s = t; }
  return { ...r, source: s };
}`;
register('data:text/javascript,' + encodeURIComponent(hook));

// Видим текст за играча: готов български + шаблон и променливи, за да може клиентът да го преведе.
import * as DATA from '../../shared/data/index.js';
import { POIS } from '../../shared/world.js';

const nameOf = (table, id) => { const t = table === 'POIS' ? POIS : DATA[table], d = t && Object.hasOwn(t, id) ? t[id] : null; return d?.name ?? String(id); };
const show = (v) => (Array.isArray(v) ? nameOf(v[0], v[1]) : String(v));

/**
 * tx('Нужно е ниво {level}.', { level: 5 }) → {text, k, v}. Име от данните е препратка: ['ITEMS', id].
 * Шаблонът се пише винаги като низ с единични кавички направо в tx(...): по това го намират тестовете и преводът.
 */
export const tx = (k, v = {}) => ({ text: k.replace(/\{(\w+)\}/g, (m, n) => (Object.hasOwn(v, n) ? show(v[n]) : m)), k, v });

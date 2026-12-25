// Постройките от стар запис стъпват върху сегашния релеф: цялата къща се мести заедно, само ако земята под нея се е преместила.
import { heightAt } from '../../shared/world.js';

/** Мести на място y на суровите записи [{x,y,z,...}]. Връща броя преместени постройки. */
export function settleStructs(list) {
  const S = (list || []).filter((s) => s && [s.x, s.y, s.z].every(Number.isFinite)), grid = new Map(), key = (i, j) => i + ':' + j, seen = new Set(); let moved = 0;
  for (const s of S) { const k = key(Math.floor(s.x / 6), Math.floor(s.z / 6)); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(s); }
  for (const s0 of S) {
    if (seen.has(s0)) continue; seen.add(s0); const house = [s0];
    for (let q = 0; q < house.length; q++) { const s = house[q], i = Math.floor(s.x / 6), j = Math.floor(s.z / 6); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const o of grid.get(key(i + a, j + b)) || []) if (!seen.has(o) && (o.x - s.x) ** 2 + (o.z - s.z) ** 2 < 36) { seen.add(o); house.push(o); } }
    const low = Math.min(...house.map((s) => s.y)), d = house.filter((s) => s.y < low + 1).map((s) => heightAt(s.x, s.z) - s.y).sort((a, b) => a - b), m = d[d.length >> 1];
    if (Math.abs(m) > 2.5) { for (const s of house) s.y += m; moved += house.length; }
  }
  return moved;
}

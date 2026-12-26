// Пряка видимост: хълм, стена или сграда между две точки я спира. Ползват я сървърът (бой, врагове) и клиентът (избор на цел).
import { DUNGEON_X } from './dungeons.js';

/** map: {heightAt, colliderAt, boulderAt?, down?}. Точките са на нивото на очите. Сградата, в която е самата точка, не пречи; ниските неща се гледат отгоре. */
export function clearLine({ heightAt, colliderAt, boulderAt, down }, x0, y0, z0, x1, y1, z1) {
  const d = Math.hypot(x1 - x0, z1 - z0); if (d < 0.6) return true;
  const n = Math.ceil(d / 0.3), own0 = colliderAt?.(x0, z0, 0.05), own1 = colliderAt?.(x1, z1, 0.05);
  for (let i = 1; i < n; i++) {
    const k = i / n, x = x0 + (x1 - x0) * k, z = z0 + (z1 - z0) * k, y = y0 + (y1 - y0) * k;
    if (d > 5 && i % 5 === 0 && heightAt(x, z) > y + 0.2) return false;
    const b = boulderAt?.(x, z, 0, down); if (b && b.y + 1.3 * b.scale > y && Math.hypot(x0 - b.x, z0 - b.z) > b.r + 0.2 && Math.hypot(x1 - b.x, z1 - b.z) > b.r + 0.2) return false;   // едра скала
    const c = colliderAt?.(x, z, 0.05); if (!c || c === own0 || c === own1) continue;
    if (x > DUNGEON_X || heightAt(c.x, c.z) + (c.h ?? 3) > y) return false;
  }
  return true;
}

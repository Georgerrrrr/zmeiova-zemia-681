// Сметката за знака на екрана (client/js/ui/sochi.js). Чиста функция.
/** Къде на екрана е точката: p = [x, y, w] след проекцията. → { x, y, off, a } в пиксели; a е накъде сочи стрелката (0 = надолу). */
export function onScreen([x, y, w], W, H, pad = 56) {
  const back = w <= 0; let nx = x / (Math.abs(w) || 1e-6), ny = y / (Math.abs(w) || 1e-6); if (back && Math.hypot(nx, ny) < 0.01) ny = -1;
  const mx = 1 - Math.min(150, W * 0.2) * 2 / W, top = 1 - pad * 2.4 / H, bot = -1 + pad * 4.2 / H; if (!back && Math.abs(nx) <= mx && ny <= top && ny >= bot) return { x: (nx + 1) / 2 * W, y: (1 - ny) / 2 * H, off: false, a: 0 };
  if (back) ny = -Math.abs(ny); const k = Math.min(mx / (Math.abs(nx) || 1e-6), (ny > 0 ? top : -bot) / (Math.abs(ny) || 1e-6)), cx = nx * k, cy = ny * k; return { x: (cx + 1) / 2 * W, y: (1 - cy) / 2 * H, off: true, a: Math.atan2(-nx * W, -ny * H) };
}

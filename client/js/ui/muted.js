// Заглушените играчи: само на този компютър, по име. Каквото пишат, не се показва.
const KEY = 'z681.muted'; let set = null;
const all = () => { if (!set) { try { set = new Set(JSON.parse(localStorage.getItem(KEY) || '[]')); } catch { set = new Set(); } } return set; };
export const isMuted = (name) => all().has(String(name).toLowerCase());
/** Сменя състоянието. → заглушен ли е вече */
export function mute(name) {
  const s = all(), k = String(name).toLowerCase(); if (!s.delete(k)) s.add(k);
  try { localStorage.setItem(KEY, JSON.stringify([...s].slice(-300))); } catch { /* важи до затварянето */ } return s.has(k);
}

// Помощна функция: списък от записи с id → обект по id. Хвърля при повторено id, за да не се губи съдържание тихо.
export function byId(list) {
  const out = {};
  for (const e of list) {
    if (out[e.id]) throw new Error('повторено id: ' + e.id);
    out[e.id] = e;
  }
  return out;
}

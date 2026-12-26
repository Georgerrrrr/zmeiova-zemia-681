// Героите от света на този компютър, за началния екран. Само четем записа.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export async function readHeroes(saves, game) {
  try {
    const { chars } = JSON.parse(await fs.promises.readFile(path.join(saves, 'world.json'), 'utf8')), { CLASSES } = await import(pathToFileURL(path.join(game, 'shared', 'data', 'index.js')).href);
    return chars.map((c) => ({ name: String(c.name).slice(0, 24), level: c.level | 0, cls: CLASSES[c.classId]?.name || '' })).sort((a, b) => b.level - a.level).slice(0, 8);
  } catch { return []; }
}

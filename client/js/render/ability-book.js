/** Книгата на уменията: по едно движение и един ефект за всяко. Описание на ключовете: ability-pose.js. */
import { WAR } from './ability-book-war.js';
import { MAG } from './ability-book-mag.js';
import { SCOUT } from './ability-book-scout.js';
import { KIN } from './ability-book-kin.js';
export const BOOK = { ...WAR, ...MAG, ...SCOUT, ...KIN };

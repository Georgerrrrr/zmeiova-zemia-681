// Аури: подсилвания (debuff:false) и вреди (debuff:true). mods са множители, add са събираеми.
import { byId } from './util.js';
const U = (id, name, icon, color, duration, o) => ({ id, name, desc: '', icon, debuff: false, duration, maxStacks: 1, color, ...o });
const D = (id, name, icon, color, duration, o) => ({ ...U(id, name, icon, color, duration, o), debuff: true });
const tick = (every, damage, power, school) => ({ every, damage, power, school });
export const AURAS = byId([
  // Контрол
  D('stun_short', 'Замаян', 'stun', '#ffe07a', 1.5, { stun: true, desc: 'Не може да действа.' }),
  D('stun', 'Съборен', 'stun', '#ffe07a', 2, { stun: true, desc: 'Не може да действа.' }),
  D('terror', 'Вцепенен от ужас', 'mask_kuker', '#8a5cc8', 2, { stun: true, desc: 'Маската е сковала ума му.' }),
  D('bell_slow', 'Заглушен', 'bell', '#e0a850', 5, { mods: { speed: 0.6 }, desc: 'Движи се с 40% по-бавно.' }),
  D('chill', 'Премръзнал', 'snowflake', '#8fd8ff', 5, { mods: { speed: 0.7, attackSpeed: 0.9 }, desc: 'Движи се с 30% и удря с 10% по-бавно.' }),
  D('frozen_feet', 'Скован в лед', 'frost', '#8fd8ff', 3, { root: true, desc: 'Не може да се движи.' }),
  D('lame', 'Куца', 'mark', '#c8a070', 5, { mods: { speed: 0.65 }, desc: 'Движи се с 35% по-бавно.' }),
  D('pit', 'В яма', 'trap', '#a07a48', 2, { root: true, desc: 'Не може да се движи.' }),
  D('shaken', 'Разколебан', 'taunt', '#b0a0a0', 6, { mods: { damageDealt: 0.85 }, desc: 'Нанася 15% по-малко щети.' }),
  // Щети във времето от играчи
  D('bleed', 'Кървене', 'bleed', '#d13a2e', 9, { tick: tick(1.5, 1, 0.13, 'physical'), desc: 'Губи кръв на всеки 1,5 сек.' }),
  D('burn', 'Горене', 'flame', '#ff7a2a', 6, { tick: tick(1.5, 2, 0.15, 'fire'), desc: 'Гори на всеки 1,5 сек.' }),
  D('holyburn', 'Небесен плам', 'holy', '#ffc85a', 6, { tick: tick(1.5, 2, 0.13, 'holy'), desc: 'Свещен огън на всеки 1,5 сек.' }),
  D('venom', 'Змийска отрова', 'poison', '#7fd45a', 12, { tick: tick(2, 1, 0.14, 'nature'), desc: 'Отровата действа на всеки 2 сек.' }),
  // Подсилвания на класове
  U('braced', 'Изпънат гръб', 'taunt', '#ffb84d', 6, { mods: { damageTaken: 0.8 }, add: { block: 0.1 }, desc: 'Поема 20% по-малко щети и +10% шанс за блок.' }),
  U('warcry', 'Боен вик', 'shout', '#ffcf5a', 20, { mods: { damageDealt: 1.1 }, add: { armor: 30 }, desc: '+10% щети и +30 броня.' }),
  U('shieldwall', 'Стена от щитове', 'shield_magic', '#d8c08a', 8, { mods: { damageTaken: 0.5 }, add: { block: 0.2 }, desc: 'Поема 50% по-малко щети и +20% шанс за блок.' }),
  U('fury', 'Зимна ярост', 'rage', '#ff5a3a', 12, { mods: { damageDealt: 1.2, attackSpeed: 1.25, damageTaken: 1.1 }, desc: '+20% щети, +25% скорост на удара, но и +10% поети щети.' }),
  U('icebark', 'Ледена кора', 'shield_magic', '#8fd8ff', 15, { absorb: { base: 8, power: 0.5 }, desc: 'Поглъща щети.' }),
  U('falcon', 'Соколово око', 'eye', '#ffd873', 12, { add: { crit: 0.2 }, mods: { attackSpeed: 1.2 }, desc: '+20% критичен удар и +20% скорост на стрелба.' }),
  U('swift', 'Бърз като вятър', 'speed', '#a8f0e0', 4, { mods: { speed: 1.35 }, desc: '+35% скорост.' }),
  U('blessing', 'Благослов на Тангра', 'shield_magic', '#ffe08a', 15, { absorb: { base: 14, power: 1.1 }, desc: 'Поглъща щети.' }),
  U('dew', 'Еньовденска роса', 'herb', '#7fd45a', 12, { tick: { every: 2, heal: 4, power: 0.28, school: 'nature' }, desc: 'Лекува на всеки 2 сек.' }),
  U('banner', 'Под конската опашка', 'banner', '#fff0b0', 15, { mods: { damageDealt: 1.15, damageTaken: 0.85 }, desc: '+15% щети и -15% поети щети.' }),
  U('stealth', 'В сянка', 'stealth', '#8a6bbf', 15, { stealth: true, mods: { speed: 0.85 }, desc: 'Невидим за врага, докато не удари.' }),
  U('smoke', 'Димна завеса', 'wind', '#b8b0c8', 6, { mods: { damageTaken: 0.6, speed: 1.2 }, add: { parry: 0.15 }, desc: '-40% поети щети, +20% скорост и +15% шанс за отбиване.' }),
  // Раси
  U('steppe', 'Дъхът на степта', 'horse', '#e0b060', 10, { mods: { speed: 1.25, attackSpeed: 1.15 }, desc: '+25% скорост и +15% скорост на удара.' }),
  U('kin', 'Родова закрила', 'root', '#7fd45a', 10, { tick: { every: 1, heal: 4, power: 0.16, school: 'nature' }, desc: 'Лекува всяка секунда.' }),
  U('dionysus', 'Дионисиева лудост', 'mask_kuker', '#b0486a', 10, { mods: { damageDealt: 1.15 }, desc: '+15% щети.' }),
  U('testudo', 'Костенурка', 'shield', '#c8b070', 6, { mods: { damageTaken: 0.7 }, add: { block: 0.15 }, desc: '-30% поети щети и +15% шанс за блок.' }),
  // Отвари, руни, дарове
  U('elixir_power', 'Юнашка сила', 'potion_red', '#e0503a', 600, { add: { power: 8 }, desc: '+8 сила.' }),
  U('elixir_armor', 'Дъбова кора', 'potion_green', '#8a6a3a', 600, { add: { armor: 45 }, desc: '+45 броня.' }),
  U('elixir_swift', 'Заешки крак', 'speed', '#a8e0a0', 60, { mods: { speed: 1.25 }, desc: '+25% скорост.' }),
  U('rune_storm', 'Руна на бурята', 'rune', '#9ac0ff', 900, { add: { crit: 0.06 }, desc: '+6% критичен удар.' }),
  U('rune_life', 'Руна на рода', 'rune', '#7fd45a', 900, { add: { hpRegen: 4 }, desc: '+4 живот в секунда.' }),
  U('rune_wrath', 'Руна на гнева', 'rune', '#ff7a4a', 900, { add: { power: 14 }, desc: '+14 сила.' }),
  U('gift_karakondzhul', 'Дар: Нощна стъпка', 'moon', '#8a5cc8', 1200, { mods: { speed: 1.1 }, desc: '+10% скорост.' }),
  U('gift_lamya', 'Дар: Ламски люспи', 'gem', '#5ab07a', 1200, { add: { armor: 60 }, desc: '+60 броня.' }),
  U('gift_hala', 'Дар: Око на бурята', 'lightning', '#bfe0ff', 1200, { add: { crit: 0.08 }, desc: '+8% критичен удар.' }),
  U('gift_strateg', 'Дар: Имперска дисциплина', 'crown', '#d8b24a', 1200, { mods: { damageTaken: 0.92 }, desc: '-8% поети щети.' }),
  U('gift_vampir', 'Дар: Гореща кръв', 'heart', '#c02a3a', 1200, { add: { hpRegen: 8 }, desc: '+8 живот в секунда.' }),
  U('gift_zmey', 'Дар: Змейово сърце', 'fire_ember', '#ff9a2e', 1200, { mods: { damageDealt: 1.12 }, desc: '+12% щети.' }),
  // Хоро: множителят ×1.10 върху показателите е във formulas.js (HORO_MULT)
  U('horo_blessing', 'Сила от хорото', 'people', '#ffcf5a', 1800, { desc: '+10% на всички показатели за 30 минути за изиграно докрай хоро. Не се губи при смърт.' }),
  // Мобове: щетите на тик са power * mob.damage
  D('mob_bleed', 'Разкъсан', 'bleed', '#d13a2e', 6, { tick: tick(2, 0, 0.2, 'physical'), desc: 'Губи кръв.' }),
  D('mob_poison', 'Отровен', 'poison', '#7fd45a', 8, { tick: tick(2, 0, 0.2, 'nature'), desc: 'Отровата гложди.' }),
  D('mob_burn', 'Подпален', 'flame', '#ff7a2a', 6, { tick: tick(2, 0, 0.25, 'fire'), desc: 'Гори.' }),
  D('mob_web', 'Омотан', 'web', '#e8e8e0', 2.5, { root: true, desc: 'Не може да се движи.' }),
  D('mob_charm', 'Омаян', 'moon', '#a8f0e0', 6, { mods: { damageDealt: 0.8, speed: 0.7 }, desc: 'Нанася 20% по-малко щети и е по-бавен.' }),
  D('tomb_curse', 'Прокълнат от могилата', 'skull', '#8a5cc8', 10, { mods: { damageTaken: 1.15 }, desc: 'Поема 15% повече щети.' }),
  D('sea_song', 'Унесен в песента', 'moon', '#6fd8d0', 2, { stun: true, desc: 'Чува само песента и не може да действа.' }),
  U('mob_frenzy', 'Озверял', 'rage', '#ff5a3a', 6, { mods: { attackSpeed: 1.3 }, desc: 'Удря по-бързо.' }),
  U('mob_guard', 'Зад щита', 'shield', '#c8b070', 5, { mods: { damageTaken: 0.6 }, desc: 'Поема по-малко щети.' }),
  U('shell_guard', 'Затворена черупка', 'shield', '#c87a5a', 4, { mods: { damageTaken: 0.4 }, desc: 'Почти нищо не минава през черупката.' }),
  U('mob_leech', 'Жадна кръв', 'heart', '#c02a3a', 4, { tick: { every: 1, heal: 0, power: 0.4, school: 'shadow' }, desc: 'Лекува се.' }),
  U('boss_leech', 'Изпита сила', 'heart', '#c02a3a', 4, { tick: { every: 1, heal: 0, power: 0.25, school: 'shadow' }, desc: 'Лекува се от раните на жертвата.' }),
]);

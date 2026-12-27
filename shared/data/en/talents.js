// English talents: [name, flavor] by class → branch → number in the branch. The exact numbers come from the same data as in ../talents.js.
import { TALENTS, talentText } from '../talents.js';
import EN from './abilities.js';
const T = {
  warrior: [[
    ['Reinforced Plates', 'The plates of your armor are stitched on twice.'], ['Heavy Rim', 'A shield has another side: the edge.'], ['Living Fortress', 'Blows break upon you.'], ['Planted Feet', 'Whoever shoves you is shoving an oak.'],
    ['Broad Back', 'A whole warband could hide behind it.'], ['Shield Rampart', 'One shield is a wall, if the one behind it does not move.'], ['Payback', 'Every blow on the shield is returned.'], ['Immovable', 'Like Hemus: you stand, and that is that.']], [
    ['Heavy Hand', 'Every swing carries more weight.'], ['Eye for a Gap', 'You see where the rings come apart.'], ['First into the Fray', 'You strike without waiting for the order.'], ['Open Rings', 'Mail protects only while it is whole.'],
    ['Blood Tribute', 'Whoever raises a saber against the Khan pays for it.'], ['Reap', 'What is ripe is reaped all at once.'], ['Reaper', 'Sheaf after sheaf, to the end of the field.'], ['The Saber Sings', 'One tune, many enemies.']], [
    ['Long Campaign', 'Three days in the saddle without a rest.'], ['Prayer Before Battle', 'Tangra hears short words best.'], ['Voice of the Ranks', 'One shouts, and all strike.'], ['Quick Mind', 'Your next move is already made.'],
    ['Shoulder to Shoulder', 'You cut for two and guard for three.'], ['Song of the Ranks', 'A song reaches farther than a saber.'], ['Refrain', 'When the saber strikes, the warband joins in.'], ['Standard Bearer', 'Where you stand, there stands the banner.']]],
  berserker: [[
    ['The Toothed Mask', 'The uglier, the better.'], ['Red Eyes', 'You look only where it hurts.'], ["Winter's End", 'You strike as if you were chasing off the cold.'], ['Horns First', 'First they hear the bells, then comes the blow.'],
    ['Dreadful Fame', 'Evil already knows your name.'], ['Full Swing', 'The club rises slowly and falls once.'], ['All the Weight', 'Pelt, bells, and man, all in one blow.'], ['The Old Man Comes Out', 'The last in the dance hits the hardest.']], [
    ['Light Foot', 'Heavy bells, light steps.'], ['Rachenitsa', 'Short, short, long. And again.'], ['Ceaseless Ringing', 'The bells never fall quiet between blows.'], ['Great Bell', 'They hear it nine villages away.'],
    ['Hand in Hand', 'The horo carries you on its own.'], ['Quickstep Horo', 'The hardest step is the smallest.'], ['The Horo Winds On', 'Its end is a beginning again.'], ['The Great Horo', 'Whoever joins the ring does not let go.']], [
    ['Nine Sheepskins', 'One on top of another.'], ['Greasy Wool', 'The blade slides right off.'], ["Bear's Stubbornness", 'Attack her, and she will not give up.'], ['Blood on the Fur', "Another's blood keeps you warm."],
    ['Shaggy Chest', 'There is a lot of wool before your heart.'], ["Bear's Roar", 'The forest falls silent when the bear speaks.'], ['Winter Sleep', 'Your wounds doze off, and wake up healed.'], ['Heart of the Bear', "A bear doesn't fall to the first blow. Or the tenth."]]],
  mage: [[
    ['Dry Kindling', 'The fire catches more easily.'], ['Short Word', 'Fire dislikes long speeches.'], ['Roaring Flame', 'Everything burns, if you ask it properly.'], ['Glowing Ember', 'The spark finds the weak spot.'],
    ['Heat Beneath the Ash', 'It looks dead. It only looks that way.'], ["Firedancer's Embers", 'Bare feet pass over it. Iron does not.'], ['Light It and Leave', 'The blaze remembers who lit it.'], ["Zmey's Breath", 'Your grandmother may have met a zmey.']], [
    ['Frosted Robe', 'The blade slips on the ice.'], ['Cold Blood', "You don't hurry, not even when you're bleeding."], ['Needles of Ice', 'They are small, but there are many.'], ['White Silence', 'The snow swallows the blows.'],
    ['Thick Ice', 'Even horses can cross it.'], ['Shackles of Ice', 'Winter holds tight.'], ['No Way Back', 'The tracks end in the snowdrift.'], ['Heart of Winter', 'Winter is within you, and it is not leaving.']], [
    ['Star Counter', 'You know when the next one will fall.'], ['Deep Spring', 'You draw from it, and there is always more.'], ['Tailwind', 'Your staff leads the way on its own.'], ['Clear Sky', 'Thunder comes without clouds too.'],
    ['Gathered Cloud', 'First it grows dark.'], ["Perun's Sign", 'Six rays carved above a threshold.'], ['Thunder upon Thunder', 'One bolt shows the way to the next.'], ['The Seventh Heaven', 'Where words turn to thunder.']]],
  ranger: [[
    ['Taut String', 'Deer sinew, twisted three times.'], ['Long Aim', 'Breathe in. Hold. Release.'], ['Heavy Heads', 'Three-edged arrows punch through armor.'], ['Steady Hand', 'If the hand trembles, so does the arrow.'],
    ['Soft Spot', 'There are no plates under the arm.'], ['Held Breath', 'One breath is an eternity.'], ['Between Two Heartbeats', 'That is when the string is silent.'], ['One Arrow, One Enemy', 'The second is just in case.']], [
    ['Light Step', 'The grass does not bend.'], ['Shooting from the Saddle', 'Your hand does not wait for the horse to stop.'], ['Second Quiver', 'There is always one more.'], ['Sharp Turn', 'The horse turns, the enemy does not.'],
    ['Dust on the Road', 'By the time they blink it away, you are gone.'], ['Steppe Volley', 'The arrows fly like a flock.'], ['Rain at Their Backs', 'You run, and they fall.'], ['Feigned Retreat', 'The old trick that everyone falls for.']], [
    ["Hunter's Provisions", 'Dried meat and a full waterskin.'], ['Sharpened Stakes', 'The pit is for the wolf. Who falls in is their own affair.'], ['Bitter Heads', 'Dipped halfway down the shaft.'], ['Skin Beneath the Skin', 'One more layer, just in case.'],
    ['Herbs in the Belt', 'A dressing of plantain leaves.'], ["Vipers' Nest", 'The jar rustles before it breaks.'], ['Narrow Pass', 'One way in, one way out, and both are yours.'], ['Spirit of the Wolf', 'The forest takes you for one of its own.']]],
  priest: [[
    ['Picked in the Dew', 'An herb picked at the right hour heals twice as well.'], ['Warm Palms', 'First the pain goes, then the wound.'], ['Seventy-Seven Herbs', 'One for every sickness.'], ['Dew in the Palm', 'Do not spill a single drop.'],
    ['Full Basket', 'Gathered all night, and enough for everyone.'], ['Midsummer Wreath', 'Whoever passes through it stays healthy all year.'], ['Circle Within the Circle', 'One heals, and all breathe easier.'], ['And a Half', 'The last herb is for the sickness with no name.']], [
    ['Morning Prayer', 'Face to the east, palms to the sky.'], ["Tangra's White Horse", 'It comes when the night is darkest.'], ['Cleansing Fire', 'The unclean burn brightest.'], ['The Long Day', 'At midsummer the sun is in no hurry.'],
    ['Heat upon the Unclean', 'The ray departs, the fire stays.'], ['High Noon', 'At noon the shadows hide.'], ['Sun at Its Zenith', 'Highest, and hottest.'], ['Judgment of the Sky', 'The sentence falls from on high.']], [
    ['Blood of the Clan', 'Your forefathers keep a hand on your shoulder.'], ['Long Fast', 'A sip of water and a clear mind.'], ['Quiet Spirit', 'What is written is written.'], ['A Hand on the Shoulder', 'You are not alone, even when you are alone.'],
    ['The Power of Names', 'Speak its name, and it retreats.'], ['Circle of the Forefathers', 'Call them, and they all come.'], ['Living Chain', 'Link by link, hand in hand.'], ['Keeper of the Covenant', 'You remember all the names.']]],
  rogue: [[
    ['Short Swing', 'The smallest motion is the strongest.'], ['Honed to a Hair', 'It will split a hair as it falls.'], ['Between the Ribs', 'You know exactly where.'], ['Out of the Dark', 'The first blow is half the fight.'],
    ['Cool Head', 'The hand does not hurry, because it knows.'], ['Out of Nowhere', 'Where there was no one a moment ago.'], ['Knife in the Back', 'A fair fight is for fair enemies.'], ['Knife in the Dark', "They don't see it. They only feel it."]], [
    ['Bitter Root', 'The potion is old, and the recipe is secret.'], ["Snake's Reflexes", 'First, and last.'], ['Open Wound', 'It will not close unless you let it.'], ['No Rest', 'The next blow is already on its way.'],
    ['Thick Brew', 'Simmered for three nights, never stirred.'], ['Viper', 'Small, quiet, and the last thing you see.'], ['Second Drop', 'The first is for the pain.'], ["The Viper's Kiss", 'Two drops are enough.']], [
    ['Wiry Frame', 'Thin, but not brittle.'], ['Soft Shoes', 'Soled with hareskin.'], ['The Smoke Trade', 'Wherever they strike, you are not there.'], ['Tripping Foot', 'An enemy on the ground strikes no one.'],
    ['Thick Smoke', 'Incense, resin, and a little luck.'], ['False Silhouette', 'They strike where you were.'], ['Answering Knife', 'Parry with one hand, stab with the other.'], ['Nobody', 'Even your shadow is a stranger.']]],
};
const RES = { rage: 'rage', mana: 'mana', energy: 'energy', focus: 'focus' };
const W = {
  num: String, q: (s) => (s.includes('“') ? s : `“${s}”`), and: ', ',
  pct: { crit: 'critical strike chance', block: 'block chance', parry: 'parry chance', speed: 'speed', damageDealt: 'damage', damageTaken: 'damage taken', healingDone: 'healing', cooldown: 'cooldown time', attackSpeed: 'attack speed', threat: 'threat', critDamage: 'critical strike damage' },
  flat: { hp: 'health', res: 'mana', power: 'power', armor: 'armor', stamina: 'stamina', hpRegen: 'health per second out of combat' }, leech: (n) => `${n}% of the damage you deal returns as health`,
  mod: { damage: 'damage', heal: 'healing', crit: 'critical strike chance', cost: 'cost', cooldown: 'cooldown', castTime: 'cast time', duration: 'duration', absorb: 'shield strength' },
  instant: 'becomes instant', free: 'costs nothing', all: 'all abilities',
  on: { hit: 'on a hit', crit: 'on a critical strike', block: 'on a block', parry: 'on a parry', kill: 'on a kill', hurt: 'when you are hit', heal: 'on a heal', cast: 'when you use' }, using: { hit: ' with ', crit: ' with ', heal: ' with ', cast: ' ' },
  chance: (n) => ` (${n}% chance)`, res: (n, c) => `+${n} ${RES[c.resource]}`, heal: (n) => `restores ${n}% of your health`, reset: (a) => `${a} is ready at once`,
  aura: (name, desc, sec, target) => `${name}${target ? ' on the target' : ''} for ${sec} sec. (${desc})`, icd: (n) => `, at most once every ${n} sec.`,
  grants: (name, desc) => `New ability ${name}: ${desc}`, per: 'Per point: ', ability: (id) => EN.ABILITIES[id], auraOf: (id) => EN.AURAS[id],
};
const out = {};
for (const t of Object.values(TALENTS)) {
  const row = T[t.classId]?.[t.branch]?.[+t.id.split('_')[3]]; if (!row) continue;
  out[t.id] = { name: row[0], lore: row[1], desc: `${row[1]} ${talentText(t, W)}` };
}
export default { TALENTS: out };

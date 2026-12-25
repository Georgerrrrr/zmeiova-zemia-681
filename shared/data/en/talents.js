// English talents: [name, flavor] by class → branch → tier. The numbers come from perRank, exactly as in ../talents.js.
import { TALENTS } from '../talents.js';
const T = {
  warrior: [[
    ['Reinforced Plates', 'The plates of your armor are stitched on twice.'], ['Broad Back', 'A whole warband could hide behind it.'], ['Living Fortress', 'Blows break upon you.'], ['Immovable', 'Like Hemus: you stand, and that is that.']], [
    ['Heavy Hand', 'Every swing carries more weight.'], ['Eye for a Gap', 'You see where the rings come apart.'], ['First into the Fray', 'You strike without waiting for the order.'], ['The Saber Sings', 'One tune, many enemies.']], [
    ['Long Campaign', 'Three days in the saddle without a rest.'], ['Prayer Before Battle', 'Tangra hears short words best.'], ['Quick Mind', 'Your next move is already made.'], ['Standard Bearer', 'Where you stand, there stands the banner.']]],
  berserker: [[
    ['The Toothed Mask', 'The uglier, the better.'], ['Red Eyes', 'You look only where it hurts.'], ["Winter's End", 'You strike as if you were chasing off the cold.'], ['The Old Man Comes Out', 'The last in the dance hits the hardest.']], [
    ['Light Foot', 'Heavy bells, light steps.'], ['Rachenitsa', 'A dance in seven: short, short, long. And again.'], ['Ceaseless Ringing', 'The bells never fall quiet between blows.'], ['The Great Horo', 'Whoever joins the ring does not let go.']], [
    ['Nine Sheepskins', 'One on top of another.'], ['Greasy Wool', 'The blade slides right off.'], ['Winter Sleep', 'Your wounds doze off, and wake up healed.'], ['Heart of the Bear', "A bear doesn't fall to the first blow. Or the tenth."]]],
  mage: [[
    ['Dry Kindling', 'The fire catches more easily.'], ['Glowing Ember', 'The spark finds the weak spot.'], ['Roaring Flame', 'Everything burns, if you ask it properly.'], ["Zmey's Breath", 'Your grandmother may have met a zmey.']], [
    ['Frosted Robe', 'The blade slips on the ice.'], ['Cold Blood', "You don't hurry, not even when you're bleeding."], ['White Silence', 'The snow swallows the blows.'], ['Heart of Winter', 'Winter is within you, and it is not leaving.']], [
    ['Deep Spring', 'You draw from it, and there is always more.'], ['Star Counter', 'You know when the next one will fall.'], ['Tailwind', 'Your staff leads the way on its own.'], ['The Seventh Heaven', 'Where words turn to thunder.']]],
  ranger: [[
    ['Long Aim', 'Breathe in. Hold. Release.'], ['Taut String', 'Deer sinew, twisted three times.'], ['Heavy Heads', 'Three-edged arrows punch through armor.'], ['One Arrow, One Enemy', 'The second is just in case.']], [
    ['Light Step', 'The grass does not bend.'], ['Shooting from the Saddle', 'Your hand does not wait for the horse to stop.'], ['Second Quiver', 'There is always one more.'], ['Feigned Retreat', 'The old trick that everyone falls for.']], [
    ["Hunter's Provisions", 'Dried meat and a full waterskin.'], ['Skin Beneath the Skin', 'One more layer, just in case.'], ['Herbs in the Belt', 'A dressing of plantain leaves.'], ['Spirit of the Wolf', 'The forest takes you for one of its own.']]],
  priest: [[
    ['Picked in the Dew', 'An herb picked at the right hour heals twice as well.'], ['Warm Palms', 'First the pain goes, then the wound.'], ['Seventy-Seven Herbs', 'One for every sickness.'], ['And a Half', 'The last herb is for the sickness with no name.']], [
    ['Morning Prayer', 'Face to the east, palms to the sky.'], ['Cleansing Fire', 'The unclean burn brightest.'], ["Tangra's White Horse", 'It comes when the night is darkest.'], ['Judgment of the Sky', 'The sentence falls from on high.']], [
    ['Long Fast', 'A sip of water and a clear mind.'], ['Blood of the Clan', 'Your forefathers keep a hand on your shoulder.'], ['Quiet Spirit', 'What is written is written.'], ['Keeper of the Covenant', 'You remember all the names.']]],
  rogue: [[
    ['Honed to a Hair', 'It will split a hair as it falls.'], ['Short Swing', 'The smallest motion is the strongest.'], ['Between the Ribs', 'You know exactly where.'], ['Knife in the Dark', "They don't see it. They only feel it."]], [
    ["Snake's Reflexes", 'First, and last.'], ['Bitter Root', 'The potion is old, and the recipe is secret.'], ['No Rest', 'The next blow is already on its way.'], ["The Viper's Kiss", 'Two drops are enough.']], [
    ['Soft Shoes', 'Soled with hareskin.'], ['Wiry Frame', 'Thin, but not brittle.'], ['The Smoke Trade', 'Wherever they strike, you are not there.'], ['Nobody', 'Even your shadow is a stranger.']]],
};
const sign = (v) => (v > 0 ? '+' : '') + v;
const pct = (v) => sign(Math.round(v * 1000) / 10) + '%';
const LABEL = { hp: [sign, 'health'], res: [sign, 'mana'], power: [sign, 'power'], armor: [sign, 'armor'], stamina: [sign, 'stamina'], hpRegen: [sign, 'health per second out of combat'],
  crit: [pct, 'critical strike chance'], block: [pct, 'block chance'], parry: [pct, 'parry chance'], speed: [pct, 'speed'], damageDealt: [pct, 'damage'], damageTaken: [pct, 'damage taken'], healingDone: [pct, 'healing'], cooldown: [pct, 'cooldown time'], attackSpeed: [pct, 'attack speed'] };
const out = {};
for (const t of Object.values(TALENTS)) {
  const row = T[t.classId]?.[t.branch]?.[t.tier]; if (!row) continue;
  out[t.id] = { name: row[0], desc: `${row[1]} Per point: ${Object.entries(t.perRank).map(([k, v]) => `${LABEL[k][0](v)} ${LABEL[k][1]}`).join(', ')}.` };
}
export default { TALENTS: out };

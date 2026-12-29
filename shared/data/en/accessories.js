// English for ../accessories.js, in the same order.
const out = {};
const add = (o) => { for (const id in o) out[id] = { name: o[id][0], desc: o[id][1] }; };
const ladder = (base, rows) => rows.forEach(([name, desc], i) => { out[`${base}_${i + 1}`] = { name, desc }; });

ladder('heavy_shoulders', [['Bone Pauldrons', "An ox's two shoulder blades guard a man's two."], ['Copper Pauldrons', 'They weigh exactly as much as responsibility.'], ['Iron Pauldrons', 'An axe slides off them and lands in a temper.'], ["Bagatur's Pauldrons", 'The battles are tallied along the rim. The rim is running out.'], ['Zmey Pauldrons', 'Their scales bristle when someone passes behind you.']]);
ladder('heavy_wrist', [['Bone Bracers', 'Strung on sinew, the way bad memories are strung.'], ['Copper Bracers', 'They leave a green mark on your skin and a red one on your enemy.'], ['Iron Bracers', 'For stopping the blow you never saw.'], ['Silver Bracers', 'They were given for loyalty. They were sold for bread.'], ['Zmey Bracers', 'They tighten by themselves before a fight.']]);
ladder('heavy_hands', [['Bone-Plated Gloves', 'You grip harder because it hurts less.'], ['Copper Gauntlets', 'A handshake in these is remembered.'], ['Iron Gauntlets', 'They hold a rein, a hilt, and a promise.'], ['Silver Gauntlets of the Warband', 'The unclean flinches at the greeting.'], ['Zmey-Clawed Gauntlets', 'The claws are not for show. Almost.']]);
ladder('heavy_waist', [["Poor Soldier's Belt", 'Its holes tell you which winter was the hungry one.'], ['Copper-Buckled Belt', 'The buckles jingle in time with the horse.'], ['Iron-Plated Belt', 'Keeps the belly in, and the guts too.'], ["Boil's Silver Belt", 'Its straps show who bows to whom.'], ['Zmey Girdle', 'The tail has bitten itself and will not let go.']]);
ladder('heavy_feet', [['Studded Tsarvuli', 'The sole is from an ox, the nails are from a friend.'], ['Copper Boots', 'Cold in the morning, a cauldron by noon.'], ['Iron Stirrup Boots', 'They tread heavily, but they do not retreat.'], ["Horseman's Silver Boots", 'The mud on them is from foreign soil.'], ['Zmey Boots', 'They leave footprints that smoke until morning.']]);
ladder('leather_shoulders', [['Hareskin Mantle', 'Warms the shoulders and amuses your friends.'], ['Wolfskin Shoulderguards', 'The fur still bristles against the wind.'], ['Bearskin Shoulderguards', 'The shoulders of a bear, without eating ants.'], ["Night Hunter's Shoulderguards", 'An owl once perched on them and never noticed.'], ['Zmeyskin Shoulderguards', 'They are light, yet your back looks twice as wide.']]);
ladder('leather_wrist', [['Leather Wristguards', 'They protect your wrist from the bowstring and the mosquitoes.'], ['Wolfskin Wristguards', 'You tie them with your teeth. Your own.'], ["Scout's Wristguards", 'Inside there is room for an awl and a secret.'], ['Silken Wristguards', 'A soft cocoon around a hard hand.'], ['Zmeyskin Wristguards', 'Beneath them the pulse beats slower and truer.']]);
ladder('leather_hands', [["Hunter's Gloves", 'The forefinger is cut off so it can talk to the string.'], ['Wolfskin Gloves', 'Soft outside, sly inside.'], ['Bearskin Gloves', 'Honey no longer sticks to your fingers.'], ["Night Hunter's Gloves", 'The lock does not remember who touched it.'], ['Zmeyskin Gloves', 'You pick up a live coal and ask where the salt is.']]);
ladder('leather_waist', [['Leather Belt', 'It holds up your breeches, your knife, and your dignity.'], ['Wolfskin Belt', 'Three times around the waist, once against the evil eye.'], ["Poacher's Belt", 'Seven rings, seven ways to get home.'], ["Night Hunter's Belt", 'Nothing on it rattles, not even your conscience.'], ['Zmeyskin Belt', 'It tightens the waist and loosens the fear.']]);
ladder('leather_feet', [['Tsarvuli with Foot Wraps', 'The wraps are white until the first puddle.'], ['Wolfskin Tsarvuli', 'Dogs bark after them, out of habit and on principle.'], ['Bearskin Boots', 'The snow creaks. Your heels do not.'], ["Night Hunter's Boots", 'They step on a dry leaf and apologize.'], ['Zmeyskin Boots', 'In these even running away looks like an attack.']]);
ladder('cloth_shoulders', [['Linen Shoulder Shawl', 'Grandmother wove it. Grandfather put the hole in it.'], ['Embroidered Mantle', 'Two birds on your shoulders whisper behind your back.'], ["Kolobar's Mantle", 'Heavy with signs, not with cloth.'], ['Moonlit Mantle', 'At night it casts its shadow the wrong way.'], ['Samodiva Mantle', 'It stays on your shoulders because it has decided to.']]);
ladder('cloth_wrist', [['Linen Wraps', 'Clean, tight, and not bloody yet.'], ['Embroidered Cuffs', 'Cross follows cross along the hem, so that evil gets tangled.'], ["Kolobar's Braids", 'Nine knots, one word in each.'], ['Moonlit Cuffs', 'They gleam when you raise your hands in prayer.'], ['Samodiva Bracelets', 'Woven from dew before cockcrow.']]);
ladder('cloth_hands', [['Linen Gloves', 'The calluses stay on the inside.'], ['Knitted Gloves', "The pattern is Rada's. The mistake is her pupil's."], ["Herbalist's Gloves", 'The nettles gave up last year.'], ['Moonlit Gloves', 'Whatever they touch grows cool and thoughtful.'], ['Samodiva Gloves', 'They heal with one hand and bewitch with the other.']]);
ladder('cloth_waist', [['Hempen Sash', 'When the rope runs out, the sash helps.'], ['Red Sash', 'Woolen, long, and angry at the cold.'], ["Kolobar's Woven Sash", 'Those who can read its patterns leave its wearer alone.'], ['Moonlit Sash', 'It is tied with one knot and one secret.'], ["Samodiva's Green Sash", 'In the tales, sashes like this are why shepherds vanish.']]);
ladder('cloth_feet', [['Felt Slippers', 'Quiet, warm, and nothing like shoes.'], ['Embroidered Slippers', 'The girl knitted them for another. You were faster.'], ["Herbalist's Shoes", 'The thyme on them smells sweet at every step.'], ['Moonlit Shoes', 'The threshold does not creak, and the water barely splashes.'], ['Samodiva Shoes', 'They want to dance. Do not leave them alone.']]);
ladder('neck', [['Clay Bead Necklace', 'Every bead was baked beside bread, and smells of it.'], ['Copper Necklace', 'Copper guards the throat against colds and lies.'], ['Iron Torc', 'A free man puts it on himself. That is the difference.'], ['Silver Necklace', 'It chimes softly when someone lies to you.'], ['Zmeyscale Necklace', 'Warm even at night, when the fire has gone out.']]);
ladder('ring_a', [['Bone Band', 'Cut from a bone, won at knucklebones.'], ["Archer's Copper Ring", 'Worn on the thumb, it draws the string and spares the skin.'], ['Iron Ring', 'With it the fist speaks more clearly.'], ['Silver Falcon Ring', 'The falcon looks where you strike.'], ['Dragonglass Ring', 'It cuts the air as you wave goodbye.']]);
ladder('ring_b', [['Dogwood Band', 'Sturdy as dogwood, as the New Year blessing goes.'], ['Copper Sun Ring', 'The sun on it rises from the inside.'], ['Iron Clan Ring', 'Your grandfather wore it on his little finger.'], ['Silver Tamga Ring', 'Your horse, your rug, and you all bear the same mark.'], ['Zmeystone Ring', 'The stone blinks once a year. Do not miss it.']]);
ladder('trinket_a', [['Wolf Tooth on a String', 'The wolf has more of them. He is in no hurry.'], ['Copper Knucklebone', 'If it lands on its back, today is your day.'], ['Little Horn of Herb Powder', 'A pinch up the nose, and the world slows down.'], ['Silver Arrowhead', 'It always points at the one who will slip first.'], ['Dragonglass Eye', 'It looks through your enemy and tells you what he sees.']]);
ladder('trinket_b', [['Pouch of Herbs', 'Savory, oregano, and something the old woman will not name.'], ['Sewn Charm', 'Do not unpick it. That is exactly what is written inside.'], ['Dried Sprig of Cranesbill', 'Its Bulgarian name means health, and not by chance.'], ['Silver Spoon', 'Medicine tastes half as bitter from it.'], ['Drop from the Spring below Musala', 'It never dries, never freezes, and never sells cheap.']]);

add({
  m_ram_shoulders: ["The Ram's Pauldrons", 'Two horns in front and no ulterior motives.'],
  m_rider_boots: ['Spurs of the Heavy Cavalry', 'The horse sets off as soon as it hears them.'],
  m_scale_gauntlets: ['Gauntlets of the Zmey Smith', 'Chok swears he forged them in his sleep. In the morning the hammer was warm.'],
  m_wolf_shoulders: ["Lone Wolf's Shoulders", "A wolf's muzzle on one shoulder, an empty place on the other."],
  m_falconer_bracer: ["Falconer's Wristguard", 'The leather bears the talons of three generations of falcons.'],
  m_silent_boots: ["Nobody's Footsteps", 'Their tracks appear only the next day.'],
  m_martenitsa_cuffs: ['Martenitsa Cuffs', 'The red guards your blood, the white saves your hair for old age.'],
  m_pafti_belt: ["Bride's Belt with Pafti Clasps", 'The two leaves meet in the middle like two villages at a wedding.'],
  m_edelweiss_shawl: ['Edelweiss Shawl', 'Woven high up, where wool tangles with cloud.'],
  m_shell_necklace: ['Necklace of Seven Shells', 'Hold it to your ear and hear the sea complain.'],
  m_rune_torque: ['Rune-Carved Torc', 'Read them aloud and you will have to keep them.'],
  m_tamga_ring: ['Signet Ring of the Clan', 'Press it into the wax, and the whole clan has said yes.'],
  m_ember_ring: ['Band with a Living Ember', 'It does not burn its wearer. Others it asks first.'],
  m_survachka: ['Little Survachka', 'You tap a back, wish it health, and run off with the wine flask.'],
  m_red_muska: ['Red Charm with Three Knots', 'The first knot is for the evil eye, the second for sickness, the third for the curious.'],
  u_krivozub_bristle: ["Crooktusk's Bristle", 'It pricks even through a pocket. It keeps you awake.'],
  u_dragul_bracers: ["Dragul's Bracers", 'Scratched on the inside are the names of those who owe him.'],
  u_shtipan_pearls: ["Old Pincher's Pearls", 'Crabs do not wear pearls. This one must have been waiting for an occasion.'],
  u_kosta_gloves: ["One-Ear's Gloves", 'One finger is missing. Do not ask whose.'],
  u_tsar_torque: ['Torc of the Sleepless King', 'The gold is cold, as if someone else were still wearing it.'],
  u_sivogriva_boots: ["Graymane's Hide Boots", 'Their tracks are wolf tracks. Hunters give up at the first bend.'],
  u_bayandur_belt: ["Bayandur's Belt", 'Griffin after griffin, and at the end an empty ring for your name.'],
  u_velikan_pebble: ["Giant's Pebble", 'To him it was a speck of dust in the eye.'],
  u_lapa_gloves: ["Crookpaw's Paws", 'Good for removing honey, fish, and unwanted guests.'],
  u_leontii_ring: ["The Kentarch's Ring", 'He sealed his orders with it. The last one never arrived.'],
  u_pepel_pouch: ['Pouch of Waking Ash', 'At night a red glow shows through its seam.'],
  u_zalmoks_ring: ['Band of Zalmox', 'Whoever wears it believes he will return. So far he is right.'],
  u_rosina_shoes: ["Rosina's Slippers", 'They are worn through exactly where the horo turns.'],
  u_ispolin_shoulders: ['Shoulders of Eternal Ice', 'They do not melt. This was tested in Thrace, in August.'],
  u_carica_gloves: ["The Queen's Gloves", 'The last lips to kiss them are dust.'],
  u_carica_ring: ['Wedding Band from the Barrow', 'The promise was until death. Then it carried on.'],
  u_dromihet_boots: ['Getic Greaved Boots', 'The face on the knee looks sternly at anyone who crawls.'],
  u_dromihet_coin: ["Ferryman's Coin", 'The ferryman gave it back. He said it was not your turn yet.'],
  u_smokinya_belt: ['Belt of Living Snake', 'It is asleep. Do not wake it with sudden movements.'],
  u_smokinya_tooth: ['Snake-Tooth Necklace', 'The last little tooth is kept in a pouch. That one still bites.'],
  u_zmeitsa_shawl: ["The Zmeitsa's Shawl", 'She left it on the hearth. Surprisingly, it is whole.'],
  u_zmeitsa_ring: ['Ring of Cave Embers', 'The first smith dropped it and never dared go back.'],
  u_kastro_gauntlets: ["Drowned Man's Gauntlets", 'They grip the way one grips the last plank of a ship.'],
  u_kastro_chain: ['Link of the Harbor Chain', 'It once held back a fleet. It will hold your nerves too.'],
  u_mornik_cuffs: ['Seagrass Cuffs', 'At the full moon they grow wet all by themselves.'],
  u_mornik_conch: ["Conch with a Stranger's Voice", 'Someone inside is still calling for help. Politely.'],
  q_kalinka_martenitsa: ["Kalinka's Martenitsa", 'A little crooked, tied with three knots and her whole heart.'],
  q_ruzha_altuni: ["Ruzha's Coin Necklace", 'One gold coin is missing. She paid the musicians with it.'],
  q_marena_ring: ["Marena's Band", 'The zmey put it on her finger. She took it off herself.'],
  e_kk_boots: ["The Karakondzhul's Hooves", 'You put them on backwards, so no one can tell which way you went.'],
  e_kk_night: ['The Twelfth Night', 'A black bead. Look through it, and the roosters have not crowed yet.'],
  e_lamya_gloves: ['Lamya-Palm Gloves', 'They have one finger too many. It knows when to pull.'],
  e_lamya_necklace: ['Necklace of the Three Throats', 'One tooth from each head. At night they argue over who was first.'],
  e_hala_shoulders: ['Cloud Mantle', 'It always rains above your shoulders. On other people.'],
  e_hala_bracelets: ['Hailstone Bracelets', 'The grains of ice circle your wrist and never melt.'],
  e_hala_thunder: ['Bottled Lightning', 'You keep it in a walnut shell. The walnut already regrets it.'],
  e_strateg_shoulders: ["The Strategos's Eagles", 'Two golden eagles. One still looks toward Constantinople.'],
  e_strateg_ring: ['Ring of the Anatolics', 'Ten thousand soldiers obeyed it. Now it obeys you.'],
  e_vampir_gloves: ['Fingers of the Unburied', 'White, long, and always a little colder than the room.'],
  e_vampir_ring: ['Red Stone of the Throat', 'The stone pulses. Soon you will catch the rhythm.'],
  e_zmey_gauntlets: ['Claws of Musala', 'When you clench your fist, smoke escapes between your fingers.'],
  e_zmey_belt: ["The Zmey's Golden Girdle", 'Wrought gold that breathes. It tightens when it senses fear.'],
  e_zmey_heart: ["Spark of a Zmey's Heart", 'It beats once for every hundred of yours, and everyone turns around.'],
  e_carica_belt: ["The Queen's Golden Belt", 'A hundred golden rosettes, each with a different flower. Not one has wilted.'],
  e_carica_ring: ["The Queen's Amethyst", 'A gift from Dromichaetes after a lost war. Hers.'],
  e_dromihet_bracers: ['Golden Bracers of the Getae', 'Their helmets have eyes, and so do their bracers. Not one of them blinks.'],
  e_dromihet_cup: ["Dromichaetes' Wooden Cup", 'He gave the captive king a silver one, and kept the wooden one for himself.'],
  e_smokinya_bracers: ['Two Snakes for Two Wrists', 'The left is a viper, the right a harmless one. Or the other way around.'],
  e_smokinya_necklace: ['Snakestone Necklace', 'The snakes make it together, once in a hundred years, on the shortest night.'],
  e_zmeitsa_shoulders: ['The Clipped Wings', 'They try to spread when you jump from somewhere high.'],
  e_zmeitsa_ring: ['Band of the First Fire', 'It is painted on the cave wall, on the hand of a man without a face.'],
  e_kastro_boots: ["The Commander's Boots", 'They still walk the wall at midnight. Keep them tied.'],
  e_kastro_belt: ['Belt of the Nine Keys', 'Eight open gates under the water. The ninth stirs by itself.'],
  e_mornik_shoes: ['Steps upon the Water', 'The lake strains to hold you up, but is too polite to say so.'],
  e_mornik_necklace: ['Necklace of Drowned Stars', 'They fell into the sea in August. Sailors still wait for them to rise.'],
  e_mornik_tear: ['Tear of the Deep', 'The Mornik wept only once. No one dared ask why.'],
});
export default out;

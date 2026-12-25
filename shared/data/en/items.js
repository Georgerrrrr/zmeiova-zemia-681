// English items. Ladders are listed by tier 1..5, as in ../items.js.
const out = {};
const add = (o) => { for (const id in o) out[id] = { name: o[id][0], desc: o[id][1] }; };
const ladder = (base, rows) => rows.forEach(([name, desc], i) => { out[`${base}_${i + 1}`] = { name, desc }; });

add({
  start_sword: ['Battered Short Sword', 'It survived Ongal, but not the whetstone.'],
  start_club: ['Knotty Club', 'Still smells of dogwood and spring.'],
  start_staff: ["Shepherd's Crook", 'It once herded a flock. Now it will herd trouble.'],
  start_bow: ["Child's Bow", 'Every child of the steppe learns on one of these.'],
  start_dagger: ['Bread Knife', 'It cuts bread. Among other things.'],
  start_shield: ['Plank with a Handle', 'Better than a bare arm.'],
  start_vest: ['Threadbare Vest', 'Patch upon patch.'],
  start_robe: ['Hempen Shirt', "A mother's hand stitched red thread at the breast, to ward off the evil eye."],
  start_pants: ['Mended Breeches', 'They keep you warm. Almost.'],
});
ladder('heavy_head', [['Studded Fur Cap', 'A felt cap with bone plates sewn on.'], ['Copper Helm', 'Forged from copper near Pliska, bright as a sunset.'], ['Iron Helm with Noseguard', 'Protects the brow, the nose, and the pride.'], ["Bagatur's Silver Helm", 'Marks of victory are cut along its rim.'], ['Zmey Helm', 'Scale upon scale, and beneath them not even embers burn.']]);
ladder('heavy_chest', [['Leather Armor with Bone Plates', 'This is how our grandfathers armored themselves on the steppe.'], ['Copper Scale Armor', 'It jingles at every step.'], ['Ring Mail', 'A thousand iron rings, a thousand blows of the hammer.'], ["Lamellar of the Warband", "The armor of the Khan's heavy cavalry."], ['Zmeyscale Armor', 'Fire knows it, and draws back.']]);
ladder('heavy_legs', [['Padded Leggings', 'Thick felt against cudgels and nettles.'], ['Copper Greaves', 'For riding through thorns and battle lines.'], ['Mail Leggings', 'Heavy, but arrows slide right off.'], ['Silver Greaves', "Polished to a shine for the Khan's inspection."], ['Zmey Greaves', 'Warm even beneath the snows of Vihren.']]);
ladder('leather_head', [['Hareskin Cap', 'Soft, warm, and a little silly.'], ['Wolfskin Cap', 'The ears still stick up.'], ["Scout's Hood", 'Hides your face from the moon.'], ["Night Hunter's Hood", 'Sewn with the silk of a Strandzha spider.'], ['Zmeyskin Mask', 'Half a face, half a threat.']]);
ladder('leather_chest', [["Hunter's Vest", 'Tanned with oak bark, sewn with sinew.'], ['Wolfskin Coat', 'The pack remembers it.'], ['Bearskin Coat', 'As thick as winter on Hemus.'], ["Night Hunter's Coat", 'It does not rustle, does not creak, does not forgive.'], ['Zmeyscale Coat', 'Light as a shirt, hard as an oath.']]);
ladder('leather_legs', [['Leather Leggings', 'For long roads and low brambles.'], ['Wolfskin Leggings', 'With foot wraps and leather laces.'], ['Bearskin Leggings', 'The bear wore them better.'], ["Night Hunter's Leggings", 'Their tread is quieter than a thought.'], ['Zmeyskin Leggings', 'In these you could leap a chasm.']]);
ladder('cloth_head', [['Linen Kerchief', 'Tied at the back, the way you tie it for work.'], ['Embroidered Headscarf', 'The red thread guards against the evil eye.'], ["Herbalist's Wreath", 'Seventy-seven herbs and a half.'], ['Silver Circlet', 'It trembles at every word of the prayer.'], ["Samodiva's Wreath", 'Its flowers never wilt, for no human hand picked them.']]);
ladder('cloth_chest', [['Linen Shirt', 'Clean and white, as one should go before the priest.'], ['Embroidered Shirt', 'Every figure on it is a word: sun, tree, clan.'], ["Kolobar's Robe", 'Trimmed with fur and the signs of Tangra.'], ['Moonlit Vestment', 'Woven at night, by the light of a full moon.'], ['Vestment of Samodiva Veil', 'Light as the mist above a lake.']]);
ladder('cloth_legs', [['Linen Trousers', 'Roomy, so a body can breathe.'], ['Woolen Breeches', 'Fulled in a cold river.'], ["Kolobar's Breeches", 'With white braid down the sides.'], ['Moonlit Skirts', 'They rustle like leaves without a wind.'], ['Samodiva Skirts', 'Whoever wears them leaves no tracks in the dew.']]);
ladder('cape', [['Rough Hooded Cloak', 'Goat hair. The rain gets nowhere with it.'], ['Wolfskin Cloak', "With a wolf's head for a hood."], ['Embroidered Cape', 'Stitched horses run along its hem.'], ['Night Cloak', 'Black as Strandzha under a new moon.'], ['Zmey Mantle', 'Its hem smolders, but never burns.']]);
ladder('shield', [['Wicker Shield', 'Willow rods and rawhide.'], ['Copper-Bound Shield', 'Round as the sun.'], ['Iron Shield', 'It takes two blows, and then the axe gives up.'], ['Shield with the Sign of Tangra', 'The sign ıYı looks the enemy in the eye.'], ['Zmeyscale Shield', 'One scale, one shield.']]);
ladder('bells', [['Bone Rattles', 'They clack, dry and sinister.'], ['Copper Bells', 'The whole village can hear them.'], ['Iron Bells', 'They weigh as much as a ram and sing like a storm.'], ['Silver Bells', 'The unclean cannot bear a silver voice.'], ["The Old Man's Bells", 'When they ring, winter turns back.']]);
ladder('amulet', [['Leather Charm', 'Inside are an herb, a lock of hair, and a secret.'], ['Copper Pafta Clasp', 'Two leaves, one blossom, strong protection.'], ['Iron Rose Amulet', 'The rose is dry, but it still smells sweet.'], ['Silver Rosette', 'Seven rays for seven heavenly bodies, as in Pliska.'], ["Ember from a Zmey's Hearth", 'It never cools, and never burns the hand.']]);
ladder('sword', [['Toothed Oak Sword', 'Wood, with flint teeth along the edge.'], ['Copper Sword', 'Soft, but honest.'], ['Steppe Saber', 'Slightly curved, for striking from the saddle.'], ['Silver Saber', 'Moonlight runs down it like water.'], ['Zmey Saber', 'Black glass and living flame.']]);
ladder('axe', [['Flint War Axe', 'Crude, heavy, persuasive.'], ['Copper War Axe', 'It splits wood and settles arguments.'], ['Iron War Axe', 'It sings on the way down.'], ['Silver War Axe', 'Werewolves hate it.'], ['Zmey War Axe', 'The wound closes by itself, from the heat.']]);
ladder('mace', [['Dogwood Club', 'The dogwood is first to bloom and last to break.'], ['Copper Mace', 'With a head like a pomegranate.'], ['Iron Flanged Mace', 'Six flanges, and not one of them for show.'], ['Silver Mace', "The mark of a voivode, a leader in war."], ["Zmey's Fist", 'The head is a clenched claw.']]);
ladder('dagger', [['Flint Knife', 'Sharper than iron, until it breaks.'], ['Copper Dagger', 'Fits nicely in a boot.'], ['Iron Dagger', 'Thin enough to slip between the rings.'], ['Silver Dagger', 'For work after midnight.'], ['Dragonglass Dagger', 'It cuts the shadow before the body.']]);
ladder('staff', [['Hazel Staff', 'Hazel finds water, snakes, and the truth.'], ['Copper-Bound Staff', 'The binding tickles your palm before a storm.'], ['Ash Staff', 'From a tree struck by lightning.'], ['Moon Staff', 'Tipped with a silver crescent.'], ['Staff of Zmeyfire', 'A spark goes round and round in its glass.']]);
ladder('bow', [['Hazel Bow', 'Springy and obedient.'], ['Horn Bow', 'Horn, sinew, and fish glue.'], ['Composite Steppe Bow', 'It shoots farther than a Roman can see.'], ['Bow of the Falcon', 'Silver tips, silent string.'], ['Bow of Zmey Sinew', 'The string hums like summer thunder.']]);

add({ // Masterwork
  m_boar_helm: ['Boar-Tusk Helm', 'The tusks point forward. The enemy sees them too.'],
  m_navi_staff: ['Crook of the Navi', 'Tied to it are the threads of fates never born.'],
  m_tamga_shield: ['Shield of the Clan Tamga', 'The whole clan stands behind its mark.'],
  m_wolf_cape: ['Mantle of the Wolf King', 'The pack makes way for you.'],
  m_enyov_wreath: ['Midsummer Wreath', 'Whoever passes through it stays healthy the whole year.'],
  m_stone_mace: ['Stoneheart Mace', "The giant's heart is still beating, slowly."],
  m_falcon_bow: ['Bow “Stormbringer”', 'Its feathers bristle before thunder.'],
  m_silk_vest: ['Silken Secret', 'Spider silk in three layers will stop even an arrow.'],
  m_silver_mail: ['Silver Mail', 'Its moonlit gleam blinds the unclean.'],
  m_bark_staff: ['Staff of Living Bark', 'It puts out leaves in spring.'],
  m_veil_robe: ['Robe of the Seven Lakes', 'Its folds remember every lake by name.'],
  m_glass_dagger: ['Glass Whisper', 'You hear it once it has already passed.'],
  m_ember_amulet: ["Nestinar's Ember", 'It dances in your palm, as the fire dancers dance on coals.'],
  m_ember_bells: ['Bells of Fire', 'Winter cannot stand the sound.'],
  // Epic
  e_kk_mask: ['Mask of the Karakondzhul', 'One horn, one eye, and no shame at all.'],
  e_kk_staff: ['Staff of the Dirty Days', 'Never leave it alone during the twelve nights after the winter solstice.'],
  e_kk_mace: ['Yew-Root Club', 'They beat him with it, and he guarded it anyway.'],
  e_lamya_shield: ['Lamya Shield', 'The three eyes on it blink.'],
  e_lamya_bow: ['Lamya-Rib Bow', 'The string hisses.'],
  e_lamya_cape: ['Lamya-Hide Cape', 'Water draws back from it of its own accord.'],
  e_hala_staff: ['Hailbringer Staff', 'The fields bow as you pass.'],
  e_hala_crown: ['Wreath of Lightning', 'The hair beneath it always stands on end.'],
  e_hala_axe: ['Axe of the Whirlwind', 'Swing it, and listen.'],
  e_strateg_sword: ["The Strategos's Spatha", 'Surrendered on bended knee, taken with honor.'],
  e_strateg_mail: ['Imperial Mail', 'Fear has rubbed the gilding off.'],
  e_strateg_seal: ['Seal of the Autokrator', "The emperor's own: lead, heavy, and powerless now. Almost."],
  e_vampir_dagger: ['Claw from the Throat', "The wound whispers the victim's name."],
  e_vampir_coat: ['Coat of the Unburied', 'They did not get it off him in time.'],
  e_vampir_shroud: ['Shroud with a Red Thread', 'The thread holds down what must not rise.'],
  e_zmey_bells: ['Bells of Zmey Gold', 'You can hear them from Musala to the sea.'],
  e_zmey_helm: ['Crown of Musala', 'The zmey wore it when he came down among people as a man.'],
  e_zmey_wings: ['Wings of the Zmey', 'They no longer fly, but they remember how.'],
  // Legendary
  l_asparuh_sword: ['Saber of Asparuh', 'With a blade like this, the border was drawn at the Danube.'],
  l_oldman_mace: ["The Old Kuker's Club", 'One blow upon the ground, and spring arrives.'],
  l_perun_staff: ['Staff of Perun', 'Oak that has seen a thousand thunderbolts.'],
  l_tangra_bow: ['Bow of Tangra', 'Whoever draws it draws the sky as well.'],
  l_banner_staff: ["The Khan's Horsetail Banner", 'The standard a whole people walks behind.'],
  l_night_dagger: ['The Dagger “Last Word”', 'Nobody has ever heard what the word is.'],
  // Quest rewards
  q_scout_cape: ['Cloak of the Severi', 'A gift from the tribe that guards the passes.'],
  q_treaty_amulet: ['Copy of the Treaty', 'The Romans pay tribute. It is signed.'],
  q_orpheus_cape: ['Veil of Orpheus', 'Whoever wears it must never look back.'],
  q_founder_cape: ["The Founder's Cape", '681. You were there.'],
  // Tools
  axe_flint: ['Flint Axe', 'Flint, a branch, and patience.'],
  axe_copper: ['Copper Axe', 'It cuts oak without complaining.'],
  axe_iron: ['Iron Axe', 'Forests hear it coming.'],
  axe_silver: ["Silver-Edged Woodcutter's Axe", 'It cuts even enchanted wood.'],
  pickaxe_flint: ['Flint Pickaxe', 'Good enough for stone and copper.'],
  pickaxe_copper: ['Copper Pickaxe', 'It opens the way to iron.'],
  pickaxe_iron: ['Iron Pickaxe', 'It opens the way to silver.'],
  pickaxe_silver: ['Silver-Tipped Pickaxe', 'The only one that can break dragonglass.'],
  hammer: ["Builder's Hammer", 'Carry it in your bag, and you can build.'],
  // Materials
  wood: ['Wood', 'Oak and beech, for building and burning.'],
  finewood: ['Sturdy Timber', 'Straight and free of knots: for bows and staves.'],
  stone: ['Stone', 'Pliska will rise from this.'],
  flint: ['Flint', 'It cuts, it kindles, it forges fates.'],
  resin: ['Resin', 'It sticks, it burns, and it smells of pine.'],
  copper_ore: ['Copper Ore', 'A greenish stone with a red heart.'],
  iron_ore: ['Iron Ore', 'Heavy and rusty.'],
  silver_ore: ['Silver Ore', 'The moon, buried in stone.'],
  dragonglass: ['Dragonglass', "Black glass, melted by a zmey's fire."],
  sage: ['Wild Savory', 'It smells like home. Heals and seasons alike.'],
  edelweiss: ['Edelweiss', 'It grows only where the air runs out.'],
  rose: ['Wild Rose', 'Thorny and fragrant.'],
  reed: ['Reed', 'Soak it, pound it, and it turns to thread.'],
  salt: ['Salt', 'From the salt pans by the sea. Prized like silver.'],
  fish: ['Fresh Fish', 'Still flicking its tail. Cook it over a campfire.'],
  coal: ['Charcoal', 'Without it, a forge is just a cold rock.'],
  copper_ingot: ['Copper Ingot', 'Warm in color.'],
  iron_ingot: ['Iron Ingot', 'The heart of every army.'],
  silver_ingot: ['Silver Ingot', 'The unclean flee from it.'],
  leather: ['Tanned Leather', 'Soft and strong.'],
  thick_leather: ['Thick Tanned Leather', 'A knife has trouble with it.'],
  thread: ['Thread', 'Spun at night, among neighbors and gossip.'],
  linen: ['Linen Cloth', 'White as a clear conscience.'],
  wool_cloth: ['Woolen Cloth', 'Woven, fulled, and warm.'],
  meat: ['Raw Meat', 'Roast it over a fire.'],
  hide: ['Rawhide', 'It needs tanning.'],
  thick_hide: ['Thick Hide', 'From a large beast.'],
  wool: ['Wool', 'For fur coats, felt, and cloth.'],
  bone: ['Bone', 'For handles, plates, and fortune-telling.'],
  feather: ['Feather', 'For arrows and wreaths.'],
  fang: ['Fang', 'Worn on a string, for courage.'],
  horn: ['Horn', 'For bows, and for drinking.'],
  crab_shell: ['Crab Shell', 'Crushed, it is medicine. Whole, it is a plate.'],
  venom: ['Venom', 'One drop heals. Two drops kill.'],
  silk: ['Spider Silk', 'Stronger than sinew.'],
  navi_dust: ['Navi Dust', 'What remains when a nava, the soul of a nameless child, fades in the light.'],
  slime: ['Marsh Slime', 'It moves, if you look at it long enough.'],
  stone_heart: ['Stone Heart', "It's warm. Don't ask why."],
  living_bark: ['Living Bark', 'It keeps growing, even after it is cut.'],
  samodiva_veil: ['Scrap of Samodiva Veil', 'Without her veil, a samodiva of the woods cannot return to the sky.'],
  zmey_scale: ['Zmey Scale', 'Warm as bread.'],
  romei_coin: ['Roman Solidus', 'With the face of Constantine the Fourth. Sells well.'],
  avar_buckle: ['Avar Buckle', 'With a griffin sinking its claws into a doe. Sells well.'],
  pirate_loot: ['Stolen Necklace', 'Somebody is weeping for it. Sells well.'],
  grain: ['Millet and Wheat', 'Bought from a merchant, ground on a hand mill.'],
  milk: ["Mare's Milk", 'For kumis and soured milk.'],
  vial: ['Clay Vial', 'For potions.'],
  saddle_horse: ['Saddled Steppe Horse', 'Short, shaggy, and tireless. You call, and he comes. Requires level 5.'],
  martenitsa: ['Red-and-White Thread', "A martenitsa. Asparuh tied one like it to his falcon's leg. It brings good health."],
  // Offerings
  karakondzhul_claw: ['Karakondzhul Claw', 'An offering for the shrine at Madara. Carried by the karakondzhul imps, the night demons of Ludogorie.'],
  black_pearl: ['Black Pearl', 'An offering for Cape Tirizis. Guarded by the vodniks, the water spirits of the Black Sea coast.'],
  storm_feather: ['Storm Feather', 'An offering for Thunder Peak. From the vihrushkas, the whirlwind spirits of Hemus, and from eagles.'],
  imperial_seal: ['Imperial Seal', "An offering for Trajan's Gate. Carried by the Romans in Thrace."],
  vampire_ash: ['Vampire Ash', "An offering for the Devil's Throat. From the vampires of the Rhodopes."],
  ember_heart: ['Ember Heart', "An offering for the Zmey's Nest. From the zmey whelps of Rila."],
  // Trophies
  trophy_karakondzhul: ["Karakondzhul's Horn", 'His one and only horn. Good for a gift, or an amulet.'],
  trophy_lamya: ["Lamya's Head", 'One of the three. The other two rolled into the sea.'],
  trophy_hala: ["Hala's Eye", 'It is still raining in there.'],
  trophy_strateg: ["The Strategos's Standard", 'Its eagle looks down now.'],
  trophy_vampir: ['Heart from the Throat', 'Run through with a hawthorn stake. Twice, just to be sure.'],
  trophy_zmey: ['Heart of the Zmey', 'It beats in time with the mountain.'],
  // Food
  raspberry: ['Wild Raspberries', 'Sweet, with the occasional beetle.'],
  mushroom: ['Porcini', "Are you sure it's a porcini?"],
  honey: ['Wild Honey', 'A gift from the bees. More or less willingly.'],
  bread: ['Flatbread', 'Round, warm, and torn by hand.'],
  cooked_meat: ['Roast Meat', 'Crisp on the outside, smoky on the inside.'],
  cooked_fish: ['Ember-Grilled Fish', 'Cooked on mullein leaves.'],
  mushroom_stew: ['Mushroom Stew', 'With savory and patience.'],
  pastarma: ['Pastirma', 'Beef cured beneath the saddle, seasoned with salt and more salt.'],
  fish_soup: ['Fisherman\'s Soup', 'A Danube recipe: more fish than water.'],
  kumis: ['Kumis', "Fermented mare's milk. The steppe in a cup."],
  honey_porridge: ['Millet Porridge with Honey', 'Food for a long vigil.'],
  kurban: ['Kurban Stew', 'A feast-day offering. Cooked for everyone, eaten together.'],
  banitsa: ['Coiled Banitsa', 'A pastry with honey. Your fortune is baked inside.'],
  rose_honey: ['Wild Rose Preserve', 'It smells like a May morning in Thrace.'],
  wedding_roast: ['Cheverme', 'Lamb on the spit, turned slowly, until the mountain itself is hungry.'],
  samodiva_tea: ['Mountain Tea with Edelweiss', 'Drink it in silence, facing the peak.'],
  hero_feast: ["Heroes' Feast", 'Meat, fish, honey, and song.'],
  // Potions
  potion_heal_1: ['Herbal Remedy', "It's bitter, so it must be working. Restores 50 health."],
  potion_heal_2: ['Strong Herbal Remedy', 'Restores 110 health.'],
  potion_heal_3: ['Wild Rose Remedy', 'Restores 200 health.'],
  potion_heal_4: ['Water of Life', 'From the spring you can only ever find once. Restores 330 health.'],
  potion_res_1: ['Mana Potion', 'Restores 45 mana.'],
  potion_res_2: ['Potion of the Navi', 'Restores 110 mana.'],
  potion_res_3: ['Tears of the Seven Lakes', 'Restores 220 mana.'],
  potion_stamina: ['Second Wind', 'Restores 60 stamina.'],
  elixir_swift: ["Hare's Foot", '+25% speed for one minute.'],
  elixir_power: ["Hero's Draught", '+8 power for 10 minutes.'],
  elixir_armor: ['Oak Bark Potion', '+45 armor for 10 minutes.'],
  rune_life: ['Rune of the Clan', 'Break it, and your ancestors will watch over you for 15 minutes.'],
  rune_storm: ['Rune of the Storm', '+6% critical strike chance for 15 minutes.'],
  rune_wrath: ['Rune of Wrath', '+14 power for 15 minutes.'],
  gift_karakondzhul: ['Gift of the Karakondzhul', '+10% speed for 20 minutes.'],
  gift_lamya: ['Gift of the Lamya', '+60 armor for 20 minutes.'],
  gift_hala: ['Gift of the Hala', '+8% critical strike chance for 20 minutes.'],
  gift_strateg: ['Gift of the Strategos', '-8% damage taken for 20 minutes.'],
  gift_vampir: ['Gift of the Vampire', '+8 health per second for 20 minutes.'],
  gift_zmey: ['Gift of the Zmey', '+12% damage for 20 minutes.'],
});
export default { ITEMS: out };

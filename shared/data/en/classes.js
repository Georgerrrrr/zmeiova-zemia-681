// English classes and peoples. branches is matched by index.
const E = (name, desc) => ({ name, desc });
export default {
  CLASSES: {
    warrior: { ...E('Bagatur', "The Khan's heavy horseman, first in the line and last to retreat. Takes blows on the shield, gathers rage from every exchange, and gives it back in the name of Tangra. Blocks and parries on instinct, and far more often behind a shield."),
      branches: [E('Shield of Pliska', 'Tank: endures, blocks, and protects the warband.'), E('Saber of the Clan', 'Damage: heavy critical blows and finishing strikes.'), E('The Horsetail Banner', 'Hybrid: damage with songs that heal and strengthen the warband.')] },
    berserker: { ...E('Kuker', 'The kukers are masked dancers who chase away winter and evil. Under this mask there is no one, only a winter on its way out: bells clanging, whirling through the horo dance, club in hand, wounds uncounted.'),
      branches: [E('The Mask', 'Damage: rare, crushing blows to one target.'), E('The Bells', 'Damage: a fast horo amid many enemies.'), E('The Pelt', 'Tank: a thick hide, a roar, and healing from the fight.')] },
    mage: { ...E('Volhv', 'A Slavic sorcerer who reads the sky and speaks with fire, hail, and lightning. Fragile up close, fearsome from afar: slows the enemy with ice and finishes them before they arrive. And one who knows the springs heals with living water.'),
      branches: [E('Living Fire', 'Damage: sets everything alight and burns over time.'), E('The Living Water', 'Healer: mends the warband with water that spills from one to another, and slows enemies with ice.'), E('Stairway to the Sky', 'Damage: instant lightning on the move.')] },
    ranger: { ...E('Archer', "A horn bow, a sinew string, and a falcon's eye. The archer keeps a distance, lays pit traps, and looses the Parthian shot that once broke whole legions."),
      branches: [E("Falcon's Eye", 'Damage: long aim and heavy shots from afar.'), E('Steppe Wind', 'Damage: volleys on the move against many enemies.'), E('Forest Hunter', 'Endurance: pits, poisons, and a cure for wounds.')] },
    priest: { ...E('Kolobar', 'A priest of Tangra and guardian of the people. Closes wounds with herbs, dew, and a ray of sunlight, and when needed, that same ray burns the unclean.'),
      branches: [E('Midsummer Herbs', 'Healer: mends the warband with herbs and dew.'), E('Face of the Sun', 'Damage: sunfire that heals you too.'), E('Covenant of the Clan', 'Guardian: shields and strength for the warband.')] },
    rogue: { ...E('Scout', "The Khan's eyes and ears beyond the rampart. Slips into the enemy camp like a shadow, leaves poison in the wound, and is gone in the smoke before anyone raises the alarm. An enemy's blade often meets this one, and glances away."),
      branches: [E('The Blade', 'Damage: critical strikes and death from ambush.'), E("The Serpent's Fang", 'Damage: poisons and bleeding that pile up.'), E('The Shadow', 'Tank: parries blows, lures the enemy, and vanishes in smoke.')] },
  },
  RACES: {
    bulgar: { ...E('Bulgar', "A people of the steppe, who came with the horses, the yurts, and the horsetail banner of Khan Asparuh. Children of Tangra, born in the saddle, they turned Ongal into a home and a victory over the Romans into a state."),
      trait: E('Born in the Saddle', 'You ride 5% faster. You call your horse twice as fast. You sometimes find an extra hide on a beast. +5 to Leatherworking.') },
    slav: { ...E('Slav', 'People of the river, the field, and the forest. The seven tribes and the Severi know every herb, and when the clan moves as one, even Hemus steps aside.'),
      trait: E('Strength of the Clan', 'Food and elixirs last 10% longer. You sometimes pick an extra herb. +5 to Herbalism.') },
    thracian: { ...E('Thracian', 'The last keepers of the burial mounds. They remember the songs of Orpheus, the wine of Dionysus, and the names of kings that other peoples have long forgotten.'),
      trait: E('Blood of Kings', 'Stuns and roots hold you 10% shorter. You see ore on the minimap from farther away. +5 to Mining.') },
    romei: { ...E('Roman', 'Citizens of the Empire of Constantinople who stayed in the old cities when the legions left. They know how to raise a wall, how to hold a line, and what peace costs.'),
      trait: E('Imperial Schooling', 'You buy 5% cheaper. Your gear wears out 30% slower. +5 to Smithing.') },
    zmey: { ...E('Zmey-Blooded', 'Born of the love between a maiden and a zmey, a dragon who can take human form. Scales gleam beneath their arms, small horns grow on their brows, and heat does not burn them. People honor them, and fear them a little.'),
      trait: E('Fire in the Veins', 'Fire burns you 5% less. You can hold your breath under water twice as long. +5 to Runes.') },
    samodiva: { ...E('Samodiva-Blooded', 'Children of samodivas, the wild women of the woods, whose veils were stolen. They walk without bending the grass, heal with dew, and hear the dance that others hear only in dreams.'),
      trait: E('Lightness of the Moon', 'At night, out of combat, you run 5% faster. Falls hurt half as much. +5 to Alchemy.') },
  },
};

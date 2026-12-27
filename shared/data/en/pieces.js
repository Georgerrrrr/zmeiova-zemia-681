// English stations and professions.
const E = (name, desc) => ({ name, desc });
export default {
  PIECES: {
    campfire: E('Campfire', 'The heart of every home. For cooking, warmth, and stories.'),
    workbench: E('Workbench', 'For leather, wood, and simple weapons.'),
    forge: E('Forge', 'Bellows, embers, and an anvil.'),
    loom: E('Loom', 'Where cloth and embroidery are born.'),
    cauldron: E("Herbalist's Cauldron", 'It boils, it bubbles, and sometimes it talks.'),
  },
  PROFESSIONS: {
    woodcutting: E('Woodcutting', 'Grows with every tree you fell. Yields wood, sturdy timber, and resin.'),
    mining: E('Mining', 'Stone, copper, iron, silver, and at last, dragonglass.'),
    herbalism: E('Herbalism', 'Herbs should be picked before sunrise. Well, later works too.'),
    fishing: E('Fishing', 'The Danube, the sea, and the mountain lakes feed the patient.'),
    cooking: E('Cooking', 'You can live off three dishes at once: health, stamina, or mana. Choose for the road ahead.'),
    smithing: E('Smithing', 'Heavy armor, swords, axes, maces, daggers, kuker bells, and rings for striking.'),
    leatherworking: E('Leatherworking', 'Leather armor, sheepskin coats, hooded cloaks, boots, and sewn charms.'),
    tailoring: E('Weaving', 'Embroidered shirts, robes for volhvs and kolobars, stitched capes, and bags.'),
    alchemy: E('Alchemy', 'Remedies, mana potions, and elixirs, from herbs and ghastly ingredients.'),
    woodcarving: E('Woodcarving', 'Bows, staves, shields, and carved trinkets.'),
    runes: E('Runes', 'Amulets, necklaces, guardian rings, runes of power, and the gifts of fallen bosses.'),
  },
};

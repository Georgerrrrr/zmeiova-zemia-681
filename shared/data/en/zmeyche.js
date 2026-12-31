// English texts of the dragonling day by day (shared/data/zmeyche.js) and of the evening event (shared/data/vecher.js).
const N = (name, text) => ({ name, text }), D = (name, text, done, nakit) => ({ name, text, done, nakit });
export default {
  ETAPI: { e0: N('Freshly hatched', 'The shell is still its hat.'), e1: N('Spreads its wings', 'The wings are bigger than the rest of it. It turns when it hears its name.'), e2: N('First spark', 'It sneezed and set fire to a blade of grass. It is very proud.'), e3: N('Carries and finds', 'It drags pebbles around and sniffs the ground for hidden things.'), e4: N('Youngster', 'The first little spikes are out. It no longer fits in your lap.'), e5: N('Flies beside you', 'Its shadow travels next to yours.'), e6: N('Proud dragon', 'It gazes far off like a dragon, then rests its head in your hand again.') },
  NRAVI: { smelo: N('Brave', 'It stands in front of you and growls in a funny way.'), lyubopitno: N('Curious', 'It digs everywhere and brings you pebbles.'), druzhelyubno: N('Friendly', 'It greets everyone who walks with you.'), skitnik: N('Wanderer', 'It runs ahead and looks out from high places.'), veselyak: N('Merry', 'It hops to the beat and hums.'), krotko: N('Gentle', 'It falls asleep beside you as soon as you sit down.') },
  DNI: {
    d_sledi: D('Tracks in the Dew', 'The dragonling has caught a scent and tugs at your shirt. Visit the three places with it.', 'The tracks were a hare\'s. The dragonling is sure it was enormous.', 'Hare\'s foot'),
    d_kamacheta: D('Pebbles for a Nest', 'It wants to arrange a nest. Gather and dig, and it will choose.', 'Of everything you gathered it took one leaf and guards it like gold.', 'Leaf necklace'),
    d_oblatsi: D('Clouds with Tails', 'Find a place to sit and watch the clouds together.', 'It counted seven dragons. You saw only sheep.', 'Stork feather'),
    d_pazach: D('The Little Guard', 'It has decided that today it protects you. Drive off twelve enemies while it growls.', 'It took the credit for all twelve.', 'Red thread'),
    d_patishta: D('New Legs', 'It cannot sit still today. Take it for a walk on foot.', 'It fell asleep standing, still in mid-step.', 'Tiny horseshoe'),
    d_ritam: D('Four Legs and a Tail', 'It heard a drum and cannot keep still. Dance a horo while it looks for the beat.', 'It stepped on you only nine times.', 'Little bell'),
    d_vartove: D('Who Lives Here', 'It wants to greet the land around. Take it to the three places.', 'It bowed to every stone. One may have bowed back.', 'Stone with a hole'),
    d_ogledalo: D('The Other Dragonling', 'A night noise has scared it. Stay with it somewhere quiet.', 'It relaxed and began to snore. The noise was its own belly.', 'Blue bead'),
    d_bilki: D('A Nose for Herbs', 'It sniffs everything in sight. Gather with it until it learns what is good.', 'It learned. No more nettles for breakfast.', 'Sprig of cranesbill'),
    d_ehoto: D('Outrunning the Echo', 'It called out and something answered. Walk with it until it outshouts the echo.', 'The echo gave up first.', 'Little horn'),
    d_smelost: D('The First Growl', 'It has been practicing its growl all morning. Go out with it against twelve enemies.', 'The growl still sounds like a sneeze, but the enemies ran.', 'Boar tooth'),
    d_svatba: D('Someone Else\'s Wedding', 'It has heard that people dance until morning at weddings. Two minutes will do.', 'It stole a small loaf and hid it under its wing.', 'Wedding posy'),
    d_granitsi: D('Its Own Land', 'A dragon guards its land. Show it how far that goes, across the three places.', 'It made the rounds like a master and was satisfied.', 'Oak acorn'),
    d_grea: D('A Tale about Grandmother', 'It wants you to tell it something. Sit down somewhere calm.', 'It listened with an open mouth and fell asleep before the end.', 'Piece of amber'),
    d_dar: D('A Gift for Tamira', 'It is plotting something in secret. Gather with it and do not ask.', 'Tamira got a lump of earth with a ribbon and said it was just what she needed.', 'Ribbon'),
    d_vrah: D('Where the Wind Blows', 'It spreads its wings at every gust. Set out on foot and let it lead.', 'The wind was blowing in circles, but the walk was a good one.', 'Eagle feather'),
  },
  SPOMENI: { ogan: { name: 'The First Fire',
    gore: 'You dream that you are high up. Snow is falling below, and people without a fire press against one another. You are warm and do not understand why they tremble.',
    dolu: 'You dream that you are small and cold. Something huge comes down from the dark, and everyone runs. Only one child stays and holds out an empty palm.',
    cyal: 'The dragon breathed into the child\'s palm, and the first fire was lit. Since then the dragons lay their eggs near people. But who later put the dragons themselves out?', nakit: 'Half a shell' } },
  VECHER: { horo: N('The Great Horo', 'The fire is high and the circle grows.'), nabeg: N('Attack on the Rampart', 'The horn sounds. Who will stand at the gate?'), burya: N('Storm with a Dragon', 'The sky turns black, and a dragon is fighting in the cloud.') },
};

// English lines for VOICE. Same ids as ../voice.js: <prefix>_<when>_<n>. Written to be spoken aloud.
const L = {
  // ===== Important people =====
  n_asparuh: { greet: ['Well met. Your saddle is still warm. Good.', 'Speak plainly. Tangra has no love for the long way round.', 'Ongal was the beginning. This is home.'],
    quest: ['I have work for a steady hand.', 'I do not give this task to just anyone.'], bye: ['Ride with Tangra.'], idle: ['From the Danube to Hemus. It is wide. And it is ours.', 'One arrow breaks easily. A bundle of arrows, never.'] },
  n_boyana: { greet: ["Come in, come in! A fire's no good from over there.", 'Scraped yourself up again. Sit, let me look at you.', "Have you eaten today? And don't you lie to me."], quest: ['Would you help me with a little something?'], bye: ['Be back before dark!'], idle: ['Who has been at my dough again?'] },
  n_kolobar_irtish: { greet: ['The sky is clear. The question is, are you?', 'I heard your footsteps before you set out.', 'Herbs are for the body. Words are for the rest.'], quest: ["The signs point to you. I didn't ask them to."], bye: ['May Tangra be the roof above you.'], idle: ['Sun, moon, and five wandering stars. Seven. Always seven.'] },
  n_kovach_chok: { greet: ["What? Talk! The iron's going cold!", 'Show me that blade. Oh. Oh, for shame.', "If you've never been burned, you're no smith."], bye: ["Don't let it rust!"], idle: ['Strike. One more. And again.'] },
  n_rada_tkach: { greet: ["Mind your feet, that's my yarn.", 'Red thread protects. White thread remembers.', 'That shirt is crying out for new embroidery.'], bye: ['May your road be light and full of color.'] },
  n_targovets_mitra: { greet: ['Ah, a person with a purse! My favorite kind.', 'You touched it, you bought it.', 'For you, a special price. A higher one.'], vendor: ['Take your pick, but pick up the pace.', "That one? You've got a good eye."], bye: ['Come again, and bring the purse!'] },
  n_konyar_altsek: { greet: ["Hush, you'll spook him.", 'A horse can see fear. And apples.', 'You cinch the saddle twice. Always twice.'], vendor: ['This one is fast. That one is clever. Which are you?'], bye: ['Easy road and a soft saddle.'] },
  n_kapitan_diza: { greet: ["Now that's the face of someone who can't swim.", 'I can feel a storm in my knee.', 'The sea has no doors. So it comes in where it likes.'], quest: ['I have something wet and dangerous for you.'], bye: ['Fair winds, landlubber.'], idle: ['The fish were bigger in my day. So were the lies.'] },
  n_solar_velko: { greet: ["Don't lick the merchandise!", 'Salt in the wound? It heals. And it teaches.', 'The sun does the work. I just gather it up.'], bye: ['Stay salty!'] },
  n_boila_telets: { greet: ["Halt! Oh, it's you. Pass.", "The river is quiet. I don't like it.", 'The watch never sleeps. The watch blinks slowly.'], quest: ['I need someone who comes back.'], bye: ['Keep both eyes open. Then find two more.'] },
  n_ribar_nestor: { greet: ["Shhh. They're biting.", "Sit down. But don't move.", 'It was this big! No, this big!'], bye: ['Tight lines.'] },
  n_knyaz_slavun: { greet: ['Bread and salt, friend.', 'The Severi remember the good, and the bad.', 'This forest is older than all of us.'], quest: ['My people will be watching what you do.'], bye: ['May your kin stand behind you.'] },
  n_dyado_radoy: { greet: ["Come closer, child, my ears aren't what they were.", 'Once upon a time… No, that one is for later.', 'Young and quick. So was I, a hundred years ago.'], quest: ['My legs refuse, but yours are sound.'], bye: ['Go in good health, child.'], idle: ['The marsh is singing again tonight.'] },
  n_tribun_marcel: { greet: ["Password? Well, I've forgotten it too.", 'Thirty years on this wall. The view is lovely.', "Rome may yet send my relief. Don't you think?"], quest: ['Soldier! I have orders. My own.'], bye: ['Dismissed.'] },
  n_strazhar_kardam: { greet: ['Through the pass? Dress warm.', 'Hear that wind? It carries something.', 'The mountain does not forgive. But it does warn you.'], quest: ['I need someone with strong legs.'], bye: ['Watch your step.'] },
  n_vrachka_yana: { greet: ['I knew you would come at this very moment.', 'Give me your hand. No, the other one.', 'The ember crackles. That is a good sign. I think.'], quest: ['I saw you in the coals. You were bringing me something.'], bye: ['Never walk beneath a rainbow.'] },
  n_letopisets_teofan: { greet: ['Wait, wait, let me dip my pen.', 'And how do we spell your name in Greek?', 'History is whatever somebody managed to write down.'], quest: ['I need an eyewitness. One with a sword.'], bye: ['Do try to survive. For accuracy.'] },
  n_nestinarka_stana: { greet: ['Tread lightly. The earth is warm.', 'The fire knew you.', 'Fear the embers, and the embers will burn you.'], quest: ['The fire asked for you. I only carry the message.'], bye: ['Clean embers beneath your feet.'], idle: ['The drum is already beating. Do you hear it?'] },
  n_tsarkinya_zia: { greet: ['Speak softly. They are sleeping.', 'My forebears were kings here. Now I tend sheep and graves.', 'Wine is for the living. The first sip is for the others.'], quest: ['The dead have a request. I translate.'], bye: ['May you be long remembered.'] },
  n_bagatur_onglal: { greet: ['Ha! At last, somebody with a weapon!', 'Peace, they tell me. I see spears.', 'At Ongal I stood in the first rank. And the second. It was a long day.'], quest: ["Grab your weapon. You'll need it."], bye: ['Hit them first!'] },
  n_arhont_irina: { greet: ['Welcome to the city of seven hills.', 'Empires come and go. The aqueduct stays.', 'Speak. I have ten petitioners behind you.'], quest: ['The city will be in your debt.'], bye: ['Take care on the road.'] },
  n_kavhan_mavar: { greet: ['Be brief.', 'The Khan asks. I answer. You act.', 'The warband is ready. Are you?'], quest: ['Listen closely. I will not repeat it.'], bye: ['Go.'] },
  n_zmeyova_nevesta: { greet: ["Don't fear my eyes. One gets used to them.", 'Do you feel the warmth? He is thinking of me.', 'Nine years. I still dream of the clouds from above.'], quest: ['I will ask something hard of you.'], bye: ['Never look straight into the flame.'], idle: ['The peak was glowing last night.'] },
  n_ovchar_stamen: { greet: ["Hey! Seen a sheep, by any chance?", 'The mountain is kind, if you say hello to it.', 'The dog likes you. Then again, he likes everyone.'], quest: ['Say, you know how to fight, right?'], bye: ['Off you go, and stay well!'] },
  n_samodivka_denitsa: { greet: ['You can see me? Most people look right through.', 'The earth is so… heavy.', 'Do you hear them dancing? No? Lucky you.'], quest: ['Would you steal something for me? With a kind heart?'], bye: ['Dew upon your path.'] },

  // ===== Townsfolk and heroes =====
  g: {
    greet: ['Well met!', 'Good health to you!', 'Tangra grant you good fortune!', 'What brings you here?', 'Have you come far?'],
    bye: ['Safe travels!', 'Stay well.', 'Until we meet again.', 'Mind yourself after dark.'],
    vendor: ['Look all you like, as long as you have coin.', 'Everything is fresh. Even the knives.', 'I have just the thing for you.', 'A fine purchase!', "Don't haggle with me, I've a child to feed."],
    quest: ['Have you a moment? I need help.', 'You are the very one I was waiting for.', 'Hear me out, this matters.'],
    idle: ["The weather's turning.", 'They say something walks along the rampart at night.', 'Tomorrow will be better.', 'A fine day for the road.', 'Have you heard? The Khan is building again.'],
    levelup: ['One more step up!', 'I can feel my strength growing!', 'They will sing of this by the fire!'],
    low_hp: ["I'm losing blood!", 'I need healing, quickly!', 'Much more of this and I fall!'],
    no_mana: ["I haven't the strength for that!", 'Not yet!', 'I need to catch my breath.'],
    cant: ["That won't work.", "It's too far.", "I can't do that.", "It isn't ready yet."],
    aggro: ['For my kin!', 'Come on, then!', 'Tangra is with me!'],
    death: ['Remember me…', 'Not here… not now…'],
  },
  s_m: { greet: ["Come closer, I don't bite.", "Go on, I'm listening."], levelup: ["Now that is a hero's work!"], death: ['I fall… with honor…'] },
  s_f: { greet: ['Hello, what have you brought?', "Tell me, I'm listening."], levelup: ['My mother should have seen that!'], death: ['Let them cover me with flowers…'] },

  // ===== Peoples =====
  r_bulgar: { greet: ['Wind in your mane!'], levelup: ['My forefathers are watching from the sky!'], aggro: ['Forward, as we did at Ongal!'], low_hp: ["I'm still in the saddle!"], idle: ['I miss the steppe. But here there is water.'] },
  r_slav: { greet: ['Peace upon your home!'], levelup: ['My kin will be proud!'], aggro: ['Perun, watch this!'], low_hp: ['Mother Earth, hold me up!'], idle: ['Soon it will be time to mow the hay.'] },
  r_thracian: { greet: ['Wine first, or words?'], levelup: ['The old kings make way for me!'], aggro: ['The song is over!'], low_hp: ['My burial mound can wait a while!'], idle: ['Orpheus once sang here.'] },
  r_romei: { greet: ['Health and good order!'], levelup: ['Worthy of a triumph!'], aggro: ['Hold the line!'], low_hp: ['My shield is giving way!'], idle: ['A legion built this road. You can tell.'] },
  r_zmey: { greet: ['Warmth to you, traveler.'], levelup: ['The fire in me has grown!'], aggro: ['You are going to burn!'], low_hp: ['My flame is dying!'], idle: ['At night I dream of wings.'] },
  r_samodiva: { greet: ['May your step be light.'], levelup: ['The moon smiled at me!'], aggro: ['Join the dance, if you dare!'], low_hp: ["I'm fading…"], idle: ['The grass is whispering your name.'] },

  // ===== Bosses =====
  m_boss_karakondzhul: { aggro: ["Who walks in the dark? I'll be riding on your back!"], boss_phase: ["It's a long time till cockcrow! A long, long time!", 'Little brothers! Over here! Meat!'], death: ['The roosters… no… too soon…'] },
  m_boss_lamya: { aggro: ['Three throats have I, and all three thirst!'], boss_phase: ["I drank the rivers! I'll drink you too!", 'One head was sleeping. You woke it!'], death: ['The water… will drown… you all…'] },
  m_boss_hala: { aggro: ['I am the hail upon your harvest!'], boss_phase: ['The sky is falling! Run, little grain!', 'I will eat the sun, and then you!'], death: ['I grow still… Do you hear the silence?'] },
  m_boss_strateg: { aggro: ['Barbarians have no state. They have graves.'], boss_phase: ['Fire! Drown them in fire!', 'Form up! Shields! Not one step back!'], death: ['Constantine… will pay… tribute…'] },
  m_boss_vampir: { aggro: ['I hear your heart. It beats much too fast.'], boss_phase: ['Rise, unburied ones! We have a guest!', 'One more drop. Only one more.'], death: ['At last… morning…'] },
  m_boss_zmey: { aggro: ['I was god of this peak before there was anyone to name it.'], boss_phase: ['Burn, as the stars burn!', 'My children! I need your wings!'], death: ['Marena… it no longer… hurts…'] },

  // ===== Travelers under escort =====
  m_putnik_kulin: { greet: ['Chisel in my belt, hammer in my hand. Let us go.'], idle: ['This is a good stone. So is this one. That one is lying.'], low_hp: ['Hit them! I only hit rocks!'], bye: ['There is the cliff. Do you see the horse? I see it.'] },
  m_putnik_kalinka: { greet: ['Will you hold my hand?'], idle: ["Right, left, right… that's how you dance it."], low_hp: ["I'm scared! Make them go away!"], bye: ["Daddy! Daddy, I'm home!"] },
  m_putnik_vardan: { greet: ['I walk, you guard. An honest bargain.'], idle: ['These goods are worth three horses. Tell no one.'], low_hp: ['Take that one! I am only a merchant!'], bye: ['We made it, and my purse is whole! Wonders!'] },
  m_putnik_prokopii: { greet: ['I packed ink, quills, and a little courage. Very little.'], idle: ['Write this down: we set out by daylight, and marched bravely.'], low_hp: ['Not the scrolls! And not me!'], bye: ['Deultum! Who drank from this fountain before me? A legion, it says!'] },
  m_putnik_kuber: { greet: ['The leg will heal. An oath does not.'], idle: ['He stood on the left, I on the right. That is how they knew us.'], low_hp: ['Come on, then! One leg is enough for you!'], bye: ['Drink, brother. I am late, but I came.'] },
  m_putnik_ruzha: { greet: ["Let's go, the drum won't wait."], idle: ["I'm not crying. It's the veil."], low_hp: ['Today? It had to be today?'], bye: ['Do you hear the bagpipe? It plays for me!'] },

  // ===== Ringleaders and human foes =====
  m_pepelen_starets: { aggro: ['Step onto the embers, child. I will teach you.'], death: ['At last… it is cold…'] },
  m_zalmoks: { aggro: ['A guest! Pour the wine, the feast is not over!'], death: ['My cup… who will… fill it…'] },
  m_rosina: { aggro: ['Join the dance. It is a long way till dawn.'], death: ['Who will… lead it… now…'] },
  m_voivoda_dragul: { aggro: ['So the Khan sends children now?'], death: ["Tell him… that I'm sorry…"] },
  m_kapitan_kosta: { aggro: ['I heard you! Only one ear, but I heard you!'], death: ["She's going… under…"] },
  m_avarski_kapkan: { aggro: ['The griffin will tear you open!'], death: ['The Khagan… will hear of this…'] },
  m_kentarh_leontii: { aggro: ['Kneel before the Empire!'], death: ['Who will… give the order…'] },
  m_getski_tsar: { aggro: ['Who wakes the king?'], death: ['Free… of the throne…'] },
  m_razboinik: { aggro: ['Your purse or your life!', "I'll have them both!"], death: ['Bad… bargain…'] },
  m_pirat: { aggro: ['Over the side and at them!', 'This one pays in blood!'], death: ['Down to the deep…'] },
  m_avarin: { aggro: ['For the Khagan!'], death: ['My horse…'] },
  m_stratiot: { aggro: ['Barbarian! To arms!'], death: ["They still haven't… paid me…"] },
  m_cheren_nestinar: { aggro: ['The fire is hungry!'], death: ['It burns… beautifully…'] },
  m_vampir: { aggro: ['You are so warm…'], death: ['Soil… again…'] },
  m_yuda: { aggro: ['Forget the way home!'], death: ['My hair…'] },
  m_samodiva_mob: { aggro: ['You trod on our dance!'], death: ['My veil…'] },
};
const VOICE = {};
for (const [prefix, groups] of Object.entries(L)) for (const [when, list] of Object.entries(groups)) list.forEach((text, i) => { VOICE[`${prefix}_${when}_${i + 1}`] = { text }; });
export default { VOICE };

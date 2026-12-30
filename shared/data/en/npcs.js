// English names, titles and greetings of the people. Greetings are voiced.
import { when } from '../../starts.js';
const N = (name, title, greeting) => ({ name, title, greeting });
const guide = (name, greeting) => N(name, 'Caravans and Horses for Hire', greeting);
const inn = (name, sex, greeting) => N(name, sex === 'f' ? 'Mistress of the Inn' : 'Master of the Inn', greeting);
export default { NPCS: {
  // ===== Veregava =====
  ...when('veregava', {
    ratimir_mlad: N('Ratimir', 'Prince of the Severi', 'My clan has guarded this pass for as long as anyone remembers. Now you guard it too.'),
    dobromira: N('Dobromira', 'Elder of the Clan', 'Sit by the hearth first. Bad news is best heard in the warmth.'),
    hoten: N('Hoten', 'Scout', 'There are strange tracks on the path. Yours I know. The others I do not.'),
    saban: N('Saban', 'Bagatur of Asparuh', 'We came for water and pasture. If we find friends too, all the better.'),
    vitan: N('Vitan', 'Carpenter', 'Speak quietly. And keep the knife away from the gusla, if you see it.'),
    radota: N('Radota', 'Carpenter and Leatherworker', 'An axe, patience and dry wood. I have two of the three.'),
    nezhka: N('Nezhka', 'Salt Merchant', 'Salt comes from the sea, honey from the forest. They meet at my stall.'),
    stoimir: guide('Stoimir', 'The horse can cross the pass in its sleep. You just hold on.'),
    lyubitsa: inn('Lyubitsa', 'f', 'The roof is low, but the fire is for everyone. Come in.'),
  }),
  // ===== Ongal =====
  asparuh_ongal: N('Khan Asparuh', 'Son of Kubrat', 'My father left one bundle of arrows and five sons. I have carried my arrow this far.'),
  tamira: N('Tamira', 'Keeper of the Fire', 'This fire has burned since we set out. I do not guard it. It guards us.'),
  negavon: N('Negavon', 'First Scout', 'Quiet. Look first, speak later. That is how you live long beside a great river.'),
  ohsun: N('Ohsun', 'Master of the Rampart', 'Wood, earth, and salt on your brow. A rampart needs nothing else.'),
  sivin: N('Sivin', 'Caravan Merchant', 'I came with a full cart. I will leave with a full cart. You will help me with the part in between.'),
  korsis: guide('Korsis', 'My horses remember every ford from the Dnieper to here. I remember fewer.'),
  aruna: inn('Aruna', 'f', 'The yurt is narrow, but the heart of the clan is wide. Come in where it is warm.'),
  chepa: N('Chepa', 'Keeper of the Herds', 'Do not walk behind the mare. In front of her is not wise either.'),
  dobryan: N('Dobryan', 'Elder of the Fishermen', 'The water gives to the patient. To the hungry it gives only mud.'),
  mlada: N('Mlada', 'Herbalist', 'Show me your tongue. Good. Now tell me why you have come.'),
  turdan: N('Turdan', 'Bagatur of the Gate', 'The gate opens outward. For the enemy it does not open at all.'),
  ilga: N('Ilga', 'Scout', 'You walked past two of mine. You did not see them, did you?'),
  valko: N('Valko', 'Boatman at the Ford', 'The river is wide, and my mouth is wider. Tell me where to.'),
  eshach: N('Eshach', 'Guard of the Horseshoe', 'Three sides are hill. The fourth is me.'),
  dena: N('Dena', 'Shepherd of the Ribs', 'My goats have walked every hill here. I came after them, swearing.'),
  // ===== Inns =====
  gostilnitsa_milena: inn("Milena", 'f', "Come in, come in! It is warm, the soup is on the fire, and your bed is already waiting."),
  gostilnik_agaton: inn("Agathon", 'm', "Sailor or landsman? No matter, both kinds sleep like stones under my roof."),
  gostilnitsa_tuga: inn("Tuga", 'f', "The Danube is cold and my fire is hot. An easy choice."),
  gostilnik_dragan: inn("Dragan", 'm', "Whoever is a stranger, come in. Whoever is hungry, sit down."),
  gostilnitsa_baba_vela: inn("Granny Vela", 'f', "Oh, my dear, just look at you! Lie down, I will tuck you in with the goat blanket."),
  gostilnik_tsenzorin: inn("Censorinus", 'm', "One bed, one blanket, no questions. Except for one: will you stay?"),
  gostilnitsa_zlata: inn("Zlata", 'f', "You have climbed high, so you will sleep well. Make yourself at home."),
  gostilnik_leontiy: inn("Leontius", 'm', "Welcome to the oldest house on the peninsula. The wine is older still."),
  gostilnitsa_rodopa: inn("Rhodopa", 'f', "Whoever fights in my inn washes the bowls afterward. Is that clear?"),
  gostilnik_bitus: inn("Bithus", 'm', "Sit, drink, forget the road. I will remember it for you."),
  gostilnitsa_teodora: inn("Theodora", 'f', "A room with a view of seven hills. All right, two of them."),
  gostilnik_velizar: inn("Velizar", 'm', "The bed is hard, the soup is thick, the sleep is deep. What more do you need?"),
  gostilnitsa_bozhana: inn("Bozhana", 'f', "The mountain takes your strength and I give it back. Come to the hearth."),
  // ===== Pliska =====
  asparuh: N('Khan Asparuh', 'Ruler of the Bulgars', 'Come closer. The ground beneath you is ours now, and I want to know who will guard it.'),
  boyana: N('Boyana', 'Keeper of the Hearth', 'Welcome to the fire. Are you hungry, or only lost?'),
  kolobar_irtish: N('Irtish', 'High Kolobar', 'Tangra sees everything. I see only half of it, but I have the better memory.'),
  kovach_chok: N('Chok', "The Khan's Smith", 'Talk fast, the iron is going cold.'),
  rada_tkach: N('Rada', 'Weaver and Woodcarver', 'Every stitch is a word. What would you like to say?'),
  targovets_mitra: N('Mitra', 'Merchant', 'Look, touch, pay. In that order.'),
  konyar_altsek: N('Altsek', 'Master of Horses', "A rider without a horse is half a person. Come, let's make you whole."),
  vodach_pliska: guide('Dometa', 'The road is long, but my horses outrun bad news.'),
  // ===== Odesos =====
  kapitan_diza: N('Diza', 'Old Seafarer', 'The sea gives and the sea takes. Lately it mostly takes.'),
  solar_velko: N('Velko', 'Salt Maker', 'Salt is white gold, my friend. Only it stings.'),
  targovka_zoya: N('Zoya', 'Harbor Merchant', 'Goods from three seas, at prices from four.'),
  kozhar_grod: N('Grod', 'Tanner and Woodcarver', 'Leather remembers the knife. Wood remembers the hand.'),
  vodach_odesos: guide('Organa', 'Where shall the hooves carry you?'),
  // ===== Dorostol =====
  boila_telets: N('Boila Telets', 'Warden of the Danube', 'From the far bank the Khazars watch. From this one, I do.'),
  ribar_nestor: N('Nestor', 'Fisherman', 'Quiet. The fish are listening to you.'),
  targovets_maksim: N('Maxim', 'Merchant, writes to the chronicler Theophilus', 'The Empire left. Trade stayed.'),
  kozhuhar_kubiar: N('Kubiar', 'Master of Bows and Bridles', 'A bow takes one year to make. And one fool to break.'),
  vodach_dorostol: guide('Kubrata', "Climb up while the horse is in a good mood."),
  // ===== Sexaginta Prista =====
  knyaz_slavun: N('Ratimir', 'Prince of the Severi', 'The Khan left us our land and gave us his word. We shall see which weighs more.'),
  bilyarka_vida: N('Vida', 'Herbalist', "Don't step on that. Well, it does heal best once it's been stepped on."),
  targovets_kalist: N('Callistus', 'River Merchant', "It came from Rome by way of three fires. That's why it's cheap."),
  vodach_prista: guide('Boril', 'The caravan leaves the moment you are aboard.'),
  // ===== Storgozia =====
  dyado_radoy: N('Grandfather Radoy', 'Elder of the Moesian Slavs', 'Sit down, child. The tale is long, and the marsh is near.'),
  kovach_onegavon: N('Onegavon', 'Smith', 'The Avars forged well. We forge better.'),
  targovka_neda: N('Neda', 'Grain Merchant', 'The grain is good this year. Whoever survives will eat.'),
  vodach_storgozia: guide('Tsveta', 'Hold on to the mane, not to me.'),
  // ===== Bononia =====
  tribun_marcel: N('Marcellus', 'The Last Tribune', "I have guarded this wall for thirty years. Nobody ever told me to stop."),
  kamenar_mukapor: N('Mukapor', 'Stonemason', 'Stone speaks. The giants south of here positively shout.'),
  targovets_apolinar: N('Apollinaris', 'Merchant', 'Are you buying, or just providing shade?'),
  vodach_bononia: guide('Ratiarius', 'Roman roads, Bulgar horses. There is nothing better.'),
  // ===== Zikideva =====
  strazhar_kardam: N('Kardam', 'Guardian of the Passes', 'Three things come through this pass: wind, wolves, and trouble.'),
  vrachka_yana: N('Yana', 'Reader of Embers', 'The ember said you would come. It said something else too, but that will cost you gold.'),
  kozhuhar_mostich: N('Mostich', 'Furrier', 'The bear agrees. I asked her.'),
  targovka_elena: N('Elena', 'Merchant', 'Come on up the hill, there is nothing nice at the bottom.'),
  vodach_zikideva: guide('Zhivko', 'The road is steep, but the horse knows it.'),
  // ===== Mesemvria =====
  letopisets_teofan: N('Theophilus', 'Chronicler', 'I am writing that a new people has come from beyond the Danube. Help me write it truthfully.'),
  alhimik_evdokia: N('Eudokia', 'Alchemist', "Don't breathe in too deeply. Actually, don't breathe in."),
  targovets_fotii: N('Photius', 'Sea Trader', "It's legal. Nearly all of it."),
  vodach_mesemvria: guide('Kalina', 'The road by the sea is the prettiest. And the windiest.'),
  // ===== Deultum =====
  nestinarka_stana: N('Stana', 'First of the Nestinari', 'Fire does not burn those who love it. It burns the others.'),
  tkachka_marula: N('Marula', 'Mistress of Cloth', 'The spider was the first weaver. I am the second.'),
  targovets_vasil: N('Basil', 'Customs House Merchant', 'No tolls. For now.'),
  vodach_deultum: guide('Sitalk', 'Through Strandzha? You pay in advance.'),
  // ===== Beroe =====
  tsarkinya_zia: N('Zia', 'Keeper of the Mounds', 'Under every hill here sleeps a king. The trouble is, they have stopped sleeping.'),
  bagatur_onglal: N('Ongal', 'Bagatur of the Southern Line', 'The Romans signed a peace. Somebody ought to tell their soldiers.'),
  kovach_teres: N('Teres', 'Weaponsmith', 'We forge the old way: with wine and cursing.'),
  targovka_bendida: N('Bendida', 'Rose Merchant', 'The rose is for love. The bottle is for afterwards.'),
  vodach_beroe: guide('Kotys', 'Thracian horses. Homer wrote about them.'),
  // ===== Philippopolis =====
  arhont_irina: N('Irene', 'Governor of the City', 'This city has seen Philip, Trajan, and the Goths. It will see you, too.'),
  uchitel_simokat: N('Simocatta', 'Teacher of Every Craft', 'The hand learns faster than the head, but do listen to them both.'),
  targovets_lav: N('Leo', 'Wholesaler', 'On the seven hills everything is for sale. Except the hills.'),
  vodach_philipopol: guide('Epiphanius', 'Serdica, Beroe, Ongal? Name it.'),
  // ===== Serdica =====
  kavhan_mavar: N('Boila Tarban', "The Khan's Right Hand", 'I speak in the name of the Khan. And he does not like to wait.'),
  zmeyova_nevesta: N('Marena', "The Zmey's Bride", 'For nine years I lived in the nest. I do not hate him. But he has to be stopped.'),
  lechitel_urban: N('Urban', 'Healer at the Hot Springs', 'Warm water, a clean bandage, and fewer heroics.'),
  targovets_serd: N('Dentur', 'Forum Merchant', 'Buy two, and the third still costs money.'),
  vodach_serdika: guide('Parvan', 'All roads set out from here. Few come back.'),
  // ===== Pautalia =====
  ovchar_stamen: N('Stamen', 'Mountain Shepherd', 'I had three hundred sheep. Now I have two hundred, and one very full wolf.'),
  samodivka_denitsa: N('Denitsa', 'Maiden Without a Veil', 'Someone stole my veil. Ever since, I walk, when I used to fly.'),
  rezbar_stroil: N('Stroil', 'Carver and Tanner', 'The wood knows what it wants to become.'),
  targovka_iskra: N('Iskra', 'Spa Merchant', 'Hot spring, hot bread, cool prices.'),
  vodach_pautalia: guide('Goran', 'Further up there are only eagles. I take you down.'),
} };

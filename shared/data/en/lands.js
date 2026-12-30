// English names and notes of the lands (shared/data/lands.js) and of what the sources say about the quests (shared/data/history.js).
import { when } from '../../starts.js';
const L = (name, ruler, history, invented) => ({ name, ruler, history, ...(invented ? { invented } : {}) });
export default {
  LANDS: {
    ongal: L('Ongal', 'Khan Asparuh', 'The camp among rivers and marshes and the campaign of Constantine IV are described by Theophanes and Nikephoros. The exact place is disputed.', 'The people of the camp, the herds, the fishermen by the liman, the assaults, Kentarch Marian and the families led across.'),
    veregava: L('The Pass of Veregava', 'Prince Ratimir', 'Theophanes writes that the Bulgars move the Severi east of the pass of Veregava. It is most likely the Rish Pass of today.', 'Ratimir and his clan, the village by the pass and the skamari in it: the real skamari are known from other years.'),
    pliska: L('Pliska and Dobrudzha', 'Khan Asparuh', 'The Bulgars cross the Danube, and in 681 the empire makes peace and pays tribute.', 'The karakondzhul under Madara, the bandits and the people of Pliska.'),
    tribes: L('The Seven Tribes', 'Khan Asparuh', 'Theophanes writes of the seven Slavic tribes and of the Severi. How far west the land reached is disputed.', 'The oaths, the envoys and the creatures of the mountain.'),
    zagore: L('Zagore', 'Khan Tervel', 'Justinian II cedes the region to Tervel for the help in regaining his throne. Its extent is disputed.', 'The present quests here: they are still from the time of Asparuh.'),
    sredets: L('Sredets', 'Khan Krum', 'In 809 Krum takes Serdica. Its Slavic name Sredets is from later.', 'The zmey, the ice halas and the present quests.'),
    mesemvria: L('Mesemvria and Debelt', 'Khan Krum', 'In 812 Krum takes Debelt and Mesemvria.', 'The black nestinari, the zmeitsas and the present quests.'),
    otvad_dunav: L('Beyond the Danube', 'Khan Krum', 'How far the lands north of the Danube reached is disputed.'),
    plovdiv: L('Plovdiv and the Rhodopes', 'Prince Boris', 'By the middle of the ninth century the city and the Rhodopes are Bulgarian. The year is approximate.', 'The vampires, the priest and the present quests.'),
    ohrid: L('Ohrid and Macedonia', 'Prince Boris', 'The conversion begins in 864. Clement reaches the lands around Ohrid after 886.'),
    aheloy: L('Acheloos and the Three Seas', 'Tsar Simeon', 'The battle of Acheloos is from 917. How far the state reached towards the seas is disputed.'),
  },
  HISTORY: {
    ...when('veregava', {
      q_ver_kopita: { text: 'The sources do not say when exactly the Bulgars reach the pass. The meeting with the Severi here is invented.' },
      q_ver_vazhe: { text: 'The skamari are Balkan bandits known from Menander and Theophanes, but for other years. Lupin is invented.' },
      q_ver_dah: { text: 'The military handbook Strategikon writes that the Slavs hide under water and breathe through hollow reeds.' },
      q_ver_koli: { text: 'Theophanes writes that the Bulgars move the Severi east of the pass of Veregava. Whether they were allies or subjects is disputed.' },
    }),
    q_on_wall: { text: 'The stronghold among marshes and rivers is described by Theophanes. Ohsun and the repair are invented.' },
    q_on_feathers: { text: 'Theophanes and Nikephoros write that Kubrat told his sons not to part. The bundle of arrows is a legend, also told of the Scythian king Skilurus.' },
    q_on_bread: { text: 'The sources speak of an alliance with the Slavs after the crossing of the Danube. These fishermen and the cup are invented.' },
    q_on_horn: { text: 'Bows of wood, horn and sinew are known from steppe burials. Ohsun and the quest are invented.' },
    q_on_ships: { text: 'Constantine IV moves against Ongal by land and by water: so write Theophanes and Nikephoros.' },
    q_on_siege: { text: 'In the sources the Romans stand before the stronghold and dare not attack. The assaults here are invented.' },
    q_on_night: { text: 'The chroniclers do not mention a strike on the supply wagons. Some modern retellings imagine the battle that way. The wagons and the guards are invented.' },
    q_on_emperor: { text: 'The emperor leaves for Mesemvria because of his ailing feet, and the army decides he is fleeing: so writes Theophanes.' },
    q_on_grab: { text: 'The legend of the dragon under Ongal and the Dragon Ribs are invented for the game. They are in neither the sources nor the folklore.' },
    q_on_danube: { text: 'The pursuit across the Danube is in the sources. Irna and the families are invented.' },
    q_on_podkova: { text: 'Theophanes and Nikephoros describe an unassailable place among cliffs, marshes and rivers. The valley is real, near present-day Niculitel in Romania. The name Horseshoe, the wall and the assault are invented.' },
    q_on_dol: { text: 'According to the sources the Bulgars pursue the retreating army and many fall. The Iron Dale and its name are invented.' },
    q_on_heart: { text: 'Where exactly Ongal was is disputed to this day: north of the Danube delta or south of it. Eshach, Dena and their argument are invented.' },
    q_severi: { text: 'The Severi are mentioned by Theophanes. The prince and the oath are invented.' },
    q_tribes: { text: 'The seven Slavic tribes are in Theophanes. The oaths here are invented.' },
    q_avars: { text: 'The land of the Avars as the western edge is in Theophanes. The camp is invented.' },
    q_treaty: { text: 'The peace of 681 and the tribute are in the sources. The copy and its journey are invented.' },
    q_681: { text: 'The peace of 681 is the recognition of the new state. The meeting with the khan is invented.' },
  },
};

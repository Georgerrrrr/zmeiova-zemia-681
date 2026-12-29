# Модели, анимации и материали: източници

| Файл | Източник | Автор | Лиценз | Адрес |
|---|---|---|---|---|
| `anim.bin` (част от клиповете: скок с удар, ритник, въртене, блок, попадение, смърт, седене) | KayKit Character Pack: Adventurers 1.0 | Kay Lousberg | CC0 1.0 | https://kaylousberg.itch.io/kaykit-adventurers |
| `anim.bin` (ходене, джогинг, бягане, спринт и назад: записи 07_01, 35_17, 16_46, 69_36; плуване: 125_06 кроул и 125_01 бруст; за ритъма на сечта и двуръчните удари: 79_01, 02_07) | CMU Graphics Lab Motion Capture Database, във вид BVH | Carnegie Mellon University; преобразуване в BVH: Bruce Hahne (cgspeed.com) | свободно, вкл. в търговски проекти; самите записи не се препродават отделно | http://mocap.cs.cmu.edu ; https://github.com/una-dinosauria/cmu-mocap |
| `anim.bin` (клипове за скелети) | KayKit Character Pack: Skeletons 1.0 | Kay Lousberg | CC0 1.0 | https://kaylousberg.itch.io/kaykit-skeletons |
| `human.bin` (глави, ръце и пропорции на хората) | MakeHuman, основна мрежа и форми | MakeHuman Community | CC0 1.0 | http://www.makehumancommunity.org |
| `mat.bin` (плат, вълна, кожа, козина, кора, камък, метал) | Poly Haven: poly_wool_herringbone, caban, rough_linen, brown_leather, curly_teddy_natural, bark_willow_02, rock_boulder_dry, metal_plate_02 | Poly Haven | CC0 1.0 | https://polyhaven.com/textures |
| `../hd/chars-*.webp` (HD материали за „високо“ и „ултра“) | Poly Haven: poly_wool_herringbone, caban, rough_linen, brown_leather, fabric_leather_02, quatrefoil_jacquard_fabric, wool_boucle, curly_teddy_natural, bark_willow_02, rock_boulder_dry, metal_plate_02; останалите слоеве (кожа, коса, козина, люспи, ризница, шевици, черги) са рисувани от код | Poly Haven; авторски | CC0 1.0 | https://polyhaven.com/textures |

`mat.bin` пази само обработени и смалени височини, цветове и грапавост от снимките; шарките на шевиците, ризницата и люспите са рисувани от код.
The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.

Анимациите са пренасочени към собствен скелет и пропорции. Замахът на ръцете при бягане е доработен, а ударите с меч, брадва, двуръчно, копие, нож и жезъл, париране, заклинанията по школи, сеченето, копаенето, брането, лъкът, скокът, претъркулването, ездата и жестовете в `anim.bin` са авторски, направени за играта.
Хорото се смята в движение от `client/js/render/entities-horo.js`.

Дрехите, оръжията, зверовете, змейовете, останалите чудовища и постройките се строят от собствен код в `client/js/render/`; човешките лица на част от чудовищата са преваяни от `human.bin`.

CC0 1.0: https://creativecommons.org/publicdomain/zero/1.0/

Чертите на лицата (133 промени на формата в `human.bin`) са извлечени с `tools/lica/bake.py` от MakeHuman, https://github.com/makehumancommunity/makehuman, моделите и промените им са CC0 1.0.

Моделираните прически в `kosi.bin` (мрежи и текстури) са от MakeHuman 1.1.1 (пакет makehuman-data), нагодени с `tools/lica/kosi.py`. Според LICENSE.md, раздел C, на проекта всички модели, дрехи и текстури са CC0 1.0.

import json,os,subprocess
from concurrent.futures import ThreadPoolExecutor
N='''leafy_grass brown_mud_dry marble_cliff_01 coast_sand_01 snow_02 forest_leaves_02 raked_dirt cobblestone_floor_08 rocks_ground_01 aerial_rocks_04
forrest_ground_01 sparse_grass dry_ground_rocks brown_mud_03 forest_leaves_03 forest_leaves_04 cliff_side mossy_rock cobblestone_floor_04 cobblestone_floor_13 gray_rocks rocky_trail
medieval_wall_01 castle_wall_slates medieval_red_brick church_bricks_03 castle_wall_varriation clay_roof_tiles_02 brown_planks_09 beam_wall_01 reed_roof_04 reed_roof_03 curly_teddy_natural hessian_230 rough_linen sandstone_blocks_05
marble_rock_02 marble_cliff_06 marble_cliff_03 fabric_leather_02 bark_brown_02 rough_plaster_broken plaster_stone_wall_02 rustic_stone_wall mossy_stone_wall roof_3 weathered_brown_planks wooden_rough_planks marble_rock_01 pine_bark thatch_roof_angled medieval_wood'''.split()
def j(n):
    f=f'api/{n}.json'
    if not os.path.exists(f): subprocess.run(['curl','-sf','-m','30','-o',f,f'https://api.polyhaven.com/files/{n}'])
    return json.load(open(f))
jobs=[]
def pick(n):
    d=j(n); o={}
    for k,al in (('diff',['Diffuse','diff_png','Color']),('nor',['nor_gl']),('arm',['arm']),('disp',['Displacement']),('rough',['Rough']),('ao',['AO'])):
        for a in al:
            if a in d and '2k' in d[a]:
                e=d[a]['2k']; e=e.get('jpg') or e.get('png'); o[k]=e['url']; break
    if 'arm' in o: o.pop('rough',None); o.pop('ao',None)
    return [(n,k,u) for k,u in o.items()]
with ThreadPoolExecutor(10) as e: L=[x for r in e.map(pick,N) for x in r]
def g(t):
    n,k,u=t; f=f'dl/2k/{n}_{k}'+u[-4:]
    if os.path.exists(f) and os.path.getsize(f)>1000: return
    r=subprocess.run(['curl','-sf','-m','100','-o',f,u]); 
    if r.returncode: print('FAIL',n,k,u)
with ThreadPoolExecutor(12) as e: list(e.map(g,L))
from collections import Counter
c={}
for n,k,u in L: c.setdefault(n,[]).append(k)
for n in N:
    if set(c.get(n,[]))!={'diff','nor','arm','disp'}: print(n,c.get(n))

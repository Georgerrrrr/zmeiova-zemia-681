import math,os,urllib.request,concurrent.futures as cf
Z=10;n=2**Z
tx=lambda lo:(lo+180)/360*n
ty=lambda la:(1-math.log(math.tan(math.radians(la))+1/math.cos(math.radians(la)))/math.pi)/2*n
def rng(a,b,c,d): return [(x,y) for x in range(int(tx(a)),int(tx(b))+1) for y in range(int(ty(d)),int(ty(c))+1)]
def g(p):
  f='t/%d_%d.png'%p
  if not os.path.exists(f):
    try: open(f,'wb').write(urllib.request.urlopen('https://s3.amazonaws.com/elevation-tiles-prod/terrarium/%d/%d/%d.png'%(Z,*p),timeout=40).read())
    except Exception as e: return str(e)
T=rng(27.9,30.0,44.6,45.6)+rng(21.85,29.0,41.0,44.45)
with cf.ThreadPoolExecutor(24) as ex: r=[x for x in ex.map(g,T) if x]
print(len(T),'плочки, грешки',len(r),r[:2])
import rasterio
from rasterio.windows import from_bounds
import numpy as np
os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR')
out={}
for la in (42,45):
  for lo in (27,30):
    u=f'https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_N{la:02d}E{lo:03d}_Map.tif'
    try:
      with rasterio.open('/vsicurl/'+u) as s: a=s.read(1,out_shape=(2250,2250));np.save(f'wc_{la}_{lo}.npy',a);print(la,lo,np.unique(a,return_counts=True))
    except Exception as e: print(la,lo,e)

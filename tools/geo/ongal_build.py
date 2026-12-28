import json,math,re,base64,numpy as np
from PIL import Image
Z=10;n=2**Z;K=G=None
src=open('../../shared/geodata.js',encoding='utf8').read();G=json.loads(re.sub(r'(\w+):',r'"\1":',re.search(r'GEO = (\{.*?\})',src)[1]))
HS=float(re.search(r'HEIGHT_SCALE = ([\d./ ]+)',open('../../shared/constants.js').read())[1].split('/')[0]) if '/' not in re.search(r'HEIGHT_SCALE = ([\d./ ]+)',open('../../shared/constants.js').read())[1] else eval(re.search(r'HEIGHT_SCALE = ([\d./ ]+)',open('../../shared/constants.js').read())[1])
import functools
@functools.lru_cache(None)
def tile(x,y):
  a=np.asarray(Image.open(f't/{x}_{y}.png').convert('RGB')).astype(np.float32);return a[...,0]*256+a[...,1]+a[...,2]/256-32768
def dem(lo,la):
  X=(lo+180)/360*n*256-.5;r=np.radians(la);Y=(1-np.log(np.tan(r)+1/np.cos(r))/np.pi)/2*n*256-.5
  i=np.floor(X).astype(int);j=np.floor(Y).astype(int);fx=X-i;fy=Y-j
  def at(i,j):
    o=np.zeros(i.shape,np.float32);kx,ky=i>>8,j>>8
    for a,b in {(a,b) for a,b in zip(kx.ravel()[::7],ky.ravel()[::7])}|{(a,b) for a in np.unique(kx) for b in np.unique(ky)}:
      m=(kx==a)&(ky==b)
      if m.any(): o[m]=tile(a,b)[j[m]&255,i[m]&255]
    return o
  return at(i,j)*(1-fx)*(1-fy)+at(i+1,j)*fx*(1-fy)+at(i,j+1)*(1-fx)*fy+at(i+1,j+1)*fx*fy
# 1. сегашният свят срещу истинския
q=np.frombuffer(base64.b64decode(re.search(r"DEM_B64 = '([^']+)'",src)[1]),'<i2').reshape(G['nz'],G['nx']).astype(float)
gx=-G['width']/2+np.arange(G['nx'])*G['cell'];gz=-G['depth']/2+np.arange(G['nz'])*G['cell'];LO,LA=np.meshgrid(G['lon0']+gx/G['kx'],G['lat0']-gz/G['kz'])
R=sum(dem(LO+dx/G['kx'],LA+dz/G['kz']) for dx in(-2.7,0,2.7) for dz in(-2.7,0,2.7))/9
B=json.loads(re.search(r'BORDER = (\[\[.*?\]\])',src)[1]);from PIL import ImageDraw
mk=Image.new('L',(G['nx'],G['nz']),0);ImageDraw.Draw(mk).polygon([((x+G['width']/2)/8,(z+G['depth']/2)/8) for x,z in B],fill=1);mk=np.asarray(mk)>0
r=np.argsort(np.argsort(R[mk]));g=np.argsort(np.argsort(q[mk]));print('съвпадение по ранг',np.corrcoef(r,g)[0,1].round(3),'равнини под 300 м: средна разлика м',np.abs(R-q)[mk&(R<300)].mean().round(1),'над 1000 м:',np.abs(R-q)[mk&(R>1000)].mean().round(0))
# 2. Онгъл
lo0,lo1,la0,la1=28.1,29.75,44.78,45.52;C=2
W=(lo1-lo0)*G['kx'];D=(la1-la0)*G['kz'];nx,nz=int(W//C)+1,int(D//C)+1
LO,LA=np.meshgrid(lo0+np.arange(nx)*C/G['kx'],la1-np.arange(nz)*C/G['kz']);H=dem(LO,LA)
wc={k:np.load(f'wc_{k[0]}_{k[1]}.npy') for k in((42,27),(45,27))}
def cover(lo,la):
  o=np.zeros(lo.shape,np.uint8)
  for (b,a),A in wc.items():
    s=A.shape[0]/3;i=((lo-a)*s).astype(int);j=((b+3-la)*s).astype(int);m=(i>=0)&(j>=0)&(i<A.shape[1])&(j<A.shape[0]);o[m]=A[j[m],i[m]]
  return o
c=cover(LO,LA)
print('размер в играта',round(W),'x',round(D),'м; мрежа',nx,nz,'височини',H.min().round(),H.max().round(),{int(k):round(float(v)/c.size*100,1) for k,v in zip(*np.unique(c,return_counts=True))},'HS',HS)
np.clip(np.round(H*10),-32000,32000).astype('<i2').tofile('h.bin');c.tofile('c.bin');json.dump(dict(nx=nx,nz=nz,C=C,lo0=lo0,la1=la1,kx=G['kx'],kz=G['kz'],HS=HS),open('m.json','w'))

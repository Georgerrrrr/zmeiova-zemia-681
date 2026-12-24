import json,math,sys,base64,numpy as np,os
from PIL import Image
G=sys.argv[1]; OUT=sys.argv[2]
LON0,LAT0,SC=25.42,42.72,1/120
KX=111320*math.cos(math.radians(LAT0))*SC; KZ=110950*SC
W,D,CELL=4800,3104,8
Z=8;n=2**Z
def tx(lon):return (lon+180)/360*n
def ty(lat):
  r=np.radians(lat);return (1-np.log(np.tan(r)+1/np.cos(r))/np.pi)/2*n
x0,x1=142,149;y0,y1=92,97
if '--list' in sys.argv:
  for x in range(x0,x1+1):
    for y in range(y0,y1+1):print(x,y)
  sys.exit()
M=np.zeros(((y1-y0+1)*256,(x1-x0+1)*256),np.float32)
for x in range(x0,x1+1):
  for y in range(y0,y1+1):
    a=np.asarray(Image.open(f'{G}/tiles/{x}_{y}.png').convert('RGB')).astype(np.float32)
    M[(y-y0)*256:(y-y0+1)*256,(x-x0)*256:(x-x0+1)*256]=a[...,0]*256+a[...,1]+a[...,2]/256-32768
nx,nz=W//CELL+1,D//CELL+1
gx=-W/2+np.arange(nx)*CELL; gz=-D/2+np.arange(nz)*CELL
lon=LON0+gx/KX; lat=LAT0-gz/KZ
print('bounds',lon[0],lon[-1],lat[0],lat[-1])
px=(tx(lon)-x0)*256; py=(ty(lat)-y0)*256
H=np.zeros((nz,nx),np.float32)
# box average 3x3 subsamples, bilinear
def samp(PX,PY):
  a=np.clip(PX,0,M.shape[1]-2);b=np.clip(PY,0,M.shape[0]-2);i=a.astype(int);j=b.astype(int);fx=a-i;fy=b-j
  return M[j][:,i]*(1-fy)[:,None]*(1-fx)+M[j][:,i+1]*(1-fy)[:,None]*fx+M[j+1][:,i]*fy[:,None]*(1-fx)+M[j+1][:,i+1]*fy[:,None]*fx
for dx in(-1,0,1):
  for dy in(-1,0,1):H+=samp(px-.5+dx*.7,py-.5+dy*.7)/9
print('min/max',H.min(),H.max())
q=np.clip(np.round(H),-2500,3000).astype('<i2')
b64=base64.b64encode(q.tobytes()).decode()
def P(p):return [round((p[0]-LON0)*KX,1),round(-(p[1]-LAT0)*KZ,1)]
def simp(pts,eps):
  if len(pts)<3:return pts
  a,b=np.array(pts[0]),np.array(pts[-1]);d=b-a;L=np.hypot(*d);best=0;k=0
  for i in range(1,len(pts)-1):
    p=np.array(pts[i])-a; e=abs(d[0]*p[1]-d[1]*p[0])/L if L>1e-6 else np.hypot(*p)
    if e>best:best,k=e,i
  return simp(pts[:k+1],eps)[:-1]+simp(pts[k:],eps) if best>eps else [pts[0],pts[-1]]
c=json.load(open(G+'/ne_10m_admin_0_countries.json'))
bg=[f for f in c['features'] if f['properties']['ADM0_A3']=='BGR'][0]['geometry']
polys=bg['coordinates'] if bg['type']=='MultiPolygon' else [bg['coordinates']]
ring=max((p[0] for p in polys),key=len); r=[P(p) for p in ring]
h=len(r)//2; border=simp(r[:h+1],2)[:-1]+simp(r[h:],2)
names={'Danube':('Дунав',26),'Maritsa':('Марица',14),'Truma':('Струма',11),'Iskar':('Искър',10),'Tundzha':('Тунджа',10),'Yantra':('Янтра',9),'Kamchiya':('Камчия',9),'Arda':('Арда',9),'Nestos':('Места',9),'Ogosta':('Огоста',7)}
R=[]
for f in('ne_10m_rivers_lake_centerlines','ne_10m_rivers_europe'):
  for x in json.load(open(f'{G}/{f}.json'))['features']:
    g=x['geometry']
    if not g:continue
    en=x['properties'].get('name_en')
    if en not in names:continue
    for l in(g['coordinates'] if g['type']=='MultiLineString' else [g['coordinates']]):
      seg=[]
      pts=[P(p) for p in l]
      def flush():
        global R
        if len(seg)>=2:
          s=simp(list(seg),1.5); R.append({'id':{'Nestos':'mesta','Truma':'struma'}.get(en,en.lower()),'name':names[en][0],'width':names[en][1],'points':s})
        seg.clear()
      for p in pts:
        if abs(p[0])<W/2+60 and abs(p[1])<D/2+60:seg.append(p)
        else:flush()
      flush()
print([(r['id'],len(r['points']),r['points'][0],r['points'][-1]) for r in R],'border',len(border))
open(OUT,'w').write(f'''// Генериран файл: реален релеф, граница и реки на България (мащаб 1:120).
// Източници: Mapzen/AWS Terrain Tiles (релеф), Natural Earth (граница, реки; public domain). Не редактирай на ръка.
export const GEO = {{ lon0: {LON0}, lat0: {LAT0}, kx: {KX:.4f}, kz: {KZ:.4f}, width: {W}, depth: {D}, cell: {CELL}, nx: {nx}, nz: {nz} }};
export const BORDER = {json.dumps(border)};
export const RIVERS = {json.dumps(R,ensure_ascii=False)};
// Int16 little-endian, реална височина в метри, ред по ред от северозапад (x расте, после z)
export const DEM_B64 = '{b64}';
''')
# preview
im=np.clip(H/2500,0,1);rgb=np.stack([60+im*190,120+im*90,60+im*170],-1);rgb[H<=0]=[40,90,160]
I=Image.fromarray(rgb.astype(np.uint8))
from PIL import ImageDraw
d=ImageDraw.Draw(I);t=lambda p:((p[0]+W/2)/CELL,(p[1]+D/2)/CELL)
d.line([t(p) for p in border],fill=(200,0,0))
for r_ in R:d.line([t(p) for p in r_['points']],fill=(0,60,255))
C=json.load(open(G+'/cities.json')) if os.path.exists(G+'/cities.json') else {}
for k,(lo,la) in C.items():
  p=t(P((lo,la)));d.ellipse([p[0]-2,p[1]-2,p[0]+2,p[1]+2],fill=(255,255,0));d.text((p[0]+3,p[1]-5),k,fill=(0,0,0))
I.resize((1200,776)).save(G+'/preview.png')

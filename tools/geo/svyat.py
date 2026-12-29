exec(open('build.py').read().split('# 1. сегашният')[0])
S='/tmp/claude-0/s/460741210382/scratchpad/svyat/shared/'
from PIL import ImageDraw
B=json.loads(re.search(r'BORDER = (\[\[.*?\]\]);',src)[1]);R=json.loads(re.search(r'RIVERS = (\[.*?\]);\n',src)[1])
ll=lambda p:(G['lon0']+p[0]/G['kx'],G['lat0']-p[1]/G['kz'])
K={'lon0':25.875,'lat0':43.325,'kx':G['kx']*2,'kz':G['kz']*2,'width':10880,'depth':8448,'cell':8,'nx':1361,'nz':1057}
P=lambda lo,la:[round((lo-K['lon0'])*K['kx'],1),round(-(la-K['lat0'])*K['kz'],1)]
gx=-K['width']/2+np.arange(K['nx'])*8;gz=-K['depth']/2+np.arange(K['nz'])*8;lo=K['lon0']+gx/K['kx'];la=K['lat0']-gz/K['kz'];LO,LA=np.meshgrid(lo,la)
print('обхват',lo[0],lo[-1],la[-1],la[0])
H=sum(dem(LO+dx/K['kx'],LA+dz/K['kz']) for dx in(-2.7,0,2.7) for dz in(-2.7,0,2.7))/9
# Добруджа и делтата: водата е от ESA WorldCover, височините там са под точността на релефа
wc={k:np.load(f'wc_{k[0]}_{k[1]}.npy') for k in((42,27),(45,27))}
c=np.zeros(LO.shape,np.uint8)
for (b,a),A in wc.items():
  s=A.shape[0]/3;i=((LO-a)*s).astype(int);j=((b+3-LA)*s).astype(int);m=(i>=0)&(j>=0)&(i<A.shape[1])&(j<A.shape[0]);c[m]=A[j[m],i[m]]
w=((c==80)|((c==0)&(LO>27))).astype(np.float32);z=np.cumsum(np.cumsum(np.pad(w,((3,2),(3,2))),0),1);box=(z[5:,5:]-z[:-5,5:]-z[5:,:-5]+z[:-5,:-5])/25
# площ: езера и лагуни остават, тесните ръкави ги прави реката
D=(LO>27.9)&(LA>44.25);water=D&(box>.6)
H=np.where(D&~water,np.maximum(H,2.2),H);open_=H<-4
H=np.where(water,np.where((LO>29.2)&(H<-1),np.minimum(H,-1),-4),H)
q=np.clip(np.round(H),-2500,3000).astype('<i2')
# Дунав: старото течение до Силистра, после до морето по ръкава Свети Георги
def line(f,name,test):
  for x in json.load(open(f+'.json'))['features']:
    g=x['geometry']
    if g and (x['properties'].get('name_en') or x['properties'].get('name'))==name:
      for l in (g['coordinates'] if g['type']=='MultiLineString' else [g['coordinates']]):
        p=[c[:2] for c in l if test(c)]
        if len(p)>15:return p
f='ne_10m_rivers_lake_centerlines';low=line(f,'Danube',lambda c:c[0]>27.02 and c[1]>44.1);geo=line(f,'Bratul Sfintu Gheorghe',lambda c:c[0]<30);chi=line(f,'Bratul Chillia',lambda c:c[0]<30)
print('Дунав',len(low),low[0],low[-1],'ръкави',geo[0],geo[-1],chi[0],chi[-1])
out=[];danube=[]
for r in R:
  p=[list(ll(a)) for a in r['points']]
  if r['id']=='danube': danube.append(p);continue
  out.append({**r,'width':round(r['width']*1.4),'points':[P(*a) for a in p]})
danube.sort(key=lambda p:p[0][0]);old=[a for p in danube for a in p if a[0]<27.0];full=old+low+geo[1:]+[[29.70,44.86]]
out.append({'id':'danube','name':'Дунав','width':38,'points':[P(*a) for a in full]})
kil=(chi if chi[0][0]<chi[-1][0] else chi[::-1]);out.append({'id':'kiliya','name':'Килийски ръкав','width':24,'points':[P(*a) for a in kil]})
# граница: днешната без сухоземната част в Добруджа; там следва Дунав, заобикаля Онгъла и излиза в морето
b=[ll(a) for a in B];i0=min(range(len(b)),key=lambda i:math.hypot(b[i][0]-27.27,b[i][1]-44.12));i1=min(range(len(b)),key=lambda i:math.hypot(b[i][0]-28.58,b[i][1]-43.74))
n_=len(b);f1=[b[(i0+k)%n_] for k in range((i1-i0)%n_+1)];f2=[b[(i1+k)%n_] for k in range((i0-i1)%n_+1)]
south=lambda s:min(p[1] for p in s)
keep=f1 if south(f1)<south(f2) else f2 # дългата обиколка през юг
if keep[0][0]<28: keep=keep[::-1] # от морето на юг, запад, до Силистра
dan=[p for p in low if p[1]<45.42 and p[0]<28.21]
loop=[(28.2,45.52),(28.45,45.575),(29.2,45.575),(29.55,45.5),(29.75,45.4),(29.83,45.2),(29.8,44.85),(29.2,44.45),(28.95,43.95)]
nb=[P(*p) for p in keep+dan[1:]+loop]
print('граница',len(b),'->',len(nb),keep[0],keep[-1])
h=src[:src.index('export const GEO')]
open(S+'geodata.js','w').write(h.replace('1:120','1:60')+'export const GEO = { '+', '.join(f'{k}: {round(v,4)}' for k,v in K.items())+' };\nexport const BORDER = '+json.dumps(nb)+';\nexport const RIVERS = '+json.dumps(out,ensure_ascii=False)+';\n// Int16 little-endian, реална височина в метри, ред по ред от северозапад (x расте, после z); -4 = езеро или лагуна на морското ниво\nexport const DEM_B64 = \''+base64.b64encode(q.tobytes()).decode()+"';\n")

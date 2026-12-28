import json,math,numpy as np
from PIL import Image,ImageDraw,ImageFont,ImageFilter
import re,glob
Z=7;S=256;n=2**Z;X0,X1,Y0,Y1=69,76,42,50
M=np.zeros(((Y1-Y0+1)*S,(X1-X0+1)*S),np.float32)
for x in range(X0,X1+1):
  for y in range(Y0,Y1+1):
    a=np.asarray(Image.open(f't/{x}_{y}.png').convert('RGB')).astype(np.float32);M[(y-Y0)*S:(y-Y0+1)*S,(x-X0)*S:(x-X0+1)*S]=a[...,0]*256+a[...,1]+a[...,2]/256-32768
px=lambda lo,la:(((lo+180)/360*n-X0)*S,((1-math.log(math.tan(math.radians(la))+1/math.cos(math.radians(la)))/math.pi)/2*n-Y0)*S)
W,H=M.shape[1],M.shape[0]
def polys(g): return [g['coordinates']] if g['type']=='Polygon' else g['coordinates']
land=Image.new('L',(W,H),0);d=ImageDraw.Draw(land)
for f in json.load(open('ne_50m_land.json'))['features']:
  for p in polys(f['geometry']):
    P=[c for c in p[0]]
    if max(c[0] for c in P)<13 or min(c[0] for c in P)>36: continue
    d.polygon([px(min(max(c[0],-60),80),min(max(c[1],20),70)) for c in P],fill=255)
L=np.asarray(land)/255.
Hh=np.maximum(M,0);gy,gx=np.gradient(Hh);sh=np.clip(0.62+(-gx-gy)*0.0026,0.25,1.1)[...,None]
t=np.clip(Hh/2000,0,1)[...,None];dim=(np.array([92,82,64])*(1-t)+np.array([74,64,52])*t)*sh*0.95;lit=(np.array([160,172,96])*(1-t)+np.array([120,104,66])*t)*sh*1.25
sea=np.array([34,74,92])*np.ones((H,W,1));Lm=L[...,None]
F='/home/user/zmeiova-zemia-681/client/fonts/'
import subprocess
fn=subprocess.run("fc-list :lang=bg file | grep -iE 'dejavuserif-bold|notoserif-bold|liberationserif-bold' | head -1",shell=True,capture_output=True,text=True).stdout.strip().split(':')[0]; print(fn)
ft=lambda s:ImageFont.truetype(fn,s)
src=open('geodata.mjs',encoding='utf8').read();G=json.loads(re.sub(r'(\w+):',r'"\1":',re.search(r'GEO = (\{.*?\})',src)[1]));B=json.loads(re.search(r'BORDER = (\[\[.*?\]\])',src)[1])
game=[px(G['lon0']+x/G['kx'],G['lat0']-z/G['kz']) for x,z in B]
dan=[(24.45,43.73),(25.4,43.63),(25.98,43.86),(26.5,44.05),(27.25,44.13),(28.03,44.35),(27.95,44.9),(28.05,45.3)]
bud=[(28.15,45.5),(28.2,46.2),(29.4,46.5),(30.8,46.4),(30.6,45.0)]
E=[
('680','Аспарух в Онгъла','Валът край делтата. Битката с Константин IV.',[(28.0,44.75),(28.05,45.3)]+bud+[(29.6,44.75)],[('Онгъл',28.75,45.2)],[],1),
('681','Аспарух основава България','От Дунав до Стара планина, на запад до Искър.',dan+bud+[(29.5,43),(28.6,42.78),(27.6,42.77),(26.3,42.8),(25.4,42.75),(24.5,42.78),(23.6,42.95),(24.1,43.2)],[('Плиска',27.12,43.39),('Онгъл',28.75,45.2)],[],2),
('705','Тервел взима Загоре','Първата земя отвъд планината.',dan+bud+[(29.5,43),(28.6,42.78),(27.6,42.77),(27.3,42.5),(27.0,42.3),(26.4,42.3),(26.0,42.45),(25.9,42.7),(25.4,42.75),(24.5,42.78),(23.6,42.95),(24.1,43.2)],[('Плиска',27.12,43.39),('Загоре',26.6,42.45)],[],3),
('814','Крум','Средец 809, Месемврия 812. Земите до Тиса.',[(30.8,46.4),(28.5,47.9),(26,47.7),(24,47.8),(21.8,47.5),(20.5,46.3),(20.4,45.0),(21.5,44.7),(22.4,44.4),(22.3,43.6),(22.7,42.9),(22.9,42.3),(23.6,42.2),(24.6,42.5),(25.8,42.05),(26.5,42.2),(27.4,42.38),(28.6,42.4),(30.6,45)],[('Плиска',27.12,43.39),('Средец',23.32,42.70),('Месемврия',27.7,42.68)],[('Одрин',26.55,41.67)],4),
('864','Борис I','Пловдив, Охрид. Покръстването.',[(30.8,46.4),(28.5,47.9),(26,47.7),(24,47.8),(21.8,47.5),(20.5,46.3),(20.4,44.8),(20.6,43.9),(20.7,43.0),(20.1,42.2),(19.7,41.4),(19.9,40.6),(20.8,40.4),(21.8,40.8),(22.8,41.2),(23.7,41.4),(24.6,41.6),(25.8,41.85),(26.6,42.0),(27.8,42.1),(29,42.2),(30.6,45)],[('Плиска',27.12,43.39),('Пловдив',24.75,42.15),('Охрид',20.8,41.12)],[],5),
('927','Симеон Велики','Най-голямата България. Столица Преслав.',[(30.4,46.2),(28.6,46.4),(26.5,46.0),(24.5,46.6),(22,46.5),(20.5,45.6),(19.3,44.9),(18.9,43.9),(19.3,42.9),(19.0,42.0),(18.9,41.0),(19.1,40.3),(20.0,39.7),(21.3,39.9),(22.4,40.4),(22.8,40.85),(23.6,41.05),(24.8,41.2),(26.0,41.25),(27.0,41.6),(28.0,41.85),(29.2,42),(30.6,45)],[('Преслав',26.81,43.14),('Средец',23.32,42.70),('Охрид',20.8,41.12)],[('Цариград',28.95,41.01),('Солун',22.95,40.64)],6)]
rv=[]
for f in json.load(open('ne_50m_rivers_lake_centerlines.json'))['features']:
  g=f['geometry']
  if not g: continue
  for l in ([g['coordinates']] if g['type']=='LineString' else g['coordinates']):
    if any(17<c[0]<33 and 38<c[1]<49 for c in l): rv.append([px(*c[:2]) for c in l if 10<c[0]<40])
c0=px(18.3,48.2);c1=px(31.4,39.3);box=tuple(int(v) for v in (*c0,*c1));PW=900;k=PW/(box[2]-box[0]);PH=int((box[3]-box[1])*k)
out=[]
for y,ti,sub,poly,towns,foe,i in E:
  m=Image.new('L',(W,H),0);ImageDraw.Draw(m).polygon([px(*p) for p in poly],fill=255);m=m.filter(ImageFilter.GaussianBlur(5)).point(lambda v:255 if v>127 else 0);mm=np.asarray(m)/255.*L
  a=dim*(1-mm[...,None])+lit*mm[...,None];im=Image.fromarray(np.clip(a*Lm+sea*(1-Lm),0,255).astype(np.uint8))
  im=im.crop(box).resize((PW,PH),Image.LANCZOS);d=ImageDraw.Draw(im);q=lambda p:((p[0]-box[0])*k,(p[1]-box[1])*k)
  for l in rv: d.line([q(p) for p in l],fill=(70,120,140),width=2)
  mk=Image.fromarray((mm*255).astype(np.uint8)).crop(box).resize((PW,PH),Image.LANCZOS);ed=mk.filter(ImageFilter.MaxFilter(5));e=np.clip(np.asarray(ed).astype(int)-np.asarray(mk.filter(ImageFilter.MinFilter(3))),0,255).astype(np.uint8);im.paste((255,210,90),(0,0),Image.fromarray(e))
  g=[q(p) for p in game];g.append(g[0])
  for j in range(0,len(g)-1,1):
    if (j//6)%2==0: d.line(g[j:j+2],fill=(255,255,255),width=2)
  for nm,lo,la in towns+foe:
    x,z=q(px(lo,la));foeT=(nm,lo,la) in foe;d.ellipse((x-6,z-6,x+6,z+6),fill=(205,70,50) if foeT else (255,215,90),outline=(20,10,5),width=2);d.text((x+11,z-13),nm,font=ft(21),fill=(255,225,215) if foeT else (255,246,214),stroke_width=3,stroke_fill=(25,14,8))
  c=Image.new('RGB',(PW,PH+96),(40,14,12));c.paste(im,(0,96));d=ImageDraw.Draw(c);d.text((18,8),f'{i}. {y} г.: {ti}',font=ft(33),fill=(255,216,120));d.text((18,56),sub,font=ft(22),fill=(232,214,184));out.append(c)
w,h=out[0].size;gp=14
s=Image.new('RGB',(w*3+gp*4,h*2+gp*3+50),(18,10,8))
for i,c in enumerate(out): s.paste(c,(gp+(i%3)*(w+gp),gp+(i//3)*(h+gp)))
ImageDraw.Draw(s).text((gp+6,h*2+gp*3+4),'Светло със златна линия = България по това време (приблизително). Бяла пунктирана линия = картата, която сега е в играта (днешната граница).',font=ft(27),fill=(235,225,200))
s.save('granici.png');print(s.size)

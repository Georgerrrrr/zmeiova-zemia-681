import bpy, bmesh, json, gzip, math, sys, time
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
S='/tmp/claude-0/s/362199905616/scratchpad/'; D=S+'mpfb2/src/mpfb/data/'; rng=np.random.default_rng(7); t0=time.time()
V=[];F={};g=None
for l in open(D+'3dobjs/base.obj'):
    if l.startswith('v '): V.append([float(x) for x in l.split()[1:4]])
    elif l.startswith('g '): g=l[2:].strip()
    elif l.startswith('f '): F.setdefault(g,[]).append([int(t.split('/')[0])-1 for t in l.split()[1:]])
V=np.array(V); N=len(V)
def target(p,w):
    for l in gzip.open(D+'targets/'+p+'.target.gz','rt'):
        q=l.split()
        if len(q)==4 and q[0][0]!='#': V[int(q[0])]+=w*np.array([float(x) for x in q[1:]])
M='macrodetails/'; target(M+'caucasian-male-young',.8); target(M+'caucasian-male-old',.2)
target(M+'universal-male-young-maxmuscle-averageweight',.62); target(M+'universal-male-young-averagemuscle-averageweight',.38)
target(M+'proportions/male-young-maxmuscle-averageweight-idealproportions',.6)
V*=.1; V[:,1]-=V[:13380,1].min(); V*=1.80/V[:13380,1].max()
jn={k:np.array(sorted({i for f in fs for i in f})) for k,fs in F.items() if k.startswith('joint')}
W=json.load(open(D+'rigs/standard/weights.game_engine.json'))['weights']; rig=json.load(open(D+'rigs/standard/rig.game_engine.json')); rig=rig.get('bones',rig)
bn=list(W); wt=np.zeros((N,len(bn)))
for j,b in enumerate(bn):
    for i,w in W[b]:
        if i<N: wt[i,j]=w
s=wt.sum(1); print('без тегла', (s==0).sum(), 'дрехи с тегла', (s[15328:18722]>0).mean()); wt[s>0]/=s[s>0][:,None]
head=lambda b:V[jn[rig[b]['head']['cube_name']]].mean(0)
def rot(ax,a):
    ax=np.array(ax,float);ax/=np.linalg.norm(ax);K=np.array([[0,-ax[2],ax[1]],[ax[2],0,-ax[0]],[-ax[1],ax[0],0]]);return np.eye(3)+math.sin(a)*K+(1-math.cos(a))*K@K
J={b:head(b) for b in bn if b!='Root'}; par={b:rig[b]['parent'] for b in bn}
loc={}
for s_,k in (('l',1),('r',-1)):
    loc['upperarm_'+s_]=rot([0,0,1],-k*.50)@rot([1,0,0],.05); loc['lowerarm_'+s_]=rot([1,0,0],-.38)@rot([0,0,1],k*.12); loc['thigh_'+s_]=rot([0,0,1],k*.03)
    for f in ('index','middle','ring','pinky'):
        for q,a in (('01',.35),('02',.55),('03',.4)): loc[f'{f}_{q}_{s_}']=rot([0,0,1],-k*a)
loc['head']=rot([0,1,0],.10)
T={}
def glob(b):
    if b in T: return T[b]
    if b=='Root' or not b: return np.eye(4)
    P=glob(par[b]) if par[b] else np.eye(4); A=np.eye(4); R=loc.get(b,np.eye(3)); A[:3,:3]=R; A[:3,3]=J[b]-R@J[b]; T[b]=P@A; return T[b]
GT=np.stack([glob(b) for b in bn]); bind=V.copy()
H=np.c_[V,np.ones(N)]; V2=np.einsum('ij,jkl,il->ik',wt,GT,H)[:,:3]; V=np.where((s>0)[:,None],V2,V)
dom=np.array(bn)[wt.argmax(1)]
def mk(name,vs,fs):
    used=sorted({i for f in fs for i in f}); ix={i:k for k,i in enumerate(used)}; me=bpy.data.meshes.new(name); me.from_pydata([(vs[i][0],-vs[i][2],vs[i][1]) for i in used],[],[[ix[i] for i in f] for f in fs]); me.update(); o=bpy.data.objects.new(name,me); bpy.context.scene.collection.objects.link(o); return o,np.array(used)
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene
co=lambda o:np.array([v.co[:] for v in o.data.vertices])
body,bu=mk('тяло',V,F['body']); eyeL,_=mk('окоЛ',V,F['helper-l-eye']); eyeR,_=mk('окоД',V,F['helper-r-eye'])
def inflate(o,d):
    o.data.update()
    n=np.array([v.normal[:] for v in o.data.vertices])
    for v,k in zip(o.data.vertices,n): v.co=v.co+Vector(k*d)
def mod(o,t,**k):
    m=o.modifiers.new(t,t); [setattr(m,a,b) for a,b in k.items()]; return m
def bakeMods(o):
    dg=bpy.context.evaluated_depsgraph_get(); me=bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); o.data=me
arms=('upperarm','lowerarm'); tor=('spine','clavicle','pelvis','neck')
tf=F['helper-tights']; waist=J['spine_01'][1]; cb=lambda f:dom[f].tolist(); yy=lambda f:V[f,1].mean()
wr=lambda f:np.linalg.norm(V[f].mean(0)-J['hand_l' if V[f,0].mean()>0 else 'hand_r'])
up=[f for f in tf if any(b.startswith(arms+tor) for b in cb(f)) and all(not b.startswith(('thigh','hand','head')) for b in cb(f)) and yy(f)>waist-.05 and bind[f,1].mean()<J['neck_01'][1]+.035]
# въртим: торс+ръкави, пола, гащи, ботуши
knee=J['calf_l'][1]; leg=[f for f in tf if yy(f)<waist+.02 and all(b.startswith(('thigh','calf','pelvis','spine')) for b in cb(f)) and yy(f)>.22 and abs(V[f,0]).mean()<.35]
boot=[f for f in tf if yy(f)<knee-.10 and abs(V[f,0]).mean()<.4]
coll=mod(body,'COLLISION'); body.collision.thickness_outer=.004; body.collision.cloth_friction=8
def cloth(o,pin,frames,shrink=0.,mass=.25,bend=.6,tens=12,sub=1):
    mod(o,'SUBSURF',levels=sub,render_levels=sub); vg=o.vertex_groups.new(name='pin')
    for i,w in pin(o).items(): vg.add([i],w,'REPLACE')
    m=mod(o,'CLOTH'); c=m.settings; c.quality=6; c.mass=mass; c.tension_stiffness=tens; c.compression_stiffness=tens; c.shear_stiffness=4; c.bending_stiffness=bend; c.vertex_group_mass='pin'; c.shrink_min=shrink; m.collision_settings.distance_min=.006; m.collision_settings.collision_quality=3; m.point_cache.frame_start=1; m.point_cache.frame_end=frames
    sc.frame_start=1; sc.frame_end=frames
    for fr in range(1,frames+1): sc.frame_set(fr)
    bakeMods(o)
def edge(o):
    bm=bmesh.new(); bm.from_mesh(o.data); r={v.index for v in bm.verts if v.is_boundary}; bm.free(); return r
tun,_=mk('риза',V,up); inflate(tun,.017)
cloth(tun,lambda o:{i:1. for i in edge(o)},26,shrink=-.07,sub=2); print('риза',len(tun.data.vertices),round(time.time()-t0))
sk=[f for f in F['helper-skirt'] if yy(f)>knee+.07]; skirt,_=mk('пола',V,sk)
c=co(skirt); ytop=c[:,2].max()
for v in skirt.data.vertices: k=(ytop-v.co.z); v.co.x*=1.05+k*.55; v.co.y=v.co.y*(1.05+k*.5)+.0
cloth(skirt,lambda o:{v.index:1. for v in o.data.vertices if v.co.z>ytop-.03},30,shrink=-.05,sub=2,bend=.3); print('пола',len(skirt.data.vertices),round(time.time()-t0))
pant,_=mk('гащи',V,leg); inflate(pant,.014); cloth(pant,lambda o:{i:1. for i in edge(o)},20,shrink=-.06,sub=1)
bt,_=mk('ботуш',V,boot); inflate(bt,.014); mod(bt,'SUBSURF',levels=1); mod(bt,'SOLIDIFY',thickness=.006,offset=1); bakeMods(bt)
top=max(v.co.z for v in bt.data.vertices)
for v in bt.data.vertices:
    a=math.sin(v.co.z*95+math.atan2(v.co.y,v.co.x-math.copysign(.1,v.co.x))*2); k=max(0,min(1,(v.co.z-.10)/.08)); v.co+=Vector((v.normal.x,v.normal.y,0))*a*.0035*k
mod(body,'SUBSURF',levels=1); body.modifiers.remove(coll); bakeMods(body)
# колан
def ring(h,dz,off,n=72):
    P=np.r_[co(tun),co(skirt)]; P=P[abs(P[:,2]-h)<.045]; P=P[abs(P[:,0])<.26]; cy=P[:,1].mean(); a=np.arctan2(P[:,0],P[:,1]-cy); r=np.hypot(P[:,0],P[:,1]-cy); th=np.linspace(-np.pi,np.pi,n,endpoint=False); R=np.array([r[np.abs((a-t+np.pi)%(2*np.pi)-np.pi)<.16].max() for t in th]); 
    for _ in range(3): R=(np.roll(R,1)+2*R+np.roll(R,-1))/4
    vs=[];fs=[]; prof=[(-dz,0),(-dz*.9,off),(dz*.9,off),(dz,0)]
    for q,(z,o) in enumerate(prof): vs+=[(math.sin(t)*(k+.001+o),cy+math.cos(t)*(k+.001+o),h+z) for t,k in zip(th,R)]
    for q in range(3): fs+=[(q*n+i,q*n+(i+1)%n,q*n+n+(i+1)%n,q*n+n+i) for i in range(n)]
    me=bpy.data.meshes.new('b'); me.from_pydata(vs,[],fs); o=bpy.data.objects.new('колан',me); sc.collection.objects.link(o); return o,cy-R[0]
belt,fy=ring(ytop-.02,.026,.010)
def box(x,y,z,a,b,c_,nm):
    bpy.ops.mesh.primitive_cube_add(size=1,location=(x,y,z)); o=bpy.context.object; o.scale=(a,b,c_); bpy.ops.object.transform_apply(scale=True,location=True); mod(o,'BEVEL',width=.004,segments=2); bakeMods(o); o.name=nm; return o
buck=[box(0,fy-.014,ytop-.02,.062,.012,.062,'катарама')]+[box(x,fy-.010+abs(x)*.14,ytop-.02,.024,.010,.036,'обковка') for x in (-.085,.085,-.06,.06)]
# косми: брада, мустак, вежди, кожен ръб на калпака
bm=bmesh.new(); bm.from_mesh(body.data); bm.normal_update(); bm.faces.ensure_lookup_table(); hj=J['head']; hz=hj[1]
B=co(body); hd=B[B[:,2]>hz-.02]; nose=hd[hd[:,1].argmin()]; nz,ny=nose[2],nose[1]; top=B[:,2].max(); print('нос',nose.round(3),'връх',round(top,3),'врат',hj.round(3))
strips=[]
def hair(sel,n,ln,wd,down,mat,lift=.35,seg=4,nb=.6):
    fs=[f for f in bm.faces if sel(f.calc_center_median(),f.normal)]; ar=np.array([f.calc_area() for f in fs]); pk=rng.choice(len(fs),n,p=ar/ar.sum()); vs=[];fc=[];cl=[]
    for k in pk:
        f=fs[k]; w=rng.dirichlet(np.ones(len(f.verts))); p=sum((v.co*q for v,q in zip(f.verts,w)),Vector()); nn=f.normal; d=Vector(down(p,nn)); d=(d-nn*d.dot(nn)*nb).normalized(); L_=ln*(.6+.7*rng.random())*(1. if not callable(mat) else 1); side=d.cross(nn).normalized(); side=(side+nn*rng.normal()*.5).normalized(); j=Vector(rng.normal(size=3)*.18); tone=.65+.7*rng.random(); b=len(vs)
        for q in range(seg+1):
            t=q/seg; c_=p+nn*(.0005+L_*lift*math.sin(t*2.2)*.6)+(d+j*t+Vector((0,0,-.35*t)))*L_*t; hw=wd*(1-t**1.6)*.5+.0001; vs+=[c_-side*hw,c_+side*hw]; cl+=[tone*(.55+.45*t)]*2
        fc+=[(b+2*q,b+2*q+1,b+2*q+3,b+2*q+2) for q in range(seg)]
    me=bpy.data.meshes.new('косъм'); me.from_pydata([tuple(v) for v in vs],[],fc); o=bpy.data.objects.new(mat,me); sc.collection.objects.link(o); strips.append((o,np.array(cl))); return o
front=lambda p:p.y<hj[2]*-1-.01
mz=nz-.045
beard=lambda p,n:(hz-.045<p.z<nz-.012-.0+abs(p.x)*.55) and p.y<-hj[2]+.012 and not(abs(p.x)<.030 and mz-.014<p.z<nz) and abs(p.x)>-1 and not(p.z<hz-.01 and n.z>.2)
hair(beard,3600,.046,.0030,lambda p,n:(p.x*1.2,-.35,-1),'брада')
hair(lambda p,n:abs(p.x)<.034 and nz-.030<p.z<nz-.012 and p.y<ny+.040,520,.032,.0026,lambda p,n:(np.sign(p.x)*1.5,-.1,-.75),'брада',lift=.2)
ez=np.mean([v.co.z for v in eyeL.data.vertices]); ex=abs(np.mean([v.co.x for v in eyeL.data.vertices])); ey=np.min([v.co.y for v in eyeL.data.vertices]); print('око',round(ex,3),round(ez,3))
hair(lambda p,n:ex-.022<abs(p.x)<ex+.026 and ez+.017<p.z<ez+.026 and p.y<ey+.03,420,.014,.0017,lambda p,n:(np.sign(p.x)*1.,0,.25),'брада',lift=.12)
# калпак
rim=ez+.052; cap=bpy.data.meshes.new('к'); C=hd[abs(hd[:,2]-rim)<.02]; cx,cy=0,(C[:,1].min()+C[:,1].max())/2; rx,ry=C[:,0].max()+.008,(C[:,1].max()-C[:,1].min())/2+.010; vs=[];fs=[];n=48; prof=[(0,1.02),(.03,1.05),(.07,1.0),(.11,.84),(.145,.60),(.175,.36),(.195,.14),(.200,.01)]
for z,k in prof:
    for i in range(n):
        a=i/n*2*np.pi; w=1+.018*math.sin(a*5+z*60)*(z>.03); vs.append((cx+math.sin(a)*rx*k*w,cy+math.cos(a)*ry*k*w+z*.18,rim+z))
for q in range(len(prof)-1): fs+=[(q*n+i,q*n+(i+1)%n,q*n+n+(i+1)%n,q*n+n+i) for i in range(n)]
cap.from_pydata(vs,[],fs); hat=bpy.data.objects.new('калпак',cap); sc.collection.objects.link(hat); mod(hat,'SUBSURF',levels=1); bakeMods(hat)
bm.free(); bm=bmesh.new(); bm.from_mesh(hat.data); bm.normal_update()
for f in bm.faces:
    c_=f.calc_center_median(); 
    if f.normal.dot(Vector((c_.x,c_.y-cy,0)))<0: f.normal_flip()
hair(lambda p,n:p.z<rim+.040,3400,.030,.0032,lambda p,n:(p.x*3+rng.normal()*.6,(p.y-cy)*3+rng.normal()*.6,rng.normal()*.5),'кожух',lift=.8,nb=.3)
hair(lambda p,n:p.z<rim+.012 and p.y>cy-.02,1500,.085,.0034,lambda p,n:(p.x*.6,.25,-1),'брада',lift=.16)
# AO по връх
solid=[body,tun,skirt,pant,bt,belt,hat]; vv=[];ff=[]
for o in solid:
    b=len(vv); vv+=[v.co[:] for v in o.data.vertices]; ff+=[[i+b for i in p.vertices] for p in o.data.polygons]
tree=BVHTree.FromPolygons(vv,ff); dirs=rng.normal(size=(18,3)); dirs/=np.linalg.norm(dirs,axis=1)[:,None]
def ao(o):
    r=[]
    for v in o.data.vertices:
        n=v.normal; h=0
        for d in dirs:
            d=Vector(d); d=(d+n*1.05).normalized()
            if tree.ray_cast(v.co+n*.004,d,.22)[0] is not None: h+=1
        r.append(1-.72*h/18)
    return np.array(r)
def paint(o,col):
    a=o.data.color_attributes.new('Color','FLOAT_COLOR','POINT'); c_=np.c_[np.clip(col,0,1),np.ones(len(col))]; a.data.foreach_set('color',c_.ravel().astype('f'))
lin=lambda h:np.array([((int(h[i:i+2],16)/255)**2.2) for i in (1,3,5)])
# кожа
c=co(body); a=ao(body); col=np.tile(lin('#c08a68'),(len(c),1)); gs=lambda p,r:np.exp(-((c-np.array(p))**2).sum(1)/(2*r*r))
red=gs(nose,.013)*.8+gs([.038,ny+.035,nz+.004],.02)*.7+gs([-.038,ny+.035,nz+.004],.02)*.7; lips=np.exp(-((c[:,0]/.021)**4))*np.exp(-((c[:,2]-mz)/.0075)**2)*(c[:,1]<ny+.035); red+=lips*.9
hands=(abs(c[:,0])>.3)*.35; col*=(1-np.clip(red+hands,0,1)[:,None]*np.array([.10,.38,.36])); sock=gs([ex,ey,ez],.016)+gs([-ex,ey,ez],.016); col*=(1-sock*.22)[:,None]; col*=(1+rng.normal(size=(len(c),1))*.025); paint(body,col*a[:,None])
for o in (eyeL,eyeR):
    c=co(o); m=c[c[:,1].argmin()]; d=np.hypot(c[:,0]-c[:,0].mean(),c[:,2]-c[:,2].mean()); fr=c[:,1]<c[:,1].mean(); k=np.tile(lin('#d9cfc4'),(len(c),1)); k[(d<.0062)&fr]=lin('#4a3018'); k[(d<.0027)&fr]=lin('#050403'); paint(o,k)
for o,h in ((tun,'#e4d8bf'),(skirt,'#e4d8bf'),(pant,'#8a6a4a'),(bt,'#b89070'),(belt,'#8a5a38'),(hat,'#a06a42')): paint(o,np.tile(lin(h),(len(o.data.vertices),1))*ao(o)[:,None])
for o in buck: paint(o,np.tile(lin('#c89a48'),(len(o.data.vertices),1)))
for o,t in strips: paint(o,lin('#3a2415' if o.name.startswith('брада') else '#8a7258')*t[:,None])
# текстури
from PIL import Image, ImageDraw
im=Image.new('RGB',(64,64),'#ece2cc'); dr=ImageDraw.Draw(im)
pat=["................","################","................",".......##.......","......####......",".....##..##.....","#...##.##.##...#","##.##.####.##.##","##.##.####.##.##","#...##.##.##...#",".....##..##.....","......####......",".......##.......","................","################","................"]
for y,r in enumerate(pat):
    for x,q in enumerate(r):
        if q=='#': dr.rectangle((x*4,y*4,x*4+3,y*4+3),'#8e1a1c')
im.resize((512,512),0).save(S+'geroy/tex/sh.png')
def img(n,nc=False):
    i=bpy.data.images.load(S+'geroy/tex/'+n); 
    if nc: i.colorspace_settings.name='Non-Color'
    return i
def mat(n,tex=None,rough=.8,metal=0,nrm=None,ns=1,two=False):
    m=bpy.data.materials.new(n); m.use_nodes=True; m.use_backface_culling=not two; t=m.node_tree; b=next(x for x in t.nodes if x.type=='BSDF_PRINCIPLED'); b.inputs['Roughness'].default_value=rough; b.inputs['Metallic'].default_value=metal; L=t.links
    if tex: i=t.nodes.new('ShaderNodeTexImage'); i.image=img(tex); L.new(i.outputs[0],b.inputs['Base Color'])
    if nrm: i=t.nodes.new('ShaderNodeTexImage'); i.image=img(nrm,1); q=t.nodes.new('ShaderNodeNormalMap'); q.inputs[0].default_value=ns; L.new(i.outputs[0],q.inputs['Color']); L.new(q.outputs[0],b.inputs['Normal'])
    return m
Mt={'лен':mat('len','rough_linen_Diffuse.jpg',.9,0,'rough_linen_nor_gl.jpg',.9,True),'вълна':mat('valna','wool_boucle_Diffuse.jpg',.95,0,'wool_boucle_nor_gl.jpg',.7,True),'кожа':mat('kozha','brown_leather_Diffuse.jpg',.55,0,'brown_leather_nor_gl.jpg',1,True),'плът':mat('plat',None,.52),'око':mat('oko',None,.12),'метал':mat('metal',None,.32,.9),'косъм':mat('kosam',None,.6,0,None,1,True),'шев':mat('shev','sh.png',.85,0,'rough_linen_nor_gl.jpg',.6,True)}
def uvs(o,s):
    me=o.data; u=me.uv_layers.new(name='UVMap').data
    for p in me.polygons:
        n=p.normal
        for li in p.loop_indices:
            q=me.vertices[me.loops[li].vertex_index].co; u[li].uv=((q.x if abs(n.y)>abs(n.x) else q.y)*s,q.z*s) if abs(n.z)<.8 else (q.x*s,q.y*s)
def give(o,m,s=3):
    o.data.materials.clear(); o.data.materials.append(Mt[m]); uvs(o,s)
    for p in o.data.polygons: p.use_smooth=True
give(body,'плът');give(eyeL,'око');give(eyeR,'око');give(tun,'лен',2.6);give(skirt,'лен',2.6);give(pant,'вълна',2.2);give(bt,'кожа',2.4);give(belt,'кожа',5);give(hat,'кожа',3.5)
for o in buck: give(o,'метал')
for o,_ in strips: give(o,'косъм')
# шевица по ръба на полата
me=skirt.data; me.materials.append(Mt['шев']); z0=min(v.co.z for v in me.vertices); u=me.uv_layers[0].data; low={}
for v in me.vertices:
    k=int((math.atan2(v.co.x,v.co.y)+math.pi)/(2*math.pi)*90)%90; low[k]=min(low.get(k,9),v.co.z)
h=.062
for p in me.polygons:
    cz=p.center; k=int((math.atan2(cz.x,cz.y)+math.pi)/(2*math.pi)*90)%90
    if cz.z-low[k]<h:
        p.material_index=1; A=[math.atan2(me.vertices[me.loops[l].vertex_index].co.x,me.vertices[me.loops[l].vertex_index].co.y) for l in p.loop_indices]
        if max(A)-min(A)>3: A=[q+6.28318 if q<0 else q for q in A]
        for l,q in zip(p.loop_indices,A): u[l].uv=(q/6.28318*26,(me.vertices[me.loops[l].vertex_index].co.z-low[k])/h)
print('триъгълници',sum(len(p.vertices)-2 for o in sc.objects for p in o.data.polygons),round(time.time()-t0))
bpy.ops.export_scene.gltf(filepath=S+'geroy/geroy.glb',export_vertex_color='ACTIVE',export_all_vertex_colors=True,export_image_format='JPEG',export_image_quality=85)

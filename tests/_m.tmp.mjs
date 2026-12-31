import * as W from '../shared/world.js'; import {FALLEN as F,GNEZDO as G,boneAt,spineZ} from '../shared/rebra.js';
import { registerHooks } from 'node:module';
registerHooks({ resolve(s, c, next) { return next(/^(\.\.\/)+shared\//.test(s) && /\/client\/js\//.test(c.parentURL || '') ? new URL('../' + s.replace(/^(\.\.\/)+/, ''), import.meta.url).href : s, c); } });
globalThis.matchMedia ??= () => ({ matches: false }); globalThis.localStorage ??= { getItem: () => null, setItem() {} };
const { step } = await import('../client/js/core/physics.js');
console.log(F,G);
for(let z=-3913;z<-3903;z+=.5){let s=z.toFixed(1)+' ';for(let x=3763.5;x<3768.6;x+=.5){const b=boneAt(x,z);s+=W.heightAt(x,z).toFixed(2).padStart(6)+(b>-9?'/'+b.toFixed(2):'     ');}console.log(s)}

for(const dt of [1/60,.05,.2]){let bad=0;const at={};
for(let x=F.x-6;x<F.x+7;x+=.37)for(let z=F.z-8;z<F.z+5;z+=.37){const h=W.footAt(x,z,9);const wat=W.waterAt(x,z);if(wat-h>1.1||W.colliderAt(x,z,.4))continue;for(let k=0;k<16;k++){const a=k/16*6.2832;const b={x,z,y:h,vy:0,grounded:true,swimming:false};for(let i=0;i<1.2/dt;i++)step(b,Math.sin(a)*5,Math.cos(a)*5,dt);if(Math.hypot(b.x-x,b.z-z)<.5){bad++;const q=(x-F.x).toFixed(1)+','+(z-F.z).toFixed(1)+' y'+h.toFixed(2);(at[q]??=[]).push(k)}}}
console.log('dt',dt.toFixed(3),'запъни',bad,Object.entries(at).slice(0,14).map(([q,v])=>q+': '+v.join(' ')).join(' | '));
let out=0,n=0;for(let k=0;k<64;k++)for(const v of [2,5,8.5]){const a=k/64*6.2832,b={x:G.x,z:G.z,y:G.y,vy:0,grounded:true,swimming:false};for(let i=0;i<2/dt;i++)step(b,Math.sin(a)*v,Math.cos(a)*v,dt);n++;if(b.y<5)out++;}
let sw=0;for(let k=0;k<32;k++){const a=k/32*6.2832,b={x:G.x-Math.sin(a)*6,z:G.z-Math.cos(a)*6,y:-1.25,vy:0,grounded:false,swimming:true};for(let i=0;i<4/dt;i++)step(b,Math.sin(a)*3,Math.cos(a)*3,dt);if((b.x-G.x)*Math.sin(a)+(b.z-G.z)*Math.cos(a)<3)sw++;}
const b={x:F.x,z:F.z+1.4,y:W.heightAt(F.x,F.z+1.4),vy:0,grounded:true,swimming:false};let i=0;const P=[[F.x,F.z],[F.x1,F.z1],[G.x,G.z]];for(let t=0;t<30/dt&&i<3;t++){const dx=P[i][0]-b.x,dz=P[i][1]-b.z,d=Math.hypot(dx,dz);if(d<.9){i++;continue}step(b,dx/d*6,dz/d*6,dt)}
console.log(' паднали от гнездото',out,'/',n,'спрени отдолу',sw,'качване',i===3,b.y.toFixed(2));}

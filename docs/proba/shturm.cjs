// Първото влизане на нов герой в истинската страница: кадри от началната камера и след нея
const {chromium}=require('playwright'),fs=require('fs'),os=require('os'),path=require('path');
(async()=>{const {QUESTS}=await import('/tmp/claude-0/s/460741210382/scratchpad/svyat/shared/data/quests.js'),{NPCS}=await import('/tmp/claude-0/s/460741210382/scratchpad/svyat/shared/data/npcs.js'),{POIS}=await import('/tmp/claude-0/s/460741210382/scratchpad/svyat/shared/world.js');QUESTS.q_on_siege.requires=[];QUESTS.q_on_hands.objectives=[{kind:'visit',poi:'ongal',count:1}];const {startServer}=await import('/tmp/claude-0/s/460741210382/scratchpad/svyat/server/index.js');const srv=await startServer({port:0,saveDir:fs.mkdtempSync(path.join(os.tmpdir(),'z681-'))});
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});const p=await(await b.newContext({viewport:{width:960,height:540}})).newPage();p.setDefaultTimeout(20000);
p.on('pageerror',e=>console.log('PAGEERROR',e.message));p.on('console',m=>{if(m.type()==='error')console.log('CON',m.text().slice(0,200))});const t0=Date.now(),log=(...a)=>console.log(((Date.now()-t0)/1000).toFixed(1),...a);
const shot=async n=>{await p.screenshot({path:`${__dirname}/n-${n}.png`,timeout:60000});log(n)};
try{await p.addInitScript(()=>{localStorage.setItem('lang','bg')});await p.goto(`http://localhost:${srv.port}/`);await p.waitForFunction(()=>window.__game&&__game.state);log('страница');
await p.evaluate(()=>new Promise((ok,no)=>{const g=__game,b=g.bus;b.on('msg:chars',m=>{const c=m.chars?.[0];if(c)g.net.send({t:'enter',charId:c.id})});b.on('enter',()=>ok());b.on('msg:error',m=>console.error('ERR '+m.msg));const reg=async()=>{const {connect}=await import('/js/core/net.js');await connect();g.net.send({t:'auth',mode:'register',user:'nov1',pass:'tayna1'});setTimeout(()=>g.net.send({t:'createChar',name:'Тервел',race:'bulgar',classId:'warrior',look:{hair:2,hairColor:'#402010',skin:'#ccaa88',beard:1,sex:'m'}}),800)};setTimeout(reg,1500);setTimeout(()=>no(new Error('не влезе '+g.state.phase)),40000)}));log('вътре',await p.evaluate(()=>__game.intro.on));

let mk=0;const mark=(x,z)=>{const id='mk'+mk++;POIS[id]={id,name:'x',kind:'landmark',x,z,y:0,radius:1};return id};const at=id=>({x:POIS.ongal.x+NPCS[id].x,z:POIS.ongal.z+NPCS[id].z}),send=m=>p.evaluate(m=>__game.net.send(m),m),eid=id=>p.evaluate(id=>[...__game.state.ents.values()].find(e=>e.npc===id)?.id,id);
const look=yaw=>p.evaluate(yaw=>{__game.cam.yaw=yaw;__game.cam.pitch=.22;__game.cam.want=7},yaw);
await p.evaluate(()=>{__game.intro.at=99});await p.waitForTimeout(1500);await shot('start');
let a=at('tamira');await send({t:'admin',op:'tp',poi:mark(a.x-1,a.z+1)});await p.waitForTimeout(4000);log(await p.evaluate(()=>[__game.state.pos.x,__game.state.pos.z,__game.state.fps]),a.x,a.z);await send({t:'quest',op:'accept',id:'q_on_hands'});await p.waitForTimeout(1500);await send({t:'interact',id:await eid('tamira')});await p.waitForTimeout(1200);await p.locator('.opt.rd').first().click();await p.waitForTimeout(800);await shot('izbor');
await p.locator('.choice .ch').first().click();await p.waitForTimeout(400);await shot('izbor2');await p.keyboard.press('Escape');


}catch(e){console.log('FAIL',e.message.slice(0,600));await shot('fail').catch(()=>{})}
await b.close();await srv.close();process.exit()})();

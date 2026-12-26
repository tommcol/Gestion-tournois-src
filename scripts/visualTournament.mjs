import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
const { chromium } = createRequire(new URL('../.visual-tools/package.json', import.meta.url))('playwright');
import { io } from 'socket.io-client';
import { initialData } from '../data/initialData.ts';
import { calculateAllStandings } from '../utils/standingsLogic.ts';
import { createEmptyPairings, generateBracket } from '../utils/finalPhaseLogic.ts';

const dir=await mkdtemp(path.join(tmpdir(),'src-visual-'));
const out=path.resolve('visual-results');
await mkdir(out,{recursive:true});
const port=39321, url='http://127.0.0.1:'+port;
const server=spawn(process.execPath,['--import','tsx','server.ts'],{env:{...process.env,NODE_ENV:'production',PORT:String(port),TOURNAMENT_DATA_DIR:dir,TOURNAMENT_UPLOADS_DIR:path.join(dir,'uploads')},stdio:'inherit'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let browser,admin;
const report=[];
function fixture(courts,finals=false){
  const categories=['a','b'].map((id,i)=>({...initialData.categories[i],id,name:i?'Jeunes B':'Jeunes A',isRefereeMandatory:false,isScorerMandatory:false,reservedCourtIds:[]}));
  const teams=Array.from({length:Math.max(courts*4,8)},(_,i)=>({id:'t'+i,name:'Équipe '+(i+1)+' — Les basketteurs du club',categoryId:categories[Math.floor(i/4)%2].id,poolId:categories[Math.floor(i/4)%2].id+'-p'+Math.floor(i/4),players:[]}));
  const pools=Array.from({length:Math.max(courts,2)},(_,i)=>({id:categories[i%2].id+'-p'+i, name:'Poule '+(i+1),teams:teams.slice(i*4,i*4+4).map(t=>t.id)}));
  const matches=Array.from({length:courts*3},(_,i)=>{
    const sessionNumber=Math.floor(i/courts)+1,n=i%courts, pair=[[0,1],[0,2],[1,3]][sessionNumber-1];
    const finished=sessionNumber===1&&n!==0;
    return {id:'m'+i,poolId:pools[n].id,team1Id:teams[n*4+pair[0]].id,team2Id:teams[n*4+pair[1]].id,court:n+1,sessionNumber,round:'Pool',status:finished?'finished':'pending',score1:finished?12:null,score2:finished?8:null,refereeId:null,scorerId:null};
  });
  const finalMatches=finals?Object.fromEntries(categories.map((c,i)=>{
    const qualified=teams.filter(t=>t.categoryId===c.id).slice(0,4);
    return [c.id,generateBracket(createEmptyPairings(4,c.id).map((m,n)=>({...m,team1Id:qualified[n*2].id,team2Id:qualified[n*2+1].id,court:i*2+n+1,sessionNumber:1,isReady:true})),c.id)];
  })):{};
  return {...structuredClone(initialData),tournamentName:'SRC — Répétition '+courts+' terrains',numberOfCourts:courts,categories,teams,pools,matches,finalMatches,standings:calculateAllStandings(pools,matches),officials:[],sponsors:[],playlist:[],currentSession:finals?1:2,isTournamentStarted:true,isPoolStageFinished:finals,isFinalPhase:finals,enableCourtView:true,appearance:{organizer:{accent:'#1464ff',mode:'dark'},tv:{accent:'#1464ff',mode:'dark'}}};
}
async function setState(state,id){
  const reply=await admin.timeout(10000).emitWithAck('tournament_action',{id,action:{type:'SET_STATE',payload:state}});
  assert.equal(reply.status,'received');
}
async function inspect(page,selector,count){
  const panel=page.locator(selector);
  await panel.waitFor();
  assert.equal(await panel.locator('[data-court]').count(),count);
  return panel.evaluate(el=>{
    const canvas=el.closest('.fixed-screen-canvas'), base=canvas.getBoundingClientRect();
    const scale=base.width/canvas.offsetWidth;
    const rect=node=>{const r=node.getBoundingClientRect();return [Math.round((r.left-base.left)/scale),Math.round((r.top-base.top)/scale),Math.round(r.width/scale),Math.round(r.height/scale)];};
    return {canvas:[canvas.offsetWidth,canvas.offsetHeight],scale,panel:rect(el),cards:[...el.querySelectorAll('[data-court]')].map(rect),horizontalOverflow:el.scrollWidth>el.clientWidth+1,verticalOverflow:el.scrollHeight>el.clientHeight+1};
  });
}
try{
  let available=false;
  for(let i=0;i<100;i++){try{if((await fetch(url+'/health')).ok){available=true;break;}}catch{}await sleep(100);}
  assert.ok(available,'serveur indisponible');
  admin=io(url,{auth:{role:'admin',protocol:2},transports:['websocket'],autoConnect:false});
  const connected=once(admin,'connect');admin.connect();await connected;
  const first=fixture(1);
  const initial=once(admin,'state_update');admin.emit('initialize_state',first);await initial;
  browser=await chromium.launch({headless:true});
  for(const courts of [1,4,10]){
    await setState(fixture(courts),'visual-'+courts);
    const page=await browser.newPage({viewport:{width:1920,height:1080}});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.goto(url);
    await page.getByRole('button',{name:'Calendrier Global',exact:true}).click();
    const desk=page.locator('.schedule-desk');
    await desk.getByText('Session 2 / 3').waitFor();
    assert.match(await desk.innerText(),/score manquant/);
    await desk.getByRole('button',{name:'Terrain 1 prêt',exact:true}).click();
    await page.waitForFunction(()=>document.querySelector('.schedule-desk [data-court="1"] button')?.getAttribute('aria-pressed')==='true');
    admin.emit('live_score',{court:1,matchId:'m'+courts,team1Name:'A',team2Name:'B',score1:13,score2:7});
    await desk.getByText('13 : 7',{exact:true}).waitFor();
    // La régie doit retrouver les pastilles et scores live après changement d'onglet.
    await page.getByRole('button',{name:'Classement',exact:true}).click();
    await page.getByRole('button',{name:'Calendrier Global',exact:true}).click();
    await desk.getByText('13 : 7',{exact:true}).waitFor();
    assert.equal(await desk.getByRole('button',{name:'Terrain 1 prêt',exact:true}).getAttribute('aria-pressed'),'true');
    const large=await inspect(page,'.schedule-desk',courts);
    await page.screenshot({path:path.join(out,'poules-'+courts+'-1920x1080.png')});
    await page.setViewportSize({width:1366,height:768});
    await page.waitForFunction(()=>document.querySelector('.fixed-screen-canvas').getBoundingClientRect().width<1400);
    const small=await inspect(page,'.schedule-desk',courts);
    await page.screenshot({path:path.join(out,'poules-'+courts+'-1366x768.png')});
    report.push({courts,large,small,errors});
    assert.deepEqual(large.canvas,[1920,1080]);assert.deepEqual(small.canvas,large.canvas);
    for(const [a,b] of large.cards.map((r,i)=>[r,small.cards[i]])) for(let j=0;j<4;j++)assert.ok(Math.abs(a[j]-b[j])<=2,'les cartes ont changé de disposition');
    assert.equal(large.horizontalOverflow,false);assert.equal(small.horizontalOverflow,false);
    assert.deepEqual(errors,[]);
    await page.close();
  }
  await setState(fixture(10,true),'visual-finals');
  const page=await browser.newPage({viewport:{width:1920,height:1080}});
  await page.goto(url);
  await page.getByRole('button',{name:'Phase Finale',exact:true}).click();
  await page.getByRole('button',{name:/Phase Finale Globale/}).click();
  const finals=await inspect(page,'.finals-desk',10);
  report.push({finals});
  await page.screenshot({path:path.join(out,'finales-10-1920x1080.png')});
  await page.setViewportSize({width:1366,height:768});
  await page.waitForFunction(()=>document.querySelector('.fixed-screen-canvas').getBoundingClientRect().width<1400);
  await page.screenshot({path:path.join(out,'finales-10-1366x768.png')});
  await page.close();

  // La fusion doit aussi conserver l'habillage TV de décembre et les officiels du calendrier.
  const before = {...fixture(4), isTournamentStarted:false, currentSession:1};
  before.matches[0] = {...before.matches[0], refereeId:'volunteer', scorerId:'Staff'};
  before.officials = [{id:'volunteer',firstName:'Camille',lastName:'Test',role:'both'}];
  await setState(before,'visual-tv-welcome');
  const tv=await browser.newPage({viewport:{width:1920,height:1080},reducedMotion:'reduce'});
  const tvErrors=[]; tv.on('pageerror',e=>tvErrors.push(e.message));
  await tv.goto(url+'/?view=tv&mute=true');
  await tv.getByRole('button',{name:/Démarrer l'affichage TV/}).click();
  await tv.locator('.arena-welcome').waitFor();
  assert.equal(await tv.locator('.arena-welcome').evaluate(el=>getComputedStyle(el).display),'flex');
  assert.match(await tv.locator('.arena-welcome').innerText(),/Bienvenue au tournoi/i);
  await tv.screenshot({path:path.join(out,'tv-accueil-1920x1080.png')});
  await setState({...before,isTournamentStarted:true},'visual-tv-started');
  await tv.getByText('Camille Test',{exact:true}).waitFor();
  const staff=tv.getByText('Marqueur — staff/volontaire',{exact:true});
  await staff.waitFor();
  assert.ok(await staff.evaluate(el=>el.scrollWidth<=el.clientWidth+1 && el.scrollHeight<=el.closest('.rounded-xl').clientHeight+1), 'libellé officiel tronqué');
  assert.equal(await tv.locator('.tv-canvas').evaluate(el=>el.offsetWidth),1920);
  await tv.screenshot({path:path.join(out,'tv-matchs-1920x1080.png')});
  await tv.setViewportSize({width:1366,height:768});
  await tv.waitForFunction(()=>document.querySelector('.tv-canvas').getBoundingClientRect().width<1400);
  await tv.screenshot({path:path.join(out,'tv-matchs-1366x768.png')});
  assert.deepEqual(tvErrors,[]);
  report.push({tv:'accueil, démarrage, officiels et mise à l’échelle',errors:tvErrors});
  await tv.close();
}finally{
  await writeFile(path.join(out,'rapport.json'),JSON.stringify(report,null,2));
  if(browser)await browser.close();
  admin?.close();
  if(server.exitCode===null){const exited=once(server,'exit');server.kill();await exited;}
  await rm(dir,{recursive:true,force:true});
}

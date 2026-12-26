import test from 'node:test';
import assert from 'node:assert/strict';
import { RoomEngine } from '../cloudflare/roomEngine.ts';
import { initialData } from '../data/initialData.ts';
import { calculateAllStandings } from '../utils/standingsLogic.ts';
import { applyStatePatch } from '../utils/statePatch.ts';

// Deux catégories, 30 équipes chacune, 10 terrains ; 6 poules de 5 par catégorie.
// Une journée accélérée : les 120 rencontres sont réellement validées par le moteur.
function fixture() {
  const categories=['a','b'].map(id=>({...initialData.categories[0],id,name:id, isRefereeMandatory:false,isScorerMandatory:false}));
  const teams=categories.flatMap(c=>Array.from({length:30},(_,i)=>({id:c.id+i,categoryId:c.id,name:'Équipe '+c.id+i,players:[]})));
  const pools=categories.flatMap(c=>Array.from({length:6},(_,i)=>({id:c.id+'-p'+i, name:'Poule '+i,teams:teams.filter(t=>t.categoryId===c.id).slice(i*5,i*5+5).map(t=>t.id)})));
  const rounds=[[[1,4],[2,3]],[[0,4],[1,2]],[[0,3],[4,2]],[[0,2],[3,1]],[[0,1],[3,4]]];
  // Cinq poules en parallèle sur dix terrains ; les deux dernières sur quatre terrains.
  const matches=[];
  for(let block=0;block<3;block++) for(let round=0;round<5;round++) {
    const group=pools.slice(block*5,block*5+5);
    group.forEach((pool,index)=>rounds[round].forEach(([a,b],n)=>matches.push({
      id:'m'+matches.length,poolId:pool.id,team1Id:pool.teams[a],team2Id:pool.teams[b],court:index*2+n+1,
      sessionNumber:block*5+round+1,round:'Pool',status:'pending',score1:null,score2:null
    })));
  }
  return {...structuredClone(initialData),categories,teams,pools,matches,finalMatches:{},officials:[],numberOfCourts:10,
    currentSession:1,isTournamentStarted:true,isPoolStageFinished:false,isFinalPhase:false,enableCourtView:true,
    sponsors:[{id:'logo',name:'Logo',logo:'data:image/png;base64,'+'A'.repeat(1024*1024)}],
    standings:calculateAllStandings(pools,matches)};
}
test('journée accélérée : 60 équipes, 120 matchs, 2400 scores live, reprise à chaque session',t=>{
  const room=RoomEngine.create(fixture());
  let replica=structuredClone(room.record.state);
  let liveCount=0, duplicateCount=0, bytes=0, maxCourts=0, peakHeap=process.memoryUsage().heapUsed;
  const start=performance.now(), initialHeap=peakHeap;
  const admin={role:'admin'};
  const apply=result=>{
    for(const m of result.messages) if(m.event==='state_patch'){
      bytes+=Buffer.byteLength(JSON.stringify(m.args[0]));
      replica=applyStatePatch(replica,m.args[0].patches);
    }
    assert.deepEqual(replica,room.record.state);
  };
  for(let session=1;session<=15;session++){
    const current=room.record.state.matches.filter(m=>m.sessionNumber===session);
    assert.equal(new Set(current.map(m=>m.court)).size,current.length);
    maxCourts=Math.max(maxCourts,current.length);
    assert.equal(new Set(current.flatMap(m=>[m.team1Id,m.team2Id])).size,current.length*2);
    for(const m of current){
      const principal={role:'court',court:m.court};
      for(let point=0;point<20;point++){
        const score={court:m.court,matchId:m.id,team1Name:m.team1Id,team2Name:m.team2Id,score1:point,score2:point%12};
        const result=room.handle(principal,'live_score',score);
        assert.equal(result.reply.status,'received');assert.equal(result.persist,false);liveCount+=result.messages.length;
        const duplicate=room.handle(principal,'live_score',score);duplicateCount+=duplicate.messages.length;
      }
      const result=room.handle(principal,'court_submit',{id:'score-'+m.id,matchId:m.id,court:m.court,score1:21,score2:12});
      assert.equal(result.reply.status,'received'); apply(result);
    }
    assert.deepEqual(replica.standings,calculateAllStandings(replica.pools,replica.matches));
    const restored=new RoomEngine(JSON.parse(JSON.stringify(room.record)));
    // JSON omet les propriétés optionnelles undefined, sans perdre les valeurs métier.
    assert.deepEqual(restored.record.state,JSON.parse(JSON.stringify(replica)));
    assert.ok(room.live.size<=10);
    if(session<15)apply(room.handle(admin,'tournament_action',{id:'next-'+session,action:{type:'NEXT_SESSION'}}));
    peakHeap=Math.max(peakHeap,process.memoryUsage().heapUsed);
  }
  assert.equal(replica.matches.filter(m=>m.status==='finished').length,120);
  assert.equal(liveCount,2400);assert.equal(duplicateCount,0);assert.equal(maxCourts,10);
  assert.ok(Object.values(replica.standings).flat().every(s=>s.played===4));
  t.diagnostic(JSON.stringify({scenario:'journee acceleree',matches:120,teams:60,courts:10,sessions:15,liveCount,duplicateCount,patchBytes:bytes,elapsedMs:Math.round(performance.now()-start),initialHeapMiB:Math.round(initialHeap/1048576),peakSampledHeapMiB:Math.round(peakHeap/1048576),finalHeapMiB:Math.round(process.memoryUsage().heapUsed/1048576)}));
});

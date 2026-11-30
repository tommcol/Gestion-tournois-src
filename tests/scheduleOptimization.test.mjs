import test from 'node:test';
import assert from 'node:assert/strict';
import { generateSchedule, generateLegacySchedule, scheduleQuality } from '../utils/scheduleLogic.ts';
import { initialData } from '../data/initialData.ts';

function fixture(count, courts, reserved = false) {
  const categories = ['a','b'].map((id,i)=>({...initialData.categories[0],id,name:id,reservedCourtIds:reserved?[i+1]:[],isRefereeMandatory:true,isScorerMandatory:true}));
  const teams=Array.from({length:count},(_,i)=>({id:'t'+i,name:'Team '+i,categoryId:i%2?'b':'a',poolId:'p'+Math.floor(i/8)+'-'+i%2,isMix:false,players:[{id:'p'+i,firstName:'P',lastName:String(i),gender:'Homme',roles:['Joueur','Arbitre','Marqueur']}]}));
  const matches=[];
  for(const a of teams) for(const b of teams) if(a.poolId===b.poolId && a.id<b.id) matches.push({id:a.id+'-'+b.id,team1Id:a.id,team2Id:b.id,poolId:a.poolId,round:'Pool',score1:null,score2:null,status:'pending',court:null,refereeId:null,scorerId:null});
  const officials=Array.from({length:courts*2},(_,i)=>({id:'o'+i,firstName:'O',lastName:String(i),active:true,roles:['Arbitre','Marqueur'],finalsReferee:true,finalsScorer:true}));
  return {teams,matches,categories,officials,courts};
}
for(const [count,courts,reserved] of [[16,2,true],[32,4,false],[64,6,false],[100,8,false],[200,12,false],[300,16,false]]) test('optimisation sans dégradation : '+count+' équipes',t=>{
  const {teams,matches,categories,officials}=fixture(count,courts,reserved);
  const original=JSON.stringify(matches);
  const args=[matches,teams,courts,categories,officials];
  const baselineStart=performance.now();
  const baseline=generateLegacySchedule(...args);
  const baselineMs=performance.now()-baselineStart;
  const start=performance.now();
  const result=generateSchedule(...args);
  const elapsedMs=performance.now()-start;
  const before=scheduleQuality(baseline,teams,categories), after=scheduleQuality(result,teams,categories);
  for(const key of Object.keys(before)) assert.ok(after[key]<=before[key],key);
  assert.deepEqual(result.map(m=>m.id).sort(),matches.map(m=>m.id).sort());
  assert.equal(JSON.stringify(matches),original);
  assert.deepEqual(generateSchedule(...args),result);
  const occupied=new Set();
  for(const m of result){
    assert.ok(m.sessionNumber && m.court>=1 && m.court<=courts);
    for(const key of ['court:'+m.court,'team:'+m.team1Id,'team:'+m.team2Id,...[m.refereeId,m.scorerId].filter(id=>id&&id!=='Staff').map(id=>'official:'+id)]){
      const slot=m.sessionNumber+':'+key;
      assert.ok(!occupied.has(slot),slot); occupied.add(slot);
    }
    const ids=categories.find(c=>c.id===teams.find(t=>t.id===m.team1Id).categoryId).reservedCourtIds;
    if(ids.length) assert.ok(ids.includes(m.court));
  }
  t.diagnostic(JSON.stringify({before,after,baselineMs:Math.round(baselineMs),elapsedMs:Math.round(elapsedMs)}));
});
test('les scores existants ne déclenchent pas la comparaison de variantes',()=>{
  const {teams,matches,categories,officials,courts}=fixture(16,2);
  matches[0]={...matches[0],status:'finished',score1:12,score2:10};
  assert.deepEqual(generateSchedule(matches,teams,courts,categories,officials),generateLegacySchedule(matches,teams,courts,categories,officials));
});

for (const [label, counts, courts] of [
  ['adultes', [30], 4],
  ['jeunes', [15, 15], 4],
  ['jeunes, 30 par catégorie', [30, 30], 4],
]) test(`format réel SRC : ${label}`, async t => {
  const { tournamentReducer } = await import('../context/tournamentReducer.ts');
  const categories = counts.map((_, index) => ({
    ...initialData.categories[0], id: `src-${index}`, reservedCourtIds: counts.length === 2 ? [2 * index + 1, 2 * index + 2] : [],
    isRefereeMandatory: true, isScorerMandatory: true,
  }));
  const teams = categories.flatMap((category, index) => Array.from({ length: counts[index] }, (_, team) => ({
    id: `${category.id}-${team}`, name: `Équipe ${index + 1}-${team + 1}`, categoryId: category.id, players: [],
  })));
  const officials = Array.from({ length: 5 }, (_, index) => ({
    id: `volunteer-${index}`, active: true, roles: index < 2 ? ['Arbitre'] : ['Arbitre', 'Marqueur'],
  }));
  let state = { ...structuredClone(initialData), categories, teams, officials, numberOfCourts: courts, matches: [], pools: [] };
  for (const category of categories) {
    state = tournamentReducer(state, {
      type: 'GENERATE_CATEGORY_POOLS_AND_MATCHES',
      payload: { categoryId: category.id, tournamentType: 'traditional', teamsPerPool: 5, swissMatchCount: 4, isDoubleRoundRobin: false },
    });
  }
  assert.equal(state.matches.length, counts.reduce((total, count) => total + count * 2, 0));
  const categoryByTeam = new Map(teams.map(team => [team.id, team.categoryId]));
  const sessions = new Map();
  const duties = new Map();
  for (const match of state.matches) {
    assert.ok(match.sessionNumber && match.court >= 1 && match.court <= courts);
    const category = categories.find(item => item.id === categoryByTeam.get(match.team1Id));
    assert.equal(categoryByTeam.get(match.team2Id), category.id);
    assert.ok(!category.reservedCourtIds.length || category.reservedCourtIds.includes(match.court));
    const occupied = sessions.get(match.sessionNumber) ?? new Set();
    for (const resource of [match.court, match.team1Id, match.team2Id]) {
      assert.ok(!occupied.has(resource));
      occupied.add(resource);
    }
    for (const id of [match.refereeId, match.scorerId]) if (id && id !== 'Staff') {
      assert.ok(!occupied.has(id));
      occupied.add(id);
      duties.set(id, (duties.get(id) ?? 0) + 1);
    }
    sessions.set(match.sessionNumber, occupied);
  }
  const quota = Math.round(sessions.size * 0.7);
  for (const count of duties.values()) assert.ok(count <= quota);
  const uncovered = scheduleQuality(state.matches, state.teams, categories).vacant;
  // With no player officials, the five volunteers' combined quota caps coverage.
  assert.equal(uncovered, state.matches.length * 2 - officials.length * quota);
  t.diagnostic(`${teams.length} équipes, ${state.matches.length} matchs, ${sessions.size} sessions, ${scheduleQuality(state.matches, state.teams, categories).vacant} postes à couvrir`);
});

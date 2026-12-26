import test from 'node:test';
import assert from 'node:assert/strict';
import { createEmptyPairings, generateBracket, updateWinnerInFinals, generateAutoPairings, FinalBracketError } from '../utils/finalPhaseLogic.ts';
import { finalPhaseReducer } from '../context/reducers/finalPhaseReducer.ts';
import { sessionReducer } from '../context/reducers/sessionReducer.ts';

test('un tableau automatique à 4 équipes contient les demi-finales, la finale et la petite finale', () => {
  const bracket = generateBracket(createEmptyPairings(4, 'cat-a'), 'cat-a');
  assert.equal(bracket.filter(match => match.round === 'semiFinal').length, 2);
  assert.equal(bracket.filter(match => match.round === 'final').length, 1);
  assert.equal(bracket.filter(match => match.round === 'thirdPlace').length, 1);
});

test('un tableau à 8 équipes crée les quarts, les demi-finales, la finale et la petite finale', () => {
  const bracket = generateBracket(createEmptyPairings(8, 'cat-a'), 'cat-a');
  assert.equal(bracket.filter(match => match.round === 'quarterFinal').length, 4);
  assert.equal(bracket.filter(match => match.round === 'semiFinal').length, 2);
  assert.equal(bracket.filter(match => match.round === 'final').length, 1);
  assert.equal(bracket.filter(match => match.round === 'thirdPlace').length, 1);
});

test('les vainqueurs vont en finale et les perdants en petite finale', () => {
  const bracket = generateBracket(createEmptyPairings(4, 'cat-a'), 'cat-a');
  const semis = bracket.filter(match => match.round === 'semiFinal');
  const bracketWithResults = bracket.map(match => {
    if (match.id === semis[0].id) return { ...match, team1Id: 'a', team2Id: 'b', winnerId: 'a', status: 'finished' };
    if (match.id === semis[1].id) return { ...match, team1Id: 'c', team2Id: 'd', winnerId: 'c', status: 'finished' };
    return match;
  });

  const afterFirstSemi = updateWinnerInFinals(bracketWithResults, semis[0].id);
  const afterSecondSemi = updateWinnerInFinals(afterFirstSemi, semis[1].id);
  const final = afterSecondSemi.find(match => match.round === 'final');
  const thirdPlace = afterSecondSemi.find(match => match.round === 'thirdPlace');

  assert.deepEqual([final.team1Id, final.team2Id], ['a', 'c']);
  assert.deepEqual([thirdPlace.team1Id, thirdPlace.team2Id], ['b', 'd']);
});

test('le mode manuel prépare les tours suivants sans toucher aux autres catégories', () => {
  const otherCategoryMatches = [{ id: 'keep-this', categoryId: 'cat-b', round: 'semiFinal' }];
  const initialManualMatches = createEmptyPairings(4, 'cat-a').map((match, i) => ({ ...match, team1Id: `t${2*i}`, team2Id: `t${2*i+1}` }));
  const nextState = finalPhaseReducer(
    { teams: [], matches: [], finalMatches: { 'cat-b': otherCategoryMatches } },
    { type: 'UPDATE_MANUAL_PAIRINGS', payload: { categoryId: 'cat-a', matches: initialManualMatches } }
  );

  assert.equal(nextState.finalMatches['cat-a'].filter(match => match.round === 'final').length, 1);
  assert.equal(nextState.finalMatches['cat-a'].filter(match => match.round === 'thirdPlace').length, 1);
  assert.strictEqual(nextState.finalMatches['cat-b'], otherCategoryMatches);
});

test('quatre qualifiés ne peuvent pas produire des quarts incomplets', () => {
  const teams = Array.from({length: 4}, (_, i) => ({id: 't'+i, categoryId: 'cat-a', poolId: 'p'}));
  const pools = [{id: 'p'}];
  const standings = {p: teams.map((team, i) => ({teamId: team.id, points: 10-i}))};
  const state = {finalMatches: {'cat-a': [{id:'existing'}]}, pools, standings, teams, matches: []};
  const action = {type:'GENERATE_FINAL_PHASE', payload:{categoryId:'cat-a', qualifiedTeams:teams, totalTeams:8, mode:'auto'}};
  assert.throws(() => finalPhaseReducer(state, action), FinalBracketError);
  assert.deepEqual(state.finalMatches['cat-a'], [{id:'existing'}]);
  const valid = finalPhaseReducer(state, {...action, payload:{...action.payload, totalTeams:4}});
  assert.equal(valid.finalMatches['cat-a'].filter(m => m.round === 'semiFinal' && m.team1Id && m.team2Id).length, 2);
  assert.throws(() => generateAutoPairings([teams[0],teams[0],teams[1],teams[2]], 4, pools, standings, 'cat-a'), FinalBracketError);
  assert.throws(() => generateAutoPairings(teams, 4, pools, {p:standings.p.slice(0,3)}, 'cat-a'), FinalBracketError);
});

test('la création manuelle reste vierge, mais la validation exige des rencontres complètes et uniques', () => {
  const state = {finalMatches: {}, teams: [], matches: []};
  const blank = finalPhaseReducer(state, {type:'GENERATE_FINAL_PHASE', payload:{categoryId:'cat-a', qualifiedTeams:[], totalTeams:4, mode:'manual'}});
  const matches = blank.finalMatches['cat-a'];
  assert.equal(matches.length, 2);
  assert.throws(() => finalPhaseReducer(blank, {type:'UPDATE_MANUAL_PAIRINGS', payload:{categoryId:'cat-a', matches}}), FinalBracketError);
  const duplicates = matches.map((m,i) => ({...m, team1Id:'same', team2Id:'t'+i}));
  assert.throws(() => finalPhaseReducer(blank, {type:'UPDATE_MANUAL_PAIRINGS', payload:{categoryId:'cat-a', matches:duplicates}}), FinalBracketError);
});

test('un brouillon manuel abandonné ne permet pas de lancer les finales', () => {
  const opening=createEmptyPairings(4,'cat-a');
  const state={finalMatches:{'cat-a':opening},isFinalPhase:false,numberOfCourts:2,categories:[],teams:[],matches:[]};
  assert.throws(()=>sessionReducer(state,{type:'START_FINAL_PHASE'}),FinalBracketError);
  const completed=opening.map((m,i)=>({...m,team1Id:'t'+(2*i),team2Id:'t'+(2*i+1)}));
  const ready={...state,finalMatches:{'cat-a':generateBracket(completed,'cat-a')}};
  assert.equal(sessionReducer(ready,{type:'START_FINAL_PHASE'}).isFinalPhase,true);
});

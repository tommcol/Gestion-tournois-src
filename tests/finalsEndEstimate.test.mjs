import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateFinalsEnd } from '../utils/tournamentFlow.ts';

test('la fin des finales estime un chrono commun par session', () => {
  const games = [
    { id: 'a', status: 'pending', sessionNumber: 1 },
    { id: 'b', status: 'pending', sessionNumber: 1 },
    { id: 'c', status: 'pending', sessionNumber: 2 },
  ];
  const now = 100000;
  assert.equal(estimateFinalsEnd(games, null, 600, 60, now), now + 1260000);
  const clock = { finals: true, type: 'timer_start', matchIds: ['a'], endsAt: now + 95000 };
  assert.equal(estimateFinalsEnd(games, clock, 600, 60, now), now + 755000);
  assert.equal(estimateFinalsEnd(games, { ...clock, type: 'timer_end' }, 600, 60, now), undefined);
  assert.equal(estimateFinalsEnd([{ ...games[0], isOvertime: true }], clock, 600, 60, now), undefined);
  assert.equal(estimateFinalsEnd([{ ...games[0], sessionNumber: undefined }], null, 600, 60, now), undefined);
});

test('l’heure initiale des poules est conservée pendant le tournoi', async () => {
  const { sessionReducer } = await import('../context/reducers/sessionReducer.ts');
  const state = { matches: [{ sessionNumber: 1 }, { sessionNumber: 4 }], timerDuration: 600, breakDuration: 60 };
  const started = sessionReducer(state, { type: 'START_TOURNAMENT', payload: { startedAt: 1000 } });
  assert.equal(started.plannedPoolEndAt, 2581000);
  assert.equal(sessionReducer(started, { type: 'START_TOURNAMENT', payload: { startedAt: 2000 } }).plannedPoolEndAt, 2581000);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { generatePools, generateSwissMatches, swissMatchError } from '../utils/poolLogic.ts';

const teams = count => Array.from({ length: count }, (_, index) => ({ id: String(index) }));

test('les tailles de poules sont équilibrées et chaque équipe est affectée une fois', () => {
  for (const [count, max, sizes] of [[13, 4, [4, 3, 3, 3]], [17, 5, [5, 4, 4, 4]], [18, 5, [5, 5, 4, 4]], [21, 5, [5, 4, 4, 4, 4]]]) {
    const generated = generatePools(teams(count), max, 'test');
    assert.deepEqual(generated.pools.map(pool => pool.teams.length), sizes);
    assert.equal(new Set(generated.pools.flatMap(pool => pool.teams)).size, count);
  }
});

test('le format Suisse donne exactement le nombre demandé à chaque équipe', () => {
  for (let count = 2; count <= 35; count++) {
    for (let degree = 1; degree < count; degree++) {
      const matches = generateSwissMatches(teams(count), degree, 'test');
      if ((count * degree) % 2) {
        assert.ok(swissMatchError(count, degree));
        assert.equal(matches.length, 0);
        continue;
      }
      const totals = Array(count).fill(0);
      const pairs = new Set();
      for (const match of matches) {
        assert.notEqual(match.team1Id, match.team2Id);
        pairs.add([match.team1Id, match.team2Id].sort().join(':'));
        totals[Number(match.team1Id)]++;
        totals[Number(match.team2Id)]++;
      }
      assert.equal(pairs.size, matches.length);
      assert.deepEqual(totals, Array(count).fill(degree));
    }
  }
  assert.match(swissMatchError(15, 3), /45 participations/);
  assert.ok(swissMatchError(4, 4));
});

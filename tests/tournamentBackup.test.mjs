import test from 'node:test';
import assert from 'node:assert/strict';
import { readTournamentBackup } from '../utils/tournamentBackup.ts';
import { initialData } from '../data/initialData.ts';

test('la restauration préserve un export SRC ainsi que les champs des anciennes sauvegardes', () => {
  assert.deepEqual(readTournamentBackup(JSON.stringify(initialData)), JSON.parse(JSON.stringify(initialData)));
  assert.deepEqual(readTournamentBackup('{"categories":[],"teams":[]}'), { categories: [], teams: [] });
});

test('la restauration détecte les fichiers endommagés et les collections incompatibles', () => {
  for (const backup of ['{', 'null', '{"teams":[]}', '{"categories":[],"teams":[null]}', '{"categories":[],"teams":[],"finalMatches":{"a":4}}']) {
    assert.throws(() => readTournamentBackup(backup));
  }
});

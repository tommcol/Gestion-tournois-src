import test from 'node:test';
import assert from 'node:assert/strict';
import { createServerSaveTracker } from '../utils/serverSaveStatus.ts';

test('la dernière écriture seule confirme l’état serveur', () => {
  const events=[]; const tracker=createServerSaveTracker(s=>events.push(s),()=>123);
  const old=tracker.beginState(), recent=tracker.beginState();
  old(true); assert.equal(tracker.snapshot().state,'pending');
  recent(false); assert.equal(tracker.snapshot().state,'error');
  tracker.beginState()(true); assert.equal(tracker.snapshot().lastSavedAt,123);
  assert.equal(tracker.snapshot().state,'saved');
});
test('les archives parallèles restent signalées jusqu’à la fin et un échec ne disparaît pas', () => {
  const tracker=createServerSaveTracker(()=>{},()=>456);
  const a=tracker.beginArchive(1), b=tracker.beginArchive(2);
  a(false); assert.equal(tracker.snapshot().archivePending,1);
  b(true); assert.equal(tracker.snapshot().archive,'error');
  assert.equal(tracker.snapshot().lastArchiveSession,2);
  tracker.beginArchive(3)(true); assert.equal(tracker.snapshot().archiveFailures,1);
  assert.equal(tracker.snapshot().archive,'error');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, readdir, rm, rename, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { io } from 'socket.io-client';

const waitFor = async (check, timeoutMs = 8000) => {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const result = await check();
    if (result) return result;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error('Timed out while waiting for the local server result');
};

test('le serveur production démarre et archive la session quittée', async () => {
  const dataDir = await mkdtemp(path.join(tmpdir(), 'tournament-server-test-'));
  const port = 33000 + Math.floor(Math.random() * 20000);
  const server = spawn(process.execPath, ['--import', 'tsx', 'server.ts'], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      NODE_ENV: 'production',
      PORT: String(port),
      TOURNAMENT_INSTANCE_ID: 'test-instance-src',
      TOURNAMENT_APP_DIR: process.cwd(),
      TOURNAMENT_DATA_DIR: dataDir,
      TOURNAMENT_UPLOADS_DIR: path.join(dataDir, 'uploads')
    },
    stdio: 'ignore'
  });
  let socket;

  try {
    await waitFor(async () => {
      try {
        const response = await fetch(`http://127.0.0.1:${port}/health`);
        return response.ok;
      } catch {
        return false;
      }
    });

    const health = await (await fetch(`http://127.0.0.1:${port}/health`)).json();
    assert.equal(health.instanceId, 'test-instance-src');
    const appPage = await fetch(`http://127.0.0.1:${port}/any/app/route`);
    assert.equal(appPage.status, 200);
    assert.match(await appPage.text(), /<html/i);

    // Les deux dossiers du logiciel Windows survivent sur disque et restent lisibles en HTTP.
    const uploaded = [];
    for (const [kind, mime, name] of [['musiques', 'audio/mpeg', 'Essai.mp3'], ['sponsors', 'image/png', 'Logo.png']]) {
      const response = await fetch(`http://127.0.0.1:${port}/api/upload?kind=${kind}`, { method: 'POST', headers: { 'Content-Type': mime, 'x-file-name': name }, body: new Uint8Array([1, 2, 3, 4, 5]) });
      assert.equal(response.status, 200); const file = await response.json(); assert.ok(file.url.startsWith(`/uploads/${kind}/`)); uploaded.push(file);
      const contents = await fetch(`http://127.0.0.1:${port}${file.url}`, { headers: { Range: 'bytes=1-3' } }); assert.equal(contents.status, 206); assert.deepEqual(new Uint8Array(await contents.arrayBuffer()), new Uint8Array([2, 3, 4]));
    }
    const mediaList = await (await fetch(`http://127.0.0.1:${port}/api/media`)).json(); assert.equal(mediaList.length, 2); assert.ok(mediaList.some(file => file.name === 'Essai.mp3'));

    socket = io(`http://127.0.0.1:${port}`, { transports: ['websocket'], timeout: 3000, autoConnect: false });
    const statuses = [];
    socket.on('server_save_status', status => statuses.push(status));
    const connected = once(socket, 'connect'); socket.connect(); await connected;
    socket.emit('update_state', { currentSession: 1, matches: [], finalMatches: {}, marker: 'session-one' });
    await waitFor(async () => {
      try {
        return JSON.parse(await readFile(path.join(dataDir, 'tournament_data.json'), 'utf8')).marker === 'session-one';
      } catch {
        return false;
      }
    });

    socket.emit('update_state', { currentSession: 2, matches: [], finalMatches: {}, marker: 'session-two' });
    const backupName = await waitFor(async () => {
      const files = await readdir(path.join(dataDir, 'backups')).catch(() => []);
      return files.find(name => name.startsWith('tournament_data_session_1_') && name.endsWith('.json'));
    });
    const backup = JSON.parse(await readFile(path.join(dataDir, 'backups', backupName), 'utf8'));
    assert.equal(backup.currentSession, 1);
    assert.equal(backup.marker, 'session-one');

    for (let session = 3; session <= 8; session++) {
      socket.emit('update_state', { currentSession: session, matches: [], finalMatches: {} });
    }
    const names = await waitFor(async () => {
      const files = await readdir(path.join(dataDir, 'backups'));
      const archives = files.filter(name => name.endsWith('.json'));
      return archives.length === 7 ? archives : false;
    });
    assert.ok(names.includes(backupName));
    const { archives } = await socket.timeout(3000).emitWithAck('backup_list');
    assert.equal(archives.length, 7);
    const selected = archives.find(archive => archive.name === backupName);
    assert.equal(selected.session, 1);
    const opened = await socket.timeout(3000).emitWithAck('backup_read', selected.name);
    assert.equal(JSON.parse(opened.text).marker, 'session-one');
    const invalid = await socket.timeout(3000).emitWithAck('backup_read', '../tournament_data.json');
    assert.ok(invalid.error);
    for (const name of names) {
      const saved = JSON.parse(await readFile(path.join(dataDir, 'backups', name), 'utf8'));
      assert.ok(saved.currentSession >= 1 && saved.currentSession <= 7);
    }

    await waitFor(async () => JSON.parse(await readFile(path.join(dataDir, 'tournament_data.json'), 'utf8')).currentSession === 8);
    const reset = once(socket, 'timer_sync');
    const restored = await socket.timeout(3000).emitWithAck('tournament_action', {
      id: 'restore-archive-test',
      action: { type: 'SET_STATE', payload: { ...JSON.parse(opened.text), categories: [], teams: [], pools: [], timerDuration: 600 } }
    });
    assert.equal(restored.status, 'received');
    assert.equal((await reset)[0].type, 'timer_reset');
    const active = JSON.parse(await readFile(path.join(dataDir, 'tournament_data.json'), 'utf8'));
    assert.equal(active.marker, 'session-one');
    const afterRestore = await socket.timeout(3000).emitWithAck('backup_list');
    const safety = afterRestore.archives.find(archive => archive.session === 8);
    assert.ok(safety, 'la session remplacée reste disponible');
    const currentClock = JSON.parse(await readFile(path.join(dataDir, 'timer_state.json'), 'utf8'));
    assert.equal(currentClock.session, 1);
    assert.deepEqual(currentClock.matchIds, []);

    // Une demande incohérente ne doit ni être acceptée ni remplacer les données.
    const rejected = await socket.timeout(3000).emitWithAck('tournament_action', {
      id: 'invalid-final-bracket-test',
      action: { type: 'GENERATE_FINAL_PHASE', payload: {
        categoryId: 'cat-a', totalTeams: 8, mode: 'auto',
        qualifiedTeams: Array.from({ length: 4 }, (_, i) => ({ id: 't'+i, categoryId: 'cat-a', poolId: 'p' }))
      } }
    });
    assert.equal(rejected.status, 'rejected');
    assert.match(rejected.error, /8 équipes/);
    const afterRejected = JSON.parse(await readFile(path.join(dataDir, 'tournament_data.json'), 'utf8'));
    assert.equal(afterRejected.finalMatches['cat-a'], undefined);
    assert.equal(afterRejected.marker, 'session-one');
    await waitFor(() => statuses.at(-1)?.state === 'saved' && statuses.at(-1)?.archivePending === 0);
    assert.ok(statuses.some(s => s.state === 'pending'));
    assert.ok(statuses.some(s => s.lastArchiveSession === 8 && s.archive === 'saved'));

    // Une panne du dossier archives ne doit pas être présentée comme une réussite.
    await rename(path.join(dataDir, 'backups'), path.join(dataDir, 'backups-kept'));
    await writeFile(path.join(dataDir, 'backups'), 'not a directory');
    const blocked = await socket.timeout(3000).emitWithAck('tournament_action', {
      id: 'archive-failure-test', action: { type: 'SET_STATE', payload: {...active, marker:'must-not-replace'} }
    });
    assert.equal(blocked.status, 'rejected');
    await waitFor(() => statuses.at(-1)?.archiveFailures === 1 && statuses.at(-1)?.archive === 'error');
    assert.equal(JSON.parse(await readFile(path.join(dataDir, 'tournament_data.json'), 'utf8')).marker, 'session-one');
  } finally {
    if (socket) socket.close();
    if (server.exitCode === null) {
      const exited = once(server, 'exit').catch(() => {});
      server.kill();
      await exited;
    }
    await rm(dataDir, { recursive: true, force: true });
  }
});


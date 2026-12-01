export type WriteState = 'unknown' | 'pending' | 'saved' | 'error';
export interface ServerSaveStatus {
  state: WriteState;
  archive: WriteState;
  archivePending: number;
  archiveFailures: number;
  lastSavedAt?: number;
  lastArchiveAt?: number;
  lastArchiveSession?: number;
}

// Une archive manquée reste signalée pendant toute la durée de vie du serveur.
export function createServerSaveTracker(notify: (value: ServerSaveStatus) => void, now = Date.now) {
  let value: ServerSaveStatus = { state: 'unknown', archive: 'unknown', archivePending: 0, archiveFailures: 0 };
  let sequence = 0;
  const patch = (change: Partial<ServerSaveStatus>) => { value = { ...value, ...change }; notify(value); };
  return {
    snapshot: () => value,
    beginState() {
      const current = ++sequence;
      if (value.state !== 'pending') patch({state:'pending'});
      return (ok: boolean) => {
        if (current === sequence) patch(ok ? {state:'saved',lastSavedAt:now()} : {state:'error'});
      };
    },
    beginArchive(session: number) {
      patch({archive:'pending',archivePending:value.archivePending+1});
      let settled = false;
      return (ok: boolean) => {
        if (settled) return;
        settled = true;
        const archivePending = value.archivePending-1;
        const archiveFailures = value.archiveFailures+(ok?0:1);
        patch({archivePending,archiveFailures,archive:archivePending?'pending':archiveFailures?'error':'saved',
          ...(ok?{lastArchiveAt:now(),lastArchiveSession:session}:{})});
      };
    }
  };
}

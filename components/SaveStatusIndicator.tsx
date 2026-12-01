import React from 'react';
import { useSaveStatus } from '../context/TournamentContext';

export default function SaveStatusIndicator() {
  const { local, queued, queueError, server } = useSaveStatus();
  const localLabel = queueError ? 'Copie des commandes en échec'
    : local === 'error' ? 'Copie locale en échec'
    : queued ? `${queued} commande${queued > 1 ? 's' : ''} en attente`
    : local === 'pending' ? 'Copie locale en cours'
    : local === 'saved' ? 'Copie locale enregistrée'
    : 'Copie locale non vérifiée';
  const serverLabel = server?.archiveFailures ? `${server.archiveFailures} archive(s) en échec`
    : server?.state === 'error' ? 'Écriture serveur en échec'
    : server?.archivePending ? 'Archive en cours'
    : server?.state === 'pending' ? 'Écriture serveur en cours'
    : server?.state === 'saved' ? 'État serveur enregistré'
    : 'État serveur non confirmé';
  const localError = queueError || local === 'error';
  const serverError = !!server && (server.state === 'error' || server.archiveFailures > 0);
  const title = [localLabel, serverLabel, server?.lastArchiveAt ? `Dernière archive : session ${server.lastArchiveSession}, ${new Date(server.lastArchiveAt).toLocaleTimeString('fr-FR')}` : 'Aucune nouvelle archive confirmée depuis la connexion au serveur.'].join(' — ');
  return <div role="status" title={title} className="text-xs leading-tight whitespace-nowrap">
    <p className={localError ? 'text-red-300' : queued || local === 'pending' ? 'text-amber-300' : local === 'saved' ? 'text-green-300' : 'text-gray-300'}>● {localLabel}</p>
    {server && <p className={serverError ? 'text-red-300' : server.archivePending || server.state === 'pending' ? 'text-amber-300' : server.state === 'saved' ? 'text-green-300' : 'text-gray-300'}>● {serverLabel}</p>}
  </div>;
}

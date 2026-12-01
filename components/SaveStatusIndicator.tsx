import React from 'react';
import { useSaveStatus } from '../context/TournamentContext';

export default function SaveStatusIndicator() {
  const { local, queued, queueError } = useSaveStatus();
  const error = queueError || local === 'error';
  const label = queueError ? 'Copie des commandes en échec'
    : local === 'error' ? 'Copie locale en échec'
    : queued ? `${queued} commande${queued > 1 ? 's' : ''} en attente`
    : local === 'pending' ? 'Copie locale en cours'
    : local === 'saved' ? 'Copie locale enregistrée'
    : 'Copie locale non vérifiée';
  return <span role="status" title="État de la copie de sécurité du navigateur et des commandes PC. Ne confirme pas l’écriture des archives du serveur."
    className={`text-xs whitespace-nowrap ${error ? 'text-red-300' : queued || local === 'pending' ? 'text-amber-300' : local === 'saved' ? 'text-green-300' : 'text-gray-300'}`}>
    <span aria-hidden="true">● </span>{label}
  </span>;
}

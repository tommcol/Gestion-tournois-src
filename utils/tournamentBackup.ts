import { TournamentState } from '../types';

const makeSafeFilePart = (value: string) => value
  .normalize('NFKD')
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-zA-Z0-9_-]+/g, '_')
  .replace(/^_+|_+$/g, '') || 'tournoi';

export const downloadTournamentBackup = (state: TournamentState, reason = 'avant_depart') => {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, '0');
  const timestamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`;
  const tournamentName = makeSafeFilePart(state.tournamentName || 'tournoi');
  const fileName = `${tournamentName}_sauvegarde_${reason}_${timestamp}.json`;
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');

  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);

  return fileName;
};

export function readTournamentBackup(text: string): TournamentState {
  const snapshot = JSON.parse(text);
  const records = (value: unknown) => Array.isArray(value) && value.every(item => item && typeof item === 'object' && !Array.isArray(item));
  const optionalArrays = ['matches', 'pools', 'officials', 'sponsors'];
  const optionalGroups = ['finalMatches', 'standings'];
  if (!snapshot || !records(snapshot.categories) || !records(snapshot.teams)
    || snapshot.teams.some((team: { players?: unknown }) => !records(team.players))
    || optionalArrays.some(key => snapshot[key] != null && !records(snapshot[key]))
    || optionalGroups.some(key => snapshot[key] != null && (
      typeof snapshot[key] !== 'object' || Array.isArray(snapshot[key]) || !Object.values(snapshot[key]).every(records)
    ))) {
    throw new Error('Sauvegarde SRC invalide.');
  }
  return snapshot;
}

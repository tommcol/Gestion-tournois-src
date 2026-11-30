import React from 'react';
import { TournamentState } from '../types';
import { completeMatch } from '../utils/tournamentFlow';

export default function TournamentSummary({ state }: { state: TournamentState }) {
  const finals = Object.values(state.finalMatches).flat();
  const scheduled = [...state.matches, ...finals];
  const finished = scheduled.filter(completeMatch);
  const forfeits = finished.filter(match => match.isForfeit).length;
  const played = finished.filter(match => !match.isForfeit);
  const courts = new Map<number, number>();
  for (const match of played) {
    if (match.court) courts.set(match.court, (courts.get(match.court) ?? 0) + 1);
  }
  const names = new Map(state.teams.map(team => [team.id, team.name]));
  const finalResults = finals.filter(match => match.round === 'final' && completeMatch(match));
  const stats = [
    ['Équipes', state.teams.length],
    ['Joueurs', state.teams.reduce((total, team) => total + team.players.length, 0)],
    ['Catégories', state.categories.length],
    ['Matchs disputés', played.length],
    ['Forfaits', forfeits],
    ['Sessions de poules', new Set(state.matches.flatMap(match => match.sessionNumber ? [match.sessionNumber] : [])).size],
    ['Missions d’arbitrage sur les matchs disputés', played.filter(match => match.refereeId && match.refereeId !== 'Staff').length],
    ['Missions de marquage sur les matchs disputés', played.filter(match => match.scorerId && match.scorerId !== 'Staff').length],
  ] as const;
  return <section className="rounded-lg bg-white dark:bg-gray-800 p-4">
    <h2 className="text-xl font-bold mb-3">Bilan du tournoi</h2>
    <dl className="grid gap-2 canvas-sm:grid-cols-2">
      {stats.map(([label, total]) => <div key={label} className="flex justify-between gap-3"><dt>{label}</dt><dd className="font-bold">{total}</dd></div>)}
    </dl>
    {courts.size > 0 && <p className="mt-3">Matchs joués par terrain · {[...courts].sort(([a], [b]) => a - b).map(([court, total]) => `T${court} · ${total}`).join(' / ')}</p>}
    {finalResults.length > 0 && <ul className="mt-3">
      {finalResults.map(match => <li key={match.id}>{names.get(match.team1Id ?? '') ?? 'Équipe à confirmer'} {match.score1}–{match.score2} {names.get(match.team2Id ?? '') ?? 'Équipe à confirmer'}</li>)}
    </ul>}
  </section>;
}

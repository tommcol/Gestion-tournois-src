import React from 'react';
import { Match, TournamentState } from '../types';
import { officialName } from '../utils/officialAssignments';
import SpeakerAnnouncements from './SpeakerAnnouncements';
import { completeMatch } from '../utils/tournamentFlow';

export default function ScheduleDesk({ state, next, current, showTV }: {
  state: TournamentState;
  next: Match[];
  current: Match[];
  showTV: () => void;
}) {
  const teams = new Map(state.teams.map(team => [team.id, team.name]));
  const pairing = (match: Match) => `${teams.get(match.team1Id) ?? 'Équipe à confirmer'} contre ${teams.get(match.team2Id) ?? 'Équipe à confirmer'}`;
  const upcoming = state.isTournamentStarted ? next : current;
  const missing = current.filter(match => !completeMatch(match)).length;
  const vacant = upcoming.filter(match => match.refereeId === 'Staff' || match.scorerId === 'Staff').length;
  const session = upcoming[0]?.sessionNumber;
  const announcements = [
    !state.isTournamentStarted && { id: 'welcome', text: `Bienvenue au tournoi ${state.tournamentName} ! Merci aux bénévoles et à nos partenaires.` },
    session && { id: `call-${session}`, text: `Session ${session}. ${upcoming.map(match => `Terrain ${match.court}, ${pairing(match)}.`).join(' ')} Arbitres et marqueurs, merci de rejoindre vos terrains.` },
    state.isPoolStageFinished && { id: 'pools-over', text: 'La phase de poules est terminée. Retrouvez les classements sur les écrans du tournoi.' },
  ];

  return (
    <aside className="w-full min-w-0 xl:w-80 xl:shrink-0 space-y-4 rounded-lg bg-white dark:bg-gray-800 p-4 self-start">
      <section>
        <h2 className="font-bold">Vigilance</h2>
        <p className="text-sm">{missing} score{missing === 1 ? '' : 's'} à valider dans la session affichée.</p>
        {vacant > 0 && <p className="text-sm">{vacant} rencontre{vacant === 1 ? '' : 's'} avec un poste à couvrir.</p>}
      </section>
      <section>
        <h2 className="font-bold">{state.isTournamentStarted ? 'Prochaine session' : 'Première session'}</h2>
        {upcoming.length === 0 && <p className="text-sm">Aucune rencontre programmée.</p>}
        <ul className="space-y-2 text-sm">
          {upcoming.map(match => <li key={match.id}>
            <strong>Terrain {match.court}</strong> · {pairing(match)}
            <div>{match.refereeId && officialName(state, match.refereeId, 'Arbitre')}{match.refereeId && match.scorerId && ' · '}{match.scorerId && officialName(state, match.scorerId, 'Marqueur')}</div>
          </li>)}
        </ul>
      </section>
      <SpeakerAnnouncements announcements={announcements.filter((entry): entry is { id: string; text: string } => Boolean(entry))} />
      <button type="button" className="underline" onClick={showTV}>Contrôle TV</button>
    </aside>
  );
}

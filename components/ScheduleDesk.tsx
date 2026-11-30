import React, { useState, useSyncExternalStore } from 'react';
import { liveScoresChannel } from '../services/liveScoresChannel';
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
  const [detail, setDetail] = useState<'speaker' | 'next' | null>(null);
  const liveScores = useSyncExternalStore(liveScoresChannel.subscribe, liveScoresChannel.getSnapshot);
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
    <section className="schedule-desk" aria-label="Régie du tournoi">
      <div className="schedule-courts">
        <h2 className="font-bold">Contrôle des terrains</h2>
        <div className="schedule-court-grid" style={{ gridTemplateColumns: `repeat(${state.numberOfCourts > 8 ? 3 : 2}, minmax(0, 1fr))` }}>
          {Array.from({ length: state.numberOfCourts }, (_, index) => {
            const court = index + 1;
            const match = current.find(item => item.court === court);
            const finished = match && completeMatch(match);
            const live = match && !finished && liveScores.find(score => score.matchId === match.id && score.court === court);
            return <article key={court} className="schedule-card">
              <h3 className="font-bold">Terrain {court}</h3>
              <p title={match ? pairing(match) : undefined}>{match ? pairing(match) : 'Terrain disponible'}</p>
              {match && <p className="schedule-court-score">{finished ? `${match.score1} : ${match.score2}` : live ? `${live.score1} : ${live.score2}` : '— : —'}</p>}
              {match && <p className={finished || live ? 'schedule-done' : 'schedule-waiting'}>{finished ? 'Score validé' : live ? 'En cours' : state.isTournamentStarted ? 'Score attendu' : 'Match prévu'}</p>}
            </article>;
          })}
        </div>
      </div>
      <div className="schedule-desk-details">
      <section className="schedule-card">
        <button type="button" className="font-bold underline" onClick={() => setDetail('speaker')}>Assistant speaker</button>
        <p>{session ? `Annonce de la session ${session}` : 'Annonces du tournoi'}</p>
      </section>
      <section className="schedule-card">
        <button type="button" className="font-bold underline" onClick={showTV}>Affichage TV</button>
      </section>
      <section className="schedule-card">
        <h2 className="font-bold">Vigilance</h2>
        <p className="text-sm">{missing} score{missing === 1 ? '' : 's'} à valider dans la session affichée.</p>
        {vacant > 0 && <p className="text-sm">{vacant} rencontre{vacant === 1 ? '' : 's'} avec un poste à couvrir.</p>}
      </section>
      <section className="schedule-card">
        <button type="button" className="font-bold underline" onClick={() => setDetail('next')}>{state.isTournamentStarted ? 'Prochaine session' : 'Première session'}</button>
        <p>{upcoming.length ? `${upcoming.length} rencontre(s) · équipes et officiels` : 'Aucune rencontre programmée.'}</p>
      </section>
      </div>
      <div className="schedule-detail-popover" hidden={detail !== 'speaker'} aria-label="Annonces du speaker">
        <button type="button" className="float-right underline" onClick={() => setDetail(null)}>Fermer</button>
        <SpeakerAnnouncements announcements={announcements.filter((entry): entry is { id: string; text: string } => Boolean(entry))} />
      </div>
      {detail === 'next' && <section className="schedule-detail-popover" aria-label="Détail de la session">
        <button type="button" className="float-right underline" onClick={() => setDetail(null)}>Fermer</button>
        <h2 className="font-bold">{state.isTournamentStarted ? 'Prochaine session' : 'Première session'}</h2>
        {upcoming.length === 0 && <p className="text-sm">Aucune rencontre programmée.</p>}
        <ul className="space-y-2 text-sm">
          {upcoming.map(match => <li key={match.id}>
            <strong>Terrain {match.court}</strong> · {pairing(match)}
            <div>{match.refereeId && officialName(state, match.refereeId, 'Arbitre')}{match.refereeId && match.scorerId && ' · '}{match.scorerId && officialName(state, match.scorerId, 'Marqueur')}</div>
          </li>)}
        </ul>
      </section>}
    </section>
  );
}

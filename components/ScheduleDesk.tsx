import React, { useState, useSyncExternalStore } from 'react';
import { liveScoresChannel } from '../services/liveScoresChannel';
import { Match, TournamentState } from '../types';
import { officialName } from '../utils/officialAssignments';
import SpeakerAnnouncements from './SpeakerAnnouncements';
import { completeMatch } from '../utils/tournamentFlow';

export default function ScheduleDesk({ state, next, current, previous, readyCourts, toggleCourtReady, maxSession }: {
  state: TournamentState;
  next: Match[];
  current: Match[];
  previous: Match[];
  readyCourts: number[];
  toggleCourtReady: (court: number) => void;
  maxSession: number;
}) {
  const [showSpeaker, setShowSpeaker] = useState(false);
  const liveScores = useSyncExternalStore(liveScoresChannel.subscribe, liveScoresChannel.getSnapshot);
  const teams = new Map(state.teams.map(team => [team.id, team.name]));
  const pairing = (match: Match) => `${teams.get(match.team1Id) ?? 'Équipe à confirmer'} contre ${teams.get(match.team2Id) ?? 'Équipe à confirmer'}`;
  const upcoming = state.isTournamentStarted ? next : current;
  const missing = previous.filter(match => !completeMatch(match));
  const session = upcoming[0]?.sessionNumber;
  const announcements = [
    !state.isTournamentStarted && { id: 'welcome', text: `Bienvenue au tournoi ${state.tournamentName} ! Merci aux bénévoles et à nos partenaires.` },
    session && { id: `call-${session}`, text: `Session ${session}. ${upcoming.map(match => `Terrain ${match.court}, ${pairing(match)}.`).join(' ')} Arbitres et marqueurs, merci de rejoindre vos terrains.` },
    state.isPoolStageFinished && { id: 'pools-over', text: 'La phase de poules est terminée. Retrouvez les classements sur les écrans du tournoi.' },
  ];

  return (
    <section className="schedule-desk" aria-label="Régie du tournoi">
      <div className="schedule-courts">
        <h2 className="font-bold">{maxSession
          ? `Session ${state.currentSession} / ${maxSession} · ${state.isTournamentStarted ? 'en cours' : 'à venir'}`
          : 'Contrôle des terrains'}</h2>
        <div className="schedule-court-grid" style={{ gridTemplateColumns: `repeat(${state.numberOfCourts > 8 ? 3 : 2}, minmax(0, 1fr))` }}>
          {Array.from({ length: state.numberOfCourts }, (_, index) => {
            const court = index + 1;
            const match = current.find(item => item.court === court);
            const ready = readyCourts.includes(court);
            const finished = match && completeMatch(match);
            const live = match && !finished && liveScores.find(score => score.matchId === match.id && score.court === court);
            return <article key={court} className="schedule-card">
              <div className="flex items-center justify-between gap-1">
                <h3 className="font-bold">Terrain {court}</h3>
                {match && <button type="button" className="schedule-ready" aria-pressed={ready} aria-label={`Terrain ${court} prêt`} onClick={() => toggleCourtReady(court)}>
                  <span aria-hidden="true" />{ready ? 'Prêt' : 'Attente'}
                </button>}
              </div>
              <p title={match ? pairing(match) : undefined}>{match ? pairing(match) : 'Terrain disponible'}</p>
              {match && state.enableCourtView && <p className="schedule-court-score">{finished ? `${match.score1} : ${match.score2}` : live ? `${live.score1} : ${live.score2}` : '— : —'}</p>}
              {match && <p className={finished || (state.enableCourtView && live) ? 'schedule-done' : 'schedule-waiting'}>{finished ? 'Score validé' : state.enableCourtView && live ? 'En cours' : state.isTournamentStarted ? 'Score attendu' : 'Match prévu'}</p>}
            </article>;
          })}
        </div>
      </div>
      <div className="schedule-desk-details">
      <section className="schedule-card">
        <button type="button" className="font-bold underline" onClick={() => setShowSpeaker(true)}>Assistant speaker</button>
        <p>{session ? `Annonce de la session ${session}` : 'Annonces du tournoi'}</p>
      </section>
      <section className="schedule-card">
        <h2 className="font-bold">Vigilance</h2>
        {missing.length > 0
          ? <p className="schedule-waiting">Session {state.currentSession - 1} · {missing.length} score{missing.length > 1 ? 's' : ''} manquant{missing.length > 1 ? 's' : ''}</p>
          : <p>{previous.length ? 'Tous les scores de la session précédente sont validés.' : 'Aucune session précédente.'}</p>}
      </section>
      <section className="schedule-card">
        <h2 className="font-bold">{state.isTournamentStarted ? 'Prochaine session' : 'Première session'}{session ? ` · ${session}` : ''}</h2>
        {upcoming.length === 0 && <p>Aucune rencontre programmée.</p>}
        <ul className="schedule-next-matches">
          {upcoming.map(match => <li key={match.id} title={[
            pairing(match),
            match.refereeId && `Arbitrage · ${officialName(state, match.refereeId, 'Arbitre')}`,
            match.scorerId && `Marquage · ${officialName(state, match.scorerId, 'Marqueur')}`,
          ].filter(Boolean).join(' — ')}>
            <strong>T{match.court}</strong><span>{pairing(match)}</span>
          </li>)}
        </ul>
      </section>
      </div>
      <div className="schedule-detail-popover" hidden={!showSpeaker} aria-label="Annonces du speaker">
        <button type="button" className="float-right underline" onClick={() => setShowSpeaker(false)}>Fermer</button>
        <SpeakerAnnouncements announcements={announcements.filter((entry): entry is { id: string; text: string } => Boolean(entry))} />
      </div>
    </section>
  );
}

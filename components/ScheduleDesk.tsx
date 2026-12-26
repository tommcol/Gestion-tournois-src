import React, { useMemo, useState, useSyncExternalStore } from 'react';
import { liveScoresChannel } from '../services/liveScoresChannel';
import { Match, TournamentState } from '../types';
import { officialName } from '../utils/officialAssignments';
import SpeakerAnnouncements from './SpeakerAnnouncements';
import { completeMatch } from '../utils/tournamentFlow';

// Un point live sur un terrain ne doit pas redessiner toute la régie.
const CourtCard = React.memo(function CourtCard({ court, match, team1, team2, ready, liveEnabled, started, toggleCourtReady }: {
  court: number; match?: Match; team1: string; team2: string; ready: boolean;
  liveEnabled: boolean; started: boolean; toggleCourtReady: (court: number) => void;
}) {
  const finished = !!match && completeMatch(match);
  const live = useSyncExternalStore(liveScoresChannel.subscribe, () =>
    liveEnabled && match && !finished
      ? liveScoresChannel.getSnapshot().find(score => score.matchId === match.id && score.court === court)
      : undefined);
  const pairing = `${team1} contre ${team2}`;
  return <article className="schedule-card" data-court={court}>
    <div className="flex items-center justify-between gap-1">
      <h3 className="font-bold">Terrain {court}</h3>
      {match && !finished && <button type="button" className="schedule-ready" aria-pressed={ready} aria-label={`Terrain ${court} prêt`} onClick={() => toggleCourtReady(court)}>
        <span aria-hidden="true" />{ready ? 'Prêt' : 'Attente'}
      </button>}
    </div>
    {match ? <p className="schedule-team-names" title={pairing}><span>{team1}</span><span>{team2}</span></p> : <p>Terrain disponible</p>}
    {match && liveEnabled && <p className="schedule-court-score">{finished ? `${match.score1} : ${match.score2}` : live ? `${live.score1} : ${live.score2}` : '— : —'}</p>}
    {match && <p className={finished || live ? 'schedule-done' : 'schedule-waiting'}>{finished ? 'Score validé' : live ? 'Score en direct' : started ? 'Score attendu' : 'Match prévu'}</p>}
  </article>;
});

export default function ScheduleDesk({ state, next, current, previous, readyCourts, toggleCourtReady, maxSession, showSession }: {
  state: TournamentState;
  next: Match[];
  current: Match[];
  previous: Match[];
  readyCourts: number[];
  toggleCourtReady: (court: number) => void;
  maxSession: number;
  showSession: (session: number) => void;
}) {
  const [showSpeaker, setShowSpeaker] = useState(false);
  const teams = useMemo(() => new Map(state.teams.map(team => [team.id, team.name])), [state.teams]);
  const byCourt = useMemo(() => new Map(current.map(match => [match.court, match])), [current]);
  const pairing = (match: Match) => `${teams.get(match.team1Id) ?? 'Équipe à confirmer'} contre ${teams.get(match.team2Id) ?? 'Équipe à confirmer'}`;
  const pending = current.filter(match => !completeMatch(match));
  const readyCount = pending.filter(match => match.court !== null && readyCourts.includes(match.court)).length;
  const activeMatches = pending.length;
  const completed = current.length - activeMatches;
  const upcoming = state.isTournamentStarted ? next : current;
  const missing = previous.filter(match => !completeMatch(match));
  const olderMissing = state.matches.filter(match => match.sessionNumber && match.sessionNumber < state.currentSession - 1 && !completeMatch(match));
  const uncovered = pending.filter(match => match.refereeId === 'Staff' || match.scorerId === 'Staff');
  const session = upcoming[0]?.sessionNumber;
  const announcements = [
    !state.isTournamentStarted && { id: 'welcome', text: `Bienvenue au tournoi ${state.tournamentName} ! Merci aux bénévoles et à nos partenaires.` },
    session && { id: `call-${session}`, text: `Session ${session}. ${upcoming.map(match => `Terrain ${match.court}, ${pairing(match)}.`).join(' ')} Arbitres et marqueurs, merci de rejoindre vos terrains.` },
    state.isPoolStageFinished && { id: 'pools-over', text: 'La phase de poules est terminée. Retrouvez les classements sur les écrans du tournoi.' },
  ];

  return (
    <section className="schedule-desk" data-court-count={state.numberOfCourts} aria-label="Régie du tournoi">
      <div className="schedule-courts">
        <h2 className="font-bold">{maxSession
          ? `Session ${state.currentSession} / ${maxSession} · ${state.isTournamentStarted ? 'en cours' : 'à venir'}`
          : 'Contrôle des terrains'}</h2>
        {current.length > 0 && <p className="schedule-readiness-summary">{readyCount}/{activeMatches} terrains en attente de jeu prêts · {completed}/{current.length} résultats validés</p>}
        <div className="schedule-court-grid">
          {Array.from({ length: state.numberOfCourts }, (_, index) => {
            const court = index + 1;
            const match = byCourt.get(court);
            return <CourtCard key={court} court={court} match={match}
              team1={match ? teams.get(match.team1Id) ?? 'Équipe à confirmer' : ''}
              team2={match ? teams.get(match.team2Id) ?? 'Équipe à confirmer' : ''}
              ready={readyCourts.includes(court)} liveEnabled={state.enableCourtView}
              started={state.isTournamentStarted} toggleCourtReady={toggleCourtReady} />;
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
        {uncovered.length > 0 && <p className="schedule-waiting">Staff à prévoir · {uncovered.map(match => 'T' + match.court).join(', ')}</p>}
        {olderMissing.length > 0 && <button type="button" className="schedule-waiting schedule-session-link" onClick={() => showSession(olderMissing[0].sessionNumber!)}>{olderMissing.length} score(s) en retard dans les sessions antérieures</button>}
        {maxSession > 0 && <button type="button" className="schedule-session-link" onClick={() => showSession(state.currentSession)}>Voir les matchs de la session {state.currentSession}</button>}
        {missing.length > 0
          ? <button type="button" className="schedule-waiting schedule-session-link" onClick={() => showSession(state.currentSession - 1)}>Session {state.currentSession - 1} · {missing.length} score{missing.length > 1 ? 's' : ''} manquant{missing.length > 1 ? 's' : ''}</button>
          : <p>{previous.length ? 'Tous les scores de la session précédente sont validés.' : 'Aucune session précédente.'}</p>}
        {missing.length > 0 && <ul className="schedule-missing-matches">{missing.map(match => <li key={match.id} title={pairing(match)}>T{match.court} · {pairing(match)}</li>)}</ul>}
      </section>
      <section className="schedule-card schedule-upcoming">
        <h2 className="font-bold">
          {session ? <button type="button" className="underline" onClick={() => showSession(session)}>{state.isTournamentStarted ? 'Prochaine session' : 'Première session'} · {session}</button>
            : state.isTournamentStarted ? 'Prochaine session' : 'Première session'}
        </h2>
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

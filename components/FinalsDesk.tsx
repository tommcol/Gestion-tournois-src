import React, { useMemo, useSyncExternalStore } from 'react';
import { TournamentState, FinalMatch } from '../types';
import { completeMatch, currentFinalMatches } from '../utils/tournamentFlow';
import { liveScoresChannel } from '../services/liveScoresChannel';

const FinalsCourt = React.memo(function FinalsCourt({ court, match, ready, enabled, name, category, toggleReady }: {
  court: number; match?: FinalMatch; ready: boolean; enabled: boolean; name: string; category: string; toggleReady: (court: number) => void;
}) {
  const live = useSyncExternalStore(liveScoresChannel.subscribe, () =>
    enabled && match ? liveScoresChannel.getSnapshot().find(s => s.court === court && s.matchId === match.id && s.categoryId === match.categoryId) : undefined);
  return <article className="schedule-card" data-court={court}>
    <div className="flex items-center justify-between gap-1">
      <strong>T{court}</strong>
      {enabled && match && <button className="schedule-ready" aria-label={`Terrain ${court} prêt`} aria-pressed={ready} onClick={() => toggleReady(court)}><span aria-hidden="true" />{ready ? 'Prêt' : 'Attente'}</button>}
    </div>
    {match ? <>
      <p className="truncate" title={name}>{name}</p>
      <p className="truncate" title={category}>{category}</p>
      {enabled && <p className="schedule-court-score">{live ? `${live.score1} : ${live.score2}` : '— : —'}</p>}
      <p className={match.isOvertime ? 'schedule-waiting' : 'schedule-done'}>{match.isOvertime ? 'Prolongation' : 'Match actif'}</p>
    </> : <p>Terrain libre</p>}
  </article>;
});

export default function FinalsDesk({ state, readyCourts, toggleReady }: { state: TournamentState; readyCourts: number[]; toggleReady: (court: number) => void }) {
  const games = useMemo(() => Object.values(state.finalMatches).flat(), [state.finalMatches]);
  const active = games.filter(m => m.isReady && !completeMatch(m));
  const pending = games.filter(m => !completeMatch(m));
  const playable = Object.values(state.finalMatches).flatMap(currentFinalMatches)
    .filter(m => !completeMatch(m) && !m.isReady && m.team1Id && m.team2Id);
  const nextSession = Math.min(...playable.map(m => m.sessionNumber ?? Infinity));
  const upcoming = playable.filter(m => (m.sessionNumber ?? Infinity) === nextSession);
  const names = useMemo(() => new Map(state.teams.map(t => [t.id, t.name])), [state.teams]);
  const categories = useMemo(() => new Map(state.categories.map(c => [c.id, c.name])), [state.categories]);
  const pairing = (m: FinalMatch) => `${names.get(m.team1Id ?? '') ?? 'À confirmer'} / ${names.get(m.team2Id ?? '') ?? 'À confirmer'}`;
  const missingCourts = playable.filter(m => !m.court);
  const overtime = active.filter(m => m.isOvertime);
  const conflicts = (state.courtConflicts ?? []).filter(c => !!c.submission.categoryId);
  return <section className="schedule-desk finals-desk" aria-label="Régie des phases finales" data-court-count={state.numberOfCourts}>
    <div>
      <h2 className="font-bold">Contrôle des terrains — finales</h2>
      <p className="schedule-readiness-summary">{active.length} actifs · {active.filter(m => m.court && readyCourts.includes(m.court)).length} prêts · {games.length - pending.length}/{games.length} résultats validés</p>
      <div className="schedule-court-grid">
        {Array.from({ length: state.numberOfCourts }, (_, i) => {
          const court = i + 1, match = active.find(m => m.court === court);
          return <FinalsCourt key={court} court={court} match={match} ready={readyCourts.includes(court)} enabled={state.enableCourtView}
            name={match ? pairing(match) : ''} category={match ? categories.get(match.categoryId) ?? '' : ''} toggleReady={toggleReady} />;
        })}
      </div>
    </div>
    <div className="schedule-desk-details">
      <section className="schedule-card"><h3 className="font-bold">Vigilance</h3>
        {!missingCourts.length && !overtime.length && !conflicts.length && <p>Aucune alerte sur les finales en cours.</p>}
        {missingCourts.map(m => <p key={m.id} className="schedule-waiting">Terrain à attribuer : {pairing(m)}</p>)}
        {overtime.map(m => <p key={m.id} className="schedule-waiting">Prolongation T{m.court} : {pairing(m)}</p>)}
        {conflicts.length > 0 && <p className="schedule-waiting">{conflicts.length} conflit(s) de scores à traiter dans les notifications.</p>}
      </section>
      <section className="schedule-card"><h3 className="font-bold">{Number.isFinite(nextSession) ? `Matchs disponibles · session ${nextSession}` : 'Matchs disponibles'}</h3>
        {!upcoming.length && <p>{pending.length ? 'En attente des résultats ou des équipes.' : 'Aucune rencontre restante.'}</p>}
        <ul className="schedule-next-matches">{upcoming.map(m => <li key={m.id} title={pairing(m)}><strong>{m.court ? `T${m.court}` : '—'}</strong><span>{pairing(m)}</span></li>)}</ul>
      </section>
    </div>
  </section>;
}

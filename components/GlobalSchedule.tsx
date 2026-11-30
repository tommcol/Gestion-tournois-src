import { officialName, OfficialRole } from '../utils/officialAssignments';
import { subscribeCourtReadiness } from '../utils/socketSubscriptions';
import ScheduleMatchRow, { QuickScore } from './ScheduleMatchRow';

import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { useOfficialClock, useTournament } from '../context/TournamentContext';
import { completeMatch, remainingSeconds, sessionCanCollapse } from '../utils/tournamentFlow';
import TVMomentSettings from './TVMomentSettings';
import TournamentSummary from './TournamentSummary';
import ScheduleDesk from './ScheduleDesk';
import ScoreDialog from './ScoreDialog';
import { Match, FinalMatch, Category, Player, Team } from '../types';
import { getAdminTeamName } from '../utils/helpers';
import { downloadTournamentBackup } from '../utils/tournamentBackup';

const EMPTY_QUICK_SCORE: QuickScore = { s1: 0, s2: 0 };

const GlobalSchedule: React.FC = () => {
  const { state, dispatch, socket } = useTournament();
  const { categories, teams, matches, pools, currentSession: currentSessionState, isPoolStageFinished, isTournamentStarted, numberOfCourts } = state;
  const clock = useOfficialClock();
  const [showDesk, setShowDesk] = useState(true);
  const [expandedSessions, setExpandedSessions] = useState<Record<string, boolean>>({});
  const [editingMatch, setEditingMatch] = useState<Match | null>(null);
  const [readyCourts, setReadyCourts] = useState<number[]>([]);
  const [showTVControls, setShowTVControls] = useState(false);
  const [showAllReadyPopup, setShowAllReadyPopup] = useState(false);

  useEffect(() => {
      if (readyCourts.length > 0 && readyCourts.length >= state.numberOfCourts) {
          setShowAllReadyPopup(true);
          // Disparaît automatiquement après 8 secondes
          const timeout = setTimeout(() => setShowAllReadyPopup(false), 8000);
          return () => clearTimeout(timeout);
      }
  }, [readyCourts.length, state.numberOfCourts]);

  useEffect(() => {
      if (!socket) return;
      return subscribeCourtReadiness(socket, setReadyCourts);
  }, [socket]);

  // A) State for quick scores
  const [quickScores, setQuickScores] = useState<Record<string, { s1: number, s2: number }>>({});

  const getQuickScore = (matchId: string) => quickScores[matchId] || EMPTY_QUICK_SCORE;

  const handleQuickScore = useCallback((matchId: string, team: 1 | 2, delta: number) => {
    setQuickScores(prev => {
        const current = prev[matchId] || { s1: 0, s2: 0 };
        return {
            ...prev,
            [matchId]: {
                s1: team === 1 ? Math.max(0, current.s1 + delta) : current.s1,
                s2: team === 2 ? Math.max(0, current.s2 + delta) : current.s2,
            }
        };
    });
  }, []);

  const handleQuickValidate = useCallback((match: Match, qs: QuickScore) => {
    dispatch({ type: 'UPDATE_MATCH_SCORE', payload: { matchId: match.id, score1: qs.s1, score2: qs.s2 } });
    setQuickScores(prev => { 
        const next = { ...prev }; 
        delete next[match.id]; 
        return next; 
    });
  }, [dispatch]);

  const currentSession = useMemo(() => {
    // Utiliser la session active du contrôle, pas la plus petite session pending
    return currentSessionState ?? null;
  }, [currentSessionState]);

  const teamsById = useMemo(() => new Map(teams.map(team => [team.id, team])), [teams]);
  const categoriesById = useMemo(() => new Map(categories.map(category => [category.id, category])), [categories]);
  const getTeam = (teamId: string) => teamsById.get(teamId);

  const playerInfoMap = useMemo(() => {
    const map = new Map<string, { player: Player; team: Team; category: Category }>();
    const categoryMap = new Map<string, Category>(categories.map(c => [c.id, c]));
    teams.forEach(team => {
        const category = categoryMap.get(team.categoryId);
        if (category) {
            team.players.forEach(player => {
                map.set(player.id, { player, team, category });
            });
        }
    });
    return map;
  }, [teams, categories]);

  const renderOfficial = useCallback((id: string | null, role: OfficialRole = 'Arbitre') => {
    if (!id) return '—';
    const name = officialName(state, id, role);
    return <span className={id === 'Staff' ? 'font-semibold text-red-600 dark:text-red-400' : ''}>{name}</span>;
  }, [state.teams, state.officials]);
  
  const getCategoryForTeam = (teamId: string): Category | undefined => {
    const team = getTeam(teamId);
    if (!team) return undefined;
    return categoriesById.get(team.categoryId);
  };

  const matchesBySession = useMemo(() => {
    const allMatches = matches.filter(m => m.round === 'Pool' || m.round === 'Swiss');

    const grouped: Record<string, Match[]> = {};
    for (const match of allMatches) {
        const sessionKey = match.sessionNumber?.toString() || 'unscheduled';
        if (!grouped[sessionKey]) {
            grouped[sessionKey] = [];
        }
        grouped[sessionKey].push(match);
    }

    Object.values(grouped).forEach(sessionMatches => {
        sessionMatches.sort((a, b) => (a.court || 99) - (b.court || 99));
    });

    return Object.entries(grouped).sort((a, b) => {
        const keyA = a[0];
        const keyB = b[0];
        if (keyA === 'unscheduled') return 1;
        if (keyB === 'unscheduled') return -1;
        return Number(keyA) - Number(keyB);
    });
  }, [matches]);

  const hasBeenScheduled = useMemo(() => {
      return matches.some(m => m.sessionNumber);
  }, [matches]);

  const team1 = editingMatch?.team1Id ? getTeam(editingMatch.team1Id) : null;
  const team2 = editingMatch?.team2Id ? getTeam(editingMatch.team2Id) : null;
  
  const handleNextSession = () => {
      dispatch({ type: 'NEXT_SESSION' });
  };
  
  const handleResetSessions = () => {
      if(window.confirm("Êtes-vous sûr de vouloir réinitialiser complètement le calendrier ? Tous les matchs seront déprogrammés et les scores effacés.")) {
          dispatch({ type: 'RESET_SESSIONS' });
      }
  };

  const handleStartTournament = () => {
      try {
          downloadTournamentBackup(state);
      } catch (error) {
          console.error('Impossible de télécharger la sauvegarde du tournoi :', error);
          window.alert('La sauvegarde automatique n’a pas pu être téléchargée. Le tournoi va quand même démarrer.');
      }
      dispatch({ type: 'START_TOURNAMENT', payload: { startedAt: Date.now() } });
  };

  const maxSession = useMemo(() => {
      return Math.max(0, ...matches.map(m => m.sessionNumber || 0));
  }, [matches]);

  const finishedCount = useMemo(() => matches.filter(completeMatch).length, [matches]);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
      if (!isTournamentStarted) return;
      const timer = window.setInterval(() => setNow(Date.now()), 1000);
      return () => window.clearInterval(timer);
  }, [isTournamentStarted]);
  const relevantClock = clock?.session === currentSessionState && !clock.finals ? clock : null;
  const activeRemaining = relevantClock?.endsAt
      ? remainingSeconds(relevantClock.endsAt, now) + (relevantClock.type === 'prestart_begin' ? state.timerDuration : 0)
      : relevantClock?.type === 'timer_end' ? 0 : relevantClock?.payload?.timeLeft ?? state.timerDuration;
  const laterSessions = Math.max(0, maxSession - currentSessionState);
  const nextPause = relevantClock?.breakEndsAt ? remainingSeconds(relevantClock.breakEndsAt, now) : state.breakDuration;
  const remaining = activeRemaining + laterSessions * state.timerDuration
      + Math.max(0, laterSessions - 1) * state.breakDuration + (laterSessions > 0 ? nextPause : 0);
  const estimate = isTournamentStarted && !isPoolStageFinished && maxSession > 0 ? now + remaining * 1000 : null;
  const formatTime = (time: number) => new Date(time).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  const drift = estimate && state.plannedPoolEndAt ? Math.round((estimate - state.plannedPoolEndAt) / 60000) : null;
  const currentMatches = matchesBySession.find(([id]) => id === String(currentSessionState))?.[1] ?? [];
  const nextMatches = matchesBySession.find(([id]) => id === String(currentSessionState + 1))?.[1] ?? [];

  const handleFinishPoolStage = () => {
      if (window.confirm("Voulez-vous clôturer la phase de poules ? Le chronomètre sera mis à jour pour les finales, mais l'affichage TV restera sur les classements de poules.")) {
          dispatch({ type: 'FINISH_POOL_STAGE' });
      }
  };
  
  return (
    <div className="global-schedule">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-3xl font-bold">Calendrier Global des Matchs</h1>
        <div className="flex items-center gap-4">
            <button type="button" aria-expanded={showDesk} onClick={() => setShowDesk(value => !value)}>{showDesk ? 'Replier la console' : 'Afficher la console'}</button>
            <button
                onClick={() => setShowTVControls(!showTVControls)}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-sm font-bold transition-all ${
                    showTVControls
                        ? 'bg-blue-600 border-blue-500 text-white'
                        : 'bg-gray-100 dark:bg-gray-700 border-gray-300 dark:border-gray-600 text-gray-600 dark:text-gray-300'
                }`}
            >
                📺 Contrôle TV
            </button>
            {isPoolStageFinished && (
                <span className="bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300 px-4 py-2 rounded-full font-bold uppercase tracking-widest text-sm border-2 border-green-300 dark:border-green-700">
                    Phase de poules terminée
                </span>
            )}
        </div>
      </div>

      {showTVControls && (
          <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-xl p-4 mb-4">
              <h3 className="font-bold text-sm text-blue-700 dark:text-blue-300 mb-3">📺 Contenu de l'affichage TV</h3>
              <div className="grid grid-cols-2 canvas-md:grid-cols-3 gap-2">
                  {[
                      { key: 'showNextMatches', label: 'Prochains matchs', icon: '🗓️' },
                      { key: 'showResults', label: 'Résultats', icon: '🏅' },
                      { key: 'showStandings', label: 'Classements', icon: '📊' },
                      { key: 'showSponsors', label: 'Sponsors', icon: '🏢' },
                      { key: 'showLiveScores', label: 'Scores en direct', icon: '🔴', disabled: !state.enableCourtView },
                  ].map(item => (
                      <button
                          key={item.key}
                          disabled={item.disabled}
                          onClick={() => {
                              if (item.disabled) return;
                              const newTvConfig = {
                                  ...state.tvConfig,
                                  [item.key]: !(state.tvConfig?.[item.key as keyof typeof state.tvConfig] ?? true)
                              };
                              dispatch({ type: 'UPDATE_CONFIG', payload: { tvConfig: newTvConfig } });
                          }}
                          className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-sm font-bold transition-all ${
                              item.disabled
                                  ? 'opacity-30 cursor-not-allowed bg-gray-100 dark:bg-gray-700 border-gray-200 dark:border-gray-700 text-gray-400'
                                  : (state.tvConfig?.[item.key as keyof typeof state.tvConfig] ?? true)
                                      ? 'bg-green-100 dark:bg-green-900/30 border-green-400 text-green-700 dark:text-green-300'
                                      : 'bg-gray-100 dark:bg-gray-700 border-gray-300 dark:border-gray-600 text-gray-500'
                          }`}
                      >
                          <span>{item.icon}</span>
                          <span>{item.label}</span>
                          <span className="ml-auto">
                              {(state.tvConfig?.[item.key as keyof typeof state.tvConfig] ?? true) && !item.disabled ? '✅' : '❌'}
                          </span>
                      </button>
                  ))}
              </div>
          </div>
      )}

       {hasBeenScheduled && (
        <div className="sticky top-0 z-20 bg-gray-50 dark:bg-gray-900 pb-4 pt-2 -mx-4 px-4">
          <div className="bg-white dark:bg-gray-800 p-4 rounded-lg shadow-md border-2 border-blue-500/20">
            <h3 className="text-lg font-semibold mb-2">Contrôle des Sessions</h3>
            <div className="flex flex-wrap items-center gap-4 p-3 bg-gray-100 dark:bg-gray-700 rounded-md">
              <div className="flex-grow flex flex-wrap items-center gap-4">
                <div>
                  Session en cours: <span className="font-bold text-xl">{currentSessionState}</span> / {maxSession}
                </div>

                {hasBeenScheduled && numberOfCourts > 0 && (
                  <div className="flex items-center gap-3 px-3 py-1 bg-gray-50 dark:bg-gray-800/50 rounded-lg border border-gray-200 dark:border-gray-600">
                    <span className="text-xs font-bold text-gray-500 uppercase">Terrains :</span>
                    <div className="flex gap-2">
                        {Array.from({ length: numberOfCourts }, (_, i) => i + 1).map(court => {
                          const isReady = readyCourts.includes(court);
                          return (
                            <button
                                key={court}
                                onClick={() => {
                                    if (isReady) {
                                        // Dévalider le terrain
                                        setReadyCourts(prev => prev.filter(c => c !== court));
                                        socket?.emit('court_ready_cancel', { court });
                                    } else {
                                        // Valider le terrain manuellement
                                        setReadyCourts(prev => [...prev, court]);
                                        socket?.emit('court_ready', { court, matchId: null, manual: true });
                                    }
                                }}
                                title={isReady ? `Annuler terrain ${court}` : `Valider terrain ${court} manuellement`}
                                className={`flex items-center gap-1.5 px-2 py-1 rounded-md border transition-all cursor-pointer ${
                                    isReady 
                                        ? 'bg-green-50 border-green-200 dark:bg-green-900/20 dark:border-green-800 text-green-600 dark:text-green-400' 
                                        : 'bg-transparent border-gray-200 dark:border-gray-700 text-gray-400'
                                }`}
                            >
                              <div className={`w-2.5 h-2.5 rounded-full ${isReady ? 'bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.6)]' : 'bg-gray-300 dark:bg-gray-600'}`}></div>
                              <span className="text-[10px] font-black uppercase">T{court}</span>
                            </button>
                          );
                        })}
                    </div>
                  </div>
                )}

                <div className="text-sm">{finishedCount} / {matches.length} scores validés</div>
                {estimate && (
                  <div className="flex items-center gap-2 px-3 py-1 bg-purple-100 dark:bg-purple-900/30 rounded-lg">
                    <span className="text-purple-600 dark:text-purple-400 text-sm">Fin des poules estimée :</span>
                    <span className="font-black text-purple-700 dark:text-purple-300 text-lg">{formatTime(estimate)}</span>
                    {state.plannedPoolEndAt && drift !== null && <span className="text-xs">
                      Prévue à {formatTime(state.plannedPoolEndAt)} · {drift === 0 ? 'Dans les temps' : `${Math.abs(drift)} min ${drift > 0 ? 'de retard' : 'd’avance'}`}
                    </span>}
                  </div>
                )}
              </div>
              <div className="flex gap-2">
                  {!isTournamentStarted && maxSession > 0 && (
                      <button
                          onClick={handleStartTournament}
                          className="bg-blue-600 text-white py-2 px-6 rounded-md hover:bg-blue-700 font-bold shadow-lg transform transition hover:scale-105"
                      >
                          Démarrer le Tournoi
                      </button>
                  )}
                  {isTournamentStarted && !isPoolStageFinished && currentSessionState >= maxSession && maxSession > 0 && (
                      <button
                          onClick={handleFinishPoolStage}
                          className="bg-blue-600 text-white py-2 px-4 rounded-md hover:bg-blue-700 font-bold shadow-lg transform transition hover:scale-105"
                      >
                          Terminer la phase de poules
                      </button>
                  )}
                  {isTournamentStarted && (
                      <div className="flex gap-2">
                          {currentSessionState > 1 && (
                              <button
                                  onClick={() => {
                                      if (window.confirm(`Revenir à la session ${currentSessionState - 1} ? Les scores de la session ${currentSessionState} ne seront pas effacés.`)) {
                                          dispatch({ type: 'PREVIOUS_SESSION' });
                                      }
                                  }}
                                  className="bg-gray-500 text-white py-2 px-4 rounded-md hover:bg-gray-600 font-bold"
                              >
                                  ← Session précédente
                              </button>
                          )}
                          <button
                              onClick={handleNextSession}
                              disabled={currentSessionState >= maxSession}
                              className="bg-green-600 text-white py-2 px-4 rounded-md hover:bg-green-700 disabled:bg-gray-400 disabled:cursor-not-allowed"
                          >
                              Lancer la Session Suivante
                          </button>
                      </div>
                  )}
                  <button
                  onClick={handleResetSessions}
                  className="bg-red-600 text-white py-2 px-4 rounded-md hover:bg-red-700"
                  >
                  Réinitialiser
                  </button>
              </div>
            </div>
          </div>
        </div>
      )}


      <div className="global-schedule-body">
      {showDesk && <ScheduleDesk state={state} current={currentMatches} next={nextMatches} showTV={() => setShowTVControls(value => !value)} />}
      <div className="global-schedule-calendar" tabIndex={0} role="region" aria-label="Calendrier des matchs">
      <TVMomentSettings compact />
      <div className="min-w-0 flex-1 bg-white dark:bg-gray-800 p-4 rounded-lg shadow-md">
        {hasBeenScheduled ? (
            <div className="schedule-table-frame">
            <table className="schedule-table w-full text-left">
                <colgroup>
                    <col className="schedule-col-pool" />
                    <col className="schedule-col-team" />
                    <col className="schedule-col-team" />
                    <col className="schedule-col-score" />
                    <col className="schedule-col-court" />
                    <col className="schedule-col-official" />
                    <col className="schedule-col-official" />
                    <col className="schedule-col-actions" />
                </colgroup>
                <thead className="text-xs text-gray-700 dark:text-gray-400 uppercase bg-gray-50 dark:bg-gray-700">
                <tr>
                    <th scope="col" className="px-4 py-3">Poule</th>
                    <th scope="col" className="px-4 py-3">Équipe 1</th>
                    <th scope="col" className="px-4 py-3">Équipe 2</th>
                    <th scope="col" className="px-4 py-3 text-center">Score</th>
                    <th scope="col" className="px-4 py-3 text-center">Terrain</th>
                    <th scope="col" className="px-4 py-3">Arbitre</th>
                    <th scope="col" className="px-4 py-3">Marqueur</th>
                    <th scope="col" className="px-4 py-3 text-center">Actions</th>
                </tr>
                </thead>
                <tbody>
                {matchesBySession.length > 0 ? (
                    matchesBySession.map(([sessionKey, sessionMatches], sessionIndex) => {
                        const sessionNum = sessionKey === 'unscheduled' ? -1 : Number(sessionKey);
                        const isPast = currentSession !== null && sessionNum !== -1 && sessionNum < currentSession;
                        const isCurrent = currentSession !== null && sessionNum !== -1 && sessionNum === currentSession;
                        const isNext = currentSession !== null && sessionNum !== -1 && sessionNum > currentSession;

                        const complete = sessionCanCollapse(sessionMatches);
                        const expanded = !complete || isCurrent || (expandedSessions[sessionKey] ?? false);
                        return (
                            <React.Fragment key={`session-${sessionKey}`}>
                                {sessionIndex>0&&<tr aria-hidden="true" className="global-session-gap"><td colSpan={8}/></tr>}
                                <tr className={`global-session-heading ${isCurrent ? 'bg-blue-100 dark:bg-blue-900/50' : isPast ? 'bg-gray-50 dark:bg-gray-800' : 'bg-gray-100 dark:bg-gray-700'}`}>
                                <td colSpan={8} className="px-3 py-3">
                                    <button type="button" aria-expanded={expanded} disabled={!complete || isCurrent} onClick={() => setExpandedSessions(prev => ({ ...prev, [sessionKey]: !expanded }))}
                                        className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg font-bold text-sm mb-2 ${
                                            isCurrent
                                                ? 'bg-blue-600 text-white shadow-lg ring-2 ring-blue-400'
                                                : isPast ? 'bg-slate-600 text-white' : 'bg-slate-800 text-white'
                                        }`}
                                    >
                                        <span>{sessionKey === 'unscheduled' ? 'Non Planifié' : `Session ${sessionKey}`}</span>
                                        {isCurrent && (
                                            <span className="animate-pulse text-xs bg-white text-blue-600 px-2 py-0.5 rounded-full font-black">
                                                EN COURS
                                            </span>
                                        )}
                                        {complete && <span className="ml-2 text-xs">Tous les scores validés</span>}
                                        <span className="ml-auto" aria-hidden="true">{expanded ? '▾' : '▸'}</span>
                                    </button>
                                </td>
                                </tr>
                                {expanded && sessionMatches.map(match => {
                                const team1 = match.team1Id ? getTeam(match.team1Id) : null;
                                const team2 = match.team2Id ? getTeam(match.team2Id) : null;
                                const category = match.team1Id ? getCategoryForTeam(match.team1Id) : null;

                                let poolDisplayName = '?';
                                if (category) {
                                    if (category.tournamentType === 'swiss') {
                                        poolDisplayName = 'Général';
                                    } else {
                                        const categoryPools = pools
                                            .filter(p => p.id.startsWith(category.id))
                                            .sort((a, b) => a.id.localeCompare(b.id));
                                        const poolIndex = categoryPools.findIndex(p => p.id === (match as Match).poolId);
                                        if (poolIndex !== -1) {
                                            poolDisplayName = String.fromCharCode(65 + poolIndex);
                                        }
                                    }
                                }

                                return (
                                    <ScheduleMatchRow key={match.id} match={match} team1={team1} team2={team2} category={category} poolDisplayName={poolDisplayName} isPast={isPast} quickScore={getQuickScore(match.id)} renderOfficial={renderOfficial} handleQuickScore={handleQuickScore} handleQuickValidate={handleQuickValidate} setEditingMatch={setEditingMatch} />
                                );
                                })}
                            </React.Fragment>
                        )
                    })
                ) : (
                    <tr>
                        <td colSpan={8} className="text-center text-gray-500 dark:text-gray-400 py-8">
                            Aucun match généré pour le moment.
                        </td>
                    </tr>
                )}
                </tbody>
            </table>
            </div>
        ): (
            <div className="text-center py-16">
                <h3 className="text-xl font-semibold text-gray-700 dark:text-gray-300">Le calendrier est vide.</h3>
                <p className="mt-2 text-gray-500 dark:text-gray-400">Générez les poules et les matchs depuis l'onglet 'Poules' pour peupler le calendrier.</p>
            </div>
        )}
      </div>

      {isPoolStageFinished && <TournamentSummary state={state} />}
      </div>
      </div>

      {editingMatch && team1 && team2 && (
        <ScoreDialog
          match={editingMatch}
          team1Name={team1.name}
          team2Name={team2.name}
          onClose={() => setEditingMatch(null)}
          isFinalMatch={false}
          team1WomenCount={team1.womenCount}
          team2WomenCount={team2.womenCount}
        />
      )}

      {showAllReadyPopup && (
          <div className="fixed inset-0 z-50 flex items-center justify-center pointer-events-none">
              <div className="pointer-events-auto bg-white dark:bg-gray-800 rounded-2xl shadow-2xl border-2 border-green-400 p-8 flex flex-col items-center gap-4 animate-in fade-in slide-in-from-bottom-4 duration-300">
                  <div className="text-5xl">🟢</div>
                  <div className="text-xl font-black text-gray-900 dark:text-white text-center">
                      Tous les terrains sont prêts !
                  </div>
                  <div className="text-sm text-gray-500 dark:text-gray-400 text-center">
                      Vous pouvez lancer le chrono
                  </div>
                  <button
                      onClick={() => setShowAllReadyPopup(false)}
                      className="mt-2 px-6 py-2 bg-green-500 hover:bg-green-600 text-white font-bold rounded-xl transition-colors"
                  >
                      OK
                  </button>
              </div>
          </div>
      )}
    </div>
  );
};

export default GlobalSchedule;



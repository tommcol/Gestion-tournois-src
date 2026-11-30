import React, { useEffect, useMemo, useState } from 'react';
import { useOfficialClock, useTournamentFields } from '../context/TournamentContext';
import { completeMatch, estimateFinalsEnd } from '../utils/tournamentFlow';

export default function FinalsEndEstimate() {
  const { finalMatches, timerDuration, breakDuration } = useTournamentFields('finalMatches', 'timerDuration', 'breakDuration');
  const clock = useOfficialClock();
  const matches = useMemo(() => Object.values(finalMatches).flat(), [finalMatches]);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, []);
  if (!matches.length || matches.every(completeMatch)) return null;
  const estimate = estimateFinalsEnd(matches, clock, timerDuration, breakDuration, now);
  return <p className="mb-2 text-sm" aria-label="Estimation de fin du tournoi">
    {estimate ? `Fin estimée · ${new Date(estimate).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}` : 'Fin estimée indisponible pour le moment'}
  </p>;
}

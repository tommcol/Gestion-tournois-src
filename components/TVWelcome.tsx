import React from 'react';
import { TournamentState } from '../types';

export default function TVWelcome({state}: {state:TournamentState}) {
  const title = state.tournamentName?.trim() || 'Tournoi de basket';
  const stats = [[state.teams.length,'équipe'],[state.categories.length,'catégorie'],[state.numberOfCourts,'terrain']] as const;
  return <section className="arena-welcome">
    <svg aria-hidden="true" viewBox="0 0 1920 972">
      <defs>
        <radialGradient id="leather" cx=".28" cy=".2" r=".84">
          <stop stopColor="#ffde79"/><stop offset=".44" stopColor="#ff942b"/><stop offset=".83" stopColor="#f65a21"/><stop offset="1" stopColor="#ad3019"/>
        </radialGradient>
        <pattern id="grain" width="9" height="9" patternUnits="userSpaceOnUse"><circle cx="4" cy="4" r="2" fill="#652815" opacity=".22"/></pattern>
      </defs>
      <path d="M1360 0h560v972H895Z" fill="var(--ui-accent)" opacity=".32"/>
      <path d="M1690 0h230v972h-710Z" fill="var(--ui-accent)" opacity=".6"/>
      <g transform="translate(1520 476)" fill="none">
        <g stroke="currentColor" opacity=".33" strokeWidth="3">
          <circle r="370"/><circle r="395" strokeDasharray="3 15" strokeWidth="15"/><circle r="461"/>
        </g>
        <g className="arena-ball" stroke="#291d29" strokeWidth="15">
          <circle r="308" fill="url(#leather)"/><circle r="307" fill="url(#grain)" stroke="none"/>
          <path d="M-308 0Q0 -65 308 0M0 -308Q-107 0 0 308M-236 -198C-52 -154 -66 133 -236 198M236 -198C35 -154 54 133 236 198"/>
        </g>
      </g>
    </svg>
    <div className="arena-copy">
      <strong>Bienvenue au tournoi</strong>
      <h1 style={{fontSize:title.length > 50 ? 68 : title.length > 28 ? 94 : 124}}>{title}</h1>
      <div>{stats.map(([value,label]) => <span key={label}><b>{value}</b>{label}{value > 1 ? 's' : ''}</span>)}</div>
      <p>Bon tournoi à toutes et à tous !</p>
    </div>
  </section>;
}

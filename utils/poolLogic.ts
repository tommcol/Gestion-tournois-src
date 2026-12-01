
import { Team, Pool, Match } from '../types';
import { generateId } from './id';
import { shuffleArray } from './helpers';

export function balancedPoolSizes(teamCount: number, maximum: number): number[] {
  if (teamCount < 1 || !Number.isInteger(maximum) || maximum < 2) return [];
  const count = Math.ceil(teamCount / maximum);
  const base = Math.floor(teamCount / count);
  const extra = teamCount % count;
  return Array.from({ length: count }, (_, index) => base + Number(index < extra));
}

export const generatePools = (teams: Team[], teamsPerPool: number, categoryId: string): { pools: Pool[], updatedTeams: Team[] } => {
  const shuffledTeams = shuffleArray(teams);
  const sizes = balancedPoolSizes(shuffledTeams.length, teamsPerPool);
  const pools: Pool[] = [];
  const updatedTeams: Team[] = [];

  let offset = 0;
  for (const [i, size] of sizes.entries()) {
    const poolId = `${categoryId}-pool-${i + 1}`;
    const poolTeams = shuffledTeams.slice(offset, offset + size);
    offset += size;
    pools.push({ id: poolId, teams: poolTeams.map(t => t.id) });
    poolTeams.forEach(team => {
        updatedTeams.push({...team, poolId});
    });
  }

  return { pools, updatedTeams };
};

export const generateMatchesForPools = (pools: Pool[], allTeams: Team[]): Match[] => {
  let matches: Match[] = [];
  pools.forEach(pool => {
    const teamIds = pool.teams;
    for (let i = 0; i < teamIds.length; i++) {
      for (let j = i + 1; j < teamIds.length; j++) {
        matches.push({
          id: generateId(),
          team1Id: teamIds[i],
          team2Id: teamIds[j],
          score1: null,
          score2: null,
          court: null,
          status: 'pending',
          poolId: pool.id,
          round: 'Pool',
          refereeId: null,
          scorerId: null,
        });
      }
    }
  });
  return matches;
};

export function swissMatchError(teamCount: number, matchCount: number): string | undefined {
  if (!Number.isInteger(matchCount) || matchCount < 1 || matchCount >= teamCount) {
    return `Avec ${teamCount} équipes, chaque équipe peut rencontrer au plus ${Math.max(0, teamCount - 1)} adversaires différents.`;
  }
  if ((teamCount * matchCount) % 2 !== 0) {
    return `${teamCount} équipes à ${matchCount} matchs représentent ${teamCount * matchCount} participations. Chaque match nécessite deux équipes.`;
  }
}

export const generateSwissMatches = (teams: Team[], matchCount: number, poolId: string): Match[] => {
  if (swissMatchError(teams.length, matchCount)) return [];
  const teamIds = teams.map(team => team.id);
  if (new Set(teamIds).size !== teamIds.length) return [];
  const matches: Match[] = [];

  const addMatch = (team1Id: string, team2Id: string) => {
    matches.push({
      id: generateId(), team1Id, team2Id, poolId,
      score1: null, score2: null, court: null, status: 'pending',
      round: 'Swiss', refereeId: null, scorerId: null,
    });
  };

  // Chaque distance ajoute deux adversaires distincts par équipe.
  for (let distance = 1; distance <= Math.floor(matchCount / 2); distance++) {
    for (const [index, id] of teamIds.entries()) {
      addMatch(id, teamIds[(index + distance) % teamIds.length]);
    }
  }
  // Un nombre impair de matchs implique un nombre pair d'équipes.
  if (matchCount % 2 !== 0) {
    const half = teamIds.length / 2;
    for (let index = 0; index < half; index++) {
      addMatch(teamIds[index], teamIds[index + half]);
    }
  }

  return matches;
};

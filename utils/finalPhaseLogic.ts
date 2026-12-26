
import { Team, Pool, FinalMatch, Category, Standing } from '../types';
import { generateId } from './id';

/** Un tableau vierge reste possible en mode manuel ; un tableau à jouer doit être complet. */
export class FinalBracketError extends Error {}

export function finalOpeningIssue(matches: FinalMatch[], totalTeams: number): string | null {
    if (![4, 8, 16, 32].includes(totalTeams) || matches.length !== totalTeams / 2) {
        return 'Taille du tableau final invalide.';
    }
    const ids = matches.flatMap(m => [m.team1Id, m.team2Id]);
    if (ids.some(id => typeof id !== 'string' || !id)) {
        return 'Tous les matchs du premier tour doivent avoir deux équipes. Complétez le tableau ou choisissez une taille inférieure.';
    }
    if (new Set(ids).size !== totalTeams) return 'Une équipe ne peut apparaître qu’une seule fois au premier tour.';
    return null;
}


// Les places issues des tours précédents peuvent rester vides ; pas celles du premier tour.
export function finalPhaseLaunchIssue(byCategory: Record<string, FinalMatch[]>): string | null {
    const groups = Object.values(byCategory).filter(matches => matches.length > 0);
    if (!groups.length) return 'Générez au moins un tableau final complet.';
    for (const matches of groups) {
        const opening = matches.filter(m => !m.sourceMatch1 && !m.sourceMatch2);
        if (!opening.length || opening.some(m => !m.team1Id || !m.team2Id || m.team1Id === m.team2Id)) {
            return 'Le premier tour d’un tableau final est incomplet. Terminez les appariements avant de lancer les finales.';
        }
    }
    return null;
}

export const createEmptyPairings = (totalTeams: number, categoryId: string): FinalMatch[] => {
    const matches: FinalMatch[] = [];
    const rounds: { [key: number]: 'semiFinal' | 'quarterFinal' | 'roundOf16' | 'roundOf32' } = { 4: 'semiFinal', 8: 'quarterFinal', 16: 'roundOf16', 32: 'roundOf32' };
    const roundName = rounds[totalTeams as keyof typeof rounds];
    if (!roundName) return [];
    
    const numMatches = totalTeams / 2;
    for (let i = 0; i < numMatches; i++) {
        matches.push({
            id: generateId(),
            categoryId,
            round: roundName,
            matchNumber: i + 1,
            team1Id: null,
            team2Id: null,
            score1: null,
            score2: null,
            status: 'pending',
        });
    }
    return matches;
};

export const getNextRound = (current: FinalMatch['round']): FinalMatch['round'] | null => {
    const roundProgression: Partial<Record<FinalMatch['round'], FinalMatch['round']>> = {
        'roundOf32': 'roundOf16',
        'roundOf16': 'quarterFinal',
        'quarterFinal': 'semiFinal',
        'semiFinal': 'final',
    };
    return roundProgression[current] || null;
};

export const generateBracket = (initialRoundMatches: FinalMatch[], categoryId: string): FinalMatch[] => {
    let allMatches = [...initialRoundMatches];
    let currentRound = initialRoundMatches;

    while(currentRound.length > 1) {
        const nextRoundName = getNextRound(currentRound[0].round);
        if(!nextRoundName) break;

        const nextRoundMatches: FinalMatch[] = [];
        for (let i = 0; i < currentRound.length; i += 2) {
            const match1 = currentRound[i];
            const match2 = currentRound[i+1];
            nextRoundMatches.push({
                id: generateId(),
                categoryId,
                round: nextRoundName,
                matchNumber: (i/2) + 1,
                team1Id: null,
                team2Id: null,
                score1: null,
                score2: null,
                status: 'pending',
                sourceMatch1: match1.id,
                sourceMatch2: match2.id,
            });
        }
        allMatches.push(...nextRoundMatches);
        currentRound = nextRoundMatches;
    }
    
    const semiFinals = allMatches
        .filter(match => match.round === 'semiFinal')
        .sort((a, b) => a.matchNumber - b.matchNumber);

    if (semiFinals.length === 2 && !allMatches.some(match => match.round === 'thirdPlace')) {
      // The third-place match is played by the two semi-final losers.
      const [semi1, semi2] = semiFinals;
      allMatches.push({
        id: generateId(),
        categoryId,
        round: 'thirdPlace',
        matchNumber: 1,
        team1Id: null,
        team2Id: null,
        score1: null,
        score2: null,
        status: 'pending',
        sourceMatch1: semi1.id,
        sourceMatch2: semi2.id,
      });
    }

    return allMatches;
};

export const generateAutoPairings = (
    qualifiedTeams: Team[],
    totalTeams: number,
    allPools: Pool[],
    allStandingsMap: { [poolId: string]: Standing[] },
    categoryId: string
): FinalMatch[] => {
    const allStandings: Standing[] = [];
    const relevantPoolIds = new Set(qualifiedTeams.map(t => t.poolId));
    const relevantPools = allPools.filter(p => relevantPoolIds.has(p.id));

    relevantPools.forEach(pool => {
        const standings = allStandingsMap[pool.id] || [];
        allStandings.push(...standings);
    });

    const qualifiedTeamIds = new Set(qualifiedTeams.map(t => t.id));
    const qualifiedStandings = allStandings.filter(s => qualifiedTeamIds.has(s.teamId));

    const teamRankMap = new Map<string, number>();
    relevantPools.forEach(pool => {
        const standings = allStandingsMap[pool.id] || [];
        standings.forEach((s, index) => {
            teamRankMap.set(s.teamId, index);
        });
    });

    qualifiedStandings.sort((a, b) => {
        const rankA = teamRankMap.get(a.teamId) ?? 99;
        const rankB = teamRankMap.get(b.teamId) ?? 99;
        if (rankA !== rankB) return rankA - rankB; 
        if (a.points !== b.points) return b.points - a.points; 
        if (a.pointsDifference !== b.pointsDifference) return b.pointsDifference - a.pointsDifference;
        if (a.pointsFor !== b.pointsFor) return b.pointsFor - a.pointsFor;
        if (a.pointsAgainst !== b.pointsAgainst) return a.pointsAgainst - b.pointsAgainst;
        return 0; 
    });
    
    const rankedTeams: (Team | null)[] = qualifiedStandings.map(standing => 
        qualifiedTeams.find(team => team.id === standing.teamId) || null
    ).filter(Boolean); 
    
    if (![4, 8, 16, 32].includes(totalTeams)) throw new FinalBracketError('Taille du tableau final invalide.');
    if (qualifiedTeamIds.size !== totalTeams || qualifiedTeams.length !== totalTeams || rankedTeams.length !== totalTeams) {
        throw new FinalBracketError(`Impossible de générer un tableau à ${totalTeams} équipes : ${qualifiedTeamIds.size} qualifiées distinctes, ${rankedTeams.length} classées. Choisissez une taille adaptée ou vérifiez les classements.`);
    }

    const pairings: FinalMatch[] = [];
    const rounds: { [key: number]: 'semiFinal' | 'quarterFinal' | 'roundOf16' | 'roundOf32' } = { 4: 'semiFinal', 8: 'quarterFinal', 16: 'roundOf16', 32: 'roundOf32' };
    const roundName = rounds[totalTeams as keyof typeof rounds];
    if (!roundName) return [];

    let seedOrder = [1, 2];
    while (seedOrder.length < totalTeams) {
        const nextRound = [];
        const currentSize = seedOrder.length;
        const sum = currentSize * 2 + 1;
        for (let i = 0; i < currentSize; i++) {
            nextRound.push(seedOrder[i]);
            nextRound.push(sum - seedOrder[i]);
        }
        seedOrder = nextRound;
    }

    const numMatches = totalTeams / 2;

    for (let i = 0; i < numMatches; i++) {
        const seed1 = seedOrder[i * 2];
        const seed2 = seedOrder[i * 2 + 1];
        const team1 = rankedTeams[seed1 - 1] || null;
        const team2 = rankedTeams[seed2 - 1] || null;

        pairings.push({
            id: generateId(),
            categoryId,
            round: roundName,
            matchNumber: i + 1,
            team1Id: team1?.id || null,
            team2Id: team2?.id || null,
            score1: null,
            score2: null,
            status: 'pending',
        });
    }

    const issue = finalOpeningIssue(pairings, totalTeams);
    if (issue) throw new FinalBracketError(issue);
    return generateBracket(pairings, categoryId);
};

export const updateWinnerInFinals = (matches: FinalMatch[], updatedMatchId: string): FinalMatch[] => {
    const finishedMatch = matches.find(m => m.id === updatedMatchId);
    if (!finishedMatch || !finishedMatch.winnerId) return matches;
    // Ne jamais modifier les anciens objets : les diffusions partielles doivent
    // pouvoir comparer le tableau d'avant au tableau d'après.
    return matches.map(match => {
        if (match.sourceMatch1 !== finishedMatch.id && match.sourceMatch2 !== finishedMatch.id) return match;
        const participant = match.round === 'thirdPlace'
            ? (finishedMatch.team1Id === finishedMatch.winnerId ? finishedMatch.team2Id : finishedMatch.team1Id)
            : finishedMatch.winnerId!;
        const team1Id = match.sourceMatch1 === finishedMatch.id ? participant : match.team1Id;
        const team2Id = match.sourceMatch2 === finishedMatch.id ? participant : match.team2Id;
        return team1Id === match.team1Id && team2Id === match.team2Id ? match : { ...match, team1Id, team2Id };
    });
};


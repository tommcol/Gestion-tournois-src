import { reassignOfficials } from './officialAssignments';

import { Team, Match, Category, FinalMatch, Official, TournamentState } from '../types';

type Weights = readonly [number, number, number];

// Le moteur historique reste le premier candidat et le point de comparaison.
const buildSchedule = (
    matchesToSchedule: Match[], 
    allTeams: Team[], 
    numberOfCourts: number, 
    categories: Category[],
    weights: Weights,
    officials: Official[],
): Match[] => {
    const finishedMatchData = new Map<string, { score1: number | null; score2: number | null; refereeId: string | null; scorerId: string | null }>();
    matchesToSchedule.forEach(m => {
        if (m.status === 'finished') {
            finishedMatchData.set(m.id, { score1: m.score1, score2: m.score2, refereeId: m.refereeId, scorerId: m.scorerId });
        }
    });

    let unscheduledMatches: Match[] = matchesToSchedule.map(m => ({ 
        ...m, 
        status: 'pending', 
        court: null, 
        sessionNumber: undefined, 
        refereeId: null,
        scorerId: null,
    }));

    if (unscheduledMatches.length === 0) return [];

    const teamToCategoryMap = new Map<string, Category>();
    allTeams.forEach(t => {
        const category = categories.find(c => c.id === t.categoryId);
        if (category) teamToCategoryMap.set(t.id, category);
    });

    const totalMatches = matchesToSchedule.length;
    const estimatedSessions = Math.ceil(totalMatches / numberOfCourts) * 1.15;

    const totalMatchesToPlay = new Map<string, number>();
    const matchesPlayed = new Map<string, number>();
    const lastSessionPlayed = new Map<string, number>();

    allTeams.forEach(t => {
        matchesPlayed.set(t.id, 0);
        lastSessionPlayed.set(t.id, -100); 
    });

    matchesToSchedule.forEach(m => {
        totalMatchesToPlay.set(m.team1Id, (totalMatchesToPlay.get(m.team1Id) || 0) + 1);
        totalMatchesToPlay.set(m.team2Id, (totalMatchesToPlay.get(m.team2Id) || 0) + 1);

        if (!matchesPlayed.has(m.team1Id)) {
            matchesPlayed.set(m.team1Id, 0);
            lastSessionPlayed.set(m.team1Id, -100);
        }
        if (!matchesPlayed.has(m.team2Id)) {
            matchesPlayed.set(m.team2Id, 0);
            lastSessionPlayed.set(m.team2Id, -100);
        }
    });

    const idealIntervals = new Map<string, number>();
    totalMatchesToPlay.forEach((matches, teamId) => {
        if (matches > 0) {
            idealIntervals.set(teamId, estimatedSessions / matches);
        } else {
            idealIntervals.set(teamId, Infinity);
        }
    });

    const scheduledMatches: Match[] = [];
    let sessionNumber = 1;

    while (unscheduledMatches.length > 0) {
        let matchesScheduledThisSessionCount = 0;
        const teamsInSession = new Set<string>();

        const activeCategories = new Set<string>();
        unscheduledMatches.forEach(m => {
            const cat = teamToCategoryMap.get(m.team1Id);
            if (cat) activeCategories.add(cat.id);
        });

        const courtReservations = new Map<number, Set<string>>(); 
        categories.forEach(cat => {
            if (activeCategories.has(cat.id)) {
                cat.reservedCourtIds.forEach(courtId => {
                    if (!courtReservations.has(courtId)) courtReservations.set(courtId, new Set());
                    courtReservations.get(courtId)!.add(cat.id);
                });
            }
        });

        for (let courtId = 1; courtId <= numberOfCourts; courtId++) {
            const reservingCategoryIds = courtReservations.get(courtId);
            
            const eligibleMatches = unscheduledMatches.filter(m => {
                if (teamsInSession.has(m.team1Id) || teamsInSession.has(m.team2Id)) return false;
                const catId = teamToCategoryMap.get(m.team1Id)?.id;
                if (!catId) return false;

                if (reservingCategoryIds && reservingCategoryIds.size > 0) {
                    if (!reservingCategoryIds.has(catId)) return false;
                } else {
                    const matchCategory = categories.find(c => c.id === catId);
                    if (matchCategory && matchCategory.reservedCourtIds.length > 0 && activeCategories.has(catId)) {
                        return false;
                    }
                }
                return true;
            });

            if (eligibleMatches.length > 0) {
                let bestMatch: Match | null = null;
                let bestScore = -Infinity;

                for (const match of eligibleMatches) {
                    const t1 = match.team1Id;
                    const t2 = match.team2Id;

                    const lastPlayed1 = lastSessionPlayed.get(t1) || -100;
                    const lastPlayed2 = lastSessionPlayed.get(t2) || -100;
                    const interval1 = idealIntervals.get(t1) || Infinity;
                    const interval2 = idealIntervals.get(t2) || Infinity;

                    const retard1 = (lastPlayed1 < 0) ? 1 : ((sessionNumber - lastPlayed1) / interval1);
                    const retard2 = (lastPlayed2 < 0) ? 1 : ((sessionNumber - lastPlayed2) / interval2);

                    const quotaExpected1 = Math.round(((totalMatchesToPlay.get(t1) || 0) * sessionNumber) / estimatedSessions);
                    const quotaExpected2 = Math.round(((totalMatchesToPlay.get(t2) || 0) * sessionNumber) / estimatedSessions);

                    const ecartQuota1 = (matchesPlayed.get(t1) || 0) - quotaExpected1;
                    const ecartQuota2 = (matchesPlayed.get(t2) || 0) - quotaExpected2;

                    const reposInsuffisant = (lastPlayed1 === sessionNumber - 1) || (lastPlayed2 === sessionNumber - 1);

                    const score = (retard1 + retard2) * weights[0] 
                                - (ecartQuota1 + ecartQuota2) * weights[1] 
                                - (reposInsuffisant ? weights[2] : 0);

                    if (score > bestScore) {
                        bestScore = score;
                        bestMatch = match;
                    }
                }

                if (bestMatch) {
                    scheduledMatches.push({ ...bestMatch, court: courtId, sessionNumber });
                    teamsInSession.add(bestMatch.team1Id);
                    teamsInSession.add(bestMatch.team2Id);
                    
                    matchesPlayed.set(bestMatch.team1Id, (matchesPlayed.get(bestMatch.team1Id) || 0) + 1);
                    matchesPlayed.set(bestMatch.team2Id, (matchesPlayed.get(bestMatch.team2Id) || 0) + 1);
                    
                    lastSessionPlayed.set(bestMatch.team1Id, sessionNumber);
                    lastSessionPlayed.set(bestMatch.team2Id, sessionNumber);

                    unscheduledMatches = unscheduledMatches.filter(m => m.id !== bestMatch!.id);
                    matchesScheduledThisSessionCount++;
                }
            }
        }

        if (matchesScheduledThisSessionCount === 0) {
            if (teamsInSession.size === 0) {
                unscheduledMatches.forEach(m => scheduledMatches.push({ ...m, court: null, sessionNumber: undefined }));
                unscheduledMatches = [];
            }
        }
        sessionNumber++;
    }

    scheduledMatches.forEach(m => {
        if (finishedMatchData.has(m.id)) {
            m.status = 'finished';
            const originalData = finishedMatchData.get(m.id)!;
            m.score1 = originalData.score1;
            m.score2 = originalData.score2;
            m.refereeId = originalData.refereeId;
            m.scorerId = originalData.scorerId;
        }
    });

    return reassignOfficials({ matches: scheduledMatches, teams: allTeams, categories, officials, finalMatches: {}, currentSession: 1, isTournamentStarted: false } as TournamentState).matches;
};


/** Tous les indicateurs sont à minimiser. Un service d'arbitrage n'est pas du repos. */
export function scheduleQuality(matches: Match[], teams: Team[], categories: Category[]) {
    const categoryById = new Map(categories.map(c => [c.id, c]));
    const teamById = new Map(teams.map(t => [t.id, t]));
    const playerTeam = new Map(teams.flatMap(t => t.players.map(p => [p.id, t.id] as const)));
    const games = new Map<string, number[]>();
    const duties = new Map<string, Set<number>>();
    let unscheduled = 0, sessions = 0, vacant = 0, vacanciesRef = 0;
    for (const m of matches) {
        if (!m.sessionNumber || !m.court) { unscheduled++; continue; }
        sessions = Math.max(sessions, m.sessionNumber);
        const cat = categoryById.get(teamById.get(m.team1Id)?.categoryId || '');
        if (cat?.isRefereeMandatory && (!m.refereeId || m.refereeId === 'Staff')) { vacant++; vacanciesRef++; }
        if (cat?.isScorerMandatory && (!m.scorerId || m.scorerId === 'Staff')) vacant++;
        for (const id of [m.team1Id, m.team2Id]) {
            if (!games.has(id)) games.set(id, []);
            games.get(id)!.push(m.sessionNumber);
        }
        for (const id of [m.refereeId, m.scorerId]) {
            const team = id && playerTeam.get(id);
            if (!team) continue;
            if (!duties.has(team)) duties.set(team, new Set());
            duties.get(team)!.add(m.sessionNumber);
        }
    }
    let longestWait = 0, consecutive = 0, noRest = 0, uneven = 0, totalWait = 0, intervals = 0;
    for (const [id, times] of games) {
        times.sort((a,b) => a-b);
        const gaps = times.slice(1).map((time,i) => time-times[i]-1);
        const mean = gaps.reduce((sum,gap) => sum+gap,0)/Math.max(1,gaps.length);
        for (let i=0; i<gaps.length; i++) {
            const gap = gaps[i];
            longestWait = Math.max(longestWait,gap);
            totalWait += gap;
            intervals++;
            if (!gap) consecutive++;
            uneven += (gap-mean)**2;
            let rest = gap;
            for (const duty of duties.get(id) || []) if (duty>times[i] && duty<times[i+1]) rest--;
            if (rest <= 0) noRest++;
        }
    }
    return { unscheduled, sessions, vacant, vacanciesRef, longestWait, averageWait: totalWait / Math.max(1, intervals), consecutive, noRest, uneven };
}

export const generateLegacySchedule = (matches: Match[], teams: Team[], courts: number, categories: Category[], officials: Official[] = []) =>
    buildSchedule(matches, teams, courts, categories, [100,80,200], officials);

/** Variantes bornées et déterministes. Ne jamais sacrifier un indicateur pour un autre. */
export const generateSchedule = (matches: Match[], teams: Team[], courts: number, categories: Category[], officials: Official[] = []): Match[] => {
    let best = generateLegacySchedule(matches, teams, courts, categories, officials);
    if (!matches.length || matches.some(m => m.status === 'finished') || !Number.isInteger(courts) || courts < 1) return best;
    let quality = scheduleQuality(best, teams, categories);
    const variants: Weights[] = matches.length > 250 ? [[140,80,300]] : [[140,80,300],[100,120,350],[180,60,150]];
    for (const weights of variants) {
        const candidate = buildSchedule(matches, teams, courts, categories, weights, officials);
        const next = scheduleQuality(candidate, teams, categories);
        const keys = Object.keys(quality) as (keyof typeof quality)[];
        if (keys.every(k => next[k] <= quality[k]) && keys.some(k => next[k] < quality[k])) {
            best = candidate;
            quality = next;
        }
    }
    return best;
};

export const scheduleFinalMatches = (
    finalMatchesByCategory: { [categoryId: string]: FinalMatch[] },
    numberOfCourts: number,
    categories: Category[]
): { [categoryId: string]: FinalMatch[] } => {
    const roundOrder: FinalMatch['round'][] = ['roundOf32', 'roundOf16', 'quarterFinal', 'semiFinal', 'thirdPlace', 'final'];
    
    let allFinalMatches: { categoryId: string; match: FinalMatch }[] = [];
    Object.entries(finalMatchesByCategory).forEach(([categoryId, matches]) => {
        matches.forEach(match => {
            allFinalMatches.push({ categoryId, match: { ...match } });
        });
    });

    if (allFinalMatches.length === 0) return {};

    let currentSession = 1;
    
    for (const round of roundOrder) {
        const existingRoundMatches = allFinalMatches.filter(m => m.match.round === round && m.match.sessionNumber && m.match.court);
        let matchesInRound = allFinalMatches.filter(m => m.match.round === round && m.match.status !== 'finished' && !(m.match.sessionNumber && m.match.court));
        if (matchesInRound.length === 0) {
            currentSession = Math.max(currentSession, ...existingRoundMatches.map(m => (m.match.sessionNumber || 0) + 1));
            continue;
        }

        while (matchesInRound.length > 0) {
            const courtsOccupied = new Set<number>(allFinalMatches.filter(m => m.match.sessionNumber === currentSession && m.match.court).map(m => m.match.court!));
            const categoriesScheduledThisSession = new Set<string>();
            
            categories.forEach(cat => {
                const catMatches = matchesInRound.filter(m => m.categoryId === cat.id);
                if (catMatches.length > 0) {
                    const availableReservedCourts = cat.reservedCourtIds.filter(id => id <= numberOfCourts && !courtsOccupied.has(id));
                    for (const courtId of availableReservedCourts) {
                        const matchToSchedule = matchesInRound.find(m => m.categoryId === cat.id);
                        if (matchToSchedule) {
                            matchToSchedule.match.sessionNumber = currentSession;
                            matchToSchedule.match.court = courtId;
                            courtsOccupied.add(courtId);
                            categoriesScheduledThisSession.add(cat.id);
                            matchesInRound = matchesInRound.filter(m => m.match.id !== matchToSchedule.match.id);
                        }
                    }
                }
            });

            for (let courtId = 1; courtId <= numberOfCourts; courtId++) {
                if (!courtsOccupied.has(courtId)) {
                    if (matchesInRound.length > 0) {
                        const matchToSchedule = matchesInRound[0];
                        matchToSchedule.match.sessionNumber = currentSession;
                        matchToSchedule.match.court = courtId;
                        courtsOccupied.add(courtId);
                        matchesInRound = matchesInRound.filter(m => m.match.id !== matchToSchedule.match.id);
                    }
                }
            }

            if (courtsOccupied.size === 0) break; 
            currentSession++;
        }
        currentSession = Math.max(currentSession, ...existingRoundMatches.map(m => (m.match.sessionNumber || 0) + 1));
    }

    const result: { [categoryId: string]: FinalMatch[] } = {};
    allFinalMatches.forEach(({ categoryId, match }) => {
        if (!result[categoryId]) result[categoryId] = [];
        result[categoryId].push(match);
    });

    return result;
};



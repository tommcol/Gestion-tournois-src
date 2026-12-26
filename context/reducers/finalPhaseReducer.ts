
import { validScore } from '../../utils/tournamentFlow';
import { pendingPoolScores, finalScoreIssue, finalMatchStartIssue } from '../../utils/finalMatchSafety';
import { TournamentState, TournamentAction, FinalMatch } from '../../types';
import { generateAutoPairings, createEmptyPairings, generateBracket, updateWinnerInFinals, finalOpeningIssue, FinalBracketError } from '../../utils/finalPhaseLogic';

export const finalPhaseReducer = (state: TournamentState, action: TournamentAction): TournamentState => {
  switch (action.type) {
    case 'UPDATE_FINAL_CONFIG': {
      const { categoryId, config } = action.payload;
      return {
        ...state,
        categories: state.categories.map(c => c.id === categoryId ? { ...c, finalPhaseConfig: config } : c),
      };
    }
    case 'GENERATE_FINAL_PHASE': {
      const { categoryId, qualifiedTeams, totalTeams, mode } = action.payload;
      if (mode === 'auto' && pendingPoolScores(state, categoryId)) return state;
      if (![4, 8, 16, 32].includes(totalTeams)) throw new FinalBracketError('Taille du tableau final invalide.');
      if (mode === 'auto' && (!Array.isArray(qualifiedTeams) || qualifiedTeams.some(team => !team || team.categoryId !== categoryId))) throw new FinalBracketError('Équipes qualifiées invalides pour cette catégorie.');
      let newMatchesForCategory: FinalMatch[] = [];
      if(mode === 'auto') {
        newMatchesForCategory = generateAutoPairings(
          qualifiedTeams, 
          totalTeams,
          state.pools,
          state.standings,
          categoryId
        );
      } else {
        newMatchesForCategory = createEmptyPairings(totalTeams, categoryId);
      }
      return { 
        ...state, 
        finalMatches: {
          ...state.finalMatches,
          [categoryId]: newMatchesForCategory
        } 
      };
    }
    case 'UPDATE_MANUAL_PAIRINGS': {
      const { categoryId, matches } = action.payload;
      if (pendingPoolScores(state, categoryId)) return state;
      if (!Array.isArray(matches)) throw new FinalBracketError('Tableau final invalide.');
      const issue = finalOpeningIssue(matches, matches.length * 2);
      if (issue) throw new FinalBracketError(issue);
      const completeBracket = generateBracket(matches, categoryId);
      return { 
        ...state,
        finalMatches: {
          ...state.finalMatches,
          [categoryId]: completeBracket
        }
      };
    }
    case 'DELETE_FINAL_PHASE': {
      const { categoryId } = action.payload;
      const newFinalMatches = { ...state.finalMatches };
      delete newFinalMatches[categoryId];
      return { ...state, finalMatches: newFinalMatches };
    }
    case 'UPDATE_FINAL_MATCH_COURT': {
      const { categoryId, matchId, court } = action.payload;
      const categoryMatches = state.finalMatches[categoryId] || [];

      const target = categoryMatches.find(m => m.id === matchId);
      if (!target || (court !== undefined && (!Number.isInteger(court) || court < 1 || court > state.numberOfCourts))) return state;
      // Un match actif reste sur son terrain jusqu'à son arrêt ou sa validation.
      if (target.isReady && target.status !== 'finished' && court !== target.court) return state;

      let updatedFinalMatches = categoryMatches.map(m => {
        if (m.id === matchId) {
          return { ...m, court };
        }
        return m;
      });
      
      return { 
        ...state,
        finalMatches: {
          ...state.finalMatches,
          [categoryId]: updatedFinalMatches
        }
      };
    }
    case 'SET_FINAL_MATCH_READY': {
      const { categoryId, matchId, isReady } = action.payload;
      const target = state.finalMatches[categoryId]?.find(m => m.id === matchId);
      if (!target || (isReady && finalMatchStartIssue(state, target))) return state;
      return {
          ...state,
          finalMatches: {
              ...state.finalMatches,
              [categoryId]: (state.finalMatches[categoryId] || []).map(m =>
                  m.id === matchId ? { ...m, isReady } : m
              )
          }
      };
    }
    case 'UPDATE_FINAL_MATCH_SCORE': {
      const { categoryId, matchId, score1, score2, isForfeit } = action.payload;
      if (!validScore(score1, score2) || (!isForfeit && score1 === score2)) return state;
      const target = state.finalMatches[categoryId]?.find(m => m.id === matchId);
      if (!target?.team1Id || !target.team2Id) return state;
      const winnerId = (isForfeit ? isForfeit === 'team2' : score1 > score2) ? target.team1Id : target.team2Id;
      if (finalScoreIssue(state, target, winnerId)) return state;
      const categoryMatches = state.finalMatches[categoryId] || [];

      let updatedFinalMatches = categoryMatches.map(m => {
        if (m.id === matchId) {
          return { ...m, score1, score2, isForfeit: isForfeit ?? null, winnerId, isOvertime: false, isReady: false, status: 'finished' as const };
        }
        return m;
      });
      
      updatedFinalMatches = updateWinnerInFinals(updatedFinalMatches, matchId);
      
      return { 
        ...state,
        finalMatches: {
          ...state.finalMatches,
          [categoryId]: updatedFinalMatches
        }
      };
    }
    default:
      return state;
  }
};


import { pendingPoolScores } from '../../utils/finalMatchSafety';

import { TournamentState, TournamentAction } from '../../types';
import { calculateAllStandings } from '../../utils/standingsLogic';
import { scheduleFinalMatches } from '../../utils/scheduleLogic';
import { finalPhaseLaunchIssue, FinalBracketError } from '../../utils/finalPhaseLogic';

export const sessionReducer = (state: TournamentState, action: TournamentAction): TournamentState => {
  switch (action.type) {
    case 'NEXT_SESSION': {
      const matches = state.isFinalPhase 
        ? Object.values(state.finalMatches).flat() 
        : state.matches;
      const maxSession = Math.max(0, ...matches.map(m => m.sessionNumber || 0));
      return {
        ...state,
        currentSession: state.currentSession < maxSession ? state.currentSession + 1 : state.currentSession
      };
    }
    case 'PREVIOUS_SESSION': {
      if (state.currentSession <= 1) return state;
      return {
          ...state,
          currentSession: state.currentSession - 1
      };
    }
    case 'FINISH_POOL_STAGE': {
      // Update global timer settings based on final phase configs if provided
      let newTimerDuration = state.timerDuration;
      let newBreakDuration = state.breakDuration;
      let newNumberOfCourts = state.numberOfCourts;

      const categoriesWithFinals = state.categories.filter(c => c.finalPhaseConfig);
      if (categoriesWithFinals.length > 0) {
          const firstCat = categoriesWithFinals[0];
          if (firstCat.finalPhaseConfig.timerDuration) newTimerDuration = firstCat.finalPhaseConfig.timerDuration;
          if (firstCat.finalPhaseConfig.breakDuration) newBreakDuration = firstCat.finalPhaseConfig.breakDuration;
          if (firstCat.finalPhaseConfig.numberOfCourts) newNumberOfCourts = firstCat.finalPhaseConfig.numberOfCourts;
      }

      return {
        ...state,
        isPoolStageFinished: true,
        timerDuration: newTimerDuration,
        breakDuration: newBreakDuration,
        numberOfCourts: newNumberOfCourts
      };
    }
    case 'START_FINAL_PHASE': {
      if (Object.keys(state.finalMatches).some(id => pendingPoolScores(state, id))) return state;
      if (!state.isFinalPhase) {
        const issue = finalPhaseLaunchIssue(state.finalMatches);
        if (issue) throw new FinalBracketError(issue);
      }
      const scheduledFinalMatches = scheduleFinalMatches(state.finalMatches, state.numberOfCourts, state.categories);
      
      return {
        ...state,
        isFinalPhase: true,
        isTournamentStarted: true,
        currentSession: state.isFinalPhase ? state.currentSession : 1,
        finalMatches: scheduledFinalMatches,
      };
    }
    case 'START_TOURNAMENT': {
      const sessionCount = state.matches.reduce((maximum, match) => Math.max(maximum, match.sessionNumber ?? 0), 0);
      const startedAt = action.payload?.startedAt;
      const duration = sessionCount * state.timerDuration + Math.max(0, sessionCount - 1) * state.breakDuration;
      return {
        ...state,
        isTournamentStarted: true,
        currentSession: 1,
        plannedPoolEndAt: state.isTournamentStarted ? state.plannedPoolEndAt
          : startedAt && Number.isFinite(startedAt) && sessionCount ? startedAt + duration * 1000 : undefined,
      };
    }
    case 'RESET_SESSIONS': {
      const newMatches = state.matches.map(m => ({
        ...m,
        sessionNumber: undefined,
        court: null,
        refereeId: null,
        scorerId: null,
        status: 'pending' as const,
        score1: null,
        score2: null
      }));
      return { 
        ...state, 
        currentSession: 1,
        isPoolStageFinished: false,
        isFinalPhase: false,
        isTournamentStarted: false,
        plannedPoolEndAt: undefined,
        matches: newMatches,
        standings: calculateAllStandings(state.pools, newMatches),
      };
    }
    default:
      return state;
  }
};


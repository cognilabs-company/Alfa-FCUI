import { useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  getCoachGroups, getAllGroups, getGroupPerformanceTable,
  getAllMatches, getGroupMatches, getGroupRoster, getOwnGoalSupport, rosterNotFrozen,
} from '../../../entities/performance/api/performance-api';

export function useCoachGroupsQuery() {
  return useQuery({
    queryKey: ['coach-groups'],
    queryFn: getCoachGroups,
    staleTime: 60_000,
  });
}

// All academy groups — used only as the internal-match opponent choices.
export function useAllGroupsQuery() {
  return useQuery({
    queryKey: ['all-groups'],
    queryFn: getAllGroups,
    staleTime: 60_000,
  });
}

export function useGroupPerformanceTableQuery(groupId: string | number, seasonYear: number) {
  return useQuery({
    queryKey: ['group-performance-table', String(groupId || ''), seasonYear],
    queryFn: () => getGroupPerformanceTable(groupId, seasonYear),
    enabled: Boolean(groupId),
  });
}

export function useAllMatchesQuery(seasonYear: number, enabled = true) {
  return useQuery({
    queryKey: ['perf-all-matches', seasonYear],
    queryFn: () => getAllMatches(seasonYear),
    enabled,
  });
}

export function useGroupMatchesQuery(groupId: string | number, seasonYear: number, enabled = true) {
  return useQuery({
    queryKey: ['perf-group-matches', String(groupId || ''), seasonYear],
    queryFn: () => getGroupMatches(groupId, seasonYear),
    enabled: enabled && Boolean(groupId),
  });
}

/** onDate: the match date — students frozen that day are left out (one fetch, filtered locally) */
export function useGroupRosterQuery(groupId: string | number, seasonYear: number, enabled = true, onDate?: string | null) {
  // stable select → react-query keeps the same array between renders
  const select = useCallback((list: any[]) => rosterNotFrozen(list, onDate), [onDate]);
  return useQuery({
    queryKey: ['perf-roster', String(groupId || ''), seasonYear],
    queryFn: () => getGroupRoster(groupId, seasonYear),
    select,
    enabled: enabled && Boolean(groupId),
  });
}

export function useOwnGoalSupportQuery() {
  return useQuery({ queryKey: ['perf-own-goal-support'], queryFn: getOwnGoalSupport, staleTime: Infinity, retry: false });
}

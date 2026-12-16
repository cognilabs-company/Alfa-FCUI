import { useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  getCoachGroups, getAllGroups, getGroupPerformanceTable,
  getAllMatches, getGroupMatches, getGroupRoster, getOwnGoalSupport, getTrackingModeSupport, getPlayerMinutes, getPlayerMinutesSupport, rosterNotFrozen,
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
    queryKey: ['perf-roster', String(groupId || ''), seasonYear, onDate ? String(onDate).slice(0, 10) : ''],
    queryFn: () => getGroupRoster(groupId, seasonYear, onDate),
    select,
    // changing the match date refetches for that day; keep the current list meanwhile (same group only)
    placeholderData: (prev, prevQuery) => (prevQuery?.queryKey?.[1] === String(groupId || '') ? prev : undefined),
    enabled: enabled && Boolean(groupId),
  });
}

export function useOwnGoalSupportQuery() {
  return useQuery({ queryKey: ['perf-own-goal-support'], queryFn: getOwnGoalSupport, staleTime: Infinity, retry: false });
}

export function useTrackingModeSupportQuery() {
  return useQuery({ queryKey: ['perf-tracking-mode-support'], queryFn: getTrackingModeSupport, staleTime: Infinity, retry: false });
}

export function usePlayerMinutesSupportQuery() {
  return useQuery({ queryKey: ['perf-player-minutes-support'], queryFn: getPlayerMinutesSupport, staleTime: Infinity, retry: false });
}

/** playing time for the current filters (+ one student's match list when student_id is set) */
export function usePlayerMinutesQuery(params, enabled = true) {
  return useQuery({
    queryKey: ['perf-player-minutes', params],
    queryFn: () => getPlayerMinutes(params),
    enabled: enabled && Boolean(params?.season_year),
    staleTime: 30_000,
    placeholderData: (prev) => prev,
  });
}

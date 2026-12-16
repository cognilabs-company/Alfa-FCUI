import { http } from '../../../shared/api/http';
import { isFrozenOn } from '../../../shared/lib/freeze';
import type { ApiResponse } from '../../../shared/types/api';
import type { CoachGroup, GroupPerformanceTable, Match } from '../types/performance';

// All matches across the user's groups (home or away) — results landing.
export async function getAllMatches(seasonYear: number): Promise<Match[]> {
  const { data } = await http.get<ApiResponse<Match[]>>(`/coach/performance/matches`, {
    params: { season_year: seasonYear },
  });
  return data?.data ?? [];
}

// Matches for one group, oriented so this group is the "home" side.
export async function getGroupMatches(groupId: string | number, seasonYear: number): Promise<Match[]> {
  const { data } = await http.get<ApiResponse<Match[]>>(`/coach/groups/${groupId}/performance`, {
    params: { season_year: seasonYear },
  });
  return data?.data ?? [];
}

// Reuse the existing performance-table rows as a group roster (student list)
// for the "add match" lineup builder.
export async function getGroupRoster(groupId: string | number, seasonYear: number, onDate?: string | null): Promise<Array<{ student_id: number; student_name: string }>> {
  // Dedicated roster endpoint works for ANY active group (needed for the away
  // side of an internal match against a group the coach does not own).
  // The roster endpoint can include students who are no longer active (ended contract);
  // the group's own student list (/groups/{id}/students — the same set as the group card's
  // "active students") narrows it when this user may read it.
  const [rosterRes, activeRes] = await Promise.allSettled([
    // on_date (live since the freeze release): active, not frozen and under contract on the match day
    http.get<ApiResponse<Array<{ student_id: number; student_name: string }>>>(`/coach/groups/${groupId}/roster`, onDate ? { params: { on_date: String(onDate).slice(0, 10) } } : undefined),
    http.get<ApiResponse<Array<{ id: number; status?: string }>>>(`/groups/${groupId}/students`),
  ]);
  const activeList = activeRes.status === 'fulfilled' ? activeRes.value?.data?.data : null;
  // only real student records count (they carry a status / names); anything else is ignored
  const students = Array.isArray(activeList) ? activeList.filter((s: any) => s && s.id != null && ('status' in s || 'first_name' in s || 'last_name' in s)) : [];
  const activeById = new Map(students.filter((s: any) => !s.status || String(s.status).toLowerCase() === 'active').map((s: any) => [s.id, s]));
  // can't tell (no access, empty or unrelated answer) → keep the roster as it is, never "nobody is active".
  // Kept rows carry the student's freeze dates; the lineup drops frozen ones by the match date
  // (rosterNotFrozen, docs/BACKEND_TALABLAR.md §1.5).
  const onlyActive = (list: any[]) => {
    if (!activeById.size) return list;
    const kept = list.filter((r) => activeById.has(r.student_id));
    if (!kept.length) return list;
    return kept.map((r) => {
      const s: any = activeById.get(r.student_id);
      return s && (s.is_frozen || s.frozen_from) ? { ...r, is_frozen: s.is_frozen, frozen_from: s.frozen_from, frozen_until: s.frozen_until } : r;
    });
  };
  if (rosterRes.status === 'fulfilled') {
    const list = rosterRes.value?.data?.data;
    if (Array.isArray(list)) return onlyActive(list);
  }
  /* older backend: fall back to the performance-table rows below */
  const { data } = await http.get<ApiResponse<GroupPerformanceTable & { rows: Array<{ student_id: number; student_name: string }> }>>(
    `/coach/groups/${groupId}/performance-table`,
    { params: { season_year: seasonYear } },
  );
  return onlyActive((data?.data as any)?.rows ?? []);
}

/** roster rows not frozen on `date` (YYYY-MM-DD; default today) */
export function rosterNotFrozen<T>(list: T[], date?: string | null): T[] {
  return (list || []).filter((r: any) => !isFrozenOn(r, date ? String(date).slice(0, 10) : undefined));
}

// All active academy groups (for the internal-match opponent picker). Any coach
// may list them; falls back to the role-scoped merge on an older backend.
export async function getAllGroups(): Promise<CoachGroup[]> {
  try {
    const { data } = await http.get<ApiResponse<CoachGroup[]>>('/coach/all-groups');
    const list = data?.data;
    if (Array.isArray(list) && list.length) return list;
  } catch { /* older backend without /coach/all-groups */ }
  return getCoachGroups();
}

// The performance table is used by coaches, head coaches and admins, but each
// role sees groups through a different endpoint (/coach/groups only returns
// groups the user personally coaches). Query the role-scoped endpoints plus
// the admin list, ignore the ones this user is not allowed to call, and merge.
export async function getCoachGroups(): Promise<CoachGroup[]> {
  const sources = ['/coach/groups', '/head-coach/groups', '/groups?page_size=100'];
  const results = await Promise.allSettled(
    sources.map(url => http.get<ApiResponse<CoachGroup[]>>(url))
  );
  const byId = new Map<number, CoachGroup>();
  for (const r of results) {
    if (r.status !== 'fulfilled') continue;
    const list = r.value?.data?.data;
    if (!Array.isArray(list)) continue;
    for (const g of list) {
      if (g && g.id != null && !byId.has(g.id)) byId.set(g.id, g);
    }
  }
  return [...byId.values()];
}

export async function getGroupPerformanceTable(groupId: string | number, seasonYear: number): Promise<GroupPerformanceTable | null> {
  try {
    const { data } = await http.get<ApiResponse<GroupPerformanceTable>>(`/coach/groups/${groupId}/performance-table`, {
      params: { season_year: seasonYear },
    });
    if (!data?.data) return null;
    return data.data;
  } catch (err) {
    console.error('Performance API error:', err, { groupId, seasonYear });
    throw err;
  }
}

// Does the API accept goal kinds (own goals)? Read once from the public OpenAPI document:
// MatchGoalInput.kind exists only on a backend with own-goal support.
/** Playing time ("o'yin vaqti") per player / group: GET /coach/performance/player-minutes. */
export async function getPlayerMinutes(params: {
  season_year: number; date_from?: string | null; date_to?: string | null;
  group_id?: number | null; match_type?: string; student_id?: number | null;
}): Promise<any> {
  const q: Record<string, any> = {};
  Object.entries(params).forEach(([k, v]) => { if (v !== null && v !== undefined && v !== '') q[k] = v; });
  const { data } = await http.get<ApiResponse<any>>('/coach/performance/player-minutes', { params: q });
  return data.data;
}

/** The playing-time view needs the endpoint in the API (prod keeps the old ranking until then). */
export async function getPlayerMinutesSupport(): Promise<boolean> {
  try {
    const { data } = await http.get<any>('/openapi.json');
    return Boolean(data?.paths?.['/coach/performance/player-minutes']);
  } catch {
    return false;
  }
}

/** "Oddiy o'yin" (no substitutions) needs MatchCreate.tracking_mode in the API. */
export async function getTrackingModeSupport(): Promise<boolean> {
  try {
    const { data } = await http.get<any>('/openapi.json');
    return Boolean(data?.components?.schemas?.MatchCreate?.properties?.tracking_mode);
  } catch {
    return false;
  }
}

export async function getOwnGoalSupport(): Promise<boolean> {
  try {
    const { data } = await http.get<any>('/openapi.json');
    return Boolean(data?.components?.schemas?.MatchGoalInput?.properties?.kind);
  } catch {
    return false;
  }
}

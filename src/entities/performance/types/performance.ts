export interface CoachGroup {
  id: number;
  name: string;
}

export interface PerformanceMatch {
  id: number;
  match_date: string;
  tour_label: string;
  opponent: string;
}

export interface PerformanceRow {
  student_id: number;
  student_name: string;
  millati?: string;
  cells: Array<string | number | null>;
}

export interface GroupPerformanceTable {
  matches: PerformanceMatch[];
  rows: PerformanceRow[];
}

// Match-centric "Natijalar" model
export type LineupStatus = 'start' | 'sub' | 'out';

export interface MatchParticipation {
  student_id: number;
  student_name: string;
  group_id: number;
  status: LineupStatus | null;
}

export interface MatchGoal {
  student_id: number;
  student_name: string;
  group_id: number;
  minute: number | null;
  assist_student_id?: number | null;
  assist_name?: string | null;
}

export interface MatchSub {
  out_student_id: number;
  out_name: string;
  in_student_id: number;
  in_name: string;
  group_id: number;
  minute: number | null;
}

export type MatchStatus = 'scheduled' | 'live' | 'finished';

export interface Match {
  id: number;
  season_year: number;
  match_date: string | null;
  tour_label: string | null;
  is_internal: boolean;
  home_group_id: number;
  home_group_name: string;
  away_group_id: number | null;
  away_name: string | null;
  home_score: number | null;
  away_score: number | null;
  status: MatchStatus;
  live_minute: number | null;
  /** match length in minutes (1..300); null on matches saved before the field existed → 90 */
  duration_minutes?: number | null;
  /** last server change (ISO); used to tell whether a local form draft is outdated */
  updated_at?: string | null;
  participations: MatchParticipation[];
  goals: MatchGoal[];
  subs: MatchSub[];
}

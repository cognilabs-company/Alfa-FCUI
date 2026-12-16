// @ts-nocheck
/*
 * Student freeze ("muzlatish") helpers. The backend contract is new (docs/BACKEND_TALABLAR.md §1);
 * until the API lists /students/{student_id}/freezes in its OpenAPI document the UI stays hidden.
 */
import { useQuery } from '@tanstack/react-query';
import { http } from '@/shared/api/http';

export const FREEZE_PATH = '/students/{student_id}/freezes';

async function freezeSupported() {
  try {
    const { data } = await http.get('/openapi.json');
    return Boolean(data?.paths?.[FREEZE_PATH]);
  } catch {
    return false;
  }
}

/** true once the backend ships the freeze API */
export function useFreezeSupport() {
  return Boolean(useFreezeSupportQuery().data);
}
/** same check with its loading state (to tell "not yet known" from "not supported") */
export function useFreezeSupportQuery() {
  return useQuery({ queryKey: ['freeze-support'], queryFn: freezeSupported, staleTime: Infinity, retry: false });
}

export const WAIVED_PATH = '/reports/waived-months';
async function waivedSupported() {
  try {
    const { data } = await http.get('/openapi.json');
    return Boolean(data?.paths?.[WAIVED_PATH]);
  } catch {
    return false;
  }
}
/** true once the backend lists GET /reports/waived-months (closed / part-frozen months report) */
export function useWaivedSupport() {
  return Boolean(useQuery({ queryKey: ['waived-support'], queryFn: waivedSupported, staleTime: Infinity, retry: false }).data);
}

export const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const day = (v) => (v ? String(v).slice(0, 10) : null);

/** planned (starts later) | active (today inside) | ended */
export function freezeState(f, today = todayISO()) {
  const s = day(f.start_date), e = day(f.end_date);
  if (s && today < s) return 'planned';
  if (!e || today <= e) return 'active';
  return 'ended';
}

/**
 * Is the student frozen on `date` (YYYY-MM-DD, default today)? Uses the student's
 * frozen_from / frozen_until when present, else the is_frozen flag (which is "today").
 */
export function isFrozenOn(student, date = todayISO()) {
  if (!student) return false;
  const from = day(student.frozen_from), until = day(student.frozen_until);
  if (from) return date >= from && (!until || date <= until);
  return Boolean(student.is_frozen) && date === todayISO();
}

/** whole days in [start, end] (inclusive); end null → open-ended (null) */
export function freezeDays(start, end) {
  if (!start || !end) return null;
  const a = new Date(start + 'T00:00:00Z'), b = new Date(end + 'T00:00:00Z');
  return Math.round((b - a) / 86400000) + 1;
}

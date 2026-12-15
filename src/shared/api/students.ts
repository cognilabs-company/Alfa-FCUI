// @ts-nocheck
import {
  apiFetch, BASE_URL, buildQuery, getToken, setTokens, clearTokens,
  unwrapData, unwrapDataArray,
  normalizeContractMonthlyFeePayload, normalizeContractDatesPayload,
} from './client';
import { apiBlob, toApiPath } from './client';
import { http } from './http';

// Students
export async function apiGetStudents(params = {}) {
  const q = new URLSearchParams(params).toString();
  return apiFetch(`/students${q ? '?' + q : ''}`);
}

export async function apiGetStudent(id) {
  return apiFetch(`/students/${id}`);
}

export async function apiCreateStudent(formData) {
  return apiFetch('/students', { method: 'POST', body: formData });
}

/**
 * The prorated first payment is a newer backend feature. Probe the API schema
 * so the form only offers it when the server really accepts the fields —
 * otherwise they would be silently dropped and a full contract created
 * straight away.
 *
 * A "supported" answer holds for the session; a "not supported" one is
 * rechecked after a few minutes, so the switch turns itself on soon after the
 * backend is deployed instead of staying disabled until the tab is closed.
 */
const PRORATED_CACHE_KEY = 'alpha_caps_prorated';
const PRORATED_RECHECK_MS = 5 * 60 * 1000;
let proratedProbe = null;
export function apiSupportsProratedPayment() {
  if (proratedProbe) return proratedProbe;
  try {
    const [flag, at] = String(sessionStorage.getItem(PRORATED_CACHE_KEY) || '').split(':');
    const fresh = flag === '1' || (at && Date.now() - Number(at) < PRORATED_RECHECK_MS);
    if (flag && fresh) return (proratedProbe = Promise.resolve(flag === '1'));
  } catch { /* private mode */ }
  proratedProbe = http.get('/openapi.json')
    .then((res) => {
      const props = res?.data?.components?.schemas?.Body_create_student_students_post?.properties || {};
      const ok = Object.prototype.hasOwnProperty.call(props, 'initial_payment_amount');
      try { sessionStorage.setItem(PRORATED_CACHE_KEY, `${ok ? '1' : '0'}:${Date.now()}`); } catch { /* private mode */ }
      if (!ok) proratedProbe = null; // recheck on the next visit
      return ok;
    })
    .catch(() => { proratedProbe = null; return false; });
  return proratedProbe;
}

export async function apiUpdateStudent(id, formData) {
  return apiFetch(`/students/${id}`, { method: 'PATCH', body: formData });
}

export async function apiDeleteStudent(id) {
  return apiFetch(`/students/${id}`, { method: 'DELETE' });
}

export async function apiHardDeleteStudent(id) {
  return apiFetch(`/students/${id}/hard-delete`, { method: 'DELETE' });
}

export async function apiGetStudentFullInfo(id) {
  return apiFetch(`/students/fullinfo/${id}`);
}

export async function apiGetStudentAttendance(id, params = {}) {
  const q = new URLSearchParams(params).toString();
  return apiFetch(`/students/${id}/attendance${q ? '?' + q : ''}`);
}

/** Guide §3: a pre-contract training payment added after the student exists. */
export async function apiCreatePreContractTrainingPayment(id, data) {
  return apiFetch(`/students/${id}/pre-contract-training-payments`, { method: 'POST', body: JSON.stringify(data) });
}

export async function apiGetStudentTransactions(id) {
  return apiFetch(`/students/${id}/transactions`);
}

export async function apiGetStudentGateLogs(id) {
  return apiFetch(`/students/${id}/gatelogs`);
}

export async function apiGetStudentAttendanceReport(id, params = {}) {
  const q = new URLSearchParams(params).toString();
  return apiFetch(`/reports/attendance/students/${id}${q ? '?' + q : ''}`);
}

export async function apiGetStudentContracts(id) {
  return apiFetch(`/students/${id}/contract`);
}

export async function apiGetStudentContract(id) {
  return apiGetStudentContracts(id);
}

export async function apiSearchStudents(query, params = {}) {
  const q = new URLSearchParams({ query, ...params }).toString();
  return apiFetch(`/students/search${q ? '?' + q : ''}`);
}

export async function apiGetStudentsComprehensiveExportUrl() {
  return `${BASE_URL}/students/comprehensive-export`;
}

export async function apiDownloadGroupStudentsExport(id) {
  return (await apiBlob(`/groups/${id}/export-students`)).blob;
}

export async function apiDownloadStudentFile(url: string) {
  const apiPath = toApiPath(url);
  if (apiPath) {
    const { blob, filename } = await apiBlob(apiPath);
    return { blob, filename: filename || 'file' };
  }
  // Files on another host (storage/CDN) must not receive our bearer token
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Xatolik: ${res.status}`);
  const cd = res.headers.get('Content-Disposition') || '';
  const match = cd.match(/filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/);
  const filename = match ? match[1].replace(/['"]/g, '') : 'file';
  return { blob: await res.blob(), filename };
}

export async function apiDownloadStudentsComprehensiveExport() {
  return (await apiBlob('/students/comprehensive-export')).blob;
}

export async function apiGetStudentsAttendanceAll(params = {}) {
  const q = new URLSearchParams(params).toString();
  return apiFetch(`/students/attendances/all${q ? '?' + q : ''}`);
}

export async function apiDeleteStudentsBulk(ids) {
  return apiFetch('/students/bulk-delete', { method: 'POST', body: JSON.stringify(ids) });
}

export async function apiImportStudents(formData) {
  return apiFetch('/import/students', { method: 'POST', body: formData });
}

export async function apiUploadStudentPassport(id, formData) {
  return apiFetch(`/students/${id}/passport`, { method: 'POST', body: formData });
}

export async function apiUploadStudentExtraFile(id, formData) {
  return apiFetch(`/students/${id}/extra-file`, { method: 'POST', body: formData });
}
// Students extra
export async function apiChangeStudentGroup(id, group_id) {
  return apiFetch(`/students/${id}/group?group_id=${encodeURIComponent(group_id)}`, { method: 'PATCH' });
}

export async function apiGetStudentForContract(id) {
  return apiFetch(`/students/${id}`);
}

export async function apiUploadStudentPhoto(id, formData) {
  return apiFetch(`/students/${id}/photo`, { method: 'POST', body: formData });
}

/* ---------------- Student freeze ("muzlatish") — NEW backend contract ----------------
 * Not in prod yet (2026-12-14). The UI only shows when the API lists these paths in
 * /openapi.json (see shared/lib/freeze.ts → useFreezeSupport). Full contract:
 * docs/BACKEND_TALABLAR.md §1.
 *   GET    /students/{id}/freezes                      → StudentFreezeRead[]
 *   POST   /students/{id}/freezes                      {start_date, end_date|null, reason|null}
 *   POST   /students/{id}/freezes/{freeze_id}/end      {resume_date} first active day; end_date = resume_date − 1
 *   DELETE /students/{id}/freezes/{freeze_id}          (cancel a freeze that hasn't started)
 *   StudentRead: is_frozen, frozen_from, frozen_until (null = open-ended)
 *   GET    /students?frozen=true|false                 filter
 */
export async function apiGetStudentFreezes(id) {
  return apiFetch(`/students/${id}/freezes`);
}
export async function apiCreateStudentFreeze(id, body) {
  return apiFetch(`/students/${id}/freezes`, { method: 'POST', body: JSON.stringify(body) });
}
export async function apiEndStudentFreeze(id, freezeId, body) {
  return apiFetch(`/students/${id}/freezes/${freezeId}/end`, { method: 'POST', body: JSON.stringify(body) });
}
export async function apiCancelStudentFreeze(id, freezeId) {
  return apiFetch(`/students/${id}/freezes/${freezeId}`, { method: 'DELETE' });
}

/* Mute (zaglushit) a whole calendar month — one-click wrapper over a whole-month
 * freeze. The backend rejects muting a month that is already PAID (400), so a
 * real payment is never stranded. docs/BACKEND_TALABLAR.md §1. */
export async function apiMuteStudentMonth(id, year, month, reason) {
  return apiFetch(`/students/${id}/freezes/mute-month`, {
    method: 'POST',
    body: JSON.stringify({ year, month, reason: reason || null }),
  });
}
export async function apiUnmuteStudentMonth(id, year, month) {
  return apiFetch(`/students/${id}/freezes/mute-month?year=${year}&month=${month}`, { method: 'DELETE' });
}

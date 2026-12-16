// @ts-nocheck
import {
  apiFetch, BASE_URL, buildQuery, getToken, setTokens, clearTokens,
  unwrapData, unwrapDataArray,
  normalizeContractMonthlyFeePayload, normalizeContractDatesPayload,
} from './client';
import { apiBlob } from './client';

// Reports
/** Without year/month: the rolling 7/30/90 days; with them, also `selected_month` for that calendar month. */
export async function apiGetDashboard(params = {}) {
  const q = new URLSearchParams(params).toString();
  return apiFetch(`/reports/dashboard/summary${q ? '?' + q : ''}`);
}

export async function apiGetDebtors(params = {}) {
  const q = new URLSearchParams(params).toString();
  return apiFetch(`/reports/debtors${q ? '?' + q : ''}`);
}
export async function apiGetPayers(params = {}) {
  const q = new URLSearchParams(params).toString();
  return apiFetch(`/reports/payers${q ? '?' + q : ''}`);
}

export async function apiGetFinanceReport(params = {}) {
  const q = new URLSearchParams(params).toString();
  return apiFetch(`/reports/finance${q ? '?' + q : ''}`);
}

export async function apiGetProfitReport(params = {}) {
  const q = new URLSearchParams(params).toString();
  return apiFetch(`/reports/profit${q ? '?' + q : ''}`);
}

export async function apiGetReportsSummary() {
  return unwrapData(await apiGetDashboard()) || {};
}

export async function apiGetReportsRevenueDynamics(group_by = 'month') {
  const q = new URLSearchParams({ group_by }).toString();
  return unwrapDataArray(await apiFetch(`/reports/revenue-dynamics${q ? '?' + q : ''}`));
}

export async function apiGetReportsPaymentsBySource() {
  return unwrapDataArray(await apiFetch('/reports/payments-by-source'));
}

export async function apiGetReportsTerminatedSummary() {
  return apiFetch('/reports/terminated-summary');
}

export async function apiGetAttendanceGroupsReport(params = {}) {
  const q = new URLSearchParams(params).toString();
  return apiFetch(`/reports/attendance/groups${q ? '?' + q : ''}`);
}

/** One group's sessions in a range, newest first, each with its attendance %. */
export async function apiGetGroupAttendanceSessions(groupId, params = {}) {
  const q = new URLSearchParams(params).toString();
  return apiFetch(`/reports/attendance/groups/${groupId}/sessions${q ? '?' + q : ''}`);
}

/** One session: who came, who was late, who did not come. */
export async function apiGetSessionAttendance(sessionId) {
  return apiFetch(`/reports/attendance/sessions/${sessionId}`);
}

export function apiPayersExportUrl(params = {}) {
  const q = new URLSearchParams(params).toString();
  return `${BASE_URL}/reports/payers/export${q ? '?' + q : ''}`;
}

export function apiDebtorsExportUrl() {
  return `${BASE_URL}/reports/debtors/export`;
}

export function apiPaymentsExcelUrl(params = {}) {
  const q = new URLSearchParams(params).toString();
  return `${BASE_URL}/reports/payments-excel${q ? '?' + q : ''}`;
}

const withQuery = (path, params = {}) => {
  const q = new URLSearchParams(params).toString();
  return path + (q ? '?' + q : '');
};

export async function apiDownloadPaymentsExcel(params = {}) {
  return (await apiBlob(withQuery('/reports/payments-excel', params))).blob;
}

export async function apiDownloadDebtors(params = {}) {
  return (await apiBlob(withQuery('/reports/debtors/export', params))).blob;
}

export async function apiDownloadPayers(params = {}) {
  return (await apiBlob(withQuery('/reports/payers/export', params))).blob;
}

// FRONTEND_FINANCE_API.md §1 — the month-by-month money screens
export async function apiGetMonthlyLedger(params = {}) {
  return apiFetch(withQuery('/reports/monthly-ledger', params));
}

export async function apiGetProfitTrend(params = {}) {
  return apiFetch(withQuery('/reports/profit-trend', params));
}

/* Months a student was not billed for: a whole muted (zaglushit) month or a part-month freeze.
 * GET /reports/waived-months?date_from&date_to (≤ 36 months)&group_id&student_id&kind=muted|partial
 * → { summary: {students, muted_months, partial_months, waived_total}, items: [...] } */
export async function apiGetWaivedMonths(params = {}) {
  return apiFetch(withQuery('/reports/waived-months', params));
}

export async function apiGetStudentPayments(params = {}) {
  return apiFetch(withQuery('/reports/student-payments', params));
}

// Active students by the monthly fee in force, overall and per group; no year/month = right now
export async function apiGetFeeDistribution(params = {}) {
  return apiFetch(withQuery('/reports/fee-distribution', params));
}

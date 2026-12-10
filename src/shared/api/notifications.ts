// @ts-nocheck
import { apiFetch, buildQuery } from './client';

// Parent SMS (Eskiz). Every send is an explicit admin action: the server
// refuses a real send without the ticked student_ids, and the automatic jobs
// stay off until an admin turns them on here.
export async function apiGetSmsStatus() {
  return apiFetch('/notifications/sms/status');
}

export async function apiUpdateSmsSettings(data) {
  return apiFetch('/notifications/sms/settings', { method: 'PUT', body: JSON.stringify(data) });
}

export async function apiPreviewDebtReminders(params = {}) {
  const q = buildQuery(params, ['scenario', 'group_id', 'year', 'month']);
  return apiFetch(`/notifications/debt-reminders/preview${q ? '?' + q : ''}`);
}

export async function apiSendDebtReminders(data) {
  return apiFetch('/notifications/debt-reminders/send', { method: 'POST', body: JSON.stringify(data) });
}

export async function apiRefreshSmsBalance() {
  return apiFetch('/notifications/sms/balance/refresh', { method: 'POST' });
}

export async function apiGetSmsLog(params = {}) {
  const q = buildQuery(params, ['limit', 'offset', 'kind', 'status']);
  return apiFetch(`/notifications/sms/log${q ? '?' + q : ''}`);
}

export async function apiGetSmsSchedule() {
  return apiFetch('/notifications/sms/schedule');
}

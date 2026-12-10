// @ts-nocheck
import React from 'react';
import { Icon } from '@/shared/ui/icons';
import { useT } from '@/shared/i18n/lang';
import { PageIcon } from '@/shared/ui/page-head';
import { SearchableSelect } from '@/shared/ui/controls';
import { confirmDialog, notify } from '@/shared/ui/dialogs';
import { fmt, fmtDateTime } from '@/shared/lib/format';
import {
  apiGetSmsStatus, apiUpdateSmsSettings, apiPreviewDebtReminders, apiSendDebtReminders, apiRefreshSmsBalance,
} from '@/shared/api/notifications';
import { SmsLogModal } from './log';
import { SmsScheduleModal, useSmsSchedule, nextOf, nextRunLabel } from './schedule';

const SCENARIOS = ['before_due', 'overdue', 'next_month'];

/**
 * Parent SMS, under the admin's control. Nothing goes out on its own: the
 * automatic jobs are switched off until an admin turns them on here, and a
 * manual send reaches only the parents ticked in the list (none by default).
 */
export function SmsScreen() {
  const I = Icon;
  const { t, lang } = useT();
  const [status, setStatus] = React.useState(null);
  const [unavailable, setUnavailable] = React.useState(false);
  const [saving, setSaving] = React.useState('');
  const [scenario, setScenario] = React.useState('overdue');
  const [preview, setPreview] = React.useState(null);
  const [loading, setLoading] = React.useState(true);
  const [selected, setSelected] = React.useState(() => new Set());
  const [sending, setSending] = React.useState(false);
  const [result, setResult] = React.useState(null);
  const [logVersion, setLogVersion] = React.useState(0);
  const [balanceBusy, setBalanceBusy] = React.useState(false);
  const [logOpen, setLogOpen] = React.useState(false);
  const [schedOpen, setSchedOpen] = React.useState(false);
  const schedule = useSmsSchedule();

  React.useEffect(() => {
    apiGetSmsStatus()
      .then(r => setStatus(r?.data || {}))
      .catch(e => { if (e?.status === 404) setUnavailable(true); else notify.error(e.message); });
  }, []);

  React.useEffect(() => {
    let alive = true;
    setLoading(true);
    setSelected(new Set());
    setResult(null);
    apiPreviewDebtReminders({ scenario })
      .then(r => alive && setPreview(r?.data || null))
      .catch(e => { if (!alive) return; setPreview(null); if (e?.status === 404) setUnavailable(true); })
      .finally(() => alive && setLoading(false));
    return () => { alive = false; };
  }, [scenario]);

  async function toggleAuto(key, on) {
    if (on) {
      const text = key === 'auto_debt_enabled' ? t('sms_auto_debt_confirm') : t('sms_auto_greet_confirm');
      const ok = await confirmDialog(text, { tone: 'info', icon: I.Bell, title: t('sms_auto_confirm_title'), confirmText: t('sms_turn_on') });
      if (!ok) return;
    }
    setSaving(key);
    try {
      const r = await apiUpdateSmsSettings({ [key]: on });
      setStatus(s => ({ ...s, ...(r?.data || {}) }));
    } catch (e) {
      notify.error(e.message);
    } finally {
      setSaving('');
    }
  }

  const rows = preview?.rows || [];
  const sendable = rows.filter(r => r.sendable);
  const allOn = sendable.length > 0 && sendable.every(r => selected.has(r.student_id));

  function toggleRow(id) {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id); else next.add(id);
    setSelected(next);
  }
  function toggleAll() {
    setSelected(allOn ? new Set() : new Set(sendable.map(r => r.student_id)));
  }

  async function send() {
    const ids = [...selected];
    if (ids.length === 0) return;
    const ok = await confirmDialog(t('sms_send_confirm').replace('{n}', ids.length), {
      tone: 'info', icon: I.Mail, title: t('sms_send_title'), confirmText: t('sms_send_yes'),
    });
    if (!ok) return;
    setSending(true);
    try {
      const r = await apiSendDebtReminders({ scenario, student_ids: ids, confirm: true });
      const d = r?.data || {};
      setResult(d);
      // the server re-reads the Eskiz balance after every batch
      if (d.balance != null) setStatus(s => ({ ...s, balance: d.balance, checked_at: new Date().toISOString() }));
      if (d.gateway_error) notify.error(d.gateway_error);
      setLogVersion(v => v + 1);
      if (!d.dry_run) notify.success(t('sms_sent_result').replace('{sent}', d.sent).replace('{failed}', d.failed));
      setSelected(new Set());
    } catch (e) {
      notify.error(e.message);
    } finally {
      setSending(false);
    }
  }

  async function refreshBalance() {
    setBalanceBusy(true);
    try {
      const r = await apiRefreshSmsBalance();
      setStatus(s => ({ ...s, ...(r?.data || {}) }));
    } catch (e) {
      notify.error(e.message);
    } finally {
      setBalanceBusy(false);
    }
  }

  const failedById = new Map((result?.results || []).filter(x => !x.ok).map(x => [x.student_id, x.error]));
  const sentIds = new Set((result?.results || []).filter(x => x.ok && !result.dry_run).map(x => x.student_id));

  return (
    <div className="sms-page">
      <div className="page-head">
        <PageIcon icon={I.Bell}/>
        <div>
          <h1 className="page-title">{t('sms_title')}</h1>
          <div className="page-sub">{t('sms_sub')}</div>
        </div>
        {status && 'balance' in status && (
          <div className="page-actions">
            {schedule !== false && (
              <button type="button" className="btn" onClick={() => setSchedOpen(true)}>
                <I.Calendar size={15}/> {t('sms_sched_title')}
              </button>
            )}
            <button type="button" className="btn" onClick={() => setLogOpen(true)}>
              <I.ListChecks size={15}/> {t('sms_log_title')}
            </button>
            <div className="sms-balance">
              <I.Wallet size={18}/>
              <div>
                <b className="money">{status.balance == null ? '—' : `${fmt.format(Math.round(status.balance))} ${t('currency')}`}</b>
                <small>{status.checked_at ? t('sms_balance_at').replace('{at}', fmtDateTime(status.checked_at)) : t('sms_balance_label')}</small>
              </div>
              <button type="button" className="icon-btn" onClick={refreshBalance} disabled={balanceBusy} title={t('sms_balance_refresh')} aria-label={t('sms_balance_refresh')}>
                <I.RefreshCw size={15}/>
              </button>
            </div>
          </div>
        )}
      </div>

      {unavailable && (
        <div className="alert warning" style={{ marginBottom: 14 }}>
          <I.AlertTriangle size={16}/> <span>{t('sms_unavailable')}</span>
        </div>
      )}

      {status && !status.sms_sending_enabled && (
        <div className="alert warning" style={{ marginBottom: 14 }}>
          <I.AlertTriangle size={16}/> <span>{t('sms_server_off')}</span>
        </div>
      )}

      {status && (
        <div className="chart-card" style={{ marginBottom: 14 }}>
          <div className="chart-card-head">
            <div style={{ minWidth: 0 }}>
              <div className="ch-title">{t('sms_auto_title')}</div>
              <div className="ch-sub">{t('sms_auto_sub')}</div>
            </div>
          </div>
          <div className="sms-auto">
            {[
              ['auto_debt_enabled', I.Receipt, 'sms_auto_debt', 'sms_auto_debt_hint', 'debt'],
              ['auto_greetings_enabled', I.Sparkle, 'sms_auto_greet', 'sms_auto_greet_hint', 'greeting'],
            ].map(([key, Ic, title, hint, cat]) => {
              const next = status[key] && nextOf(schedule, cat);
              return (
              <div key={key} className={'opt-card' + (status[key] ? ' on' : '')}>
                <label className="switch" title={t(title)}>
                  <input type="checkbox" checked={!!status[key]} disabled={saving === key}
                    onChange={e => toggleAuto(key, e.target.checked)}/>
                  <i/>
                </label>
                <div className="opt-text">
                  <div className="opt-title"><Ic size={16}/> {t(title)} · {status[key] ? t('sms_on') : t('sms_off')}</div>
                  <div className="opt-desc">{t(hint)}</div>
                  {next && (
                    <div className="opt-next">
                      {t('sms_sched_next').replace('{when}', `${nextRunLabel(next, lang)} · ${t('sms_sched_key_' + next.key)}`)}
                    </div>
                  )}
                </div>
              </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="chart-card">
        <div className="chart-card-head">
          <div style={{ minWidth: 0 }}>
            <div className="ch-title">{t('sms_manual_title')}</div>
            <div className="ch-sub">{t('sms_manual_sub')}</div>
          </div>
          <div className="ch-right" style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <SearchableSelect value={scenario} onChange={setScenario}
              options={SCENARIOS.map(s => ({ value: s, label: t('sms_sc_' + s) }))}/>
            <button className="btn primary" disabled={selected.size === 0 || sending} onClick={send}>
              <I.Mail size={15}/> {sending ? t('sms_sending') : t('sms_send_btn').replace('{n}', selected.size)}
            </button>
          </div>
        </div>

        {result && (
          <div className={'alert ' + (result.dry_run ? 'warning' : result.failed ? 'danger' : 'success')} style={{ margin: '0 16px 12px' }}>
            {result.dry_run ? <I.AlertTriangle size={16}/> : <I.CheckCircle size={16}/>}
            <span>{result.dry_run ? t('sms_dry_note')
              : t('sms_sent_result').replace('{sent}', result.sent).replace('{failed}', result.failed)}</span>
          </div>
        )}

        {preview && (
          <div className="sms-summary">
            <span>{t('sms_debtors_n').replace('{n}', preview.total_debtors)}</span>
            <span>{t('sms_sendable_n').replace('{n}', preview.sendable)}</span>
            {preview.skipped_no_phone > 0 && <span>{t('sms_no_phone_n').replace('{n}', preview.skipped_no_phone)}</span>}
            <b>{t('sms_selected_n').replace('{n}', selected.size)}</b>
          </div>
        )}

        {loading ? (
          <div className="empty loading" style={{ padding: 40 }}>{t('loading')}</div>
        ) : rows.length === 0 ? (
          <div className="chart-empty">{t('sms_empty')}</div>
        ) : (
          <div className="table-scroll">
            <table className="table">
              <thead>
                <tr>
                  <th style={{ width: 36 }}>
                    <input type="checkbox" checked={allOn} onChange={toggleAll} aria-label={t('sms_select_all')} title={t('sms_select_all')}/>
                  </th>
                  <th>{t('sms_col_student')}</th>
                  <th>{t('sms_col_parent')}</th>
                  <th style={{ textAlign: 'right' }}>{t('sms_col_debt')}</th>
                  <th>{t('sms_col_message')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(r => {
                  const err = failedById.get(r.student_id);
                  const tone = err ? 'danger' : sentIds.has(r.student_id) ? 'success' : r.sendable ? 'neutral' : 'warning';
                  return (
                    <tr key={r.student_id} className="static" data-sl={tone}
                      onClick={() => r.sendable && toggleRow(r.student_id)} style={{ cursor: r.sendable ? 'pointer' : 'default' }}>
                      <td onClick={e => e.stopPropagation()}>
                        <input type="checkbox" disabled={!r.sendable} checked={selected.has(r.student_id)}
                          onChange={() => toggleRow(r.student_id)} aria-label={r.student_name}/>
                      </td>
                      <td>
                        <div className="sms-cell">
                          <b>{r.student_name}</b>
                          <small>{r.group_name || '—'}</small>
                        </div>
                      </td>
                      <td>
                        <div className="sms-cell">
                          <span>{r.parent_name || '—'}</span>
                          <small>{r.phone ? '+' + r.phone : t('sms_no_phone')}</small>
                        </div>
                      </td>
                      <td style={{ textAlign: 'right' }} className="money">{fmt.format(Math.round(Number(r.debt_amount) || 0))}</td>
                      <td>
                        <div className="sms-cell sms-msg">
                          <span className="chip">{t('sms_lang_' + (r.language || 'uz'))}</span>
                          <small>{r.message}</small>
                          {err && <small className="sms-err">{err}</small>}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <SmsScheduleModal open={schedOpen} onClose={() => setSchedOpen(false)} schedule={schedule} flags={status}/>
      <SmsLogModal open={logOpen} onClose={() => setLogOpen(false)} version={logVersion}/>
    </div>
  );
}

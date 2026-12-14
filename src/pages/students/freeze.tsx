// @ts-nocheck
/*
 * Student freeze ("muzlatish"): modal to freeze, panel with the current / planned freeze and
 * the history, and the "end freeze" modal. Data comes only from the freeze API
 * (shared/api/students.ts); the backend contract is docs/BACKEND_TALABLAR.md §1.
 */
import React from 'react';
import { Icon } from '@/shared/ui/icons';
import { Modal } from '@/shared/ui/modal';
import { DateInput } from '@/shared/ui/date-picker';
import { confirmDialog } from '@/shared/ui/dialogs';
import { Badge } from '@/shared/ui/status';
import { useT } from '@/shared/i18n/lang';
import { fmtDate } from '@/shared/lib/format';
import { apiGetStudentFreezes, apiCreateStudentFreeze, apiEndStudentFreeze, apiCancelStudentFreeze } from '@/shared/api';
import { freezeState, freezeDays, todayISO } from '@/shared/lib/freeze';

const I = Icon;

/** "Muzlatilgan" / "Muzlatish rejalangan" badge for a student row or the profile hero */
export function FreezeBadge({ student, t }) {
  if (!student) return null;
  const today = todayISO();
  const from = student.frozen_from ? String(student.frozen_from).slice(0, 10) : null;
  if (student.is_frozen) {
    const until = student.frozen_until ? fmtDate(student.frozen_until) : t('freeze_until_return');
    return <Badge tone="info" icon={I.Snowflake} title={until}>{t('freeze_badge')}</Badge>;
  }
  if (from && from > today) return <Badge tone="neutral" icon={I.Snowflake} title={fmtDate(from)}>{t('freeze_planned_badge')}</Badge>;
  return null;
}

export function FreezeModal({ studentId, studentName, onClose, onDone }) {
  const { t } = useT();
  const [start, setStart] = React.useState(todayISO());
  const [openEnded, setOpenEnded] = React.useState(false);
  const [end, setEnd] = React.useState('');
  const [reason, setReason] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  const [err, setErr] = React.useState('');
  const days = !openEnded ? freezeDays(start, end) : null;

  async function save() {
    setErr('');
    if (!start) { setErr(t('freeze_err_start')); return; }
    if (!openEnded && !end) { setErr(t('freeze_err_end')); return; }
    if (!openEnded && end < start) { setErr(t('freeze_err_dates')); return; }
    setSaving(true);
    try {
      await apiCreateStudentFreeze(studentId, { start_date: start, end_date: openEnded ? null : end, reason: reason.trim() || null });
      onDone?.(t('freeze_saved'));
    } catch (e) { setErr(e.message); } finally { setSaving(false); }
  }

  return (
    <Modal icon={I.Snowflake} tone="info" size="sm" onClose={() => { if (!saving) onClose(); }}
      title={t('freeze_modal_title')} subtitle={studentName}
      footer={<>
        <button className="btn ghost" onClick={onClose} disabled={saving}>{t('cancel')}</button>
        <button className="btn primary" onClick={save} disabled={saving} data-testid="freeze-save"><I.Snowflake size={15}/> {saving ? t('loading') : t('freeze_save')}</button>
      </>}>
      <p className="muted" style={{ margin: '0 0 14px', fontSize: 13 }}>{t('freeze_modal_sub')}</p>
      <div className="form-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}>
        <div className="field">
          <label>{t('freeze_start')}</label>
          <DateInput value={start} onChange={setStart} />
        </div>
        <div className="field">
          <label>{t('freeze_end')}</label>
          {openEnded
            ? <div className="input" style={{ display: 'flex', alignItems: 'center', color: 'var(--muted)' }}>{t('freeze_until_return')}</div>
            : <DateInput value={end} onChange={setEnd} />}
        </div>
      </div>
      <label className="check" style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '12px 0', fontSize: 13.5, cursor: 'pointer' }}>
        <input type="checkbox" checked={openEnded} onChange={(e) => setOpenEnded(e.target.checked)} data-testid="freeze-open-ended" />
        {t('freeze_open_ended')}
      </label>
      <div className="field">
        <label>{t('freeze_reason')}</label>
        <textarea className="input" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t('freeze_reason_ph')} style={{ resize: 'vertical', minHeight: 60, paddingTop: 10 }} />
      </div>
      <div className="freeze-effects">
        <div className="hd"><I.Info size={15}/> {t('freeze_effects_title')}{days ? <b> · {t('freeze_days').replace('{n}', String(days))}</b> : null}</div>
        <ul>
          <li>{t('freeze_effect_billing')}</li>
          <li>{t('freeze_effect_lists')}</li>
          <li>{t('freeze_effect_history')}</li>
        </ul>
      </div>
      {err && <div className="alert danger" style={{ marginTop: 12 }}>{err}</div>}
    </Modal>
  );
}

function EndFreezeModal({ studentId, freeze, onClose, onDone }) {
  const { t } = useT();
  const [date, setDate] = React.useState(todayISO());
  const [saving, setSaving] = React.useState(false);
  const [err, setErr] = React.useState('');
  async function save() {
    setErr('');
    if (date < String(freeze.start_date).slice(0, 10)) { setErr(t('freeze_err_dates')); return; }
    setSaving(true);
    // resume_date = first active day again; the backend stores end_date = resume_date − 1 (same day as start → the freeze is cancelled)
    try { await apiEndStudentFreeze(studentId, freeze.id, { resume_date: date }); onDone?.(t('freeze_ended')); }
    catch (e) { setErr(e.message); } finally { setSaving(false); }
  }
  return (
    <Modal icon={I.Snowflake} tone="info" size="sm" onClose={() => { if (!saving) onClose(); }} title={t('freeze_end_title')}
      footer={<>
        <button className="btn ghost" onClick={onClose} disabled={saving}>{t('cancel')}</button>
        <button className="btn primary" onClick={save} disabled={saving} data-testid="freeze-end-save"><I.Check size={15}/> {t('freeze_end_action')}</button>
      </>}>
      <p className="muted" style={{ margin: '0 0 14px', fontSize: 13 }}>{t('freeze_end_sub')}</p>
      <div className="field"><label>{t('freeze_end_date')}</label><DateInput value={date} onChange={setDate} /></div>
      {err && <div className="alert danger" style={{ marginTop: 12 }}>{err}</div>}
    </Modal>
  );
}

/** current / planned freeze + history, shown on the profile overview */
export function FreezePanel({ studentId, canEdit, reloadKey, onChanged, onToast }) {
  const { t } = useT();
  const [list, setList] = React.useState(null);
  const [ending, setEnding] = React.useState(null);
  const load = React.useCallback(() => {
    apiGetStudentFreezes(studentId).then((r) => setList(Array.isArray(r?.data) ? r.data : [])).catch(() => setList([]));
  }, [studentId]);
  React.useEffect(() => { load(); }, [load, reloadKey]);
  if (list == null) return null;
  const sorted = [...list].sort((a, b) => String(b.start_date).localeCompare(String(a.start_date)));
  const stateLabel = { planned: t('freeze_state_planned'), active: t('freeze_state_active'), ended: t('freeze_state_ended') };
  const tone = { planned: 'neutral', active: 'info', ended: 'neutral' };

  async function cancel(f) {
    if (!await confirmDialog(t('freeze_cancel_confirm'), { tone: 'info' })) return;
    try { await apiCancelStudentFreeze(studentId, f.id); onToast?.(t('freeze_cancelled')); onChanged ? onChanged() : load(); }
    catch (e) { onToast?.(e.message, 'error'); }
  }

  return (
    <div className="freeze-panel" data-testid="freeze-panel">
      <div className="card-title" style={{ marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}><I.Snowflake size={16}/> {t('freeze_section')}</div>
      {sorted.length === 0 && <div className="muted" style={{ fontSize: 13 }}>{t('freeze_none')}</div>}
      <div className="list-stack">
        {sorted.map((f) => {
          const st = freezeState(f);
          const days = freezeDays(String(f.start_date).slice(0, 10), f.end_date ? String(f.end_date).slice(0, 10) : null);
          return (
            <div key={f.id} className="list-row sl" data-sl={st === 'active' ? 'info' : 'neutral'} data-testid={'freeze-row-' + st}>
              <div className="grow">
                <div className="title" style={{ fontSize: 13.5 }}>
                  {fmtDate(f.start_date)} — {f.end_date ? fmtDate(f.end_date) : t('freeze_until_return')}
                  {days ? <span className="muted" style={{ fontWeight: 600 }}> · {t('freeze_days').replace('{n}', String(days))}</span> : null}
                </div>
                <div className="subtitle">
                  {f.reason || '—'}{f.created_by_name ? ' · ' + t('freeze_by').replace('{name}', f.created_by_name) : ''}
                </div>
              </div>
              <Badge tone={tone[st]} icon={I.Snowflake}>{stateLabel[st]}</Badge>
              {canEdit && st === 'active' && <button className="btn sm" onClick={() => setEnding(f)} data-testid="freeze-end">{t('freeze_end_action')}</button>}
              {canEdit && st === 'planned' && <button className="btn sm ghost" onClick={() => cancel(f)}>{t('freeze_cancel_action')}</button>}
            </div>
          );
        })}
      </div>
      {ending && <EndFreezeModal studentId={studentId} freeze={ending} onClose={() => setEnding(null)}
        onDone={(msg) => { setEnding(null); onToast?.(msg); onChanged ? onChanged() : load(); }} />}
    </div>
  );
}

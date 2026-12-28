// @ts-nocheck
/*
 * Ending a live match whose scoreline has more of our goals than scorers ("+" on the desk, or a score typed
 * when the match was created): the match can't be closed until each of them has a scorer (owner, 2026-12-28).
 */
import React from 'react';
import { Icon } from '@/shared/ui/icons';
import { Modal } from '@/shared/ui/modal';
import { SearchableSelect } from '@/shared/ui/controls';
import { goalPayload, creditGroup, DURATION_MAX, GOAL, OWN_GOAL, OPP_OWN_GOAL } from './lib';
import { BallGlyph, AssistGlyph, Choice, Crest, MinuteInput } from './ui';
import { tr } from './i18n';

const I = Icon;

/** our goals on the scoreboard that have no scorer yet, per side (an external opponent's goals need no name) */
export function missingScorers(m, score) {
  const count = (gid) => m.goals.filter((g) => (creditGroup(m, g) ?? null) === gid).length;
  return {
    h: Math.max(0, (Number(score.home) || 0) - count(m.home_group_id)),
    a: m.is_internal ? Math.max(0, (Number(score.away) || 0) - count(m.away_group_id)) : 0,
  };
}

/** why `id` can't have scored / assisted at `minute` (came on later, went off earlier); null = fine */
export function minuteProblem(subs, id, minute, name) {
  if (!id || minute === '' || minute == null) return null;
  const inn = subs.find((s) => String(s.in_student_id) === String(id)), out = subs.find((s) => String(s.out_student_id) === String(id));
  if (inn?.minute != null && inn.minute > Number(minute)) return tr('{name} {sm}’ da kirgan, gol esa {gm}’ da', { name, sm: inn.minute, gm: minute });
  if (out?.minute != null && out.minute < Number(minute)) return tr('{name} {sm}’ da almashtirilib chiqqan, gol esa {gm}’ da', { name, sm: out.minute, gm: minute });
  return null;
}

/**
 * missing: {h, a} · players: {h: [{student_id, student_name}], a: […]} — everyone who was on the pitch
 * minutes: {h: [..], a: [..]} — when "+" was pressed, to start the row with · onFinish(goals) → Promise<bool>
 */
export function FinishGoals({ m, missing, players, minutes, subs, ownGoals, onFinish, onClose, onEdit }) {
  const [rows, setRows] = React.useState(() => ['h', 'a'].flatMap((side) => Array.from({ length: missing[side] }, (_, i) => ({
    key: side + i, side, kind: GOAL, scorer: '', assist: '', minute: minutes[side][i] ?? '' }))));
  const [busy, setBusy] = React.useState(false);
  const total = rows.length;
  const set = (key, patch) => setRows((p) => p.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const other = (s) => (s === 'h' ? 'a' : 'h');
  const listFor = (r) => players[r.kind === OWN_GOAL ? other(r.side) : r.side];
  const nameOf = (id) => ([...players.h, ...players.a].find((p) => String(p.student_id) === String(id)) || {}).student_name || '';
  const done = (r) => r.kind === OPP_OWN_GOAL || Boolean(r.scorer);
  const problem = (r) => (r.kind === OPP_OWN_GOAL ? null
    : minuteProblem(subs, r.scorer, r.minute, nameOf(r.scorer)) || (r.kind === GOAL ? minuteProblem(subs, r.assist, r.minute, nameOf(r.assist)) : null));
  const filled = rows.filter(done);
  const bad = filled.some(problem);
  const left = total - filled.length;

  async function finish() {
    setBusy(true);
    const ok = await onFinish(filled.map((r) => goalPayload({
      kind: r.kind, student_id: r.scorer ? Number(r.scorer) : null, minute: r.minute === '' ? null : Math.min(DURATION_MAX, Number(r.minute)),
      assist_student_id: r.kind === GOAL && r.assist ? Number(r.assist) : null, group_id: m.home_group_id })));
    setBusy(false);
    if (ok) onClose();
  }

  const teamName = (s) => (s === 'h' ? m.home_group_name : m.away_name);
  const kinds = !ownGoals ? [GOAL] : m.is_internal ? [GOAL, OWN_GOAL] : [GOAL, OPP_OWN_GOAL];
  const kindLabel = (k) => (k === GOAL ? tr('Gol') : k === OWN_GOAL ? tr('Avtogol (o‘z darvozasiga)') : tr('Avtogol (raqib)'));
  return (
    <Modal open onClose={() => { if (!busy) onClose(); }} icon={I.Ball} size="lg" title={tr('Gollarni kim urdi?')}
      subtitle={tr('{n} ta golning muallifi kiritilmagan', { n: total })}
      footer={<>
        <button type="button" className="btn ghost" onClick={onClose} disabled={busy}>{tr('O‘yinga qaytish')}</button>
        <button type="button" className="btn primary" onClick={finish} disabled={busy || bad || left > 0} data-testid="finish-save">
          <I.Check size={15} weight="bold" /> {busy ? tr('Saqlanmoqda') : tr('Saqlash va yakunlash')}</button>
      </>}>
      <div className="nt-fing" data-testid="finish-goals">
        <div className="alert warning" data-testid="finish-rule"><I.AlertTriangle size={16} />
          <span>{tr('Har bir golning muallifi belgilanmaguncha o‘yinni yakunlab bo‘lmaydi. Hisob xato bo‘lsa, o‘yinga qaytib “−” bilan to‘g‘rilang.')}</span></div>
        {['h', 'a'].filter((s) => missing[s] > 0).map((side) => (
          <section key={side}>
            <div className="nt-fing-t"><Crest name={teamName(side)} ours size="xs" /><b>{teamName(side)}</b></div>
            {players[side].length === 0 && <div className="nt-fing-none"><span className="nt-muted">{tr('Maydonda o‘yinchi yo‘q — avval “Tahrirlash”da tarkibni (Asosiy) belgilang.')}</span>
              {onEdit && <button type="button" className="btn sm" onClick={onEdit} data-testid="finish-lineup">{tr('Tarkibni kiritish')}</button>}</div>}
            {rows.filter((r) => r.side === side).map((r, i) => {
              const opts = listFor(r).map((p) => ({ value: String(p.student_id), label: p.student_name }));
              const err = done(r) ? problem(r) : null;
              return (
                <div className={'nt-fing-row' + (err ? ' bad' : done(r) ? ' ok' : '')} key={r.key} data-testid="finish-row">
                  <span className="ix nt-tab"><BallGlyph size={14} />{i + 1}</span>
                  <div className="b">
                    {kinds.length > 1 && <Choice value={r.kind} onChange={(v) => set(r.key, { kind: v, scorer: '', assist: '' })} ariaLabel={tr('Gol turi')} className="nt-gkind"
                      options={kinds.map((k) => ({ value: k, label: kindLabel(k) }))} />}
                    <div className="fs">
                      {r.kind === OPP_OWN_GOAL
                        ? <div className="nt-muted f">{tr('Raqib o‘z darvozasiga urdi — gol {team} hisobiga qo‘shiladi, golchi yozilmaydi.', { team: teamName(side) })}</div>
                        : <div className="f"><label>{r.kind === OWN_GOAL ? tr('Avtogol urgan') : tr('Gol urgan')}</label>
                            <SearchableSelect value={r.scorer} onChange={(v) => set(r.key, { scorer: v, ...(v === r.assist ? { assist: '' } : {}) })} options={opts} placeholder={tr('O‘yinchini tanlang')} /></div>}
                      {r.kind === GOAL && <div className="f"><label><AssistGlyph size={12} /> {tr('Assist')}</label>
                        <SearchableSelect value={r.assist} onChange={(v) => set(r.key, { assist: v })} options={[{ value: '', label: tr('Assist yo‘q') }, ...opts.filter((o) => o.value !== r.scorer)]} placeholder={tr('Ixtiyoriy')} /></div>}
                      <div className="f mi"><label>{tr('Daqiqa')}</label><MinuteInput max={DURATION_MAX} value={r.minute} onChange={(v) => set(r.key, { minute: v })} /></div>
                    </div>
                    {err && <div className="er" role="alert">{err}</div>}
                  </div>
                </div>
              );
            })}
          </section>
        ))}
      </div>
    </Modal>
  );
}

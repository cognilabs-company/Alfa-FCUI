// @ts-nocheck
/* Match detail — scoreboard, 0'–90' timeline, formation pitch, events, live desk. */
import React from 'react';
import { Icon } from '@/shared/ui/icons';
import { apiUpdatePerformanceMatch, apiPatchPerformanceMatchState } from '@/shared/api';
import { useGroupRosterQuery } from '@/features/performance-table/model/use-performance-table';
import { SearchableSelect } from '@/shared/ui/controls';
import { notify } from '@/shared/ui/dialogs';
import { outcome, outWord, fmtLong, scorersOf, matchEvents, toPayload, surname } from './lib';
import { Nb, Crest, StatusChip, LiveDot, BallGlyph, AssistGlyph, SubGlyph } from './ui';
import { Lineup, useShapes } from './pitch/Pitch';

const I = Icon;

export function MatchDetail({ m, groups, onBack, onEdit, onDelete, onChanged }) {
  const isLive = m.status === 'live';
  const sched = m.status === 'scheduled';
  const o = outcome(m.home_score, m.away_score);
  const homeId = m.home_group_id;
  const awayId = m.is_internal ? m.away_group_id : null;
  const events = matchEvents(m);
  const shapesState = useShapes(m);

  return (
    <div className="nt-detail">
      <div className="nt-subhead">
        <button className="nt-back" onClick={onBack}><I.ChevronLeft size={16} /> Natijalar</button>
        <span className="sp" />
        <button className="btn" onClick={onEdit}><I.Edit size={15} /> <span className="lbl">Tahrirlash</span></button>
        <button className="btn ghost danger-ghost nt-del" onClick={onDelete} aria-label="O‘chirish" title="O‘chirish"><I.Trash2 size={15} /> <span className="lbl">O‘chirish</span></button>
      </div>

      <section className={'nt-score' + (isLive ? ' live' : '') + (o && !isLive && !sched && !m.is_internal ? ' res-' + o.toLowerCase() : '')}>
        <span className="nt-score-bg" aria-hidden="true" />
        <div className="nt-score-meta">
          <StatusChip m={m} />
          {m.is_internal && <span className="nt-chip int">Ichki o‘yin</span>}
          {m.tour_label && <span className="t">{m.tour_label}</span>}
          {m.match_date && <span className="t">{fmtLong(m.match_date)}</span>}
        </div>
        <div className="nt-score-grid">
          <ScoreSide name={m.home_group_name} ours scorers={scorersOf(m, homeId)} />
          <div className="nt-score-mid">
            <div className="nums nt-tab" aria-label={sched ? 'Hisob yo‘q' : `${m.home_score ?? 0} : ${m.away_score ?? 0}`}>
              <span className="n">{sched ? '–' : m.home_score ?? 0}</span>
              <span className="sep" aria-hidden="true" />
              <span className="n">{sched ? '–' : m.away_score ?? 0}</span>
            </div>
            {isLive && <div className="state live"><LiveDot /> <b className="nt-tab">{m.live_minute ?? 0}’</b></div>}
            {!isLive && !sched && o && (m.is_internal
              ? <div className="state">{o === 'D' ? 'Durang' : `${o === 'W' ? m.home_group_name : m.away_name} g‘olib`}</div>
              : <div className={'state ' + o.toLowerCase()}>{outWord(o)}</div>)}
            {sched && <div className="state">O‘yin kutilmoqda</div>}
          </div>
          <ScoreSide name={m.away_name} ours={m.is_internal} scorers={m.is_internal ? scorersOf(m, awayId) : []}
            oppGoals={!m.is_internal ? (m.away_score ?? 0) : 0} right />
        </div>
      </section>

      {isLive ? <LiveDesk m={m} onChanged={onChanged} /> : (sched ? <StartLive m={m} onChanged={onChanged} /> : null)}

      {events.some((e) => e.min != null) && <Timeline m={m} events={events} />}

      <Lineup m={m} shapesState={shapesState} />

      <div className={'nt-detail-foot' + (m.is_internal ? ' two' : '')}>
        {events.length > 0 && <EventList m={m} events={events} />}
        {m.is_internal && <MatchStats m={m} homeId={homeId} awayId={awayId} />}
      </div>
    </div>
  );
}

function ScoreSide({ name, ours, scorers, oppGoals = 0, right = false }) {
  return (
    <div className={'nt-score-side' + (right ? ' r' : '')}>
      <Crest name={name} ours={ours} size="lg" />
      <div className="nm" title={name || ''}>{name ? <Nb text={name} /> : '—'}</div>
      {(scorers.length > 0 || oppGoals > 0) && (
        <ul className="sc">
          {scorers.map((s, i) => (
            <li key={i}><span className="full">{s.name}</span><span className="short">{surname(s.name)}</span>{s.minute != null && <b className="nt-tab">{s.minute}’</b>}</li>
          ))}
          {oppGoals > 0 && <li><span>{oppGoals} gol</span></li>}
        </ul>
      )}
    </div>
  );
}

/* ============================ TIMELINE ============================ */
function Timeline({ m, events }) {
  const timed = events.filter((e) => e.min != null);
  const maxMin = Math.max(90, m.status === 'live' ? (m.live_minute ?? 0) : 0, ...timed.map((e) => e.min));
  const span = maxMin > 90 ? Math.ceil(maxMin / 5) * 5 : 90;
  const pos = (v) => Math.max(0, Math.min(100, (v / span) * 100));
  // nudge markers that would overlap on the same side onto a second row
  const placed = [];
  ['h', 'a'].forEach((side) => {
    let last = -99, row = 0;
    timed.filter((e) => e.side === side).forEach((e) => {
      const p = pos(e.min);
      row = p - last < 4.2 ? (row + 1) % 2 : 0;
      last = p;
      placed.push({ ...e, p, row });
    });
  });
  const ticks = [0, 15, 30, 45, 60, 75, 90].concat(span > 90 ? [span] : []);
  const liveAt = m.status === 'live' && m.live_minute != null ? pos(m.live_minute) : null;
  const awayName = m.away_name || 'Raqib';

  return (
    <section className="nt-card nt-tl">
      <header className="nt-card-h">
        <div className="t"><span className="nt-kicker">Xronologiya</span><h3>0–{span}’ daqiqa</h3></div>
        <div className="nt-legend"><span><BallGlyph size={13} /> gol</span><span><SubGlyph size={13} /> almashtirish</span></div>
      </header>
      <div className="nt-tl-stage">
        <div className="nt-tl-team h"><Crest name={m.home_group_name} ours size="xs" /><span>{m.home_group_name}</span></div>
        <div className="nt-tl-band">
          <div className="nt-tl-axis">
            {liveAt != null && <span className="live" style={{ width: liveAt + '%' }} />}
            {ticks.map((t) => <span key={t} className={'tick' + (t === 45 ? ' ht' : '') + (t % 30 === 15 && t !== 45 ? ' minor' : '')} style={{ left: pos(t) + '%' }}><em>{t === 45 ? 'TA' : t + '’'}</em></span>)}
          </div>
          {placed.map((e) => (
            <button key={e.key} type="button" className={'nt-tl-mk ' + e.side + ' ' + e.type + ' r' + e.row + (e.p < 10 ? ' le' : e.p > 90 ? ' re' : '')}
              style={{ left: e.p + '%', '--d': `${200 + e.p * 9}ms` }}
              aria-label={e.type === 'goal' ? `${e.min}’ gol: ${e.name}${e.assist ? ', assist: ' + e.assist : ''}` : `${e.min}’ almashtirish: ${e.inn} kirdi, ${e.out} chiqdi`}>
              <span className="stem" />
              <span className="hd">{e.type === 'goal' ? <BallGlyph size={13} /> : <SubGlyph size={13} />}</span>
              {e.type === 'goal' && <span className="mn nt-tab" aria-hidden="true">{e.min}’</span>}
              <span className="tip">
                {e.type === 'goal'
                  ? <><b className="k nt-tab">Gol · {e.min}’</b><span className="who">{e.name}</span>{e.assist && <span className="as">Assist: {e.assist}</span>}</>
                  : <><b className="k nt-tab">Almashtirish · {e.min}’</b><span className="in">↑ {e.inn}</span><span className="out">↓ {e.out}</span></>}
              </span>
            </button>
          ))}
        </div>
        <div className="nt-tl-team a"><Crest name={awayName} ours={m.is_internal} size="xs" /><span>{awayName}</span></div>
      </div>
    </section>
  );
}

/* ============================ EVENT LIST ============================ */
function EventList({ m, events }) {
  const untimed = events.some((e) => e.min == null);
  return (
    <section className="nt-card nt-events">
      <header className="nt-card-h"><div className="t"><span className="nt-kicker">Voqealar</span><h3>O‘yin bayoni</h3></div></header>
      <ol className="nt-ev">
        {events.map((e, i) => (
          <li key={e.key} className={'nt-ev-row ' + e.side + ' ' + e.type} style={{ '--i': i }}>
            <span className="mn nt-tab">{e.min != null ? `${e.min}’` : '—'}</span>
            <span className="ic">{e.type === 'goal' ? <BallGlyph size={14} /> : <SubGlyph size={14} />}</span>
            <span className="tx">
              {e.type === 'goal'
                ? <><b>{e.opp ? 'Raqib goli' : e.name}</b>{e.assist ? <em><AssistGlyph size={12} /> {e.assist}</em> : e.opp ? <em>{e.name}</em> : null}</>
                : <><b className="in">↑ {e.inn}</b><em className="out">↓ {e.out}</em></>}
            </span>
            <Crest name={e.side === 'h' ? m.home_group_name : (m.away_name || 'Raqib')} ours={e.side === 'h' || m.is_internal} size="xs" />
          </li>
        ))}
      </ol>
      {untimed && <p className="nt-fine">Daqiqasi kiritilmagan voqealar “—” bilan ko‘rsatilgan.</p>}
    </section>
  );
}

/* ============================ COMPARISON (internal) ============================ */
function MatchStats({ m, homeId, awayId }) {
  const cnt = (arr, gid, f = () => true) => arr.filter((x) => x.group_id === gid && f(x)).length;
  const rows = [
    { k: 'Gollar', h: m.home_score ?? 0, a: m.away_score ?? 0 },
    { k: 'Assistlar', h: cnt(m.goals, homeId, (g) => g.assist_student_id), a: cnt(m.goals, awayId, (g) => g.assist_student_id) },
    { k: 'Almashtirishlar', h: cnt(m.subs, homeId), a: cnt(m.subs, awayId) },
    { k: 'Asosiy tarkib', h: cnt(m.participations, homeId, (p) => p.status === 'start'), a: cnt(m.participations, awayId, (p) => p.status === 'start') },
  ];
  return (
    <section className="nt-card nt-cmp">
      <header className="nt-card-h"><div className="t"><span className="nt-kicker">Taqqoslash</span><h3>O‘yin ko‘rsatkichlari</h3></div></header>
      <div className="nt-cmp-head">
        <span><Crest name={m.home_group_name} ours size="xs" /> <b title={m.home_group_name}>{m.home_group_name}</b></span>
        <span><b title={m.away_name}>{m.away_name}</b> <Crest name={m.away_name} ours size="xs" /></span>
      </div>
      {rows.map((r, i) => {
        const tot = (r.h + r.a) || 1;
        return (
          <div className={'nt-cmp-row' + (r.h === r.a ? '' : r.h > r.a ? ' h' : ' a')} key={i} style={{ '--i': i }}>
            <b className="hv nt-tab">{r.h}</b>
            <div className="mid">
              <div className="lbl">{r.k}</div>
              <div className="bar"><span className="h" style={{ '--w': r.h / tot }} /><span className="a" style={{ '--w': r.a / tot }} /></div>
            </div>
            <b className="av nt-tab">{r.a}</b>
          </div>
        );
      })}
    </section>
  );
}

/* ============================ LIVE ============================ */
function StartLive({ m, onChanged }) {
  const [busy, setBusy] = React.useState(false);
  async function go() {
    setBusy(true);
    try { await apiPatchPerformanceMatchState(m.id, { status: 'live', live_minute: m.live_minute ?? 0 }); onChanged(); }
    catch (e) { notify.error(e.message || 'Xatolik'); } finally { setBusy(false); }
  }
  return (
    <section className="nt-card nt-startlive">
      <span className="ic"><I.Clock size={20} /></span>
      <div className="t"><b>Bu o‘yin rejalashtirilgan</b><span>Hakam hushtagi chalinganda jonli boshqaruvni yoqing.</span></div>
      <button className="btn primary" onClick={go} disabled={busy}><LiveDot /> Jonli boshlash</button>
    </section>
  );
}

function LiveDesk({ m, onChanged }) {
  const [minute, setMinute] = React.useState(m.live_minute ?? 0);
  const [busy, setBusy] = React.useState(false);
  const [pick, setPick] = React.useState(null);   // {kind:'goal'|'sub', side:'h'|'a'}
  React.useEffect(() => { setMinute(m.live_minute ?? 0); }, [m.live_minute]);

  const homeId = m.home_group_id, awayId = m.away_group_id;
  const sideGroup = (s) => (s === 'h' ? homeId : awayId);
  const lineup = (gid) => m.participations.filter((p) => p.group_id === gid);

  // full group rosters, so anyone not on the field can be brought on
  const rosterHome = useGroupRosterQuery(homeId, m.season_year, Boolean(homeId));
  const rosterAway = useGroupRosterQuery(awayId, m.season_year, Boolean(awayId) && m.is_internal);
  const rosterOf = (gid) => (gid === homeId ? (rosterHome.data || []) : gid === awayId ? (rosterAway.data || []) : []);

  // currently on the field: started-and-not-subbed-out, plus benchers who were subbed in
  const onField = (gid) => {
    const subbedOut = new Set(m.subs.filter((s) => s.group_id === gid).map((s) => s.out_student_id));
    const subbedIn = new Set(m.subs.filter((s) => s.group_id === gid).map((s) => s.in_student_id));
    return lineup(gid).filter((p) => (p.status === 'start' && !subbedOut.has(p.student_id)) || (p.status === 'sub' && subbedIn.has(p.student_id)));
  };
  // candidates to come IN = whole roster minus those on the field and those already subbed off
  const inCandidates = (gid) => {
    const field = new Set(onField(gid).map((p) => p.student_id));
    const subbedOut = new Set(m.subs.filter((s) => s.group_id === gid).map((s) => s.out_student_id));
    const nameFromPart = {};
    lineup(gid).forEach((p) => { nameFromPart[p.student_id] = p.student_name; });
    return rosterOf(gid)
      .filter((r) => !field.has(r.student_id) && !subbedOut.has(r.student_id))
      .map((r) => ({ student_id: r.student_id, student_name: r.student_name || nameFromPart[r.student_id] || '—' }));
  };

  async function patch(data) { setBusy(true); try { await apiPatchPerformanceMatchState(m.id, data); onChanged(); } catch (e) { notify.error(e.message || 'Xatolik'); } finally { setBusy(false); } }
  async function put(payload) { setBusy(true); try { await apiUpdatePerformanceMatch(m.id, payload); onChanged(); setPick(null); } catch (e) { notify.error(e.message || 'Xatolik'); } finally { setBusy(false); } }

  function setMin(v) { const n = Math.max(0, Math.min(130, v)); setMinute(n); patch({ live_minute: n }); }

  async function addGoal(side, studentId, assistId) {
    const p = toPayload(m); p.live_minute = minute;
    if (side === 'h') p.home_score = (m.home_score ?? 0) + 1; else p.away_score = (m.away_score ?? 0) + 1;
    if (studentId) p.goals = [...p.goals, { student_id: Number(studentId), minute, assist_student_id: assistId ? Number(assistId) : null }];
    await put(p);
  }
  async function oppGoal() { await patch({ away_score: (m.away_score ?? 0) + 1 }); }
  async function addSub(side, outId, inId) {
    const p = toPayload(m); p.live_minute = minute;
    p.subs = [...p.subs, { out_student_id: Number(outId), in_student_id: Number(inId), minute }];
    // the incoming player must exist in the lineup (as 'sub') so they count as on-field afterwards
    if (!p.participations.some((pp) => pp.student_id === Number(inId))) {
      p.participations = [...p.participations, { student_id: Number(inId), status: 'sub' }];
    }
    await put(p);
  }
  async function finish() { await patch({ status: 'finished', live_minute: minute }); }

  const sideBlock = (side) => {
    const isH = side === 'h';
    const name = isH ? m.home_group_name : m.away_name;
    const score = isH ? (m.home_score ?? 0) : (m.away_score ?? 0);
    const on = pick && pick.side === side;
    return (
      <div className={'nt-desk-side ' + side + (on ? ' on' : '')}>
        <div className="id"><Crest name={name} ours={isH || m.is_internal} size="sm" /><b title={name}>{name}</b></div>
        <div className="sc nt-tab" key={score}>{score}</div>
        <div className="acts">
          {(isH || m.is_internal)
            ? <>
                <button className={'nt-desk-btn' + (on && pick.kind === 'goal' ? ' act' : '')} onClick={() => setPick({ kind: 'goal', side })} disabled={busy}><BallGlyph size={15} /> Gol</button>
                <button className={'nt-desk-btn' + (on && pick.kind === 'sub' ? ' act' : '')} onClick={() => setPick({ kind: 'sub', side })} disabled={busy}><SubGlyph size={15} /> Almashtirish</button>
              </>
            : <button className="nt-desk-btn" onClick={oppGoal} disabled={busy}><BallGlyph size={15} /> Raqib goli</button>}
        </div>
      </div>
    );
  };

  return (
    <section className="nt-card nt-desk">
      <header className="nt-desk-h">
        <span className="nt-chip live"><LiveDot />Jonli boshqaruv</span>
        <span className="hint">Har bir o‘zgarish darhol saqlanadi</span>
        {busy && <span className="nt-desk-busy"><i />Saqlanmoqda</span>}
      </header>
      <div className="nt-desk-grid">
        {sideBlock('h')}
        <div className="nt-desk-clock">
          <span className="k">Daqiqa</span>
          <div className="row">
            <button className="nt-step" onClick={() => setMin(minute - 1)} disabled={busy} aria-label="Bir daqiqa kamaytirish">−</button>
            <b className="v nt-tab">{minute}’</b>
            <button className="nt-step" onClick={() => setMin(minute + 1)} disabled={busy} aria-label="Bir daqiqa oshirish">+</button>
          </div>
          <div className="prog" aria-hidden="true"><span style={{ '--w': Math.min(1, minute / 90) }} /><i style={{ left: '50%' }} /></div>
        </div>
        {sideBlock('a')}
      </div>

      {pick && pick.kind === 'goal' && (
        <GoalPick key={'g' + pick.side} side={pick.side} team={pick.side === 'h' ? m.home_group_name : m.away_name} minute={minute}
          onField={onField(sideGroup(pick.side))} onAdd={addGoal} onCancel={() => setPick(null)} busy={busy} />
      )}
      {pick && pick.kind === 'sub' && (
        <SubPick key={'s' + pick.side} side={pick.side} team={pick.side === 'h' ? m.home_group_name : m.away_name} minute={minute}
          onField={onField(sideGroup(pick.side))} bench={inCandidates(sideGroup(pick.side))} onAdd={addSub} onCancel={() => setPick(null)} busy={busy} />
      )}

      <div className="nt-desk-foot">
        <button className="btn primary nt-finish" onClick={finish} disabled={busy}><I.Check size={16} weight="bold" /> O‘yinni yakunlash</button>
      </div>
    </section>
  );
}

function GoalPick({ side, team, minute, onField, onAdd, onCancel, busy }) {
  const [scorer, setScorer] = React.useState('');
  const [assist, setAssist] = React.useState('');
  const opts = onField.map((p) => ({ value: String(p.student_id), label: p.student_name }));
  return (
    <div className="nt-pick">
      <div className="nt-pick-h"><BallGlyph size={15} /> <b className="nt-tab">Gol · {minute}’</b><span>{team}</span></div>
      <div className="nt-pick-row">
        <div className="f"><label>Gol urgan</label><SearchableSelect value={scorer} onChange={setScorer} options={opts} placeholder="O‘yinchini tanlang" /></div>
        <div className="f"><label>Assist</label><SearchableSelect value={assist} onChange={setAssist} options={[{ value: '', label: 'Assist yo‘q' }, ...opts.filter((o) => o.value !== scorer)]} placeholder="Ixtiyoriy" /></div>
      </div>
      <div className="nt-pick-acts">
        <button className="btn ghost" onClick={onCancel} disabled={busy}>Bekor</button>
        <button className="btn primary" onClick={() => onAdd(side, scorer, assist)} disabled={busy || !scorer}><I.Check size={15} /> Golni qo‘shish</button>
      </div>
    </div>
  );
}

function SubPick({ side, team, minute, onField, bench, onAdd, onCancel, busy }) {
  const [out, setOut] = React.useState('');
  const [inn, setInn] = React.useState('');
  const outOpts = onField.map((p) => ({ value: String(p.student_id), label: p.student_name }));
  const inOpts = bench.map((p) => ({ value: String(p.student_id), label: p.student_name }));
  return (
    <div className="nt-pick">
      <div className="nt-pick-h"><SubGlyph size={15} /> <b className="nt-tab">Almashtirish · {minute}’</b><span>{team}</span></div>
      <div className="nt-pick-row">
        <div className="f"><label className="out">↓ Maydondan chiqdi</label><SearchableSelect value={out} onChange={setOut} options={outOpts} placeholder="O‘yinchini tanlang" /></div>
        <div className="f"><label className="in">↑ Maydonga kirdi</label><SearchableSelect value={inn} onChange={setInn} options={inOpts} placeholder="O‘yinchini tanlang" /></div>
      </div>
      {inOpts.length === 0 && <div className="nt-muted">Kiritish uchun o‘yinchi yo‘q (hamma maydonda).</div>}
      <div className="nt-pick-acts">
        <button className="btn ghost" onClick={onCancel} disabled={busy}>Bekor</button>
        <button className="btn primary" onClick={() => onAdd(side, out, inn)} disabled={busy || !out || !inn}><I.Check size={15} /> Almashtirish</button>
      </div>
    </div>
  );
}

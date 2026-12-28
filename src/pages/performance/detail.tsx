// @ts-nocheck
/* Match detail — scoreboard, live desk, timeline over the real match length, events, line-ups. */
import React from 'react';
import { Icon } from '@/shared/ui/icons';
import { apiUpdatePerformanceMatch, apiPatchPerformanceMatchState } from '@/shared/api';
import { useGroupRosterQuery } from '@/features/performance-table/model/use-performance-table';
import { SearchableSelect } from '@/shared/ui/controls';
import { notify } from '@/shared/ui/dialogs';
import { outcome, outWord, fmtLong, scorersOf, matchEvents, toPayload, surname, sideList, creditGroup, goalPayload, GOAL, OWN_GOAL, OPP_OWN_GOAL, matchDuration, storedDuration, apiHasDuration, timelineSpan, DURATION_MAX } from './lib';
import { CardHead, Choice, Nb, Crest, StatusChip, LiveDot, BallGlyph, AssistGlyph, SubGlyph } from './ui';
import { FinishGoals, missingScorers } from './finish-goals';
import { tr } from './i18n';

const I = Icon;

export function MatchDetail({ m, groups, ownGoals = false, readOnly = false, onBack, onEdit, onDelete, onChanged }) {
  const isLive = m.status === 'live';
  const sched = m.status === 'scheduled';
  const o = outcome(m.home_score, m.away_score);
  const homeId = m.home_group_id;
  const awayId = m.is_internal ? m.away_group_id : null;
  const events = matchEvents(m);
  // external opponent: only our players' own goals have a name; the rest is a bare count
  const awayScorers = scorersOf(m, m.is_internal ? awayId : null);

  return (
    <div className="nt-detail">
      <div className="nt-subhead">
        <button className="nt-back" onClick={onBack}><I.ChevronLeft size={16} /> {tr('O‘yinlar')}</button>
        <span className="sp" />
        {readOnly
          ? <span className="nt-viewonly" data-testid="match-view-only"><I.Eye size={15} /> {tr('Boshqa trener guruhi bilan o‘yin — faqat ko‘rish')}</span>
          : <>
            <button className="btn" onClick={onEdit}><I.Edit size={15} /> <span className="lbl">{tr('Tahrirlash')}</span></button>
            <button className="btn ghost danger-ghost nt-del" onClick={onDelete} aria-label={tr('O‘chirish')} title={tr('O‘chirish')}><I.Trash2 size={15} /> <span className="lbl">{tr('O‘chirish')}</span></button>
          </>}
      </div>

      <section className={'nt-score' + (isLive ? ' live' : '') + (o && !isLive && !sched && !m.is_internal ? ' res-' + o.toLowerCase() : '')}>
        <span className="nt-score-bg" aria-hidden="true" />
        <div className="nt-score-meta">
          <StatusChip m={m} />
          {m.is_internal && <span className="nt-chip int">{tr('Ichki o‘yin')}</span>}
          {m.tracking_mode === 'simple' && <span className="nt-chip simple" title={tr('Zamenasiz: faqat kelmaganlar va gollar kiritilgan')}><BallGlyph size={12} /> {tr('Oddiy o‘yin')}</span>}
          {m.tour_label && <span className="t">{m.tour_label}</span>}
          {m.match_date && <span className="t">{fmtLong(m.match_date)}</span>}
        </div>
        <div className="nt-score-grid">
          <ScoreSide name={m.home_group_name} ours scorers={scorersOf(m, homeId)} />
          <div className="nt-score-mid">
            <div className="nums nt-tab" aria-label={sched ? tr('Hisob yo‘q') : `${m.home_score ?? 0} : ${m.away_score ?? 0}`}>
              <span className="n">{sched ? '–' : m.home_score ?? 0}</span>
              <span className="sep" aria-hidden="true" />
              <span className="n">{sched ? '–' : m.away_score ?? 0}</span>
            </div>
            {isLive && <div className="state live"><LiveDot /> <b className="nt-tab">{m.live_minute ?? 0}’</b></div>}
            {!isLive && !sched && o && (m.is_internal
              ? <div className="state">{o === 'D' ? tr('Durang') : tr('{name} g‘olib', { name: o === 'W' ? m.home_group_name : m.away_name })}</div>
              : <div className={'state ' + o.toLowerCase()}>{outWord(o)}</div>)}
            {sched && <div className="state">{tr('O‘yin kutilmoqda')}</div>}
          </div>
          <ScoreSide name={m.away_name} ours={m.is_internal} scorers={awayScorers}
            oppGoals={!m.is_internal ? Math.max(0, (m.away_score ?? 0) - awayScorers.length) : 0} right />
        </div>
      </section>

      {readOnly ? null : isLive ? <LiveDesk m={m} onChanged={onChanged} ownGoals={ownGoals} onEdit={onEdit} /> : (sched ? <StartLive m={m} onChanged={onChanged} /> : null)}

      {events.some((e) => e.min != null) && <Timeline m={m} events={events} />}

      <LineupCard m={m} />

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
            <li key={i} className={s.own ? 'own' : ''}><span className="full">{s.name}</span><span className="short">{s.own ? s.name : surname(s.name)}</span>{s.minute != null && <b className="nt-tab">{s.minute}’</b>}</li>
          ))}
          {oppGoals > 0 && <li><span>{tr('{n} gol', { n: oppGoals })}</span></li>}
        </ul>
      )}
    </div>
  );
}

/* ============================ TIMELINE ============================ */
/** axis ticks for a match of `span` minutes; the half-time mark sits at half of the real duration */
const tickStep = (span) => (span <= 30 ? 5 : span <= 60 ? 10 : span <= 120 ? 15 : 30);
export function axisTicks(span, half) {
  const step = tickStep(span);
  const t = [];
  for (let v = 0; v < span; v += step) if (span - v >= step * 0.5 || v === 0) t.push(v);
  t.push(span);
  if (half > 0 && half < span && !t.includes(half)) { t.push(half); t.sort((x, y) => x - y); }
  // drop a regular tick that would collide with the half-time label
  return t.filter((v) => v === half || v === 0 || v === span || Math.abs(v - half) >= step * 0.5);
}

function Timeline({ m, events }) {
  const timed = events.filter((e) => e.min != null);
  const span = timelineSpan(m);
  const duration = matchDuration(m);
  const half = Math.round(duration / 2);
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
  const ticks = axisTicks(span, half);
  // half time on the regular grid (40' → 20') keeps its number; otherwise it reads "TA"
  const htOnGrid = half % tickStep(span) === 0;
  const liveAt = m.status === 'live' && m.live_minute != null ? pos(m.live_minute) : null;
  const awayName = m.away_name || tr('Raqib');
  const known = storedDuration(m) != null;

  return (
    <section className="nt-card nt-tl">
      <header className="nt-card-h">
        <div className="nt-ch"><span className="nt-ch-ic blue" aria-hidden="true"><I.Timer size={18} weight="duotone" /></span>
        <div className="t"><span className="nt-kicker">{tr('Xronologiya')}</span><h3 className="nt-tab" data-testid="tl-span">{tr('0–{n}’ daqiqa', { n: span })}</h3>
          <span className={'nt-tl-dur nt-tab' + (known ? '' : ' def')} data-testid="tl-duration"><I.Timer size={13} /> {known ? tr('O‘yin davomiyligi: {n} daqiqa', { n: duration }) : tr('Davomiylik kiritilmagan — 90 daqiqa deb olindi')}</span></div></div>
        <div className="nt-legend"><span><BallGlyph size={13} /> {tr('gol')}</span>{m.tracking_mode !== 'simple' && <span><SubGlyph size={13} /> {tr('almashtirish')}</span>}</div>
      </header>
      <div className="nt-tl-stage">
        <div className="nt-tl-team h"><Crest name={m.home_group_name} ours size="xs" /><span>{m.home_group_name}</span></div>
        <div className="nt-tl-band">
          <div className="nt-tl-axis">
            {liveAt != null && <span className="live" style={{ width: liveAt + '%' }} />}
            {ticks.map((t) => <span key={t} className={'tick' + (t === half ? ' ht' : '')} style={{ left: pos(t) + '%' }}><em title={t === half ? tr('Tanaffus') : undefined}>{t === half && !htOnGrid ? tr('TA') : t + '’'}</em></span>)}
          </div>
          {placed.map((e) => (
            <button key={e.key} type="button" className={'nt-tl-mk ' + e.side + ' ' + e.type + ' r' + e.row + (e.p < 10 ? ' le' : e.p > 90 ? ' re' : '')}
              style={{ left: e.p + '%', '--d': `${200 + e.p * 9}ms` }}
              aria-label={e.type === 'goal' ? tr('{m}’ gol: {name}', { m: e.min, name: e.name }) + (e.assist ? tr(', assist: {name}', { name: e.assist }) : '') : tr('{m}’ almashtirish: {inn} kirdi, {out} chiqdi', { m: e.min, inn: e.inn, out: e.out })}>
              <span className="stem" />
              <span className="hd">{e.type === 'goal' ? <BallGlyph size={13} /> : <SubGlyph size={13} />}</span>
              {e.type === 'goal' && <span className="mn nt-tab" aria-hidden="true">{e.min}’</span>}
              <span className="tip">
                {e.type === 'goal'
                  ? <><b className="k nt-tab">{tr('Gol · {m}’', { m: e.min })}</b><span className="who">{e.name}</span>{e.assist && <span className="as">{tr('Assist: {name}', { name: e.assist })}</span>}</>
                  : <><b className="k nt-tab">{tr('Almashtirish · {m}’', { m: e.min })}</b><span className="in">↑ {e.inn}</span><span className="out">↓ {e.out}</span></>}
              </span>
            </button>
          ))}
        </div>
        <div className="nt-tl-team a"><Crest name={awayName} ours={m.is_internal} size="xs" /><span>{awayName}</span></div>
      </div>
    </section>
  );
}

/* ============================ LINE-UPS (plain lists) ============================ */
function LineupCard({ m }) {
  const teams = [{ gid: m.home_group_id, name: m.home_group_name }];
  if (m.is_internal) teams.push({ gid: m.away_group_id, name: m.away_name });
  const withData = teams.map((t) => ({ ...t, L: sideList(m, t.gid) })).filter((t) => t.L.start.length + t.L.sub.length > 0);
  if (!withData.length) return null;
  const Row = ({ p, L, bench }) => {
    const g = L.goalsBy[p.student_id] || 0, a = L.assistBy[p.student_id] || 0;
    const outAt = L.subOut[p.student_id], inAt = L.subIn[p.student_id];
    return (
      <li className={bench && inAt === undefined ? 'idle' : ''}>
        <span className="nm" title={p.student_name}>{p.student_name}</span>
        <span className="mk nt-tab">
          {g > 0 && <b className="g" title={tr('{n} gol', { n: g })}><BallGlyph size={11} />{g > 1 ? g : ''}</b>}
          {a > 0 && <b className="a" title={tr('Assistlar') + ': ' + a}><AssistGlyph size={11} />{a > 1 ? a : ''}</b>}
          {outAt !== undefined && <b className="o">↓{outAt != null ? ` ${outAt}’` : ''}</b>}
          {inAt !== undefined && <b className="i">↑{inAt != null ? ` ${inAt}’` : ''}</b>}
        </span>
      </li>
    );
  };
  return (
    <section className={'nt-card nt-lu' + (withData.length > 1 ? ' two' : '')}>
      <CardHead icon={I.Users} tone="green" k={tr('Tarkib')} title={tr('O‘yin tarkibi')} />
      <div className="nt-lu-body">
        {withData.map((t) => (
          <div className="nt-lu-team" key={t.gid}>
            <div className="nt-lu-h"><Crest name={t.name} ours size="sm" /><b title={t.name}>{t.name}</b>
              <span className="cnt nt-tab">{m.tracking_mode === 'simple' ? tr('{n} o‘ynadi', { n: t.L.start.length }) : <>{tr('{n} asosiy', { n: t.L.start.length })} · {tr('{n} zaxira', { n: t.L.sub.length })}</>}</span></div>
            <div className="nt-lu-cols">
              <div><div className="k">{tr('Asosiy tarkib')}</div><ul>{t.L.start.map((p) => <Row key={p.student_id} p={p} L={t.L} />)}</ul></div>
              {t.L.sub.length > 0 && <div><div className="k">{tr('Zaxira')}</div><ul>{t.L.sub.map((p) => <Row key={p.student_id} p={p} L={t.L} bench />)}</ul></div>}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ============================ EVENT LIST ============================ */
function EventList({ m, events }) {
  const untimed = events.some((e) => e.min == null);
  return (
    <section className="nt-card nt-events">
      <CardHead icon={I.ListChecks} tone="hot" k={tr('Voqealar')} title={tr('O‘yin bayoni')} />
      <ol className="nt-ev">
        {events.map((e, i) => (
          <li key={e.key} className={'nt-ev-row ' + e.side + ' ' + e.type} style={{ '--i': i }}>
            <span className="mn nt-tab">{e.min != null ? `${e.min}’` : '—'}</span>
            <span className="ic">{e.type === 'goal' ? <BallGlyph size={14} /> : <SubGlyph size={14} />}</span>
            <span className="tx">
              {e.type === 'goal'
                ? <><b className={e.own ? 'own' : ''}>{e.opp ? tr('Raqib goli') : e.name}</b>{e.assist ? <em><AssistGlyph size={12} /> {e.assist}</em> : e.opp ? <em>{e.name}</em> : null}</>
                : <><b className="in">↑ {e.inn}</b><em className="out">↓ {e.out}</em></>}
            </span>
            <Crest name={e.side === 'h' ? m.home_group_name : (m.away_name || tr('Raqib'))} ours={e.side === 'h' || m.is_internal} size="xs" />
          </li>
        ))}
      </ol>
      {untimed && <p className="nt-fine">{tr('Daqiqasi kiritilmagan voqealar “—” bilan ko‘rsatilgan.')}</p>}
    </section>
  );
}

/* ============================ COMPARISON (internal) ============================ */
function MatchStats({ m, homeId, awayId }) {
  const cnt = (arr, gid, f = () => true) => arr.filter((x) => x.group_id === gid && f(x)).length;
  const rows = [
    { k: tr('Gollar'), h: m.home_score ?? 0, a: m.away_score ?? 0 },
    { k: tr('Assistlar'), h: cnt(m.goals, homeId, (g) => g.assist_student_id), a: cnt(m.goals, awayId, (g) => g.assist_student_id) },
    ...(m.tracking_mode === 'simple' ? [] : [{ k: tr('Almashtirishlar'), h: cnt(m.subs, homeId), a: cnt(m.subs, awayId) }]),
    { k: tr('Asosiy tarkib'), h: cnt(m.participations, homeId, (p) => p.status === 'start'), a: cnt(m.participations, awayId, (p) => p.status === 'start') },
  ];
  return (
    <section className="nt-card nt-cmp">
      <CardHead icon={I.ChartBar} tone="violet" k={tr('Taqqoslash')} title={tr('O‘yin ko‘rsatkichlari')} />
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
    catch (e) { notify.error(e.message || tr('Xatolik')); } finally { setBusy(false); }
  }
  return (
    <section className="nt-card nt-startlive">
      <span className="ic"><I.Clock size={20} /></span>
      <div className="t"><b>{tr('Bu o‘yin rejalashtirilgan')}</b><span>{tr('Hakam hushtagi chalinganda jonli boshqaruvni yoqing.')}</span></div>
      <button className="btn primary" onClick={go} disabled={busy}><LiveDot /> {tr('Jonli boshlash')}</button>
    </section>
  );
}

/**
 * Live desk state that never blocks a click.
 *  - every click changes the local value at once (optimistic);
 *  - saves run one at a time, in click order; consecutive state patches are merged
 *    into the one still waiting, so the server always ends on the latest value;
 *  - responses are never written back into the local state, so a slow/stale answer
 *    can't overwrite a newer click; server values are adopted only when nothing is
 *    queued or in flight (after the queue drains we refetch once).
 */
export function useLiveSync(m, onChanged, api = { patch: apiPatchPerformanceMatchState, put: apiUpdatePerformanceMatch }) {
  const fromServer = () => ({ minute: m.live_minute ?? 0, home: m.home_score ?? 0, away: m.away_score ?? 0, duration: storedDuration(m) });
  const [st, setSt] = React.useState(fromServer);
  const stRef = React.useRef(st);
  const baseRef = React.useRef(toPayload(m));       // latest full payload we know of (for PUTs)
  const queue = React.useRef([]);
  const running = React.useRef(false);
  const [phase, setPhase] = React.useState('idle'); // idle | saving | saved | error
  const idRef = React.useRef(m.id);
  idRef.current = m.id;
  const changedRef = React.useRef(onChanged);
  changedRef.current = onChanged;

  const idle = () => !running.current && queue.current.length === 0;
  React.useEffect(() => {
    if (!idle()) return;
    stRef.current = fromServer(); setSt(stRef.current); baseRef.current = toPayload(m);
  }, [m]); // eslint-disable-line react-hooks/exhaustive-deps

  function setLocal(patch) { stRef.current = { ...stRef.current, ...patch }; setSt(stRef.current); }

  async function run() {
    if (running.current) return;
    running.current = true; setPhase('saving');
    let failed = false;
    while (queue.current.length) {
      const op = queue.current.shift();
      try {
        if (op.kind === 'patch') await api.patch(idRef.current, op.data);
        else {
          // built only now, on what the server has accepted so far: a refused goal can't come back in the next save
          const p = JSON.parse(JSON.stringify(baseRef.current));
          op.mutate(p);
          p.live_minute = stRef.current.minute; p.home_score = stRef.current.home; p.away_score = stRef.current.away; p.duration_minutes = stRef.current.duration;
          await api.put(idRef.current, p);
          baseRef.current = p;
        }
        op.done?.(true);
      } catch (e) {
        failed = true; notify.error(e.message || tr('Xatolik'));
        op.done?.(false);
      }
    }
    running.current = false;
    setPhase(failed ? 'error' : 'saved');
    changedRef.current?.();
  }
  function patch(data) {
    const tail = queue.current[queue.current.length - 1];
    if (tail && tail.kind === 'patch') Object.assign(tail.data, data);
    else queue.current.push({ kind: 'patch', data: { ...data } });
    run();
  }
  function put(mutate, done) {
    queue.current.push({ kind: 'put', mutate, done });
    run();
  }

  function setMinute(v) { const n = Math.max(0, Math.min(DURATION_MAX, v)); setLocal({ minute: n }); baseRef.current.live_minute = n; patch({ live_minute: n }); }
  function setScore(side, v) {
    const n = Math.max(0, v);
    setLocal(side === 'h' ? { home: n } : { away: n });
    baseRef.current[side === 'h' ? 'home_score' : 'away_score'] = n;
    patch(side === 'h' ? { home_score: n } : { away_score: n });
  }
  function setDuration(v) {
    const n = Math.max(1, Math.min(DURATION_MAX, Math.round(v)));
    setLocal({ duration: n }); baseRef.current.duration_minutes = n; patch({ duration_minutes: n });
  }
  return {
    st, phase, setMinute, setScore, setDuration,
    bumpDuration: (d) => setDuration((stRef.current.duration ?? matchDuration(m)) + d),
    bumpMinute: (d) => setMinute(stRef.current.minute + d),
    bumpScore: (side, d) => setScore(side, (side === 'h' ? stRef.current.home : stRef.current.away) + d),
    /** a goal that counts for `side`; own goals: studentId is the player who put it into their own net */
    addGoal(side, studentId, assistId, kind = GOAL, done) {
      const key = side === 'h' ? 'home' : 'away';
      setLocal({ [key]: stRef.current[key] + 1 });
      const minute = stRef.current.minute;
      const g = kind === OPP_OWN_GOAL ? goalPayload({ kind, minute, group_id: m.home_group_id })
        : goalPayload({ kind, student_id: Number(studentId), minute, assist_student_id: kind === GOAL && assistId ? Number(assistId) : null });
      // refused → the goal leaves the scoreboard too
      put((p) => { p.goals = [...p.goals, g]; }, (ok) => { if (!ok) setLocal({ [key]: Math.max(0, stRef.current[key] - 1) }); done?.(ok); });
    },
    addSub(outId, inId, done) {
      const minute = stRef.current.minute;
      put((p) => {
        p.subs = [...p.subs, { out_student_id: Number(outId), in_student_id: Number(inId), minute }];
        // the incoming player must be in the lineup as 'sub' so they count as on-field afterwards
        // (also when they had been marked "O'ynamadi" — they did play after all)
        const has = p.participations.find((pp) => pp.student_id === Number(inId));
        if (!has) p.participations = [...p.participations, { student_id: Number(inId), status: 'sub' }];
        else if (has.status !== 'sub' && has.status !== 'start') p.participations = p.participations.map((pp) => (pp.student_id === Number(inId) ? { ...pp, status: 'sub' } : pp));
      }, done);
    },
    /**
     * Ends the match; a match with no length yet gets the minute it ended at as its duration.
     * goals = scorers named at the end: they go with the status in one save, so the match is never
     * closed without them. Resolves to false when the server refused (the match stays live).
     */
    finish: (goals = []) => {
      const { minute, duration } = stRef.current;
      const data = { status: 'finished', live_minute: minute };
      const len = duration == null && minute >= 1 ? Math.min(DURATION_MAX, minute) : null;
      if (!goals.length) {
        if (len) { data.duration_minutes = len; setLocal({ duration: len }); }
        patch(data);
        return Promise.resolve(true);
      }
      if (len) setLocal({ duration: len });
      return new Promise((resolve) => put((p) => { p.goals = [...p.goals, ...goals]; p.status = 'finished'; }, resolve));
    },
  };
}

function LiveDesk({ m, onChanged, ownGoals = false, onEdit }) {
  const live = useLiveSync(m, onChanged);
  const { st, phase } = live;
  const minute = st.minute;
  const dur = st.duration ?? matchDuration(m);
  const [pick, setPick] = React.useState(null);   // {kind:'goal'|'sub', side:'h'|'a'}
  // goals added here but not yet back from the server — they count for the "−" guard at once
  const [pendingGoals, setPendingGoals] = React.useState({ h: 0, a: 0 });
  React.useEffect(() => { setPendingGoals({ h: 0, a: 0 }); }, [m.goals.length]);
  // substitutions made here but not yet back from the server (so nobody is subbed off twice)
  const [pendingSubs, setPendingSubs] = React.useState([]);
  React.useEffect(() => { setPendingSubs([]); }, [m.subs.length]);
  const allSubs = [...m.subs, ...pendingSubs];
  // minutes at which "+" was pressed for our side: a head start when the scorers are asked at the end
  const plusAt = React.useRef({ h: [], a: [] });
  const bump = (side, d) => {
    if (d > 0) plusAt.current[side].push(minute); else plusAt.current[side].pop();
    live.bumpScore(side, d);
  };
  const [finishing, setFinishing] = React.useState(false);
  const missing = missingScorers(m, { home: st.home - pendingGoals.h, away: st.away - pendingGoals.a });

  const homeId = m.home_group_id, awayId = m.away_group_id;
  const sideGroup = (s) => (s === 'h' ? homeId : awayId);
  const lineup = (gid) => m.participations.filter((p) => p.group_id === gid);

  // full group rosters, so anyone not on the field can be brought on
  const rosterHome = useGroupRosterQuery(homeId, m.season_year, Boolean(homeId), m.match_date);
  const rosterAway = useGroupRosterQuery(awayId, m.season_year, Boolean(awayId) && m.is_internal, m.match_date);
  const rosterOf = (gid) => (gid === homeId ? (rosterHome.data || []) : gid === awayId ? (rosterAway.data || []) : []);

  // currently on the field: started-and-not-subbed-out, plus benchers who were subbed in
  const onField = (gid) => {
    const subbedOut = new Set(allSubs.filter((s) => s.group_id === gid).map((s) => s.out_student_id));
    const subbedIn = new Set(allSubs.filter((s) => s.group_id === gid).map((s) => s.in_student_id));
    const fromRoster = {}; rosterOf(gid).forEach((r) => { fromRoster[r.student_id] = r.student_name; });
    const res = lineup(gid).filter((p) => (p.status === 'start' && !subbedOut.has(p.student_id)) || (subbedIn.has(p.student_id) && !subbedOut.has(p.student_id)));
    // pending incoming players that aren't in the server lineup yet
    pendingSubs.filter((s) => s.group_id === gid && !res.some((p) => p.student_id === s.in_student_id) && !subbedOut.has(s.in_student_id))
      .forEach((s) => res.push({ student_id: s.in_student_id, student_name: fromRoster[s.in_student_id] || '—', group_id: gid, status: 'sub' }));
    return res;
  };
  // everyone who was on the pitch at any time (starters and those who came on), for the scorers asked at the end
  const played = (gid) => {
    const now = onField(gid), ids = new Set(now.map((p) => p.student_id));
    const cameOn = new Set(allSubs.filter((s) => s.group_id === gid).map((s) => s.in_student_id));
    return [...now, ...lineup(gid).filter((p) => !ids.has(p.student_id) && (p.status === 'start' || cameOn.has(p.student_id)))];
  };
  const lastMinutes = (side) => {
    const known = plusAt.current[side].slice(-missing[side] || Infinity);
    return [...Array(Math.max(0, missing[side] - known.length)).fill(''), ...known];
  };
  // candidates to come IN = whole roster minus those on the field and those already subbed off
  const inCandidates = (gid) => {
    const field = new Set(onField(gid).map((p) => p.student_id));
    const subbedOut = new Set(allSubs.filter((s) => s.group_id === gid).map((s) => s.out_student_id));
    const nameFromPart = {};
    lineup(gid).forEach((p) => { nameFromPart[p.student_id] = p.student_name; });
    return rosterOf(gid)
      .filter((r) => !field.has(r.student_id) && !subbedOut.has(r.student_id))
      .map((r) => {
        // only a bench ("Zaxira") player can come on; others are listed greyed out with the reason
        const st = (lineup(gid).find((p) => p.student_id === r.student_id) || {}).status;
        const pending = pendingSubs.some((x) => x.in_student_id === r.student_id);
        const hint = pending ? null : st === 'out' ? tr('O‘ynamadi') : !st ? tr('Avval Zaxira deb belgilang') : st === 'start' ? tr('Asosiy — maydonda') : null;
        return { student_id: r.student_id, student_name: r.student_name || nameFromPart[r.student_id] || '—', hint };
      });
  };

  const sideBlock = (side) => {
    const isH = side === 'h';
    const name = isH ? m.home_group_name : m.away_name;
    const score = isH ? st.home : st.away;
    // the scoreline can't drop below the goals already entered with a scorer (remove the goal in "Tahrirlash")
    const logged = m.goals.filter((g) => (creditGroup(m, g) ?? null) === (isH ? homeId : (m.is_internal ? awayId : null))).length + pendingGoals[side];
    const on = pick && pick.side === side;
    return (
      <div className={'nt-desk-side ' + side + (on ? ' on' : '')}>
        <div className="id"><Crest name={name} ours={isH || m.is_internal} size="sm" /><b title={name}>{name}</b></div>
        <div className="nt-desk-score">
          <button type="button" className="nt-sc-adj" onClick={() => bump(side, -1)} disabled={score <= Math.max(0, logged)}
            title={logged > 0 && score <= logged ? tr('{n} ta gol kiritilgan — kamaytirish uchun golni “Tahrirlash”da o‘chiring', { n: logged }) : undefined}
            aria-label={tr('{name}: hisobni kamaytirish', { name })}>−</button>
          <div className="sc nt-tab" key={score}>{score}</div>
          <button type="button" className="nt-sc-adj" onClick={() => bump(side, 1)} aria-label={tr('{name}: hisobni oshirish', { name })}>+</button>
        </div>
        <div className="acts">
          {(isH || m.is_internal)
            ? <>
                <button className={'nt-desk-btn' + (on && pick.kind === 'goal' ? ' act' : '')} onClick={() => setPick({ kind: 'goal', side })}><BallGlyph size={15} /> {tr('Gol')}</button>
                {m.tracking_mode !== 'simple' && <button className={'nt-desk-btn' + (on && pick.kind === 'sub' ? ' act' : '')} onClick={() => setPick({ kind: 'sub', side })}><SubGlyph size={15} /> {tr('Almashtirish')}</button>}
              </>
            : <>
                <button className="nt-desk-btn" onClick={() => live.bumpScore('a', 1)}><BallGlyph size={15} /> {tr('Raqib goli')}</button>
                {ownGoals && <button className={'nt-desk-btn' + (on && pick.ownOnly ? ' act' : '')} onClick={() => setPick({ kind: 'goal', side: 'a', ownOnly: true })}>{tr('Avtogol (bizniki)')}</button>}
              </>}
        </div>
      </div>
    );
  };

  return (
    <section className="nt-card nt-desk">
      <header className="nt-desk-h">
        <span className="nt-chip live"><LiveDot />{tr('Jonli boshqaruv')}</span>
        <span className="hint">{tr('Har bir o‘zgarish darhol saqlanadi')}</span>
        {phase === 'saving' && <span className="nt-desk-busy" role="status"><i />{tr('Saqlanmoqda')}</span>}
        {phase === 'saved' && <span className="nt-desk-busy ok" role="status"><I.Check size={13} weight="bold" />{tr('Saqlandi')}</span>}
      </header>
      <div className="nt-desk-grid">
        {sideBlock('h')}
        <div className="nt-desk-clock">
          <span className="k">{tr('Daqiqa')}</span>
          <div className="row">
            <button type="button" className="nt-step" onClick={() => live.bumpMinute(-1)} disabled={minute <= 0} aria-label={tr('Bir daqiqa kamaytirish')}>−</button>
            <b className="v nt-tab" data-testid="live-minute">{minute}’</b>
            <button type="button" className="nt-step" onClick={() => live.bumpMinute(1)} aria-label={tr('Bir daqiqa oshirish')}>+</button>
          </div>
          <div className="prog" aria-hidden="true"><span style={{ '--w': Math.min(1, minute / dur) }} /><i style={{ left: '50%' }} /></div>
          {apiHasDuration(m) && <div className="nt-desk-dur">
            <span>{tr('Davomiyligi')}</span>
            <button type="button" onClick={() => live.bumpDuration(-5)} disabled={dur <= 5} aria-label={tr('Davomiylikni 5 daqiqaga kamaytirish')}>−5</button>
            <b className="nt-tab" data-testid="live-duration">{dur}’</b>
            <button type="button" onClick={() => live.bumpDuration(5)} disabled={dur >= DURATION_MAX} aria-label={tr('Davomiylikni 5 daqiqaga oshirish')}>+5</button>
            {st.duration == null && <em>{tr('(standart)')}</em>}
          </div>}
        </div>
        {sideBlock('a')}
      </div>

      {pick && pick.kind === 'goal' && (
        <GoalPick key={'g' + pick.side} side={pick.side} team={pick.side === 'h' ? m.home_group_name : m.away_name} minute={minute}
          onField={pick.ownOnly ? [] : onField(sideGroup(pick.side))}
          ownField={m.is_internal ? onField(sideGroup(pick.side === 'h' ? 'a' : 'h')) : (pick.side === 'a' ? onField(homeId) : [])}
          kinds={pick.ownOnly ? [OWN_GOAL] : !ownGoals ? [GOAL] : m.is_internal ? [GOAL, OWN_GOAL] : [GOAL, OPP_OWN_GOAL]}
          onAdd={(side, a, b, k) => { live.addGoal(side, a, b, k, (ok) => { if (!ok) setPendingGoals((p) => ({ ...p, [side]: Math.max(0, p[side] - 1) })); }); setPendingGoals((p) => ({ ...p, [side]: p[side] + 1 })); setPick(null); }} onCancel={() => setPick(null)} />
      )}
      {pick && pick.kind === 'sub' && (
        <SubPick key={'s' + pick.side} side={pick.side} team={pick.side === 'h' ? m.home_group_name : m.away_name} minute={minute}
          onField={onField(sideGroup(pick.side))} bench={inCandidates(sideGroup(pick.side))} onAdd={(side, o, i) => { const s = { group_id: sideGroup(side), out_student_id: Number(o), in_student_id: Number(i), minute }; live.addSub(o, i, (ok) => { if (!ok) setPendingSubs((p) => p.filter((x) => x !== s)); }); setPendingSubs((p) => [...p, s]); setPick(null); }} onCancel={() => setPick(null)} />
      )}

      <div className="nt-desk-foot">
        <button className="btn primary nt-finish" onClick={() => (missing.h + missing.a > 0 ? setFinishing(true) : live.finish())}><I.Check size={16} weight="bold" /> {tr('O‘yinni yakunlash')}</button>
      </div>
      {finishing && (
        <FinishGoals m={m} missing={missing} minutes={{ h: lastMinutes('h'), a: lastMinutes('a') }} subs={allSubs} ownGoals={ownGoals}
          players={{ h: played(homeId), a: m.is_internal ? played(awayId) : [] }}
          onFinish={(goals) => live.finish(goals)} onClose={() => setFinishing(false)} onEdit={onEdit} />
      )}
    </section>
  );
}

/**
 * A goal for `side`. kinds: GOAL (scorer from `onField`), OWN_GOAL (a player from `ownField` — the other
 * team — put it into their own net), OPP_OWN_GOAL (external opponent's own goal, no scorer).
 */
function GoalPick({ side, team, minute, onField, ownField = [], kinds = [GOAL], onAdd, onCancel }) {
  const [kind, setKind] = React.useState(kinds[0]);
  const [scorer, setScorer] = React.useState('');
  const [assist, setAssist] = React.useState('');
  const list = kind === OWN_GOAL ? ownField : onField;
  const opts = list.map((p) => ({ value: String(p.student_id), label: p.student_name }));
  const needsScorer = kind !== OPP_OWN_GOAL;
  const kindLabel = (k) => (k === GOAL ? tr('Gol') : k === OWN_GOAL ? tr('Avtogol (o‘z darvozasiga)') : tr('Avtogol (raqib)'));
  return (
    <div className="nt-pick">
      <div className="nt-pick-h"><BallGlyph size={15} /> <b className="nt-tab">{tr('Gol · {m}’', { m: minute })}</b><span>{team}</span></div>
      {kinds.length > 1 && (
        <Choice value={kind} onChange={(v) => { setKind(v); setScorer(''); setAssist(''); }} ariaLabel={tr('Gol turi')} className="nt-gkind"
          options={kinds.map((k) => ({ value: k, label: kindLabel(k) }))} />
      )}
      {needsScorer && opts.length === 0 && <div className="nt-muted">{tr('Maydonda o‘yinchi yo‘q — avval “Tahrirlash”da tarkibni (Asosiy) belgilang.')}</div>}
      {needsScorer
        ? <div className="nt-pick-row">
            <div className="f"><label>{kind === OWN_GOAL ? tr('Avtogol urgan') : tr('Gol urgan')}</label><SearchableSelect value={scorer} onChange={setScorer} options={opts} placeholder={tr('O‘yinchini tanlang')} /></div>
            {kind === GOAL && <div className="f"><label>{tr('Assist')}</label><SearchableSelect value={assist} onChange={setAssist} options={[{ value: '', label: tr('Assist yo‘q') }, ...opts.filter((o) => o.value !== scorer)]} placeholder={tr('Ixtiyoriy')} /></div>}
          </div>
        : <div className="nt-muted">{tr('Raqib o‘z darvozasiga urdi — gol {team} hisobiga qo‘shiladi, golchi yozilmaydi.', { team })}</div>}
      <div className="nt-pick-acts">
        <button className="btn ghost" onClick={onCancel}>{tr('Bekor')}</button>
        <button className="btn primary" onClick={() => onAdd(side, scorer, assist, kind)} disabled={needsScorer && !scorer}><I.Check size={15} /> {tr('Golni qo‘shish')}</button>
      </div>
    </div>
  );
}

function SubPick({ side, team, minute, onField, bench, onAdd, onCancel }) {
  const [out, setOut] = React.useState('');
  const [inn, setInn] = React.useState('');
  const outOpts = onField.map((p) => ({ value: String(p.student_id), label: p.student_name }));
  const inOpts = bench.map((p) => ({ value: String(p.student_id), label: p.student_name, ...(p.hint ? { disabled: true, hint: p.hint } : {}) }))
    .sort((a, b) => Number(Boolean(a.disabled)) - Number(Boolean(b.disabled)));
  return (
    <div className="nt-pick">
      <div className="nt-pick-h"><SubGlyph size={15} /> <b className="nt-tab">{tr('Almashtirish · {m}’', { m: minute })}</b><span>{team}</span></div>
      <div className="nt-pick-row">
        <div className="f"><label className="out">{tr('↓ Maydondan chiqdi')}</label><SearchableSelect value={out} onChange={setOut} options={outOpts} placeholder={tr('O‘yinchini tanlang')} /></div>
        <div className="f"><label className="in">{tr('↑ Maydonga kirdi')}</label><SearchableSelect value={inn} onChange={setInn} options={inOpts} placeholder={tr('O‘yinchini tanlang')} /></div>
      </div>
      {!inOpts.some((o) => !o.disabled) && <div className="nt-muted">{tr('Kiritish uchun zaxira o‘yinchi yo‘q — “Tahrirlash”da o‘yinchini Zaxira deb belgilang.')}</div>}
      <div className="nt-pick-acts">
        <button className="btn ghost" onClick={onCancel}>{tr('Bekor')}</button>
        <button className="btn primary" onClick={() => onAdd(side, out, inn)} disabled={!out || !inn}><I.Check size={15} /> {tr('Almashtirish')}</button>
      </div>
    </div>
  );
}

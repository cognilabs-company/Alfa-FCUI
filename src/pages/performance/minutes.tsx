// @ts-nocheck
/*
 * O‘yin vaqti — playing time per player and per group, from GET /coach/performance/player-minutes.
 * The server does the counting (owner rules): length = duration_minutes, empty → 90 ("taxminiy");
 * a starter plays until subbed off, a sub from the minute they came on; a bench player who never
 * came on has NO game; "out" = absence; simple matches count as games but have no minutes.
 */
import React from 'react';
import { Icon } from '@/shared/ui/icons';
import { Modal } from '@/shared/ui/modal';
import { usePlayerMinutesQuery } from '@/features/performance-table/model/use-performance-table';
import { initials, fmtLong } from './lib';
import { Segmented, Crest, CardHead, BallGlyph, AssistGlyph } from './ui';
import { tr } from './i18n';

const I = Icon;
const num = (v) => (v == null ? 0 : Number(v));
const thin = (n) => String(Math.round(num(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const pct = (v) => (v == null ? '—' : `${Math.round(v * 100)}%`);
/** only simple matches (or none) → there are no minutes to show */
const noMinutes = (p) => p.games > 0 && p.simple_games >= p.games;

/** "12 345" with a "~" when some of it is estimated (match length not entered → 90') */
function Minutes({ v, estimated, empty = false }) {
  if (empty) return <span className="pm-na" title={tr('Oddiy o‘yinlarda daqiqa hisoblanmaydi')}>—</span>;
  return <>{estimated && <i className="pm-est" title={tr('Taxminiy: davomiyligi kiritilmagan o‘yinlar 90 daqiqa deb olingan')}>~</i>}{thin(v)}</>;
}

/** "{matches} o‘yindan {with_lineup} tasida tarkib bor · …" */
export function CoverageNote({ c }) {
  if (!c) return null;
  const parts = [tr('{m} o‘yindan {l} tasida tarkib bor', { m: c.matches, l: c.with_lineup })];
  if (c.simple_matches) parts.push(tr('{n} ta oddiy o‘yin (daqiqa hisoblanmaydi)', { n: c.simple_matches }));
  if (c.estimated_matches) parts.push(tr('{n} tasida davomiylik yo‘q (90’ taxminiy)', { n: c.estimated_matches }));
  return <p className="pm-cover nt-tab" data-testid="mins-cover"><I.Info size={14} /> <span>{parts.join(' · ')}</span></p>;
}

const COLS = () => [
  { key: 'games', label: tr('O‘yin'), short: tr('O‘') },
  { key: 'minutes', label: tr('Daqiqa'), short: tr('Daq') },
  { key: 'avg_minutes', label: tr('O‘rtacha'), short: tr('O‘rt'), hideSm: true },
  { key: 'absences', label: tr('Kelmadi'), short: tr('K'), hideSm: true },
  { key: 'goals', label: tr('Gol'), short: tr('G') },
  { key: 'assists', label: tr('Assist'), short: tr('A') },
];

/** O‘yinchilar tab, server version: every player with games, minutes, average, absences, goals, assists */
export function MinutesRanking({ params, gid }) {
  const q = usePlayerMinutesQuery(params);
  const [sortBy, setSortBy] = React.useState('minutes');
  const [open, setOpen] = React.useState(null); // the player row clicked
  const data = q.data;
  const list = React.useMemo(() => {
    // one group → all its active students (zeros too: who isn't playing matters); all groups → only who took part
    const rows = (data?.players || []).filter((p) => gid || p.games > 0 || p.goals > 0 || p.assists > 0 || p.absences > 0);
    return [...rows].sort((a, b) => (num(b[sortBy]) - num(a[sortBy])) || (num(b.minutes) - num(a.minutes)) || (num(b.games) - num(a.games))
      || String(a.student_name).localeCompare(String(b.student_name)));
  }, [data, sortBy, gid]);
  const cols = COLS();
  const max = Math.max(1, ...list.map((p) => num(p[sortBy])));

  if (q.isLoading) return <div className="nt-empty"><div className="s">{tr('Yuklanmoqda…')}</div></div>;
  if (q.isError) return <div className="nt-empty"><div className="t">{tr('O‘yin vaqtini yuklab bo‘lmadi')}</div><div className="s">{q.error?.message}</div></div>;

  return (
    <>
      <CoverageNote c={data?.coverage} />
      {list.length === 0
        ? <div className="nt-empty">
            <div className="t">{tr('Bu tanlov bo‘yicha statistika yo‘q')}</div>
            <div className="s">{tr('O‘yin qo‘shilgach, o‘yinchilar reytingi shu yerda chiqadi.')}</div>
          </div>
        : <section className="nt-card nt-rank pm">
            <CardHead icon={I.Timer} tone="blue" k={tr('O‘yin vaqti')} title={tr('Barcha o‘yinchilar')}>
              <Segmented value={sortBy} onChange={setSortBy} variant="mini" ariaLabel={tr('Saralash')} options={[
                { value: 'minutes', label: tr('Daqiqa') }, { value: 'games', label: tr('O‘yin') }, { value: 'goals', label: tr('Gol') }, { value: 'assists', label: tr('Assist') },
              ]} />
            </CardHead>
            <div className="nt-table" role="table" aria-label={tr('O‘yinchilar o‘yin vaqti')}>
              <div className="nt-tr head" role="row">
                <span className="rk" role="columnheader">#</span>
                <span className="pl" role="columnheader">{tr('O‘yinchi')}</span>
                {cols.map((c) => (
                  <button key={c.key} type="button" role="columnheader" className={'num' + (c.hideSm ? ' hide-sm' : '') + (sortBy === c.key ? ' on' : '')}
                    onClick={() => setSortBy(c.key)} aria-sort={sortBy === c.key ? 'descending' : 'none'}>
                    <span className="full">{c.label}</span><span className="short">{c.short}</span>
                  </button>
                ))}
              </div>
              {list.map((p, i) => {
                const v = num(p[sortBy]);
                return (
                  <div className="nt-tr pm-row" role="row" key={p.student_id} tabIndex={0} style={{ '--i': Math.min(i, 16), '--w': v / max }}
                    onClick={() => setOpen(p)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpen(p); } }}
                    aria-label={tr('{name}: o‘yinlari', { name: p.student_name })}>
                    <span className="rk nt-tab">{i + 1}</span>
                    <span className="pl"><span className="mini">{initials(p.student_name)}</span>
                      <span className="pm-id"><b title={p.student_name}>{p.student_name}</b>{!gid && <em title={p.group_name}>{p.group_name}</em>}</span></span>
                    <span className={'num nt-tab' + (sortBy === 'games' ? ' on' : '') + (!p.games ? ' zero' : '')}>{p.games}</span>
                    <span className={'num nt-tab' + (sortBy === 'minutes' ? ' on' : '') + (!p.minutes && !noMinutes(p) ? ' zero' : '')}><Minutes v={p.minutes} estimated={p.estimated && p.minutes > 0} empty={noMinutes(p)} /></span>
                    <span className={'num nt-tab hide-sm' + (sortBy === 'avg_minutes' ? ' on' : '') + (p.avg_minutes == null ? ' zero' : '')}>{p.avg_minutes == null ? '—' : `${Math.round(p.avg_minutes)}’`}</span>
                    <span className={'num nt-tab hide-sm' + (sortBy === 'absences' ? ' on' : '') + (!p.absences ? ' zero' : '')}>{p.absences}</span>
                    <span className={'num nt-tab' + (sortBy === 'goals' ? ' on' : '') + (!p.goals ? ' zero' : '')}>{p.goals}</span>
                    <span className={'num nt-tab' + (sortBy === 'assists' ? ' on' : '') + (!p.assists ? ' zero' : '')}>{p.assists}</span>
                    <span className="meter" aria-hidden="true" />
                  </div>
                );
              })}
            </div>
          </section>}
      {open && <PlayerMinutesModal player={open} params={params} onClose={() => setOpen(null)} />}
    </>
  );
}

const STATUS = {
  start: { cls: 'present', label: () => tr('Asosiy') },
  sub: { cls: 'late', label: () => tr('Zaxira') },
  out: { cls: 'absent', label: () => tr('Kelmadi') },
};

/** one player: totals + match by match, under the same filters as the table */
export function PlayerMinutesModal({ player, params, onClose }) {
  const q = usePlayerMinutesQuery({ ...params, student_id: player.student_id });
  const fresh = q.data && !q.isPlaceholderData ? q.data : null;
  const p = (fresh?.players || []).find((x) => x.student_id === player.student_id) || player;
  const rows = fresh?.student_matches || [];
  const kpis = [
    { k: tr('O‘yin'), v: p.games, s: tr('{a} asosiy · {z} zaxiradan', { a: p.starts, z: p.sub_apps }) },
    { k: tr('Daqiqa'), v: <Minutes v={p.minutes} estimated={p.estimated && p.minutes > 0} empty={noMinutes(p)} />, s: p.available_minutes ? tr('{n} daqiqadan', { n: thin(p.available_minutes) }) : null },
    { k: tr('O‘yin vaqti ulushi'), v: pct(p.minutes_share), s: tr('jamoa o‘ynagan vaqtdan') },
    { k: tr('O‘rtacha'), v: p.avg_minutes == null ? '—' : `${Math.round(p.avg_minutes)}’`, s: tr('bir o‘yinda') },
    { k: tr('Kelmadi'), v: p.absences, s: p.bench_unused ? tr('{n} marta zaxirada qoldi', { n: p.bench_unused }) : null },
    { k: tr('Gol / assist'), v: `${p.goals} / ${p.assists}`, s: null },
  ];
  return (
    <Modal open onClose={onClose} icon={I.Timer} size="lg" title={p.student_name} subtitle={p.group_name}>
      <div className="pm-kpis" data-testid="pm-kpis">
        {kpis.map((x) => (
          <div className="pm-kpi" key={x.k}><span className="k">{x.k}</span><b className="nt-tab">{x.v}</b>{x.s && <span className="s nt-tab">{x.s}</span>}</div>
        ))}
      </div>
      {!fresh ? <div className="nt-muted" style={{ padding: '14px 2px' }}>{q.isError ? (q.error?.message || tr('Yuklab bo‘lmadi')) : tr('Yuklanmoqda…')}</div>
        : rows.length === 0 ? <div className="nt-muted" style={{ padding: '14px 2px' }}>{tr('Bu davrda o‘yin yo‘q')}</div>
        : <MatchMinutesList rows={rows} />}
    </Modal>
  );
}

/** match-by-match rows of one student (date, opponent, mode, status, in–out, minutes, goals/assists) */
export function MatchMinutesList({ rows }) {
  return (
    <ol className="pm-list">
      {rows.map((m) => {
        const st = STATUS[m.status] || { cls: '', label: () => m.status };
        const benchOnly = m.status === 'sub' && !m.played;
        const range = !m.played || m.tracking_mode === 'simple' ? null
          : `${m.in_minute ?? 0}’–${m.out_minute ?? m.match_minutes ?? ''}’`;
        return (
          <li key={m.match_id} className={'pm-m ' + st.cls + (m.played ? '' : ' idle')} data-testid="pm-row">
            <span className="d nt-tab">{fmtLong(m.match_date)}</span>
            <span className="o"><Crest name={m.opponent_name} ours={m.is_internal} size="xs" /><b title={m.opponent_name}>{m.opponent_name || '—'}</b></span>
            <span className="tags">
              {m.is_internal && <span className="nt-chip int">{tr('Ichki')}</span>}
              <span className={'nt-chip ' + (m.tracking_mode === 'simple' ? 'simple' : 'full')}>{m.tracking_mode === 'simple' ? tr('Oddiy') : tr('To‘liq')}</span>
              <span className={'pm-st ' + st.cls}>{benchOnly ? tr('Zaxira — kirmadi') : st.label()}</span>
            </span>
            <span className="r nt-tab">{range || ''}</span>
            <span className="mn nt-tab">{m.minutes == null ? '—' : <Minutes v={m.minutes} estimated={m.estimated && m.minutes > 0} />}{m.minutes != null && <small>{tr('daq')}</small>}</span>
            <span className="ga nt-tab">
              {m.goals > 0 && <b className="g" title={tr('{n} gol', { n: m.goals })}><BallGlyph size={12} />{m.goals > 1 ? m.goals : ''}</b>}
              {m.assists > 0 && <b className="a" title={tr('Assist') + ': ' + m.assists}><AssistGlyph size={12} />{m.assists > 1 ? m.assists : ''}</b>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** Statistika: "O‘yin vaqti — guruhlar bo‘yicha" with a totals row */
export function GroupMinutesCard({ params }) {
  const q = usePlayerMinutesQuery(params);
  const d = q.data;
  if (!d) return null;
  const rows = (d.groups || []).filter((g) => g.matches > 0);
  if (!rows.length) return null;
  const Row = ({ g, total = false }) => (
    <div className={'nt-gt-row' + (total ? ' total' : '')}>
      <span className="tm">{total ? <b>{tr('Jami')}</b> : <><Crest name={g.group_name} ours size="xs" /><b title={g.group_name}>{g.group_name}</b></>}</span>
      <span className="c nt-tab hide-sm">{g.matches}</span>
      <span className="c nt-tab hide-sm">{g.players}</span>
      <span className="c nt-tab">{thin(g.player_minutes)}</span>
      <span className="c nt-tab">{g.avg_minutes_per_player == null ? '—' : thin(g.avg_minutes_per_player)}</span>
      <span className="c nt-tab">{pct(g.attendance_rate)}</span>
      <span className="c nt-tab hide-sm">{g.goals}</span>
    </div>
  );
  return (
    <section className="nt-card nt-gtable pm-groups" data-testid="mins-groups">
      <CardHead icon={I.Timer} tone="blue" k={tr('O‘yin vaqti')} title={tr('Guruhlar bo‘yicha')} />
      <CoverageNote c={d.coverage} />
      <div className="nt-gt">
        <div className="nt-gt-row head" aria-hidden="true">
          <span>{tr('Guruh')}</span><span className="c hide-sm">{tr('O‘yinlar')}</span><span className="c hide-sm">{tr('O‘ynaganlar')}</span>
          <span className="c">{tr('Jami daqiqa')}</span><span className="c">{tr('O‘rtacha')}</span><span className="c">{tr('Kelish')}</span><span className="c hide-sm">{tr('Gollar')}</span>
        </div>
        {rows.map((g) => <Row key={g.group_id} g={g} />)}
        {rows.length > 1 && d.totals && <Row g={d.totals} total />}
      </div>
    </section>
  );
}

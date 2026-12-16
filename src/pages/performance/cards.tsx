// @ts-nocheck
/*
 * Statistika + one group picked → a card per student of that group (zeros too), from the same
 * GET /coach/performance/player-minutes report as the O‘yinchilar tab (the server only answers for groups
 * this user may see). A card opens the student's full numbers for the same page filters:
 * totals, playing time match by match (trend) and the match list.
 */
import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { http } from '@/shared/api/http';
import { Icon } from '@/shared/ui/icons';
import { Modal } from '@/shared/ui/modal';
import { avatarColor } from '@/shared/lib/avatar';
import { usePlayerMinutesQuery } from '@/features/performance-table/model/use-performance-table';
import { initials, fmtLong } from './lib';
import { Segmented, CardHead } from './ui';
import { CoverageNote, MatchMinutesList } from './minutes';
import { tr } from './i18n';

const I = Icon;
const n0 = (v) => (v == null ? 0 : Number(v));
const thin = (v) => String(Math.round(n0(v))).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
/** only simple matches (or none with minutes) → no minutes to speak of */
const noMinutes = (p) => p.games > 0 && p.simple_games >= p.games;
const SEARCH_FROM = 12;

function Avatar({ id, name, size = 'md' }) {
  return <span className={'sc-av ' + size} style={{ background: avatarColor(id) }} aria-hidden="true">{initials(name)}</span>;
}

/** the grid of student cards for the picked group */
export function StudentCards({ params, groupName, context }) {
  const q = usePlayerMinutesQuery(params);
  // the report also lists students who left the group; cards = today's active students (the group card's
  // number) + anyone who actually played in the period (a mere "Kelmadi" mark from an old roster doesn't count). No access / no answer → the report as it is.
  const act = useQuery({
    queryKey: ['sc-active', params.group_id],
    queryFn: async () => {
      const { data } = await http.get(`/groups/${params.group_id}/students`);
      const l = Array.isArray(data?.data) ? data.data : null;
      return l && l.length && l.some((s) => s && 'status' in s) ? new Set(l.filter((s) => String(s.status).toLowerCase() === 'active').map((s) => s.id)) : null;
    },
    enabled: Boolean(params.group_id), retry: false, staleTime: 60000,
  });
  const [sortBy, setSortBy] = React.useState('minutes');
  const [query, setQuery] = React.useState('');
  const [open, setOpen] = React.useState(null);
  const players = React.useMemo(() => {
    const all = q.data?.players || [];
    const ids = act.data;
    return ids ? all.filter((p) => ids.has(p.student_id) || p.games > 0 || p.goals > 0 || p.assists > 0) : all;
  }, [q.data, act.data]);
  const list = React.useMemo(() => {
    const s = query.trim().toLowerCase();
    const rows = s ? players.filter((p) => String(p.student_name).toLowerCase().includes(s)) : players;
    const by = (k) => (a, b) => (n0(b[k]) - n0(a[k])) || (n0(b.minutes) - n0(a.minutes)) || (n0(b.games) - n0(a.games))
      || String(a.student_name).localeCompare(String(b.student_name));
    return [...rows].sort(sortBy === 'name' ? (a, b) => String(a.student_name).localeCompare(String(b.student_name)) : by(sortBy));
  }, [players, sortBy, query]);

  if (q.isLoading) return <div className="nt-empty"><div className="s">{tr('Yuklanmoqda…')}</div></div>;
  if (q.isError) return <div className="nt-empty"><div className="t">{tr('O‘yin vaqtini yuklab bo‘lmadi')}</div><div className="s">{q.error?.message}</div></div>;

  return (
    <section className="nt-card sc" data-testid="student-cards">
      <CardHead icon={I.Users} tone="blue" k={tr('O‘quvchilar')} title={groupName}>
        <Segmented value={sortBy} onChange={setSortBy} variant="mini" ariaLabel={tr('Saralash')} options={[
          { value: 'minutes', label: tr('Daqiqa') }, { value: 'games', label: tr('O‘yin') }, { value: 'goals', label: tr('Gol') }, { value: 'name', label: tr('Ism') },
        ]} />
      </CardHead>
      <div className="sc-body">
        <div className="sc-top">
          <span className="sc-count nt-tab">{tr('{n} ta o‘quvchi', { n: players.length })}</span>
          {players.length >= SEARCH_FROM && (
            <label className="sc-search">
              <I.Search size={15} />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={tr('Ism bo‘yicha qidirish')} aria-label={tr('Ism bo‘yicha qidirish')} data-testid="sc-search" />
              {query && <button type="button" onClick={() => setQuery('')} aria-label={tr('Tozalash')}><I.X size={13} /></button>}
            </label>
          )}
        </div>
        <CoverageNote c={q.data?.coverage} />
        {players.length === 0 ? <div className="cmp-empty"><I.Info size={15} /> <span>{tr('Bu guruhda o‘quvchi yo‘q')}</span></div>
          : list.length === 0 ? <div className="cmp-empty"><I.Info size={15} /> <span>{tr('Bu ism bo‘yicha o‘quvchi topilmadi')}</span></div>
          : <div className="sc-grid">
              {list.map((p, i) => {
                const nm = noMinutes(p);
                const idle = !p.games;
                return (
                  <button type="button" className={'sc-card' + (idle ? ' idle' : '')} key={p.student_id} style={{ '--i': Math.min(i, 18) }}
                    onClick={() => setOpen(p)} data-testid="sc-card" aria-label={tr('{name}: statistika', { name: p.student_name })}>
                    <span className="sc-head"><Avatar id={p.student_id} name={p.student_name} /><b className="nm">{p.student_name}</b></span>
                    <span className="sc-hl nt-tab">
                      {nm ? <><b>{p.games}</b><small>{tr('o‘yin')}</small></>
                        : <><b>{p.estimated && p.minutes > 0 ? '~' : ''}{thin(p.minutes)}</b><small>{tr('daqiqa')}</small></>}
                      {act.data && !act.data.has(p.student_id) && <span className="sc-tag" title={tr('Hozir guruhda faol emas — shu davrda o‘ynagan')}>{tr('nofaol')}</span>}
                    </span>
                    <span className="sc-sub nt-tab">
                      {!nm && <span><b>{p.games}</b> {tr('o‘yin')}</span>}
                      <span><b>{p.goals}</b> {tr('gol')}</span>
                      <span><b>{p.assists}</b> {tr('assist')}</span>
                    </span>
                    <i className="sc-bar" aria-hidden="true" style={{ '--w': nm ? 0 : n0(p.minutes_share) }} />
                  </button>
                );
              })}
            </div>}
      </div>
      {open && <StudentStatsModal player={open} params={params} context={context} onClose={() => setOpen(null)} />}
    </section>
  );
}

/** playing time match by match (oldest → newest), goals / assists on top */
function Trend({ rows }) {
  const list = [...rows].sort((a, b) => String(a.match_date).localeCompare(String(b.match_date)));
  if (list.length < 2) return null;
  const max = Math.max(1, ...list.map((m) => n0(m.match_minutes) || n0(m.minutes)));
  return (
    <div className="sc-trend" data-testid="sc-trend">
      <div className="sc-trend-h"><span className="k">{tr('O‘yin vaqti o‘yinma-o‘yin')}</span>
        <span className="lg"><i className="pl" />{tr('o‘ynagan')}<i className="av" />{tr('o‘yin davomiyligi')}</span></div>
      <div className="sc-bars" style={{ '--n': list.length }}>
        {list.map((m) => {
          const full = n0(m.match_minutes) || 0;
          const simple = m.tracking_mode === 'simple';
          const title = `${fmtLong(m.match_date)} · ${m.opponent_name || '—'} · ${m.minutes == null ? (m.played ? tr('Oddiy') : tr('Kelmadi')) : `${m.minutes} ${tr('daq')}`}`;
          return (
            <span className="sc-col" key={m.match_id} title={title}>
              <span className="tags nt-tab">{m.goals > 0 && <b className="g">{m.goals > 1 ? `${m.goals}G` : 'G'}</b>}{m.assists > 0 && <b className="a">{m.assists > 1 ? `${m.assists}A` : 'A'}</b>}</span>
              <span className="track" style={{ '--h': full / max }}>
                <span className={'fill' + (simple ? ' simple' : '') + (!m.played ? ' none' : '')} style={{ '--f': m.played && m.minutes == null ? 1 : full ? n0(m.minutes) / full : (m.played ? 1 : 0) }} />
              </span>
              <span className="v nt-tab">{m.minutes == null ? (m.played ? '✓' : '–') : m.minutes}</span>
            </span>
          );
        })}
      </div>
    </div>
  );
}

/** everything we have about one student, for the page filters */
export function StudentStatsModal({ player, params, context, onClose }) {
  const q = usePlayerMinutesQuery({ ...params, student_id: player.student_id });
  const fresh = q.data && !q.isPlaceholderData ? q.data : null;
  const p = (fresh?.players || []).find((x) => x.student_id === player.student_id) || player;
  const rows = fresh?.student_matches || [];
  const nm = noMinutes(p);
  const kpis = [
    { k: tr('O‘yin'), v: p.games, s: tr('{a} asosiy · {z} zaxiradan', { a: p.starts, z: p.sub_apps }), hl: true },
    { k: tr('Daqiqa'), v: nm ? '—' : (p.estimated && p.minutes > 0 ? '~' : '') + thin(p.minutes), s: p.available_minutes ? tr('{n} daqiqadan', { n: thin(p.available_minutes) }) : null, hl: true },
    { k: tr('O‘rtacha'), v: p.avg_minutes == null ? '—' : `${Math.round(p.avg_minutes)}’`, s: tr('bir o‘yinda') },
    { k: tr('O‘yin vaqti ulushi'), v: p.minutes_share == null ? '—' : `${Math.round(p.minutes_share * 100)}%`, s: tr('jamoa o‘ynagan vaqtdan') },
    { k: tr('Gol'), v: p.goals, s: null, hl: true },
    { k: tr('Assist'), v: p.assists, s: null },
    { k: tr('Kelmadi'), v: p.absences, s: p.bench_unused ? tr('{n} marta zaxirada qoldi', { n: p.bench_unused }) : null },
    { k: tr('Oddiy o‘yinlar'), v: p.simple_games, s: tr('daqiqa hisoblanmaydi') },
  ];
  return (
    <Modal open onClose={onClose} icon={I.User} size="lg" title={p.student_name} subtitle={[p.group_name, context].filter(Boolean).join(' · ')}>
      <div className="sc-detail" data-testid="sc-detail">
        <div className="pm-kpis sc-kpis">
          {kpis.map((x) => (
            <div className={'pm-kpi' + (x.hl ? ' hl' : '')} key={x.k}><span className="k">{x.k}</span><b className="nt-tab">{x.v}</b>{x.s && <span className="s nt-tab">{x.s}</span>}</div>
          ))}
        </div>
        {!fresh ? <div className="nt-muted" style={{ padding: '14px 2px' }}>{q.isError ? (q.error?.message || tr('Yuklab bo‘lmadi')) : tr('Yuklanmoqda…')}</div>
          : rows.length === 0 ? <div className="nt-muted" style={{ padding: '14px 2px' }}>{tr('Bu davrda o‘yin yo‘q')}</div>
          : <>
              <Trend rows={rows} />
              <h4 className="sc-sec">{tr('O‘yinlar')} <span className="nt-tab">{rows.length}</span></h4>
              <MatchMinutesList rows={rows} />
            </>}
      </div>
    </Modal>
  );
}

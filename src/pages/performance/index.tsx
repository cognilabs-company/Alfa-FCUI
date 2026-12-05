// @ts-nocheck
import React from 'react';
import { Icon } from '@/shared/ui/icons';
import {
  apiCreatePerformanceMatch, apiUpdatePerformanceMatch,
  apiDeletePerformanceMatch, apiPatchPerformanceMatchState,
} from '@/shared/api';
import {
  useCoachGroupsQuery, useAllMatchesQuery, useGroupRosterQuery,
} from '@/features/performance-table/model/use-performance-table';
import { SearchableSelect } from '@/shared/ui/controls';
import { PageIcon } from '@/shared/ui/page-head';
import { notify, confirmDialog } from '@/shared/ui/dialogs';
import { todayISO } from '@/shared/lib/format';
import { useQueryClient } from '@tanstack/react-query';

const I = Icon;
const MONTHS_UZ = ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun', 'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr'];
const monthName = (m) => MONTHS_UZ[m - 1] || '';
const matchMonth = (m) => (m.match_date ? Number(String(m.match_date).slice(5, 7)) : null);
const outcome = (h, a) => (h == null || a == null ? null : h > a ? 'W' : h < a ? 'L' : 'D');
const outWord = (o) => (o === 'W' ? 'G‘alaba' : o === 'L' ? 'Mag‘lubiyat' : o === 'D' ? 'Durang' : '—');
function initials(name) {
  const w = String(name || '').replace(/akad\.?/i, '').trim().split(/\s+/).filter(Boolean);
  if (!w.length) return '—';
  return (w[0][0] + (w[1] ? w[1][0] : (w[0][1] || ''))).toUpperCase();
}
function fmtDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return String(iso);
  return `${d.getDate()}-${monthName(d.getMonth() + 1).toLowerCase().slice(0, 3)}`;
}
const STATUS_META = {
  live: { cls: 'live', label: 'Jonli' },
  scheduled: { cls: 'sched', label: 'Rejada' },
  finished: { cls: 'fin', label: 'Tugadi' },
};
// Does this match have any real result data (vs an empty legacy grid column)?
const hasData = (m) => m.home_score != null || m.away_score != null || m.goals.length > 0 || m.participations.length > 0 || m.status === 'live';

// Build an API payload from a match (owner orientation — as returned by the "all" list)
function toPayload(m) {
  return {
    season_year: m.season_year,
    match_date: m.match_date || null,
    tour_label: m.tour_label || null,
    opponent: m.is_internal ? null : m.away_name,
    opponent_group_id: m.is_internal ? m.away_group_id : null,
    home_score: m.home_score ?? 0,
    away_score: m.away_score ?? 0,
    status: m.status || 'finished',
    live_minute: m.live_minute ?? null,
    participations: m.participations.map((p) => ({ student_id: p.student_id, status: p.status })),
    goals: m.goals.map((g) => ({ student_id: g.student_id, minute: g.minute, assist_student_id: g.assist_student_id ?? null })),
    subs: m.subs.map((s) => ({ out_student_id: s.out_student_id, in_student_id: s.in_student_id, minute: s.minute })),
  };
}

/* ---- small UI helpers: count-up animation, colored avatar ring, medals, scorers ---- */
function useCountUp(target, dur = 680) {
  const [v, setV] = React.useState(target);
  React.useEffect(() => {
    const to = Number(target) || 0;
    if (to === 0) { setV(0); return; }
    let raf; const start = performance.now();
    const tick = (now) => {
      const t = Math.min(1, (now - start) / dur);
      const e = 1 - Math.pow(1 - t, 3);
      setV(Math.round(to * e));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, dur]);
  return v;
}
function Num({ n }) { return <>{useCountUp(n)}</>; }

// deterministic hue from a name → a colored ring, identical in light & dark themes
function nameHue(name) { let h = 7; const s = String(name || ''); for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h % 360; }
function ringStyle(name, w = 2) { const h = nameHue(name); return { boxShadow: `inset 0 0 0 ${w}px hsl(${h} 62% 55% / 0.7)` }; }

const MEDAL = ['🥇', '🥈', '🥉'];

// goals scored by one side, sorted by minute
function scorersOf(m, groupId) {
  return m.goals.filter((g) => g.group_id === groupId)
    .sort((a, b) => (a.minute ?? 999) - (b.minute ?? 999))
    .map((g) => ({ name: g.student_name, minute: g.minute }));
}

export function PerformanceTable() {
  const qc = useQueryClient();
  const currentYear = new Date().getFullYear();

  const [seasonYear, setSeasonYear] = React.useState(currentYear);
  const [tab, setTab] = React.useState('jadval');        // jadval | guruhlar | stats
  const [selectedGroupId, setSelectedGroupId] = React.useState(null);
  const [jadvalGroup, setJadvalGroup] = React.useState('all');
  const [monthFilter, setMonthFilter] = React.useState('all');
  const [sortBy, setSortBy] = React.useState('goals');   // goals | assists | ga | games
  const [openId, setOpenId] = React.useState(null);      // match detail
  const [form, setForm] = React.useState(null);          // {mode:'add'} | {mode:'edit', match}

  const groupsQuery = useCoachGroupsQuery();
  const groups = groupsQuery.data || [];
  React.useEffect(() => {
    if (!selectedGroupId && groups.length > 0) setSelectedGroupId(groups[0].id);
  }, [groups, selectedGroupId]);

  const allQuery = useAllMatchesQuery(seasonYear, true);
  const allMatches = React.useMemo(() => (allQuery.data || []).filter(hasData), [allQuery.data]);

  function refetchAll() { qc.invalidateQueries({ queryKey: ['perf-all-matches'] }); }

  async function handleDelete(m) {
    const ok = await confirmDialog(`"${m.home_group_name} ${m.home_score ?? ''}:${m.away_score ?? ''} ${m.away_name || ''}" o‘yinini o‘chirasizmi?`, { danger: true });
    if (!ok) return false;
    try { await apiDeletePerformanceMatch(m.id); notify.success('O‘yin o‘chirildi'); refetchAll(); return true; }
    catch (e) { notify.error(e.message || 'Xatolik'); return false; }
  }

  const groupOptions = groups.map((g) => ({ value: String(g.id), label: g.name }));
  const yearOptions = [currentYear, currentYear - 1, currentYear - 2].map((y) => ({ value: String(y), label: String(y) }));

  if (groupsQuery.isLoading) return <div className="empty loading" style={{ padding: 64 }}>Yuklanmoqda…</div>;
  if (groupsQuery.isError) return <div className="empty" style={{ padding: 48, color: 'var(--danger)' }}>Guruhlarni yuklashda xatolik.</div>;
  if (groups.length === 0) return <div className="empty" style={{ padding: 48 }}>Sizga biriktirilgan guruh yo‘q.</div>;

  const openMatch = openId != null ? allMatches.find((m) => m.id === openId) : null;

  // ---- detail view takes over the page (one click in / one click back) ----
  if (openMatch) {
    return <MatchDetail m={openMatch} groups={groups} onBack={() => setOpenId(null)}
      onEdit={() => { setForm({ mode: 'edit', match: openMatch }); }}
      onDelete={async () => { if (await handleDelete(openMatch)) setOpenId(null); }}
      onChanged={refetchAll} />;
  }
  if (form) {
    return <MatchForm groups={groups} seasonYear={seasonYear} initial={form.mode === 'edit' ? form.match : null}
      defaultGroupId={selectedGroupId}
      onCancel={() => setForm(null)}
      onDone={() => { setForm(null); refetchAll(); }} />;
  }

  return (
    <div>
      <div className="page-head">
        <PageIcon icon={I.Trophy} />
        <div>
          <h1 className="page-title">Natijalar</h1>
          <div className="page-sub">Alpha FC akademiyasi · {seasonYear} · o‘yin natijalari, sostav va statistika</div>
        </div>
        <div className="page-actions" style={{ display: 'flex', gap: 10 }}>
          <SearchableSelect value={String(seasonYear)} onChange={(v) => setSeasonYear(Number(v))} options={yearOptions} style={{ minWidth: 96 }} />
          <button className="btn primary" onClick={() => setForm({ mode: 'add' })}><I.Plus size={16} /> O‘yin</button>
        </div>
      </div>

      <div className="perf-tabs" role="tablist">
        <button className="perf-tab" aria-selected={tab === 'jadval'} onClick={() => setTab('jadval')}><I.Target size={16} /> Jadval</button>
        <button className="perf-tab" aria-selected={tab === 'guruhlar'} onClick={() => setTab('guruhlar')}><I.Users size={16} /> O‘yinchilar</button>
        <button className="perf-tab" aria-selected={tab === 'stats'} onClick={() => setTab('stats')}><I.ChartBar size={16} /> Statistika</button>
      </div>

      {tab === 'jadval' && (
        <JadvalView matches={allMatches} groups={groups} groupOptions={groupOptions}
          jadvalGroup={jadvalGroup} setJadvalGroup={setJadvalGroup}
          monthFilter={monthFilter} setMonthFilter={setMonthFilter} seasonYear={seasonYear}
          loading={allQuery.isLoading} error={allQuery.isError} onOpen={setOpenId} />
      )}
      {tab === 'guruhlar' && (
        <GuruhlarView matches={allMatches} groups={groups} groupOptions={groupOptions}
          selectedGroupId={selectedGroupId} setSelectedGroupId={setSelectedGroupId}
          sortBy={sortBy} setSortBy={setSortBy} />
      )}
      {tab === 'stats' && <StatsView matches={allMatches} groups={groups} />}
    </div>
  );
}

/* ============================ JADVAL ============================ */
function JadvalView({ matches, groups, groupOptions, jadvalGroup, setJadvalGroup, monthFilter, setMonthFilter, seasonYear, loading, error, onOpen }) {
  const gid = jadvalGroup === 'all' ? null : Number(jadvalGroup);
  const scoped = React.useMemo(() => (gid ? matches.filter((m) => m.home_group_id === gid || m.away_group_id === gid) : matches), [matches, gid]);
  const monthsAvailable = React.useMemo(() => {
    const s = new Set(); scoped.forEach((m) => { const mm = matchMonth(m); if (mm) s.add(mm); });
    return [...s].sort((a, b) => b - a);
  }, [scoped]);
  const list = React.useMemo(() => {
    const l = monthFilter === 'all' ? scoped : scoped.filter((m) => matchMonth(m) === Number(monthFilter));
    // live first, then newest date
    return [...l].sort((a, b) => (b.status === 'live') - (a.status === 'live')
      || String(b.match_date || '').localeCompare(String(a.match_date || '')) || b.id - a.id);
  }, [scoped, monthFilter]);

  const monthOptions = [{ value: 'all', label: 'Butun mavsum' }, ...monthsAvailable.map((m) => ({ value: String(m), label: `${monthName(m)} ${seasonYear}` }))];

  return (
    <>
      <div className="pf-filters">
        <SearchableSelect value={jadvalGroup} onChange={(v) => { setJadvalGroup(v); setMonthFilter('all'); }}
          options={[{ value: 'all', label: 'Barcha guruhlar' }, ...groupOptions]} style={{ minWidth: 210 }} />
        <SearchableSelect value={monthFilter} onChange={setMonthFilter} options={monthOptions} style={{ minWidth: 168 }} />
        <span className="grow" />
      </div>

      {loading && <div className="empty loading" style={{ padding: 48 }}>Yuklanmoqda…</div>}
      {error && <div className="alert danger" style={{ marginTop: 12 }}>Natijalarni yuklashda xatolik.</div>}
      {!loading && !error && (list.length === 0
        ? <div className="card empty" style={{ padding: 48, marginTop: 14 }}>
            <div style={{ fontSize: 15, color: 'var(--text)', fontWeight: 750 }}>O‘yin topilmadi</div>
            <div style={{ color: 'var(--muted)', marginTop: 6 }}>Yuqoridagi “O‘yin” tugmasi orqali yangi o‘yin qo‘shing.</div>
          </div>
        : <MonthSections list={list} gid={gid} onOpen={onOpen} />)}
    </>
  );
}

function MonthSections({ list, gid, onOpen }) {
  const byMonth = []; let cur = Symbol();
  list.forEach((m) => { const mm = matchMonth(m); if (mm !== cur) { cur = mm; byMonth.push({ month: mm, items: [] }); } byMonth[byMonth.length - 1].items.push(m); });
  return <>{byMonth.map((grp, gi) => (
    <div key={gi}>
      <div className="perf-month-head">{grp.month ? monthName(grp.month) : 'Sana yo‘q'}</div>
      <div className="perf-grid">{grp.items.map((m) => <MatchCard key={m.id} m={m} gid={gid} onOpen={onOpen} />)}</div>
    </div>
  ))}</>;
}

// cosmetic orientation: when filtered by a group that is the away side, show it first
function displaySides(m, gid) {
  const flip = gid && m.is_internal && m.away_group_id === gid;
  if (flip) return { hName: m.away_name, hOurs: true, hScore: m.away_score, hGid: m.away_group_id, aName: m.home_group_name, aOurs: true, aScore: m.home_score, aGid: m.home_group_id };
  return { hName: m.home_group_name, hOurs: true, hScore: m.home_score, hGid: m.home_group_id, aName: m.away_name, aOurs: m.is_internal, aScore: m.away_score, aGid: m.is_internal ? m.away_group_id : null };
}
// compact "surname, surname +N" preview for a scorers list
function scorerPreview(list, max = 2) {
  if (!list.length) return '';
  const names = list.map((s) => String(s.name || '').trim().split(/\s+/)[0]);
  const head = names.slice(0, max).join(', ');
  return head + (names.length > max ? ` +${names.length - max}` : '');
}

function MatchCard({ m, gid, onOpen }) {
  const d = displaySides(m, gid);
  const o = outcome(d.hScore, d.aScore);
  const st = STATUS_META[m.status] || STATUS_META.finished;
  const isLive = m.status === 'live';
  const homeScorers = scorerPreview(scorersOf(m, d.hGid));
  const awayScorers = d.aGid ? scorerPreview(scorersOf(m, d.aGid)) : (!m.is_internal && (d.aScore ?? 0) > 0 ? `${d.aScore} gol` : '');
  const hasScorers = Boolean(homeScorers || awayScorers);
  return (
    <div className={'perf-match clickable' + (isLive ? ' islive' : o ? ' res-' + o : '')} role="button" tabIndex={0}
      onClick={() => onOpen(m.id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(m.id); } }}>
      <div className="perf-cardtop">
        {m.is_internal ? <span className="pf-status" style={{ background: 'var(--accent-softer)', color: 'var(--accent-ink)' }}><I.Flag size={11} /> Ichki</span> : <span />}
        <span className={'pf-status ' + st.cls}>{isLive ? <span className="pf-dot" /> : null}{st.label}{isLive && m.live_minute != null ? ` ${m.live_minute}’` : ''}</span>
      </div>
      <div className="perf-mhead">
        <div className="perf-sideflex" style={{ justifyContent: 'flex-end' }}>
          <div className="perf-side home"><span className="nm">{d.hName}</span><span className="tag">biz</span></div>
          <span className="perf-badge ours" style={ringStyle(d.hName, 2)}>{initials(d.hName)}</span>
        </div>
        <div className={'perf-score' + (isLive ? ' live' : '')}>{d.hScore ?? '–'}<span className="dash">:</span>{d.aScore ?? '–'}</div>
        <div className="perf-sideflex">
          <span className={'perf-badge' + (d.aOurs ? ' ours' : '')} style={ringStyle(d.aName || 'R', 2)}>{initials(d.aName)}</span>
          <div className="perf-side away"><span className="nm">{d.aName || '—'}</span><span className="tag">{m.is_internal ? 'biz' : 'raqib'}</span></div>
        </div>
      </div>
      {hasScorers && (
        <div className="perf-scoreline">
          <span className="h">{homeScorers && <>⚽ {homeScorers}</>}</span>
          <span className="a">{awayScorers && <>{awayScorers} ⚽</>}</span>
        </div>
      )}
      <div className="perf-meta">
        {o && !isLive && <span className={'perf-respill ' + o}>{outWord(o)}</span>}
        {m.tour_label && <span className="mt">{m.tour_label}</span>}
        {m.match_date && <span className="mt">{fmtDate(m.match_date)}</span>}
        <I.ChevronRight size={15} className="perf-chev" style={{ transform: 'none', marginLeft: 'auto' }} />
      </div>
    </div>
  );
}

/* ============================ MATCH DETAIL ============================ */
function sideList(m, groupId) {
  const parts = m.participations.filter((p) => p.group_id === groupId);
  const goalsBy = {}; const assistBy = {};
  m.goals.forEach((g) => { if (g.group_id === groupId) goalsBy[g.student_id] = (goalsBy[g.student_id] || 0) + 1; if (g.assist_student_id && g.group_id === groupId) assistBy[g.assist_student_id] = (assistBy[g.assist_student_id] || 0) + 1; });
  const subIn = {}; const subOut = {};
  m.subs.forEach((s) => { if (s.group_id === groupId) { subIn[s.in_student_id] = s.minute; subOut[s.out_student_id] = s.minute; } });
  const start = parts.filter((p) => p.status === 'start');
  const sub = parts.filter((p) => p.status === 'sub');
  const out = parts.filter((p) => p.status === 'out');
  return { start, sub, out, goalsBy, assistBy, subIn, subOut };
}

function MatchDetail({ m, groups, onBack, onEdit, onDelete, onChanged }) {
  const st = STATUS_META[m.status] || STATUS_META.finished;
  const isLive = m.status === 'live';
  const o = outcome(m.home_score, m.away_score);
  const homeId = m.home_group_id;
  const awayId = m.is_internal ? m.away_group_id : null;
  const homeScorers = scorersOf(m, homeId);
  const awayScorers = m.is_internal ? scorersOf(m, awayId) : [];

  // merged event timeline (goals + subs), sorted by minute
  const events = [];
  m.goals.forEach((g) => events.push({ type: 'goal', min: g.minute, side: g.group_id === homeId ? 'h' : 'a', name: g.student_name, assist: g.assist_name }));
  m.subs.forEach((s) => events.push({ type: 'sub', min: s.minute, side: s.group_id === homeId ? 'h' : 'a', inn: s.in_name, out: s.out_name }));
  // external opponent goals (no players): synth from score minus our goals — show as plain markers
  if (!m.is_internal) {
    const ourGoals = m.goals.length;
    const oppGoals = (m.away_score ?? 0);
    for (let i = 0; i < Math.max(0, oppGoals); i++) events.push({ type: 'goal', min: null, side: 'a', name: m.away_name, opp: true });
  }
  events.sort((a, b) => (a.min ?? 999) - (b.min ?? 999));

  return (
    <div>
      <div className="pf-subhead">
        <button className="pf-back" onClick={onBack}><I.ChevronLeft size={16} /> Orqaga</button>
        <span className="sp" />
        <div className="page-actions">
          <button className="btn" onClick={onEdit}><I.Edit size={15} /> Tahrirlash</button>
          <button className="btn ghost danger-ghost" onClick={onDelete}><I.Trash2 size={15} /> O‘chirish</button>
        </div>
      </div>

      {/* hero scoreboard */}
      <div className={'pf-hero' + (isLive ? ' islive' : '')}>
        <div className="pf-hero-pitch" aria-hidden="true" />
        <div className="pf-hero-top">
          {m.is_internal && <span className="pf-status" style={{ background: 'var(--frame-line)', color: 'var(--accent)' }}><I.Flag size={11} /> Ichki o‘yin</span>}
          <span className={'pf-status ' + st.cls}>{isLive ? <span className="pf-dot" /> : null}{st.label}{isLive && m.live_minute != null ? ` · ${m.live_minute}’` : ''}</span>
        </div>
        <div className="pf-hero-grid">
          <div className="pf-hero-side">
            <span className="pf-hero-badge ours" style={ringStyle(m.home_group_name, 2)}>{initials(m.home_group_name)}</span>
            <span className="nm">{m.home_group_name}</span><span className="tg">biz</span>
            {homeScorers.length > 0 && <div className="pf-hero-scorers">{homeScorers.map((s, i) => <span key={i}>⚽ {s.name}{s.minute != null ? ` ${s.minute}’` : ''}</span>)}</div>}
          </div>
          <div className={'pf-hero-score' + (isLive ? ' live' : '')}>{m.home_score ?? '–'} <span className="pf-hero-colon">:</span> {m.away_score ?? '–'}</div>
          <div className="pf-hero-side">
            <span className={'pf-hero-badge' + (m.is_internal ? ' ours' : '')} style={ringStyle(m.away_name || 'R', 2)}>{initials(m.away_name)}</span>
            <span className="nm">{m.away_name || '—'}</span><span className="tg">{m.is_internal ? 'biz' : 'raqib'}</span>
            {m.is_internal
              ? (awayScorers.length > 0 && <div className="pf-hero-scorers">{awayScorers.map((s, i) => <span key={i}>⚽ {s.name}{s.minute != null ? ` ${s.minute}’` : ''}</span>)}</div>)
              : ((m.away_score ?? 0) > 0 && <div className="pf-hero-scorers"><span>⚽ {m.away_score} gol</span></div>)}
          </div>
        </div>
        <div className="pf-hero-meta">
          {o && !isLive && <span className={'pf-respill-lg ' + o}>{outWord(o)}</span>}
          {m.tour_label && <span>{m.tour_label}</span>}
          {m.match_date && <span>· {fmtDate(m.match_date)}</span>}
        </div>
      </div>

      {/* live control panel */}
      {isLive ? <LivePanel m={m} onChanged={onChanged} /> : (
        m.status === 'scheduled'
          ? <StartLive m={m} onChanged={onChanged} />
          : null
      )}

      {/* comparison stats (internal matches — both sides are ours) */}
      {m.is_internal && <MatchStats m={m} homeId={homeId} awayId={awayId} />}

      {/* timeline */}
      {events.length > 0 && (
        <div className="pf-sec">
          <h4 className="pf-sec-h"><I.Activity size={14} /> O‘yin voqealari</h4>
          <div className="pf-tl">
            {events.map((e, i) => (
              <div className="pf-tl-ev" key={i}>
                <div>{e.side === 'h' && <EventChip e={e} />}</div>
                <div className="pf-tl-min">{e.min != null ? `${e.min}’` : '—'}</div>
                <div>{e.side === 'a' && <EventChip e={e} right />}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* lineups */}
      <div className="pf-sec">
        <h4 className="pf-sec-h"><I.Users size={14} /> Tarkiblar</h4>
        <div className="pf-lineups">
          <LineupCol m={m} groupId={homeId} name={m.home_group_name} ours />
          {m.is_internal
            ? <LineupCol m={m} groupId={awayId} name={m.away_name} ours />
            : <OpponentCol m={m} />}
        </div>
        <div className="perf-legend" style={{ marginTop: 14 }}>
          <span><i style={{ background: 'var(--accent)' }} />Asosiy</span>
          <span><i style={{ background: 'var(--info)' }} />Zaxiradan</span>
          <span><i style={{ background: 'var(--muted)' }} />O‘ynamadi</span>
          <span>⚽ gol · 🅰 assist · ↑ kirdi · ↓ chiqdi</span>
        </div>
      </div>
    </div>
  );
}

function MatchStats({ m, homeId, awayId }) {
  const subsH = m.subs.filter((s) => s.group_id === homeId).length;
  const subsA = m.subs.filter((s) => s.group_id === awayId).length;
  const startH = m.participations.filter((p) => p.group_id === homeId && p.status === 'start').length;
  const startA = m.participations.filter((p) => p.group_id === awayId && p.status === 'start').length;
  const rows = [
    { k: 'Gollar', h: m.home_score ?? 0, a: m.away_score ?? 0 },
    { k: 'Almashtirishlar', h: subsH, a: subsA },
    { k: 'Asosiy tarkib', h: startH, a: startA },
  ];
  return (
    <div className="pf-sec">
      <h4 className="pf-sec-h"><I.ChartBar size={14} /> O‘yin ko‘rsatkichlari</h4>
      <div className="pf-cmp">
        {rows.map((r, i) => {
          const tot = (r.h + r.a) || 1;
          const hp = Math.round((r.h / tot) * 100);
          const lead = r.h === r.a ? '' : r.h > r.a ? ' h' : ' a';
          return (
            <div className="pf-cmp-row" key={i}>
              <span className={'hv' + lead}>{r.h}</span>
              <div className="pf-cmp-mid">
                <div className="pf-cmp-lbl">{r.k}</div>
                <div className="pf-cmp-bar"><span className="h" style={{ width: hp + '%' }} /><span className="a" style={{ width: (100 - hp) + '%' }} /></div>
              </div>
              <span className={'av' + lead}>{r.a}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function EventChip({ e, right }) {
  if (e.type === 'goal') {
    return <span className={'pf-ev goal' + (right ? ' r' : '')}>
      <span className="ic">⚽</span>
      <span className="bd"><span className="nm">{e.name}</span>{e.assist ? <span className="sub2">🅰 {e.assist}</span> : null}</span>
    </span>;
  }
  return <span className={'pf-ev sub' + (right ? ' r' : '')}>
    <span className="ic">⇄</span>
    <span className="bd"><span className="nm in">↑ {e.inn}</span><span className="sub2 out">↓ {e.out}</span></span>
  </span>;
}

function LineupCol({ m, groupId, name, ours }) {
  const L = sideList(m, groupId);
  const row = (p) => {
    const g = L.goalsBy[p.student_id] || 0, a = L.assistBy[p.student_id] || 0;
    const inMin = L.subIn[p.student_id], outMin = L.subOut[p.student_id];
    return (
      <div className={'pf-lu-row' + (p.status === 'out' ? ' outp' : '')} key={p.student_id}>
        <span className={'pos ' + p.status} />
        <span className="nm">{p.student_name}</span>
        {g > 0 && <span className="pf-mk g">⚽{g > 1 ? '×' + g : ''}</span>}
        {a > 0 && <span className="pf-mk a">🅰{a > 1 ? '×' + a : ''}</span>}
        {inMin !== undefined && <span className="pf-mk si" title="Zaxiradan kirdi">↑{inMin != null ? `${inMin}’` : ''}</span>}
        {outMin !== undefined && <span className="pf-mk so" title="Maydondan chiqdi">↓{outMin != null ? `${outMin}’` : ''}</span>}
      </div>
    );
  };
  return (
    <div className="pf-lu-col">
      <div className="pf-lu-h"><span className={'bdg' + (ours ? ' ours' : '')}>{initials(name)}</span>{name}</div>
      {L.start.length > 0 && <><div className="pf-lu-grp">Asosiy tarkib</div>{L.start.map(row)}</>}
      {L.sub.length > 0 && <><div className="pf-lu-grp">Zaxira</div>{L.sub.map(row)}</>}
      {L.out.length > 0 && <><div className="pf-lu-grp">O‘ynamadi</div>{L.out.map(row)}</>}
      {L.start.length + L.sub.length + L.out.length === 0 && <div style={{ color: 'var(--muted)', fontWeight: 650, fontSize: 13 }}>Tarkib kiritilmagan.</div>}
    </div>
  );
}

function OpponentCol({ m }) {
  return (
    <div className="pf-lu-col">
      <div className="pf-lu-h"><span className="bdg">{initials(m.away_name)}</span>{m.away_name || 'Raqib'}</div>
      <div style={{ color: 'var(--muted)', fontWeight: 650, fontSize: 13 }}>
        Tashqi raqib · {m.away_score ?? 0} gol urdi.
      </div>
    </div>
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
  return <div className="pf-sec" style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
    <div style={{ fontWeight: 750 }}>Bu o‘yin rejalashtirilgan.</div>
    <button className="btn primary" onClick={go} disabled={busy}><I.Clock size={15} /> Jonli boshlash</button>
  </div>;
}

function LivePanel({ m, onChanged }) {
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
    const ps = lineup(gid);
    return ps.filter((p) => (p.status === 'start' && !subbedOut.has(p.student_id)) || (p.status === 'sub' && subbedIn.has(p.student_id)));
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

  return (
    <div className="pf-live">
      <div className="pf-live-h"><span className="pf-status live"><span className="pf-dot" /> Jonli boshqaruv</span></div>
      <div className="pf-live-minrow">
        <button className="pf-rbtn" onClick={() => setMin(minute - 1)} disabled={busy}>−</button>
        <div className="pf-min-big">{minute}’</div>
        <button className="pf-rbtn" onClick={() => setMin(minute + 1)} disabled={busy}>+</button>
      </div>
      <div className="pf-live-grid">
        <div className="pf-live-side">
          <div className="nm">{m.home_group_name}</div>
          <div className="pf-min-big" style={{ fontSize: '1.7rem' }}>{m.home_score ?? 0}</div>
          <button className="pf-qbtn" onClick={() => setPick({ kind: 'goal', side: 'h' })} disabled={busy}>⚽ Gol</button>
          <button className="pf-qbtn ghost" onClick={() => setPick({ kind: 'sub', side: 'h' })} disabled={busy}>⇄ Almashtirish</button>
        </div>
        <div className="pf-live-side">
          <div className="nm">{m.away_name}</div>
          <div className="pf-min-big" style={{ fontSize: '1.7rem' }}>{m.away_score ?? 0}</div>
          {m.is_internal
            ? <>
                <button className="pf-qbtn" onClick={() => setPick({ kind: 'goal', side: 'a' })} disabled={busy}>⚽ Gol</button>
                <button className="pf-qbtn ghost" onClick={() => setPick({ kind: 'sub', side: 'a' })} disabled={busy}>⇄ Almashtirish</button>
              </>
            : <button className="pf-qbtn ghost" onClick={oppGoal} disabled={busy}>⚽ Raqib goli</button>}
        </div>
      </div>

      {pick && pick.kind === 'goal' && (
        <GoalPick side={pick.side} onField={onField(sideGroup(pick.side))} onAdd={addGoal} onCancel={() => setPick(null)} busy={busy} />
      )}
      {pick && pick.kind === 'sub' && (
        <SubPick side={pick.side} onField={onField(sideGroup(pick.side))} bench={inCandidates(sideGroup(pick.side))} onAdd={addSub} onCancel={() => setPick(null)} busy={busy} />
      )}

      <div className="pf-live-foot">
        <button className="btn primary block" onClick={finish} disabled={busy}><I.Check size={15} /> O‘yinni yakunlash</button>
      </div>
    </div>
  );
}

function GoalPick({ side, onField, onAdd, onCancel, busy }) {
  const [scorer, setScorer] = React.useState('');
  const [assist, setAssist] = React.useState('');
  const opts = onField.map((p) => ({ value: String(p.student_id), label: p.student_name }));
  return (
    <div className="pf-pick">
      <div className="pf-pick-h">Kim gol urdi?</div>
      <div className="pf-pick-row">
        <div style={{ flex: 2, minWidth: 180 }}><SearchableSelect value={scorer} onChange={setScorer} options={opts} placeholder="Gol urgan" /></div>
        <div style={{ flex: 2, minWidth: 180 }}><SearchableSelect value={assist} onChange={setAssist} options={[{ value: '', label: 'Assist yo‘q' }, ...opts.filter((o) => o.value !== scorer)]} placeholder="Assist (ixtiyoriy)" /></div>
      </div>
      <div className="pf-pick-row">
        <button className="btn primary" onClick={() => onAdd(side, scorer, assist)} disabled={busy || !scorer}>Qo‘shish</button>
        <button className="btn ghost" onClick={onCancel} disabled={busy}>Bekor</button>
      </div>
    </div>
  );
}

function SubPick({ side, onField, bench, onAdd, onCancel, busy }) {
  const [out, setOut] = React.useState('');
  const [inn, setInn] = React.useState('');
  const outOpts = onField.map((p) => ({ value: String(p.student_id), label: p.student_name }));
  const inOpts = bench.map((p) => ({ value: String(p.student_id), label: p.student_name }));
  return (
    <div className="pf-pick">
      <div className="pf-pick-h">Almashtirish</div>
      <div className="pf-pick-row">
        <div style={{ flex: 2, minWidth: 160 }}><SearchableSelect value={out} onChange={setOut} options={outOpts} placeholder="↓ Chiqdi (maydondan)" /></div>
        <div style={{ flex: 2, minWidth: 160 }}><SearchableSelect value={inn} onChange={setInn} options={inOpts} placeholder="↑ Kirdi (maydonda yo‘q)" /></div>
      </div>
      {inOpts.length === 0 && <div style={{ color: 'var(--muted)', fontSize: 12.5, fontWeight: 650, marginBottom: 8 }}>Kiritish uchun o‘yinchi yo‘q (hamma maydonda).</div>}
      <div className="pf-pick-row">
        <button className="btn primary" onClick={() => onAdd(side, out, inn)} disabled={busy || !out || !inn}>Qo‘shish</button>
        <button className="btn ghost" onClick={onCancel} disabled={busy}>Bekor</button>
      </div>
    </div>
  );
}

/* ============================ O'YINCHILAR (leaderboard) ============================ */
const METRIC_LABEL = { goals: 'Gol', assists: 'Assist', ga: 'G+A', games: 'O‘yin' };
function Podium({ top, groupName, sortBy }) {
  const label = METRIC_LABEL[sortBy] || 'Gol';
  // visual order: 2nd · 1st (center, raised) · 3rd
  const order = top.length >= 3 ? [top[1], top[0], top[2]] : top;
  return (
    <div className="pf-podium">
      {order.map((pl) => {
        const place = top.indexOf(pl); // 0,1,2
        return (
          <div className={'pf-pod p' + (place + 1)} key={pl.id}>
            <div className="pf-pod-medal">{MEDAL[place]}</div>
            <div className="pf-pod-av" style={ringStyle(pl.name, 3)}>
              {initials(pl.name)}
              <span className="pf-pod-rank">{place + 1}</span>
            </div>
            <div className="pf-pod-nm">{pl.name}</div>
            <div className="pf-pod-gr">{groupName}</div>
            <div className="pf-pod-big"><b><Num n={pl[sortBy]} /></b><span>{label}</span></div>
            <div className="pf-pod-mini">
              <span>⚽ {pl.goals}</span><span>🅰 {pl.assists}</span><span>{pl.games} o‘yin</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function GuruhlarView({ matches, groups, groupOptions, selectedGroupId, setSelectedGroupId, sortBy, setSortBy }) {
  const scoped = React.useMemo(() => matches.filter((m) => m.home_group_id === selectedGroupId || m.away_group_id === selectedGroupId), [matches, selectedGroupId]);
  const list = React.useMemo(() => {
    if (!selectedGroupId) return [];
    const map = {};
    const ensure = (id, name) => { if (!map[id]) map[id] = { id, name, goals: 0, assists: 0, games: 0, starts: 0, subs: 0 }; return map[id]; };
    scoped.forEach((m) => {
      m.participations.filter((p) => p.group_id === selectedGroupId).forEach((p) => {
        const e = ensure(p.student_id, p.student_name);
        if (p.status === 'start') { e.games++; e.starts++; } else if (p.status === 'sub') { e.games++; e.subs++; }
      });
      m.goals.filter((g) => g.group_id === selectedGroupId).forEach((g) => {
        ensure(g.student_id, g.student_name).goals++;
        if (g.assist_student_id) ensure(g.assist_student_id, g.assist_name || '—').assists++;
      });
    });
    const arr = Object.values(map).map((e) => ({ ...e, ga: e.goals + e.assists }));
    const key = sortBy;
    arr.sort((a, b) => (b[key] - a[key]) || (b.ga - a.ga) || (b.goals - a.goals) || (b.games - a.games));
    return arr;
  }, [scoped, selectedGroupId, sortBy]);

  const groupName = (groups.find((g) => g.id === selectedGroupId) || {}).name;
  const sm = summarize(scoped, selectedGroupId);

  return (
    <>
      <div className="pf-filters">
        <SearchableSelect value={String(selectedGroupId || '')} onChange={(v) => setSelectedGroupId(Number(v))} options={groupOptions} style={{ minWidth: 220 }} />
        <span className="grow" />
      </div>
      <div className="pf-summary">
        <span className="s"><b>{sm.n}</b> o‘yin</span><span className="dotsep">·</span>
        <span className="s w"><b>{sm.w}</b>G</span><span className="s d"><b>{sm.d}</b>D</span><span className="s l"><b>{sm.l}</b>M</span>
        <span className="dotsep">·</span><span className="s"><b>{sm.gf}:{sm.ga}</b> gollar</span>
        <span className="dotsep">·</span><span className="s"><b>{sm.cs}</b> toza himoya</span>
      </div>

      {list.length === 0
        ? <div className="card empty" style={{ padding: 48, marginTop: 14 }}>
            <div style={{ fontSize: 15, color: 'var(--text)', fontWeight: 750 }}>Bu guruhda hali statistika yo‘q</div>
            <div style={{ color: 'var(--muted)', marginTop: 6 }}>O‘yin qo‘shilgach, o‘yinchilar reytingi shu yerda chiqadi.</div>
          </div>
        : (() => {
            const hasPodium = list.length >= 3;
            const rest = hasPodium ? list.slice(3) : list;
            return <>
              <div className="perf-sortrow">
                <span className="lbl">Saralash:</span>
                <button className="perf-pill" aria-pressed={sortBy === 'goals'} onClick={() => setSortBy('goals')}>⚽ Gol</button>
                <button className="perf-pill" aria-pressed={sortBy === 'assists'} onClick={() => setSortBy('assists')}>🅰 Assist</button>
                <button className="perf-pill" aria-pressed={sortBy === 'ga'} onClick={() => setSortBy('ga')}>G+A</button>
                <button className="perf-pill" aria-pressed={sortBy === 'games'} onClick={() => setSortBy('games')}>O‘yin</button>
              </div>
              {hasPodium && <Podium top={list.slice(0, 3)} groupName={groupName} sortBy={sortBy} />}
              {rest.length > 0 && (
                <div className="perf-players">
                  <div className="perf-ptitle">{hasPodium ? 'Barcha o‘yinchilar' : `O‘yinchilar — ${groupName || ''}`}</div>
                  {rest.map((pl, i) => {
                    const rank = hasPodium ? i + 4 : i + 1;
                    return (
                      <div className="perf-prow" key={pl.id}>
                        <span className={'perf-rank' + (rank <= 3 ? ' r' + rank : '')}>{rank}</span>
                        <span className="perf-pav" style={ringStyle(pl.name)}>{initials(pl.name)}</span>
                        <div className="perf-pid"><div className="nm">{pl.name}</div><div className="mt">{groupName}</div></div>
                        <div className="perf-pmini">
                          <div className="perf-mini g"><div className="v">{pl.goals}</div><div className="k">Gol</div></div>
                          <div className="perf-mini"><div className="v" style={{ color: 'var(--info)' }}>{pl.assists}</div><div className="k">Assist</div></div>
                          <div className="perf-mini"><div className="v">{pl.games}</div><div className="k">O‘yin</div></div>
                          <div className="perf-mini"><div className="v">{pl.starts}</div><div className="k">Asosiy</div></div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>;
          })()}
    </>
  );
}

/* ============================ STATISTIKA (head coach) ============================ */
function forGroup(m, gid) {
  const isHome = m.home_group_id === gid;
  return { gf: (isHome ? m.home_score : m.away_score) ?? 0, ga: (isHome ? m.away_score : m.home_score) ?? 0 };
}
function summarize(list, gid) {
  let w = 0, d = 0, l = 0, gf = 0, ga = 0, cs = 0;
  list.forEach((m) => {
    const r = gid ? forGroup(m, gid) : { gf: m.home_score ?? 0, ga: m.away_score ?? 0 };
    const o = outcome(r.gf, r.ga);
    if (o === 'W') w++; else if (o === 'D') d++; else if (o === 'L') l++;
    gf += r.gf; ga += r.ga; if (r.ga === 0 && (m.home_score != null)) cs++;
  });
  return { n: list.length, w, d, l, gf, ga, cs };
}

function StatsView({ matches, groups }) {
  const played = matches.filter((m) => m.home_score != null && m.status !== 'scheduled');
  const sm = summarize(played, null);

  const scorers = React.useMemo(() => aggregatePeople(played, 'goal'), [played]);
  const assisters = React.useMemo(() => aggregatePeople(played, 'assist'), [played]);

  const perGroup = React.useMemo(() => groups.map((g) => {
    const gm = played.filter((m) => m.home_group_id === g.id || m.away_group_id === g.id);
    const s = summarize(gm, g.id);
    const form = [...gm].sort((a, b) => String(b.match_date || '').localeCompare(String(a.match_date || ''))).slice(0, 5)
      .map((m) => { const r = forGroup(m, g.id); return outcome(r.gf, r.ga); }).filter(Boolean).reverse();
    return { id: g.id, name: g.name, ...s, form };
  }).filter((x) => x.n > 0).sort((a, b) => (b.w * 3 + b.d) - (a.w * 3 + a.d)), [played, groups]);

  const biggest = React.useMemo(() => {
    let best = null;
    played.forEach((m) => { const diff = (m.home_score ?? 0) - (m.away_score ?? 0); if (diff > 0 && (!best || diff > best.diff)) best = { diff, m }; });
    return best;
  }, [played]);

  return (
    <>
      <div className="pf-dash">
        <div className="pf-kpi accent"><div className="v"><Num n={sm.n} /></div><div className="k">Jami o‘yin</div><div className="sub">{sm.w} g‘alaba · {sm.d} durang · {sm.l} mag‘lub</div></div>
        <div className="pf-kpi"><div className="v" style={{ color: 'var(--success)' }}><Num n={sm.n ? Math.round((sm.w / sm.n) * 100) : 0} />%</div><div className="k">G‘alaba ulushi</div><div className="sub">{sm.w} / {sm.n} o‘yin</div></div>
        <div className="pf-kpi"><div className="v">{sm.gf}:{sm.ga}</div><div className="k">Gollar (urildi:yedi)</div><div className="sub">O‘rtacha {sm.n ? (sm.gf / sm.n).toFixed(1) : 0} gol/o‘yin</div></div>
        <div className="pf-kpi"><div className="v"><Num n={sm.cs} /></div><div className="k">Toza himoya</div><div className="sub">Gol yemagan o‘yinlar</div></div>
        {biggest && <div className="pf-kpi"><div className="v">{biggest.m.home_score}:{biggest.m.away_score}</div><div className="k">Eng katta g‘alaba</div><div className="sub">{biggest.m.home_group_name} — {biggest.m.away_name}</div></div>}
      </div>

      <div className="pf-sec" style={{ padding: 0 }}>
        <div className="perf-ptitle">Guruhlar reytingi</div>
        <div className="pf-grouptable">
          {perGroup.map((g) => (
            <div className="pf-gt-row" key={g.id}>
              <div className="gnm">{g.name}</div>
              <div className="pf-gt-col"><div className="v">{g.w}-{g.d}-{g.l}</div><div className="k">G-D-M</div></div>
              <div className="pf-gt-col"><div className="v">{g.gf}:{g.ga}</div><div className="k">Gollar</div></div>
              <div className="pf-gt-col"><div className="pf-formchips">{g.form.length ? g.form.map((f, i) => <span className={'pf-fc ' + f} key={i}>{f === 'W' ? 'G' : f === 'D' ? 'D' : 'M'}</span>) : <span style={{ color: 'var(--muted)', fontSize: 12 }}>—</span>}</div><div className="k">So‘nggi 5</div></div>
            </div>
          ))}
        </div>
      </div>

      <div className="pf-lineups" style={{ marginTop: 14 }}>
        <PeopleBoard title="Eng ko‘p gol urganlar" people={scorers} groups={groups} unit="gol" accent="var(--success)" />
        <PeopleBoard title="Eng ko‘p assist berganlar" people={assisters} groups={groups} unit="assist" accent="var(--info)" />
      </div>
    </>
  );
}

function aggregatePeople(matches, kind) {
  const map = {};
  matches.forEach((m) => m.goals.forEach((g) => {
    if (kind === 'goal') { const k = g.student_id; if (!map[k]) map[k] = { id: k, name: g.student_name, gid: g.group_id, n: 0 }; map[k].n++; }
    else if (g.assist_student_id) { const k = g.assist_student_id; if (!map[k]) map[k] = { id: k, name: g.assist_name || '—', gid: g.group_id, n: 0 }; map[k].n++; }
  }));
  return Object.values(map).sort((a, b) => b.n - a.n).slice(0, 10);
}

function PeopleBoard({ title, people, groups, unit, accent }) {
  const gname = (id) => (groups.find((g) => g.id === id) || {}).name || '';
  return (
    <div className="perf-players" style={{ marginTop: 0 }}>
      <div className="perf-ptitle">{title}</div>
      {people.length === 0
        ? <div style={{ padding: 20, color: 'var(--muted)', fontWeight: 650 }}>Ma’lumot yo‘q.</div>
        : people.map((p, i) => (
          <div className={'perf-prow' + (i === 0 ? ' top' : '')} key={p.id}>
            <span className={'perf-rank' + (i < 3 ? ' r' + (i + 1) : '')}>{i + 1}</span>
            <span className="perf-pav" style={ringStyle(p.name)}>{initials(p.name)}</span>
            <div className="perf-pid"><div className="nm">{p.name}</div><div className="mt">{gname(p.gid)}</div></div>
            <div className="perf-pmini"><div className="perf-mini"><div className="v" style={{ color: accent }}><Num n={p.n} /></div><div className="k">{unit}</div></div></div>
          </div>
        ))}
    </div>
  );
}

/* one team's lineup column with its own search box (for the add/edit form) */
function SostavCol({ list, label, showHeader, sostav, setPStatus }) {
  const [q, setQ] = React.useState('');
  const term = q.trim().toLowerCase();
  const filtered = term ? list.filter((r) => String(r.student_name || '').toLowerCase().includes(term)) : list;
  const counts = list.reduce((a, r) => { const s = sostav[r.student_id]; if (s) a[s] = (a[s] || 0) + 1; return a; }, {});
  return (
    <div className="perf-sostav-col">
      {showHeader && (
        <div className="perf-sostav-head">
          <span className="bdg ours">{initials(label)}</span>
          <span className="nm">{label}</span>
          <span className="cnt">{counts.start || 0} asosiy · {counts.sub || 0} zaxira</span>
        </div>
      )}
      {list.length > 6 && (
        <div className="perf-sostav-search">
          <I.Users size={14} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="O‘yinchini qidirish…" />
        </div>
      )}
      <div className="perf-sostav-list">
        {filtered.map((r) => (
          <div className="perf-sostav-row" key={r.student_id}>
            <span className="nm">{r.student_name}</span>
            <div className="perf-s3">
              <button className={sostav[r.student_id] === 'start' ? 'on-s' : ''} onClick={() => setPStatus(r.student_id, 'start')}>Asosiy</button>
              <button className={sostav[r.student_id] === 'sub' ? 'on-z' : ''} onClick={() => setPStatus(r.student_id, 'sub')}>Zaxira</button>
              <button className={sostav[r.student_id] === 'out' ? 'on-x' : ''} onClick={() => setPStatus(r.student_id, 'out')}>O‘ynamadi</button>
            </div>
          </div>
        ))}
        {filtered.length === 0 && <div className="perf-sostav-empty">Topilmadi</div>}
      </div>
    </div>
  );
}

/* ============================ FORM (create + edit) ============================ */
function MatchForm({ groups, seasonYear, initial, defaultGroupId, onCancel, onDone }) {
  const editing = Boolean(initial);
  const initType = initial ? (initial.is_internal ? 'int' : 'ext') : 'ext';
  const [type, setType] = React.useState(initType);
  const [groupId, setGroupId] = React.useState(initial ? initial.home_group_id : (defaultGroupId || (groups[0] && groups[0].id) || null));
  const [opponentGroupId, setOpponentGroupId] = React.useState(initial && initial.is_internal ? initial.away_group_id : null);
  const [opponent, setOpponent] = React.useState(initial && !initial.is_internal ? (initial.away_name || '') : '');
  const [date, setDate] = React.useState(initial ? (initial.match_date || todayISO()) : todayISO());
  const [tour, setTour] = React.useState(initial ? (initial.tour_label || '') : '');
  const [status, setStatus] = React.useState(initial ? initial.status : 'finished');
  const [homeScore, setHomeScore] = React.useState(initial ? (initial.home_score ?? 0) : 0);
  const [awayScore, setAwayScore] = React.useState(initial ? (initial.away_score ?? 0) : 0);
  const [sostav, setSostav] = React.useState(() => {
    const o = {}; if (initial) initial.participations.forEach((p) => { o[p.student_id] = p.status; }); return o;
  });
  const [goals, setGoals] = React.useState(() => initial ? initial.goals.map((g) => ({ student_id: String(g.student_id), minute: g.minute ?? '', assist_student_id: g.assist_student_id ? String(g.assist_student_id) : '' })) : []);
  const [subs, setSubs] = React.useState(() => initial ? initial.subs.map((s) => ({ out_student_id: String(s.out_student_id), in_student_id: String(s.in_student_id), minute: s.minute ?? '' })) : []);
  const [saving, setSaving] = React.useState(false);

  const rosterA = useGroupRosterQuery(groupId, seasonYear, Boolean(groupId));
  const rosterB = useGroupRosterQuery(opponentGroupId, seasonYear, type === 'int' && Boolean(opponentGroupId));
  const rosterAList = rosterA.data || [];
  const rosterBList = type === 'int' ? (rosterB.data || []) : [];
  const allPlayers = [...rosterAList, ...rosterBList];
  const playerOptions = allPlayers.map((r) => ({ value: String(r.student_id), label: r.student_name }));

  const groupOptions = groups.map((g) => ({ value: String(g.id), label: g.name }));
  const oppOptions = groups.filter((g) => g.id !== groupId).map((g) => ({ value: String(g.id), label: g.name }));

  function setPStatus(sid, stt) { setSostav((prev) => ({ ...prev, [sid]: prev[sid] === stt ? undefined : stt })); }

  async function save() {
    if (!groupId) { notify.error('Guruhni tanlang'); return; }
    if (type === 'ext' && !opponent.trim()) { notify.error('Raqib nomini kiriting'); return; }
    if (type === 'int' && !opponentGroupId) { notify.error('Ikkinchi guruhni tanlang'); return; }
    const payload = {
      season_year: seasonYear,
      match_date: date || null,
      tour_label: tour.trim() || null,
      status,
      live_minute: status === 'live' ? (initial?.live_minute ?? 0) : null,
      home_score: Number(homeScore) || 0,
      away_score: Number(awayScore) || 0,
      opponent: type === 'ext' ? opponent.trim() : null,
      opponent_group_id: type === 'int' ? Number(opponentGroupId) : null,
      participations: Object.entries(sostav).filter(([, s]) => s).map(([sid, s]) => ({ student_id: Number(sid), status: s })),
      goals: goals.filter((g) => g.student_id).map((g) => ({ student_id: Number(g.student_id), minute: g.minute === '' || g.minute == null ? null : Number(g.minute), assist_student_id: g.assist_student_id ? Number(g.assist_student_id) : null })),
      subs: subs.filter((s) => s.out_student_id && s.in_student_id).map((s) => ({ out_student_id: Number(s.out_student_id), in_student_id: Number(s.in_student_id), minute: s.minute === '' || s.minute == null ? null : Number(s.minute) })),
    };
    setSaving(true);
    try {
      if (editing) await apiUpdatePerformanceMatch(initial.id, payload);
      else await apiCreatePerformanceMatch(groupId, payload);
      notify.success(editing ? 'O‘yin yangilandi' : 'O‘yin qo‘shildi');
      onDone();
    } catch (e) { notify.error(e.message || 'Saqlashda xatolik'); }
    finally { setSaving(false); }
  }

  const groupName = (groups.find((g) => g.id === groupId) || {}).name || 'Biz';
  const awayLabel = type === 'int' ? ((groups.find((g) => g.id === opponentGroupId) || {}).name || 'Ikkinchi guruh') : (opponent || 'Raqib');

  return (
    <div>
      <div className="pf-subhead">
        <button className="pf-back" onClick={onCancel}><I.ChevronLeft size={16} /> Orqaga</button>
        <div>
          <div className="ttl">{editing ? 'O‘yinni tahrirlash' : 'Yangi o‘yin'}</div>
          <div className="sub">{editing ? 'Hisob, tarkib, gollar va almashtirishlarni o‘zgartiring' : 'Hisob, tarkib, gollar va almashtirishlarni kiriting'}</div>
        </div>
        <span className="sp" />
      </div>

      <div className="card" style={{ overflow: 'hidden' }}>
        <div className="card-header">{editing ? <I.Edit size={18} /> : <I.Plus size={18} />}<span className="card-title">{editing ? 'O‘yin ma’lumotlari' : 'Yangi o‘yin qo‘shish'}</span></div>
        <div className="perf-form-b">
          <div className="perf-fgrid">
            <div className="perf-field">
              <label>O‘yin turi</label>
              <div className="perf-seg">
                <button className={type === 'ext' ? 'on' : ''} onClick={() => setType('ext')}>Tashqi raqib</button>
                <button className={type === 'int' ? 'on' : ''} onClick={() => setType('int')}>Ichki (guruhlararo)</button>
              </div>
            </div>
            <div className="perf-field">
              <label>Holat</label>
              <div className="perf-seg">
                <button className={'s-sched' + (status === 'scheduled' ? ' on' : '')} onClick={() => setStatus('scheduled')}><I.Clock size={14} /> Rejada</button>
                <button className={'s-live' + (status === 'live' ? ' on' : '')} onClick={() => setStatus('live')}>● Jonli</button>
                <button className={'s-fin' + (status === 'finished' ? ' on' : '')} onClick={() => setStatus('finished')}><I.Check size={14} /> Tugadi</button>
              </div>
            </div>
          </div>

          <div className="perf-fgrid">
            <div className="perf-field">
              <label>Guruh (biz)</label>
              <SearchableSelect value={String(groupId || '')} onChange={(v) => { setGroupId(Number(v)); if (!editing) { setSostav({}); setGoals([]); setSubs([]); } }} options={groupOptions} />
            </div>
            <div className="perf-field">
              <label>{type === 'ext' ? 'Raqib jamoa' : 'Ikkinchi guruh'}</label>
              {type === 'ext'
                ? <input type="text" value={opponent} onChange={(e) => setOpponent(e.target.value)} placeholder="Masalan: Pakhtakor akad." />
                : <SearchableSelect value={String(opponentGroupId || '')} onChange={(v) => setOpponentGroupId(Number(v))} options={oppOptions} placeholder="Tanlang" />}
            </div>
            <div className="perf-field">
              <label>Sana</label>
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div className="perf-field">
              <label>Tur / bosqich</label>
              <input type="text" value={tour} onChange={(e) => setTour(e.target.value)} placeholder="Masalan: Tur 8" />
            </div>
          </div>

          <div className="perf-field">
            <label>Hisob ({groupName} : {awayLabel})</label>
            <div className="perf-scorein">
              <input type="number" min="0" value={homeScore} onChange={(e) => setHomeScore(e.target.value)} />
              <span className="x">:</span>
              <input type="number" min="0" value={awayScore} onChange={(e) => setAwayScore(e.target.value)} />
            </div>
          </div>

          <div>
            <div className="perf-seclabel" style={{ marginBottom: 8 }}>Tarkib</div>
            {rosterA.isLoading ? <div style={{ color: 'var(--muted)', fontWeight: 600 }}>Yuklanmoqda…</div>
              : allPlayers.length === 0 ? <div style={{ color: 'var(--muted)', fontWeight: 600 }}>Bu guruhda o‘quvchi topilmadi.</div>
              : type === 'int'
                ? <div className="perf-sostav-cols">
                    <SostavCol list={rosterAList} label={groupName} showHeader sostav={sostav} setPStatus={setPStatus} />
                    <SostavCol list={rosterBList} label={awayLabel} showHeader sostav={sostav} setPStatus={setPStatus} />
                  </div>
                : <SostavCol list={rosterAList} label={groupName} showHeader={false} sostav={sostav} setPStatus={setPStatus} />}
          </div>

          <div>
            <div className="perf-seclabel" style={{ marginBottom: 10 }}>Gollar <span className="perf-tally">· Jami: <b>{goals.length}</b></span></div>
            {goals.map((g, i) => (
              <div className="perf-goalrow" style={{ gridTemplateColumns: '1fr 1fr 80px auto' }} key={i}>
                <SearchableSelect value={String(g.student_id || '')} onChange={(v) => setGoals((p) => p.map((x, j) => j === i ? { ...x, student_id: v } : x))} options={playerOptions} placeholder="Gol urgan" />
                <SearchableSelect value={String(g.assist_student_id || '')} onChange={(v) => setGoals((p) => p.map((x, j) => j === i ? { ...x, assist_student_id: v } : x))} options={[{ value: '', label: 'Assist yo‘q' }, ...playerOptions]} placeholder="Assist" />
                <input type="number" min="0" placeholder="daq" value={g.minute} onChange={(e) => setGoals((p) => p.map((x, j) => j === i ? { ...x, minute: e.target.value } : x))} />
                <button className="rm" onClick={() => setGoals((p) => p.filter((_, j) => j !== i))}><I.X size={16} /></button>
              </div>
            ))}
            <button className="btn ghost block" onClick={() => setGoals((p) => [...p, { student_id: '', minute: '', assist_student_id: '' }])}><I.Plus size={16} /> Gol qo‘shish</button>
          </div>

          <div>
            <div className="perf-seclabel" style={{ marginBottom: 10 }}>Almashtirishlar <span className="perf-tally">· Jami: <b>{subs.length}</b></span></div>
            {subs.map((s, i) => (
              <div className="perf-goalrow" style={{ gridTemplateColumns: '1fr 1fr 80px auto' }} key={i}>
                <SearchableSelect value={String(s.out_student_id || '')} onChange={(v) => setSubs((p) => p.map((x, j) => j === i ? { ...x, out_student_id: v } : x))} options={playerOptions} placeholder="↓ Chiqdi" />
                <SearchableSelect value={String(s.in_student_id || '')} onChange={(v) => setSubs((p) => p.map((x, j) => j === i ? { ...x, in_student_id: v } : x))} options={playerOptions} placeholder="↑ Kirdi" />
                <input type="number" min="0" placeholder="daq" value={s.minute} onChange={(e) => setSubs((p) => p.map((x, j) => j === i ? { ...x, minute: e.target.value } : x))} />
                <button className="rm" onClick={() => setSubs((p) => p.filter((_, j) => j !== i))}><I.X size={16} /></button>
              </div>
            ))}
            <button className="btn ghost block" onClick={() => setSubs((p) => [...p, { out_student_id: '', in_student_id: '', minute: '' }])}><I.Plus size={16} /> Almashtirish qo‘shish</button>
          </div>

          <div style={{ display: 'flex', gap: 10 }}>
            <button className="btn ghost" onClick={onCancel} disabled={saving}>Bekor</button>
            <button className="btn primary block" onClick={save} disabled={saving}>{saving ? 'Saqlanmoqda…' : (editing ? 'Saqlash' : 'Qo‘shish')}</button>
          </div>
        </div>
      </div>
    </div>
  );
}

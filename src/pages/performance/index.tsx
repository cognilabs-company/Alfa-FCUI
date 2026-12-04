// @ts-nocheck
/*
 * "Natijalar" — match results page.
 *
 *  index.tsx   page shell: typographic header, four key numbers, tabs, routing
 *  jadval.tsx  fixture list (season form line, live strip, month groups)
 *  detail.tsx  one match: scoreboard, timeline, formation, events, live desk
 *  players.tsx team of the season XI + ranking   stats.tsx  season dashboard
 *  form.tsx    create / edit a match
 *  pitch/      formation.ts (client-side shapes), Pitch.tsx (markings, line-up)
 */
import React from 'react';
import './performance.css';
import { Icon } from '@/shared/ui/icons';
import { apiDeletePerformanceMatch } from '@/shared/api';
import { useCoachGroupsQuery, useAllMatchesQuery } from '@/features/performance-table/model/use-performance-table';
import { SearchableSelect } from '@/shared/ui/controls';
import { notify, confirmDialog } from '@/shared/ui/dialogs';
import { useQueryClient } from '@tanstack/react-query';
import { hasData, summarize } from './lib';
import { Count, Segmented, LiveDot, Crest } from './ui';
import { JadvalView } from './jadval';
import { MatchDetail } from './detail';
import { PlayersView } from './players';
import { StatsView } from './stats';
import { MatchForm } from './form';

const I = Icon;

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

  // every view switch starts at the top of the scrolling sheet
  const rootRef = React.useRef(null);
  React.useEffect(() => {
    const sc = rootRef.current?.closest('.content');
    if (sc) sc.scrollTop = 0;
  }, [openId, form, tab]);

  function refetchAll() { qc.invalidateQueries({ queryKey: ['perf-all-matches'] }); }

  async function handleDelete(m) {
    const ok = await confirmDialog(`"${m.home_group_name} ${m.home_score ?? ''}:${m.away_score ?? ''} ${m.away_name || ''}" o‘yinini o‘chirasizmi?`, { danger: true });
    if (!ok) return false;
    try { await apiDeletePerformanceMatch(m.id); notify.success('O‘yin o‘chirildi'); refetchAll(); return true; }
    catch (e) { notify.error(e.message || 'Xatolik'); return false; }
  }

  const groupOptions = groups.map((g) => ({ value: String(g.id), label: g.name }));
  const yearOptions = [currentYear, currentYear - 1, currentYear - 2].map((y) => ({ value: String(y), label: `${y}-mavsum` }));

  if (groupsQuery.isLoading) return <div className="empty loading" style={{ padding: 64 }}>Yuklanmoqda…</div>;
  if (groupsQuery.isError) return <div className="empty" style={{ padding: 48, color: 'var(--danger)' }}>Guruhlarni yuklashda xatolik.</div>;
  if (groups.length === 0) return <div className="empty" style={{ padding: 48 }}>Sizga biriktirilgan guruh yo‘q.</div>;

  const openMatch = openId != null ? allMatches.find((m) => m.id === openId) : null;

  // ---- detail view takes over the page (one click in / one click back) ----
  if (openMatch && !form) {
    return <div className="nt-page" ref={rootRef}>
      <MatchDetail m={openMatch} groups={groups} onBack={() => setOpenId(null)}
        onEdit={() => { setForm({ mode: 'edit', match: openMatch }); }}
        onDelete={async () => { if (await handleDelete(openMatch)) setOpenId(null); }}
        onChanged={refetchAll} />
    </div>;
  }
  if (form) {
    return <div className="nt-page" ref={rootRef}>
      <MatchForm groups={groups} seasonYear={seasonYear} initial={form.mode === 'edit' ? form.match : null}
        defaultGroupId={selectedGroupId}
        onCancel={() => setForm(null)}
        onDone={() => { setForm(null); refetchAll(); }} />
    </div>;
  }

  const played = allMatches.filter((m) => m.home_score != null && m.status !== 'scheduled');
  const sm = summarize(played, null);
  const live = allMatches.filter((m) => m.status === 'live');

  return (
    <div className="nt-page" ref={rootRef}>
      <section className="nt-hero" key={'hero' + seasonYear}>
        <div className="nt-hero-bg" aria-hidden="true" />
        <div className="nt-hero-top">
          <span className="nt-kicker">Alpha FC akademiyasi · {seasonYear}-mavsum</span>
          <div className="nt-head-r">
            <SearchableSelect value={String(seasonYear)} onChange={(v) => setSeasonYear(Number(v))} options={yearOptions} style={{ minWidth: 150 }} />
            <button className="btn primary nt-add" onClick={() => setForm({ mode: 'add' })}><I.Plus size={16} weight="bold" /> O‘yin</button>
          </div>
        </div>
        <div className="nt-hero-title">
          <h1 className="nt-h1">Natijalar</h1>
          <p className="nt-hero-sub">O‘yinlar hisobi, tarkiblar va mavsum ko‘rsatkichlari — bir joyda.</p>
          {live.length > 0 && (
            <div className="nt-head-live">
              {live.map((m) => (
                <button key={m.id} className="nt-livepill" onClick={() => setOpenId(m.id)}>
                  <LiveDot /><span className="lbl">Jonli</span>
                  <Crest name={m.home_group_name} ours size="xs" />
                  <b className="nt-tab">{m.home_score ?? 0}:{m.away_score ?? 0}</b>
                  <Crest name={m.away_name} ours={m.is_internal} size="xs" />
                  {m.live_minute != null && <span className="nt-tab min">{m.live_minute}’</span>}
                  <I.ChevronRight size={14} />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="nt-keys" key={seasonYear + ':' + played.length}>
          <div className="nt-key"><span className="k">O‘yinlar</span><b className="nt-tab"><Count n={sm.n} /></b><span className="s">yakunlangan</span></div>
          <div className="nt-key"><span className="k">G‘alaba</span><b className="nt-tab"><Count n={sm.w} delay={80} /></b><span className="s nt-tab">{sm.d} durang · {sm.l} mag‘lubiyat</span></div>
          <div className="nt-key"><span className="k">Gollar</span><b className="nt-tab"><Count n={sm.gf} delay={140} /><i>:</i><Count n={sm.ga} delay={200} /></b><span className="s nt-tab">farq {sm.gf - sm.ga > 0 ? '+' : ''}{sm.gf - sm.ga}</span></div>
          <div className="nt-key"><span className="k">G‘alaba ulushi</span><b className="nt-tab"><Count n={sm.n ? Math.round((sm.w / sm.n) * 100) : 0} delay={260} /><i>%</i></b><span className="s nt-tab">{sm.cs} ta toza himoya</span></div>
        </div>
      </section>

      <div className="nt-tabbar">
        <Segmented value={tab} onChange={setTab} ariaLabel="Bo‘limlar" variant="tabs" options={[
          { value: 'jadval', label: 'Jadval' },
          { value: 'guruhlar', label: 'O‘yinchilar' },
          { value: 'stats', label: 'Statistika' },
        ]} />
      </div>

      <div className="nt-view" key={tab}>
        {tab === 'jadval' && (
          <JadvalView matches={allMatches} groups={groups} groupOptions={groupOptions}
            jadvalGroup={jadvalGroup} setJadvalGroup={setJadvalGroup}
            monthFilter={monthFilter} setMonthFilter={setMonthFilter} seasonYear={seasonYear}
            loading={allQuery.isLoading} error={allQuery.isError} onOpen={setOpenId} onAdd={() => setForm({ mode: 'add' })} />
        )}
        {tab === 'guruhlar' && (
          <PlayersView matches={allMatches} groups={groups} groupOptions={groupOptions}
            selectedGroupId={selectedGroupId} setSelectedGroupId={setSelectedGroupId}
            sortBy={sortBy} setSortBy={setSortBy} />
        )}
        {tab === 'stats' && <StatsView matches={allMatches} groups={groups} />}
      </div>
    </div>
  );
}

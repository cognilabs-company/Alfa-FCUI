// @ts-nocheck
/*
 * "Natijalar" — match results page.
 *
 *  index.tsx   page shell: typographic header, four key numbers, tabs, routing
 *  jadval.tsx  fixture list (season form line, live strip, month groups)
 *  detail.tsx  one match: scoreboard, timeline, formation, events, live desk
 *  players.tsx player ranking                   stats.tsx  season dashboard
 *  form.tsx    create / edit a match            filters.tsx period + group filter bar
 *  i18n.ts     uz / ru strings (tr), driven by the app language (useT)
 */
import React from 'react';
import './performance.css';
import { Icon } from '@/shared/ui/icons';
import { apiDeletePerformanceMatch } from '@/shared/api';
import { useCoachGroupsQuery, useAllGroupsQuery, useAllMatchesQuery, useOwnGoalSupportQuery, useTrackingModeSupportQuery, usePlayerMinutesSupportQuery } from '@/features/performance-table/model/use-performance-table';
import { SearchableSelect } from '@/shared/ui/controls';
import { notify, confirmDialog } from '@/shared/ui/dialogs';
import { useQueryClient } from '@tanstack/react-query';
import { hasData, inPeriod, inGroup, apiHasDuration, matchTypeOk, typedSummary, periodBounds } from './lib';
import { Count, Segmented, LiveDot, Crest } from './ui';
import { tr, useNtLang } from './i18n';
import { FilterBar, periodLabel } from './filters';
import { JadvalView } from './jadval';
import { MatchDetail } from './detail';
import { PlayersView } from './players';
import { CompareView } from './compare';
import { StudentCards } from './cards';
import { StatsView } from './stats';
import { MatchForm, openFormAfterReload } from './form';

const I = Icon;

export function PerformanceTable({ canManageAll = true }) {
  useNtLang(); // every string below follows the app language
  const qc = useQueryClient();
  const currentYear = new Date().getFullYear();

  const [seasonYear, setSeasonYear] = React.useState(currentYear);
  const [tab, setTab] = React.useState('jadval');        // jadval | guruhlar | stats
  const [groupF, setGroupF] = React.useState('all');     // 'all' | group id (string)
  const [period, setPeriod] = React.useState({ kind: 'all' });
  // external opponents and our own groups against each other are counted apart (default: external)
  const [matchType, setMatchType] = React.useState('ext');   // ext | int | all
  // internal games only make sense for one picked group: back to "Tashqi raqib" when all groups are shown
  React.useEffect(() => { if (groupF === 'all' && matchType === 'int') setMatchType('ext'); }, [groupF, matchType]);
  const [sortBy, setSortBy] = React.useState('goals');   // goals | assists | ga | games
  const [openId, setOpenId] = React.useState(null);      // match detail
  const [form, setForm] = React.useState(null);          // {mode:'add'} | {mode:'edit', match}

  const groupsQuery = useCoachGroupsQuery();
  const groups = groupsQuery.data || [];
  // All academy groups — only to let an internal match be played against any group.
  const allGroupsQuery = useAllGroupsQuery();
  const allGroups = (allGroupsQuery.data && allGroupsQuery.data.length) ? allGroupsQuery.data : groups;
  const gid = groupF === 'all' ? null : Number(groupF);

  const allQuery = useAllMatchesQuery(seasonYear, true);
  // own goals need backend support (goal `kind`); until then the UI offers plain goals only
  const ownGoalQuery = useOwnGoalSupportQuery();
  const ownGoals = Boolean(ownGoalQuery.data) || (allQuery.data || []).some((m) => m.goals.some((g) => 'kind' in g));
  // "Oddiy o'yin" (no substitutions) needs `tracking_mode` in the API; until then every match is full
  const trackingQuery = useTrackingModeSupportQuery();
  const simpleMode = Boolean(trackingQuery.data) || (allQuery.data || []).some((m) => 'tracking_mode' in m);
  // playing time ("o'yin vaqti") comes from the server when it has the endpoint; until then the old ranking stays
  const minutesSupport = usePlayerMinutesSupportQuery();
  const minutesApi = Boolean(minutesSupport.data);
  const pb = periodBounds(period);
  // same rule as every other number here: all groups → external opponents only
  const minutesParams = { season_year: seasonYear, date_from: pb.from || null, date_to: pb.to || null, group_id: gid, match_type: gid ? matchType : 'ext' };
  const allMatches = React.useMemo(() => (allQuery.data || []).filter(hasData), [allQuery.data]);
  // no date / group params in the API → filter the fetched season on the client
  const filtered = React.useMemo(() => allMatches.filter((m) => inPeriod(m, period) && inGroup(m, gid) && matchTypeOk(m, matchType)),
    [allMatches, period, gid, matchType]);
  function changeSeason(y) { setSeasonYear(y); setPeriod({ kind: 'all' }); }

  // every view switch starts at the top of the scrolling sheet
  const rootRef = React.useRef(null);
  React.useEffect(() => {
    const sc = rootRef.current?.closest('.content');
    if (sc) sc.scrollTop = 0;
  }, [openId, form, tab]);

  // a reload while a form was open reopens that form, so its saved draft comes back
  const reopened = React.useRef(false);
  React.useEffect(() => {
    if (reopened.current || !allQuery.isSuccess) return;
    reopened.current = true;
    const o = openFormAfterReload();
    if (!o || o.season !== seasonYear) return;
    if (o.id == null) setForm({ mode: 'add' });
    else { const mm = (allQuery.data || []).find((x) => x.id === o.id); if (mm) setForm({ mode: 'edit', match: mm }); }
  }, [allQuery.isSuccess]); // eslint-disable-line react-hooks/exhaustive-deps

  function refetchAll() { qc.invalidateQueries({ queryKey: ['perf-all-matches'] }); qc.invalidateQueries({ queryKey: ['perf-player-minutes'] }); }

  async function handleDelete(m) {
    const ok = await confirmDialog(tr('"{name}" o‘yinini o‘chirasizmi?', { name: `${m.home_group_name} ${m.home_score ?? ''}:${m.away_score ?? ''} ${m.away_name || ''}` }), { danger: true });
    if (!ok) return false;
    try { await apiDeletePerformanceMatch(m.id); notify.success(tr('O‘yin o‘chirildi')); refetchAll(); return true; }
    catch (e) { notify.error(e.message || tr('Xatolik')); return false; }
  }

  const yearOptions = [currentYear, currentYear - 1, currentYear - 2].map((y) => ({ value: String(y), label: tr('{y}-mavsum', { y }) }));

  if (groupsQuery.isLoading) return <div className="empty loading" style={{ padding: 64 }}>{tr('Yuklanmoqda…')}</div>;
  if (groupsQuery.isError) return <div className="empty" style={{ padding: 48, color: 'var(--danger)' }}>{tr('Guruhlarni yuklashda xatolik.')}</div>;
  if (groups.length === 0) return <div className="empty" style={{ padding: 48 }}>{tr('Sizga biriktirilgan guruh yo‘q.')}</div>;

  const openMatch = openId != null ? allMatches.find((m) => m.id === openId) : null;
  // A plain coach (no sessions:manage) may only change matches of their own groups; a match that
  // involves another coach's group is view-only (the backend answers 403 on PUT / PATCH state / DELETE).
  const ownIds = new Set(groups.map((g) => g.id));
  const viewOnly = (m) => !canManageAll && [m.home_group_id, m.is_internal ? m.away_group_id : null]
    .some((id) => id != null && !ownIds.has(id));

  // ---- detail view takes over the page (one click in / one click back) ----
  if (openMatch && !form) {
    return <div className="nt-page" ref={rootRef}>
      <MatchDetail m={openMatch} groups={groups} ownGoals={ownGoals} readOnly={viewOnly(openMatch)} onBack={() => setOpenId(null)}
        onEdit={() => { setForm({ mode: 'edit', match: openMatch }); }}
        onDelete={async () => { if (await handleDelete(openMatch)) setOpenId(null); }}
        onChanged={refetchAll} />
    </div>;
  }
  if (form) {
    return <div className="nt-page" ref={rootRef}>
      <MatchForm groups={groups} oppGroups={allGroups} seasonYear={seasonYear} initial={form.mode === 'edit' ? form.match : null}
        defaultGroupId={gid || (groups.length === 1 ? groups[0].id : null)}
        ownGoals={ownGoals}
        simpleMode={simpleMode}
        minutesApi={minutesApi}
        legacyDuration={(allQuery.data || []).length > 0 && !(allQuery.data || []).some(apiHasDuration)}
        onCancel={() => setForm(null)}
        onDone={() => { setForm(null); refetchAll(); }} />
    </div>;
  }

  // the numbers (header, O‘yinchilar, Statistika): all groups → external opponents only
  const numMatches = gid ? filtered : filtered.filter((m) => !m.is_internal);
  const played = numMatches.filter((m) => m.home_score != null && m.status !== 'scheduled');
  const sm = typedSummary(played, gid, matchType);
  const winPct = sm.n ? Math.round((sm.w / sm.n) * 100) : 0;
  const live = allMatches.filter((m) => m.status === 'live');

  return (
    <div className="nt-page" ref={rootRef}>
      <section className="nt-hero" key={'hero' + seasonYear}>
        <div className="nt-hero-bg" aria-hidden="true" />
        <div className="nt-hero-top">
          <span className="nt-kicker">{tr('Alpha FC akademiyasi · {y}-mavsum', { y: seasonYear })}</span>
          <div className="nt-head-r">
            <SearchableSelect value={String(seasonYear)} onChange={(v) => changeSeason(Number(v))} options={yearOptions} style={{ minWidth: 150 }} />
            <button className="btn primary nt-add" onClick={() => setForm({ mode: 'add' })}><I.Plus size={16} weight="bold" /> {tr('O‘yin')}</button>
          </div>
        </div>
        <div className="nt-hero-title">
          <h1 className="nt-h1">{tr('O‘yinlar')}</h1>
          <p className="nt-hero-sub">{tr('O‘yinlar hisobi, tarkiblar va mavsum ko‘rsatkichlari — bir joyda.')}</p>
          {live.length > 0 && (
            <div className="nt-head-live">
              {live.map((m) => (
                <button key={m.id} className="nt-livepill" onClick={() => setOpenId(m.id)}>
                  <LiveDot /><span className="lbl">{tr('Jonli')}</span>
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

        <div className="nt-keys" key={seasonYear + ':' + played.length + ':' + groupF + ':' + matchType} data-testid="nt-keys">
          <div className="nt-key"><span className="k">{tr('O‘yinlar')}</span><b className="nt-tab"><Count n={sm.n} /></b>
            <span className="s">{matchType === 'int' ? tr('ichki o‘yinlar') : tr('yakunlangan')}</span></div>
          <div className="nt-key"><span className="k">{tr('G‘alaba')}</span><b className="nt-tab"><Count n={sm.w} delay={80} /></b><span className="s nt-tab">{tr('{n} durang', { n: sm.d })} · {tr('{n} mag‘lubiyat', { n: sm.l })}</span></div>
          <div className="nt-key"><span className="k">{tr('Gollar')}</span><b className="nt-tab"><Count n={sm.gf} delay={140} /><i>:</i><Count n={sm.ga} delay={200} /></b><span className="s nt-tab">{tr('farq {v}', { v: (sm.gf - sm.ga > 0 ? '+' : '') + (sm.gf - sm.ga) })}</span></div>
          <div className="nt-key"><span className="k">{tr('G‘alaba ulushi')}</span><b className="nt-tab"><Count n={winPct} delay={260} /><i>%</i></b><span className="s nt-tab">{tr('{n} ta toza himoya', { n: sm.cs })}</span></div>
        </div>
        <p className="nt-keys-note" data-testid="nt-keys-note">{
          !gid ? (matchType === 'all'
            ? tr('Ro‘yxatda ichki o‘yinlar ham bor, raqamlar esa faqat tashqi raqiblar bo‘yicha. Ichki natija — guruh tanlanganda')
            : tr('Faqat tashqi raqiblar bilan o‘yinlar — ichki o‘yinlar guruh tanlanganda ko‘rinadi'))
          : matchType === 'ext' ? tr('Faqat tashqi raqiblar bilan o‘yinlar')
          : matchType === 'int' ? tr('Faqat ichki o‘yinlar — tanlangan guruh nuqtai nazaridan')
          : tr('Barcha o‘yinlar — tanlangan guruh nuqtai nazaridan')}</p>
      </section>

      <div className="nt-tabbar">
        <Segmented value={tab} onChange={setTab} ariaLabel={tr('Bo‘limlar')} variant="tabs" options={[
          { value: 'jadval', label: tr('Ro‘yxat') },
          { value: 'guruhlar', label: tr('O‘yinchilar') },
          { value: 'stats', label: tr('Statistika') },
          // comparison reads the playing-time report, so it needs that endpoint
          ...(minutesApi ? [{ value: 'compare', label: tr('Taqqoslash') }] : []),
        ]} />
      </div>

      <FilterBar period={period} setPeriod={setPeriod} group={groupF} setGroup={setGroupF} groups={groups}
        matchType={matchType} setMatchType={setMatchType}
        seasonYear={seasonYear} seasonMatches={allMatches} count={filtered.length} />

      <div className="nt-view" key={tab}>
        {tab === 'jadval' && (
          <JadvalView matches={filtered} gid={gid} seasonYear={seasonYear} filtered={filtered.length !== allMatches.length}
            hiddenInternal={matchType === 'ext' ? allMatches.filter((m) => m.is_internal && inPeriod(m, period) && inGroup(m, gid)).length : 0}
            loading={allQuery.isLoading} error={allQuery.isError} onOpen={setOpenId} onAdd={() => setForm({ mode: 'add' })} />
        )}
        {tab === 'guruhlar' && <PlayersView matches={numMatches} groups={groups} gid={gid} matchType={matchType} sortBy={sortBy} setSortBy={setSortBy} minutesApi={minutesApi} minutesParams={minutesParams} />}
        {tab === 'compare' && minutesApi && <CompareView params={minutesParams} gid={gid} matchType={matchType} />}
        {/* a picked group → a card per student first; all groups keep the summary view */}
        {tab === 'stats' && gid && minutesApi && <StudentCards key={gid} params={minutesParams} groupName={(groups.find((g) => g.id === gid) || {}).name}
          context={[periodLabel(period), matchType === 'int' ? tr('Ichki guruh') : matchType === 'all' ? tr('Hammasi') : tr('Tashqi raqib')].join(' · ')} />}
        {tab === 'stats' && <StatsView matches={numMatches} gid={gid} matchType={matchType} groups={gid ? groups.filter((g) => g.id === gid) : groups} minutesApi={minutesApi} minutesParams={minutesParams} />}
      </div>
    </div>
  );
}

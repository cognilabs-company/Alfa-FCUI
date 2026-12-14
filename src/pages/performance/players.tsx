// @ts-nocheck
/* O‘yinchilar — player ranking for the filtered matches (one group or all of them). */
import React from 'react';
import { typedSummary, initials, isPlayerGoal } from './lib';
import { Count, Segmented, Crest, CardHead } from './ui';
import { Icon } from '@/shared/ui/icons';
import { tr } from './i18n';

const COLS = () => [
  { key: 'games', label: tr('O‘yin'), short: tr('O‘') },
  { key: 'starts', label: tr('Asosiy'), short: tr('As'), hideSm: true },
  { key: 'goals', label: tr('Gol'), short: tr('G') },
  { key: 'assists', label: tr('Assist'), short: tr('A') },
  { key: 'ga', label: tr('G+A'), short: tr('G+A') },
];

export function PlayersView({ matches, groups, gid, matchType = 'all', sortBy, setSortBy }) {
  // matches arrive already filtered by period + group; gid = null means every group
  const scoped = matches;
  const mine = (x) => (gid ? x.group_id === gid : groups.some((g) => g.id === x.group_id));
  const all = React.useMemo(() => {
    const map = {};
    const ensure = (id, name) => { if (!map[id]) map[id] = { id, name, goals: 0, assists: 0, games: 0, starts: 0, subs: 0 }; return map[id]; };
    scoped.forEach((m) => {
      m.participations.filter(mine).forEach((p) => {
        const e = ensure(p.student_id, p.student_name);
        if (p.status === 'start') { e.games++; e.starts++; } else if (p.status === 'sub') { e.games++; e.subs++; }
      });
      m.goals.filter((g) => mine(g) && isPlayerGoal(g)).forEach((g) => {
        ensure(g.student_id, g.student_name).goals++;
        if (g.assist_student_id) ensure(g.assist_student_id, g.assist_name || '—').assists++;
      });
    });
    // only players who took part (started / sub) or scored / assisted — "O‘ynamadi" rows with all zeros are noise
    return Object.values(map).map((e) => ({ ...e, ga: e.goals + e.assists })).filter((e) => e.games > 0 || e.goals > 0 || e.assists > 0);
  }, [scoped, gid, groups]); // eslint-disable-line react-hooks/exhaustive-deps
  const list = React.useMemo(() => {
    const arr = [...all];
    arr.sort((a, b) => (b[sortBy] - a[sortBy]) || (b.ga - a.ga) || (b.goals - a.goals) || (b.games - a.games));
    return arr;
  }, [all, sortBy]);

  const groupName = gid ? (groups.find((g) => g.id === gid) || {}).name : tr('Barcha guruhlar');
  const played = scoped.filter((m) => m.home_score != null && m.status !== 'scheduled');
  const sm = typedSummary(played, gid, matchType);
  const cols = COLS();
  const max = Math.max(1, ...list.map((p) => p[sortBy] || 0));

  return (
    <>
      <div className="nt-filters">
        <div className="nt-inline-sum nt-tab" key={String(gid)}>
          {gid ? <Crest name={groupName} ours size="sm" /> : null}<b className="gname">{groupName}</b>
          <span><b><Count n={sm.n} /></b>{tr('{n} o‘yin', { n: sm.n }).slice(String(sm.n).length)}</span>
          {sm.noRecord
            ? <span>{tr('Ichki o‘yinlarda jami gollar')}: <b>{sm.goals}</b></span>
            : <>
                <span><b>{sm.w}-{sm.d}-{sm.l}</b> {tr('G-D-M')}{sm.internalLeftOut ? ' ' + tr('(tashqi)') : ''}</span>
                <span><b>{sm.gf}:{sm.ga}</b> {tr('gollar')}</span>
                <span><b><Count n={sm.cs} /></b> {tr('toza himoya')}</span>
              </>}
        </div>
      </div>

      {list.length === 0
        ? <div className="nt-empty">
            <div className="t">{tr('Bu tanlov bo‘yicha statistika yo‘q')}</div>
            <div className="s">{tr('O‘yin qo‘shilgach, o‘yinchilar reytingi shu yerda chiqadi.')}</div>
          </div>
        : <>
            <section className="nt-card nt-rank">
              <CardHead icon={Icon.Medal} tone="hot" k={tr('Reyting')} title={tr('Barcha o‘yinchilar')}>
                <Segmented value={sortBy} onChange={setSortBy} variant="mini" ariaLabel={tr('Saralash')} options={[
                  { value: 'goals', label: tr('Gol') }, { value: 'assists', label: tr('Assist') }, { value: 'ga', label: tr('G+A') }, { value: 'games', label: tr('O‘yin') },
                ]} />
              </CardHead>
              <div className="nt-table" role="table" aria-label={tr('O‘yinchilar reytingi')}>
                <div className="nt-tr head" role="row">
                  <span className="rk" role="columnheader">#</span>
                  <span className="pl" role="columnheader">{tr('O‘yinchi')}</span>
                  {cols.map((c) => (
                    <button key={c.key} type="button" role="columnheader" className={'num' + (c.hideSm ? ' hide-sm' : '') + (sortBy === c.key ? ' on' : '') + (c.key === 'starts' ? ' nosort' : '')}
                      onClick={() => c.key !== 'starts' && setSortBy(c.key)} aria-sort={sortBy === c.key ? 'descending' : 'none'}>
                      <span className="full">{c.label}</span><span className="short">{c.short}</span>
                    </button>
                  ))}
                </div>
                {list.map((pl, i) => {
                  const v = pl[sortBy] || 0;
                  return (
                    <div className="nt-tr" role="row" key={pl.id} style={{ '--i': Math.min(i, 16), '--w': v / max }}>
                      <span className="rk nt-tab">{i + 1}</span>
                      <span className="pl"><span className="mini">{initials(pl.name)}</span><b title={pl.name}>{pl.name}</b></span>
                      {cols.map((c) => <span key={c.key} className={'num nt-tab' + (c.hideSm ? ' hide-sm' : '') + (sortBy === c.key ? ' on' : '') + (!pl[c.key] ? ' zero' : '')}>{pl[c.key]}</span>)}
                      <span className="meter" aria-hidden="true" />
                    </div>
                  );
                })}
              </div>
            </section>
          </>}
    </>
  );
}

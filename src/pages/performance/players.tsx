// @ts-nocheck
/* O‘yinchilar — "Mavsum terma jamoasi" XI on a pitch + a clean ranking table. */
import React from 'react';
import { SearchableSelect } from '@/shared/ui/controls';
import { summarize, surname, initials } from './lib';
import { Count, Segmented, Crest, useInView } from './ui';
import { PitchLines, FULL_VB } from './pitch/Pitch';
import { formationsFor, shapeSpots, toPitch, PITCH_W, PITCH_L } from './pitch/formation';
import { Stage3D } from './pitch/Stage3D';

const COLS = [
  { key: 'games', label: 'O‘yin', short: 'O‘' },
  { key: 'starts', label: 'Asosiy', short: 'As', hideSm: true },
  { key: 'goals', label: 'Gol', short: 'G' },
  { key: 'assists', label: 'Assist', short: 'A' },
  { key: 'ga', label: 'G+A', short: 'G+A' },
];

export function PlayersView({ matches, groups, groupOptions, selectedGroupId, setSelectedGroupId, sortBy, setSortBy }) {
  const scoped = React.useMemo(() => matches.filter((m) => m.home_group_id === selectedGroupId || m.away_group_id === selectedGroupId), [matches, selectedGroupId]);
  const all = React.useMemo(() => {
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
    return Object.values(map).map((e) => ({ ...e, ga: e.goals + e.assists }));
  }, [scoped, selectedGroupId]);
  const list = React.useMemo(() => {
    const arr = [...all];
    arr.sort((a, b) => (b[sortBy] - a[sortBy]) || (b.ga - a.ga) || (b.goals - a.goals) || (b.games - a.games));
    return arr;
  }, [all, sortBy]);

  const groupName = (groups.find((g) => g.id === selectedGroupId) || {}).name;
  const sm = summarize(scoped, selectedGroupId);
  const max = Math.max(1, ...list.map((p) => p[sortBy] || 0));

  return (
    <>
      <div className="nt-filters">
        <SearchableSelect value={String(selectedGroupId || '')} onChange={(v) => setSelectedGroupId(Number(v))} options={groupOptions} style={{ minWidth: 220 }} />
        <span className="grow" />
        <div className="nt-inline-sum nt-tab" key={selectedGroupId}>
          <Crest name={groupName} ours size="sm" />
          <span><b><Count n={sm.n} /></b> o‘yin</span>
          <span><b>{sm.w}-{sm.d}-{sm.l}</b> G-D-M</span>
          <span><b>{sm.gf}:{sm.ga}</b> gollar</span>
          <span><b><Count n={sm.cs} /></b> toza himoya</span>
        </div>
      </div>

      {list.length === 0
        ? <div className="nt-empty">
            <div className="t">Bu guruhda hali statistika yo‘q</div>
            <div className="s">O‘yin qo‘shilgach, o‘yinchilar reytingi shu yerda chiqadi.</div>
          </div>
        : <>
            <TeamOfSeason players={all} groupName={groupName} key={selectedGroupId} />
            <section className="nt-card nt-rank">
              <header className="nt-card-h">
                <div className="t"><span className="nt-kicker">Reyting</span><h3>Barcha o‘yinchilar</h3></div>
                <Segmented value={sortBy} onChange={setSortBy} variant="mini" ariaLabel="Saralash" options={[
                  { value: 'goals', label: 'Gol' }, { value: 'assists', label: 'Assist' }, { value: 'ga', label: 'G+A' }, { value: 'games', label: 'O‘yin' },
                ]} />
              </header>
              <div className="nt-table" role="table" aria-label="O‘yinchilar reytingi">
                <div className="nt-tr head" role="row">
                  <span className="rk" role="columnheader">#</span>
                  <span className="pl" role="columnheader">O‘yinchi</span>
                  {COLS.map((c) => (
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
                      {COLS.map((c) => <span key={c.key} className={'num nt-tab' + (c.hideSm ? ' hide-sm' : '') + (sortBy === c.key ? ' on' : '') + (!pl[c.key] ? ' zero' : '')}>{pl[c.key]}</span>)}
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

/* ---------------- symbolic XI: forwards by goals, midfield by assists, the rest by games ---------------- */
function TeamOfSeason({ players, groupName }) {
  const ref = React.useRef(null);
  const inView = useInView(ref, 0.2);
  const xi = React.useMemo(() => {
    const pool = [...players].sort((a, b) => (b.ga - a.ga) || (b.games - a.games) || (b.goals - a.goals)).slice(0, 11);
    const n = pool.length;
    if (!n) return null;
    const shape = formationsFor(n)[0] || '1';
    const spots = shapeSpots(shape);
    const take = (arr, k, cmp) => { arr.sort(cmp); return arr.splice(0, k); };
    const rest = [...pool];
    // goalkeeper: most-used player among those with the fewest goal involvements
    const gk = n > 1 ? take(rest, 1, (a, b) => (a.ga - b.ga) || (b.starts - a.starts) || (b.games - a.games)) : take(rest, 1, () => 0);
    const byLine = {};
    spots.slice(1).forEach((s) => { byLine[s.line] = (byLine[s.line] || 0) + 1; });
    const lineIds = Object.keys(byLine).map(Number).sort((a, b) => b - a); // front → back
    const picked = {};
    lineIds.forEach((li, idx) => {
      const k = byLine[li];
      const cmp = idx === 0 ? (a, b) => (b.goals - a.goals) || (b.ga - a.ga)
        : idx < lineIds.length - 1 ? (a, b) => (b.assists - a.assists) || (b.ga - a.ga)
        : (a, b) => (b.games - a.games) || (b.ga - a.ga);
      picked[li] = take(rest, k, cmp);
    });
    const placed = [{ p: gk[0], ...spots[0] }];
    const cursor = {};
    spots.slice(1).forEach((s) => { const i = cursor[s.line] || 0; cursor[s.line] = i + 1; const p = picked[s.line]?.[i]; if (p) placed.push({ p, ...s }); });
    return { shape, placed };
  }, [players]);
  if (!xi) return null;

  const leaders = [
    { k: 'Eng ko‘p gol', key: 'goals', unit: 'gol' },
    { k: 'Eng ko‘p assist', key: 'assists', unit: 'assist' },
    { k: 'Eng ko‘p o‘yin', key: 'games', unit: 'o‘yin' },
  ].map((x) => ({ ...x, p: [...players].sort((a, b) => (b[x.key] - a[x.key]) || (b.ga - a.ga))[0] }));

  const p3 = xi.placed.map((pl) => {
    const { px, py } = toPitch(pl.x, pl.d, 'home');
    return {
      id: 'xi:' + pl.p.id, x: px - PITCH_W / 2, z: py - PITCH_L / 2,
      kind: pl.role === 'gk' ? 'gk' : 'home', label: surname(pl.p.name),
      stat: pl.p.ga > 0 ? `${pl.p.goals} G · ${pl.p.assists} A` : `${pl.p.games} o‘yin`,
    };
  });
  const svg = (
    <div className={'nt-pitch xi' + (inView ? ' in' : '')}>
      <PitchLines />
      <div className="nt-pl-layer">
        {xi.placed.map((pl, i) => {
          const { px, py } = toPitch(pl.x, pl.d, 'home');
          const x = (px - FULL_VB.x) / FULL_VB.w, y = (py - FULL_VB.y) / FULL_VB.h;
          return (
            <div key={pl.p.id} className={'nt-pl home' + (pl.role === 'gk' ? ' gk' : '')} style={{ '--x': x, '--y': y, '--i': i }} title={pl.p.name}>
              <div className="in">
                <span className="disc">{initials(pl.p.name)}</span>
                <span className="nm">{surname(pl.p.name)}</span>
                <span className="st nt-tab">{pl.p.ga > 0 ? `${pl.p.goals} G · ${pl.p.assists} A` : `${pl.p.games} o‘yin`}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );

  return (
    <section className="nt-xi nt-stage" ref={ref}>
      <span className="nt-xi-bg" aria-hidden="true" />
      <div className="nt-xi-body">
        <div className="nt-xi-pitchcol">
          <Stage3D mode="lineup" className="nt-xi-3d" players={p3} fallback={svg} />
        </div>
        <div className="nt-xi-side">
          <span className="nt-kicker">Mavsum terma jamoasi</span>
          <h3>{groupName}</h3>
          <div className="shape nt-tab">{xi.shape}</div>
          <p className="nt-muted">Ramziy tarkib: hujumda eng ko‘p gol urganlar, yarim himoyada eng ko‘p assist berganlar, himoya va darvozada eng ko‘p maydonga tushganlar.</p>
          <ul className="nt-leaders">
            {leaders.map((l) => (
              <li key={l.key}>
                <span className="k">{l.k}</span>
                <b className="v nt-tab"><Count n={l.p?.[l.key] || 0} /></b>
                <span className="who" title={l.p?.name}>{l.p && l.p[l.key] > 0 ? l.p.name : '—'}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

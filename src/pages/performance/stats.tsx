// @ts-nocheck
/* Statistika — season KPIs, goals by month (diverging), groups table with form, top boards. */
import React from 'react';
import { summarize, typedSummary, forGroup, outcome, outWord, aggregatePeople, fmtLong, matchMonth, monthName, monthShort, initials } from './lib';
import { Count, Ring, Crest, ResultMark, CardHead } from './ui';
import { Icon } from '@/shared/ui/icons';
import { tr } from './i18n';

export function StatsView({ matches, groups, gid = null, matchType = 'all' }) {
  const played = matches.filter((m) => m.home_score != null && m.status !== 'scheduled');
  const sm = typedSummary(played, gid, matchType);
  const rec = sm.record ?? sm.n;                 // matches the W/D/L record is built from
  const totalMode = sm.noRecord;                 // internal games, all groups: only goal totals make sense

  const scorers = React.useMemo(() => aggregatePeople(played, 'goal'), [played]);
  const assisters = React.useMemo(() => aggregatePeople(played, 'assist'), [played]);

  const perGroup = React.useMemo(() => groups.map((g) => {
    const gm = played.filter((m) => m.home_group_id === g.id || m.away_group_id === g.id);
    const s = summarize(gm, g.id);
    const form = [...gm].sort((a, b) => String(b.match_date || '').localeCompare(String(a.match_date || ''))).slice(0, 5)
      .map((m) => { const r = forGroup(m, g.id); return { o: outcome(r.gf, r.ga), m, r }; }).filter((x) => x.o).reverse();
    return { id: g.id, name: g.name, ...s, pts: s.w * 3 + s.d, form };
  }).filter((x) => x.n > 0).sort((a, b) => (b.pts - a.pts) || ((b.gf - b.ga) - (a.gf - a.ga))), [played, groups]);

  const byMonth = React.useMemo(() => {
    const map = {};
    played.forEach((m) => {
      const mm = matchMonth(m); if (!mm) return;
      if (!gid && !totalMode && m.is_internal) return;   // both types, no group: the record is external only
      if (!map[mm]) map[mm] = { mm, gf: 0, ga: 0, n: 0 };
      if (gid) { const r = forGroup(m, gid); map[mm].gf += r.gf; map[mm].ga += r.ga; }
      else if (totalMode) map[mm].gf += (m.home_score ?? 0) + (m.away_score ?? 0);
      else { map[mm].gf += m.home_score ?? 0; map[mm].ga += m.away_score ?? 0; }
      map[mm].n++;
    });
    return Object.values(map).sort((a, b) => a.mm - b.mm);
  }, [played, gid, totalMode]);

  if (played.length === 0) {
    return (
      <div className="nt-empty">
        <div className="t">{tr('Statistika uchun yakunlangan o‘yin yo‘q')}</div>
        <div className="s">{tr('Birinchi natija kiritilgach, mavsum ko‘rsatkichlari shu yerda paydo bo‘ladi.')}</div>
      </div>
    );
  }

  const winPct = rec ? Math.round((sm.w / rec) * 100) : 0;
  const csPct = rec ? Math.round((sm.cs / rec) * 100) : 0;
  const gTot = (sm.gf + sm.ga) || 1;
  const avg = (v, n = rec) => (n ? (v / n).toFixed(1) : '0.0');

  return (
    <>
      {totalMode
        ? <div className="nt-kpis" data-testid="stats-kpis">
            <article className="nt-kpi na" style={{ '--i': 0 }}>
              <div className="k"><Icon.Trophy size={15} /> {tr('G‘alaba ulushi')}</div>
              <div className="big nt-tab"><b>—</b></div>
              <p className="cs-tx">{tr('Ichki o‘yinda bir guruhimiz yutsa, boshqasi yutqazadi — guruhni tanlang, uning natijasi chiqadi.')}</p>
            </article>
            <article className="nt-kpi" style={{ '--i': 1 }}>
              <div className="k"><Icon.Ball size={15} /> {tr('Gollar')}</div>
              <div className="big nt-tab"><b><Count n={sm.goals} /></b></div>
              <div className="sub">{tr('jami, ikkala guruh')}</div>
            </article>
            <article className="nt-kpi" style={{ '--i': 2 }}>
              <div className="k"><Icon.Activity size={15} /> {tr('O‘yin boshiga')}</div>
              <dl className="avgs nt-tab"><div><dt>{tr('Gollar')}</dt><dd>{avg(sm.goals, sm.n)}</dd></div></dl>
              <div className="sub">{tr('{n} ta yakunlangan o‘yin', { n: sm.n })}</div>
            </article>
          </div>
        : <div className="nt-kpis" data-testid="stats-kpis">
        <article className="nt-kpi" style={{ '--i': 0 }}>
          <div className="k"><Icon.Trophy size={15} /> {tr('G‘alaba ulushi')}</div>
          <div className="row">
            <Ring pct={winPct} size={88} stroke={3}><b className="nt-tab"><Count n={winPct} /><i>%</i></b></Ring>
            <ul className="wdl nt-tab">
              <li><i className="w" />{tr('G‘alaba')}<b>{sm.w}</b></li>
              <li><i className="d" />{tr('Durang')}<b>{sm.d}</b></li>
              <li><i className="l" />{tr('Mag‘lubiyat')}<b>{sm.l}</b></li>
            </ul>
          </div>
          {sm.internalLeftOut > 0 && <div className="sub">{tr('{n} ta ichki o‘yin hisobga olinmagan', { n: sm.internalLeftOut })}</div>}
        </article>

        <article className="nt-kpi" style={{ '--i': 1 }}>
          <div className="k"><Icon.Ball size={15} /> {tr('Gollar')}</div>
          <div className="big nt-tab"><b><Count n={sm.gf} /></b><span className="sep">:</span><b className="ga"><Count n={sm.ga} delay={120} /></b></div>
          <div className="nt-split" aria-hidden="true"><span className="f" style={{ '--w': sm.gf / gTot }} /><span className="a" style={{ '--w': sm.ga / gTot }} /></div>
          <div className="legend"><span><i className="f" />{tr('Urildi')}</span><span><i className="a" />{tr('O‘tkazildi')}</span></div>
        </article>

        <article className="nt-kpi" style={{ '--i': 2 }}>
          <div className="k"><Icon.Shield size={15} /> {tr('Toza himoya')}</div>
          <div className="row">
            <Ring pct={csPct} size={88} stroke={3} tone="ink"><b className="nt-tab"><Count n={sm.cs} /></b></Ring>
            <p className="cs-tx">{tr('{p}% o‘yinda darvozaga gol o‘tkazilmagan', { p: csPct })}</p>
          </div>
        </article>

        <article className="nt-kpi" style={{ '--i': 3 }}>
          <div className="k"><Icon.Activity size={15} /> {tr('O‘yin boshiga')}</div>
          <dl className="avgs nt-tab">
            <div><dt>{tr('Urilgan')}</dt><dd>{avg(sm.gf)}</dd></div>
            <div><dt>{tr('O‘tkazilgan')}</dt><dd>{avg(sm.ga)}</dd></div>
          </dl>
          <div className="sub">{tr('{n} ta yakunlangan o‘yin', { n: rec })}</div>
        </article>
      </div>}

      <div className="nt-stats-grid">
        <MonthChart rows={byMonth} total={totalMode} />
        <section className="nt-card nt-gtable">
          <CardHead icon={Icon.Trophy} tone="hot" k={tr('Reyting')} title={tr('Guruhlar jadvali')}>
            <span className="nt-card-note">{tr('G‘alaba 3 · durang 1 ochko')}</span>
          </CardHead>
          <div className="nt-gt">
            <div className="nt-gt-row head" aria-hidden="true">
              <span>#</span><span>{tr('Guruh')}</span><span className="c">{tr('O‘')}</span><span className="c">{tr('G-D-M')}</span><span className="c hide-sm">{tr('Gollar')}</span><span className="form">{tr('So‘nggi 5')}</span><span className="c">{tr('Ochko')}</span>
            </div>
            {perGroup.map((g, i) => (
              <div className="nt-gt-row" key={g.id} style={{ '--i': i }}>
                <span className="rk nt-tab">{i + 1}</span>
                <span className="tm"><Crest name={g.name} ours size="xs" /><b title={g.name}>{g.name}</b></span>
                <span className="c nt-tab">{g.n}</span>
                <span className="c nt-tab">{g.w}-{g.d}-{g.l}</span>
                <span className="c nt-tab hide-sm">{g.gf}:{g.ga}<em className={g.gf - g.ga >= 0 ? 'pos' : 'neg'}>{g.gf - g.ga > 0 ? '+' : ''}{g.gf - g.ga}</em></span>
                <span className="form">
                  {g.form.map((f, k) => <span key={k} title={`${fmtLong(f.m.match_date)} · ${outWord(f.o)} ${f.r.gf}:${f.r.ga}`}><ResultMark o={f.o} size="sm" /></span>)}
                </span>
                <span className="c pts nt-tab">{g.pts}</span>
              </div>
            ))}
          </div>
        </section>
      </div>

      <div className="nt-boards">
        <PeopleBoard k={tr('To‘purarlar')} title={tr('Eng ko‘p gol')} people={scorers} groups={groups} unit="goal" icon={Icon.Ball} tone="green" />
        <PeopleBoard k={tr('Assistentlar')} title={tr('Eng ko‘p assist')} people={assisters} groups={groups} unit="assist" icon={Icon.Handshake} tone="violet" />
      </div>
    </>
  );
}

/* goals for (up) / against (down) per month — one baseline, values labelled */
function MonthChart({ rows, total = false }) {
  const max = Math.max(1, ...rows.map((r) => Math.max(r.gf, r.ga)));
  const [hover, setHover] = React.useState(null);
  return (
    <section className="nt-card nt-mchart">
      <CardHead icon={Icon.ChartBar} tone="blue" k={tr('Oylar kesimida')} title={total ? tr('Ichki o‘yinlardagi gollar') : tr('Urilgan va o‘tkazilgan gollar')}>
        <div className="nt-legend">{total ? <span><i className="sw f" />{tr('Jami gollar')}</span>
          : <><span><i className="sw f" />{tr('Urildi')}</span><span><i className="sw a" />{tr('O‘tkazildi')}</span></>}</div>
      </CardHead>
      <div className="nt-mchart-plot" style={{ '--n': rows.length }} onMouseLeave={() => setHover(null)}>
        <span className="base" aria-hidden="true" />
        {rows.map((r, i) => (
          <div key={r.mm} className={'col' + (hover === i ? ' on' : '')} style={{ '--i': i }}
            onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} onBlur={() => setHover(null)} tabIndex={0}
            aria-label={tr('{month}: {gf} urildi, {ga} o‘tkazildi, {n} o‘yin', { month: monthName(r.mm), gf: r.gf, ga: r.ga, n: r.n })}>
            <div className="up"><span className="v nt-tab">{r.gf}</span><span className="bar f" style={{ '--h': r.gf / max }} /></div>
            <div className="dn"><span className="bar a" style={{ '--h': r.ga / max }} /><span className="v nt-tab">{r.ga}</span></div>
            <span className="mn">{monthShort(r.mm)}</span>
            {hover === i && <span className="tip"><b>{monthName(r.mm)}</b><span className="nt-tab">{tr('{n} o‘yin', { n: r.n })} · {r.gf}:{r.ga}</span></span>}
          </div>
        ))}
      </div>
    </section>
  );
}

function PeopleBoard({ k, title, people, groups, unit, icon, tone }) {
  const gname = (id) => (groups.find((g) => g.id === id) || {}).name || '';
  const max = Math.max(1, ...people.map((p) => p.n));
  return (
    <section className="nt-card nt-pboard">
      <CardHead icon={icon} tone={tone} k={k} title={title} />
      {people.length === 0
        ? <p className="nt-muted" style={{ padding: '0 22px 22px' }}>{tr('Ma’lumot yo‘q.')}</p>
        : <ol>
            {people.map((p, i) => (
              <li key={p.id} style={{ '--i': i, '--w': p.n / max }}>
                <span className="rk nt-tab">{i + 1}</span>
                <span className="mini">{initials(p.name)}</span>
                <div className="id"><b title={p.name}>{p.name}</b><span>{gname(p.gid)}</span></div>
                <span className="v nt-tab"><b>{p.n}</b>{(unit === 'goal' ? tr('{n} gol', { n: p.n }) : tr('{n} assist', { n: p.n })).slice(String(p.n).length)}</span>
                <span className="meter" aria-hidden="true" />
              </li>
            ))}
          </ol>}
    </section>
  );
}

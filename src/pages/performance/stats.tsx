// @ts-nocheck
/* Statistika — season KPIs, goals by month (diverging), groups table with form, top boards. */
import React from 'react';
import { summarize, forGroup, outcome, outWord, aggregatePeople, fmtLong, matchMonth, monthName, MONTHS_SHORT, initials } from './lib';
import { Count, Ring, Crest, ResultMark } from './ui';

export function StatsView({ matches, groups }) {
  const played = matches.filter((m) => m.home_score != null && m.status !== 'scheduled');
  const sm = summarize(played, null);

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
      if (!map[mm]) map[mm] = { mm, gf: 0, ga: 0, n: 0 };
      map[mm].gf += m.home_score ?? 0; map[mm].ga += m.away_score ?? 0; map[mm].n++;
    });
    return Object.values(map).sort((a, b) => a.mm - b.mm);
  }, [played]);

  if (played.length === 0) {
    return (
      <div className="nt-empty">
        <div className="t">Statistika uchun yakunlangan o‘yin yo‘q</div>
        <div className="s">Birinchi natija kiritilgach, mavsum ko‘rsatkichlari shu yerda paydo bo‘ladi.</div>
      </div>
    );
  }

  const winPct = sm.n ? Math.round((sm.w / sm.n) * 100) : 0;
  const csPct = sm.n ? Math.round((sm.cs / sm.n) * 100) : 0;
  const gTot = (sm.gf + sm.ga) || 1;
  const avg = (v) => (sm.n ? (v / sm.n).toFixed(1) : '0.0');

  return (
    <>
      <div className="nt-kpis">
        <article className="nt-kpi" style={{ '--i': 0 }}>
          <div className="k">G‘alaba ulushi</div>
          <div className="row">
            <Ring pct={winPct} size={88} stroke={3}><b className="nt-tab"><Count n={winPct} /><i>%</i></b></Ring>
            <ul className="wdl nt-tab">
              <li><i className="w" />G‘alaba<b>{sm.w}</b></li>
              <li><i className="d" />Durang<b>{sm.d}</b></li>
              <li><i className="l" />Mag‘lubiyat<b>{sm.l}</b></li>
            </ul>
          </div>
        </article>

        <article className="nt-kpi" style={{ '--i': 1 }}>
          <div className="k">Gollar</div>
          <div className="big nt-tab"><b><Count n={sm.gf} /></b><span className="sep">:</span><b className="ga"><Count n={sm.ga} delay={120} /></b></div>
          <div className="nt-split" aria-hidden="true"><span className="f" style={{ '--w': sm.gf / gTot }} /><span className="a" style={{ '--w': sm.ga / gTot }} /></div>
          <div className="legend"><span><i className="f" />Urildi</span><span><i className="a" />O‘tkazildi</span></div>
        </article>

        <article className="nt-kpi" style={{ '--i': 2 }}>
          <div className="k">Toza himoya</div>
          <div className="row">
            <Ring pct={csPct} size={88} stroke={3} tone="ink"><b className="nt-tab"><Count n={sm.cs} /></b></Ring>
            <p className="cs-tx"><b className="nt-tab">{csPct}%</b> o‘yinda darvozaga gol o‘tkazilmagan</p>
          </div>
        </article>

        <article className="nt-kpi" style={{ '--i': 3 }}>
          <div className="k">O‘yin boshiga</div>
          <dl className="avgs nt-tab">
            <div><dt>Urilgan</dt><dd>{avg(sm.gf)}</dd></div>
            <div><dt>O‘tkazilgan</dt><dd>{avg(sm.ga)}</dd></div>
          </dl>
          <div className="sub">{sm.n} ta yakunlangan o‘yin</div>
        </article>
      </div>

      <div className="nt-stats-grid">
        <MonthChart rows={byMonth} />
        <section className="nt-card nt-gtable">
          <header className="nt-card-h">
            <div className="t"><span className="nt-kicker">Reyting</span><h3>Guruhlar jadvali</h3></div>
            <span className="nt-card-note">G‘alaba 3 · durang 1 ochko</span>
          </header>
          <div className="nt-gt">
            <div className="nt-gt-row head" aria-hidden="true">
              <span>#</span><span>Guruh</span><span className="c">O‘</span><span className="c">G-D-M</span><span className="c hide-sm">Gollar</span><span className="form">So‘nggi 5</span><span className="c">Ochko</span>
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
        <PeopleBoard k="To‘purarlar" title="Eng ko‘p gol" people={scorers} groups={groups} unit="gol" />
        <PeopleBoard k="Assistentlar" title="Eng ko‘p assist" people={assisters} groups={groups} unit="assist" />
      </div>
    </>
  );
}

/* goals for (up) / against (down) per month — one baseline, values labelled */
function MonthChart({ rows }) {
  const max = Math.max(1, ...rows.map((r) => Math.max(r.gf, r.ga)));
  const [hover, setHover] = React.useState(null);
  return (
    <section className="nt-card nt-mchart">
      <header className="nt-card-h">
        <div className="t"><span className="nt-kicker">Oylar kesimida</span><h3>Urilgan va o‘tkazilgan gollar</h3></div>
        <div className="nt-legend"><span><i className="sw f" />Urildi</span><span><i className="sw a" />O‘tkazildi</span></div>
      </header>
      <div className="nt-mchart-plot" style={{ '--n': rows.length }} onMouseLeave={() => setHover(null)}>
        <span className="base" aria-hidden="true" />
        {rows.map((r, i) => (
          <div key={r.mm} className={'col' + (hover === i ? ' on' : '')} style={{ '--i': i }}
            onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} onBlur={() => setHover(null)} tabIndex={0}
            aria-label={`${monthName(r.mm)}: ${r.gf} urildi, ${r.ga} o‘tkazildi, ${r.n} o‘yin`}>
            <div className="up"><span className="v nt-tab">{r.gf}</span><span className="bar f" style={{ '--h': r.gf / max }} /></div>
            <div className="dn"><span className="bar a" style={{ '--h': r.ga / max }} /><span className="v nt-tab">{r.ga}</span></div>
            <span className="mn">{MONTHS_SHORT[r.mm - 1]}</span>
            {hover === i && <span className="tip"><b>{monthName(r.mm)}</b><span className="nt-tab">{r.n} o‘yin · {r.gf}:{r.ga}</span></span>}
          </div>
        ))}
      </div>
    </section>
  );
}

function PeopleBoard({ k, title, people, groups, unit }) {
  const gname = (id) => (groups.find((g) => g.id === id) || {}).name || '';
  const max = Math.max(1, ...people.map((p) => p.n));
  return (
    <section className="nt-card nt-pboard">
      <header className="nt-card-h"><div className="t"><span className="nt-kicker">{k}</span><h3>{title}</h3></div></header>
      {people.length === 0
        ? <p className="nt-muted" style={{ padding: '0 22px 22px' }}>Ma’lumot yo‘q.</p>
        : <ol>
            {people.map((p, i) => (
              <li key={p.id} style={{ '--i': i, '--w': p.n / max }}>
                <span className="rk nt-tab">{i + 1}</span>
                <span className="mini">{initials(p.name)}</span>
                <div className="id"><b title={p.name}>{p.name}</b><span>{gname(p.gid)}</span></div>
                <span className="v nt-tab"><b>{p.n}</b> {unit}</span>
                <span className="meter" aria-hidden="true" />
              </li>
            ))}
          </ol>}
    </section>
  );
}

// @ts-nocheck
/* Jadval — editorial fixture list: season form line, live strip, month groups. */
import React from 'react';
import { Icon } from '@/shared/ui/icons';
import { SearchableSelect } from '@/shared/ui/controls';
import {
  monthName, matchMonth, outcome, outWord, outLetter, fmtLong, parseISO, MONTHS_SHORT, weekday,
  displaySides, scorersOf, scorerPreview, reducedMotion,
} from './lib';
import { Nb, Crest, StatusChip, LiveDot, ResultMark } from './ui';

const I = Icon;

const byDateDesc = (a, b) => (b.status === 'live') - (a.status === 'live')
  || String(b.match_date || '').localeCompare(String(a.match_date || '')) || b.id - a.id;

/** outcome from the point of view of the filtered group (or "ours" = home side); 'I' = internal */
function resultFor(m, gid) {
  if (m.status === 'scheduled' || m.home_score == null) return null;
  if (!gid && m.is_internal) return 'I';
  const d = displaySides(m, gid);
  return outcome(d.hScore, d.aScore);
}

export function JadvalView({ matches, groups, groupOptions, jadvalGroup, setJadvalGroup, monthFilter, setMonthFilter, seasonYear, loading, error, onOpen, onAdd }) {
  const gid = jadvalGroup === 'all' ? null : Number(jadvalGroup);
  const scoped = React.useMemo(() => (gid ? matches.filter((m) => m.home_group_id === gid || m.away_group_id === gid) : matches), [matches, gid]);
  const monthsAvailable = React.useMemo(() => {
    const s = new Set(); scoped.forEach((m) => { const mm = matchMonth(m); if (mm) s.add(mm); });
    return [...s].sort((a, b) => b - a);
  }, [scoped]);
  const list = React.useMemo(() => {
    const l = monthFilter === 'all' ? scoped : scoped.filter((m) => matchMonth(m) === Number(monthFilter));
    return [...l].sort(byDateDesc);
  }, [scoped, monthFilter]);

  const liveList = list.filter((m) => m.status === 'live');
  const rest = list.filter((m) => m.status !== 'live');
  const monthOptions = [{ value: 'all', label: 'Butun mavsum' }, ...monthsAvailable.map((m) => ({ value: String(m), label: `${monthName(m)} ${seasonYear}` }))];

  // form line → scroll to a fixture and mark it briefly
  const [flash, setFlash] = React.useState(null);
  function jumpTo(id) {
    const go = () => {
      const el = document.getElementById('nt-m-' + id);
      if (!el) return;
      el.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'center' });
      setFlash(id);
      window.setTimeout(() => setFlash((f) => (f === id ? null : f)), 1800);
    };
    if (monthFilter !== 'all' && !list.some((m) => m.id === id)) { setMonthFilter('all'); requestAnimationFrame(() => requestAnimationFrame(go)); }
    else go();
  }

  return (
    <>
      <div className="nt-filters">
        <SearchableSelect value={jadvalGroup} onChange={(v) => { setJadvalGroup(v); setMonthFilter('all'); }}
          options={[{ value: 'all', label: 'Barcha guruhlar' }, ...groupOptions]} style={{ minWidth: 200 }} />
        <SearchableSelect value={monthFilter} onChange={setMonthFilter} options={monthOptions} style={{ minWidth: 170 }} />
      </div>

      {loading && <div className="nt-skel-list">{[0, 1, 2, 3].map((i) => <div className="nt-skel" key={i} />)}</div>}
      {error && <div className="alert danger" style={{ marginTop: 12 }}>Natijalarni yuklashda xatolik.</div>}
      {!loading && !error && (list.length === 0
        ? <div className="nt-empty">
            <div className="t">O‘yin topilmadi</div>
            <div className="s">Bu tanlov bo‘yicha hali o‘yin kiritilmagan.</div>
            <button className="btn primary" onClick={onAdd}><I.Plus size={16} weight="bold" /> O‘yin qo‘shish</button>
          </div>
        : <>
            <FormLine matches={scoped} gid={gid} onJump={jumpTo} />
            {liveList.map((m) => <LiveStrip key={m.id} m={m} gid={gid} onOpen={onOpen} />)}
            <MonthSections list={rest} gid={gid} onOpen={onOpen} seasonYear={seasonYear} flash={flash} />
          </>)}
    </>
  );
}

/* ---------------- season form line: W/D/L + goal-difference bars ---------------- */
function FormLine({ matches, gid, onJump }) {
  const done = matches.filter((m) => m.status !== 'scheduled' && m.home_score != null && m.match_date)
    .sort((a, b) => String(a.match_date).localeCompare(String(b.match_date)) || a.id - b.id);
  if (done.length === 0) return null;
  const items = done.map((m) => {
    const r = resultFor(m, gid);
    const d = displaySides(m, gid);
    const gd = (d.hScore ?? 0) - (d.aScore ?? 0);
    return { m, r, d, gd: r === 'I' ? 0 : gd };
  });
  const maxGd = Math.max(1, ...items.map((x) => Math.abs(x.gd)));
  let w = 0, dr = 0, l = 0, gf = 0, ga = 0, ni = 0;
  items.forEach((x) => {
    if (x.r === 'I') ni++;
    if (x.r === 'W') w++; else if (x.r === 'D') dr++; else if (x.r === 'L') l++;
    if (x.r !== 'I') { gf += x.d.hScore ?? 0; ga += x.d.aScore ?? 0; }
  });
  const last5 = items.filter((x) => x.r && x.r !== 'I').slice(-5);
  return (
    <section className="nt-formline nt-card">
      <div className="nt-formline-h">
        <div>
          <span className="nt-kicker">Mavsum shakli</span>
          <div className="sum nt-tab"><b>{w}</b> g‘alaba <i>·</i> <b>{dr}</b> durang <i>·</i> <b>{l}</b> mag‘lubiyat <i>·</i> gollar farqi <b>{gf - ga > 0 ? '+' : ''}{gf - ga}</b>{ni > 0 && <> <i>·</i> ichki o‘yinlarsiz</>}</div>
        </div>
        {last5.length > 0 && <div className="last"><span>So‘nggi {last5.length}</span>{last5.map((x) => <ResultMark key={x.m.id} o={x.r} size="sm" />)}</div>}
      </div>
      <div className="nt-formline-track nt-scroll-x">
        <div className="nt-formline-bars" style={{ '--n': items.length }}>
          <span className="zero" aria-hidden="true" />
          {items.map((x, i) => {
            const label = `${fmtLong(x.m.match_date)} · ${x.d.hName} ${x.d.hScore}:${x.d.aScore} ${x.d.aName}`;
            const h = x.r === 'I' ? 0 : Math.abs(x.gd) / maxGd;
            return (
              <button key={x.m.id} type="button" className={'col ' + (x.r === 'I' ? 'i' : (x.r || 'n').toLowerCase())}
                style={{ '--h': h, '--i': i }} onClick={() => onJump(x.m.id)} title={label} aria-label={label}>
                <span className={'bar ' + (x.gd > 0 ? 'up' : x.gd < 0 ? 'dn' : 'eq')} />
                <span className="lt">{x.r === 'I' ? 'I' : outLetter(x.r)}</span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* ---------------- live strip ---------------- */
function LiveStrip({ m, gid, onOpen }) {
  const d = displaySides(m, gid);
  const min = m.live_minute ?? 0;
  const span = Math.max(90, min, ...m.goals.map((g) => g.minute || 0));
  const pct = (v) => `${Math.max(0, Math.min(100, (v / span) * 100))}%`;
  const hs = scorerPreview(scorersOf(m, d.hGid), 3);
  const as = d.aGid ? scorerPreview(scorersOf(m, d.aGid), 3) : '';
  const marks = m.goals.filter((g) => g.minute != null).map((g, i) => ({ ...g, up: g.group_id === d.hGid, i }));
  return (
    <article className="nt-live" role="button" tabIndex={0} onClick={() => onOpen(m.id)}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(m.id); } }}>
      <span className="nt-live-bg" aria-hidden="true" />
      <div className="nt-live-top">
        <span className="nt-chip live"><LiveDot />Jonli</span>
        <b className="min nt-tab">{min}’</b>
        <span className="meta">{[m.tour_label, fmtLong(m.match_date)].filter(Boolean).join(' · ')}</span>
        <span className="cta">Boshqaruv <I.ChevronRight size={14} /></span>
      </div>
      <div className="nt-live-board">
        <div className="side h"><span className="nm" title={d.hName}><Nb text={d.hName} /></span>{hs && <span className="s">{hs}</span>}</div>
        <Crest name={d.hName} ours size="md" />
        <div className="score nt-tab"><span>{d.hScore ?? 0}</span><i /><span>{d.aScore ?? 0}</span></div>
        <Crest name={d.aName} ours={d.aOurs} size="md" />
        <div className="side a"><span className="nm" title={d.aName}>{d.aName ? <Nb text={d.aName} /> : '—'}</span>{as && <span className="s">{as}</span>}</div>
      </div>
      <div className="nt-live-line" aria-hidden="true">
        <div className="trk"><span className="fill" style={{ '--w': Math.min(1, min / span) }} /><span className="ht" style={{ left: pct(45) }} /><span className="now" style={{ left: pct(min) }} /></div>
        {marks.map((g) => <span key={g.i} className={'mk ' + (g.up ? 'up' : 'dn')} style={{ left: pct(g.minute) }}><em className="nt-tab">{g.minute}’</em></span>)}
        <div className="lbls nt-tab"><span>0’</span><span style={{ left: pct(45) }}>45’</span><span className="end">{span}’</span></div>
      </div>
    </article>
  );
}

/* ---------------- month groups + fixture rows ---------------- */
function MonthSections({ list, gid, onOpen, seasonYear, flash }) {
  const byMonth = []; let cur = Symbol();
  list.forEach((m) => { const mm = matchMonth(m); if (mm !== cur) { cur = mm; byMonth.push({ month: mm, items: [] }); } byMonth[byMonth.length - 1].items.push(m); });
  let idx = 0;
  return <>{byMonth.map((grp, gi) => {
    let w = 0, d = 0, l = 0;
    grp.items.forEach((m) => { const r = resultFor(m, gid); if (r === 'W') w++; else if (r === 'D') d++; else if (r === 'L') l++; });
    const y = parseISO(grp.items[0]?.match_date)?.y || seasonYear;
    return (
      <section className="nt-month" key={gi}>
        <header className="nt-month-h">
          <h3>{grp.month ? monthName(grp.month) : 'Sana yo‘q'}{grp.month && <span className="yr nt-tab"> {y}</span>}</h3>
          <span className="ln" aria-hidden="true" />
          <span className="cnt nt-tab">{grp.items.length} o‘yin{(w + d + l) > 0 && <> · <b className="w">{w}</b>G <b className="d">{d}</b>D <b className="l">{l}</b>M</>}</span>
        </header>
        <div className="nt-fixtures">
          {grp.items.map((m) => <Fixture key={m.id} m={m} gid={gid} onOpen={onOpen} i={idx++} flash={flash === m.id} />)}
        </div>
      </section>
    );
  })}</>;
}

function Fixture({ m, gid, onOpen, i, flash }) {
  const d = displaySides(m, gid);
  const r = resultFor(m, gid);
  const o = outcome(d.hScore, d.aScore);
  const sched = m.status === 'scheduled' || d.hScore == null;
  const hs = scorerPreview(scorersOf(m, d.hGid), 3);
  const as = d.aGid ? scorerPreview(scorersOf(m, d.aGid), 3) : '';
  const p = parseISO(m.match_date);
  const edge = sched ? 'sched' : r === 'I' ? 'int' : String(r).toLowerCase();
  const hWin = !sched && o === 'W', aWin = !sched && o === 'L';
  const resLabel = sched ? 'O‘yin kutilmoqda' : r === 'I' ? (o === 'D' ? 'Ichki o‘yin · durang' : `Ichki o‘yin · ${o === 'W' ? d.hName : d.aName} g‘olib`) : outWord(r);
  return (
    <article id={'nt-m-' + m.id} className={'nt-fx e-' + edge + (flash ? ' flash' : '')} style={{ '--i': Math.min(i, 14) }}
      role="button" tabIndex={0} onClick={() => onOpen(m.id)} aria-label={`${d.hName} ${sched ? '' : d.hScore + ':' + d.aScore} ${d.aName || ''}, ${resLabel}`}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(m.id); } }}>
      <div className="dt">
        {p ? <><b className="nt-tab">{p.d}</b><span>{MONTHS_SHORT[p.m - 1]}</span><em>{weekday(m.match_date)}</em></> : <span>—</span>}
      </div>
      <div className="cp">
        <span className="tour">{m.tour_label || (m.is_internal ? 'Ichki o‘yin' : 'O‘rtoqlik o‘yini')}</span>
        <span className="tp">{m.is_internal ? 'Guruhlararo' : 'Tashqi raqib'}</span>
      </div>
      <div className="mt">
        <div className={'tm h' + (hWin ? ' win' : aWin ? ' lose' : '')}>
          <span className="nm" title={d.hName}>{d.hName}</span>
          {hs && <span className="s">{hs}</span>}
        </div>
        <Crest name={d.hName} ours size="sm" className="cr h" />
        <div className={'sc nt-tab' + (sched ? ' sched' : '')}>
          {sched ? <span className="vs">–<b>:</b>–</span> : <><span className={hWin ? 'win' : ''}>{d.hScore}</span><i /><span className={aWin ? 'win' : ''}>{d.aScore}</span></>}
        </div>
        <Crest name={d.aName} ours={d.aOurs} size="sm" className="cr a" />
        <div className={'tm a' + (aWin ? ' win' : hWin ? ' lose' : '')}>
          <span className="nm" title={d.aName || ''}>{d.aName || '—'}</span>
          {as && <span className="s">{as}</span>}
        </div>
      </div>
      <div className="rs">
        {sched ? <StatusChip m={m} compact /> : r === 'I' ? <span className="nt-res int sm" title={resLabel}>I</span> : <ResultMark o={r} />}
      </div>
      <I.ChevronRight size={16} className="go" />
    </article>
  );
}

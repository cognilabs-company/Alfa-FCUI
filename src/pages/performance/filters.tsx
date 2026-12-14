// @ts-nocheck
/*
 * Filters shared by Jadval / O‘yinchilar / Statistika: period (whole season, this month,
 * last month, any month of the season, free from–to range) and group. The API has no
 * date/group params for the season list, so the fetched season matches are filtered here.
 * The period panel reuses the Reports period-picker styles (pp-*) and the app DateInput.
 */
import React from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '@/shared/ui/icons';
import { SearchableSelect } from '@/shared/ui/controls';
import { DateInput } from '@/shared/ui/date-picker';
import { fmtDay, fmtLong, matchMonth, parseISO } from './lib';
import { tr, monthWord, monthShortWord } from './i18n';

const I = Icon;
const W = 360;

export const isPeriodActive = (p) => p && p.kind !== 'all';

export function periodLabel(p) {
  switch (p?.kind) {
    case 'this_month': return tr('Shu oy');
    case 'last_month': return tr('O‘tgan oy');
    case 'month': return `${monthWord(p.month)} ${p.year}`;
    case 'range': {
      if (p.from && p.to) {
        const a = parseISO(p.from), b = parseISO(p.to);
        return a.y === b.y ? `${fmtDay(p.from)} – ${fmtLong(p.to)}` : `${fmtLong(p.from)} – ${fmtLong(p.to)}`;
      }
      return p.from ? tr('{d} dan', { d: fmtLong(p.from) }) : tr('{d} gacha', { d: fmtLong(p.to) });
    }
    default: return tr('Butun mavsum');
  }
}

export function FilterBar({ period, setPeriod, group, setGroup, groups, matchType, setMatchType, seasonYear, seasonMatches, count }) {
  const [open, setOpen] = React.useState(false);
  const btnRef = React.useRef(null);
  const active = isPeriodActive(period) || group !== 'all' || matchType !== 'ext';
  const typeOptions = [
    { value: 'ext', label: tr('Tashqi raqib') },
    { value: 'int', label: tr('Ichki guruh') },
    { value: 'all', label: tr('Hammasi') },
  ];
  const groupOptions = [{ value: 'all', label: tr('Barcha guruhlar') }, ...groups.map((g) => ({ value: String(g.id), label: g.name }))];
  return (
    <div className="nt-filterbar" role="group" aria-label={tr('Filtrlar')}>
      <div className="nt-filter">
        <span className="k">{tr('Davr')}</span>
        <button type="button" ref={btnRef} className={'nt-pbtn' + (isPeriodActive(period) ? ' on' : '')} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          <I.Calendar size={15} /><span>{periodLabel(period)}</span><I.ChevronDown size={14} />
        </button>
      </div>
      <div className="nt-filter">
        <span className="k">{tr('Guruh')}</span>
        <SearchableSelect value={group} onChange={setGroup} options={groupOptions} style={{ minWidth: 210 }} />
      </div>
      <div className="nt-filter">
        <span className="k">{tr('O‘yin turi')}</span>
        <div className="nt-typeseg" role="radiogroup" aria-label={tr('O‘yin turi')} data-testid="type-filter">
          {typeOptions.map((o) => (
            <button key={o.value} type="button" role="radio" aria-checked={matchType === o.value}
              // internal games only for one picked group (all groups → numbers are external only)
              disabled={o.value === 'int' && group === 'all'}
              title={o.value === 'int' && group === 'all' ? tr('Avval guruhni tanlang') : undefined}
              className={'nt-typeseg-b' + (matchType === o.value ? ' on' : '')} onClick={() => setMatchType(o.value)}>{o.label}</button>
          ))}
        </div>
      </div>
      <span className="grow" />
      <span className="nt-filter-cnt nt-tab">{tr('{n} ta o‘yin', { n: count })}</span>
      {active && (
        <button type="button" className="btn sm ghost" onClick={() => { setPeriod({ kind: 'all' }); setGroup('all'); setMatchType('ext'); }}>
          <I.X size={14} /> {tr('Tozalash')}
        </button>
      )}
      {open && <PeriodPanel period={period} setPeriod={setPeriod} seasonYear={seasonYear} seasonMatches={seasonMatches} anchorRef={btnRef} onClose={() => setOpen(false)} />}
    </div>
  );
}

function PeriodPanel({ period, setPeriod, seasonYear, seasonMatches, anchorRef, onClose }) {
  const popRef = React.useRef(null);
  const [from, setFrom] = React.useState(period.kind === 'range' ? (period.from || '') : '');
  const [to, setTo] = React.useState(period.kind === 'range' ? (period.to || '') : '');
  const [pos, setPos] = React.useState({ top: -9999, left: -9999 });
  const sheet = typeof window !== 'undefined' && window.matchMedia?.('(max-width: 640px)').matches;
  const monthsWithMatches = React.useMemo(() => new Set(seasonMatches.map(matchMonth).filter(Boolean)), [seasonMatches]);

  // The panel is position:fixed in a portal, so it must follow the button while the page
  // (or any scroll container) scrolls; otherwise it stays put and "floats" over the content.
  React.useLayoutEffect(() => {
    if (sheet) return;
    const place = () => {
      const r = anchorRef.current?.getBoundingClientRect();
      if (!r) return;
      setPos({ top: r.bottom + 8, left: Math.min(Math.max(r.left, 8), window.innerWidth - W - 8), maxHeight: Math.max(280, window.innerHeight - r.bottom - 20) });
    };
    place();
    const onScroll = (e) => { if (!popRef.current?.contains(e.target)) place(); };
    window.addEventListener('scroll', onScroll, true);
    return () => window.removeEventListener('scroll', onScroll, true);
  }, [sheet]);

  React.useEffect(() => {
    function down(e) {
      // the from/to calendars open in their own layer; a click there is still "inside"
      if (popRef.current?.contains(e.target) || anchorRef.current?.contains(e.target) || e.target.closest?.('.cal-pop')) return;
      onClose();
    }
    function key(e) { if (e.key === 'Escape' && !document.querySelector('.cal-pop')) onClose(); }
    document.addEventListener('mousedown', down);
    document.addEventListener('keydown', key);
    window.addEventListener('resize', onClose);
    return () => {
      document.removeEventListener('mousedown', down);
      document.removeEventListener('keydown', key);
      window.removeEventListener('resize', onClose);
    };
  }, []);

  const pick = (p) => { setPeriod(p); onClose(); };
  const presets = [
    { kind: 'all', label: tr('Butun mavsum') },
    { kind: 'this_month', label: tr('Shu oy') },
    { kind: 'last_month', label: tr('O‘tgan oy') },
  ];
  const rangeValid = (from || to) && (!from || !to || from <= to);

  return createPortal(
    <>
      {sheet && <div className="pp-backdrop" onClick={onClose} />}
      <div ref={popRef} className={'pp-panel nt-pp' + (sheet ? ' sheet' : '')} role="dialog" aria-label={tr('Davrni tanlash')}
        style={sheet ? undefined : { top: pos.top, left: pos.left, width: W, maxHeight: pos.maxHeight, overflowY: 'auto' }}>
        {sheet && <div className="pp-grip" aria-hidden="true" />}
        <div className="pp-section-label">{tr('Tez tanlash')}</div>
        <div className="pp-presets">
          {presets.map((p) => (
            <button key={p.kind} type="button" className={'pill' + (period.kind === p.kind ? ' active' : '')} onClick={() => pick({ kind: p.kind })}>{p.label}</button>
          ))}
        </div>

        <div className="pp-section-label">{tr('{y}-mavsum oylari', { y: seasonYear })}</div>
        <div className="pp-months">
          {Array.from({ length: 12 }, (_, i) => i + 1).map((mo) => (
            <button key={mo} type="button" className={'pp-month' + (period.kind === 'month' && period.month === mo && period.year === seasonYear ? ' on' : '')}
              disabled={!monthsWithMatches.has(mo)} title={monthWord(mo)} onClick={() => pick({ kind: 'month', year: seasonYear, month: mo })}>
              {monthShortWord(mo)}
            </button>
          ))}
        </div>

        <div className="pp-section-label">{tr('Oraliq')}</div>
        <div className="pp-range">
          <div className="field"><label>{tr('Dan')}</label><DateInput value={from} onChange={setFrom} /></div>
          <div className="field"><label>{tr('Gacha')}</label><DateInput value={to} onChange={setTo} /></div>
        </div>
        <button type="button" className="btn primary block" disabled={!rangeValid} onClick={() => pick({ kind: 'range', from: from || null, to: to || null })}>
          {tr('Qo‘llash')}
        </button>
      </div>
    </>,
    document.body,
  );
}

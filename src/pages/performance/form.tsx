// @ts-nocheck
/* Create / edit a match — same payload as before; calm sheet with a live scoreline preview. */
import React from 'react';
import { Icon } from '@/shared/ui/icons';
import { apiCreatePerformanceMatch, apiUpdatePerformanceMatch } from '@/shared/api';
import { useGroupRosterQuery } from '@/features/performance-table/model/use-performance-table';
import { SearchableSelect } from '@/shared/ui/controls';
import { DateInput } from '@/shared/ui/date-picker';
import { notify, confirmDialog } from '@/shared/ui/dialogs';
import { todayISO } from '@/shared/lib/format';
import { avatarColor } from '@/shared/lib/avatar';
import { CardHead, Crest, Choice, LiveDot, BallGlyph, AssistGlyph, SubGlyph, MinuteInput, digits } from './ui';
import { DEFAULT_DURATION, DURATION_MAX, validDuration, storedDuration, apiHasDuration, initials, goalKind, goalPayload, GOAL, OWN_GOAL, OPP_OWN_GOAL } from './lib';
import { missingScorers } from './finish-goals';
import { tr } from './i18n';

const I = Icon;
const MAX_MINUTE = DURATION_MAX; // minutes may run past the set length (stoppage time) — only the API limit caps them
const DURATION_PRESETS = [40, 50, 60, 70, 80, 90];

/** hand-made number stepper (no native spinners) */
function Stepper({ value, onChange, label }) {
  const n = Number(value) || 0;
  return (
    <div className="nt-stepper">
      <button type="button" onClick={() => onChange(Math.max(0, n - 1))} aria-label={label + ': ' + tr('kamaytirish')}>−</button>
      <input inputMode="numeric" value={value} aria-label={label}
        onChange={(e) => onChange(digits(e.target.value, 2))} onBlur={() => onChange(Number(value) || 0)} />
      <button type="button" onClick={() => onChange(n + 1)} aria-label={label + ': ' + tr('oshirish')}>+</button>
    </div>
  );
}

/**
 * "O‘yin davomiyligi" / "Joriy daqiqa": − [ 60 ] + daqiqa, plus quick presets.
 * `optional`: the value may stay empty ('' → not set); − / + start from `placeholder`.
 */
function MinutesField({ value, onChange, presets, max = MAX_MINUTE, min = 1, optional = false, placeholder, label, testId }) {
  const empty = value === '' || value == null;
  const n = empty ? Number(placeholder) || 0 : Number(value) || 0;
  const commit = (v) => onChange(String(Math.max(min, Math.min(max, Number(v) || 0))));
  return (
    <div className="nt-dur">
      <div className="nt-dur-step">
        <button type="button" onClick={() => commit(n - 1)} aria-label={tr('kamaytirish')}>−</button>
        <input inputMode="numeric" value={value} placeholder={placeholder != null ? String(placeholder) : undefined} data-testid={testId}
          onChange={(e) => onChange(digits(e.target.value))} onBlur={() => { if (!(optional && value === '')) commit(value); }} aria-label={label || tr('Daqiqa')} />
        <span className="u">{tr('daqiqa')}</span>
        <button type="button" onClick={() => commit(n + 1)} aria-label={tr('oshirish')}>+</button>
      </div>
      {presets && (
        <div className="nt-dur-presets" role="group" aria-label={tr('Tez tanlash')}>
          {presets.map((p) => (
            <button key={p} type="button" className={'nt-dur-p nt-tab' + (!empty && n === p ? ' on' : '')} aria-pressed={!empty && n === p} onClick={() => onChange(String(p))}>{p}’</button>
          ))}
          {optional && !empty && <button type="button" className="nt-dur-p clear" onClick={() => onChange('')}><Icon.X size={12} /> {tr('Tozalash')}</button>}
        </div>
      )}
    </div>
  );
}

/* lineup status → the attendance page's colour classes (present / late / absent) */
const PSTATES = [
  { k: 'start', cls: 'present', label: () => tr('Asosiy'), Ic: I.CheckCircle },
  { k: 'sub', cls: 'late', label: () => tr('Zaxira'), Ic: I.Hourglass },
  { k: 'out', cls: 'absent', label: () => tr('O‘ynamadi'), Ic: I.Prohibit },
];

/* one team's lineup: counters + search + full 3-column card grid (no inner scroll) */
/* "Oddiy o‘yin": everyone plays unless marked absent — no bench */
const SIMPLE_STATES = [PSTATES[0], { ...PSTATES[2], label: () => tr('Kelmadi') }];

function SostavBlock({ list, title, sostav, setPStatus, open, onToggle, forced = false, bodyId, simple = false }) {
  const states = simple ? SIMPLE_STATES : PSTATES;
  const [q, setQ] = React.useState('');
  const term = q.trim().toLowerCase();
  const filtered = term ? list.filter((r) => String(r.student_name || '').toLowerCase().includes(term)) : list;
  const counts = list.reduce((a, r) => { const s = sostav[r.student_id]; a[s || 'none'] = (a[s || 'none'] || 0) + 1; return a; }, {});
  const cnt = (
    <span className="nt-sost-cnt nt-tab">
      <span className="c s"><i />{tr('{n} asosiy', { n: counts.start || 0 })}</span>
      {!simple && <span className="c z"><i />{tr('{n} zaxira', { n: counts.sub || 0 })}</span>}
      <span className="c x"><i />{simple ? tr('{n} kelmadi', { n: counts.out || 0 }) : tr('{n} o‘ynamadi', { n: counts.out || 0 })}</span>
      {counts.none > 0 && <span className="c n"><i />{tr('{n} belgilanmagan', { n: counts.none })}</span>}
    </span>
  );
  return (
    <div className={'nt-sost titled nt-acc' + (open ? ' open' : '') + (forced ? ' forced' : '')}>
      <button type="button" className="nt-sost-h nt-acc-h" aria-expanded={open} aria-controls={bodyId} onClick={onToggle}
        title={forced ? tr('Bu guruhda xato bor — tuzatilmaguncha ochiq turadi') : undefined}>
        <Crest name={title} ours size="md" />
        <span className="t"><b title={title}>{title}</b><span>{tr('{n} o‘quvchi', { n: list.length })}</span></span>
        {cnt}
        {forced && <span className="nt-acc-err"><I.AlertTriangle size={14} weight="fill" /></span>}
        <span className="nt-acc-chev" aria-hidden="true"><I.ChevronDown size={18} /></span>
      </button>
      <div className="nt-acc-body" id={bodyId} role="region" aria-label={title} inert={open ? undefined : ''}>
        <div className="nt-acc-inner">
      {list.length > 6 && (
        <label className="nt-sost-search">
          <I.Search size={15} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr('O‘yinchini qidirish…')} />
        </label>
      )}
      <div className="nt-sost-grid">
        {filtered.map((r) => {
          const s = sostav[r.student_id];
          const cur = states.find((x) => x.k === s);
          const CurIc = cur ? cur.Ic : I.Dashed;
          return (
            <div className={'mark-card nt-pcard ' + (cur ? cur.cls : 'unmarked')} key={r.student_id} data-pid={r.student_id}>
              <div className="mark-head">
                <div className="avatar" style={{ background: avatarColor(r.student_id), width: 36, height: 36, borderRadius: 'var(--radius-sm)' }}>{initials(r.student_name)}</div>
                <div className="meta"><span className="name" title={r.student_name}>{r.student_name}</span></div>
                <span className="mark-state"><CurIc size={14} weight={cur ? 'fill' : 'duotone'} /> {cur ? cur.label() : tr('Belgilanmagan')}</span>
              </div>
              <div className="att-toggle" role="radiogroup" aria-label={r.student_name}>
                {states.map((b) => {
                  const on = s === b.k;
                  return (
                    <button key={b.k} type="button" role="radio" aria-checked={on} className={b.cls + (on ? ' on' : '')}
                      onClick={() => setPStatus(r.student_id, b.k)}>
                      <b.Ic size={17} weight={on ? 'fill' : 'duotone'} /><span>{b.label()}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      {filtered.length === 0 && <div className="nt-muted" style={{ padding: '6px 2px' }}>{tr('Topilmadi')}</div>}
        </div>
      </div>
    </div>
  );
}

/* ---------------- draft storage ---------------- */
let _rid = 0;
const rowId = () => `r${Date.now().toString(36)}${(_rid++).toString(36)}`;
const p2 = (n) => String(n).padStart(2, '0');
const fmtStamp = (t) => { const d = new Date(t); return `${p2(d.getDate())}.${p2(d.getMonth() + 1)} ${p2(d.getHours())}:${p2(d.getMinutes())}`; };
const DRAFT_PREFIX = 'nt-match-draft:';
const OPEN_KEY = 'nt-match-form-open';
export const draftKeyFor = (season, id) => `${DRAFT_PREFIX}${season}:${id ?? 'new'}`;
function readDraft(key) { try { const v = JSON.parse(localStorage.getItem(key) || 'null'); return v && v.data ? v : null; } catch { return null; } }
function writeDraft(key, data, base, upd) { try { localStorage.setItem(key, JSON.stringify({ savedAt: Date.now(), base, upd, data })); } catch { /* storage full / private mode */ } }
function dropDraft(key) { try { localStorage.removeItem(key); } catch { /* ignore */ } }
/** which form was open when the page went away (so a reload reopens it); null clears */
function markFormOpen(season, id) {
  try {
    if (season == null) localStorage.removeItem(OPEN_KEY);
    else localStorage.setItem(OPEN_KEY, JSON.stringify({ season, id: id ?? null }));
  } catch { /* ignore */ }
}
export function openFormAfterReload() {
  try {
    const o = JSON.parse(localStorage.getItem(OPEN_KEY) || 'null');
    return o && localStorage.getItem(draftKeyFor(o.season, o.id)) ? o : null; // nothing to restore → stay on the list
  } catch { return null; }
}

export function MatchForm({ groups, oppGroups, seasonYear, initial, defaultGroupId, legacyDuration = false, ownGoals = false, simpleMode = false, minutesApi = false, onCancel, onDone }) {
  const editing = Boolean(initial);
  const initType = initial ? (initial.is_internal ? 'int' : 'ext') : 'ext';
  const [type, setType] = React.useState(initType);
  // "full" = lineup with bench + substitutions; "simple" = only absentees + goals (small groups rotate every few minutes)
  const [mode, setMode] = React.useState(initial?.tracking_mode === 'simple' ? 'simple' : 'full');
  const simple = mode === 'simple';
  // a new match starts with no group unless the filter has one / the coach has only one — never a silent first-in-list pick
  const [groupId, setGroupId] = React.useState(initial ? initial.home_group_id : (defaultGroupId || null));
  const [opponentGroupId, setOpponentGroupId] = React.useState(initial && initial.is_internal ? initial.away_group_id : null);
  const [opponent, setOpponent] = React.useState(initial && !initial.is_internal ? (initial.away_name || '') : '');
  const [date, setDate] = React.useState(initial ? (initial.match_date || todayISO()) : todayISO());
  const [tour, setTour] = React.useState(initial ? (initial.tour_label || '') : '');
  const [status, setStatus] = React.useState(initial ? initial.status : 'finished');
  const [homeScore, setHomeScore] = React.useState(initial ? (initial.home_score ?? 0) : 0);
  const [awayScore, setAwayScore] = React.useState(initial ? (initial.away_score ?? 0) : 0);
  // duration_minutes: optional (empty → null → the timeline falls back to 90')
  const [duration, setDuration] = React.useState(() => { const d = storedDuration(initial); return d != null ? String(d) : ''; });
  const [liveMin, setLiveMin] = React.useState(String(initial && initial.status === 'live' ? (initial.live_minute ?? 0) : 0));
  const [sostav, setSostav] = React.useState(() => {
    const o = {}; if (initial) initial.participations.forEach((p) => { o[p.student_id] = p.status; }); return o;
  });
  const [goals, setGoals] = React.useState(() => initial ? initial.goals.map((g) => ({ uid: rowId(), kind: goalKind(g), student_id: g.student_id != null ? String(g.student_id) : '', minute: g.minute ?? '', assist_student_id: g.assist_student_id ? String(g.assist_student_id) : '' })) : []);
  const [subs, setSubs] = React.useState(() => initial ? initial.subs.map((s) => ({ uid: rowId(), out_student_id: String(s.out_student_id), in_student_id: String(s.in_student_id), minute: s.minute ?? '' })) : []);
  const [saving, setSaving] = React.useState(false);

  /* ---- unsaved draft: kept in localStorage per match (or "new") until saved or discarded ---- */
  const draftKey = draftKeyFor(seasonYear, initial?.id);
  // row uids are per page load, so they stay out of the stored / compared snapshot
  const snap = { type, mode, groupId, opponentGroupId, opponent, date, tour, status, homeScore, awayScore, duration, liveMin, sostav, goals: goals.map(({ uid, ...g }) => g), subs: subs.map(({ uid, ...x }) => x) };
  const setters = { type: setType, mode: setMode, groupId: setGroupId, opponentGroupId: setOpponentGroupId, opponent: setOpponent, date: setDate, tour: setTour, status: setStatus,
    homeScore: setHomeScore, awayScore: setAwayScore, duration: setDuration, liveMin: setLiveMin, sostav: setSostav, goals: setGoals, subs: setSubs };
  const baseRef = React.useRef(null);
  if (baseRef.current == null) baseRef.current = JSON.stringify(snap); // the form as opened, before any draft
  const [restored, setRestored] = React.useState(null); // saved-at time of a restored draft
  const [stale, setStale] = React.useState(null);       // a draft made before the match changed on the server
  const applySnap = (o) => Object.entries(setters).forEach(([k, set]) => {
    if (!(k in o)) return;
    set(k === 'goals' || k === 'subs' ? (o[k] || []).map((g) => (g.uid ? g : { ...g, uid: rowId() })) : o[k]);
  });
  React.useEffect(() => {
    const d = readDraft(draftKey);
    if (d && JSON.stringify(d.data) !== baseRef.current) {
      // made from the same server version → restore; the match changed since → ask first.
      // updated_at (API) decides when both sides have it, else the snapshot comparison does
      const srvUpd = initial?.updated_at ?? null;
      const same = d.upd != null && srvUpd != null ? d.upd === srvUpd : (!d.base || d.base === baseRef.current);
      if (same) { applySnap(d.data); setRestored(d.savedAt || Date.now()); }
      else setStale(d);
    }
    markFormOpen(seasonYear, initial?.id);
    return () => markFormOpen(null);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const snapJson = JSON.stringify(snap);
  React.useEffect(() => {
    const t = setTimeout(() => {
      if (snapJson === baseRef.current) dropDraft(draftKey);
      else if (!stale) writeDraft(draftKey, JSON.parse(snapJson), baseRef.current, initial?.updated_at ?? null);
    }, 250);
    return () => clearTimeout(t);
  }, [snapJson, draftKey, stale]);
  function discardDraft() { dropDraft(draftKey); applySnap(JSON.parse(baseRef.current)); setRestored(null); }

  const rosterA = useGroupRosterQuery(groupId, seasonYear, Boolean(groupId), date);
  const rosterB = useGroupRosterQuery(opponentGroupId, seasonYear, type === 'int' && Boolean(opponentGroupId), date);
  // the group's roster + anyone this saved match already has for that group (a student who has
  // since left the group still belongs to the old match, so it stays editable)
  const withSaved = (list, gid) => {
    if (!initial || !gid) return list;
    const have = new Set(list.map((r) => r.student_id));
    const extra = [];
    initial.participations.forEach((p) => { if (p.group_id === gid && !have.has(p.student_id)) { have.add(p.student_id); extra.push({ student_id: p.student_id, student_name: p.student_name }); } });
    return extra.length ? [...list, ...extra] : list;
  };
  const rosterAList = React.useMemo(() => withSaved(rosterA.data || [], groupId), [rosterA.data, groupId, initial]); // eslint-disable-line react-hooks/exhaustive-deps
  const rosterBList = React.useMemo(() => (type === 'int' ? withSaved(rosterB.data || [], opponentGroupId) : []), [rosterB.data, opponentGroupId, type, initial]); // eslint-disable-line react-hooks/exhaustive-deps
  const allPlayers = [...rosterAList, ...rosterBList];
  // the lineup every rule reads: in a simple match everyone not marked absent is a starter
  const lineup = simple
    ? allPlayers.reduce((o, r) => { o[r.student_id] = sostav[r.student_id] === 'out' ? 'out' : 'start'; return o; }, {})
    : sostav;
  const playerOptions = allPlayers.map((r) => ({ value: String(r.student_id), label: r.student_name }));
  // which side a player belongs to (internal matches have two rosters)
  const sideOf = React.useMemo(() => {
    // a student on both rosters (listed in two groups) keeps the side the saved match gave them, else home —
    // never "both", so they can't bridge the two teams in a substitution or an assist
    const o = {};
    rosterBList.forEach((r) => { o[String(r.student_id)] = 'a'; });
    rosterAList.forEach((r) => { o[String(r.student_id)] = 'h'; });
    if (initial && type === 'int') initial.participations.forEach((p) => {
      const k = String(p.student_id);
      if (o[k] && p.group_id === opponentGroupId && rosterBList.some((r) => String(r.student_id) === k)) o[k] = 'a';
    });
    return o;
  }, [rosterAList, rosterBList, initial, type, opponentGroupId]);
  const nameOf = (id) => (allPlayers.find((r) => String(r.student_id) === String(id)) || {}).student_name || '—';
  /* ---- substitutions: a bench player is on the pitch only after coming on ---- */
  const subInMin = (id) => { const r = subs.find((x) => x.in_student_id && String(x.in_student_id) === String(id)); return r ? r.minute : undefined; };
  const subOutMin = (id) => { const r = subs.find((x) => x.out_student_id && String(x.out_student_id) === String(id)); return r ? r.minute : undefined; };
  const num = (v) => (v === '' || v == null ? null : Number(v));
  // goal scorer / assist: never "O‘ynamadi" (hidden) nor unmarked (shown greyed out — mark the status first);
  // the lineup status is shown next to the name
  const statusTag = (id) => {
    const st = lineup[id];
    if (st === 'sub') { const sm = subInMin(id); return sm === undefined ? ' · ' + tr('Zaxira — kirmagan') : ' · ' + tr('Zaxira, kirdi') + (num(sm) != null ? ` ${sm}’` : ''); }
    return '';
  };
  const unmarkedHint = tr('Avval holatini belgilang');
  const scorerOptions = allPlayers.filter((r) => lineup[r.student_id] !== 'out')
    .map((r) => (lineup[r.student_id]
      ? { value: String(r.student_id), label: r.student_name + statusTag(r.student_id) }
      : { value: String(r.student_id), label: r.student_name, disabled: true, hint: unmarkedHint }))
    .sort((a, b) => Number(Boolean(a.disabled)) - Number(Boolean(b.disabled)));
  const unmarkedCount = allPlayers.filter((r) => !lineup[r.student_id]).length;
  /** a scorer / assist that can't stand: "O‘ynamadi" or no status at all */
  const invalidPick = (id) => Boolean(id) && (lineup[id] === 'out' || !lineup[id]);
  /** options + the row's current pick even if it's no longer offered (e.g. marked "O‘ynamadi"), so it never shows blank */
  const withCurrent = (opts, id) => (!id || opts.some((o) => o.value === String(id)) ? opts
    : [{ value: String(id), label: nameOf(id) + (lineup[id] === 'out' ? ' · ' + tr('O‘ynamadi') : !lineup[id] ? ' · ' + tr('belgilanmagan') : '') }, ...opts.filter((o) => o.value !== String(id))]);
  // assist: same team as the scorer, not the scorer
  const assistOptionsFor = (scorerId) => scorerOptions.filter((o) => o.value !== String(scorerId) && (!scorerId || sideOf[o.value] === sideOf[String(scorerId)]));

  /* substitution selects: same team as the other side of the row; who can't go off / come on is greyed out */
  const sameSide = (id, other) => !other || sideOf[String(id)] === sideOf[String(other)];
  // internal match: every name carries its team, so the two squads can't be confused
  const teamTag = (id) => (type === 'int' ? ' · ' + (sideOf[String(id)] === 'a' ? awayLabel : groupName) : '');
  /**
   * Who is on the pitch just before substitution row `uid`: the other rows replayed in match order
   * (by minute; a row without a minute sits after the previous row — same order as subProblems and the
   * backend), the row itself left out. Only swaps that are valid at their moment are applied.
   */
  function pitchBefore(uid) {
    let last = -1;
    const keyed = subs.map((x, i) => { const m = num(x.minute); if (m != null) last = m; return { x, i, k: m != null ? m : last }; });
    keyed.sort((a, b) => a.k - b.k || a.i - b.i);
    const on = new Set(allPlayers.filter((r) => lineup[r.student_id] === 'start').map((r) => String(r.student_id)));
    const offAt = {}, onAt = {};
    for (const { x } of keyed) {
      if (x.uid === uid) break;
      const o = String(x.out_student_id || ''), inn = String(x.in_student_id || '');
      if (!o || !inn || o === inn || !on.has(o) || on.has(inn) || offAt[inn] !== undefined || lineup[inn] !== 'sub') continue;
      on.delete(o); offAt[o] = x.minute; on.add(inn); onAt[inn] = x.minute;
    }
    // anyone brought on in ANY other row (earlier or later) can't come on again here
    const cameOnElsewhere = {};
    subs.forEach((x) => { if (x.uid !== uid && x.in_student_id) cameOnElsewhere[String(x.in_student_id)] = x.minute; });
    return { on, offAt, onAt, cameOnElsewhere };
  }
  const at = (m) => (num(m) != null ? ` ${m}’` : '');
  /** "Chiqdi": only players on the pitch at this row's moment */
  const subOutOptions = (row) => {
    const P = pitchBefore(row.uid);
    return allPlayers.filter((r) => String(r.student_id) !== String(row.in_student_id) && sameSide(r.student_id, row.in_student_id)).map((r) => {
      const id = String(r.student_id), st = lineup[r.student_id];
      let hint = null;
      if (!P.on.has(id)) {
        hint = P.offAt[id] !== undefined ? (num(P.offAt[id]) != null ? tr('{m}’ da chiqqan', { m: P.offAt[id] }) : tr('allaqachon chiqqan'))
          : st === 'out' ? tr('O‘ynamadi') : !st ? unmarkedHint
          : st === 'sub' ? tr('Hali maydonga kirmagan') : tr('Maydonda emas');
      }
      const tag = st === 'sub' && P.onAt[id] !== undefined ? ' · ' + tr('kirgan') + at(P.onAt[id]) : '';
      return { value: id, label: r.student_name + tag + teamTag(r.student_id), ...(hint ? { disabled: true, hint } : {}) };
    }).sort((a, b) => Number(Boolean(a.disabled)) - Number(Boolean(b.disabled)));
  };
  /** "Kirdi": only bench players not on the pitch and not brought on in another row */
  const subInOptions = (row) => {
    const P = pitchBefore(row.uid);
    return allPlayers.filter((r) => String(r.student_id) !== String(row.out_student_id) && sameSide(r.student_id, row.out_student_id)).map((r) => {
      const id = String(r.student_id), st = lineup[r.student_id];
      const hint = P.cameOnElsewhere[id] !== undefined ? (num(P.cameOnElsewhere[id]) != null ? tr('allaqachon {m}’ da kirgan', { m: P.cameOnElsewhere[id] }) : tr('allaqachon kirgan'))
        : P.offAt[id] !== undefined ? (num(P.offAt[id]) != null ? tr('{m}’ da chiqqan', { m: P.offAt[id] }) : tr('allaqachon chiqqan'))
        : P.on.has(id) || st === 'start' ? tr('Asosiy — maydonda')
        : st === 'out' ? tr('O‘ynamadi') : !st ? tr('Avval Zaxira deb belgilang') : null;
      return { value: id, label: r.student_name + teamTag(r.student_id), ...(hint ? { disabled: true, hint } : {}) };
    }).sort((a, b) => Number(Boolean(a.disabled)) - Number(Boolean(b.disabled)));
  };

  /** a bench player picked as scorer / assist must have come on: ask, and add the substitution row */
  async function benchCheck(id, minute) {
    if (!id || lineup[id] !== 'sub' || subInMin(id) !== undefined) return true;
    const ok = await confirmDialog(tr('{name} zaxirada. U o‘yinga almashtirib kirganmi? “Ha” bosilsa, “Almashtirishlar”ga yozuv qo‘shiladi — kim chiqqanini va daqiqani tanlang.', { name: nameOf(id) }), { tone: 'info', title: tr('Zaxiradagi o‘yinchi'), confirmText: tr('Ha, kirdi'), cancelText: tr('Yo‘q') });
    if (!ok) return false;
    setSubs((p) => [...p, { uid: rowId(), out_student_id: '', in_student_id: String(id), minute: minute ?? '' }]);
    return true;
  }
  // rows are addressed by uid: the confirm dialog is async and rows may move meanwhile
  async function setScorer(uid, v) {
    if (!(await benchCheck(v, goals.find((x) => x.uid === uid)?.minute))) return;
    setGoals((p) => p.map((x) => {
      if (x.uid !== uid) return x;
      const keepAssist = x.kind === GOAL && x.assist_student_id && x.assist_student_id !== v && sideOf[x.assist_student_id] === sideOf[v];
      return { ...x, student_id: v, assist_student_id: keepAssist ? x.assist_student_id : '' };
    }));
  }
  async function setAssist(uid, v) {
    if (!(await benchCheck(v, goals.find((x) => x.uid === uid)?.minute))) return;
    setGoals((p) => p.map((x) => (x.uid === uid ? { ...x, assist_student_id: v } : x)));
  }
  function setGoalKind(i, k) {
    setGoals((p) => p.map((x, j) => (j !== i ? x : { ...x, kind: k, assist_student_id: '', student_id: k === OPP_OWN_GOAL ? '' : x.student_id })));
  }
  /** side a goal row counts for: own goal → the other side; opponent own goal → us */
  const creditSide = (g) => {
    const k = g.kind || GOAL;
    if (k === OPP_OWN_GOAL) return 'h';
    const sd = sideOf[String(g.student_id)];
    if (!g.student_id || !sd) return null;
    return k === OWN_GOAL ? (sd === 'h' ? 'a' : 'h') : sd;
  };
  // goals entered per side vs the scoreline (a side may have more goals than rows — untracked scorers — never fewer)
  const goalCount = goals.reduce((a, g) => { const sd = creditSide(g); if (sd) a[sd]++; return a; }, { h: 0, a: 0 });
  const scoreShort = { h: goalCount.h > (Number(homeScore) || 0), a: goalCount.a > (Number(awayScore) || 0) };

  const groupOptions = groups.map((g) => ({ value: String(g.id), label: g.name }));
  // Opponent of an internal match can be ANY academy group, not only the coach's own.
  const oppSource = (oppGroups && oppGroups.length) ? oppGroups : groups;
  const oppOptions = oppSource.filter((g) => g.id !== groupId).map((g) => ({ value: String(g.id), label: g.name }));

  // a minute past the set length is allowed (stoppage time) but flagged
  const durN = validDuration(duration) ? Number(duration) : null;
  const legacy = initial ? !apiHasDuration(initial) : legacyDuration;
  const maxMin = durN ?? MAX_MINUTE;
  const over = (v) => v !== '' && v != null && Number(v) > maxMin;
  const clampMin = (v) => (v === '' || v == null ? null : Math.min(MAX_MINUTE, Number(v)));

  function setPStatus(sid, stt) {
    // simple: "Kelmadi" toggles, "Asosiy" just clears it (no mark = plays)
    if (simple) { setSostav((prev) => ({ ...prev, [sid]: stt === 'out' && prev[sid] !== 'out' ? 'out' : undefined })); return; }
    setSostav((prev) => ({ ...prev, [sid]: prev[sid] === stt ? undefined : stt }));
  }

  /** full ⇄ simple. To simple: substitutions go (asked first), bench players become starters. To full: everyone who played is an explicit starter. */
  async function changeMode(next) {
    if (next === mode) return;
    if (next === 'simple') {
      const real = subs.filter((x) => x.out_student_id || x.in_student_id || x.minute !== '');
      if (real.length) {
        const ok = await confirmDialog(tr('Oddiy o‘yinda almashtirishlar bo‘lmaydi. {n} ta almashtirish o‘chiriladi, zaxiradagilar asosiy tarkibga o‘tadi. Davom etasizmi?', { n: real.length }),
          { tone: 'info', title: tr('Oddiy o‘yinga o‘tish'), confirmText: tr('Ha, o‘tish'), cancelText: tr('Yo‘q') });
        if (!ok) return;
      }
      setSubs([]);
      setSostav((prev) => Object.fromEntries(Object.entries(prev).filter(([, v]) => v === 'out')));
    } else {
      setSostav((prev) => { const o = { ...prev }; allPlayers.forEach((r) => { if (o[r.student_id] !== 'out') o[r.student_id] = 'start'; }); return o; });
    }
    setMode(next);
  }

  /**
   * Substitutions replayed in match order (by minute; a row without a minute keeps its place after
   * the previous one). Starters begin on the pitch; "out" must be on it, "in" must be a bench
   * ("Zaxira") player not yet on it; both from the same team. A player who went off can't come
   * back (same as the live desk — rolling subs are an open question). Returns problems with row uids.
   */
  function subProblems() {
    const out = [];
    const rows = subs.map((x, i) => ({ ...x, n: i + 1 }));
    let last = -1;
    const keyed = rows.map((x) => { const m = num(x.minute); if (m != null) last = m; return { x, k: m != null ? m : last }; });
    keyed.sort((a, b) => a.k - b.k || a.x.n - b.x.n);
    const onPitch = new Set(allPlayers.filter((r) => lineup[r.student_id] === 'start').map((r) => String(r.student_id)));
    const wentOff = {}, cameOn = new Set();
    keyed.forEach(({ x }) => {
      const n = x.n, o = String(x.out_student_id || ''), inn = String(x.in_student_id || '');
      const add = (msg, player) => out.push({ msg, at: x.uid, kind: 'sub', player });
      if (!o && !inn) { if (x.minute !== '') add(tr('{n}-almashtirish: o‘yinchilar tanlanmagan', { n })); return; }
      if (!o) { add(tr('{n}-almashtirish: kim maydondan chiqqanini tanlang', { n })); return; }
      if (!inn) { add(tr('{n}-almashtirish: kim maydonga kirganini tanlang', { n })); return; }
      if (o === inn) { add(tr('{n}-almashtirish: chiqqan va kirgan bir o‘yinchi', { n })); return; }
      if (!sideOf[o] || !sideOf[inn]) { add(tr('{n}-almashtirish: o‘yinchi bu o‘yin guruhlarida yo‘q', { n })); return; }
      if (sideOf[o] !== sideOf[inn]) { add(tr('{n}-almashtirish: chiqqan va kirgan bir jamoadan bo‘lishi kerak', { n })); return; }
      const so = lineup[o], si = lineup[inn];
      // who goes off
      if (!onPitch.has(o)) {
        if (wentOff[o] !== undefined) add(tr('{n}-almashtirish: {name} allaqachon maydondan chiqqan', { n, name: nameOf(o) }));
        else if (so === 'sub') add(tr('{n}-almashtirish: {name} zaxirada — hali maydonga kirmagan', { n, name: nameOf(o) }), o);
        else if (so === 'out') add(tr('{n}-almashtirish: {name} “O‘ynamadi” deb belgilangan', { n, name: nameOf(o) }), o);
        else add(tr('{n}-almashtirish: {name} holati belgilanmagan', { n, name: nameOf(o) }), o);
        return;
      }
      // who comes on
      if (onPitch.has(inn)) { add(tr('{n}-almashtirish: {name} allaqachon maydonda', { n, name: nameOf(inn) })); return; }
      if (wentOff[inn] !== undefined) { add(tr('{n}-almashtirish: {name} maydondan chiqqan — qayta kira olmaydi', { n, name: nameOf(inn) })); return; }
      if (si === 'out') { add(tr('{n}-almashtirish: {name} “O‘ynamadi” deb belgilangan — Zaxira deb belgilang', { n, name: nameOf(inn) }), inn); return; }
      if (!si) { add(tr('{n}-almashtirish: {name} holati belgilanmagan — Zaxira deb belgilang', { n, name: nameOf(inn) }), inn); return; }
      if (si === 'start') { add(tr('{n}-almashtirish: {name} Asosiy tarkibda — kiruvchi Zaxiradan bo‘lishi kerak', { n, name: nameOf(inn) }), inn); return; }
      onPitch.delete(o); wentOff[o] = num(x.minute);
      onPitch.add(inn); cameOn.add(inn);
    });
    return out;
  }

  /** is player `id` on the pitch at `minute`? (bench players only after their substitution) */
  function pitchProblem(n, id, minute, role) {
    const name = nameOf(id), gm = num(minute);
    if (lineup[id] === 'out') return role === 'assist'
      ? tr('{n}-gol: assist {name} “O‘ynamadi” deb belgilangan', { n, name })
      : tr('{n}-gol: {name} “O‘ynamadi” deb belgilangan', { n, name });
    if (!lineup[id]) return role === 'assist'
      ? tr('{n}-gol: assist {name} holati belgilanmagan — avval Asosiy yoki Zaxira deb belgilang', { n, name })
      : tr('{n}-gol: {name} holati belgilanmagan — avval Asosiy yoki Zaxira deb belgilang', { n, name });
    if (lineup[id] === 'sub') {
      const sm = subInMin(id);
      if (sm === undefined) return tr('{n}-gol: {name} zaxirada va almashtirib kiritilmagan', { n, name });
      if (num(sm) != null && gm != null && num(sm) > gm) return tr('{n}-gol: {name} {sm}’ da kirgan, gol esa {gm}’ da', { n, name, sm, gm });
    }
    const om = subOutMin(id);
    if (om !== undefined && num(om) != null && gm != null && num(om) < gm) return tr('{n}-gol: {name} {sm}’ da almashtirilib chiqqan, gol esa {gm}’ da', { n, name, sm: om, gm });
    return null;
  }

  /**
   * Everything that stops the save, in form order. Each item: { msg, at } where `at` says where
   * to scroll — 'info' (match details), 'score', 'subs' or a goal row uid; score items carry `fix`.
   */
  function saveProblems() {
    const out = [];
    const add = (msg, at, fix) => out.push({ msg, at, fix });
    if (!groupId) add(tr('Guruhni tanlang'), 'info');
    if (type === 'ext' && !opponent.trim()) add(tr('Raqib nomini kiriting'), 'info');
    if (type === 'int' && !opponentGroupId) add(tr('Ikkinchi guruhni tanlang'), 'info');
    if (rosterA.isLoading || (type === 'int' && opponentGroupId && rosterB.isLoading)) add(tr('Tarkib hali yuklanmoqda — biroz kuting'), 'info');
    if (duration !== '' && !validDuration(duration)) add(tr('O‘yin davomiyligi 1 dan {max} gacha daqiqa bo‘lishi kerak', { max: DURATION_MAX }), 'info');
    goals.forEach((g, i) => {
      const n = i + 1, k = g.kind || GOAL, at = g.uid;
      if (k === OPP_OWN_GOAL) {
        if (type === 'int') add(tr('{n}-gol: ichki o‘yinda avtogolni o‘yinchi bilan kiriting (“O‘z darvozasiga”)', { n }), at);
        return;
      }
      if (!g.student_id) {
        if (g.minute !== '' || g.assist_student_id) add(tr('{n}-gol: gol urgan o‘yinchi tanlanmagan', { n }), at);
        return; // an untouched empty row is simply dropped
      }
      if (!sideOf[String(g.student_id)]) { add(tr('{n}-gol: o‘yinchi bu o‘yin guruhlarida yo‘q (guruh yoki o‘yin turi o‘zgargan)', { n }), at); return; }
      const sp = pitchProblem(n, g.student_id, g.minute, 'scorer'); if (sp) { out.push({ msg: sp, at, player: String(g.student_id) }); return; }
      if (k === GOAL && g.assist_student_id) {
        if (String(g.assist_student_id) === String(g.student_id)) add(tr('{n}-gol: assist gol urganning o‘zi bo‘lolmaydi', { n }), at);
        else if (sideOf[String(g.assist_student_id)] !== sideOf[String(g.student_id)]) add(tr('{n}-gol: assist boshqa jamoadan', { n }), at);
        else { const ap = pitchProblem(n, g.assist_student_id, g.minute, 'assist'); if (ap) out.push({ msg: ap, at, player: String(g.assist_student_id) }); }
      }
    });
    subProblems().forEach((p) => out.push(p));
    if (status !== 'scheduled') {
      if (scoreShort.h) add(tr('{team}: hisob {s}, kiritilgan gollar {g}', { team: groupName, s: Number(homeScore) || 0, g: goalCount.h }), 'score', { side: 'h', to: goalCount.h });
      if (scoreShort.a) add(tr('{team}: hisob {s}, kiritilgan gollar {g}', { team: awayLabel, s: Number(awayScore) || 0, g: goalCount.a }), 'score', { side: 'a', to: goalCount.a });
    }
    // a finished match needs a scorer for each of our goals (owner, 2026-12-28). A match that was already finished
    // without some of them stays editable, but no new unnamed goal can be added to it.
    if (status === 'finished' && groupId) {
      const was = initial?.status === 'finished' && Boolean(initial.is_internal) === (type === 'int')
        ? missingScorers(initial, { home: initial.home_score, away: initial.away_score }) : { h: 0, a: 0 };
      const need = (team, n, before) => { if (n > before) out.push({ msg: tr('{team}: {n} ta golning muallifi belgilanmagan — golchini tanlang yoki hisobni to‘g‘rilang', { team, n: n - before }), at: 'goals', scorers: n - before }); };
      need(groupName, (Number(homeScore) || 0) - goalCount.h, was.h);
      if (type === 'int') need(awayLabel, (Number(awayScore) || 0) - goalCount.a, was.a);
    }
    return out;
  }
  const [attempted, setAttempted] = React.useState(false); // after the first failed save, problems stay visible
  const [errModal, setErrModal] = React.useState(null);    // { items, server? } — the "Saqlab bo‘lmadi" dialog
  const scoreFix = (items) => items.filter((p) => p.fix);
  function fixScores(items) {
    scoreFix(items).forEach((p) => (p.fix.side === 'h' ? setHomeScore(p.fix.to) : setAwayScore(p.fix.to)));
  }
  /** scroll the sheet to a problem and flash it */
  function reveal(at) {
    const root = document.querySelector('.nt-formpage');
    const el = !root ? null
      : at === 'score' ? root.querySelector('.nt-fscore')
      : at === 'subs' ? root.querySelector('.nt-evcard.sub')
      : at === 'info' ? root.querySelector('.nt-fsec')
      : at === 'goals' ? root.querySelector('.nt-evcard.goal')
      : root.querySelector(`[data-uid="${at}"]`) || root.querySelector('.nt-evcard.goal');
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'start' }); // scroll-margin keeps it below the top bar
    el.classList.remove('nt-flash'); void el.offsetWidth; el.classList.add('nt-flash');
    setTimeout(() => el.classList.remove('nt-flash'), 2600);
  }
  React.useEffect(() => {
    if (!errModal) return;
    const onKey = (e) => { if (e.key === 'Escape') setErrModal(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [errModal]);

  async function save() {
    const found = saveProblems();
    if (found.length) {
      setAttempted(true); setErrModal({ items: found });
      // rows to fill in are already waiting under the message
      const need = found.reduce((n, p) => n + (p.scorers || 0), 0), blank = goals.filter((g) => !g.student_id && g.kind !== OPP_OWN_GOAL).length;
      if (need > blank) setGoals((p) => [...p, ...Array.from({ length: need - blank }, () => ({ uid: rowId(), kind: GOAL, student_id: '', minute: '', assist_student_id: '' }))]);
      return;
    }
    const payload = {
      season_year: seasonYear,
      match_date: date || null,
      tour_label: tour.trim() || null,
      status,
      // live → current minute. Finished: keep the match's live_minute; only a backend without
      // duration_minutes (key absent in the API) gets the length copied into live_minute.
      live_minute: status === 'live' ? Math.min(MAX_MINUTE, Number(liveMin) || 0) : status === 'scheduled' ? null
        : (legacy ? (durN ?? initial?.live_minute ?? null) : (initial?.live_minute ?? null)),
      duration_minutes: durN,
      home_score: Number(homeScore) || 0,
      away_score: Number(awayScore) || 0,
      opponent: type === 'ext' ? opponent.trim() : null,
      opponent_group_id: type === 'int' ? Number(opponentGroupId) : null,
      // only players of the match's current group(s): statuses left over from a group / opponent / type change are dropped
      // simple: only the absentees — the server makes every other eligible player a starter
      participations: Object.entries(sostav).filter(([sid, s]) => s && (!simple || s === 'out') && sideOf[String(sid)]).map(([sid, s]) => ({ student_id: Number(sid), status: s })),
      goals: goals.filter((g) => g.student_id || g.kind === OPP_OWN_GOAL).map((g) => goalPayload({
        kind: g.kind || GOAL, student_id: g.student_id ? Number(g.student_id) : null, minute: clampMin(g.minute),
        assist_student_id: g.assist_student_id ? Number(g.assist_student_id) : null, group_id: groupId })),
      ...(simpleMode || simple ? { tracking_mode: mode } : {}),
      subs: simple ? [] : subs.filter((s) => s.out_student_id && s.in_student_id).map((s) => ({ out_student_id: Number(s.out_student_id), in_student_id: Number(s.in_student_id), minute: clampMin(s.minute) })),
    };
    setSaving(true);
    try {
      if (editing) await apiUpdatePerformanceMatch(initial.id, payload);
      else await apiCreatePerformanceMatch(groupId, payload);
      dropDraft(draftKey); baseRef.current = snapJson;
      notify.success(editing ? tr('O‘yin yangilandi') : tr('O‘yin qo‘shildi'));
      onDone();
    } catch (e) { setErrModal({ items: [{ msg: e.message || tr('Saqlashda xatolik'), at: null }], server: true }); }
    finally { setSaving(false); }
  }

  const groupName = (groups.find((g) => g.id === groupId) || {}).name || tr('Biz');
  const awayLabel = type === 'int' ? ((oppSource.find((g) => g.id === opponentGroupId) || {}).name || tr('Ikkinchi guruh')) : (opponent || tr('Raqib'));
  const overHint = tr('O‘yin davomiyligi {n}’ — qo‘shilgan vaqtmi?', { n: maxMin });
  // after the first failed save the problem list stays live (bottom-bar chip + count on the save button)
  const problems = attempted ? saveProblems() : [];
  // substitution rows with a problem are red right away (they don't need a save attempt to be wrong)
  const badSubs = new Map(subProblems().map((p) => [p.at, p.msg]));

  /* ---- lineup accordion: one per group; remembered per match; a group with a player-status problem stays open ---- */
  const accKey = `nt-sost-open:${seasonYear}:${initial?.id ?? 'new'}`;
  const [openMap, setOpenMap] = React.useState(() => { try { return JSON.parse(localStorage.getItem(accKey) || '{}') || {}; } catch { return {}; } });
  const rosterOfSide = (sd) => (sd === 'a' ? rosterBList : rosterAList);
  // default: a new match opens; a saved one opens only where someone still has no status (based on the saved lineup, so it doesn't flip while marking)
  const autoOpen = (sd) => !initial || rosterOfSide(sd).some((r) => !initial.participations.some((p) => p.student_id === r.student_id && p.status));
  const statusTrouble = new Set([...saveProblems().filter((p) => p.player).map((p) => sideOf[String(p.player)])].filter(Boolean)); // live, not only after a save attempt
  const isOpen = (sd) => statusTrouble.has(sd) || (openMap[sd] ?? autoOpen(sd));
  function setSideOpen(sd, v) {
    setOpenMap((prev) => { const nx = { ...prev, [sd]: v }; try { localStorage.setItem(accKey, JSON.stringify(nx)); } catch { /* ignore */ } return nx; });
  }
  const sidesShown = type === 'int' && opponentGroupId ? ['h', 'a'] : ['h'];
  const anyOpen = sidesShown.some(isOpen);
  const accProps = (sd) => ({
    open: isOpen(sd), forced: statusTrouble.has(sd), bodyId: 'nt-sost-body-' + sd,
    onToggle: () => { if (!statusTrouble.has(sd)) setSideOpen(sd, !isOpen(sd)); },
  });
  /** open the player's group, then scroll to their card and flash it */
  function revealPlayer(id) {
    const sd = sideOf[String(id)];
    if (sd) setSideOpen(sd, true);
    setTimeout(() => {
      const el = document.querySelector(`.nt-formpage [data-pid="${id}"]`);
      if (!el) return;
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.classList.remove('nt-flash'); void el.offsetWidth; el.classList.add('nt-flash');
      setTimeout(() => el.classList.remove('nt-flash'), 2600);
    }, 380);
  }

  return (
    <div className="nt-formpage">
      <div className="nt-subhead">
        <button className="nt-back" onClick={onCancel}><I.ChevronLeft size={16} /> {tr('Orqaga')}</button>
      </div>

      <header className="nt-fhead">
        <span className="nt-kicker">{editing ? tr('Tahrirlash') : tr('Yangi o‘yin')} · {tr('{y}-mavsum', { y: seasonYear })}</span>
        <h1 className="nt-h1 sm">{editing ? tr('O‘yinni tahrirlash') : tr('Yangi o‘yin qo‘shish')}</h1>
        <p className="nt-muted">{simple ? tr('Hisob, kelmaganlar va gollarni kiriting.') : tr('Hisob, tarkib, gollar va almashtirishlarni kiriting.')}</p>
      </header>

      {stale && (
        <div className="nt-draftbar stale" role="status" data-testid="draft-stale">
          <I.AlertTriangle size={16} /> <span>{tr('Saqlanmagan qoralama bor ({t}), lekin o‘yin keyin o‘zgargan.', { t: fmtStamp(stale.savedAt) })}</span>
          <span className="sp" />
          <button type="button" onClick={() => { applySnap(stale.data); setRestored(stale.savedAt); setStale(null); }}>{tr('Qoralamani tiklash')}</button>
          <button type="button" onClick={() => { dropDraft(draftKey); setStale(null); }}>{tr('O‘chirish')}</button>
        </div>
      )}
      {restored && (
        <div className="nt-draftbar" role="status" data-testid="draft-banner">
          <I.Note size={16} /> <span>{tr('Saqlanmagan qoralama tiklandi')}{' · '}{fmtStamp(restored)}</span>
          <span className="sp" />
          <button type="button" onClick={discardDraft}>{tr('Bekor qilish')}</button>
          <button type="button" className="x" onClick={() => setRestored(null)} aria-label={tr('Yopish')}><I.X size={14} /></button>
        </div>
      )}

      <section className="nt-card nt-fscore">
        <div className="tm"><Crest name={groupName} ours size="lg" /><b title={groupName}>{groupName}</b></div>
        <div className="sc">
          <Stepper value={homeScore} onChange={setHomeScore} label={groupName} />
          <span className="colon" aria-hidden="true" />
          <Stepper value={awayScore} onChange={setAwayScore} label={awayLabel} />
        </div>
        <div className="tm r"><Crest name={awayLabel} ours={type === 'int'} size="lg" /><b title={awayLabel}>{awayLabel}</b></div>
      </section>

      <section className="nt-card nt-fsec">
        <CardHead icon={I.Clipboard} tone="blue" k="1" title={tr('O‘yin ma’lumotlari')} />
        <div className="nt-fgrid two">
          <div className="nt-field">
            <label>{tr('O‘yin turi')}</label>
            <Choice value={type} onChange={setType} ariaLabel={tr('O‘yin turi')} options={[
              { value: 'ext', label: tr('Tashqi raqib'), icon: <I.Flag size={16} /> },
              { value: 'int', label: tr('Ichki (guruhlararo)'), icon: <I.Users size={16} /> },
            ]} />
          </div>
          <div className="nt-field">
            <label>{tr('Holat')}</label>
            <Choice value={status} onChange={setStatus} ariaLabel={tr('Holat')} options={[
              { value: 'scheduled', label: tr('Rejada'), icon: <I.Clock size={16} /> },
              { value: 'live', label: tr('Jonli'), icon: <LiveDot />, tone: 'live' },
              { value: 'finished', label: tr('Tugadi'), icon: <I.Flag size={16} />, tone: 'fin' },
            ]} />
          </div>
        </div>
        {(simpleMode || simple) && (
          <div className="nt-fgrid two">
            <div className="nt-field">
              <label>{tr('Kiritish usuli')}</label>
              <Choice value={mode} onChange={changeMode} ariaLabel={tr('Kiritish usuli')} options={[
                { value: 'full', label: tr('To‘liq'), icon: <SubGlyph size={16} /> },
                { value: 'simple', label: tr('Oddiy (zamenasiz)'), icon: <BallGlyph size={16} /> },
              ]} />
              <p className="nt-field-hint">{simple ? tr('Faqat kelmaganlar va gollar. Almashtirish yo‘q.') : tr('Tarkib, zaxira va almashtirishlar bilan.')}</p>
            </div>
          </div>
        )}
        <div className="nt-fgrid four">
          <div className="nt-field">
            <label>{tr('Guruh (biz)')}</label>
            <SearchableSelect value={String(groupId || '')} onChange={(v) => { setGroupId(Number(v)); if (!editing) { setSostav({}); setGoals([]); setSubs([]); } }} options={groupOptions} placeholder={tr('Guruhni tanlang')} />
          </div>
          <div className="nt-field">
            <label>{type === 'ext' ? tr('Raqib jamoa') : tr('Ikkinchi guruh')}</label>
            {type === 'ext'
              ? <input type="text" className="input" value={opponent} onChange={(e) => setOpponent(e.target.value)} placeholder={tr('Raqib jamoa nomi')} />
              : <SearchableSelect value={String(opponentGroupId || '')} onChange={(v) => setOpponentGroupId(Number(v))} options={oppOptions} placeholder={tr('Tanlang')} />}
          </div>
          <div className="nt-field">
            <label>{tr('Sana')}</label>
            <DateInput value={date} onChange={setDate} />
          </div>
          <div className="nt-field">
            <label>{tr('Tur / bosqich')}</label>
            <input type="text" className="input" value={tour} onChange={(e) => setTour(e.target.value)} placeholder={tr('Tur raqami yoki bosqich')} />
          </div>
        </div>
        {type === 'int' && oppOptions.length === 0 && (
          <p className="nt-field-hint warn nt-int-none" data-testid="int-no-opponent"><I.Info size={13} /> {tr('Ichki o‘yin uchun sizga kamida 2 ta guruh biriktirilgan bo‘lishi kerak. Boshqa guruh bilan o‘yinni “Tashqi raqib” sifatida yozing.')}</p>
        )}
        <div className={'nt-fgrid ' + (status === 'live' ? 'two' : 'one')}>
          <div className="nt-field">
            <label htmlFor="nt-duration">{tr('O‘yin davomiyligi (daqiqa)')}</label>
            <MinutesField value={duration} onChange={setDuration} presets={DURATION_PRESETS} max={DURATION_MAX} optional
              placeholder={DEFAULT_DURATION} label={tr('O‘yin davomiyligi (daqiqa)')} testId="nt-duration" />
            <p className="nt-field-hint">{durN
              ? tr('Xronologiya 0–{n}’ bo‘lib chiziladi.', { n: durN })
              : tr('Bo‘sh qolsa, xronologiya 90 daqiqa deb chiziladi. 1–{max} daqiqa.', { max: DURATION_MAX })}</p>
            {minutesApi && !simple && !durN && <p className="nt-field-hint warn" data-testid="dur-estimate-note"><I.Info size={13} /> {tr('Davomiylik kiritilmasa, o‘yin vaqti 90 daqiqa deb taxminiy hisoblanadi')}</p>}
          </div>
          {status === 'live' && (
            <div className="nt-field">
              <label>{tr('Joriy daqiqa')}</label>
              <MinutesField value={liveMin} onChange={setLiveMin} min={0} />
              <p className="nt-field-hint">{tr('Jonli o‘yinda hozirgi daqiqa.')}</p>
            </div>
          )}
        </div>
      </section>

      <section className="nt-card nt-fsec">
        <CardHead icon={I.Users} tone="green" k="2" title={tr('Tarkib')}>
          <span className="nt-card-note">{simple ? tr('Kelmagan o‘yinchilarni belgilang — qolganlar asosiy tarkibda hisoblanadi') : tr('Har bir o‘yinchi uchun holatni belgilang')}</span>
          {allPlayers.length > 0 && (
            <button type="button" className="nt-acc-all" data-testid="acc-all" onClick={() => sidesShown.forEach((sd) => setSideOpen(sd, !anyOpen))}>
              <I.ChevronDown size={15} style={{ transform: anyOpen ? 'rotate(180deg)' : 'none' }} /> {anyOpen ? tr('Hammasini yig‘ish') : tr('Hammasini yoyish')}
            </button>
          )}
        </CardHead>
        {!groupId ? <div className="nt-sost-pick"><I.Users size={18} /> {tr('Avval “Guruh (biz)”ni tanlang — tarkib shu yerda chiqadi.')}</div>
          : rosterA.isLoading ? <div className="nt-muted">{tr('Yuklanmoqda…')}</div>
          : allPlayers.length === 0 && type !== 'int' ? <div className="nt-muted">{tr('Bu guruhda o‘quvchi topilmadi.')}</div>
          : type === 'int'
            ? <div className="nt-sost-blocks">
                <SostavBlock list={rosterAList} title={groupName} sostav={lineup} setPStatus={setPStatus} simple={simple} {...accProps('h')} />
                {opponentGroupId
                  ? (rosterB.isLoading ? <div className="nt-muted">{tr('Yuklanmoqda…')}</div>
                    : <SostavBlock list={rosterBList} title={awayLabel} sostav={lineup} setPStatus={setPStatus} simple={simple} {...accProps('a')} />)
                  : <div className="nt-sost-pick"><I.Users size={18} /> {tr('Ikkinchi guruhni tanlang — uning tarkibi shu yerda chiqadi.')}</div>}
              </div>
            : <div className="nt-sost-blocks"><SostavBlock list={rosterAList} title={groupName} sostav={lineup} setPStatus={setPStatus} simple={simple} {...accProps('h')} /></div>}
      </section>

      <div className={'nt-fsplit' + (simple ? ' one' : '')}>
        <section className="nt-card nt-fsec nt-evcard goal">
          <header className="nt-card-h">
            <div className="nt-evhead"><span className="nt-evico goal" aria-hidden="true"><BallGlyph size={20} /></span>
              <div className="t"><span className="nt-kicker">3</span><h3>{tr('Gollar')}</h3></div></div>
            <span className="nt-tally nt-tab">{goals.length}</span>
          </header>
          <div className="nt-evrows">
            {goals.length === 0 && <div className="nt-evempty"><BallGlyph size={18} /> {tr('Hali gol kiritilmagan')}</div>}
            {unmarkedCount > 0 && (
              <div className="nt-evnote" data-testid="unmarked-note"><I.Info size={15} />
                {tr('Avval o‘yinchining holatini belgilang — holati belgilanmagan {n} ta o‘yinchi gol/assist ro‘yxatida faolsiz.', { n: unmarkedCount })}</div>
            )}
            {(scoreShort.h || scoreShort.a) && (
              <div className="nt-evwarn" role="alert"><I.AlertTriangle size={15} />
                {tr('Gollar soni hisobdan ko‘p: {team} {s}, gollar {g}', scoreShort.h ? { team: groupName, s: Number(homeScore) || 0, g: goalCount.h } : { team: awayLabel, s: Number(awayScore) || 0, g: goalCount.a })}
                <button type="button" onClick={() => { if (scoreShort.h) setHomeScore(goalCount.h); if (scoreShort.a) setAwayScore(goalCount.a); }}>{tr('Hisobni moslash')}</button>
              </div>
            )}
            {goals.map((g, i) => {
              const k = g.kind || GOAL;
              const badId = invalidPick(g.student_id) ? g.student_id : (k === GOAL && invalidPick(g.assist_student_id) ? g.assist_student_id : null);
              const bad = Boolean(badId);
              const kinds = !ownGoals ? null : type === 'int' ? [GOAL, OWN_GOAL] : [GOAL, OWN_GOAL, OPP_OWN_GOAL];
              return (
              <div className={'nt-evrow goal k-' + k + (kinds ? ' has-kind' : '') + (over(g.minute) ? ' over' : '') + (bad ? ' bad' : '')} key={g.uid || i} data-uid={g.uid}
                title={bad ? (lineup[badId] === 'out' ? tr('{name} “O‘ynamadi” deb belgilangan', { name: nameOf(badId) }) : tr('{name}: holati belgilanmagan', { name: nameOf(badId) })) : undefined}>
                {kinds && (
                  <div className="kind" role="radiogroup" aria-label={tr('Gol turi')}>
                    {kinds.map((kk) => (
                      <button key={kk} type="button" role="radio" aria-checked={k === kk} className={'nt-gk' + (k === kk ? ' on' : '')} onClick={() => setGoalKind(i, kk)}>
                        {kk === GOAL ? tr('Gol') : kk === OWN_GOAL ? (type === 'int' ? tr('Avtogol (o‘z darvozasiga)') : tr('Avtogol (bizniki → raqibga)')) : tr('Avtogol (raqib)')}
                      </button>
                    ))}
                  </div>
                )}
                <span className="ix" aria-hidden="true"><BallGlyph size={15} /><em className="nt-tab">{i + 1}</em></span>
                {k === OPP_OWN_GOAL
                  ? <div className="f wide"><label>{tr('Avtogol (raqib)')}</label><div className="nt-oppown">{tr('Raqib o‘z darvozasiga urdi — gol {team} hisobiga, golchi yozilmaydi.', { team: groupName })}</div></div>
                  : <>
                      <div className="f sc"><label>{k === OWN_GOAL ? tr('Avtogol urgan') : tr('Gol urgan')}</label><SearchableSelect value={String(g.student_id || '')} onChange={(v) => setScorer(g.uid, v)} options={withCurrent(type === 'ext' && k === OWN_GOAL ? scorerOptions.filter((o) => sideOf[o.value] === 'h') : scorerOptions, g.student_id)} placeholder={tr('O‘yinchini tanlang')} /></div>
                      {k === GOAL
                        ? <div className="f as"><label><AssistGlyph size={12} /> {tr('Assist')}</label><SearchableSelect value={String(g.assist_student_id || '')} onChange={(v) => setAssist(g.uid, v)} options={[{ value: '', label: tr('Assist yo‘q') }, ...withCurrent(assistOptionsFor(g.student_id), g.assist_student_id)]} placeholder={tr('Ixtiyoriy')} /></div>
                        : <div className="f as"><label>{tr('Hisobga')}</label><div className="nt-oppown">{g.student_id ? (creditSide(g) === 'h' ? groupName : awayLabel) : '—'}</div></div>}
                    </>}
                <div className="f mi" title={over(g.minute) ? overHint : undefined}><label>{tr('Daqiqa')}</label><MinuteInput max={MAX_MINUTE} value={g.minute} onChange={(v) => setGoals((p) => p.map((x, j) => j === i ? { ...x, minute: v } : x))} /></div>
                <button type="button" className="rm" onClick={() => setGoals((p) => p.filter((_, j) => j !== i))} aria-label={tr('O‘chirish')} title={tr('O‘chirish')}><I.X size={16} /></button>
              </div>
              );
            })}
          </div>
          <button type="button" className="nt-addrow goal" onClick={() => setGoals((p) => [...p, { uid: rowId(), kind: GOAL, student_id: '', minute: '', assist_student_id: '' }])}><I.Plus size={16} /> {tr('Gol qo‘shish')}</button>
        </section>

        {!simple && <section className="nt-card nt-fsec nt-evcard sub">
          <header className="nt-card-h">
            <div className="nt-evhead"><span className="nt-evico sub" aria-hidden="true"><SubGlyph size={20} /></span>
              <div className="t"><span className="nt-kicker">4</span><h3>{tr('Almashtirishlar')}</h3></div></div>
            <span className="nt-tally nt-tab">{subs.length}</span>
          </header>
          <div className="nt-evrows">
            {subs.length === 0 && <div className="nt-evempty"><SubGlyph size={18} /> {tr('Hali almashtirish kiritilmagan')}</div>}
            {subs.map((s, i) => (
              <div className={'nt-evrow sub' + (over(s.minute) ? ' over' : '') + (badSubs.has(s.uid) ? ' bad' : '')} key={s.uid || i} data-uid={s.uid}
                title={badSubs.get(s.uid)}>
                <span className="ix" aria-hidden="true"><SubGlyph size={15} /><em className="nt-tab">{i + 1}</em></span>
                <div className="f out"><label><I.ArrowRight size={12} weight="bold" style={{ transform: 'rotate(90deg)' }} /> {tr('Chiqdi')}</label><SearchableSelect value={String(s.out_student_id || '')} onChange={(v) => setSubs((p) => p.map((x, j) => j === i ? { ...x, out_student_id: v } : x))} options={withCurrent(subOutOptions(s), s.out_student_id)} placeholder={tr('O‘yinchini tanlang')} /></div>
                <div className="f in"><label><I.ArrowRight size={12} weight="bold" style={{ transform: 'rotate(-90deg)' }} /> {tr('Kirdi')}</label><SearchableSelect value={String(s.in_student_id || '')} onChange={(v) => setSubs((p) => p.map((x, j) => j === i ? { ...x, in_student_id: v } : x))} options={withCurrent(subInOptions(s), s.in_student_id)} placeholder={tr('O‘yinchini tanlang')} /></div>
                <div className="f mi" title={over(s.minute) ? overHint : undefined}><label>{tr('Daqiqa')}</label><MinuteInput max={MAX_MINUTE} value={s.minute} onChange={(v) => setSubs((p) => p.map((x, j) => j === i ? { ...x, minute: v } : x))} /></div>
                <button type="button" className="rm" onClick={() => setSubs((p) => p.filter((_, j) => j !== i))} aria-label={tr('O‘chirish')} title={tr('O‘chirish')}><I.X size={16} /></button>
              </div>
            ))}
          </div>
          <button type="button" className="nt-addrow sub" onClick={() => setSubs((p) => [...p, { uid: rowId(), out_student_id: '', in_student_id: '', minute: '' }])}><I.Plus size={16} /> {tr('Almashtirish qo‘shish')}</button>
        </section>}
      </div>

      {/* sits at the very end of the form — never floats over the cards */}
      <div className="nt-fbar">
        <span className="sum"><Crest name={groupName} ours size="xs" /><b className="nt-tab">{Number(homeScore) || 0} : {Number(awayScore) || 0}</b><Crest name={awayLabel} ours={type === 'int'} size="xs" />
          {durN != null && <span className="dur nt-tab"><I.Timer size={14} /> {durN}’</span>}</span>
        <span className="sp" />
        {problems.length > 0 && (
          <button type="button" className="nt-errchip" data-testid="err-chip" onClick={() => setErrModal({ items: problems })}>
            <I.AlertTriangle size={15} weight="fill" /> {tr('{n} ta xato', { n: problems.length })} <u>{tr('ko‘rish')}</u>
          </button>
        )}
        <button className="btn ghost" onClick={() => { dropDraft(draftKey); onCancel(); }} disabled={saving}>{tr('Bekor')}</button>
        <button className="btn primary" onClick={save} disabled={saving}>
          {saving ? tr('Saqlanmoqda…') : (editing ? tr('Saqlash') : tr('Qo‘shish'))}
          {problems.length > 0 && <span className="nt-errcount" aria-label={tr('{n} ta xato', { n: problems.length })}>{problems.length}</span>}
        </button>
      </div>

      {errModal && (
        <div className="modal-overlay nt-errmodal-wrap" onMouseDown={(e) => { if (e.target === e.currentTarget) setErrModal(null); }}>
          <div className="modal sm nt-errmodal" role="alertdialog" aria-modal="true" aria-labelledby="nt-err-title" data-testid="err-modal">
            <div className="nt-errmodal-h">
              <span className="ic"><I.AlertTriangle size={26} weight="duotone" /></span>
              <h3 id="nt-err-title">{tr('Saqlab bo‘lmadi')}</h3>
              <p>{errModal.server ? tr('Server o‘yinni qabul qilmadi:') : tr('Quyidagilarni tuzating:')}</p>
            </div>
            <ul className="nt-errlist">
              {errModal.items.map((p, i) => (
                <li key={i}>
                  <span className="dot" />
                  <span className="t">{p.msg}</span>
                  {p.player && <button type="button" data-testid="err-lineup" onClick={() => { setErrModal(null); revealPlayer(p.player); }}>{tr('Tarkibda')}</button>}
                  {p.at && <button type="button" onClick={() => { setErrModal(null); setTimeout(() => reveal(p.at), 60); }}>{tr('Ko‘rish')}</button>}
                </li>
              ))}
            </ul>
            <div className="nt-errmodal-acts">
              {scoreFix(errModal.items).length > 0 && (
                <button type="button" className="btn" data-testid="err-fix-score" onClick={() => { fixScores(errModal.items); setErrModal(null); setTimeout(() => reveal('score'), 60); }}>
                  {scoreFix(errModal.items).length === 1
                    ? tr('Hisobni {n} ga moslash', { n: scoreFix(errModal.items)[0].fix.to })
                    : tr('Hisobni gollarga moslash')}
                </button>
              )}
              {(() => {
                // goal rows first; a score-only problem shows the goal list (what's counted against the score)
                const isRow = (p) => p.at && p.kind !== 'sub' && !['score', 'info', 'subs'].includes(p.at);
                const row = errModal.items.find(isRow);
                const goalsTarget = row ? row.at : errModal.items.some((p) => p.at === 'score') ? 'goals' : null;
                const target = goalsTarget || (errModal.items.find((p) => p.at) || {}).at;
                if (!target) return <button type="button" className="btn primary" onClick={() => setErrModal(null)}>{tr('Yopish')}</button>;
                return <button type="button" className="btn primary" data-testid="err-show" onClick={() => { setErrModal(null); setTimeout(() => reveal(target), 60); }}>
                  {goalsTarget ? tr('Gollarni ko‘rish') : tr('Ko‘rish')}</button>;
              })()}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

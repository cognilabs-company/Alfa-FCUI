// @ts-nocheck
/* Pure helpers for the "Natijalar" page: dates, crest codes, outcomes, aggregates. */

import { tr, monthWord, monthInDate, monthShortWord, weekdayWord } from './i18n';

export const monthName = (m) => monthWord(m);
export const monthShort = (m) => monthShortWord(m);

/** 'YYYY-MM-DD…' → {y, m, d} without timezone surprises. */
export function parseISO(iso) {
  const s = String(iso || '');
  const mt = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (!mt) return null;
  return { y: Number(mt[1]), m: Number(mt[2]), d: Number(mt[3]) };
}
/** "4 Dekabr 2026" / "4 декабря 2026" */
export function fmtLong(iso) {
  const p = parseISO(iso);
  return p ? `${p.d} ${monthInDate(p.m)} ${p.y}` : '';
}
/** "4 Dekabr" */
export function fmtDay(iso) {
  const p = parseISO(iso);
  return p ? `${p.d} ${monthInDate(p.m)}` : '';
}
/** "4 Dek" — only where space is tight */
export function fmtShort(iso) {
  const p = parseISO(iso);
  return p ? `${p.d} ${monthShortWord(p.m)}` : '';
}
/** "Shanba" — computed in UTC so the calendar day never shifts */
export function weekday(iso) {
  const p = parseISO(iso);
  return p ? weekdayWord(new Date(Date.UTC(p.y, p.m - 1, p.d)).getUTCDay()) : '';
}
export const matchMonth = (m) => (parseISO(m.match_date)?.m ?? null);

export const outcome = (h, a) => (h == null || a == null ? null : h > a ? 'W' : h < a ? 'L' : 'D');
export const outWord = (o) => (o === 'W' ? tr('G‘alaba') : o === 'L' ? tr('Mag‘lubiyat') : o === 'D' ? tr('Durang') : '');
export const outLetter = (o) => (o === 'W' ? tr('G') : o === 'D' ? tr('D') : o === 'L' ? tr('M') : '·');

/**
 * How long the match lasts: `duration_minutes` from the API (1..300, may be null on
 * matches saved before the field existed) — null/missing → 90.
 */
export const DEFAULT_DURATION = 90;
export const DURATION_MIN = 1;
export const DURATION_MAX = 300;
export const validDuration = (v) => { const n = Number(v); return v != null && v !== '' && Number.isInteger(n) && n >= DURATION_MIN && n <= DURATION_MAX; };
/** does the API serve the duration_minutes field at all? (older backends omit the key entirely) */
export const apiHasDuration = (m) => Boolean(m) && Object.prototype.hasOwnProperty.call(m, 'duration_minutes');
/**
 * The stored duration, or null when the match has none.
 * Backward compatible: a backend without the field kept a finished match's length in live_minute
 * (frontend 6cf6a97 wrote it there), so that value is used only when the key is absent.
 */
export function storedDuration(m) {
  if (!m) return null;
  if (apiHasDuration(m)) return validDuration(m.duration_minutes) ? Number(m.duration_minutes) : null;
  return m.status === 'finished' && validDuration(m.live_minute) ? Number(m.live_minute) : null;
}
export function matchDuration(m) {
  return storedDuration(m) ?? DEFAULT_DURATION;
}
/** Timeline axis length: the duration, stretched only if an event/live minute lies past it. */
export function timelineSpan(m) {
  const mins = [...m.goals.map((g) => g.minute), ...m.subs.map((s) => s.minute)].filter((v) => v != null);
  if (m.status === 'live' && m.live_minute != null) mins.push(m.live_minute);
  return Math.max(matchDuration(m), ...mins);
}

/* ---------------- period / group filter (the API has no such params → client side) ---------------- */
export const isoOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** {from, to} ISO bounds for a period; null = no bound */
export function periodBounds(period) {
  const k = period?.kind || 'all';
  const n = new Date();
  const monthOf = (y, m0) => ({ from: isoOf(new Date(y, m0, 1)), to: isoOf(new Date(y, m0 + 1, 0)) });
  if (k === 'this_month') return monthOf(n.getFullYear(), n.getMonth());
  if (k === 'last_month') return monthOf(n.getFullYear(), n.getMonth() - 1);
  if (k === 'month') return monthOf(period.year, period.month - 1);
  if (k === 'range') return { from: period.from || null, to: period.to || null };
  return { from: null, to: null };
}
export function inPeriod(m, period) {
  const { from, to } = periodBounds(period);
  if (!from && !to) return true;
  const d = String(m.match_date || '').slice(0, 10);
  if (!d) return false;
  return (!from || d >= from) && (!to || d <= to);
}
export const inGroup = (m, gid) => !gid || m.home_group_id === gid || m.away_group_id === gid;

// Does this match have any real result data (vs an empty legacy grid column)?
export const hasData = (m) => m.home_score != null || m.away_score != null || m.goals.length > 0 || m.participations.length > 0 || m.status === 'live';

/** one goal for the API: `kind` / `group_id` are sent only for own goals, so a normal goal stays
 *  exactly what an API without own-goal support expects */
export function goalPayload({ kind, student_id, minute, assist_student_id, group_id }) {
  const k = kind || GOAL;
  if (k === OPP_OWN_GOAL) return { kind: k, student_id: null, group_id, minute, assist_student_id: null };
  if (k === OWN_GOAL) return { kind: k, student_id, minute, assist_student_id: null };
  return { student_id, minute, assist_student_id };
}

/** Build an API payload from a match (owner orientation — as returned by the "all" list). */
export function toPayload(m) {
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
    duration_minutes: storedDuration(m),
    participations: m.participations.map((p) => ({ student_id: p.student_id, status: p.status })),
    goals: m.goals.map((g) => goalPayload({ kind: goalKind(g), student_id: g.student_id ?? null, minute: g.minute, assist_student_id: g.assist_student_id ?? null, group_id: g.group_id })),
    subs: m.subs.map((s) => ({ out_student_id: s.out_student_id, in_student_id: s.in_student_id, minute: s.minute })),
  };
}

/* ---------------- names, crests, colours ---------------- */

const APOS = /[ʻʼ‘’'`´]/g;
/** words made only of letters / digits (Uzbek apostrophes are glued into the word) */
function words(name) {
  return String(name || '').replace(APOS, '').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}

/**
 * Short broadcast code for a team crest — letters/digits only.
 *   "U-14 (2012)" → "U14", "U-14 B (2012)" → "U14B", "Paxtakor U-14" → "PAX",
 *   "AGMK U-14" → "AGMK", "Nasaf" → "NAS".
 */
export function crestCode(name) {
  let w = words(name).filter((x) => !/^akad/i.test(x));
  if (w.length > 1) w = w.filter((x) => !/^(19|20)\d{2}$/.test(x)); // drop birth-year tags
  if (!w.length) return '—';
  const [a, b, c] = w;
  // age group: "U" + "14" (+ squad letter)
  if (/^[\p{L}]{1,2}$/u.test(a) && b && /^\d{1,2}$/.test(b)) {
    let code = (a + b).toUpperCase();
    if (c && /^[\p{L}]$/u.test(c)) code += c.toUpperCase();
    return code.slice(0, 4);
  }
  if (/^[\p{Lu}\d]{2,4}$/u.test(a)) return a.toUpperCase(); // acronym (AGMK)
  if (/^\d+$/.test(a)) return a.slice(0, 4);
  return a.slice(0, 3).toUpperCase();
}

/** Person initials: "Mirzayev Ulug'bek" → "MU" (letters only). */
export function initials(name) {
  const w = words(name).filter((x) => /\p{L}/u.test(x));
  if (!w.length) return '—';
  return (w[0][0] + (w[1] ? w[1][0] : (w[0][1] || ''))).toUpperCase();
}

/** first word of a name (surname in "Surname Name") */
export const surname = (name) => String(name || '').trim().split(/\s+/)[0] || '';


/* ---------------- match helpers ---------------- */

/*
 * Goal kinds (backend contract, see CLAUDE.md "Open assumptions"):
 *   'goal'              — a normal goal by student_id, counts for the student's group;
 *   'own_goal'          — student_id put it into their own net → counts for the OTHER side;
 *   'opponent_own_goal' — external opponent's own goal: no student_id, counts for group_id (our side).
 * Missing `kind` = 'goal' (older API). Only 'goal' is ever credited to a player in stats.
 */
export const GOAL = 'goal', OWN_GOAL = 'own_goal', OPP_OWN_GOAL = 'opponent_own_goal';
export const goalKind = (g) => g?.kind || GOAL;
export const isPlayerGoal = (g) => goalKind(g) === GOAL;
/** group the goal counts for; null = the external opponent */
export function creditGroup(m, g) {
  if (goalKind(g) !== OWN_GOAL) return g.group_id;
  if (g.group_id === m.home_group_id) return m.is_internal ? m.away_group_id : null;
  return m.home_group_id;
}
export const goalSide = (m, g) => (creditGroup(m, g) === m.home_group_id ? 'h' : 'a');
/** label shown instead of a scorer for own goals */
export function goalLabel(g) {
  const k = goalKind(g);
  if (k === OPP_OWN_GOAL) return tr('Avtogol (raqib)');
  if (k === OWN_GOAL) return tr('Avtogol: {name}', { name: g.student_name || '—' });
  return g.student_name;
}

export function scorersOf(m, groupId) {
  return m.goals.filter((g) => creditGroup(m, g) === groupId)
    .sort((a, b) => (a.minute ?? 999) - (b.minute ?? 999))
    .map((g) => ({ name: goalLabel(g), minute: g.minute, assist: isPlayerGoal(g) ? g.assist_name : null, own: !isPlayerGoal(g) }));
}

/** cosmetic orientation: when filtered by a group that is the away side, show it first */
export function displaySides(m, gid) {
  const flip = gid && m.is_internal && m.away_group_id === gid;
  if (flip) return { hName: m.away_name, hOurs: true, hScore: m.away_score, hGid: m.away_group_id, aName: m.home_group_name, aOurs: true, aScore: m.home_score, aGid: m.home_group_id };
  return { hName: m.home_group_name, hOurs: true, hScore: m.home_score, hGid: m.home_group_id, aName: m.away_name, aOurs: m.is_internal, aScore: m.away_score, aGid: m.is_internal ? m.away_group_id : null };
}

/** "Karimov 12’ 67’, Aliyev 34’" — scorers grouped, each with the exact goal minutes */
export function scorerPreview(list, max = 2) {
  if (!list.length) return '';
  const by = new Map();
  list.forEach((s) => {
    const k = surname(s.name);
    if (!by.has(k)) by.set(k, []);
    by.get(k).push(s.minute);
  });
  const parts = [...by].map(([nm, mins]) => {
    const timed = mins.filter((v) => v != null).map((v) => v + '’');
    const untimed = mins.length - timed.length;
    return [nm, ...timed, untimed > 0 && !timed.length && mins.length > 1 ? `×${mins.length}` : ''].filter(Boolean).join(' ');
  });
  return parts.slice(0, max).join(', ') + (parts.length > max ? ` +${parts.length - max}` : '');
}

export function sideList(m, groupId) {
  const parts = m.participations.filter((p) => p.group_id === groupId);
  const goalsBy = {}; const assistBy = {};
  m.goals.forEach((g) => {
    if (g.group_id !== groupId || !isPlayerGoal(g)) return;
    goalsBy[g.student_id] = (goalsBy[g.student_id] || 0) + 1;
    if (g.assist_student_id) assistBy[g.assist_student_id] = (assistBy[g.assist_student_id] || 0) + 1;
  });
  const subIn = {}; const subOut = {};
  m.subs.forEach((s) => { if (s.group_id === groupId) { subIn[s.in_student_id] = s.minute; subOut[s.out_student_id] = s.minute; } });
  return {
    start: parts.filter((p) => p.status === 'start'),
    sub: parts.filter((p) => p.status === 'sub'),
    out: parts.filter((p) => p.status === 'out'),
    goalsBy, assistBy, subIn, subOut,
  };
}

export function forGroup(m, gid) {
  const isHome = m.home_group_id === gid;
  return { gf: (isHome ? m.home_score : m.away_score) ?? 0, ga: (isHome ? m.away_score : m.home_score) ?? 0 };
}
export function summarize(list, gid) {
  let w = 0, d = 0, l = 0, gf = 0, ga = 0, cs = 0;
  list.forEach((m) => {
    const r = gid ? forGroup(m, gid) : { gf: m.home_score ?? 0, ga: m.away_score ?? 0 };
    const o = outcome(r.gf, r.ga);
    if (o === 'W') w++; else if (o === 'D') d++; else if (o === 'L') l++;
    gf += r.gf; ga += r.ga; if (r.ga === 0 && (m.home_score != null)) cs++;
  });
  return { n: list.length, w, d, l, gf, ga, cs };
}

/* ---------------- match type: external opponent vs our groups against each other ---------------- */
export const MATCH_TYPES = ['ext', 'int', 'all'];
export const matchTypeOk = (m, type) => (type === 'ext' ? !m.is_internal : type === 'int' ? Boolean(m.is_internal) : true);

/**
 * Season numbers for the header / summaries, honest about internal matches:
 *  - a group selected → that group's record (internal games oriented to it);
 *  - no group, internal only → no W/D/L / win % / clean sheets (each internal match is one
 *    of our wins and one of our losses), only matches and goals (`noRecord`);
 *  - no group, both types → W/D/L / goals / clean sheets from external matches only;
 *    `internalLeftOut` says how many internal games were left out of the record.
 */
export function typedSummary(list, gid, type) {
  if (gid) return { ...summarize(list, gid), noRecord: false, internalLeftOut: 0 };
  const ext = list.filter((m) => !m.is_internal);
  const intl = list.filter((m) => m.is_internal);
  if (type === 'int') {
    const goals = intl.reduce((a, m) => a + (m.home_score ?? 0) + (m.away_score ?? 0), 0);
    return { n: intl.length, w: 0, d: 0, l: 0, gf: goals, ga: 0, cs: 0, goals, noRecord: true, internalLeftOut: 0 };
  }
  return { ...summarize(ext, null), n: list.length, record: ext.length, noRecord: false, internalLeftOut: intl.length };
}

export function aggregatePeople(matches, kind) {
  const map = {};
  matches.forEach((m) => m.goals.forEach((g) => {
    if (!isPlayerGoal(g)) return; // own goals are never a player's goal / assist
    if (kind === 'goal') { const k = g.student_id; if (!map[k]) map[k] = { id: k, name: g.student_name, gid: g.group_id, n: 0 }; map[k].n++; }
    else if (g.assist_student_id) { const k = g.assist_student_id; if (!map[k]) map[k] = { id: k, name: g.assist_name || '—', gid: g.group_id, n: 0 }; map[k].n++; }
  }));
  return Object.values(map).sort((a, b) => b.n - a.n).slice(0, 10);
}

/** merged, minute-sorted event list (goals + subs) for a match */
export function matchEvents(m) {
  const homeId = m.home_group_id;
  const ev = [];
  m.goals.forEach((g, i) => ev.push({ key: 'g' + i, type: 'goal', min: g.minute, side: goalSide(m, g), name: goalLabel(g), assist: isPlayerGoal(g) ? g.assist_name : null, own: !isPlayerGoal(g) }));
  m.subs.forEach((s, i) => ev.push({ key: 's' + i, type: 'sub', min: s.minute, side: s.group_id === homeId ? 'h' : 'a', inn: s.in_name, out: s.out_name }));
  if (!m.is_internal) {
    // the opponent's own scorers aren't recorded; our players' own goals are already listed above
    const ownForOpp = m.goals.filter((g) => creditGroup(m, g) == null).length;
    for (let i = 0; i < Math.max(0, (m.away_score ?? 0) - ownForOpp); i++) ev.push({ key: 'o' + i, type: 'goal', min: null, side: 'a', name: m.away_name, opp: true });
  }
  ev.sort((a, b) => (a.min ?? 999) - (b.min ?? 999));
  return ev;
}

export const reducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// @ts-nocheck
/*
 * Client-side formations for the line-up graphics.
 *
 * The API stores only who started / sat on the bench — no positions. So the
 * shape is presentation: from the number of starters we pick a sensible
 * formation (goalkeeper = first starter, then back line → front line, each
 * line left → right). The coach may switch shape; the choice is kept in
 * localStorage per match + team (no backend change).
 *
 * Coordinates: x 0..1 across the pitch from the team's own left, d 0..1 depth
 * from its own goal line (0) to the opponent's goal line (1).
 */

/** shapes by number of OUTFIELD players (starters − goalkeeper) */
export const FORMATIONS = {
  10: ['4-3-3', '4-4-2', '4-2-3-1', '3-5-2'],
  9: ['4-4-1', '4-3-2', '3-4-2'],
  8: ['3-3-2', '3-4-1', '2-4-2'],
  7: ['3-3-1', '2-3-2', '3-2-2'],
  6: ['2-3-1', '3-2-1', '2-2-2'],
  5: ['2-2-1', '2-1-2', '1-2-2'],
  4: ['2-2', '1-2-1'],
  3: ['2-1', '1-2'],
  2: ['1-1'],
  1: ['1'],
};

/** shapes offered for a given number of starters (incl. goalkeeper) */
export function formationsFor(starters) {
  const out = Math.max(0, starters - 1);
  if (FORMATIONS[out]) return FORMATIONS[out];
  if (out <= 0) return [];
  // more than 10 outfield players (data entry) — split into three lines
  const a = Math.ceil(out * 0.4), b = Math.ceil((out - a) / 2), c = out - a - b;
  return [`${a}-${b}-${c}`];
}

export const lines = (name) => String(name).split('-').map(Number).filter((n) => n > 0);

/* where players stand across a line of k (fraction of the width) */
const ACROSS = {
  1: [0.5],
  2: [0.34, 0.66],
  3: [0.22, 0.5, 0.78],
  4: [0.13, 0.37, 0.63, 0.87],
  5: [0.09, 0.3, 0.5, 0.7, 0.91],
  6: [0.08, 0.25, 0.42, 0.58, 0.75, 0.92],
};
function across(k) {
  if (ACROSS[k]) return ACROSS[k];
  return Array.from({ length: k }, (_, i) => 0.07 + (0.86 * i) / (k - 1));
}

/**
 * Lay a shape out.
 * @param half  true → the team only uses its own half (both teams on one pitch)
 * @returns [{ x, d, line, role }] — index 0 is the goalkeeper
 */
export function shapeSpots(name, half = false) {
  const L = lines(name);
  const gk = half ? 0.04 : 0.05;
  const lo = half ? 0.15 : 0.23, hi = half ? 0.435 : 0.75;
  const spots = [{ x: 0.5, d: gk, line: 0, role: 'gk' }];
  const n = L.length;
  L.forEach((k, li) => {
    const t = n === 1 ? 0.5 : li / (n - 1);
    const base = lo + (hi - lo) * t;
    const xs = across(k);
    const role = li === 0 ? 'def' : li === n - 1 ? 'att' : 'mid';
    xs.forEach((x, i) => {
      const outer = k >= 4 && (i === 0 || i === k - 1);
      let d = base;
      // full-backs / wing-backs push on, wide forwards sit a touch deeper
      if (outer && role === 'def') d += half ? 0.012 : 0.022;
      if (outer && role === 'mid' && k >= 5) d += half ? 0.02 : 0.04;
      if (role === 'att' && k === 3 && i !== 1) d -= half ? 0.015 : 0.03;
      spots.push({ x, d, line: li + 1, role });
    });
  });
  return spots;
}

/** starters (in entry order) → positioned players; extra starters beyond the shape are dropped */
export function placeStarters(starters, name, half = false) {
  const spots = shapeSpots(name, half);
  return starters.slice(0, spots.length).map((p, i) => ({ p, ...spots[i] }));
}

/* pitch: 68 × 105 m, vertical, home attacks upward (own goal at the bottom) */
export const PITCH_W = 68;
export const PITCH_L = 105;
export function toPitch(x, d, side = 'home') {
  if (side === 'away') return { px: (1 - x) * PITCH_W, py: d * PITCH_L };
  return { px: x * PITCH_W, py: (1 - d) * PITCH_L };
}

/* ---------------- saved choice (per match + team) ---------------- */
const KEY = (matchId, gid) => `nt-formation:${matchId}:${gid}`;
export function loadFormation(matchId, gid, options) {
  try {
    const v = localStorage.getItem(KEY(matchId, gid));
    if (v && options.includes(v)) return v;
  } catch { /* storage unavailable */ }
  return options[0] || null;
}
export function saveFormation(matchId, gid, value) {
  try { localStorage.setItem(KEY(matchId, gid), value); } catch { /* ignore */ }
}

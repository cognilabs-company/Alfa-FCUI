// @ts-nocheck
/*
 * Pitch drawings (accurate markings, metres) + the formation line-up graphic.
 *   <PitchLines />          full vertical pitch 68 × 105
 *   <HalfPitchLines />      attacking half, goal at the top
 *   <Lineup />              one or two teams on one pitch, shape switcher, bench
 */
import React from 'react';
import { sideList, surname, initials } from '../lib';
import { Crest, Segmented, BallGlyph, useInView } from '../ui';
import { Stage3D } from './Stage3D';
import { formationsFor, placeStarters, toPitch, loadFormation, saveFormation, PITCH_W, PITCH_L } from './formation';

const W = PITCH_W, L = PITCH_L;
const M = 3; // drawing margin around the touchlines
export const FULL_VB = { x: -M, y: -M, w: W + 2 * M, h: L + 2 * M };
export const HALF_VB = { x: -M, y: -M - 1, w: W + 2 * M, h: L / 2 + 2 * M + 1 };

/* one penalty-box end; flip = bottom end */
function BoxEnd({ flip }) {
  const y = (v) => (flip ? L - v : v);
  const pa = 16.5, ga = 5.5, spot = 11;
  const paX = (W - 40.32) / 2, gaX = (W - 18.32) / 2, gX = (W - 7.32) / 2;
  const dx = Math.sqrt(9.15 * 9.15 - (pa - spot) * (pa - spot));
  const sweep = flip ? 1 : 0;
  return (
    <g>
      <path d={`M${paX} ${y(0)} V${y(pa)} H${W - paX} V${y(0)}`} />
      <path d={`M${gaX} ${y(0)} V${y(ga)} H${W - gaX} V${y(0)}`} />
      <circle cx={W / 2} cy={y(spot)} r="0.32" className="dot" />
      <path d={`M${W / 2 - dx} ${y(pa)} A9.15 9.15 0 0 ${sweep} ${W / 2 + dx} ${y(pa)}`} />
      <path d={flip ? `M${gX} ${L} V${L + 1.8} H${W - gX} V${L}` : `M${gX} 0 V-1.8 H${W - gX} V0`} className="goal" />
    </g>
  );
}

function Stripes({ to }) {
  const n = Math.round(to / 7.5);
  return <g className="nt-stripes">{Array.from({ length: n }, (_, i) => (i % 2 ? <rect key={i} x="0" y={i * 7.5} width={W} height="7.5" /> : null))}</g>;
}

export function PitchLines({ className = '' }) {
  const c = 1;
  return (
    <svg className={'nt-pitch-svg ' + className} viewBox={`${FULL_VB.x} ${FULL_VB.y} ${FULL_VB.w} ${FULL_VB.h}`} preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      <rect x="0" y="0" width={W} height={L} className="turf" />
      <Stripes to={L} />
      <g className="ln">
        <rect x="0" y="0" width={W} height={L} />
        <line x1="0" y1={L / 2} x2={W} y2={L / 2} />
        <circle cx={W / 2} cy={L / 2} r="9.15" />
        <circle cx={W / 2} cy={L / 2} r="0.36" className="dot" />
        <BoxEnd />
        <BoxEnd flip />
        <path d={`M0 ${c} A${c} ${c} 0 0 0 ${c} 0 M${W - c} 0 A${c} ${c} 0 0 0 ${W} ${c} M0 ${L - c} A${c} ${c} 0 0 1 ${c} ${L} M${W - c} ${L} A${c} ${c} 0 0 1 ${W} ${L - c}`} />
      </g>
    </svg>
  );
}

export function HalfPitchLines({ children, className = '' }) {
  const c = 1, h = L / 2;
  return (
    <svg className={'nt-pitch-svg ' + className} viewBox={`${HALF_VB.x} ${HALF_VB.y} ${HALF_VB.w} ${HALF_VB.h}`} preserveAspectRatio="xMidYMid meet">
      <defs><clipPath id="nt-half-clip"><rect x={-M} y={-M - 1} width={W + 2 * M} height={h + M + 1} /></clipPath></defs>
      <rect x="0" y="0" width={W} height={h} className="turf" />
      <Stripes to={h} />
      <g className="ln" clipPath="url(#nt-half-clip)">
        <path d={`M0 ${h} V0 H${W} V${h}`} />
        <line x1="0" y1={h} x2={W} y2={h} />
        <circle cx={W / 2} cy={h} r="9.15" />
        <BoxEnd />
        <path d={`M0 ${c} A${c} ${c} 0 0 0 ${c} 0 M${W - c} 0 A${c} ${c} 0 0 0 ${W} ${c}`} />
      </g>
      {children}
    </svg>
  );
}

/* ---------------- shapes state used by the line-up ---------------- */
export function useShapes(m) {
  const teams = React.useMemo(() => {
    const t = [{ gid: m.home_group_id, side: 'home', name: m.home_group_name }];
    if (m.is_internal && m.away_group_id) t.push({ gid: m.away_group_id, side: 'away', name: m.away_name });
    return t.map((x) => {
      const Ls = sideList(m, x.gid);
      return { ...x, L: Ls, options: formationsFor(Ls.start.length) };
    });
  }, [m]);
  const [shapes, setShapes] = React.useState(() => Object.fromEntries(teams.map((t) => [t.gid, loadFormation(m.id, t.gid, t.options)])));
  // keep a valid shape when the line-up changes (e.g. after a live substitution or edit)
  React.useEffect(() => {
    setShapes((prev) => {
      let changed = false;
      const next = { ...prev };
      teams.forEach((t) => { if (!t.options.includes(next[t.gid])) { next[t.gid] = loadFormation(m.id, t.gid, t.options); changed = true; } });
      return changed ? next : prev;
    });
  }, [teams, m.id]);
  const setShape = React.useCallback((gid, v) => { saveFormation(m.id, gid, v); setShapes((p) => ({ ...p, [gid]: v })); }, [m.id]);
  return { teams, shapes, setShape };
}

/* ---------------- one player disc on the pitch ---------------- */
function PitchPlayer({ pl, side, L: Ls, i }) {
  const p = pl.p;
  const { px, py } = toPitch(pl.x, pl.d, side);
  const x = (px - FULL_VB.x) / FULL_VB.w, y = (py - FULL_VB.y) / FULL_VB.h;
  const g = Ls.goalsBy[p.student_id] || 0, a = Ls.assistBy[p.student_id] || 0;
  const off = Ls.subOut[p.student_id];
  return (
    <div className={'nt-pl ' + side + (pl.role === 'gk' ? ' gk' : '')} style={{ '--x': x, '--y': y, '--i': i }} title={p.student_name}>
      <div className="in">
        <span className="disc">
          {initials(p.student_name)}
          {g > 0 && <span className="mk g" aria-label={`${g} gol`}><BallGlyph size={11} />{g > 1 && <em>{g}</em>}</span>}
          {a > 0 && <span className="mk a" aria-label={`${a} assist`}>A{a > 1 && <em>{a}</em>}</span>}
        </span>
        <span className="nm">{surname(p.student_name)}</span>
        {off !== undefined && <span className="off">↓{off != null ? ` ${off}’` : ''}</span>}
      </div>
    </div>
  );
}

/* ---------------- 3D stage data ---------------- */
function players3d(teams, shapes, internal) {
  const out = [];
  teams.forEach((t) => {
    placeStarters(t.L.start, shapes[t.gid], internal).forEach((pl) => {
      const p = pl.p;
      const { px, py } = toPitch(pl.x, pl.d, t.side);
      const off = t.L.subOut[p.student_id];
      out.push({
        id: t.gid + ':' + p.student_id,
        x: px - W / 2, z: py - L / 2,
        kind: t.side === 'away' ? 'away' : pl.role === 'gk' ? 'gk' : 'home',
        initials: initials(p.student_name),
        label: surname(p.student_name),
        goals: t.L.goalsBy[p.student_id] || 0,
        assists: t.L.assistBy[p.student_id] || 0,
        off: off === undefined ? null : off == null ? '' : off,
      });
    });
  });
  return out;
}

/* ---------------- the line-up section ---------------- */
export function Lineup({ m, shapesState }) {
  const { teams, shapes, setShape } = shapesState;
  const ref = React.useRef(null);
  const inView = useInView(ref, 0.2);
  const internal = teams.length > 1;
  const anyStarters = teams.some((t) => t.L.start.length > 0);
  const p3 = React.useMemo(() => players3d(teams, shapes, internal), [teams, shapes, internal]);

  let k = 0;
  const svgPitch = (
    <div className={'nt-pitch' + (inView ? ' in' : '')}>
      <PitchLines />
      <div className="nt-pl-layer">
        {teams.map((t) => placeStarters(t.L.start, shapes[t.gid], internal).map((pl) => (
          <PitchPlayer key={t.gid + ':' + pl.p.student_id} pl={pl} side={t.side} L={t.L} i={k++} />
        )))}
      </div>
    </div>
  );

  return (
    <section className={'nt-lineup' + (internal ? ' two' : '')} ref={ref}>
      <div className="nt-stage">
        <header className="nt-stage-h">
          <div className="t">
            <span className="nt-kicker">Tarkib · taktik ko‘rinish</span>
            <h3>{internal ? 'Ikki jamoa bir maydonda' : 'Boshlang‘ich tarkib'}</h3>
          </div>
          <div className="nt-shapes">
            {(internal ? [teams[1], teams[0]] : teams).map((t) => (
              <div className={'nt-shape ' + t.side} key={t.gid}>
                <span className={'key ' + t.side} aria-hidden="true" />
                <span className="nm" title={t.name}>{internal ? <Crest name={t.name} ours size="xs" /> : 'Sxema'}</span>
                {t.options.length > 1
                  ? <Segmented value={shapes[t.gid]} onChange={(v) => setShape(t.gid, v)} variant="glass" ariaLabel={`${t.name} sxemasi`}
                      options={t.options.map((o) => ({ value: o, label: o }))} />
                  : <span className="one nt-tab">{shapes[t.gid] || '—'}</span>}
              </div>
            ))}
          </div>
        </header>
        {anyStarters
          ? <Stage3D mode="lineup" topPad={0.86} className="nt-lineup-3d" players={p3} fallback={svgPitch}>
              <span className="nt3-hint" aria-hidden="true">Sudrab aylantiring · ikki marta bosib qaytaring</span>
            </Stage3D>
          : <div className="nt-pitch-empty">Asosiy tarkib kiritilmagan</div>}
        <footer className="nt-stage-f">
          <span><i className="lg g" /> gol</span><span><i className="lg a">A</i> assist</span><span><i className="lg o">↓</i> almashtirildi</span>
          <span className="sp" />
          <span className="note">Sxema tarkib soniga qarab tanlanadi; tanlov shu qurilmada saqlanadi</span>
        </footer>
      </div>

      <div className="nt-lineup-panels">
        {(internal ? [teams[0], teams[1]] : teams).map((t) => (
          <TeamPanel key={t.gid} t={t} side={t.side} />
        ))}
        {!internal && <OpponentPanel m={m} />}
      </div>
    </section>
  );
}

function TeamPanel({ t, side }) {
  const Ls = t.L;
  return (
    <div className={'nt-tp ' + side}>
      <div className="nt-tp-h">
        <span className={'nt-tp-key ' + side} aria-hidden="true" />
        <Crest name={t.name} ours size="sm" />
        <b title={t.name}>{t.name}</b>
        <span className="cnt nt-tab">{Ls.start.length} asosiy · {Ls.sub.length} zaxira</span>
      </div>
      {Ls.sub.length > 0 && (
        <div className="nt-tp-list">
          <div className="k">Zaxira</div>
          <ul>
            {Ls.sub.map((p) => {
              const inMin = Ls.subIn[p.student_id];
              return (
                <li key={p.student_id} className={inMin !== undefined ? 'came' : ''}>
                  <span className="mini">{initials(p.student_name)}</span>
                  <span className="nm" title={p.student_name}>{p.student_name}</span>
                  {inMin !== undefined
                    ? <span className="in">↑ {inMin != null ? `${inMin}’` : ''}</span>
                    : <span className="no">—</span>}
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {Ls.out.length > 0 && (
        <div className="nt-tp-list out">
          <div className="k">O‘ynamadi</div>
          <p>{Ls.out.map((p) => p.student_name).join(', ')}</p>
        </div>
      )}
      {Ls.start.length + Ls.sub.length + Ls.out.length === 0 && <p className="nt-muted">Tarkib kiritilmagan.</p>}
    </div>
  );
}

function OpponentPanel({ m }) {
  const name = m.away_name || 'Raqib';
  return (
    <div className="nt-tp opp">
      <div className="nt-tp-h">
        <span className="nt-tp-key opp" aria-hidden="true" />
        <Crest name={name} size="sm" />
        <b title={name}>{name}</b>
        <span className="cnt">Tashqi raqib</span>
      </div>
      <dl className="nt-opp-nums">
        <div><dt>Urgan goli</dt><dd className="nt-tab">{m.away_score ?? 0}</dd></div>
        <div><dt>O‘tkazgan goli</dt><dd className="nt-tab">{m.home_score ?? 0}</dd></div>
      </dl>
      <p className="nt-muted">Raqib tarkibi akademiya tizimida yuritilmaydi.</p>
    </div>
  );
}


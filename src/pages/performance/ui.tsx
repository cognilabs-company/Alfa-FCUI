// @ts-nocheck
/* Small presentational pieces shared by every "Natijalar" view. */
import React from 'react';
import { Icon } from '@/shared/ui/icons';
import { crestCode, outLetter, outWord, reducedMotion } from './lib';
import { tr } from './i18n';

/* ---------------- crest code: a quiet typographic badge ---------------- */
export function Crest({ name, ours = false, size = 'md', className = '' }) {
  return (
    <span className={'nt-code ' + size + (ours ? ' ours' : ' opp') + (className ? ' ' + className : '')} title={name || ''} aria-hidden="true">
      {crestCode(name)}
    </span>
  );
}

/* ---------------- result letter G / D / M ---------------- */
export function ResultMark({ o, size = 'md' }) {
  if (!o) return <span className={'nt-res none ' + size} aria-hidden="true">–</span>;
  return <span className={'nt-res ' + o.toLowerCase() + ' ' + size} title={outWord(o)} aria-label={outWord(o)}>{outLetter(o)}</span>;
}

/* ---------------- number: shown at once (owner feedback — the count-up read as slow/misleading) ---------------- */
export function Count({ n }) {
  return <span className="count-up">{String(Math.round(Number(n) || 0))}</span>;
}

/* ---------------- card header with a tinted icon tile, so each section reads on its own ---------------- */
export function CardHead({ icon: Ic, tone = 'ink', k, title, children, titleClass = '' }) {
  return (
    <header className="nt-card-h">
      <div className="nt-ch">
        {Ic && <span className={'nt-ch-ic ' + tone} aria-hidden="true"><Ic size={18} weight="duotone" /></span>}
        <div className="t">{k && <span className="nt-kicker">{k}</span>}<h3 className={titleClass}>{title}</h3></div>
      </div>
      {children}
    </header>
  );
}

/* ---------------- run once when the element scrolls into view ---------------- */
export function useInView(ref, threshold = 0.35) {
  const [seen, setSeen] = React.useState(false);
  React.useEffect(() => {
    const el = ref.current;
    if (!el || seen) return;
    if (typeof IntersectionObserver === 'undefined') { setSeen(true); return; }
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { setSeen(true); io.disconnect(); } }, { threshold });
    io.observe(el);
    return () => io.disconnect();
  }, [ref, seen, threshold]);
  return seen;
}

/* ---------------- segmented control / tabs with a sliding indicator ---------------- */
export function Segmented({ value, onChange, options, variant = 'pill', className = '', ariaLabel }) {
  const ref = React.useRef(null);
  const [ind, setInd] = React.useState(null);
  const measure = React.useCallback(() => {
    const host = ref.current; if (!host) return;
    const btn = host.querySelector('[data-on="true"]');
    if (!btn) { setInd(null); return; }
    setInd({ x: btn.offsetLeft, w: btn.offsetWidth });
  }, []);
  React.useLayoutEffect(measure, [value, options.length, measure]);
  React.useEffect(() => {
    const ro = new ResizeObserver(measure);
    if (ref.current) ro.observe(ref.current);
    document.fonts?.ready?.then(measure);
    return () => ro.disconnect();
  }, [measure]);
  return (
    <div className={'nt-seg ' + variant + (className ? ' ' + className : '')} ref={ref} role="tablist" aria-label={ariaLabel}>
      {ind && <span className="nt-seg-ind" style={{ transform: `translateX(${ind.x}px)`, width: ind.w }} aria-hidden="true" />}
      {options.map((o) => {
        const on = String(o.value) === String(value);
        return (
          <button key={o.value} type="button" role="tab" aria-selected={on} data-on={on}
            className={'nt-seg-b' + (on ? ' on' : '')} onClick={() => onChange(o.value)}>
            {o.icon}{o.label != null && <span>{o.label}</span>}
          </button>
        );
      })}
    </div>
  );
}

/* ---------------- choice: separate bordered pill buttons (form toggles) ----------------
   Each option is its own button with a radio mark, so it is obvious they are separate
   choices; the picked one gets a filled mark, a tinted fill and a strong border. */
export function Choice({ value, onChange, options, ariaLabel, className = '' }) {
  const ref = React.useRef(null);
  function onKey(e) {
    const i = options.findIndex((o) => String(o.value) === String(value));
    const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const n = options[(i + d + options.length) % options.length];
    onChange(n.value);
    requestAnimationFrame(() => ref.current?.querySelector(`[data-v="${n.value}"]`)?.focus());
  }
  return (
    <div className={'nt-choice' + (className ? ' ' + className : '')} role="radiogroup" aria-label={ariaLabel} ref={ref} onKeyDown={onKey}>
      {options.map((o) => {
        const on = String(o.value) === String(value);
        return (
          <button key={o.value} type="button" role="radio" aria-checked={on} data-v={o.value} tabIndex={on ? 0 : -1}
            className={'nt-choice-b' + (on ? ' on' : '') + (o.tone ? ' t-' + o.tone : '')} onClick={() => onChange(o.value)}>
            <span className="mk" aria-hidden="true">{on && <Icon.Check size={11} weight="bold" />}</span>
            {o.icon && <span className="ic" aria-hidden="true">{o.icon}</span>}
            <span className="lb">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/* ---------------- thin ring gauge ---------------- */
export function Ring({ pct, size = 96, stroke = 4, tone = 'hot', children }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const [p, setP] = React.useState(reducedMotion() ? pct : 0);
  React.useEffect(() => {
    if (reducedMotion()) { setP(pct); return; }
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setP(pct)));
    return () => cancelAnimationFrame(id);
  }, [pct]);
  return (
    <span className={'nt-ring ' + tone} style={{ width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} className="trk" fill="none" />
        <circle cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} className="val" fill="none"
          strokeDasharray={c} strokeDashoffset={c * (1 - Math.max(0, Math.min(100, p)) / 100)}
          transform={`rotate(-90 ${size / 2} ${size / 2})`} strokeLinecap="round" />
      </svg>
      <span className="nt-ring-c">{children}</span>
    </span>
  );
}

/* ---------------- line glyphs (currentColor, 1.6 stroke) ---------------- */
export function BallGlyph({ size = 14, className = '' }) {
  return (
    <svg className={'nt-g ' + className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9.2" />
      <path d="M12 7.6l3.5 2.5-1.3 4.1H9.8l-1.3-4.1z" fill="currentColor" stroke="none" />
      <path d="M12 7.6V2.9M15.5 10.1l4.4-1.4M14.2 14.2l2.7 3.7M9.8 14.2l-2.7 3.7M8.5 10.1L4.1 8.7" />
    </svg>
  );
}
export function AssistGlyph({ size = 14, className = '' }) {
  return (
    <svg className={'nt-g ' + className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="5.5" cy="17.5" r="2.4" />
      <path d="M7.6 15.6C11 10.5 14.5 8 19.5 6.5" strokeDasharray="2.2 2.6" />
      <path d="M15.6 5.4l4 1.1-1.3 3.9" />
    </svg>
  );
}
export function SubGlyph({ size = 14, className = '' }) {
  return (
    <svg className={'nt-g ' + className} width={size} height={size} viewBox="0 0 24 24" fill="none" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M8 19V5M4.5 8.5L8 5l3.5 3.5" className="s-in" />
      <path d="M16 5v14M12.5 15.5L16 19l3.5-3.5" className="s-out" />
    </svg>
  );
}

export function LiveDot() { return <span className="nt-livedot" aria-hidden="true"><i /></span>; }

/** "Rejada / Tugadi / Jonli 63’" status label */
export function StatusChip({ m, compact = false }) {
  if (m.status === 'live') {
    return <span className="nt-chip live"><LiveDot />{tr('Jonli')}{m.live_minute != null ? <b className="nt-tab">{m.live_minute}’</b> : null}</span>;
  }
  if (m.status === 'scheduled') return <span className="nt-chip sched">{tr('Rejada')}</span>;
  return compact ? null : <span className="nt-chip fin">{tr('Tugadi')}</span>;
}

/** section header used across views */
export function SectionHead({ k, title, children }) {
  return (
    <header className="nt-sh">
      <div className="t">{k && <span className="nt-kicker">{k}</span>}<h2>{title}</h2></div>
      {children && <div className="r">{children}</div>}
    </header>
  );
}

/** a name that may wrap between words but never inside one ("AGMK U-14" never becomes "AGMK U- / 14") */
export function Nb({ text }) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  return <>{words.map((w, i) => <React.Fragment key={i}>{i > 0 && ' '}<span className="nt-nb">{w}</span></React.Fragment>)}</>;
}

export const digits = (v, max = 3) => String(v ?? '').replace(/\D/g, '').slice(0, max);

/** minute input, never above `max` (the match length) */
export function MinuteInput({ value, onChange, max }) {
  return (
    <div className="nt-minin">
      <input className="input" inputMode="numeric" placeholder={tr('daq')} value={value} aria-label={tr('Daqiqa')}
        onChange={(e) => { const v = digits(e.target.value); onChange(v !== '' && Number(v) > max ? String(max) : v); }} />
      <span>’</span>
    </div>
  );
}

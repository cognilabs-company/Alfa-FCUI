// @ts-nocheck
/*
 * React host for the 3D tactical pitch (scene3d.ts).
 *  - three.js is imported only when the stage first nears the viewport
 *    (own chunk — the list page never downloads it);
 *  - no WebGL / import failure → the SVG fallback passed in is rendered;
 *  - pauses when off-screen, re-reads colours when the theme changes,
 *    disposes the renderer on unmount; reduced motion → final state.
 */
import React from 'react';
import { reducedMotion } from '../lib';

let webglOk = null;
function hasWebGL() {
  if (webglOk != null) return webglOk;
  try {
    const c = document.createElement('canvas');
    webglOk = !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch { webglOk = false; }
  return webglOk;
}

export function Stage3D({ topPad, mode = 'lineup', players = [], goals = null, active = -1, animate = true, playKey = 0, className = '', fallback = null, children, onEngine }) {
  const hostRef = React.useRef(null);
  const engineRef = React.useRef(null);
  const [status, setStatus] = React.useState(() => (typeof window !== 'undefined' && hasWebGL() ? 'idle' : 'fail'));
  const latest = React.useRef({ players, goals, active, animate });
  latest.current = { players, goals, active, animate };

  // create the engine the first time the stage comes near the viewport
  React.useEffect(() => {
    if (status !== 'idle') return;
    const host = hostRef.current;
    if (!host) return;
    let started = false;
    const start = () => {
      if (started) return;
      started = true;
      import('./scene3d').then(({ createStage }) => {
        if (!alive.current || !hostRef.current || engineRef.current) return;
        const eng = createStage(hostRef.current, { mode, topPad, reduced: reducedMotion() });
        engineRef.current = eng;
        const L = latest.current;
        eng.setPlayers(L.players, { morph: false });
        if (L.goals) { eng.setGoals(L.goals); if (L.active >= 0) eng.showGoal(L.active, L.animate); }
        onEngine?.(eng);
        setStatus('ok');
      }).catch(() => { if (alive.current) setStatus('fail'); });
    };
    if (typeof IntersectionObserver === 'undefined') { start(); return undefined; }
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); start(); } }, { rootMargin: '0px 0px -12% 0px', threshold: 0.12 });
    io.observe(host);
    return () => io.disconnect();
  }, [status, mode]);

  // dispose on unmount
  const alive = React.useRef(true);
  React.useEffect(() => { alive.current = true; return () => { alive.current = false; engineRef.current?.dispose(); engineRef.current = null; }; }, []);

  // pause when off-screen
  React.useEffect(() => {
    if (status !== 'ok') return;
    const io = new IntersectionObserver((es) => engineRef.current?.setVisible(es.some((e) => e.isIntersecting)));
    io.observe(hostRef.current);
    return () => io.disconnect();
  }, [status]);

  // theme / accent changes
  React.useEffect(() => {
    if (status !== 'ok') return;
    let t = 0;
    const mo = new MutationObserver(() => { clearTimeout(t); t = window.setTimeout(() => engineRef.current?.refreshTheme(), 60); });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'style', 'class'] });
    return () => { mo.disconnect(); clearTimeout(t); };
  }, [status]);

  React.useEffect(() => { if (status === 'ok') engineRef.current.setPlayers(players); }, [players, status]);
  React.useEffect(() => { if (status === 'ok' && goals) engineRef.current.setGoals(goals); }, [goals, status]);
  React.useEffect(() => { if (status === 'ok' && goals) engineRef.current.showGoal(active, animate); }, [active, playKey, goals, status]); // eslint-disable-line

  if (status === 'fail') return fallback;
  return (
    <div className={'nt3 ' + className + (status === 'ok' ? ' ready' : '')} ref={hostRef}>
      {children}
    </div>
  );
}

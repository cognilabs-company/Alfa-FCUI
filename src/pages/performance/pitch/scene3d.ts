// @ts-nocheck
import * as THREE from 'three';

/*
 * Tactical pitch in 3D — the broadcast-style line-up and goal map.
 *
 * Loaded lazily (dynamic import from Stage3D.tsx) so three.js never lands in
 * the list page bundle. One small scene per stage:
 *
 *  - World in metres: x across (−34…34), z along the pitch (home goal line at
 *    z = +52.5, the goal it attacks at z = −52.5), y up.
 *  - Turf + markings are painted once into a canvas texture (crisp at any
 *    angle with anisotropic filtering); the surround fades to transparent so
 *    the pitch floats on the stage background.
 *  - Players are short discs with initials on the top face; names and goal /
 *    assist marks are HTML labels projected every frame (always crisp text).
 *  - Rendering is on demand: frames run only while something moves (intro,
 *    formation morph, goal line, drag) — an idle stage costs nothing.
 *  - Colours come from CSS custom properties on the host element, so both
 *    themes and the accent colour are honoured (refreshTheme() re-reads them).
 */

const PW = 68, PL = 105, HW = PW / 2, HL = PL / 2;
const MARGIN = 6;
const PX = 14; // texture pixels per metre
const DEG = Math.PI / 180;

const ease = {
  outCubic: (t) => 1 - Math.pow(1 - t, 3),
  inOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  outQuart: (t) => 1 - Math.pow(1 - t, 4),
};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const BALL_SVG = '<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9.2"/><path d="M12 7.6l3.5 2.5-1.3 4.1H9.8l-1.3-4.1z" fill="currentColor" stroke="none"/></svg>';

function cssVar(el, name, fallback) {
  const v = getComputedStyle(el).getPropertyValue(name).trim();
  return v || fallback;
}
/** resolve any CSS colour (incl. color-mix / var) to a canvas-usable rgb string */
function resolveColor(el, name, fallback) {
  const probe = document.createElement('span');
  probe.style.color = `var(${name}, ${fallback})`;
  probe.style.display = 'none';
  el.appendChild(probe);
  const c = getComputedStyle(probe).color || fallback;
  probe.remove();
  return c;
}

function readTheme(host) {
  return {
    turfA: resolveColor(host, '--nt3-turf-a', '#14301f'),
    turfB: resolveColor(host, '--nt3-turf-b', '#173823'),
    line: resolveColor(host, '--nt3-line', 'rgba(255,255,255,.72)'),
    home: resolveColor(host, '--nt3-home', '#C8F03C'),
    homeInk: resolveColor(host, '--nt3-home-ink', '#0E1311'),
    away: resolveColor(host, '--nt3-away', '#F4F6F2'),
    awayInk: resolveColor(host, '--nt3-away-ink', '#0E1311'),
    gk: resolveColor(host, '--nt3-gk', '#0E1311'),
    gkInk: resolveColor(host, '--nt3-gk-ink', '#C8F03C'),
    trail: resolveColor(host, '--nt3-trail', '#FFFFFF'),
    shot: resolveColor(host, '--nt3-shot', '#C8F03C'),
    shotAway: resolveColor(host, '--nt3-shot-away', '#FFFFFF'),
    post: resolveColor(host, '--nt3-post', '#F4F6F2'),
  };
}

/* ---------------- pitch texture ---------------- */
function pitchTexture(th, renderer) {
  const W = (PW + MARGIN * 2) * PX, H = (PL + MARGIN * 2) * PX;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  const o = MARGIN * PX;
  // mowing stripes run across the pitch (bands along its length)
  const band = 5.25 * PX;
  for (let y = 0, i = 0; y < H; y += band, i++) {
    g.fillStyle = i % 2 ? th.turfA : th.turfB;
    g.fillRect(0, y, W, band + 1);
  }
  // fine grain so the turf never looks flat
  const img = g.getImageData(0, 0, W, H);
  const d = img.data;
  let s = 1234567;
  for (let i = 0; i < d.length; i += 4) {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    const n = ((s >> 16) % 13) - 6;
    d[i] += n; d[i + 1] += n; d[i + 2] += n;
  }
  g.putImageData(img, 0, 0);

  // markings
  g.strokeStyle = th.line; g.fillStyle = th.line;
  g.lineWidth = 0.16 * PX; g.lineJoin = 'round';
  const X = (m) => o + m * PX, Y = (m) => o + m * PX;
  g.strokeRect(X(0), Y(0), PW * PX, PL * PX);
  g.beginPath(); g.moveTo(X(0), Y(HL)); g.lineTo(X(PW), Y(HL)); g.stroke();
  g.beginPath(); g.arc(X(HW), Y(HL), 9.15 * PX, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.arc(X(HW), Y(HL), 0.3 * PX, 0, Math.PI * 2); g.fill();
  [0, 1].forEach((end) => {
    const y = (v) => Y(end ? PL - v : v);
    const pa = 16.5, ga = 5.5, spot = 11;
    const paW = 40.32, gaW = 18.32;
    g.strokeRect(X((PW - paW) / 2), end ? y(pa) : y(0), paW * PX, pa * PX);
    g.strokeRect(X((PW - gaW) / 2), end ? y(ga) : y(0), gaW * PX, ga * PX);
    g.beginPath(); g.arc(X(HW), y(spot), 0.28 * PX, 0, Math.PI * 2); g.fill();
    const ang = Math.acos((pa - spot) / 9.15);
    g.beginPath();
    if (end) g.arc(X(HW), y(spot), 9.15 * PX, -Math.PI / 2 - ang, -Math.PI / 2 + ang);
    else g.arc(X(HW), y(spot), 9.15 * PX, Math.PI / 2 - ang, Math.PI / 2 + ang);
    g.stroke();
  });
  // corner arcs
  [[0, 0, 0], [PW, 0, Math.PI / 2], [PW, PL, Math.PI], [0, PL, -Math.PI / 2]].forEach(([cx, cy, a]) => {
    g.beginPath(); g.arc(X(cx), Y(cy), 1 * PX, a, a + Math.PI / 2); g.stroke();
  });

  // fade the surround out so the pitch floats on the stage (alpha mask)
  const mk = document.createElement('canvas');
  mk.width = W; mk.height = H;
  const mg = mk.getContext('2d');
  const f = o * 0.9;
  const lin = (x0, y0, x1, y1) => { const gr = mg.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,1)'); return gr; };
  // horizontal fade, then multiply by the vertical fade
  mg.fillStyle = '#000'; mg.fillRect(f, 0, W - 2 * f, H);
  mg.fillStyle = lin(0, 0, f, 0); mg.fillRect(0, 0, f, H);
  mg.fillStyle = lin(W, 0, W - f, 0); mg.fillRect(W - f, 0, f, H);
  mg.globalCompositeOperation = 'destination-in';
  const v = mg.createLinearGradient(0, 0, 0, H);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(f / H, 'rgba(0,0,0,1)'); v.addColorStop(1 - f / H, 'rgba(0,0,0,1)'); v.addColorStop(1, 'rgba(0,0,0,0)');
  mg.fillStyle = v; mg.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'destination-in';
  g.drawImage(mk, 0, 0);
  g.globalCompositeOperation = 'source-over';

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  return tex;
}

function blobTexture() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const g = cv.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 4, 32, 32, 32);
  gr.addColorStop(0, 'rgba(0,0,0,0.55)');
  gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(cv);
}

function faceTexture(text, bg, ink, ring) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const g = cv.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, 128, 128);
  if (ring) { g.strokeStyle = ring; g.lineWidth = 7; g.beginPath(); g.arc(64, 64, 56, 0, Math.PI * 2); g.stroke(); }
  g.fillStyle = ink;
  g.font = '700 46px Manrope, "Segoe UI", system-ui, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 64, 67);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/* ---------------- goal frames ---------------- */
function goalFrame(z, dir, th) {
  const grp = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: th.post, roughness: 0.4, metalness: 0.1 });
  const r = 0.07, w = 7.32, h = 2.44, depth = 1.9;
  const post = new THREE.CylinderGeometry(r, r, h, 10);
  [-w / 2, w / 2].forEach((x) => { const m = new THREE.Mesh(post, mat); m.position.set(x, h / 2, z); grp.add(m); });
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w + r * 2, 10), mat);
  bar.rotation.z = Math.PI / 2; bar.position.set(0, h, z); grp.add(bar);
  // net: a calm grid of thin lines
  const pts = [];
  const zb = z + dir * depth;
  for (let i = 0; i <= 14; i++) {
    const x = -w / 2 + (w * i) / 14;
    pts.push(x, h, z, x, h * 0.55, zb, x, h * 0.55, zb, x, 0, zb);
  }
  for (let j = 0; j <= 5; j++) {
    const t = j / 5;
    const y = h - (h - h * 0.55) * t, zz = z + dir * depth * t;
    pts.push(-w / 2, y, zz, w / 2, y, zz);
    const y2 = h * 0.55 * (1 - t);
    pts.push(-w / 2, y2, zb, w / 2, y2, zb);
  }
  for (let j = 0; j <= 5; j++) {
    const t = j / 5;
    [-w / 2, w / 2].forEach((x) => pts.push(x, h * (1 - t), z, x, h * 0.55 * (1 - t), zb));
  }
  const ng = new THREE.BufferGeometry();
  ng.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const net = new THREE.LineSegments(ng, new THREE.LineBasicMaterial({ color: th.post, transparent: true, opacity: 0.22 }));
  grp.add(net);
  return grp;
}

/* =====================================================================
 * createStage(host, { mode: 'lineup' | 'goals', reduced })
 * ===================================================================== */
export function createStage(host, opts = {}) {
  const reduced = !!opts.reduced;
  const mode = opts.mode || 'lineup';
  let th = readTheme(host);

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x000000, 0);
  const canvas = renderer.domElement;
  canvas.className = 'nt3-canvas';
  host.appendChild(canvas);

  const labelLayer = document.createElement('div');
  labelLayer.className = 'nt3-labels';
  host.appendChild(labelLayer);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, 1, 600);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x223322, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 1.5);
  sun.position.set(-30, 60, 40);
  scene.add(sun);

  // pitch
  const pitchMat = new THREE.MeshBasicMaterial({ map: pitchTexture(th, renderer), transparent: true });
  const pitch = new THREE.Mesh(new THREE.PlaneGeometry(PW + MARGIN * 2, PL + MARGIN * 2), pitchMat);
  pitch.rotation.x = -Math.PI / 2;
  scene.add(pitch);
  let goals = [goalFrame(-HL, -1, th), goalFrame(HL, 1, th)];
  goals.forEach((g) => scene.add(g));

  const blob = blobTexture();
  const discGeo = new THREE.CylinderGeometry(1.75, 1.75, 0.5, 48);
  const ghostGeo = new THREE.CylinderGeometry(0.8, 0.8, 0.16, 32);

  /* ---------------- camera rig ---------------- */
  const view = mode === 'goals'
    ? { target: new THREE.Vector3(0, 0, -33), polar: 52 * DEG, az: 0, fitZ: [-HL - 2.5, -17], fitX: 27 }
    : { target: new THREE.Vector3(0, 0, 1.5), polar: 40 * DEG, az: 0, fitZ: [-HL - 2, HL + 1], fitX: HW + 1 };
  const rig = { polar: view.polar, az: 0, radius: 160, dPolar: 0, dAz: 0 };
  let basePolar = view.polar;
  let fitRadius = 160;

  function placeCamera(polar, az, radius) {
    const t = view.target;
    camera.position.set(
      t.x + radius * Math.sin(polar) * Math.sin(az),
      t.y + radius * Math.cos(polar),
      t.z + radius * Math.sin(polar) * Math.cos(az),
    );
    camera.lookAt(t);
    camera.updateMatrixWorld();
  }
  /** smallest radius that keeps the framed area inside the viewport */
  function fit() {
    const w = host.clientWidth || 1, h = host.clientHeight || 1;
    camera.aspect = w / h;
    // tall stages (phones) look more from above so names never collide
    if (mode !== 'goals') {
      view.az = camera.aspect > 1.3 ? Math.PI / 2 : 0;
      view.fitZ = [-HL - 2, HL + 2];
    }
    basePolar = camera.aspect < 0.9 ? Math.min(view.polar, 26 * DEG) : camera.aspect < 1.25 ? Math.min(view.polar, 38 * DEG) : view.polar;
    camera.updateProjectionMatrix();
    const pts = [];
    [view.fitZ[0], view.fitZ[1]].forEach((z) => [-view.fitX, view.fitX].forEach((x) => pts.push(new THREE.Vector3(x, 0, z))));
    pts.push(new THREE.Vector3(0, 2.6, view.fitZ[0]));
    let lo = 20, hi = 600;
    for (let i = 0; i < 26; i++) {
      const mid = (lo + hi) / 2;
      placeCamera(basePolar, view.az, mid);
      const top = opts.topPad ?? 0.9;
      const ok = pts.every((p) => { const v = p.clone().project(camera); return Math.abs(v.x) < 0.94 && v.y < top && v.y > -0.92; });
      if (ok) hi = mid; else lo = mid;
    }
    fitRadius = hi;
    renderer.setSize(w, h, false);
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
  }

  /* ---------------- players ---------------- */
  const players = new Map(); // id → entry
  function makePlayer(p) {
    const grp = new THREE.Group();
    const kind = p.kind || 'home';
    const bg = kind === 'away' ? th.away : kind === 'gk' ? th.gk : th.home;
    const ink = kind === 'away' ? th.awayInk : kind === 'gk' ? th.gkInk : th.homeInk;
    const side = new THREE.MeshStandardMaterial({ color: bg, roughness: 0.55, metalness: 0.05, transparent: true });
    const top = new THREE.MeshBasicMaterial({ map: faceTexture('', bg, ink, kind === 'gk' ? th.gkInk : 'rgba(255,255,255,0.35)'), transparent: true });
    const disc = new THREE.Mesh(p.ghost ? ghostGeo : discGeo, p.ghost ? [side, side, side] : [side, top, side]);
    disc.position.y = p.ghost ? 0.08 : 0.25;
    grp.add(disc);
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(p.ghost ? 2.6 : 4.6, p.ghost ? 2.6 : 4.6), new THREE.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false }));
    sh.rotation.x = -Math.PI / 2; sh.position.y = 0.02;
    grp.add(sh);
    if (p.ghost) side.opacity = 0.42;
    scene.add(grp);

    let el = null;
    if (!p.ghost) {
      el = document.createElement('div');
      el.className = 'nt3-lb ' + kind;
      labelLayer.appendChild(el);
      fillLabel(el, p);
    }
    return { p, grp, disc, side, top, el, from: null, to: { x: p.x, z: p.z }, t0: 0, delay: 0, born: performance.now(), alpha: 0 };
  }
  function fillLabel(el, p) {
    el.textContent = '';
    const nm = document.createElement('span'); nm.className = 'nm'; nm.textContent = p.label || '';
    el.appendChild(nm);
    if (p.stat) { const s = document.createElement('span'); s.className = 'st'; s.textContent = p.stat; el.appendChild(s); }
    if (p.goals || p.assists || p.off != null || p.inMin != null) {
      const mk = document.createElement('span'); mk.className = 'mk';
      if (p.goals) { const b = document.createElement('b'); b.className = 'g'; b.innerHTML = BALL_SVG; if (p.goals > 1) b.append(String(p.goals)); mk.appendChild(b); }
      if (p.assists) { const b = document.createElement('b'); b.className = 'a'; b.textContent = 'A' + (p.assists > 1 ? p.assists : ''); mk.appendChild(b); }
      if (p.off != null) { const b = document.createElement('b'); b.className = 'off'; b.textContent = '↓ ' + (p.off === '' ? '' : p.off + '’'); mk.appendChild(b); }
      el.appendChild(mk);
    }
  }
  function disposePlayer(e) {
    scene.remove(e.grp);
    e.grp.traverse((o) => { if (o.material) { [].concat(o.material).forEach((m) => { m.map?.dispose?.(); m.dispose(); }); } if (o.geometry && o.geometry !== discGeo && o.geometry !== ghostGeo) o.geometry.dispose(); });
    e.el?.remove();
  }

  let intro = { t0: 0, dur: reduced ? 0 : 1900, done: reduced };
  const MORPH = 950;

  function setPlayers(list, { morph = true } = {}) {
    const now = performance.now();
    const seen = new Set();
    list.forEach((p, i) => {
      seen.add(p.id);
      let e = players.get(p.id);
      if (!e) {
        e = makePlayer(p);
        e.grp.position.set(p.x, 0, p.z);
        e.delay = (reduced ? 0 : 420) + i * (reduced ? 0 : 45);
        e.born = intro.done ? now : intro.t0 || now;
        players.set(p.id, e);
      } else {
        const moved = Math.abs(e.to.x - p.x) > 0.01 || Math.abs(e.to.z - p.z) > 0.01;
        if (moved) {
          e.from = { x: e.grp.position.x, z: e.grp.position.z };
          e.to = { x: p.x, z: p.z };
          e.t0 = now + (morph && !reduced ? i * 28 : 0);
          if (!morph || reduced) { e.grp.position.set(p.x, 0, p.z); e.from = null; }
        }
        const labelChanged = JSON.stringify([e.p.label, e.p.goals, e.p.assists, e.p.off, e.p.stat]) !== JSON.stringify([p.label, p.goals, p.assists, p.off, p.stat]);
        e.p = p;
        if (labelChanged && e.el) fillLabel(e.el, p);
      }
    });
    [...players.keys()].forEach((id) => { if (!seen.has(id)) { disposePlayer(players.get(id)); players.delete(id); } });
    kick();
  }

  /* ---------------- goal lines (goal map mode) ---------------- */
  let goalData = [];
  let goalObjs = [];
  let goalAnim = null; // { i, t0 }
  let activeGoal = -1;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.42, 20, 14), new THREE.MeshBasicMaterial({ color: th.shot }));
  head.visible = false;
  scene.add(head);
  const ripple = new THREE.Mesh(new THREE.RingGeometry(0.6, 0.75, 48), new THREE.MeshBasicMaterial({ color: th.shot, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
  ripple.visible = false;
  scene.add(ripple);
  const capEls = { a: null, s: null };

  function tube(points, radius, color) {
    const curve = new THREE.CatmullRomCurve3(points);
    const segs = 80;
    const geo = new THREE.TubeGeometry(curve, segs, radius, 8, false);
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1, depthWrite: false });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 2;
    return { mesh, curve, total: geo.index.count, segs };
  }
  function setGoals(list) {
    goalObjs.forEach((g) => { [g.pass, g.shot].forEach((t) => { if (t) { scene.remove(t.mesh); t.mesh.geometry.dispose(); t.mesh.material.dispose(); } }); });
    goalData = list;
    goalObjs = list.map((g) => {
      const color = g.away ? th.shotAway : th.shot;
      let pass = null;
      if (g.A) {
        const mid = new THREE.Vector3((g.A.x + g.S.x) / 2 + g.bend, 0.12, (g.A.z + g.S.z) / 2);
        pass = tube([new THREE.Vector3(g.A.x, 0.12, g.A.z), mid, new THREE.Vector3(g.S.x, 0.12, g.S.z)], 0.14, th.trail);
      }
      const apex = new THREE.Vector3((g.S.x + g.G.x) / 2, Math.max(g.G.y, 0.6) + 1.6, (g.S.z + g.G.z) / 2);
      const shot = tube([new THREE.Vector3(g.S.x, 0.3, g.S.z), apex, new THREE.Vector3(g.G.x, g.G.y, g.G.z)], 0.16, color);
      [pass, shot].forEach((t) => { if (t) { t.mesh.geometry.setDrawRange(0, 0); scene.add(t.mesh); } });
      return { pass, shot, color };
    });
    activeGoal = -1;
    kick();
  }
  function caption(key, text, pos, cls) {
    if (!capEls[key]) { capEls[key] = document.createElement('div'); labelLayer.appendChild(capEls[key]); }
    const el = capEls[key];
    el.className = 'nt3-cap ' + cls;
    el.textContent = text;
    el._pos = pos;
    el.style.opacity = text ? '1' : '0';
  }
  /** show goal i (animate: draw the lines; else final state). i = -1 hides all. */
  function showGoal(i, animate = true) {
    activeGoal = i;
    goalAnim = animate && !reduced && i >= 0 ? { i, t0: performance.now() } : null;
    goalObjs.forEach((g, k) => {
      const on = k === i;
      [g.pass, g.shot].forEach((t) => {
        if (!t) return;
        if (k < i || (on && !goalAnim)) t.mesh.geometry.setDrawRange(0, t.total);
        else if (k > i) t.mesh.geometry.setDrawRange(0, 0);
        else t.mesh.geometry.setDrawRange(0, 0);
        t.mesh.material.opacity = on ? 1 : 0.16;
      });
    });
    const g = goalData[i];
    if (g) {
      caption('s', g.scorerLabel, new THREE.Vector3(g.S.x, 0, g.S.z), 's' + (g.away ? ' away' : ''));
      caption('a', g.A ? g.assistLabel : '', g.A ? new THREE.Vector3(g.A.x, 0, g.A.z) : null, 'a');
    } else { caption('s', '', null, 's'); caption('a', '', null, 'a'); }
    // involved players stand out, the rest stay ghosts
    players.forEach((e) => { const inv = g && (e.p.id === g.scorerKey || e.p.id === g.assistKey); e.side.opacity = inv ? 0.95 : 0.32; });
    head.visible = false; ripple.visible = false;
    if (!goalAnim && g) { head.visible = true; head.position.set(g.G.x, g.G.y, g.G.z); head.material.color.set(goalObjs[i].color); }
    kick();
  }
  function stepGoalAnim(now) {
    if (!goalAnim) return false;
    const { i, t0 } = goalAnim;
    const g = goalObjs[i];
    const tPass = g.pass ? 900 : 0, tShot = 760, tEnd = tPass + tShot + 650;
    const t = now - t0;
    if (g.pass) {
      const k = ease.inOutCubic(clamp(t / tPass, 0, 1));
      g.pass.mesh.geometry.setDrawRange(0, Math.floor(g.pass.segs * k) * 48);
      if (t < tPass) { head.visible = true; head.position.copy(g.pass.curve.getPoint(k)); head.material.color.set(th.trail); }
    }
    if (t >= tPass) {
      const k = ease.outCubic(clamp((t - tPass) / tShot, 0, 1));
      g.shot.mesh.geometry.setDrawRange(0, Math.floor(g.shot.segs * k) * 48);
      head.visible = true; head.position.copy(g.shot.curve.getPoint(k)); head.material.color.set(g.color);
    }
    const tr = t - tPass - tShot;
    if (tr > 0) {
      const k = clamp(tr / 650, 0, 1);
      const G = goalData[i].G;
      ripple.visible = true; ripple.position.set(G.x, G.y, G.z + 0.05);
      ripple.scale.setScalar(1 + k * 2.4);
      ripple.material.opacity = 0.7 * (1 - k);
      ripple.material.color.set(g.color);
    }
    if (t >= tEnd) { goalAnim = null; ripple.visible = false; return false; }
    return true;
  }

  /* ---------------- interaction: limited drag-to-orbit ---------------- */
  let drag = null;
  function onDown(e) {
    if (e.button != null && e.button !== 0) return;
    drag = { x: e.clientX, y: e.clientY, az: rig.dAz, polar: rig.dPolar, touch: e.pointerType === 'touch' };
    host.classList.add('dragging');
  }
  function onMove(e) {
    if (!drag) return;
    rig.dAz = clamp(drag.az - (e.clientX - drag.x) * 0.0045, -0.5, 0.5);
    if (!drag.touch) rig.dPolar = clamp(drag.polar - (e.clientY - drag.y) * 0.0035, -basePolar + 6 * DEG, 66 * DEG - basePolar);
    kick();
  }
  function onUp() { drag = null; host.classList.remove('dragging'); }
  function onDbl() { rig.resetT0 = performance.now(); rig.resetFrom = { az: rig.dAz, polar: rig.dPolar }; kick(); }
  canvas.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  canvas.addEventListener('dblclick', onDbl);

  /* ---------------- frame loop (on demand) ---------------- */
  let raf = 0, visible = true, disposed = false;
  const v3 = new THREE.Vector3();
  function project(pos, el, dy = 0) {
    v3.copy(pos).project(camera);
    const w = host.clientWidth, h = host.clientHeight;
    const x = (v3.x * 0.5 + 0.5) * w, y = (-v3.y * 0.5 + 0.5) * h + dy;
    el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, 0)`;
  }
  function frame(now) {
    raf = 0;
    if (disposed) return;
    let busy = false;
    // intro: camera descends from a top-down view into the broadcast angle
    if (!intro.t0) intro.t0 = now;
    let k = intro.dur ? clamp((now - intro.t0) / intro.dur, 0, 1) : 1;
    if (k < 1) busy = true; else intro.done = true;
    const e = ease.outQuart(k);
    if (rig.resetT0) {
      const r = clamp((now - rig.resetT0) / 600, 0, 1), q = ease.inOutCubic(r);
      rig.dAz = rig.resetFrom.az * (1 - q); rig.dPolar = rig.resetFrom.polar * (1 - q);
      if (r >= 1) rig.resetT0 = 0; else busy = true;
    }
    const polar = (4 * DEG) + (basePolar - 4 * DEG) * e + rig.dPolar;
    const az = view.az + (mode === 'goals' ? 0 : -0.35) * (1 - e) + rig.dAz;
    placeCamera(polar, az, fitRadius * (1.22 - 0.22 * e));

    players.forEach((pe) => {
      const born = now - pe.born - pe.delay;
      const a = clamp(born / 520, 0, 1);
      if (a < 1) busy = true;
      const ea = ease.outCubic(a);
      pe.grp.scale.setScalar(0.001 + ea * 0.999);
      let y = (1 - ea) * 2.2;
      if (pe.from) {
        const mt = clamp((now - pe.t0) / MORPH, 0, 1);
        const q = ease.inOutCubic(mt);
        pe.grp.position.x = pe.from.x + (pe.to.x - pe.from.x) * q;
        pe.grp.position.z = pe.from.z + (pe.to.z - pe.from.z) * q;
        y += Math.sin(Math.PI * q) * 0.9;
        if (mt >= 1) pe.from = null; else busy = true;
      }
      pe.grp.position.y = y;
      if (pe.el) {
        project(v3.set(pe.grp.position.x, pe.grp.position.y, pe.grp.position.z), pe.el, 15);
        pe.el.style.opacity = String(ea);
      }
    });
    if (stepGoalAnim(now)) busy = true;
    ['s', 'a'].forEach((key) => { const el = capEls[key]; if (el && el._pos) project(el._pos, el, -46); });

    renderer.render(scene, camera);
    if ((busy || drag) && visible) raf = requestAnimationFrame(frame);
  }
  function kick() { if (!raf && !disposed && visible) raf = requestAnimationFrame(frame); }

  const ro = new ResizeObserver(() => { fit(); kick(); });
  ro.observe(host);
  fit();
  kick();

  return {
    setPlayers,
    setGoals,
    showGoal,
    get goalDuration() { return 2400; },
    setVisible(v) { visible = v; if (v) kick(); },
    refreshTheme() {
      th = readTheme(host);
      pitchMat.map.dispose();
      pitchMat.map = pitchTexture(th, renderer);
      goals.forEach((g) => { scene.remove(g); g.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); });
      goals = [goalFrame(-HL, -1, th), goalFrame(HL, 1, th)];
      goals.forEach((g) => scene.add(g));
      const list = [...players.values()].map((p) => p.p);
      players.forEach((p) => disposePlayer(p)); players.clear();
      intro.done = true;
      setPlayers(list, { morph: false });
      players.forEach((p) => { p.born = -1e9; });
      if (goalData.length) { const a = activeGoal; setGoals(goalData); showGoal(a, false); }
      kick();
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      canvas.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('dblclick', onDbl);
      players.forEach((p) => disposePlayer(p));
      scene.traverse((o) => { o.geometry?.dispose?.(); [].concat(o.material || []).forEach((m) => { m.map?.dispose?.(); m.dispose?.(); }); });
      blob.dispose(); discGeo.dispose(); ghostGeo.dispose();
      renderer.dispose();
      renderer.forceContextLoss?.();
      canvas.remove(); labelLayer.remove();
    },
  };
}

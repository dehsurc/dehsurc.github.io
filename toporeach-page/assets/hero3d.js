// Hero: a 3D intersection built in the page (three.js), so every lane, centerline and link is its own object.
// Stages: 0 OpenLane-V2 (centerlines inside the intersection), 1 centerlines removed, 2 OLR reachability links.
// Hover an incoming lane to see its connections; drag the scene to turn the camera.
(() => {
  const root = document.getElementById('heroScene'), host = root && root.querySelector('.hscene-art');
  if (!root || !host || !window.THREE) return;
  const T = window.THREE;
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

  // ---------- layout (metres, x east, y north) ----------
  const LW = 3.5, NSW = 3 * LW, EWW = 2 * LW, STOP = 1.2, FAR = 70;
  const C = { road: 0x4a5059, block: 0x283040, mark: 0xe8ebef, yellow: 0xf0c030, entry: 0x58a0f8, exit: 0x2ad098,
              pink: 0xf88880, range: 0x7c5cf0, link: 0xf89840, lane: 0xcfd5de };
  // approaches: direction of travel into the intersection, lane offsets from the centre line (innermost first)
  const APP = {
    S: { dir: [0, 1],  n: 3, edge: -(EWW + STOP), lat: i => [LW * (i + .5), 0], left: 'W', right: 'E', straight: 'N' },
    N: { dir: [0, -1], n: 3, edge: EWW + STOP,    lat: i => [-LW * (i + .5), 0], left: 'E', right: 'W', straight: 'S' },
    E: { dir: [-1, 0], n: 2, edge: NSW + STOP,    lat: i => [0, LW * (i + .5)], left: 'S', right: 'N', straight: 'W' },
    W: { dir: [1, 0],  n: 2, edge: -(NSW + STOP), lat: i => [0, -LW * (i + .5)], left: 'N', right: 'S', straight: 'E' },
  };
  // where an incoming lane ends, and where an outgoing lane (leaving towards side s) starts
  const inEnd = (a, i) => { const A = APP[a], l = A.lat(i); return A.dir[1] ? [l[0], A.edge] : [A.edge, l[1]]; };
  const outStart = (s, i) => { // leaving through side s, lane i counted from the centre line
    if (s === 'N') return [LW * (i + .5), EWW + STOP];
    if (s === 'S') return [-LW * (i + .5), -(EWW + STOP)];
    if (s === 'E') return [NSW + STOP, -LW * (i + .5)];
    return [-(NSW + STOP), LW * (i + .5)];
  };
  const outDir = s => ({ N: [0, 1], S: [0, -1], E: [1, 0], W: [-1, 0] })[s];
  const nOut = s => (s === 'N' || s === 'S') ? 3 : 2;
  // lane use: innermost lane turns left or goes straight, outermost turns right or goes straight
  const lanes = [];
  for (const a of Object.keys(APP)) {
    const A = APP[a];
    for (let i = 0; i < A.n; i++) {
      const conn = [];
      if (i < nOut(A.straight)) conn.push([A.straight, i]);
      if (i === 0) conn.push([A.left, 0]);
      if (i === A.n - 1) conn.push([A.right, nOut(A.right) - 1]);
      lanes.push({ id: a + i, a, i, end: inEnd(a, i), dir: A.dir, conn });
    }
  }
  const FEATURED = 'S0';

  // ---------- renderer ----------
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  host.insertBefore(renderer.domElement, host.firstChild);
  const scene = new T.Scene();
  const cam = new T.PerspectiveCamera(30, 1.15, 1, 600);
  scene.add(new T.HemisphereLight(0xffffff, 0x5a6172, 0.75));
  const sun = new T.DirectionalLight(0xffffff, 0.55); sun.position.set(-30, -40, 80); scene.add(sun);
  const V = (x, y, z = 0) => new T.Vector3(x, y, z);
  const mat = (color, o = {}) => new T.MeshBasicMaterial(Object.assign({ color }, o));
  const lit = (color, o = {}) => new T.MeshLambertMaterial(Object.assign({ color }, o));
  const flat = (color, o = {}) => new T.MeshBasicMaterial(Object.assign({ color, transparent: true }, o));
  const world = new T.Group(); world.rotation.x = 0; scene.add(world); // z up
  const dimmable = [];
  const add = (m, dim = true) => { world.add(m); if (dim) dimmable.push(m); return m; };

  // ground: blocks, roads with rounded curbs
  add(new T.Mesh(new T.PlaneGeometry(400, 400), mat(C.block))).position.z = -0.05;
  const roadShape = (() => {
    const s = new T.Shape(), r = 7, X = NSW, Y = EWW, F = FAR;
    s.moveTo(-X, -F); s.lineTo(X, -F); s.lineTo(X, -Y - r); s.quadraticCurveTo(X, -Y, X + r, -Y); s.lineTo(F, -Y); s.lineTo(F, Y);
    s.lineTo(X + r, Y); s.quadraticCurveTo(X, Y, X, Y + r); s.lineTo(X, F); s.lineTo(-X, F); s.lineTo(-X, Y + r); s.quadraticCurveTo(-X, Y, -X - r, Y);
    s.lineTo(-F, Y); s.lineTo(-F, -Y); s.lineTo(-X - r, -Y); s.quadraticCurveTo(-X, -Y, -X, -Y - r); s.lineTo(-X, -F);
    return s;
  })();
  add(new T.Mesh(new T.ShapeGeometry(roadShape, 16), mat(C.road)));

  // painted markings as thin quads
  const quad = (x0, y0, x1, y1, w, color, z = 0.02, m) => {
    const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy);
    const g = new T.PlaneGeometry(L, w); const q = new T.Mesh(g, m || mat(color));
    q.position.set((x0 + x1) / 2, (y0 + y1) / 2, z); q.rotation.z = Math.atan2(dy, dx); return add(q);
  };
  const dashed = (x0, y0, x1, y1, w, color, on = 3, off = 6) => {
    const L = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / L, uy = (y1 - y0) / L;
    for (let s = 0; s < L; s += on + off) { const e = Math.min(L, s + on); quad(x0 + ux * s, y0 + uy * s, x0 + ux * e, y0 + uy * e, w, color); }
  };
  // centre lines (double yellow) and lane dividers outside the intersection
  for (const sg of [-1, 1]) {
    for (const o of [-0.18, 0.18]) {
      quad(o, sg * (EWW + STOP), o, sg * FAR, 0.15, C.yellow);
      quad(sg * (NSW + STOP), o, sg * FAR, o, 0.15, C.yellow);
    }
    for (let k = 1; k < 3; k++) for (const side of [-1, 1]) dashed(side * LW * k, sg * (EWW + STOP + 1), side * LW * k, sg * FAR, 0.18, C.mark);
    dashed(sg * (NSW + STOP + 1), LW, sg * FAR, LW, 0.18, C.mark); dashed(sg * (NSW + STOP + 1), -LW, sg * FAR, -LW, 0.18, C.mark);
  }
  // stop lines across the incoming lanes
  quad(0.3, -(EWW + STOP), NSW, -(EWW + STOP), 0.5, C.mark);
  quad(-NSW, EWW + STOP, -0.3, EWW + STOP, 0.5, C.mark);
  quad(NSW + STOP, 0.3, NSW + STOP, EWW, 0.5, C.mark);
  quad(-(NSW + STOP), -EWW, -(NSW + STOP), -0.3, 0.5, C.mark);

  // simple car on the featured lane
  const car = new T.Group();
  const body = new T.Mesh(new T.BoxGeometry(1.9, 4.4, 0.9), lit(0xf4f5f7)); body.position.z = 0.75; car.add(body);
  const cabin = new T.Mesh(new T.BoxGeometry(1.7, 2.2, 0.7), mat(0x1b2230)); cabin.position.set(0, -0.2, 1.5); car.add(cabin);
  const roof = new T.Mesh(new T.BoxGeometry(1.6, 1.8, 0.12), lit(0xf4f5f7)); roof.position.set(0, -0.25, 1.9); car.add(roof);
  for (const [x, y] of [[-0.95, 1.4], [0.95, 1.4], [-0.95, -1.4], [0.95, -1.4]]) { const w = new T.Mesh(new T.CylinderGeometry(0.38, 0.38, 0.3, 16), mat(0x14181f)); w.rotation.z = Math.PI / 2; w.position.set(x, y, 0.38); car.add(w); }
  for (const x of [-0.6, 0.6]) { const l = new T.Mesh(new T.BoxGeometry(0.4, 0.06, 0.18), flat(0xe0505a, { transparent: false })); l.position.set(x, -2.21, 0.95); car.add(l); }
  add(car);

  // ---------- lane objects ----------
  const ribbon = (pts, w, color, z, opacity = 1) => {
    const shape = [], n = pts.length;
    const pos = [];
    for (let k = 0; k < n; k++) {
      const p = pts[k], q = pts[Math.min(n - 1, k + 1)], o = pts[Math.max(0, k - 1)];
      let dx = q.x - o.x, dy = q.y - o.y; const L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L;
      pos.push(p.x - dy * w / 2, p.y + dx * w / 2, p.z ?? z, p.x + dy * w / 2, p.y - dx * w / 2, p.z ?? z);
    }
    const idx = []; for (let k = 0; k < n - 1; k++) { const a = 2 * k; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    const m = new T.Mesh(g, flat(color, { opacity, transparent: opacity < 1, depthWrite: opacity >= 1, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    m.renderOrder = opacity < 1 ? 1 : 2; return m;
  };
  const arrowHead = (p, d, size, color, z) => {
    const s = new T.Shape(); s.moveTo(0, size); s.lineTo(-size * 0.62, -size * 0.35); s.lineTo(size * 0.62, -size * 0.35); s.closePath();
    const m = new T.Mesh(new T.ShapeGeometry(s), flat(color, { depthWrite: false, side: T.DoubleSide }));
    m.position.set(p.x, p.y, z); m.rotation.z = Math.atan2(d[1], d[0]) - Math.PI / 2; return m;
  };
  const line = (a, b, n = 2) => { const out = []; for (let k = 0; k < n; k++) { const t = k / (n - 1); out.push(V(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)); } return out; };
  const bez = (p0, d0, p3, d3, n = 48, lift = 0) => {
    const L = Math.hypot(p3[0] - p0[0], p3[1] - p0[1]) * 0.5;
    const c = new T.CubicBezierCurve3(V(p0[0], p0[1], 0), V(p0[0] + d0[0] * L, p0[1] + d0[1] * L, lift), V(p3[0] - d3[0] * L, p3[1] - d3[1] * L, lift), V(p3[0], p3[1], 0));
    return c;
  };
  // faint centerline of every lane (incoming and outgoing), with a wide invisible hit strip on incoming lanes
  const hits = [];
  const faint = new T.Group(); add(faint);
  for (const ln of lanes) {
    const st = [ln.end[0] - ln.dir[0] * (FAR - 12), ln.end[1] - ln.dir[1] * (FAR - 12)];
    const r = ribbon(line(st, ln.end), 0.22, C.lane, 0.04, 0.32); faint.add(r);
    const ah = arrowHead(V(ln.end[0] - ln.dir[0] * 0.6, ln.end[1] - ln.dir[1] * 0.6), ln.dir, 0.9, C.lane, 0.045); ah.material.opacity = 0.45; faint.add(ah);
    const h = ribbon(line(st, ln.end), LW * 0.92, 0xffffff, 0.05, 0); h.userData.lane = ln; h.material.visible = false; world.add(h); hits.push(h);
    ln.hit = h;
  }
  for (const s of ['N', 'S', 'E', 'W']) for (let i = 0; i < nOut(s); i++) {
    const p = outStart(s, i), d = outDir(s);
    faint.add(ribbon(line(p, [p[0] + d[0] * (FAR - 12), p[1] + d[1] * (FAR - 12)]), 0.22, C.lane, 0.04, 0.32));
  }

  // the featured lane's overlays are rebuilt whenever the featured lane changes
  let F = null;
  const overlay = new T.Group(); world.add(overlay);
  const disc = (p, color, ring) => {
    const g = new T.Group();
    const base = new T.Mesh(new T.CylinderGeometry(0.95, 0.95, 0.25, 32), lit(color)); base.rotation.x = Math.PI / 2; base.position.z = 0.13; g.add(base);
    const top = new T.Mesh(new T.CylinderGeometry(0.5, 0.5, 0.27, 32), mat(0xffffff)); top.rotation.x = Math.PI / 2; top.position.z = 0.15; g.add(top);
    g.position.set(p[0], p[1], 0.02); return g;
  };
  function feature(id) {
    const ln = lanes.find(l => l.id === id); if (!ln || (F && F.ln === ln)) return;
    overlay.clear();
    const o = { ln, v: new T.Group(), r: new T.Group(), keep: new T.Group(), arcs: [], exits: [] };
    // entry lane in blue, its exits in green
    const st = [ln.end[0] - ln.dir[0] * (FAR - 12), ln.end[1] - ln.dir[1] * (FAR - 12)];
    o.keep.add(ribbon(line(st, ln.end), 0.75, C.entry, 0.1));
    o.keep.add(disc(ln.end, C.entry));
    for (const [s, i] of ln.conn) {
      const p = outStart(s, i), d = outDir(s), q = [p[0] + d[0] * 22, p[1] + d[1] * 22];
      o.keep.add(ribbon(line(p, q), 0.75, C.exit, 0.1));
      o.keep.add(arrowHead(V(q[0], q[1]), d, 1.6, C.exit, 0.11));
      o.keep.add(disc(p, C.exit));
      o.exits.push(p);
      // OpenLane-V2: centerline through the intersection, endpoints touching, with the 3 m range of the endpoint rule
      const c = bez(ln.end, ln.dir, p, d, 48, 0);
      const pts = c.getPoints(48).map(v => V(v.x, v.y, 0.08));
      o.v.add(ribbon(pts, 0.55, C.pink, 0.08));
      o.v.add(arrowHead(pts[pts.length - 1], d, 1.1, C.pink, 0.09));
      // OLR: a raised link from the entry lane straight to the exit
      const arc = bez(ln.end, ln.dir, p, d, 64, 0);
      const lifted = new T.CatmullRomCurve3(arc.getPoints(64).map((v, k, a) => V(v.x, v.y, 0.3 + Math.sin(Math.PI * k / (a.length - 1)) * 6.5)));
      const dashes = new T.Group(), glows = new T.Group(), N = 22;
      for (let k = 0; k < N; k++) {
        const u0 = k / N, u1 = (k + 0.58) / N, pts2 = [];
        for (let s = 0; s <= 6; s++) pts2.push(lifted.getPointAt(u0 + (u1 - u0) * s / 6));
        const c2 = new T.CatmullRomCurve3(pts2);
        const d = new T.Mesh(new T.TubeGeometry(c2, 8, 0.26, 8, false), flat(C.link, { transparent: false })); d.userData.u = u1; dashes.add(d);
        const g2 = new T.Mesh(new T.TubeGeometry(c2, 8, 0.75, 8, false), flat(C.link, { opacity: 0.2, depthWrite: false })); g2.userData.u = u1; glows.add(g2);
      }
      const tipM = new T.Mesh(new T.ConeGeometry(0.85, 2.0, 18), flat(C.link, { transparent: false }));
      const tg = lifted.getTangentAt(0.985).normalize();
      tipM.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), tg); tipM.position.copy(lifted.getPointAt(0.985)); o.r.add(tipM);
      const tube = dashes, glow = glows, total = N;
      o.r.add(glows); o.r.add(dashes);
      const head = new T.Mesh(new T.SphereGeometry(0.55, 16, 12), flat(0xffffff, { transparent: false }));
      const halo = new T.Mesh(new T.SphereGeometry(1.3, 16, 12), flat(C.link, { opacity: 0.35, depthWrite: false }));
      o.r.add(head); o.r.add(halo);
      const burst = new T.Mesh(new T.RingGeometry(1.1, 1.45, 40), flat(0xffb070, { opacity: 0, depthWrite: false, side: T.DoubleSide }));
      burst.position.set(p[0], p[1], 0.3); o.r.add(burst);
      o.arcs.push({ curve: lifted, tube, glow, total, head, halo, burst, tipM, t0: -1 });
    }
    for (const p of [ln.end, ...o.exits]) {
      const ring = new T.Mesh(new T.CircleGeometry(3, 48), flat(C.range, { opacity: 0.28, depthWrite: false }));
      ring.position.set(p[0], p[1], 0.07); o.v.add(ring);
      const rim = new T.Mesh(new T.RingGeometry(2.9, 3.05, 48), flat(0xa98cff, { opacity: 0.9, depthWrite: false }));
      rim.position.set(p[0], p[1], 0.075); o.v.add(rim);
    }
    overlay.add(o.keep, o.v, o.r);
    car.position.set(ln.end[0] - ln.dir[0] * 10, ln.end[1] - ln.dir[1] * 10, 0);
    car.rotation.z = Math.atan2(ln.dir[1], ln.dir[0]) - Math.PI / 2;
    F = o; apply(p);
  }

  // ---------- stages ----------
  const steps = [...root.querySelectorAll('.hsteps button')];
  const STAGE = [0, 0.48, 1];
  let p = 0, stage = 0;
  function apply(q) {
    p = clamp(q);
    if (!F) return;
    F.v.visible = p < 0.02;                       // the cut: centerlines and ranges disappear at once
    const dimK = 0.45 * ss(0.5, 0.62, p);
    for (const m of dimmable) m.traverse(o => { if (o.material && o.material.color) { o.material.userData.c0 ??= o.material.color.clone(); o.material.color.copy(o.material.userData.c0).lerp(new T.Color(0x232a37), dimK); } });
    F.arcs.forEach((a, i) => {
      const u = ss(0.5 + i * 0.18, 0.82 + i * 0.18, p);
      a.tube.children.forEach(d => { d.visible = d.userData.u <= u + 1e-6; });
      a.glow.children.forEach(d => { d.visible = d.userData.u <= u + 1e-6; });
      a.tipM.visible = u >= 0.98;
      const on = u > 0 && u < 1; a.head.visible = a.halo.visible = on;
      if (on) { const pt = a.curve.getPointAt(u); a.head.position.copy(pt); a.halo.position.copy(pt); }
      if (u >= 1 && a.t0 < 0) a.t0 = performance.now();
      if (u < 1) a.t0 = -1;
    });
  }
  const mark = i => { stage = i; root.dataset.stage = i; steps.forEach((b, k) => { b.classList.toggle('on', k === i); if (k === i) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); }); };
  const DUR = (from, to) => RM ? 1 : (Math.max(from, to) <= 0.48 ? 1 : to > from ? 1900 : 260);
  let mode = RM ? 'idle' : 'auto', tween = null, queue = [], next = performance.now() + 2600;
  const HOLD = [2600, 1500, 4200];
  const nextTween = () => { if (!queue.length) return; const to = queue.shift(); tween = { from: p, to, t: performance.now(), d: DUR(p, to) }; };
  const go = (i, user) => {
    if (user) { mode = 'idle'; root.classList.add('manual'); }
    if (i === stage && !tween) return;
    const ci = stage; mark(i); queue = [];
    const st = i > ci ? 1 : -1;
    for (let s = ci + st; st > 0 ? s <= i : s >= i; s += st) queue.push(STAGE[s]);
    tween = null; nextTween();
  };
  steps.forEach((b, i) => b.addEventListener('click', () => go(i, true)));
  root.querySelector('.hsteps').addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { e.preventDefault(); go(Math.min(2, stage + 1), true); steps[stage].focus(); }
    if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { e.preventDefault(); go(Math.max(0, stage - 1), true); steps[stage].focus(); }
  });

  // ---------- camera: drag to turn, hover a lane to feature it ----------
  let az = 0.42, el = 0.74, taz = az, tel = el, dist = 74, drag = null, moved = 0;
  const target = V(-3, 3, 0);
  const place = () => {
    const ce = Math.cos(el);
    cam.position.set(target.x + dist * ce * Math.sin(az), target.y - dist * ce * Math.cos(az), dist * Math.sin(el));
    cam.up.set(0, 0, 1); cam.lookAt(target);
  };
  const ray = new T.Raycaster(), ndc = new T.Vector2();
  const el_ = renderer.domElement;
  el_.style.touchAction = 'pan-y';
  el_.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, az: taz, el: tel }; moved = 0; el_.setPointerCapture(e.pointerId); });
  el_.addEventListener('pointermove', e => {
    const r = el_.getBoundingClientRect();
    if (drag) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y; moved = Math.max(moved, Math.hypot(dx, dy));
      taz = clamp(drag.az - dx * 0.006, -0.3, 1.15); tel = clamp(drag.el + dy * 0.004, 0.42, 1.1);
      root.classList.add('turned');
      return;
    }
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, cam);
    const h = ray.intersectObjects(hits.map(x => { x.material.visible = true; return x; }), false)[0];
    hits.forEach(x => { x.material.visible = false; });
    el_.style.cursor = h ? 'pointer' : 'grab';
    if (h) feature(h.object.userData.lane.id);
  });
  ['pointerup', 'pointercancel'].forEach(t => el_.addEventListener(t, () => { drag = null; }));
  el_.addEventListener('pointerleave', () => { if (!drag) feature(FEATURED); });

  // ---------- size and loop ----------
  const resize = () => {
    const w = host.clientWidth, h = host.clientHeight || w / 1.15;
    renderer.setSize(w, h, false); renderer.domElement.style.width = '100%'; renderer.domElement.style.height = '100%';
    cam.aspect = w / h; cam.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(host); resize();
  feature(FEATURED); mark(0); apply(0);
  let visible = true;
  new IntersectionObserver(es => { visible = es[0].isIntersecting; }).observe(host);
  const tick = now => {
    requestAnimationFrame(tick);
    if (!visible) return;
    if (tween) { const u = clamp((now - tween.t) / tween.d); apply(tween.from + (tween.to - tween.from) * (u < 1 ? 1 - Math.pow(1 - u, 2.2) : 1)); if (u >= 1) { tween = null; if (queue.length) nextTween(); else next = now + HOLD[stage]; } }
    else if (mode === 'auto' && now >= next) go((stage + 1) % 3);
    // idle sway until the visitor turns the camera
    const sway = !RM && !root.classList.contains('turned') ? Math.sin(now / 5200) * 0.08 : 0;
    az += (taz + sway - az) * 0.08; el += (tel - el) * 0.08; place();
    // exit bursts and flowing pulses once the links have landed
    if (F) F.arcs.forEach(a => {
      if (a.t0 < 0) { a.burst.material.opacity = 0; return; }
      const k = ((now - a.t0) / 1000) % 2.6;
      a.burst.material.opacity = k < 0.8 ? 1 - k / 0.8 : 0; const s = 1 + k * 1.6; a.burst.scale.set(s, s, 1);
      if (p >= 0.999) { const u = clamp(k / 1.5 - 0.1); const on = u > 0 && u < 1; a.head.visible = a.halo.visible = on; if (on) { const pt = a.curve.getPointAt(u); a.head.position.copy(pt); a.halo.position.copy(pt); } }
    });
    renderer.render(scene, cam);
  };
  requestAnimationFrame(tick);
})();

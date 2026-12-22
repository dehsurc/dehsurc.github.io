// Hero: a 3D intersection built in the page (three.js), so every lane, centerline and link is its own object.
// Stages: 0 OpenLane-V2 (centerlines inside the intersection), 1 OLR (centerlines fade out, reachability links draw in).
// Click an incoming lane to see the lanes it connects to.
(() => {
  const root = document.getElementById('heroScene'), host = root && root.querySelector('.hscene-art');
  if (!root || !host || !window.THREE) return;
  const T = window.THREE;
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

  // ---------- layout (metres, x east, y north) ----------
  const LW = 3.5, NSW = 3 * LW, EWW = 2 * LW, STOP = 1.2, FAR = 70;
  const C = { road: 0x4a5059, block: 0x283040, mark: 0xe8ebef, yellow: 0xf0c030, entry: 0x58a0f8, exit: 0x2ad098,
              pink: 0xf88880, cl: 0xe8ebef, range: 0x7c5cf0, link: 0xf89840, lane: 0xcfd5de };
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
  const add = m => { world.add(m); return m; };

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
  // headlights: lamps wrap the front corners, each throws a soft beam on the road
  const beamTex = (() => {
    const c = document.createElement('canvas'); c.width = 128; c.height = 256;
    const g = c.getContext('2d'), im = g.createImageData(128, 256);
    for (let y = 0; y < 256; y++) for (let x = 0; x < 128; x++) {
      const t = 1 - y / 255, half = 0.16 + 0.8 * t, u = Math.abs(x / 63.5 - 1) / half; // t: 0 at the lamp, 1 at the far end
      const a = u >= 1 ? 0 : Math.pow(Math.cos(u * Math.PI / 2), 1.4) * Math.pow(1 - t, 1.3) * Math.min(1, t * 14 + 0.35);
      const k = (y * 128 + x) * 4; im.data[k] = 255; im.data[k + 1] = 240; im.data[k + 2] = 205; im.data[k + 3] = 255 * a;
    }
    g.putImageData(im, 0, 0); return new T.CanvasTexture(c);
  })();
  for (const x of [-0.72, 0.72]) {
    const l = new T.Mesh(new T.BoxGeometry(0.52, 0.5, 0.3), mat(0xffe9a8)); l.position.set(x, 1.99, 1.08); car.add(l);
    const b = new T.Mesh(new T.PlaneGeometry(5.6, 11), new T.MeshBasicMaterial({ map: beamTex, transparent: true, opacity: 0.75, depthWrite: false, blending: T.AdditiveBlending }));
    b.position.set(x * 1.3, 2.2 + 5.5, 0.012); b.renderOrder = -1; car.add(b); // under the lanes, so their colours stay
  }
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
  // faint centerline of every lane (incoming and outgoing), with an invisible hit strip on incoming lanes for clicks
  const hits = [];
  const faint = new T.Group(); add(faint);
  for (const ln of lanes) {
    const st = [ln.end[0] - ln.dir[0] * (FAR - 12), ln.end[1] - ln.dir[1] * (FAR - 12)];
    const r = ribbon(line(st, ln.end), 0.22, C.lane, 0.04, 0.32); faint.add(r);
    const h = ribbon(line(st, ln.end), LW * 0.92, 0xffffff, 0.05, 0); h.userData = { key: ln.id, a: st, b: ln.end }; h.material.visible = false; world.add(h); hits.push(h);
  }
  for (const s of ['N', 'S', 'E', 'W']) for (let i = 0; i < nOut(s); i++) {
    const p = outStart(s, i), d = outDir(s);
    const q = [p[0] + d[0] * (FAR - 12), p[1] + d[1] * (FAR - 12)];
    faint.add(ribbon(line(p, q), 0.22, C.lane, 0.04, 0.32));
    // outgoing lanes are clickable too: they show the entry lanes that reach them
    const h = ribbon(line(p, q), LW * 0.92, 0xffffff, 0.05, 0); h.userData = { key: '>' + s + i, a: p, b: q }; h.material.visible = false; world.add(h); hits.push(h);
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
  // dashed orange link along a curve, ending in a flat arrowhead that always faces the camera
  const TIP = (() => { const sh = new T.Shape(), a = 1.0; sh.moveTo(0, 0); sh.lineTo(-a * 0.75, -a * 1.7); sh.lineTo(0, -a * 1.25); sh.lineTo(a * 0.75, -a * 1.7); sh.closePath(); return new T.ShapeGeometry(sh); })();
  // gap > 0 stops the tip that far (along the curve) before the endpoint, so the tip sits above the landing disc
  // instead of on it, and tips of links landing on one endpoint from different sides stay apart
  function link(curve, N, o, back, tipScale = 1, gap = 0) {
    const g = new T.Group(), dashes = new T.Group(); g.add(dashes);
    const len = curve.getLength(), tu = gap > 0 ? 1 - gap / len : 1, uMax = gap > 0 ? tu - 1.3 * tipScale / len : 0.94;
    if (gap > 0) back = tu - (1 - back);
    for (let k = 0; k < N; k++) {
      const u0 = k / N, u1 = Math.min(uMax, (k + 0.58) / N); if (u1 <= u0) break;
      const pts = []; for (let s2 = 0; s2 <= 6; s2++) pts.push(curve.getPointAt(u0 + (u1 - u0) * s2 / 6));
      const d = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 8, 0.26, 8, false), flat(C.link, { transparent: false }));
      d.userData.u = u1; dashes.add(d);
    }
    const tip = new T.Mesh(TIP, flat(C.link, { opacity: 1, depthTest: false, depthWrite: false, side: T.DoubleSide }));
    tip.renderOrder = 10; tip.scale.setScalar(tipScale); tip.position.copy(curve.getPointAt(tu)); g.add(tip);
    o.tips.push({ m: tip, curve, back, tu });
    return { g: dashes, tip, all: g };
  }
  // a link that draws itself: dashes appear behind a white head inside a soft glow, and a ring pops where it lands
  const SEG = 96;
  function drawn(curve, N, o, group, back, tipScale, glowR, headR, gap = 0) {
    const L = link(curve, N, o, back, tipScale, gap);
    const glow = new T.Mesh(new T.TubeGeometry(curve, SEG, glowR, 8, false), flat(C.link, { opacity: 0.2, depthWrite: false, blending: T.AdditiveBlending }));
    const head = new T.Mesh(new T.SphereGeometry(headR, 16, 12), flat(0xffffff, { transparent: false }));
    const e = curve.getPointAt(1), burst = new T.Mesh(new T.RingGeometry(1.1, 1.4, 40), flat(0xffb070, { opacity: 0, depthWrite: false, side: T.DoubleSide }));
    burst.position.set(e.x, e.y, 0.3);
    group.add(glow, L.all, head, burst);
    return { curve, tube: L.g, glow, head, burst, tipM: L.tip, t0: -1 };
  }
  const drawArc = (a, u) => {
    a.tube.children.forEach(d => { d.visible = d.userData.u <= u + 1e-6; });
    a.glow.visible = u > 0; a.glow.geometry.setDrawRange(0, Math.floor(u * SEG) * 48);
    a.tipM.visible = u >= 0.98 && !a.noTip;
    const on = u > 0 && u < 0.97; a.head.visible = on;
    if (on) a.head.position.copy(a.curve.getPointAt(u));
    if (u >= 1 && a.t0 < 0) a.t0 = performance.now();
    if (u < 1) a.t0 = -1;
  };
  // OLv2 link where two lanes touch: a petal that leaves the shared endpoint and lands back on it, as in the teaser.
  // It is drawn in the plane facing the camera so it reads as an open loop; side < 0 leans it left on screen, > 0 right,
  // and it leaves from the foot that matches the direction of travel on screen.
  const camAxes = () => { cam.updateMatrixWorld(); return { h: V(1, 0, 0).applyQuaternion(cam.quaternion), u: V(0, 1, 0).applyQuaternion(cam.quaternion) }; };
  const petal = (p, side, travel) => {
    const { h, u } = camAxes(), hg = h.clone().setZ(0).normalize();
    const ccw = travel.dot(hg) >= 0 ? 1 : -1, th = side * 0.72, phi = 0.46, L = 5.4;
    const dir = a => h.clone().multiplyScalar(Math.sin(a)).add(u.clone().multiplyScalar(Math.cos(a)));
    const base = V(p.x, p.y, 0.32), land = base.clone().add(hg.clone().multiplyScalar(side * 0.45));
    return new T.CubicBezierCurve3(base.clone().add(dir(th - ccw * phi).multiplyScalar(0.3)),
      base.clone().add(dir(th - ccw * phi).multiplyScalar(L)), land.clone().add(dir(th + ccw * phi).multiplyScalar(L)), land);
  };
  const dirOf = (from, to) => { const v = to.clone().sub(from); v.z = 0; return v.normalize(); };
  const aimTips = () => {
    if (!F) return;
    for (const t of F.tips) {
      if (!t.m.visible || !t.m.parent || !t.m.parent.visible) continue;
      const a = t.curve.getPointAt(t.back).project(cam), b = t.curve.getPointAt(t.tu).project(cam);
      t.m.quaternion.copy(cam.quaternion);
      t.m.rotateZ(Math.atan2(b.y - a.y, (b.x - a.x) * cam.aspect) - Math.PI / 2);
    }
  };
  // key 'S0' features an incoming lane and the exits it reaches; key '>N1' features an outgoing lane and the entries that reach it
  function feature(key) {
    if (F && F.key === key) return;
    let pairs;
    if (key[0] === '>') { const es = key[1], ei = +key.slice(2); pairs = lanes.filter(l => l.conn.some(([s2, i2]) => s2 === es && i2 === ei)).map(ln => ({ ln, s: es, i: ei })); }
    else { const ln = lanes.find(l => l.id === key); if (!ln) return; pairs = ln.conn.map(([s2, i2]) => ({ ln, s: s2, i: i2 })); }
    if (!pairs.length) return;
    overlay.clear();
    const o = { key, v: new T.Group(), r: new T.Group(), keep: new T.Group(), arcs: [], loops: [], pulses: [], tips: [], vStart: 0 };
    o.v.visible = false;                          // apply() shows it and starts the OLv2 draw
    const ends = new Map();                       // every endpoint once, for the discs and the 3 m ranges
    pairs.forEach(P => { P.p = outStart(P.s, P.i); P.d = outDir(P.s); P.c = bez(P.ln.end, P.ln.dir, P.p, P.d, 48, 0); });
    // entry lanes in blue, exits in green
    for (const ln of new Set(pairs.map(P => P.ln))) {
      const st = [ln.end[0] - ln.dir[0] * (FAR - 12), ln.end[1] - ln.dir[1] * (FAR - 12)];
      o.keep.add(ribbon(line(st, ln.end), 0.75, C.entry, 0.1)); o.keep.add(disc(ln.end, C.entry)); ends.set(ln.end.join(), ln.end);
    }
    for (const P of pairs) {
      if (ends.has(P.p.join())) continue;
      const q = [P.p[0] + P.d[0] * 22, P.p[1] + P.d[1] * 22];
      o.keep.add(ribbon(line(P.p, q), 0.75, C.exit, 0.1)); o.keep.add(arrowHead(V(q[0], q[1]), P.d, 1.6, C.exit, 0.11)); o.keep.add(disc(P.p, C.exit)); ends.set(P.p.join(), P.p);
    }
    // petals sharing one endpoint fan apart on screen, in the order their centerlines run on screen
    const hg = camAxes().h.setZ(0).normalize();
    const byKey = (f) => { const m = new Map(); pairs.forEach(P => { const k = f(P); if (!m.has(k)) m.set(k, []); m.get(k).push(P); }); return [...m.values()]; };
    const fan = (g, val, put) => { const n = g.length, vs = g.map(val); g.forEach((P, k) => put(P, n > 1 ? (vs.filter(x => x < vs[k]).length - (n - 1) / 2) / ((n - 1) / 2) : 0)); };
    byKey(P => P.ln.id).forEach(g => fan(g, P => P.c.getPointAt(0.35).sub(P.c.getPointAt(0)).dot(hg), (P, v) => { P.sIn = v; }));
    byKey(P => P.s + P.i).forEach(g => fan(g, P => P.c.getPointAt(0.65).sub(P.c.getPointAt(1)).dot(hg), (P, v) => { P.sOut = v; }));
    pairs.forEach((P, j) => {
      const { ln, p, d, c } = P;
      // OpenLane-V2: centerline through the intersection, endpoints touching
      o.v.add(ribbon(c.getPoints(48).map(v => V(v.x, v.y, 0.08)), 0.55, C.cl, 0.08));       // centerline: a plain lane, so OLv2 needs only entry and exit colours
      // the endpoint rule links entry lane -> centerline -> exit lane where they touch
      const c0 = c.getPointAt(0), c1 = c.getPointAt(1);
      // drawn in order, as in the teaser: entry -> centerline, a pulse along the centerline, centerline -> exit
      const st = j * 140;
      o.loops.push(Object.assign(drawn(petal(c0, P.sIn, V(ln.dir[0], ln.dir[1])), 12, o, o.v, 0.75, 1.0, 0.5, 0.34), { at: 250 + st, dur: 560 }));
      const pulse = new T.Mesh(new T.SphereGeometry(0.42, 16, 12), flat(0xffffff, { transparent: false })); o.v.add(pulse);
      o.pulses.push({ m: pulse, c, at: 830 + st, dur: 620 });
      o.loops.push(Object.assign(drawn(petal(c1, P.sOut, V(d[0], d[1])), 12, o, o.v, 0.75, 1.0, 0.5, 0.34), { at: 1470 + st, dur: 560 }));
      // OLR: a plain raised arc over the straight line between the two endpoints, as in the teaser
      const span = Math.hypot(p[0] - ln.end[0], p[1] - ln.end[1]), H = Math.min(8, 0.32 * span);
      const lifted = new T.CatmullRomCurve3(Array.from({ length: 49 }, (_, k) => { const t = k / 48; return V(ln.end[0] + (p[0] - ln.end[0]) * t, ln.end[1] + (p[1] - ln.end[1]) * t, 0.3 + Math.sin(Math.PI * t) * H); }));
      o.arcs.push(drawn(lifted, 22, o, o.r, 0.9, 1.05, 0.7, 0.42));
    });
    // links landing on one exit share one arrowhead (the first link's): tips arriving from the same side would stack
    const seen = new Set();
    pairs.forEach((P, j) => { const k = P.p.join(); if (seen.has(k)) o.arcs[j].noTip = true; seen.add(k); });
    for (const q of ends.values()) {
      const ring = new T.Mesh(new T.CircleGeometry(3, 48), flat(C.range, { opacity: 0.28, depthWrite: false }));
      ring.position.set(q[0], q[1], 0.07); o.v.add(ring);
      const rim = new T.Mesh(new T.RingGeometry(2.9, 3.05, 48), flat(0xa98cff, { opacity: 0.9, depthWrite: false }));
      rim.position.set(q[0], q[1], 0.075); o.v.add(rim);
    }
    // everything of the OLv2 view can fade as one
    o.v.traverse(m => { if (m.material) { m.material.userData.op0 = m.material.opacity; m.material.transparent = true; m.material.needsUpdate = true; } });
    o.fade = 1;
    overlay.add(o.keep, o.v, o.r);
    const ln0 = pairs[0].ln;
    car.position.set(ln0.end[0] - ln0.dir[0] * 10, ln0.end[1] - ln0.dir[1] * 10, 0);
    car.rotation.z = Math.atan2(ln0.dir[1], ln0.dir[0]) - Math.PI / 2;
    F = o; root.dataset.lane = key; apply(p);
  }

  // ---------- stages ----------
  const steps = [...root.querySelectorAll('.hsteps button')];
  const STAGE = [0, 1];
  let p = 0, stage = 0;
  function apply(q) {
    p = clamp(q);
    if (!F) return;
    const vOn = p < 0.3;                          // centerlines, loops and ranges fade out before the links draw
    if (vOn && !F.v.visible) { F.vStart = performance.now(); F.loops.forEach(a => drawArc(a, 0)); F.pulses.forEach(q => { q.m.visible = false; }); }
    F.v.visible = vOn;
    const fade = 1 - ss(0.02, 0.3, p);
    if (fade !== F.fade) { F.fade = fade; F.v.traverse(o => { if (o.material) o.material.opacity = o.material.userData.op0 * fade; }); }
    F.arcs.forEach((a, i) => {
      const n = F.arcs.length, st = n > 1 ? Math.min(0.18, 0.18 * 2 / n) : 0, len = 1 - 0.5 - st * (n - 1);
      drawArc(a, ss(0.5 + i * st, 0.5 + i * st + len, p));
    });
  }
  const mark = i => { stage = i; root.dataset.stage = i; steps.forEach((b, k) => { b.classList.toggle('on', k === i); if (k === i) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); }); };
  // not gated on prefers-reduced-motion: with it on, every stage change was instant and the links never drew
  const DUR = (from, to) => to > from ? 2500 : 300;
  let mode = 'auto', tween = null, queue = [], next = performance.now() + 2600;
  const HOLD = [3600, 4200];
  const nextTween = () => { if (!queue.length) return; const to = queue.shift(); tween = { from: p, to, t: performance.now(), d: DUR(p, to) }; };
  const go = (i, user) => {
    if (user) { mode = 'idle'; root.classList.add('manual'); }
    // the current stage clicked again: draw it again
    if (i === stage && !tween) { replay(); return; }
    const ci = stage; mark(i); queue = [];
    const st = i > ci ? 1 : -1;
    for (let s = ci + st; st > 0 ? s <= i : s >= i; s += st) queue.push(STAGE[s]);
    tween = null; nextTween();
  };
  function replay() {
    if (stage === 1) { queue = []; apply(0.5); tween = { from: 0.5, to: 1, t: performance.now(), d: 1700 }; }
    else if (stage === 0 && F) F.vStart = performance.now();
  }
  steps.forEach((b, i) => b.addEventListener('click', () => go(i, true)));
  root.querySelector('.hsteps').addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { e.preventDefault(); go(Math.min(1, stage + 1), true); steps[stage].focus(); }
    if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { e.preventDefault(); go(Math.max(0, stage - 1), true); steps[stage].focus(); }
  });

  // ---------- fixed camera; click an incoming lane to make it the featured lane ----------
  const az = 0.42, el = 0.74, dist = 74, target = V(-3, 3, 0);
  const place = () => {
    const ce = Math.cos(el);
    cam.position.set(target.x + dist * ce * Math.sin(az), target.y - dist * ce * Math.cos(az), dist * Math.sin(el));
    cam.up.set(0, 0, 1); cam.lookAt(target);
  };
  place();
  const el_ = renderer.domElement, ray = new T.Raycaster(), ndc = new T.Vector2();
  el_.style.touchAction = 'pan-y';
  const pick = e => {
    const r = el_.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, cam);
    hits.forEach(x => { x.material.visible = true; });
    const h = ray.intersectObjects(hits, false)[0];
    hits.forEach(x => { x.material.visible = false; });
    return h ? h.object.userData : null;
  };
  // the lane under the pointer gets a soft white band so it reads as clickable
  let hov = null, hovId = null;
  const setHover = u => {
    const id = u && (!F || F.key !== u.key) ? u.key : null; if (id === hovId) return; hovId = id;
    if (hov) { world.remove(hov); hov.geometry.dispose(); hov = null; }
    if (id) { hov = ribbon(line(u.a, u.b), LW * 0.8, 0xffffff, 0.06, 0.14); world.add(hov); }
  };
  el_.addEventListener('pointermove', e => { const u = pick(e); el_.style.cursor = u ? 'pointer' : ''; setHover(u); });
  el_.addEventListener('pointerleave', () => { el_.style.cursor = ''; setHover(null); });
  let down = null;
  el_.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
  el_.addEventListener('pointerup', e => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
    const u = pick(e); if (!u) return;
    if (F && F.key === u.key) { mode = 'idle'; root.classList.add('manual'); replay(); return; }   // same lane again: draw it again
    feature(u.key); setHover(null);
    mode = 'idle'; root.classList.add('manual');   // the reader is exploring: stop the auto cycle so the picked lane stays up
    if (!root.classList.contains('picked')) { root.classList.add('picked'); const hs = root.querySelector('.h3d-hint span'); if (hs) hs.textContent = 'Click another lane'; }
    // the new lane's links are drawn again on the OLR stage (feature() already restarts the OLv2 draw)
    if (stage === 1) replay();
  });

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
    else if (mode === 'auto' && now >= next) go((stage + 1) % 2);
    // OLv2 loops draw on a clock while the OLv2 stage is up
    if (F && F.v.visible) {
      const t = now - F.vStart;
      F.loops.forEach(a => drawArc(a, ss(a.at, a.at + a.dur, t)));
      F.pulses.forEach(q => { const u = ss(q.at, q.at + q.dur, t), on = u > 0 && u < 1; q.m.visible = on; if (on) { const v = q.c.getPointAt(u); q.m.position.set(v.x, v.y, 0.4); } });
    }
    // one ring where a link lands
    if (F) [...F.arcs, ...(F.v.visible ? F.loops : [])].forEach(a => {
      const k = a.t0 < 0 ? 9 : (now - a.t0) / 1000;
      a.burst.material.opacity = k < 0.8 ? 1 - k / 0.8 : 0; const s = 1 + Math.min(k, 0.8) * 1.6; a.burst.scale.set(s, s, 1);
    });
    aimTips();
    renderer.render(scene, cam);
  };
  requestAnimationFrame(tick);
})();

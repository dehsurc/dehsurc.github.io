// ---------- hero: vector scene. OLv2 -> remove the centerlines -> OLR links ----------
(() => {
  const root = document.getElementById('heroScene'), svg = document.getElementById('heroSvg'), S = window.HERO_SCENE;
  if (!root || !svg || !S) return;
  const NS = 'http://www.w3.org/2000/svg';
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mk = (t, a, p) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); if (p) p.appendChild(e); return e; };
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  // guide paths in scene pixels, fitted to the drawn centerlines (v) and reachability links (r)
  const GUIDE = { v: ['M736 720 C 790 520, 700 400, 486 376', 'M760 700 L 980 296'],
                  r: ['M734 730 C 690 450, 560 230, 482 372', 'M740 730 C 760 450, 930 150, 984 296'] };
  const defs = mk('defs', {}, svg);
  mk('g', {}, svg).innerHTML = S.base;
  const L = {}, guide = {};
  for (const t of ['v', 'r']) {
    const g = mk('g', {}, svg); g.innerHTML = S[t];
    const m = mk('mask', { id: 'hsm-' + t, maskUnits: 'userSpaceOnUse', x: 0, y: 0, width: 1500, height: 1300 }, defs);
    guide[t] = GUIDE[t].map(d => { const p = mk('path', { d, fill: 'none', stroke: '#fff', 'stroke-width': t === 'v' ? 48 : 70, 'stroke-linecap': 'round' }, m); const n = p.getTotalLength(); p.style.strokeDasharray = n + ' ' + n; return { p, n }; });
    const conn = g.querySelector(`[data-k="${t === 'v' ? 'pink' : 'orange'}"]`);
    if (conn) conn.setAttribute('mask', `url(#hsm-${t})`);
    L[t] = { conn, range: [...g.querySelectorAll('[data-k="pfill"],[data-k="pstroke"]')], rest: [...g.children].filter(e => e !== conn && !/^pf|^ps/.test(e.dataset.k)) };
  }
  // travelling pulses on the links, and a flash when a link reaches its exit
  const pg = mk('g', {}, svg);
  const pulses = GUIDE.r.map(d => { const p = mk('path', { d, fill: 'none', stroke: 'none' }, pg); return { p, n: p.getTotalLength(),
    glow: mk('circle', { r: 26, fill: 'rgba(248,152,64,.55)', opacity: 0 }, pg), dot: mk('circle', { r: 10, fill: '#fff', opacity: 0 }, pg) }; });
  const flashes = [[484, 378, 60, 34], [984, 298, 70, 40]].map(([cx, cy, rx, ry]) => mk('ellipse', { cx, cy, rx, ry, fill: 'none', stroke: '#fff', 'stroke-width': 5, opacity: 0 }, pg));
  const caps = [...root.querySelectorAll('.hcap')];
  const bar = root.querySelector('.htrack-bar'), fill = root.querySelector('.htrack-fill'), thumb = root.querySelector('.htrack-thumb');
  const stops = [...root.querySelectorAll('.htrack-stops button')];

  // one timeline, p in [0, 1]: centerlines erased (0-.4), empty intersection (.4-.55), links drawn (.55-.95)
  let p = 0;
  const set = q => {
    p = clamp(q);
    // stage 0 -> 1 erases everything OpenLane-V2 draws in the intersection at once
    const gone = ss(0, 0.48, p);
    guide.v.forEach(o => { o.p.style.strokeDashoffset = 0; });
    [...L.v.range, ...L.v.rest].forEach(e => { e.style.opacity = 1 - gone; });
    if (L.v.conn) L.v.conn.style.opacity = 1 - gone;
    // stage 1 -> 2 draws the reachability links
    // lane pieces OLR shares with the empty intersection come in with the cut; markers come with the links
    L.r.rest.forEach(e => { e.style.opacity = /^(blue|green|yellow|grey|red)$/.test(e.dataset.k) ? gone : ss(0.5, 0.62, p); });
    if (L.r.conn) L.r.conn.style.opacity = p > 0.5 ? 1 : 0;
    guide.r.forEach((o, i) => { o.p.style.strokeDashoffset = o.n * (1 - ss(0.52 + i * 0.12, 0.86 + i * 0.12, p)); });
    const k = p < 0.24 ? 0 : p < 0.74 ? 1 : 2;
    caps.forEach((c, i) => c.classList.toggle('on', i === k));
    root.dataset.mode = p >= 0.55 ? 1 : 0;
    stops.forEach((b, i) => b.classList.toggle('on', i === k));
  };

  // three discrete stages; moving between them plays the animation
  const STAGE = [0, 0.48, 1];
  let stage = 0, mode = RM ? 'idle' : 'auto', tween = null, next = performance.now() + 2200;
  const mark = i => {
    stage = i;
    fill.style.width = (i * 50) + '%'; thumb.style.left = (i * 50) + '%';
    bar.setAttribute('aria-valuenow', i); bar.setAttribute('aria-valuetext', stops[i].textContent);
  };
  let queue = [];
  const DUR = (from, to) => RM ? 1 : (Math.max(from, to) <= 0.48 ? 160 : to > from ? 1300 : 260);
  const go = (i, user) => {
    if (user) { mode = 'idle'; root.classList.add('manual'); }
    if (i === stage && !tween) return;
    mark(i);
    // walk through the stages in between, each with its own duration
    const cur = tween ? tween.to : p, path = [];
    const ci = STAGE.indexOf(cur) >= 0 ? STAGE.indexOf(cur) : (cur < 0.48 ? 0 : 1);
    const step = i > ci ? 1 : -1;
    for (let s = ci + step; step > 0 ? s <= i : s >= i; s += step) path.push(STAGE[s]);
    queue = path; tween = null; nextTween();
  };
  const nextTween = () => { if (!queue.length) return; const to = queue.shift(); tween = { from: p, to, t: performance.now(), d: DUR(p, to) }; };
  bar.setAttribute('aria-valuemax', 2);
  let drag = false;
  const nearest = x => { const r = bar.getBoundingClientRect(); return Math.round(clamp((x - r.left) / r.width) * 2); };
  bar.addEventListener('pointerdown', e => { drag = true; bar.setPointerCapture(e.pointerId); go(nearest(e.clientX), true); });
  bar.addEventListener('pointermove', e => { if (drag) { const i = nearest(e.clientX); if (i !== stage) go(i, true); } });
  ['pointerup', 'pointercancel'].forEach(t => bar.addEventListener(t, () => { drag = false; }));
  bar.addEventListener('keydown', e => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); go(Math.min(2, stage + 1), true); }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); go(Math.max(0, stage - 1), true); }
  });
  stops.forEach((b, i) => b.addEventListener('click', () => go(i, true)));
  const HOLD = [2200, 1400, 3600];
  const tick = now => {
    if (tween) { const u = clamp((now - tween.t) / tween.d); set(tween.from + (tween.to - tween.from) * (u * u * (3 - 2 * u))); if (u >= 1) { tween = null; if (queue.length) nextTween(); else next = now + HOLD[stage]; } }
    else if (mode === 'auto' && now >= next) go((stage + 1) % 3);
    // pulses run while the links are fully drawn
    const t = now / 1000, live = p >= 0.95;
    pulses.forEach((o, i) => {
      const u = live ? (((t - i * 0.7) % 2.8) + 2.8) % 2.8 / 1.6 : -1;
      if (u < 0 || u > 1) { o.dot.setAttribute('opacity', 0); o.glow.setAttribute('opacity', 0); }
      else { const q = o.p.getPointAtLength(o.n * u), f = Math.min(1, u * 6, (1 - u) * 6); for (const c of [o.dot, o.glow]) { c.setAttribute('cx', q.x); c.setAttribute('cy', q.y); c.setAttribute('opacity', f); } }
      const k = live ? ((((t - i * 0.7) % 2.8) + 2.8) % 2.8) - 1.6 : -1, f = flashes[i], on = k > 0 && k < 0.7;
      f.setAttribute('opacity', on ? (1 - k / 0.7) * 0.9 : 0);
      const cx = f.getAttribute('cx'), cy = f.getAttribute('cy');
      f.setAttribute('transform', on ? `translate(${cx} ${cy}) scale(${1 + k * 0.9}) translate(${-cx} ${-cy})` : '');
    });
    requestAnimationFrame(tick);
  };
  set(0); mark(0);
  requestAnimationFrame(tick);
})();

// ---------- 01: endpoint rule vs learned heads ----------
// TOP_ll (%) on connections at intersections: [learned, endpoint rule, upper bound] on each method's detected lanes.
const METHODS = ['TopoNet', 'TopoMLP', 'TopoLogic', 'TopoFG', 'TopoPoint', 'CoPo'];
const TOPDATA = {
  OLv2: [[14.6430, 29.4849, 33.3081, 38.1532, 37.7256, 38.8651],
         [31.3961, 32.2228, 33.6529, 38.5273, 36.5185, 42.0203],
         [33.8322, 34.2384, 35.9111, 40.2656, 39.0526, 43.5387]],
  OLR:  [[11.0244, 27.8948, 11.8586, 15.6791, 34.6201, 36.5654],
         [0.1114, 0.1499, 0.1144, 0.1417, 0.1516, 0.1671],
         [41.8537, 40.5528, 43.6194, 47.0537, 46.6870, 47.9523]],
};
const NOTES = {
  OLv2: 'On OpenLane-V2 the rule reaches <b>92.8–96.5%</b> of the upper bound, on par with learned heads.',
  OLR: 'On OLR the same rule reaches <b>0.3–0.4%</b>: connected lanes no longer touch.',
};
(() => {
  const box = document.getElementById('bars');
  if (!box) return;
  box.innerHTML = METHODS.map((m, i) => `
    <div class="row"><span class="name">${m}</span><div class="pair">
      <div class="track"><div class="fill learned" data-k="0" data-i="${i}"></div><span class="val" data-k="0" data-i="${i}"></span><i class="ub"></i></div>
      <div class="track"><div class="fill rule" data-k="1" data-i="${i}"></div><span class="val" data-k="1" data-i="${i}"></span><i class="ub"></i></div>
    </div></div>`).join('');
  const draw = ds => {
    const [L, R, U] = TOPDATA[ds];
    box.querySelectorAll('.fill').forEach(f => {
      const i = +f.dataset.i, v = 100 * (f.dataset.k === '0' ? L[i] : R[i]) / U[i];
      f.style.width = v + '%';
    });
    box.querySelectorAll('.val').forEach(s => {
      const i = +s.dataset.i, v = 100 * (s.dataset.k === '0' ? L[i] : R[i]) / U[i];
      s.style.left = v + '%';
      s.classList.toggle('out', v < 14);   // short bars: value sits outside the bar
      s.textContent = v.toFixed(1) + '%';
    });
    document.getElementById('chartNote').innerHTML = NOTES[ds];
  };
  document.querySelectorAll('#dsSeg button').forEach(b => b.addEventListener('click', () => {
    document.querySelectorAll('#dsSeg button').forEach(x => x.classList.toggle('on', x === b));
    draw(b.dataset.ds);
  }));
  draw('OLv2');
})();

// ---------- 04: main table ----------
// [method, venue, OLS, DET_l, DET_t, TOP_ll, TOP_lt] ; marks: 'b' best, 'u' second.
const RES = {
  A: [['TopoNet', "arXiv'23", 39.7, 31.1, 44.9, 11.3, 24.4],
      ['TopoMLP', "ICLR'24", 44.2, 29.8, 51.2, 19.7, 26.4],
      ['TopoLogic', "NeurIPS'24", 40.4, 31.1, 44.0, 13.0, 25.5],
      ['TopoFG', "AAAI'26", 42.4, 32.1, 44.4, 16.6, 27.4],
      ['TopoPoint', "NeurIPS'25", 46.9, 29.9, 53.3, 24.1, 30.8],
      ['CoPo', "KDD'26", 47.2, 31.9, 47.4, 26.8, 33.5],
      ['TopoReach (Ours)', '—', 51.4, 33.7, 53.6, 32.7, 37.3]],
  B: [['TopoNet', "arXiv'23", 38.0, 26.3, 52.1, 10.1, 17.5],
      ['TopoMLP', "ICLR'24", 43.9, 28.9, 58.9, 18.5, 20.1],
      ['TopoLogic', "NeurIPS'24", 40.1, 28.6, 54.3, 11.8, 18.5],
      ['TopoFG', "AAAI'26", 40.8, 27.0, 46.8, 18.0, 22.1],
      ['TopoPoint', "NeurIPS'25", 46.3, 27.4, 60.5, 22.7, 24.5],
      ['CoPo', "KDD'26", 47.5, 31.3, 59.8, 24.3, 24.7],
      ['TopoReach (Ours)', '—', 51.4, 33.1, 62.8, 32.0, 28.2]],
  V: [['TopoNet', "arXiv'23", 39.8, 28.6, 48.6, 10.9, 23.9],
      ['TopoMLP', "ICLR'24", 44.1, 28.5, 49.5, 21.7, 26.9],
      ['TopoLogic', "NeurIPS'24", 44.1, 29.9, 47.2, 24.0, 25.3],
      ['TopoFG', "AAAI'26", 46.5, 32.3, 48.1, 28.3, 27.5],
      ['TopoPoint', "NeurIPS'25", 48.0, 30.3, 54.9, 27.6, 29.3],
      ['CoPo', "KDD'26", 47.8, 32.1, 48.6, 29.2, 32.2],
      ['TopoHR<sup>†</sup>', "CVPR'26", 49.9, 36.1, 48.3, 31.8, 34.6],
      ['TopoCurve<sup>†</sup>', "NeurIPS'26", 50.6, 33.9, 55.6, 30.7, 33.0],
      ['TopoReach (Ours)', '—', 50.9, 32.4, 53.6, 32.3, 36.9]],
};
const RES_NOTE = {
  A: 'OLR subset_A val. Best in bold, second underlined. Shaded: TOP<sub>ll</sub>, the metric OLR redefines',
  B: 'OLR subset_B val. Best in bold, second underlined. Shaded: TOP<sub>ll</sub>, the metric OLR redefines',
  V: 'OpenLane-V2 subset_A val, where connections are defined by proximity. Best in bold, second underlined. <sup>†</sup>Numbers from their papers',
};
(() => {
  const t = document.getElementById('resTable');
  if (!t) return;
  const head = '<tr><th>Method</th><th>Venue</th><th>OLS</th><th>DET<sub>l</sub></th><th>DET<sub>t</sub></th><th class="g">TOP<sub>ll</sub></th><th>TOP<sub>lt</sub></th></tr>';
  const draw = s => {
    const rows = RES[s];
    const rank = c => [...new Set(rows.map(r => r[c]))].sort((a, b) => b - a);
    const ranks = [2, 3, 4, 5, 6].map(rank);
    const note = document.getElementById('resNote');
    if (note) note.innerHTML = RES_NOTE[s];
    t.innerHTML = (s === 'V' ? head.replace(' class="g"', '') : head) + rows.map((r, ri) => `<tr class="${ri === rows.length - 1 ? 'ours' : ''}">` +
      r.map((v, c) => {
        if (c < 2) return `<td>${v}</td>`;
        const rk = ranks[c - 2];
        const txt = v.toFixed(1);
        const cell = v === rk[0] ? `<b>${txt}</b>` : v === rk[1] ? `<u>${txt}</u>` : txt;
        return `<td class="${c === 5 && s !== 'V' ? 'g' : ''}">${cell}</td>`;
      }).join('') + '</tr>').join('');
  };
  document.querySelectorAll('#subSeg button').forEach(b => b.addEventListener('click', () => {
    document.querySelectorAll('#subSeg button').forEach(x => x.classList.toggle('on', x === b));
    draw(b.dataset.sub);
  }));
  draw('A');
})();

// ---------- nav highlight + copy ----------
(() => {
  const links = [...document.querySelectorAll('.links a')];
  const secs = links.map(a => document.querySelector(a.getAttribute('href')));
  const io = new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) links.forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#' + e.target.id));
  }), { rootMargin: '-45% 0px -50% 0px' });
  secs.forEach(s => s && io.observe(s));
  const btn = document.getElementById('copyBib');
  btn && btn.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(document.getElementById('bibText').textContent); btn.textContent = 'Copied'; }
    catch { btn.textContent = 'Select & copy'; }
    setTimeout(() => { btn.textContent = 'Copy'; }, 1600);
  });
})();

// ---------- 01: endpoint-rule demo on ground-truth lanes ----------
(() => {
  const D = window.RULE_DEMO, svg = document.getElementById('demoSvg');
  if (!D || !svg) return;
  const NOTE = {
    olv2: 'OpenLane-V2 annotates the centerlines inside the intersection, so connected lanes touch and an endpoint rule finds the connections.',
    olr: 'OLR removes them and links each entry lane directly to the exit lanes it can reach. An entry lane and the exits it reaches do not touch, so the rule recovers almost none of these connections.',
  };
  const st = { ds: 'olv2', i: 0, tau: 3 };
  const NS = 'http://www.w3.org/2000/svg';
  const el = (t, a) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); return e; };
  const d2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const arc = (a, b, H) => {
    const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
    const k = Math.min(.22 * L, H * .18), cx = mx - dy / L * k, cy = my + dx / L * k;
    return `M${a[0]},${a[1]} Q${cx},${cy} ${b[0]},${b[1]}`;
  };
  const draw = () => {
    const sc = D[st.i], S = sc[st.ds], H = sc.H, L = S.lanes, u = H / 64;
    svg.setAttribute('viewBox', `${-H} ${-H} ${2 * H} ${2 * H}`);
    svg.innerHTML = '';
    const g = { tau: el('g', {}), lane: el('g', {}), gt: el('g', {}), hit: el('g', {}), fp: el('g', {}), dot: el('g', {}) };
    const inside = p => Math.abs(p[0]) <= H && Math.abs(p[1]) <= H;
    L.forEach(l => {
      let seg = [];
      const flush = () => { if (seg.length > 1) g.lane.appendChild(el('polyline', { points: seg.map(p => p.join(',')).join(' '), fill: 'none', stroke: l.c && st.ds === 'olv2' ? 'var(--lanec)' : 'var(--lane)', 'stroke-width': 1.6 * u, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })); seg = []; };
      l.p.forEach((p, k) => { if (l.m[k]) seg.push(p); else flush(); }); flush();
      if (inside(l.e)) g.tau.appendChild(el('circle', { cx: l.e[0], cy: l.e[1], r: st.tau, fill: 'var(--tauf)', stroke: 'var(--taus)', 'stroke-width': .5 * u, 'stroke-dasharray': `${1.2 * u} ${1 * u}` }));
      if (inside(l.e)) g.dot.appendChild(el('circle', { cx: l.e[0], cy: l.e[1], r: 1.1 * u, fill: 'var(--laneend)' }));
      const n = l.p.length, a = l.p[n - 1], b = l.p[n - 3], dx = a[0] - b[0], dy = a[1] - b[1], m = Math.hypot(dx, dy) || 1, ux = dx / m, uy = dy / m, s = 2.6 * u;
      if (inside(l.e) && l.m[n - 1]) g.lane.appendChild(el('path', { d: `M${a[0] - ux * s * 1.6 - uy * s},${a[1] - uy * s * 1.6 + ux * s} L${a[0] - ux * s * .2},${a[1] - uy * s * .2} L${a[0] - ux * s * 1.6 + uy * s},${a[1] - uy * s * 1.6 - ux * s}`, fill: 'none', stroke: 'var(--laneend)', 'stroke-width': .9 * u, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
      if (inside(l.s)) g.dot.appendChild(el('circle', { cx: l.s[0], cy: l.s[1], r: 1.1 * u, fill: 'none', stroke: 'var(--laneend)', 'stroke-width': .6 * u }));
    });
    const gtAll = new Set(S.gt.map(([a, b]) => a + ',' + b));
    const X = S.x;
    let found = 0;
    X.forEach(([a, b]) => {
      const p = L[a].e, q = L[b].s, hit = d2(p, q) < st.tau;
      if (hit) found++;
      if (d2(p, q) < 1) {
        g[hit ? 'hit' : 'gt'].appendChild(el('circle', { cx: p[0], cy: p[1], r: (hit ? 2.2 : 2) * u, fill: hit ? 'var(--rule)' : 'none', stroke: hit ? 'none' : 'var(--conn)', 'stroke-width': .8 * u }));
      } else {
        g.gt.appendChild(el('path', { d: arc(p, q, H), fill: 'none', stroke: 'var(--conn)', 'stroke-width': 1.2 * u, 'stroke-dasharray': `${2.4 * u} ${1.8 * u}`, opacity: hit ? .25 : .9 }));
        if (hit) g.hit.appendChild(el('path', { d: arc(p, q, H), fill: 'none', stroke: 'var(--rule)', 'stroke-width': 2.2 * u }));
      }
    });
    let fp = 0;
    L.forEach((la, a) => L.forEach((lb, b) => {
      if (a === b || gtAll.has(a + ',' + b) || d2(la.e, lb.s) >= st.tau) return;
      fp++;
      if (inside(la.e) && inside(lb.s)) g.fp.appendChild(el('path', { d: `M${la.e[0]},${la.e[1]} L${lb.s[0]},${lb.s[1]}`, stroke: 'var(--red)', 'stroke-width': 1.1 * u, 'stroke-dasharray': `${1.4 * u} ${1.2 * u}` }));
    }));
    ['tau', 'lane', 'gt', 'fp', 'hit', 'dot'].forEach(k => svg.appendChild(g[k]));
    document.getElementById('foundN').textContent = found;
    document.getElementById('foundD').textContent = '/ ' + X.length;
    document.getElementById('fpN').textContent = fp;
    document.getElementById('tauVal').textContent = st.tau.toFixed(1);
    document.getElementById('demoNote').textContent = NOTE[st.ds];
  };
  const seg = (id, key, conv) => document.querySelectorAll(`#${id} button`).forEach(b => b.addEventListener('click', () => {
    document.querySelectorAll(`#${id} button`).forEach(x => x.classList.toggle('on', x === b));
    st[key] = conv(b); draw();
  }));
  seg('demoDs', 'ds', b => b.dataset.ds);
  seg('demoScene', 'i', b => +b.dataset.i);
  document.getElementById('tau').addEventListener('input', e => { st.tau = +e.target.value; draw(); });
  draw();
})();

// OLR scoring example: the paper figure, rebuilt from its PPTX (assets/olr_scoring.js).
(() => {
  const D = window.OLR_SCORING; if (!D) return;
  const tpl = new DOMParser().parseFromString(D.svg, 'image/svg+xml').documentElement;
  const VERDICT = {
    olv2: { a: [['DET<sub>l</sub>', 'FP', 'fp'], ['TOP<sub>ll</sub>', 'missed', 'fp']], b: [['DET<sub>l</sub>', 'FP', 'fp'], ['TOP<sub>ll</sub>', 'missed', 'fp']] },
    olr:  { a: [['RTOP<sub>ll</sub>', 'TP', 'tp']], b: [['RTOP<sub>ll</sub>', 'FP', 'fp']] },
  };
  const stages = ['olv2', 'olr'].map(row => {
    const svg = document.getElementById(row === 'olv2' ? 'scoreOlv2' : 'scoreOlr');
    svg.innerHTML = tpl.innerHTML;
    svg.querySelectorAll('[data-q]').forEach(g => { if (!g.dataset.q.endsWith(row)) g.remove(); });
    return { row, svg, cur: null };
  });
  const box = q => { const [x, y, w, h] = D.quads[q]; return [x, y, w, h]; };
  // Switching exits cross-fades the panel (panning would sweep across the gap between panels).
  const pan = (s, to, ms) => {
    if (!ms || !s.cur) { s.svg.setAttribute('viewBox', to.join(' ')); s.cur = to; return; }
    s.svg.style.opacity = 0;
    setTimeout(() => { s.svg.setAttribute('viewBox', to.join(' ')); s.cur = to; s.svg.style.opacity = 1; }, ms / 2);
  };
  const show = (x, ms) => stages.forEach(s => {
    pan(s, box(x + s.row), ms);
    document.getElementById(s.row === 'olv2' ? 'verdOlv2' : 'verdOlr').innerHTML =
      VERDICT[s.row][x].map(([m, v, c]) => `<span>${m}<b class="${c}">${v}</b></span>`).join('');
  });
  document.querySelectorAll('#scoreExit button').forEach(b => b.addEventListener('click', () => {
    document.querySelectorAll('#scoreExit button').forEach(o => o.classList.toggle('on', o === b));
    show(b.dataset.x, 300);
  }));
  document.querySelectorAll('.score-legend span').forEach(sp => {
    const stage = sp.closest('.score-col').querySelector('.score-stage');
    sp.addEventListener('mouseenter', () => { stage.classList.add('focus'); stage.querySelectorAll(`[data-role="${sp.dataset.role}"]`).forEach(g => g.classList.add('on')); });
    sp.addEventListener('mouseleave', () => { stage.classList.remove('focus'); stage.querySelectorAll('.on').forEach(g => g.classList.remove('on')); });
  });
  show('a', 0);
})();

// PR curves of connections across an intersection with ground-truth lanes (assets/pr_curves.js).
(() => {
  const D = window.PR_CURVES, svg = document.getElementById('prSvg'); if (!D || !svg) return;
  const NS = 'http://www.w3.org/2000/svg', W = 520, H = 440, L = 52, R = 14, T = 14, B = 46;
  const sx = r => L + r / 100 * (W - L - R), sy = p => H - B - p / 100 * (H - T - B);
  const el = (t, a, p = svg) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); p.appendChild(e); return e; };
  const plot = svg.parentNode, tip = document.getElementById('prTip');
  for (let v = 0; v <= 100; v += 20) {
    el('line', { class: 'grid', x1: sx(v), x2: sx(v), y1: sy(0), y2: sy(100) }); el('line', { class: 'grid', x1: sx(0), x2: sx(100), y1: sy(v), y2: sy(v) });
    el('text', { class: 'tick', x: sx(v), y: sy(0) + 18, 'text-anchor': 'middle' }).textContent = v;
    el('text', { class: 'tick', x: sx(0) - 8, y: sy(v) + 4, 'text-anchor': 'end' }).textContent = v;
  }
  el('line', { class: 'ax', x1: sx(0), x2: sx(100), y1: sy(0), y2: sy(0) }); el('line', { class: 'ax', x1: sx(0), x2: sx(0), y1: sy(0), y2: sy(100) });
  el('text', { class: 'lab', x: (sx(0) + sx(100)) / 2, y: H - 8, 'text-anchor': 'middle' }).textContent = 'Recall (%)';
  el('text', { class: 'lab', x: 14, y: (sy(0) + sy(100)) / 2, 'text-anchor': 'middle', transform: `rotate(-90 14 ${(sy(0) + sy(100)) / 2})` }).textContent = 'Precision (%)';
  const d = pts => 'M' + pts.map(([r, p]) => sx(r).toFixed(1) + ' ' + sy(p).toFixed(1)).join('L');
  el('path', { class: 'cv', d: d(D.rule), stroke: '#7c5cf0', 'stroke-width': 1.6, 'stroke-dasharray': '6 3' });
  el('text', { class: 'tick', x: sx(97), y: sy(D.rule[1][1]) - 7, 'text-anchor': 'end', fill: '#7c5cf0' }).textContent = 'Endpoint rule';
  const gRel = el('g', { style: 'display:none' }), gCur = el('g', {}), gDot = el('g', {});
  const M = D.methods.slice().reverse();
  M.forEach(m => {
    const ours = m.key === 'ours';
    if (m.released) m.rel = el('path', { class: 'cv', d: d(m.released), stroke: m.color, 'stroke-width': 1.3, 'stroke-dasharray': '5 3' }, gRel);
    m.cv = el('path', { class: 'cv', d: d(m.pts), stroke: m.color, 'stroke-width': ours ? 3 : 1.7 }, gCur);
    m.dt = el('circle', { class: 'dot', cx: sx(m.dot[0]), cy: sy(m.dot[1]), r: ours ? 5.5 : 4.2, fill: m.color }, gDot);
  });
  const cross = el('line', { class: 'cross', y1: sy(0), y2: sy(100) });
  const hp = {}; D.methods.forEach(m => hp[m.key] = el('circle', { class: 'hp', r: 4, fill: m.color }));
  // legend table, ranked by AP_{>0.5} as in the paper
  const tb = document.querySelector('#prLeg tbody');
  const off = new Set();
  D.methods.forEach(m => {
    const tr = document.createElement('tr'); if (m.key === 'ours') tr.className = 'ours';
    tr.innerHTML = `<td><i class="ln" style="border-color:${m.color}"></i></td><td>${m.label}</td><td>${m.ap.toFixed(1)}</td><td>${m.ap05.toFixed(1)}</td>`;
    tb.appendChild(tr); m.tr = tr;
    tr.addEventListener('mouseenter', () => focus(m)); tr.addEventListener('mouseleave', () => focus(null));
    tr.addEventListener('click', () => { off.has(m.key) ? off.delete(m.key) : off.add(m.key); tr.classList.toggle('off', off.has(m.key)); vis(); });
  });
  const vis = () => D.methods.forEach(m => { const v = off.has(m.key) ? 'none' : ''; m.cv.style.display = v; m.dt.style.display = v; if (m.rel) m.rel.style.display = v; });
  const focus = m => {
    plot.classList.toggle('hl', !!m);
    D.methods.forEach(o => { const on = o === m; o.cv.classList.toggle('on', on); o.dt.classList.toggle('on', on); if (o.rel) o.rel.classList.toggle('on', on); });
  };
  document.getElementById('prRel').addEventListener('change', e => gRel.style.display = e.target.checked ? '' : 'none');
  // precision of each curve at a given recall (curves run from high to low precision as recall grows)
  const at = (pts, r) => {
    let best = null;
    for (let i = 1; i < pts.length; i++) {
      const [r0, p0] = pts[i - 1], [r1, p1] = pts[i];
      if ((r0 - r) * (r1 - r) <= 0 && r1 !== r0) { const p = p0 + (p1 - p0) * (r - r0) / (r1 - r0); best = best === null ? p : Math.max(best, p); }
    }
    return best;
  };
  const move = ev => {
    const pt = svg.createSVGPoint(); pt.x = ev.clientX; pt.y = ev.clientY;
    const q = pt.matrixTransform(svg.getScreenCTM().inverse()), r = (q.x - L) / (W - L - R) * 100;
    if (r < 0 || r > 100) return leave();
    cross.setAttribute('x1', sx(r)); cross.setAttribute('x2', sx(r)); cross.style.opacity = .5;
    const rows = D.methods.filter(m => !off.has(m.key)).map(m => [m, at(m.pts, r)]).filter(x => x[1] !== null).sort((a, b) => b[1] - a[1]);
    D.methods.forEach(m => hp[m.key].style.opacity = 0);
    rows.forEach(([m, p]) => { const c = hp[m.key]; c.setAttribute('cx', sx(r)); c.setAttribute('cy', sy(p)); c.style.opacity = 1; });
    tip.innerHTML = `<b>Recall ${r.toFixed(0)}%</b><br>` + rows.map(([m, p]) => `<i style="background:${m.color}"></i>${m.label} ${p.toFixed(1)}`).join('<br>');
    const box = plot.getBoundingClientRect(), x = ev.clientX - box.left, flip = x > box.width * .55;
    tip.style.left = (flip ? x - tip.offsetWidth - 14 : x + 14) + 'px'; tip.style.top = Math.max(0, ev.clientY - box.top - 40) + 'px'; tip.style.opacity = 1;
  };
  const leave = () => { cross.style.opacity = 0; tip.style.opacity = 0; D.methods.forEach(m => hp[m.key].style.opacity = 0); };
  svg.addEventListener('mousemove', move); svg.addEventListener('mouseleave', leave);
})();

// ---------- 03: cumulative ablation ----------
(() => {
  const box = document.getElementById('ablRows');
  if (!box) return;
  // [label, OLS, DET_l, DET_t, TOP_ll, TOP_lt] from the paper's ablation table (OLR subset_A val)
  const ROWS = [['Base detector', 43.5, 29.9, 53.7, 12.7, 30.1],
                ['+ End-Aware Point Refinement', 45.0, 33.2, 53.4, 13.9, 31.7],
                ['+ Relative-Pose Pair Head', 49.0, 32.9, 53.8, 28.0, 32.0],
                ['+ Topology-Preserving Assignment', 50.6, 33.8, 54.1, 32.6, 33.1],
                ['+ Approach-Guided TE Association', 51.4, 33.7, 53.6, 32.7, 37.3]];
  let m = 3, hot = -1;
  const draw = () => {
    const vals = ROWS.map(r => r[m + 1]);
    const max = Math.max(...vals) * 1.12;
    const deltas = vals.map((v, i) => i ? v - vals[i - 1] : 0);
    box.innerHTML = ROWS.map((r, i) => {
      const d = deltas[i], v = vals[i];
      const bars = `<span class="abl-f" style="width:${(v / max * 100).toFixed(2)}%"></span>`;
      const ds = i ? `<span class="abl-d${d > 0.05 ? ' up' : d < -0.05 ? ' dn' : ''}">${d >= 0 ? '+' : '−'}${Math.abs(d).toFixed(1)}</span>` : '<span class="abl-d"></span>';
      return `<div class="abl-row${i === hot ? ' hot' : ''}" data-i="${i}">
        <span class="abl-l">${r[0]}</span>
        <span class="abl-t">${bars}</span>
        <span class="abl-v">${v.toFixed(1)}</span>${ds}</div>`;
    }).join('');
  };
  const setM = k => { m = k; document.querySelectorAll('#ablSeg button').forEach(b => b.classList.toggle('on', +b.dataset.m === k)); draw(); };
  document.querySelectorAll('#ablSeg button').forEach(b => b.addEventListener('click', () => setM(+b.dataset.m)));
  const CARD_M = { 1: 1, 2: 3, 3: 3, 4: 4 };
  document.querySelectorAll('.card[data-abl]').forEach(c => {
    const i = +c.dataset.abl;
    c.addEventListener('mouseenter', () => { hot = i; setM(CARD_M[i]); });
    c.addEventListener('mouseleave', () => { hot = -1; draw(); });
  });
  draw();
})();

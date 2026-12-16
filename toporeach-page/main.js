// ---------- hero: vector scene. OpenLane-V2 -> remove the centerlines -> OLR links ----------
(() => {
  const root = document.getElementById('heroScene'), svg = document.getElementById('heroSvg'), S = window.HERO_SCENE;
  if (!root || !svg || !S) return;
  const NS = 'http://www.w3.org/2000/svg';
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mk = (t, a, p) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); if (p) p.appendChild(e); return e; };
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  // reachability links in scene pixels, fitted to the drawn arcs
  const LINKS = ['M734 730 C 690 450, 560 230, 482 372', 'M740 730 C 760 450, 930 150, 984 296'];
  const EXIT = [[484, 378, 60, 34], [984, 298, 70, 40]];
  const defs = mk('defs', {}, svg);
  const glowF = mk('filter', { id: 'hsGlow', x: '-20%', y: '-20%', width: '140%', height: '140%' }, defs);
  mk('feGaussianBlur', { stdDeviation: 9, result: 'b' }, glowF);
  const fm = mk('feMerge', {}, glowF); mk('feMergeNode', { in: 'b' }, fm); mk('feMergeNode', { in: 'SourceGraphic' }, fm);
  mk('g', {}, svg).innerHTML = S.base;
  const gv = mk('g', {}, svg); gv.innerHTML = S.v;
  // the rest of the scene steps back when the links arrive
  const dim = mk('rect', { x: -50, y: -50, width: 1600, height: 1400, fill: '#2c3544', opacity: 0 }, svg);
  const gr = mk('g', {}, svg); gr.innerHTML = S.r;
  const orange = gr.querySelector('[data-k="orange"]');
  const lane = [...gr.children].filter(e => /^(blue|green|yellow|grey|red)$/.test(e.dataset.k));
  const marks = [...gr.children].filter(e => e !== orange && !lane.includes(e));
  // links are revealed along their path, with a glowing head
  const m = mk('mask', { id: 'hsReveal', maskUnits: 'userSpaceOnUse', x: 0, y: 0, width: 1500, height: 1300 }, defs);
  const reveal = LINKS.map(d => { const p = mk('path', { d, fill: 'none', stroke: '#fff', 'stroke-width': 76, 'stroke-linecap': 'round' }, m); const n = p.getTotalLength(); p.style.strokeDasharray = n + ' ' + n; return { p, n }; });
  if (orange) { orange.setAttribute('mask', 'url(#hsReveal)'); orange.setAttribute('filter', 'url(#hsGlow)'); }
  const fx = mk('g', {}, svg);
  const heads = LINKS.map(d => { const p = mk('path', { d, fill: 'none', stroke: 'none' }, fx); return { p, n: p.getTotalLength(),
    glow: mk('circle', { r: 34, fill: 'rgba(248,152,64,.55)', opacity: 0, filter: 'url(#hsGlow)' }, fx), dot: mk('circle', { r: 12, fill: '#fff', opacity: 0 }, fx) }; });
  const bursts = EXIT.map(([cx, cy, rx, ry]) => mk('ellipse', { cx, cy, rx, ry, fill: 'none', stroke: '#ffb070', 'stroke-width': 7, opacity: 0 }, fx));
  const steps = [...root.querySelectorAll('.hsteps button')];

  // stage 0: OpenLane-V2. 0 -> 1: everything OpenLane-V2 draws in the intersection is cut at once.
  // 1 -> 2: each link is drawn from the entry lane to its exit, which bursts when the link lands.
  let p = 0, stage = 0, arrive = [-1, -1];
  const D = [0.5, 0.86, 1];                       // link i is drawn over [0.5 + .18i, 0.82 + .18i]
  const set = q => {
    p = clamp(q);
    const cut = p > 0.02 ? 1 : 0;
    gv.style.opacity = 1 - (RM ? cut : ss(0.0, 0.1, p) > 0 ? 1 : 0) * 1;
    gv.style.opacity = p > 0.02 ? 0 : 1;
    lane.forEach(e => { e.style.opacity = p > 0.02 ? 1 : 0; });
    dim.setAttribute('opacity', 0.42 * ss(0.5, 0.62, p));
    marks.forEach(e => { e.style.opacity = ss(0.55, 0.68, p); });
    if (orange) orange.style.opacity = p > 0.5 ? 1 : 0;
    reveal.forEach((o, i) => { const u = ss(0.5 + i * 0.18, 0.82 + i * 0.18, p); o.p.style.strokeDashoffset = o.n * (1 - u);
      const h = heads[i], q2 = h.p.getPointAtLength(h.n * u), on = u > 0 && u < 1 ? 1 : 0;
      for (const c of [h.dot, h.glow]) { c.setAttribute('cx', q2.x); c.setAttribute('cy', q2.y); c.setAttribute('opacity', on); }
      if (u >= 1 && arrive[i] < 0) arrive[i] = performance.now();
      if (u < 1) arrive[i] = -1;
    });
  };
  const mark = i => { stage = i; root.dataset.stage = i; steps.forEach((b, k) => { b.classList.toggle('on', k === i); if (k === i) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); }); };

  const STAGE = [0, 0.48, 1];
  const DUR = (from, to) => RM ? 1 : (Math.max(from, to) <= 0.48 ? 1 : to > from ? 1900 : 260);
  let mode = RM ? 'idle' : 'auto', tween = null, queue = [], next = performance.now() + 2600;
  const HOLD = [2600, 1500, 4200];
  const nextTween = () => { if (!queue.length) return; const to = queue.shift(); tween = { from: p, to, t: performance.now(), d: DUR(p, to) }; };
  const go = (i, user) => {
    if (user) { mode = 'idle'; root.classList.add('manual'); }
    if (i === stage && !tween) return;
    const ci = stage; mark(i); queue = [];
    const step = i > ci ? 1 : -1;
    for (let s = ci + step; step > 0 ? s <= i : s >= i; s += step) queue.push(STAGE[s]);
    tween = null; nextTween();
  };
  steps.forEach((b, i) => b.addEventListener('click', () => go(i, true)));
  root.querySelector('.hsteps').addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { e.preventDefault(); go(Math.min(2, stage + 1), true); steps[stage].focus(); }
    if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { e.preventDefault(); go(Math.max(0, stage - 1), true); steps[stage].focus(); }
  });
  const tick = now => {
    if (tween) { const u = clamp((now - tween.t) / tween.d); set(tween.from + (tween.to - tween.from) * (u < 1 ? 1 - Math.pow(1 - u, 2.2) : 1)); if (u >= 1) { tween = null; if (queue.length) nextTween(); else next = now + HOLD[stage]; } }
    else if (mode === 'auto' && now >= next) go((stage + 1) % 3);
    // a link that lands makes its exit burst, then pulses keep flowing while OLR is shown
    bursts.forEach((b, i) => {
      const k = arrive[i] < 0 ? -1 : ((now - arrive[i]) / 1000) % 2.4;
      const on = k >= 0 && k < 0.8;
      b.setAttribute('opacity', on ? (1 - k / 0.8) : 0);
      const [cx, cy] = EXIT[i];
      b.setAttribute('transform', on ? `translate(${cx} ${cy}) scale(${1 + k * 1.1}) translate(${-cx} ${-cy})` : '');
      const h = heads[i];
      if (p >= 0.999 && k >= 0) {
        const u = (((now - arrive[i]) / 1000) % 2.4) / 1.4 - 0.15;
        const ok = u > 0 && u < 1, q2 = ok ? h.p.getPointAtLength(h.n * u) : null;
        for (const c of [h.dot, h.glow]) { if (ok) { c.setAttribute('cx', q2.x); c.setAttribute('cy', q2.y); } c.setAttribute('opacity', ok ? Math.min(1, u * 6, (1 - u) * 6) : 0); }
      }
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

// ---------- 05: qualitative viewer (paper figure sources, vector BEV) ----------
(() => {
  const root = document.getElementById('qualViewer'), I = window.QUAL_INDEX;
  if (!root || !I) return;
  const NAME = { gt: 'Ground truth', toporeach: 'TopoReach (Ours)', copo: 'CoPo', topofg: 'TopoFG', topopoint: 'TopoPoint', topologic: 'TopoLogic', topomlp: 'TopoMLP', toponet: 'TopoNet' };
  const COL = { lane: '#969696', gt: '#228b22', tp: '#2450c8', fp: '#e61e1e', fn: '#ff7f0e' };
  const CAMS = [['front_left', 'FL'], ['front_center', 'F'], ['front_right', 'FR'], ['side_left', 'SL'], ['side_right', 'SR'], ['rear_left', 'RL'], ['rear_right', 'RR']];
  const V = document.querySelector('script[src*="qual/index.js"]')?.src.split('?')[1] || '';
  const scenesEl = root.querySelector('.qv-scenes'), methodsEl = root.querySelector('.qv-methods'), camsEl = root.querySelector('.qv-cams');
  const bevs = [...root.querySelectorAll('.qv-bev')], src = root.querySelector('.qv-src');
  const state = { scene: I.scenes[0].id, method: 'toporeach', layers: { tp: 1, fp: 1, fn: 1 } };
  const load = id => new Promise(res => {
    if (window.QUAL && window.QUAL[id]) return res(window.QUAL[id]);
    const s = document.createElement('script'); s.src = `assets/qual/${id}.js?${V}`; s.onload = () => res(window.QUAL[id]); document.head.appendChild(s);
  });
  const svgFor = (d, m) => {
    const L = d.bev[m] || {};
    return `<svg viewBox="0 0 ${d.w} ${d.h}" preserveAspectRatio="xMidYMid meet">` +
      ['lane', 'gt', 'fn', 'fp', 'tp'].filter(k => L[k]).map(k => `<path class="qk-${k}" fill="${COL[k]}" d="${L[k]}"/>`).join('') + '</svg>';
  };
  I.scenes.forEach((s, i) => {
    const b = document.createElement('button'); b.role = 'tab'; b.dataset.id = s.id;
    b.innerHTML = `<img src="assets/qual/${s.id}_front_center_s.webp" alt="" loading="lazy"><span>${i + 1}</span>`;
    b.title = `Intersection ${i + 1}${s.main ? ' (main paper)' : ' (supplement)'}`;
    b.addEventListener('click', () => show({ scene: s.id })); scenesEl.appendChild(b);
  });
  I.methods.filter(m => m !== 'gt').forEach(m => {
    const b = document.createElement('button'); b.role = 'tab'; b.dataset.m = m; b.textContent = NAME[m].replace(' (Ours)', '');
    b.addEventListener('click', () => show({ method: m })); methodsEl.appendChild(b);
  });
  root.querySelectorAll('.qv-legend button').forEach(b => b.addEventListener('click', () => {
    const k = b.dataset.k; state.layers[k] = state.layers[k] ? 0 : 1; b.classList.toggle('on', !!state.layers[k]); b.setAttribute('aria-pressed', !!state.layers[k]); applyLayers(root);
  }));
  const applyLayers = el => ['tp', 'fp', 'fn'].forEach(k => el.querySelectorAll('.qk-' + k).forEach(p => { p.style.display = state.layers[k] ? '' : 'none'; }));
  let token = 0;
  async function show(ch) {
    Object.assign(state, ch);
    const t = ++token, d = await load(state.scene); if (t !== token) return;
    const idx = I.scenes.findIndex(s => s.id === state.scene), meta = I.scenes[idx];
    scenesEl.querySelectorAll('button').forEach(b => { const on = b.dataset.id === state.scene; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
    methodsEl.querySelectorAll('button').forEach(b => { const on = b.dataset.m === state.method; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
    src.textContent = `Intersection ${idx + 1} of ${I.scenes.length} · OLR subset_A val · ${meta.main ? 'main paper' : 'supplementary material'}`;
    camsEl.innerHTML = CAMS.map(([c, lab]) => `<button class="qv-cam cam-${lab}" data-cam="${c}"><img src="assets/qual/${state.scene}_${c}_s.webp" alt="${lab} camera" loading="lazy"><b>${lab}</b></button>`).join('');
    camsEl.querySelectorAll('.qv-cam').forEach(b => b.addEventListener('click', () => openBox(`<img src="assets/qual/${state.scene}_${b.dataset.cam}.webp" alt="">`)));
    bevs[0].querySelector('.qv-svg').innerHTML = svgFor(d, 'gt');
    bevs[1].querySelector('.qv-svg').innerHTML = svgFor(d, state.method);
    bevs[1].querySelector('figcaption').textContent = NAME[state.method];
    bevs[1].classList.toggle('ours', state.method === 'toporeach');
    applyLayers(root);
  }
  bevs.forEach(f => f.addEventListener('click', () => {
    const d = window.QUAL[state.scene];
    openBox(`<div class="qv-pair"><figure><figcaption>Ground truth</figcaption>${svgFor(d, 'gt')}</figure><figure><figcaption>${NAME[state.method]}</figcaption>${svgFor(d, state.method)}</figure></div>`);
  }));

  // lightbox with wheel / pinch zoom and drag to pan
  const box = document.getElementById('qvBox'), stage = box.querySelector('.qv-box-stage'), inner = box.querySelector('.qv-box-inner');
  let z = 1, tx = 0, ty = 0, last = null;
  const pts = new Map();
  const apply = () => { inner.style.transform = `translate(${tx}px, ${ty}px) scale(${z})`; };
  const zoomAt = (f, cx, cy) => { const r = stage.getBoundingClientRect(), x = cx - r.left - r.width / 2, y = cy - r.top - r.height / 2; const nz = Math.min(8, Math.max(1, z * f)); tx = x - (x - tx) * nz / z; ty = y - (y - ty) * nz / z; z = nz; if (z === 1) tx = ty = 0; apply(); };
  function openBox(html) { inner.innerHTML = html; applyLayers(inner); z = 1; tx = ty = 0; apply(); box.hidden = false; document.body.style.overflow = 'hidden'; box.querySelector('[data-z="close"]').focus(); }
  const closeBox = () => { box.hidden = true; inner.innerHTML = ''; document.body.style.overflow = ''; };
  stage.addEventListener('wheel', e => { e.preventDefault(); zoomAt(e.deltaY < 0 ? 1.2 : 1 / 1.2, e.clientX, e.clientY); }, { passive: false });
  stage.addEventListener('pointerdown', e => { stage.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); last = null; });
  stage.addEventListener('pointermove', e => {
    if (!pts.has(e.pointerId)) return;
    const prev = pts.get(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size === 2) { const [a, b] = [...pts.values()], dd = Math.hypot(a[0] - b[0], a[1] - b[1]); if (last) zoomAt(dd / last, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); last = dd; }
    else if (z > 1) { tx += e.clientX - prev[0]; ty += e.clientY - prev[1]; apply(); }
  });
  ['pointerup', 'pointercancel'].forEach(t => stage.addEventListener(t, e => { pts.delete(e.pointerId); last = null; }));
  stage.addEventListener('dblclick', e => zoomAt(z > 1.5 ? 1 / z : 2.5, e.clientX, e.clientY));
  box.querySelector('.qv-box-ctrl').addEventListener('click', e => {
    const k = e.target.dataset.z; if (!k) return;
    const r = stage.getBoundingClientRect();
    if (k === 'in') zoomAt(1.4, r.left + r.width / 2, r.top + r.height / 2);
    if (k === 'out') zoomAt(1 / 1.4, r.left + r.width / 2, r.top + r.height / 2);
    if (k === 'fit') { z = 1; tx = ty = 0; apply(); }
    if (k === 'close') closeBox();
  });
  box.addEventListener('click', e => { if (e.target === box) closeBox(); });
  addEventListener('keydown', e => { if (!box.hidden && e.key === 'Escape') closeBox(); });
  // load when the section comes near
  const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); show({}); } }, { rootMargin: '600px' });
  io.observe(root);
})();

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
const CLAIM = {
  OLv2: 'A learning-free rule performs on par with learned heads.',
  OLR: 'On OLR, the same rule finds almost no connections.',
};
(() => {
  const box = document.getElementById('bars');
  if (!box) return;
  const NS = 'http://www.w3.org/2000/svg';
  const el = (t, a, p) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); if (p) p.appendChild(e); return e; };
  let ds = 'OLv2', cols = [], W = 0;
  // laid out in CSS pixels so the labels keep their size on every screen
  const build = () => {
    W = box.clientWidth; const narrow = W < 640, H = narrow ? 300 : 400;
    const P = { l: narrow ? 34 : 46, r: 6, t: 30, b: narrow ? 62 : 46 }, ph = H - P.t - P.b, gw = (W - P.l - P.r) / METHODS.length;
    const cw = Math.min(narrow ? 20 : 58, gw * .34), gap = narrow ? 3 : 8, fs = narrow ? 11 : 16;
    box.innerHTML = ''; const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H }, box);
    const y = v => P.t + ph * (1 - v / 100);
    [0, 50].forEach(v => { el('line', { x1: P.l, x2: W - P.r, y1: y(v), y2: y(v), class: 'rvl-grid' }, svg); el('text', { x: P.l - 8, y: y(v) + 4, class: 'rvl-ax', 'text-anchor': 'end' }, svg).textContent = v + '%'; });
    el('line', { x1: P.l, x2: W - P.r, y1: y(100), y2: y(100), class: 'rvl-ub' }, svg);
    el('text', { x: P.l - 8, y: y(100) + 4, class: 'rvl-ax', 'text-anchor': 'end' }, svg).textContent = '100%';
    el('text', { x: W - P.r, y: y(100) - 9, class: 'rvl-ax', 'text-anchor': 'end' }, svg).textContent = 'upper bound';
    cols = METHODS.map((m, i) => {
      const cx = P.l + gw * (i + .5);
      const nt = el('text', { x: cx, y: H - P.b + (narrow ? 14 : 26), class: 'rvl-name', 'text-anchor': narrow ? 'end' : 'middle', 'font-size': narrow ? 11 : 16 }, svg); nt.textContent = m;
      if (narrow) nt.setAttribute('transform', `rotate(-35 ${cx + 4} ${H - P.b + 14})`);
      return [0, 1].map(k => {
        const x = k ? cx + gap / 2 : cx - gap / 2 - cw;
        const r = el('rect', { x, y: P.t, width: cw, height: ph, rx: narrow ? 2 : 4, class: k ? 'rvl-rule' : 'rvl-learned' }, svg);
        const t = el('text', { x: x + cw / 2, y: y(0) - 8, class: 'rvl-val' + (k ? ' r' : ''), 'text-anchor': 'middle', 'font-size': fs }, svg);
        return { r, t, i, k, y, ph, fs };
      });
    }).flat();
    draw(true);
  };
  const draw = instant => {
    const [L, R, U] = TOPDATA[ds];
    cols.forEach(c => {
      const v = 100 * (c.k ? R[c.i] : L[c.i]) / U[c.i];
      c.r.style.transition = c.t.style.transition = instant ? 'none' : '';
      c.r.style.transform = `scaleY(${Math.max(v, .4) / 100})`;
      const inside = v >= 14;   // value sits inside the top of the column, or above a short one
      c.t.style.transform = `translateY(${-c.ph * v / 100 + (inside ? c.fs + 10 : 0)}px)`;
      c.t.classList.toggle('in', inside);
      c.t.textContent = v < 1 ? v.toFixed(1) : Math.round(v);
    });
    document.getElementById('chartClaim').innerHTML = CLAIM[ds];
    const cm = document.getElementById('chartMetric'); if (cm) cm.innerHTML = ds === 'OLR' ? 'RTOP<sub>ll</sub>' : 'TOP<sub>ll</sub>';
  };
  document.querySelectorAll('#dsSeg button').forEach(b => b.addEventListener('click', () => {
    document.querySelectorAll('#dsSeg button').forEach(x => x.classList.toggle('on', x === b));
    ds = b.dataset.ds; draw(false);
  }));
  let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { if (box.clientWidth !== W) build(); }, 120); });
  build();
})();

// ---------- 01: what OpenLane-V2 scores at an intersection, and what it never asks ----------
(() => {
  const D = window.ASK_FIG, svg = document.getElementById('askqSvg');
  if (!D || !svg) return;
  const NS = 'http://www.w3.org/2000/svg', H = D.H, u = H / 60;
  const el = (t, a, p) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); if (p) p.appendChild(e); return e; };
  const pts = p => p.map(q => q.join(',')).join(' ');
  svg.setAttribute('viewBox', `${-H} ${-H} ${2 * H} ${2 * H}`);
  const gO = el('g', {}, svg), gQ = el('g', {}, svg), gL = el('g', {}, svg), gJ = el('g', {}, svg), gN = el('g', {}, svg);
  D.others.forEach(p => el('polyline', { points: pts(p), class: 'aq-other', 'stroke-width': 1.1 * u }, gO));
  const L = {}, reg = (k, e) => (L[k] = L[k] || []).push(e);
  // where two scored lanes touch: a ring that pulses on the shared endpoint, shown while its row is hovered
  const SP = {}, spot = (parent, q, r, fs, key, dark) => {
    const g = el('g', { class: 'aq-spot' + (dark ? ' dark' : '') }, parent);
    el('circle', { cx: q[0], cy: q[1], r, class: 'pulse', 'stroke-width': r * .18 }, g);
    el('circle', { cx: q[0], cy: q[1], r, class: 'ring', 'stroke-width': r * .22 }, g);
    const t = el('text', { x: q[0] + r * 1.35, y: q[1] - r * 1.1, 'font-size': fs, 'stroke-width': fs * .28 }, g); t.textContent = 'shared endpoint';
    (SP[key] = SP[key] || []).push(g);
  };
  const line = (p, cls) => el('polyline', { points: pts(p), class: cls, 'stroke-width': 2 * u }, gL);
  const head = (g, p, sz) => { const A = p.at(-1), B = p.at(-4) || p[0], dx = A[0] - B[0], dy = A[1] - B[1], n = Math.hypot(dx, dy) || 1, ux = dx / n, uy = dy / n;
    el('polygon', { points: `${A[0]},${A[1]} ${A[0] - ux * sz * 1.8 - uy * sz},${A[1] - uy * sz * 1.8 + ux * sz} ${A[0] - ux * sz * 1.2},${A[1] - uy * sz * 1.2} ${A[0] - ux * sz * 1.8 + uy * sz},${A[1] - uy * sz * 1.8 - ux * sz}` }, g); };
  const badge = (q, n, cls) => { const g = el('g', { class: 'aq-badge ' + cls, 'data-n': n }, gN); el('circle', { cx: q[0], cy: q[1], r: 2.6 * u }, g); const t = el('text', { x: q[0], y: q[1] + .05 * u, 'font-size': 3.2 * u, 'text-anchor': 'middle', 'dominant-baseline': 'central' }, g); t.textContent = n; return g; };
  const end = D.entry.at(-1); reg(1, line(D.entry, 'aq-entry'));
  // the questions OpenLane-V2 never asks: can lane 1 make this turn? drawn along the movement, named by the turn
  const Q = {}, QP = {}, TURN = { straight: 'Straight?', left: 'Left turn?', right: 'Right turn?' };
  D.moves.forEach(m => {
    reg(m.inner, line(m.ip, 'aq-inner')); reg(m.exit, line(m.ep, 'aq-exit'));
    const g = el('g', { class: 'aq-q' }, gQ), p = [end, ...m.ip];
    el('polyline', { points: pts(p), 'stroke-width': 1.5 * u, 'stroke-dasharray': `${2.2 * u} ${1.5 * u}` }, g);
    head(g, p, 1.7 * u);
    // label beside the exit it reaches, clear of the lane badges inside the intersection
    const q = m.ep[0], O = { left: [0, -4.4, 'middle'], right: [0.5, 5, 'start'], straight: [3.2, 3.6, 'start'] }[m.turn];
    const t = el('text', { x: q[0] + O[0] * u, y: q[1] + O[1] * u, 'font-size': 3.6 * u, 'text-anchor': O[2], 'dominant-baseline': 'central', 'stroke-width': 1 * u }, g);
    t.textContent = TURN[m.turn];
    Q[m.exit] = g;
  });
  // where scored lanes touch
  const J = [end, ...D.moves.map(m => m.ep[0])].map(q => el('circle', { cx: q[0], cy: q[1], r: 1.3 * u, class: 'aq-touch', 'stroke-width': .5 * u }, gJ));
  const gS = el('g', {}, svg);
  D.moves.forEach(m => { spot(gS, end, 3.4 * u, 3.8 * u, `1-${m.inner}`); spot(gS, m.ep[0], 3.4 * u, 3.8 * u, `${m.inner}-${m.exit}`); });
  // lane 1's badge halfway between its end and the bottom edge, so it stays in view however long the lane is
  const yb = (end[1] + H) / 2; badge(D.entry.reduce((a, q) => Math.abs(q[1] - yb) < Math.abs(a[1] - yb) ? q : a), 1, 'entry');
  D.moves.forEach(m => { badge(m.ip[Math.floor(m.ip.length * (m.turn === 'straight' ? .5 : .55))], m.inner, 'inner'); badge(m.ep[Math.min(m.ep.length - 1, 22)], m.exit, 'exit'); });
  // lists; hovering a row lights its lanes
  // the same frame from the front cameras, stitched into one panorama from their calibration
  const cv = document.getElementById('askqCam'), C = D.pano;
  if (cv && C) {
    cv.setAttribute('viewBox', `0 0 ${C.W} ${C.H}`);
    el('image', { href: 'assets/ask_pano.webp?v=1221q', x: 0, y: 0, width: C.W, height: C.H }, cv);
    el('rect', { x: 0, y: 0, width: C.W, height: C.H, fill: 'rgba(10,14,22,.2)' }, cv);
    const g = el('g', {}, cv), gb = el('g', {}, cv), inV = q => q[0] > 24 && q[0] < C.W - 24 && q[1] > 24 && q[1] < C.H - 24;
    const cl = (p, cls) => el('polyline', { points: pts(p), class: cls, 'stroke-width': 6 }, g);
    C.moves.forEach(m => { reg(m.exit, cl(m.ep, 'aq-exit')); reg(m.inner, cl(m.ip, 'aq-inner')); });
    reg(1, cl(C.entry, 'aq-entry'));
    const ce = C.entry.at(-1); el('circle', { cx: ce[0], cy: ce[1], r: 7, class: 'aq-touch', 'stroke-width': 2.5 }, g);
    // the same turn questions on the photo
    C.moves.forEach(m => {
      const gq = el('g', { class: 'aq-q dark' }, cv), p = [ce, ...m.ip];
      el('polyline', { points: pts(p), 'stroke-width': 6, 'stroke-dasharray': '14 9' }, gq);
      head(gq, p, 9);
      const v = m.ip.filter(inV), q = v.length ? v[v.length - 1] : ce;
      const tn = (D.moves.find(x => x.inner === m.inner) || {}).turn, st = tn === 'straight';
      const t = el('text', { x: q[0] + (st ? 26 : 0), y: q[1] + (st ? 8 : -22), 'font-size': 24, 'text-anchor': st ? 'start' : 'middle', 'stroke-width': 6 }, gq); t.textContent = TURN[tn] || '';
      (QP[m.exit] = QP[m.exit] || []).push(gq);
    });
    const gs = el('g', {}, cv);
    C.moves.forEach(m => { spot(gs, ce, 20, 24, `1-${m.inner}`, true); const q = m.ep[0]; if (q && inV(q)) spot(gs, q, 20, 24, `${m.inner}-${m.exit}`, true); });
    const placed = [];   // skip a badge that would sit on top of another one
    const cb = (p, n, cls, f) => { const v = p.filter(inV); if (v.length < 10) return; const q = v[Math.floor(v.length * f)]; if (placed.some(o => Math.hypot(o[0] - q[0], o[1] - q[1]) < 36)) return; placed.push(q); const b = el('g', { class: 'aq-badge ' + cls, 'data-n': n }, gb); el('circle', { cx: q[0], cy: q[1], r: 16, 'stroke-width': 3 }, b); const t = el('text', { x: q[0], y: q[1] + 1, 'font-size': 19, 'text-anchor': 'middle', 'dominant-baseline': 'central' }, b); t.textContent = n; };
    cb(C.entry, 1, 'entry', .5);
    C.moves.forEach(m => cb(m.ip, m.inner, 'inner', .5));
    C.moves.forEach(m => cb(m.ep, m.exit, 'exit', .55));
  }
  const focus = ids => { [svg, cv].forEach(v => v && v.classList.toggle('dim', !!ids));
    document.querySelectorAll('#askq .aq-badge').forEach(g => g.classList.toggle('off', !!ids && !ids.includes(+g.dataset.n)));   /* only the lanes in question keep their numbers */ Object.entries(L).forEach(([k, es]) => es.forEach(e => e.classList.toggle('on', !!ids && ids.includes(+k)))); };
  const scored = document.getElementById('askqScored'), never = document.getElementById('askqNever');
  D.moves.forEach(m => [[1, m.inner], [m.inner, m.exit]].forEach(([a, b]) => {
    const r = document.createElement('button'); r.type = 'button'; r.className = 'aq-row';
    r.innerHTML = `<b>${a} &rarr; ${b}</b><span>ends touch</span>`;
    const sp = on => (SP[`${a}-${b}`] || []).forEach(g => g.classList.toggle('on', on));
    r.addEventListener('pointerenter', () => { focus([a, b]); sp(true); }); r.addEventListener('pointerleave', () => { focus(null); sp(false); });
    r.addEventListener('focus', () => { focus([a, b]); sp(true); }); r.addEventListener('blur', () => { focus(null); sp(false); });
    scored.appendChild(r);
  }));
  const NAME = { straight: 'straight', left: 'left turn', right: 'right turn' };
  [...D.moves].sort((a, b) => a.exit - b.exit).forEach(m => {
    const r = document.createElement('button'); r.type = 'button'; r.className = 'aq-row q';
    r.innerHTML = `<b>1 &rarr; ${m.exit}</b><span>can lane 1 reach it? (${NAME[m.turn]})</span>`;
    // a turn question hides the 5/6/7 badges: the movement is asked, not the lanes drawn inside
    const qm = v => [svg, cv].forEach(x => x && x.classList.toggle('qmode', v));
    const on = () => { focus([1, m.exit]); [Q[m.exit], ...(QP[m.exit] || [])].forEach(g => g.classList.add('on')); qm(true); }, off = () => { focus(null); [Q[m.exit], ...(QP[m.exit] || [])].forEach(g => g.classList.remove('on')); qm(false); };
    r.addEventListener('pointerenter', on); r.addEventListener('pointerleave', off); r.addEventListener('focus', on); r.addEventListener('blur', off);
    never.appendChild(r);
  });
})();

// ---------- 04: main table ----------
// [method, venue, ROLS (OLS on OpenLane-V2), DET_l, DET_t, RTOP_ll (TOP_ll on OpenLane-V2), TOP_lt] ; marks: 'b' best, 'u' second.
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
  A: 'OLR subset_A val. Best in bold, second underlined. Shaded: RTOP<sub>ll</sub>, the metric OLR redefines',
  B: 'OLR subset_B val. Best in bold, second underlined. Shaded: RTOP<sub>ll</sub>, the metric OLR redefines',
  V: 'OpenLane-V2 subset_A val, where connections are defined by proximity. Best in bold, second underlined. <sup>†</sup>Numbers from their papers',
};
(() => {
  const t = document.getElementById('resTable');
  if (!t) return;
  // OLR reports ROLS and RTOP_ll; OpenLane-V2 reports OLS and TOP_ll
  const head = '<tr><th>Method</th><th>Venue</th><th>ROLS</th><th>DET<sub>l</sub></th><th>DET<sub>t</sub></th><th class="g">RTOP<sub>ll</sub></th><th>TOP<sub>lt</sub></th></tr>';
  const headV = '<tr><th>Method</th><th>Venue</th><th>OLS</th><th>DET<sub>l</sub></th><th>DET<sub>t</sub></th><th>TOP<sub>ll</sub></th><th>TOP<sub>lt</sub></th></tr>';
  const draw = s => {
    const rows = RES[s];
    const rank = c => [...new Set(rows.map(r => r[c]))].sort((a, b) => b - a);
    const ranks = [2, 3, 4, 5, 6].map(rank);
    const note = document.getElementById('resNote');
    if (note) note.innerHTML = RES_NOTE[s];
    // headline numbers of the selected subset: ours against the best prior method in each column
    const tb = document.getElementById('resTiles');
    if (tb) {
      const ours = rows[rows.length - 1], prior = rows.slice(0, -1), olr = s !== 'V';
      const COLS = [[2, olr ? 'ROLS' : 'OLS'], [5, olr ? 'RTOP<sub>ll</sub>' : 'TOP<sub>ll</sub>'], [6, 'TOP<sub>lt</sub>']];
      const sub = { A: 'OLR subset_A', B: 'OLR subset_B', V: 'OpenLane-V2 subset_A' }[s];
      tb.innerHTML = COLS.map(([c, name]) => {
        const best = prior.reduce((a, r) => r[c] > a[c] ? r : a);
        const d = ours[c] - best[c];
        return `<div class="tile"><b>${ours[c].toFixed(1)}</b><p class="tcap"><strong>${name}</strong><i>${sub}</i></p><p class="tgain"><em>${d >= 0 ? '+' : ''}${d.toFixed(1)}</em> over ${best[0]} (${best[c].toFixed(1)})</p></div>`;
      }).join('');
    }
    t.innerHTML = (s === 'V' ? headV : head) + rows.map((r, ri) => `<tr class="${ri === rows.length - 1 ? 'ours' : ''}">` +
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

// OLR scoring example: the paper figure, rebuilt from its PPTX (assets/olr_scoring.js).
(() => {
  const D = window.OLR_SCORING; if (!D) return;
  const tpl = new DOMParser().parseFromString(D.svg, 'image/svg+xml').documentElement;
  const VERDICT = {
    olv2: { a: [['DET<sub>l</sub>', 'FP', 'fp'], ['TOP<sub>ll</sub>', 'missed', 'fp']], b: [['DET<sub>l</sub>', 'FP', 'fp'], ['TOP<sub>ll</sub>', 'missed', 'fp']] },
    olr:  { a: [['RTOP<sub>ll</sub>', 'TP', 'tp']], b: [['RTOP<sub>ll</sub>', 'FP', 'fp']] },
  };
  // the verdict at a glance, on the figure itself: OpenLane-V2 marks both wrong, OLR tells them apart
  const BADGE = { olv2: { a: ['bad', 'Missed'], b: ['bad', 'Missed'] }, olr: { a: ['good', 'Correct'], b: ['bad', 'Wrong'] } };
  // 2x2: rows OpenLane-V2 / OLR, columns (a) correct exit / (b) wrong exit, all shown at once
  document.querySelectorAll('#scoring .score-row').forEach(rowEl => {
    const row = rowEl.dataset.row;
    rowEl.querySelectorAll('.score-cell').forEach(cell => {
      const svg = cell.querySelector('svg'), x = svg.dataset.q;
      svg.innerHTML = tpl.innerHTML;
      svg.querySelectorAll('[data-q]').forEach(g => { if (!g.dataset.q.endsWith(row)) g.remove(); });
      svg.setAttribute('viewBox', D.quads[x + row].join(' '));
      const [k, t] = BADGE[row][x];
      cell.querySelector('.score-stage').insertAdjacentHTML('beforeend', `<span class="score-badge ${k}"><i>${k === 'good' ? '✓' : '✗'}</i>${t}</span>`);
      cell.querySelector('.verdict').innerHTML = VERDICT[row][x].map(([m, v, c]) => `<span>${m}<b class="${c}">${v}</b></span>`).join('');
    });
    rowEl.querySelectorAll('.score-legend span').forEach(sp => {
      const stages = rowEl.querySelectorAll('.score-stage');
      sp.addEventListener('mouseenter', () => stages.forEach(st => { st.classList.add('focus'); st.querySelectorAll(`[data-role="${sp.dataset.role}"]`).forEach(g => g.classList.add('on')); }));
      sp.addEventListener('mouseleave', () => stages.forEach(st => { st.classList.remove('focus'); st.querySelectorAll('.on').forEach(g => g.classList.remove('on')); }));
    });
  });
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
  const gRel = el('g', {}), gCur = el('g', {}), gDot = el('g', {});
  const M = D.methods.slice().reverse();
  M.forEach(m => {
    const ours = m.key === 'ours';
    if (m.released) m.rel = el('path', { class: 'cv rel-cv', d: d(m.released), stroke: m.color, 'stroke-width': 1.7, 'stroke-dasharray': '5 3' }, gRel);
    m.cv = el('path', { class: 'cv' + (m.released ? ' has-rel' : ''), d: d(m.pts), stroke: m.color, 'stroke-width': ours ? 3 : 1.7 }, gCur);
    m.dt = el('circle', { class: 'dot' + (m.released ? ' has-rel' : ''), cx: sx(m.dot[0]), cy: sy(m.dot[1]), r: ours ? 5.5 : 4.2, fill: m.color }, gDot);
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
  // the distance term replaces the learned scores of the three methods that ship with it; until the reader
  // picks a side, the chart switches between the two on its own
  const btns = [...document.querySelectorAll('#prMode button')];
  D.methods.forEach(m => { if (m.released) m.tr.classList.add('relr'); });
  const setRel = on => { plot.classList.toggle('rel', on); document.getElementById('prChart').classList.toggle('rel', on); btns.forEach(x => x.classList.toggle('on', (x.dataset.rel === '1') === on)); };
  let auto = true, prSeen = false, relOn = false;
  btns.forEach(b => b.addEventListener('click', () => { auto = false; relOn = b.dataset.rel === '1'; setRel(relOn); }));
  new IntersectionObserver(es => { prSeen = es[0].isIntersecting; }, { threshold: 0.4 }).observe(plot);
  setInterval(() => { if (auto && prSeen && !document.hidden) { relOn = !relOn; setRel(relOn); } }, 2600);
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
  // [label, ROLS, DET_l, DET_t, RTOP_ll, TOP_lt] from the paper's ablation table (OLR subset_A val)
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
    box.classList.toggle('has-hot', hot > 0);
  };
  const setM = k => { m = k; document.querySelectorAll('#ablSeg button').forEach(b => b.classList.toggle('on', +b.dataset.m === k)); draw(); };
  document.querySelectorAll('#ablSeg button').forEach(b => b.addEventListener('click', () => setM(+b.dataset.m)));
  const CARD_M = { 1: 1, 2: 3, 3: 3, 4: 4 };
  // each module's box in the pipeline and its detail panel in the overview figure (image pixels, 2400 x 857)
  const ARCH = { 1: [[1040, 78, 288, 104], [6, 478, 540, 366]], 2: [[1543, 78, 256, 106], [550, 478, 656, 366]],
                 3: [[710, 340, 732, 104], [1210, 478, 490, 366]], 4: [[1543, 324, 256, 102], [1703, 478, 692, 366]] };
  const wrap = document.getElementById('archWrap'), dim = wrap && wrap.querySelector('.arch-dim'), boxG = wrap && wrap.querySelector('.arch-box');
  const showArch = i => {
    if (!wrap) return;
    wrap.classList.toggle('on', !!i);
    if (!i) return;
    const R = ARCH[i];
    dim.setAttribute('d', 'M0 0H2400V857H0Z' + R.map(([x, y, w, h]) => `M${x} ${y}h${w}v${h}h${-w}Z`).join(''));
    boxG.innerHTML = R.map(([x, y, w, h]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="18"/>`).join('');
    wrap.dataset.m = i;
  };
  let pinned = 0;
  document.querySelectorAll('.card[data-abl]').forEach(c => {
    const i = +c.dataset.abl;
    c.tabIndex = 0;
    const on = () => { hot = i; setM(CARD_M[i]); showArch(i); }, off = () => { hot = pinned ? pinned : -1; draw(); showArch(pinned); };
    c.addEventListener('mouseenter', on); c.addEventListener('mouseleave', off);
    c.addEventListener('mouseenter', () => c.parentNode.classList.add('has-hot')); c.addEventListener('mouseleave', () => c.parentNode.classList.toggle('has-hot', !!pinned));
    c.addEventListener('focus', on); c.addEventListener('blur', off);
    c.addEventListener('click', () => { pinned = pinned === i ? 0 : i; document.querySelectorAll('.card[data-abl]').forEach(x => x.classList.toggle('pin', +x.dataset.abl === pinned)); pinned ? on() : off(); });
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
  const scenesEl = root.querySelector('.qv-scenes'), camsEl = root.querySelector('.qv-cams'), bevsEl = root.querySelector('.qv-bevs');
  const src = root.querySelector('.qv-src');
  const state = { scene: I.scenes[0].id, layers: { tp: 1, fp: 1, fn: 1 } };
  // connections per class = arrowheads drawn for it (each arrow is one stroke and one filled head)
  const heads = (d, m, k) => ((d.bev[m] || {})[k] || '').split('stroke="none"').length - 1;
  const load = id => new Promise(res => {
    if (window.QUAL && window.QUAL[id]) return res(window.QUAL[id]);
    const s = document.createElement('script'); s.src = `assets/qual/${id}.js?${V}`; s.onload = () => res(window.QUAL[id]); document.head.appendChild(s);
  });
  let clipN = 0;
  const svgFor = (d, m) => {
    const L = d.bev[m] || {};
    // every stroke is its own path from the figure's vector source, so hiding a class leaves the others whole
    const id = 'qvc' + (++clipN);
    return `<svg viewBox="0 0 ${d.w} ${d.h}" preserveAspectRatio="xMidYMid meet"><clipPath id="${id}"><rect width="${d.w}" height="${d.h}"/></clipPath><g clip-path="url(#${id})">` +
      ['lane', 'gt', 'fn', 'fp', 'tp'].filter(k => L[k]).map(k => d.vec ? `<g class="qk-${k}" fill="${COL[k]}" stroke="${COL[k]}">${L[k]}</g>` : `<path class="qk-${k}" fill="${COL[k]}" d="${L[k]}"/>`).join('') + '</g></svg>';
  };
  I.scenes.forEach((s, i) => {
    const b = document.createElement('button'); b.role = 'tab'; b.dataset.id = s.id;
    b.innerHTML = `<img src="assets/qual/${s.id}_front_center_s.webp" alt="" loading="lazy"><span>${i + 1}</span>`;
    b.title = `Intersection ${i + 1}${s.main ? ' (main paper)' : ' (supplement)'}`;
    b.addEventListener('click', () => show({ scene: s.id })); scenesEl.appendChild(b);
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
    src.textContent = `Intersection ${idx + 1} of ${I.scenes.length} · OLR subset_A val · ${meta.main ? 'main paper' : 'supplementary material'}`;
    camsEl.innerHTML = CAMS.map(([c, lab]) => `<button class="qv-cam cam-${lab}" data-cam="${c}"><img src="assets/qual/${state.scene}_${c}_s.webp" alt="${lab} camera" loading="lazy"><b>${lab}</b></button>`).join('');
    camsEl.querySelectorAll('.qv-cam').forEach(b => b.addEventListener('click', () => openBox(`<img src="assets/qual/${state.scene}_${b.dataset.cam}.webp" alt="">`)));
    // every method side by side, ground truth first, each with how many connections it gets right and wrong
    const N = heads(d, 'gt', 'gt');
    bevsEl.innerHTML = I.methods.map(m => {
      const tp = heads(d, m, 'tp'), fp = heads(d, m, 'fp');
      const st = m === 'gt' ? `<b>${N}</b> connections` : `<b>${tp}</b>/${N} found` + (fp ? `<em>${fp} wrong</em>` : '');
      return `<figure class="qv-bev${m === 'toporeach' ? ' ours' : ''}${m === 'gt' ? ' gt' : ''}" data-m="${m}"><figcaption>${NAME[m].replace(' (Ours)', '')}</figcaption><p class="qv-st">${st}</p><div class="qv-svg">${svgFor(d, m)}</div></figure>`;
    }).join('');
    bevsEl.querySelectorAll('.qv-bev').forEach(f => f.addEventListener('click', () => {
      const m = f.dataset.m === 'gt' ? 'toporeach' : f.dataset.m;
      // FN = ground-truth connections not found; counting drawn FN arrows is unreliable (dashed strokes, undetected lanes)
      const c = k => k === 'fn' ? Math.max(0, N - heads(d, m, 'tp')) : heads(d, m, k), Ls = [['tp', 'TP', 'correct'], ['fp', 'FP', 'wrong'], ['fn', 'FN', 'missed']];
      const leg = `<span class="qv-l lane"><i></i>Lane centerline</span><span class="qv-l gt"><i></i>GT<b>${N}</b></span>` +
        Ls.map(([k, K, w]) => `<button class="qv-l ${k}${state.layers[k] ? ' on' : ''}" data-k="${k}" aria-pressed="${!!state.layers[k]}"><i></i>${K}<small>${w}</small><b>${c(k)}</b></button>`).join('');
      openBox(`<div class="qv-pair"><figure><figcaption>Ground truth</figcaption>${svgFor(d, 'gt')}</figure><figure><figcaption>${NAME[m]}</figcaption>${svgFor(d, m)}</figure></div>`, leg);
    }));
    applyLayers(root);
  }

  // lightbox with wheel / pinch zoom and drag to pan
  const box = document.getElementById('qvBox'), stage = box.querySelector('.qv-box-stage'), inner = box.querySelector('.qv-box-inner');
  let z = 1, tx = 0, ty = 0, last = null;
  const pts = new Map();
  const apply = () => { inner.style.transform = `translate(${tx}px, ${ty}px) scale(${z})`; };
  const zoomAt = (f, cx, cy) => { const r = stage.getBoundingClientRect(), x = cx - r.left - r.width / 2, y = cy - r.top - r.height / 2; const nz = Math.min(8, Math.max(1, z * f)); tx = x - (x - tx) * nz / z; ty = y - (y - ty) * nz / z; z = nz; if (z === 1) tx = ty = 0; apply(); };
  const legBox = box.querySelector('.qv-box-leg');
  // the lightbox legend toggles the same TP / FP / FN layers as the one under the panels
  legBox.addEventListener('click', e => {
    const b = e.target.closest('button[data-k]'); if (!b) return;
    root.querySelector(`.qv-legend button[data-k="${b.dataset.k}"]`).click();
    const on = !!state.layers[b.dataset.k]; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); applyLayers(inner);
  });
  function openBox(html, leg = '') { legBox.innerHTML = leg; legBox.hidden = !leg; inner.innerHTML = html; applyLayers(inner); z = 1; tx = ty = 0; apply(); box.hidden = false; document.body.style.overflow = 'hidden'; box.querySelector('[data-z="close"]').focus(); }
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
  // a click (not a drag) anywhere outside the image or the two panels closes the lightbox
  let downAt = null;
  box.addEventListener('pointerdown', e => { downAt = e.isPrimary ? [e.clientX, e.clientY] : null; }, true);
  box.addEventListener('click', e => {
    if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 6 || e.target.closest('button')) return;
    const inside = [...inner.querySelectorAll('img, figure')].some(el => { const r = el.getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; });
    if (!inside) closeBox();
  });
  addEventListener('keydown', e => { if (!box.hidden && e.key === 'Escape') closeBox(); });
  // load when the section comes near
  const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); show({}); } }, { rootMargin: '600px' });
  io.observe(root);
})();

// "#top" links (logo, back to top) scroll up without leaving "#top" in the address bar
document.addEventListener('click', e => {
  const a = e.target.closest('a[href="#top"]'); if (!a) return;
  e.preventDefault();
  scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
});
if (location.hash === '#top') history.replaceState(null, '', location.pathname + location.search);
